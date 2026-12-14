// Independent call site: feed the compact visible inputs to a PyTorch oracle.
import {readFileSync} from 'node:fs';
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {GymSession} from '../session.mjs';
import {schema} from '../entity.mjs';
import {makeActor} from './actor.mjs';
const s=schema(3), tags=['retrain-1','continue-2'];
const actors=tags.map(tag=>makeActor(JSON.parse(readFileSync(new URL(tag+'.json',import.meta.url))),s));
const py=spawn(process.env.PYTHON||'python3',['-u','oracle.py'],{
  cwd:new URL('.',import.meta.url), stdio:['pipe','pipe','inherit']});
const inputs=createInterface({input:py.stdout})[Symbol.asyncIterator]();
let checked=0,mismatches=0,maxGap=0;
const phases=new Set();
const limit=Number(process.argv[2]||6);
if(!Number.isInteger(limit)||limit<1)throw Error('Expected positive game count');
const seeds=[],duplicates=[];
function printedPlay(a,hand){
  if(a.type!=='play'||a.from)return null;
  const card=hand.find(c=>c.uid===a.uid);
  if(!card)return null;
  const {uid,...rest}=a;
  return {cardId:card.cardId,...rest};
}
const player=new GymSession();
try{
 for(let g=0;g<limit;g++){
  const seed=2711000+g;
  const opts={seed,first:g%2,seat:0,entity:true,entityVersion:3,maxSteps:600};
  player.reset(opts);
  while(!player.endReason){
   const seat=player.actor();
   const view=player.view(0);
   if(view.fault)throw Error(view.error);
   const bytes=Buffer.from(view.obs,'base64');
   const obs=new Float32Array(bytes.buffer,bytes.byteOffset,s.obsDim);
   const mapped=player.mapLegal(),model=seat^(g%2);
   let pick=[...mapped.byIndex.keys()][0];
   if(mapped.byIndex.size>1){
    const ranked=actors[model](obs);
    const ids=ranked.map(r=>r.id);
    if(ids.length!==mapped.byIndex.size||!ids.every(id=>mapped.byIndex.has(id)))throw Error('Index mismatch');
    const span=(k,d,c)=>Buffer.from(obs.buffer,obs.byteOffset+s[k]*4,d*c*4).toString('base64');
    const q=[model,obs[0],obs[1],span('entities',s.entityDim,obs[0]),span('candidates',s.candidateDim,obs[1]),
             span('pointers',s.pointerDim,obs[1]),span('actionIndex',1,obs[1])];
    py.stdin.write(JSON.stringify(q)+'\n');
    const answer=await inputs.next();
    if(answer.done)throw Error('No PyTorch score');
    const [reference,logits]=JSON.parse(answer.value);
    pick=ranked[0].id;
    if(pick!==reference){
     const hand=player.state.players[seat].hand;
     const left=printedPlay(mapped.byIndex.get(pick),hand);
     const right=printedPlay(mapped.byIndex.get(reference),hand);
     const margin=Math.abs(logits[reference]-logits[pick]);
     if(left && JSON.stringify(left)===JSON.stringify(right) && margin<1e-5){
       duplicates.push({seed,step:player.steps,model:tags[model],pick,reference,margin,...left});
     }else{
       mismatches++;
       console.error('different action',seed,player.steps,model,pick,reference);
     }
    }
    for(const r of ranked)maxGap=Math.max(maxGap,Math.abs(r.logit-logits[r.id]));
    checked++;phases.add(view.pendingKind||view.phase);
   }
   player.applyIndex(pick);
  }
  if(player.endReason!=='normal')throw Error(player.error||player.endReason);
  seeds.push({seed,winner:player.state.winner,steps:player.steps});
  console.error(JSON.stringify({g,checked,mismatches,maxGap}));
 }
}finally{py.stdin.end();}
console.log(JSON.stringify({seeds,checked,exact:checked-duplicates.length-mismatches,duplicates,mismatches,maxGap,phases:[...phases]},null,2));
if(mismatches||!(maxGap<0.0001))process.exitCode=1;
