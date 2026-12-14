// Exercise every seat and first player against the same opponent as Gym.
// Follow the PyTorch move for the full digest audit. If the portable choice
// differs, also play out the browser branch independently from the first split.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import assert from 'node:assert/strict';
import {Duel,playPack} from './duel.mjs';
import {nearHandCopy} from './hand-copy.mjs';
import {reference} from './reference.mjs';
import {digest,positionSlice} from '../../white-sword-nn/loop.mjs';
import {schema,encodePosition} from '../entity.mjs';
const checks=readFileSync(process.argv[2]||new URL('results/probe.jsonl',import.meta.url),'utf8').trim().split('\n').map(line=>JSON.parse(line));
assert.equal(checks.length,12);
const part=Number(process.argv[3]||0),parts=Number(process.argv[4]||1);
assert.ok(Number.isInteger(part)&&Number.isInteger(parts)&&part>=0&&part<parts&&parts<=checks.length);
const s=schema(3);
const py=spawn(process.env.PYTHON||'python3',['-u','oracle.py'],{
  cwd:new URL('.',import.meta.url),stdio:['pipe','pipe','inherit']});
const inputs=createInterface({input:py.stdout})[Symbol.asyncIterator]();
async function score(g,m){
  const {observation:obs}=encodePosition(playPack,g.state,g.actor,g.history,g.first,null,3);
  const slice=(k,d,c)=>Buffer.from(obs.buffer,obs.byteOffset+s[k]*4,d*c*4).toString('base64');
  const q=[m,obs[0],obs[1],slice('entities',s.entityDim,obs[0]),slice('candidates',s.candidateDim,obs[1]),
           slice('pointers',s.pointerDim,obs[1]),slice('actionIndex',1,obs[1])];
  py.stdin.write(JSON.stringify(q)+'\n');
  const answer=await inputs.next();
  if(answer.done)throw Error('Oracle closed');
  return JSON.parse(answer.value);
}
async function run(row){
  const {seed,seat,first,model}=row;
  const g=new Duel(seed,first);
  const id=()=>digest(positionSlice(g.state));
  const pick=()=>g.actor!==seat||model==='mirror'?reference(g):g.suggest(model==='start'?'retrain-1':model);
  let decisions=0,split=null,checked=0;
  const changes=[];
  const actions=createHash('sha256');
  while(g.actor!==null){
    const move=pick();
    let index=move.id;
    if(g.actor===seat){
      // Gym.reset advances v2 until the first learner decision.
      if(!decisions)assert.equal(id(),row.opening);
      if(model!=='mirror'&&g.legal().size>1){
        const [exact,scores]=await score(g,model==='start'?0:1);
        checked++;
        if(exact!==index){
          if(!split)split=g.snapshot();
          const margin=Math.abs(scores[exact]-scores[index]);
          const x=nearHandCopy(g.legal().get(index),g.legal().get(exact),g.view(seat).players[seat].hand,margin);
          const duplicate=!!x;
          changes.push({step:g.steps,duplicate,margin,modelMove:x,browserIndex:index,torchIndex:exact});
          index=exact;
        }
      }
      actions.update(id()+'/'+index+'\n');decisions++;
    }
    g.apply(index);
  }
  assert.equal(g.state.winner,row.winner);
  assert.equal(g.steps,row.steps);
  assert.equal(decisions,row.decisions);
  assert.equal(id(),row.final);
  assert.equal(actions.digest('hex'),row.actions);
  if(split){
    g.restore(split);
    while(g.actor!==null)g.apply(pick().id);
  }
  const outcome=g.state.winner===row.winner,steps=g.steps===row.steps;
  console.log(JSON.stringify({seed,seat,first,model,checked,changes,verifiedDigests:true,
    browserWinner:g.state.winner,browserSteps:g.steps,outcome,steps,sameFinalDigest:id()===row.final}));
  if(!outcome||!steps||changes.some(x=>!x.duplicate))process.exitCode=1;
}
try{
  for(const [i,row] of checks.entries())if(i%parts===part)await run(row);
}finally{py.stdin.end()}
