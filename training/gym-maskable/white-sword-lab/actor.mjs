// Inference only. The network takes schema-v3 entity vectors and legal choices.
// No match object, seed, deck order, private rival cards or inferred win rates.
const D = 64;
const vec = n => new Float32Array(n);
const tanh = x => Math.tanh(x);
const relu = x => Math.max(0,x);

function decode([shape, data]) {
  const bytes = Uint8Array.from(atob(data), c => c.charCodeAt(0));
  const n = shape.reduce((a,b) => a*b,1);
  if(bytes.byteLength !== n*4) throw Error('Invalid layer size');
  const values = new Float32Array(bytes.buffer);
  if(!values.every(Number.isFinite)) throw Error('Invalid float');
  return values;
}
function linear(W,bias,x,activation) {
  const rows = bias.length, k = x.length;
  if(W.length !== rows*k) throw Error('Incompatible projection');
  const y = vec(rows);
  for(let i=0; i<rows; i++){
    let sum = bias[i], at = i*k;
    for(let j=0; j<k; j+=2) sum += W[at+j]*x[j] + W[at+j+1]*x[j+1];
    y[i] = activation ? activation(sum) : sum;
  }
  return y;
}
function residual(a,b,w,bias) {
  const v = vec(D);
  let mean = 0, variance = 0;
  for(let i=0;i<D;i++) mean += (v[i] = Math.fround(a[i]+b[i]));
  mean /= D;
  for(let i=0;i<D;i++) variance += (v[i]-mean)**2;
  const scale = 1/Math.sqrt(variance/D + 1e-5);
  for(let i=0;i<D;i++) v[i] = (v[i]-mean)*scale*w[i] + bias[i];
  return v;
}
function attend(rows) {
  // 4 heads of width 16. Padded rows are removed before the projections.
  const n=rows.length;
  const scores=new Float64Array(n);
  return rows.map(q=>{
    const out=vec(D);
    for(let head=0;head<D;head+=16){
      let max=-Infinity;
      for(let j=0;j<n;j++){
        const r=rows[j]; let v=0;
        for(let k=head;k<head+16;k++) v += q[k]*r[D+k];
        scores[j]=v*0.25;
        if(scores[j]>max)max=scores[j];
      }
      let denom=0;
      for(let j=0;j<n;j++)denom+=(scores[j]=Math.exp(scores[j]-max));
      for(let t=head;t<head+16;t++){
        let v=0;
        for(let j=0;j<n;j++)v+=scores[j]*rows[j][D*2+t];
        out[t]=v/denom;
      }
    }
    return out;
  });
}
function concat(parts) {
  const out=vec(parts.length*D);
  parts.forEach((v,i)=>out.set(v,i*D));
  return out;
}
function mean(vectors,missing,ordered=false) {
  if(!vectors.length)return missing;
  const out=vec(D);let sum=0;
  vectors.forEach((v,i)=>{
    if(!v)return;
    const w=ordered?i+1:1;
    sum+=w;
    for(let k=0;k<D;k++)out[k]+=w*v[k];
  });
  if(!sum)return missing;
  for(let k=0;k<D;k++)out[k]/=sum;
  return out;
}

export function makeActor(archive,s) {
  if(s.version!==3 || s.entityDim!==216 || s.candidateDim!==74 || s.pointerDim!==22 ||
     s.actionDim!==4257 || s.obsDim!==107778)throw Error('Expected white-sword schema v3');
  const w=Object.fromEntries(Object.entries(archive.layers).map(([key,blob])=>[key,decode(blob)]));
  const project=(p,x,fn)=>linear(w[p+'.weight'],w[p+'.bias'],x,fn);
  const mlp=(p,x)=>project(p+'.2',project(p+'.0',x,tanh));
  const index=name=>s.entityNames.indexOf(name);
  const role=name=>index('role.'+s.roles.indexOf(name));
  const context=role('context'),hand=role('hand'),board=['board','raid','under'].map(role);
  const my=index('ownerMe'),their=index('ownerOpp');
  const C='candidate_head.';
  return function rank(obs) {
    const n=obs[s.entityCount], m=obs[s.candidateCount];
    if(obs.length!==s.obsDim || !Number.isInteger(n) || n<1 || n>s.maxEntities ||
       !Number.isInteger(m) || m<1 || m>s.maxCandidates)throw Error('Invalid observation');
    const row=(name,i,length)=>obs.subarray(s[name]+i*length,s[name]+(i+1)*length);
    const groups=[[],[],[],[]];
    const local=Array.from({length:n},(_,i)=>{
      const r=row('entities',i,s.entityDim);
      const x=mlp('local_encoder',r);
      for(let j=0;j<D;j++)x[j]=tanh(x[j]);
      if(r[context])groups[0].push(x);
      if(r[hand])groups[1].push(x);
      if(board.some(k=>r[k])){
        if(r[my])groups[2].push(x);
        if(r[their])groups[3].push(x);
      }
      return x;
    });
    const h=mlp('global_pool.mix',concat(groups.map(g=>mean(g,w['global_pool.missing']))));
    const gamma=project(C+'film_gamma',h), beta=project(C+'film_beta',h);
    let hidden=local;
    for(let l=0;l<2;l++){
      const p='entity_encoder.layers.'+l+'.';
      const qkv=hidden.map(x=>linear(w[p+'self_attn.in_proj_weight'],w[p+'self_attn.in_proj_bias'],x));
      const a=attend(qkv);
      hidden=hidden.map((x,i)=>{
        const b=residual(x,project(p+'self_attn.out_proj',a[i]),w[p+'norm1.weight'],w[p+'norm1.bias']);
        const y=project(p+'linear2',project(p+'linear1',b,relu));
        return residual(b,y,w[p+'norm2.weight'],w[p+'norm2.bias']);
      });
    }
    const missing=w[C+'missing'];
    const seen=new Set();
    const ranked=Array.from({length:m},(_,i)=>{
      const id=obs[s.actionIndex+i];
      if(!Number.isInteger(id)||id<0||id>=s.actionDim||seen.has(id))throw Error('Invalid action index');
      seen.add(id);
      const feat=row('candidates',i,s.candidateDim), ptr=row('pointers',i,s.pointerDim);
      const get=k=>{
        const v=ptr[k];
        if(v===-1)return null;
        if(!Number.isInteger(v)||v<0||v>=hidden.length)throw Error('Invalid pointer');
        return hidden[v];
      };
      const pool=(at,ordered)=>mean(Array.from({length:s.selectCap},(_,j)=>get(at+j)),missing,ordered);
      const c=project(C+'cand_proj',feat);
      for(let j=0;j<D;j++)c[j]=Math.fround(c[j]*gamma[j])+beta[j];
      const values=[s.pointerSource,s.pointerBase,s.pointerTarget,s.pointerDest,s.pointerReplaced].map(k=>get(k)||missing);
      values.push(pool(s.pointerSelect,false),pool(s.pointerGroup,true),c);
      const logit=mlp(C+'net',concat(values))[0];
      if(!Number.isFinite(logit))throw Error('Nonfinite score');
      return {id,logit};
    });
    return ranked.sort((a,b)=>b.logit-a.logit||a.id-b.id);
  };
}
