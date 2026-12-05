// Resident bridge to the Universal V2 engine. One process serves a match for
// its whole episode. The Python env never restarts it between decisions.
import {createServer} from 'node:net';
import {performance} from 'node:perf_hooks';
import {pathToFileURL} from 'node:url';
import {chooseWhiteSwordAction} from '../../dist/universal-v2/white-sword-ai/choose.mjs';
import {BLEND_HARD_CAP,BLEND_SCALE} from '../../dist/universal-v2/white-sword-ai/constants.mjs';
import {getDeck} from '../../dist/universal-v2/white-sword-ai/deck.mjs';
import {observeActor} from '../../dist/universal-v2/white-sword-ai/observe.mjs';
import {matchRules,newComparedMatch} from '../../dist/universal-v2/ai-v3/opening.mjs';
import {dispatchUniversalAction,universalEnergyByColor} from '../../dist/universal-v2/engine.mjs';
import {LOOP_LIMIT,MAX_STEPS} from '../white-sword-nn/constants.mjs';
import {encodeDecision,visibleIndex} from '../white-sword-nn/encode.mjs';
import {digest,noteProgress,positionSlice} from '../white-sword-nn/loop.mjs';
import {greedyIndex,loadNet,scoreActions} from '../white-sword-nn/net.mjs';
import {loadOfficialV2} from '../white-sword-nn/play.mjs';
import {
 ACTION_DIM,ACTION_FAMILIES,ContractError,HISTORY_CAP,OBS_DIM,canonicalAction,
 encodeObservation,legalActionMap,publicShape
} from './encode.mjs';

const DECK=getDeck('white-sword');
const PACK=DECK.pack;
const COUNTS=DECK.counts;
const RULES=matchRules('official');
const POLICIES=new Set(['random','rule','official-v2','frozen-a','ppo-b']);
const WEIGHTS={
 'frozen-a':'training/white-sword-nn/weights/round2/a-frozen.json',
 'ppo-b':'training/white-sword-nn/weights/round6/line-2/actor-after-96.json'
};
const NETS=new Map();
const RANK=new Map([
 ['attack',0],['raid',1],['event',2],['activate',3],['play',4],['move',5],['extraDraw',6]
]);

function mulberry32(seed){
 let value=seed>>>0;
 return function rng(){
  value|=0;value=value+0x6D2B79F5|0;
  let next=Math.imul(value^value>>>15,1|value);
  next=next+Math.imul(next^next>>>7,61|next)^next;
  return ((next^next>>>14)>>>0)/4294967296;
 };
}
function ruleRank(action){
 if(action.type==='chooseBlock'&&action.uid)return 7;
 if(action.type==='chooseTrigger'&&action.mode!=='skip')return 8;
 if(action.type==='next')return 20;
 if(action.uid==null||action.mode==='skip'||action.mode==='decline'||action.mode==='redraw')return 30;
 return RANK.get(action.type)??15;
}
export function ruleIndex(mapped){
 let best=null;
 let bestScore=Infinity;
 for(const [index,action] of mapped.byIndex){
  const score=ruleRank(action)*100000+index;
  if(score<bestScore){bestScore=score;best=index;}
 }
 return best;
}
function netFor(name){
 if(!NETS.has(name))NETS.set(name,loadNet(WEIGHTS[name]));
 return NETS.get(name);
}

export class GymSession{
 constructor(){
  this.maxSteps=MAX_STEPS;
  this.debug=false;
  this.history=[];
  this.loop={last:'',repeats:0};
  this.endReason=null;
  this.fault=false;
  this.error=null;
  this.steps=0;
  this.seat=0;
  this.first=0;
  this.policySeed=1;
  this.matchSeed=1;
  this.rng=mulberry32(1);
  this.state=null;
  this.shapes=[];
  this.lastChoice='';
  this.lastType='';
  this.lastLine='';
  this.decisionKind='';
  this.learnerOpportunity=null;
  this.learnerChoice='';
  this.learnerLine='';
  this.learnerDecision='';
  this.coverage=false;
  this.learnerCoverage=null;
  this.earlyTurns=[];
 }
 reset({seed,first,seat=0,policySeed,maxSteps=MAX_STEPS,debug=false,coverage=false}={}){
  if(!Number.isInteger(seed))throw new ContractError('bad-seed');
  if(first!==0&&first!==1)throw new ContractError('bad-first');
  if(seat!==0&&seat!==1)throw new ContractError('bad-seat');
  this.matchSeed=seed;
  this.first=first;
  this.seat=seat;
  this.policySeed=Number.isInteger(policySeed)?policySeed:(seed^0xA5A5A5A5);
  this.maxSteps=maxSteps;
  this.debug=debug===true;
  this.history=[];
  this.loop={last:'',repeats:0};
  this.endReason=null;
  this.fault=false;
  this.error=null;
  this.steps=0;
  this.rng=mulberry32(this.policySeed);
  this.shapes=[];
  this.lastChoice='';
  this.lastType='';
  this.lastLine='';
  this.decisionKind='';
  this.learnerOpportunity=null;
  this.learnerChoice='';
  this.learnerLine='';
  this.learnerDecision='';
  this.coverage=coverage===true;
  this.learnerCoverage=null;
  this.earlyTurns=[];
  this.state=newComparedMatch([PACK,PACK],[COUNTS,COUNTS],seed,first,RULES);
  noteProgress(this.loop,this.state);
  return this.view(0);
 }
 actor(){
  if(!this.state||this.state.status!=='playing')return null;
  return this.state.pending?.player??this.state.active;
 }
 fail(error){
  this.endReason='engine_error';
  this.fault=true;
  this.error=error instanceof ContractError?error.message:String(error?.message||error);
  if(/[01]-\d+/.test(this.error))this.error=this.error.replace(/[01]-\d+/g,'#');
 }
 mapLegal(){
  try{
   const mapped=legalActionMap(PACK,this.state);
   this.shapes=[...mapped.byIndex.values()].map(publicShape);
   return mapped;
  }catch(error){this.fail(error);return null;}
 }
 choose(policy,mapped){
  if(!POLICIES.has(policy)){this.fail(new ContractError('unknown-policy',policy));return null;}
  if(policy==='random'){
   const indexes=[...mapped.byIndex.keys()];
   return indexes[Math.floor(this.rng()*indexes.length)];
  }
  if(policy==='rule')return ruleIndex(mapped);
  const actor=this.actor();
  let action=null;
  try{
   if(policy==='official-v2'){
    const picked=chooseWhiteSwordAction(PACK,this.state,{
     actor,model:loadOfficialV2(),mode:'blend',hardCap:BLEND_HARD_CAP,scale:BLEND_SCALE,
     explore:0,seed:this.matchSeed,step:this.steps,timeoutMs:60000
    });
    action=picked?.action||null;
   }else{
    const observation=observeActor(PACK,this.state,actor);
    const encoded=encodeDecision(observation,actor,mapped.legal,this.history);
    const scores=scoreActions(netFor(policy),encoded.state,encoded.actions);
    action=mapped.legal[greedyIndex(scores,mapped.legal)];
   }
  }catch(error){this.fail(error);return null;}
  const found=[...mapped.byIndex.entries()].find(([,item])=>canonicalAction(item)===canonicalAction(action));
  if(!found){
   this.endReason='illegal';
   this.fault=true;
   this.error='policy-not-legal';
   return null;
  }
  return found[0];
 }
 applyIndex(index){
  if(this.endReason||this.state?.status!=='playing')return 0;
  const mapped=this.mapLegal();
  if(!mapped)return 0;
  const action=mapped.byIndex.get(index);
  if(!action){
   this.endReason='illegal';
   this.fault=true;
   this.error='illegal-action';
   return 0;
  }
  return this.applyAction(action,mapped.actor);
 }
 applyAction(action,actor){
  this.decisionKind=this.state.pending?.kind||this.state.phase||'';
  this.lastChoice=publicShape(action);
  this.lastType=(action.type||'')+(action.mode?'/'+action.mode:'');
  this.lastLine=action.line==='energy'?'energy':action.line==='front'?'front':
   action.type==='move'?'front':action.type==='step'?'energy':
   (action.type==='raid'||action.type==='play'||action.type==='chooseTrigger')?'front':'';
  let next;
  try{next=dispatchUniversalAction(PACK,this.state,action,{actor});}
  catch(error){this.fail(error);return 0;}
  if(next)this.state=next;
  this.steps++;
  this.recordHistory(actor,action);
  if(this.fault)return 1;
  if(this.state.status==='finished'){
   if(this.state.winner!==0&&this.state.winner!==1){
    this.endReason='engine_error';
    this.fault=true;
    this.error='finished-without-winner';
   }else this.endReason='normal';
   return 1;
  }
  const progress=noteProgress(this.loop,this.state);
  if(progress.stop||progress.repeats>=LOOP_LIMIT){
   this.endReason='repeated_position';
   return 1;
  }
  if(this.steps>=this.maxSteps){
   this.endReason='step_cap';
   return 1;
  }
  return 1;
 }
 recordHistory(actor,action){
  const opp=actor===0?1:0;
  let cardId='';
  try{
   const observation=observeActor(PACK,this.state,opp);
   const index=visibleIndex(observation,opp);
   const card=index.get(action?.uid)||index.get(action?.baseUid)||null;
   cardId=card?.faceDown&&!card.cardId?'':(card?.cardId||'');
  }catch(error){this.fail(error);return;}
  if(/[01]-\d+/.test(cardId))cardId='';
  const step={
   actor,type:action.type||'',mode:typeof action.mode==='string'?action.mode:'',
   line:action.line==='front'||action.line==='energy'?action.line:'',
   slot:Number.isInteger(action.slot)?action.slot:null,cardId,public:true
  };
  this.history.push(step);
  if(this.history.length>HISTORY_CAP)this.history.shift();
 }
 advance(policy){
  let applied=0;
  while(this.state?.status==='playing'&&!this.endReason&&this.actor()!==this.seat){
   const mapped=this.mapLegal();
   if(!mapped)break;
   const index=this.choose(policy,mapped);
   if(index==null)break;
   applied+=this.applyIndex(index);
   if(applied>800){this.fail(new ContractError('advance-guard'));break;}
  }
  return applied;
 }
 learner(index){
  if(this.actor()!==this.seat){
   this.endReason='illegal';
   this.fault=true;
   this.error='not-learner-turn';
   return 0;
  }
  const mapped=this.mapLegal();
  const chosen=mapped?.byIndex.get(index)||null;
  this.learnerOpportunity=mapped?summarizeLegal(mapped):null;
  this.learnerChoice=chosen?actionKey(chosen):'';
  this.learnerLine=actionLine(chosen);
  this.learnerDecision=this.state?.pending?.kind||this.state?.phase||'';
  this.learnerCoverage=this.coverage?this.noteCoverage(mapped):null;
  return this.applyIndex(index);
 }
 noteCoverage(mapped){
  if(!this.coverage||!mapped||this.actor()!==this.seat)return null;
  const actor=this.seat;
  const player=this.state.players[actor];
  const produced=universalEnergyByColor(PACK,this.state,actor);
  const apReady=player.apCards.filter(card=>card?.ready).length;
  const pending=!!this.state.pending;
  const phase=this.state.phase||'';
  const windowOpen=phase==='main'&&!pending;
  const legal=[...mapped.byIndex.values()];
  const raidLegal=new Set(legal.filter(action=>action.type==='raid'&&!action.from).map(action=>action.uid));
  const eventLegal=new Set(legal.filter(action=>action.type==='event'&&!action.from).map(action=>action.uid));
  let playFront=0;
  let playEnergy=0;
  for(const action of legal){
   if(action.type!=='play'||action.from)continue;
   if(action.line==='front')playFront++;
   else if(action.line==='energy')playEnergy++;
  }
  const bases=[];
  for(const line of ['front','energy']){
   for(const card of player[line]){
    if(!card||card.faceDown||card.stack?.length)continue;
    const printed=PACK.cards[card.cardId];
    if(!printed||printed.type!=='character'||printed.raidName)continue;
    bases.push(printed.name);
   }
  }
  const raid={seen:0,legal:0,not_window:0,no_base:0,energy:0,ap:0,other:0,by_id:{}};
  const event={seen:0,legal:0,not_window:0,energy:0,ap:0,unmet:0,by_id:{}};
  for(const card of player.hand){
   const printed=PACK.cards[card.cardId];
   if(!printed)continue;
   if(printed.raidName||printed.raidTrait){
    const bucket=raidBucket(printed,raidLegal.has(card.uid),windowOpen,bases,produced,apReady);
    addBucket(raid,printed.id,bucket);
   }
   if(printed.type==='event'){
    const bucket=eventBucket(printed,eventLegal.has(card.uid),windowOpen,produced,apReady);
    addBucket(event,printed.id,bucket);
   }
  }
  const energyIds=zoneIds(player.energy);
  const frontIds=zoneIds(player.front);
  let early=null;
  if(windowOpen&&!this.earlyTurns.includes(this.state.turn)&&this.earlyTurns.length<3){
   this.earlyTurns.push(this.state.turn);
   early={
    index:this.earlyTurns.length,
    turn:this.state.turn,
    energy:energyIds.length,
    front:frontIds.length,
    green:produced.green||0,
    ap:apReady,
    energyIds,frontIds
   };
  }
  return {
   phase,window:windowOpen,turn:this.state.turn??null,
   apReady,green:produced.green||0,
   energy:energyIds.length,front:frontIds.length,
   playFront,playEnergy,raid,event,early
  };
 }
 turn(index,policy){
  const applied=this.learner(index);
  if(this.endReason||!applied)return applied;
  return applied+this.advance(policy);
 }
 view(engineSteps){
  const ended=!!this.endReason;
  // A finished or truncated step is always the learner's own public view.
  // The opponent's mask is not returned with that step.
  const audience=ended?this.seat:(this.actor()??this.seat);
  let observation=null;
  let mapped=null;
  if(!this.fault&&this.state){
   try{
    observation=encodeObservation(PACK,this.state,audience,this.history,this.first);
    if(this.state.status==='playing'&&!ended&&this.actor()===audience)
     mapped=legalActionMap(PACK,this.state);
   }catch(error){this.fail(error);}
  }
  const mask=Buffer.alloc(ACTION_DIM);
  if(mapped)for(const index of mapped.byIndex.keys())mask[index]=1;
  const obs=observation||new Float32Array(OBS_DIM);
  const body={
   ok:true,actor:this.state?.status==='playing'&&!this.endReason?this.actor():null,
   seat:this.seat,first:this.first,status:this.state?.status||'error',
   winner:this.endReason==='normal'?this.state.winner:null,
   endReason:this.endReason,fault:this.fault,error:this.error,steps:this.steps,
   engineSteps,engineTotal:this.steps,legalCount:mapped?mapped.byIndex.size:0,
   active:this.state?.active??null,
   opportunity:this.learnerOpportunity,
   learnerChoice:this.learnerChoice||'',
   learnerLine:this.learnerLine||'',
   learnerDecision:this.learnerDecision||'',
   ...(this.coverage?{coverage:this.learnerCoverage}:{}),
   actionDim:ACTION_DIM,obsDim:OBS_DIM,
   obs:Buffer.from(obs.buffer,obs.byteOffset,obs.byteLength).toString('base64'),
   mask:mask.toString('base64'),
   decision:this.decisionKind||this.state?.pending?.kind||this.state?.phase||'',
   turn:this.state?.turn??null,
   lastChoice:this.lastChoice||'',
   lastType:this.lastType||'',
   lastLine:this.lastLine||''
  };
  if(this.fault)body.shapes=this.shapes;
  if(this.debug&&this.state)body.digest=digest(positionSlice(this.state));
  return body;
 }
}

function zoneIds(zone){
 const ids=[];
 for(const card of zone){
  if(!card||card.faceDown)continue;
  const printed=PACK.cards[card.cardId];
  if(printed?.id)ids.push(printed.id);
 }
 return ids;
}
function addBucket(total,id,bucket){
 total.seen++;
 total[bucket]++;
 const row=total.by_id[id]||(total.by_id[id]={seen:0,legal:0,not_window:0,no_base:0,energy:0,ap:0,other:0,unmet:0});
 row.seen++;
 row[bucket]++;
}
function raidBucket(printed,legal,windowOpen,bases,produced,apReady){
 if(legal)return 'legal';
 if(!windowOpen)return 'not_window';
 const names=printed.raidBaseNames||[];
 if(!names.some(name=>bases.includes(name)))return 'no_base';
 if((printed.energy||0)>((produced||{})[printed.color]||0))return 'energy';
 if((printed.ap||0)>apReady)return 'ap';
 return 'other';
}
function eventBucket(printed,legal,windowOpen,produced,apReady){
 if(legal)return 'legal';
 if(!windowOpen)return 'not_window';
 if((printed.energy||0)>((produced||{})[printed.color]||0))return 'energy';
 if((printed.ap||0)>apReady)return 'ap';
 return 'unmet';
}
function actionKey(action){
 return (action?.type||'')+(action?.mode?'/'+action.mode:'');
}
function actionLine(action){
 if(!action)return '';
 if(action.line==='energy')return 'energy';
 if(action.line==='front')return 'front';
 if(action.type==='move')return 'front';
 if(action.type==='step')return 'energy';
 return '';
}
function summarizeLegal(mapped){
 const types={};
 for(const action of mapped.byIndex.values()){
  const key=actionKey(action);
  types[key]=(types[key]||0)+1;
 }
 const keys=Object.keys(types);
 const forcedPhase=keys.length===1&&keys[0]==='next';
 return {
  types,forcedPhase,choicePass:!!types.next&&!forcedPhase,
  legalCount:mapped.byIndex.size
 };
}

function writeFrame(stream,payload){
 const body=Buffer.from(JSON.stringify(payload));
 const head=Buffer.alloc(4);
 head.writeUInt32BE(body.length);
 stream.write(Buffer.concat([head,body]));
}
function readFrames(stream,onFrame){
 let buf=Buffer.alloc(0);
 stream.on('data',chunk=>{
  buf=Buffer.concat([buf,chunk]);
  while(buf.length>=4){
   const size=buf.readUInt32BE(0);
   if(size>8_000_000)throw new ContractError('frame-too-large');
   if(buf.length<4+size)break;
   const json=buf.subarray(4,4+size).toString('utf8');
   buf=buf.subarray(4+size);
   onFrame(JSON.parse(json));
  }
 });
}
function handle(session,request){
 const started=performance.now();
 const cmd=request?.cmd;
 let engineSteps=0;
 if(cmd==='ping')return {ok:true,pong:true,actionDim:ACTION_DIM,obsDim:OBS_DIM,engineMs:0};
 if(cmd==='spec')return {
  ok:true,actionDim:ACTION_DIM,obsDim:OBS_DIM,
  families:ACTION_FAMILIES,pendingNote:'fixed catalogs',engineMs:0
 };
 if(cmd==='reset'){
  session.reset(request);
  if(request.advance===true&&!session.endReason)engineSteps=session.advance(request.policy||'rule');
 } else if(cmd==='step')engineSteps=session.applyIndex(request.index);
 else if(cmd==='learner')engineSteps=session.learner(request.index);
 else if(cmd==='advise'){
  if(!POLICIES.has(request.policy))return {ok:false,fault:true,endReason:'engine_error',error:'unknown-policy'};
  if(session.actor()!==session.seat){
   session.endReason='illegal';
   session.fault=true;
   session.error='not-learner-turn';
   return {ok:false,fault:true,endReason:'illegal',error:'not-learner-turn'};
  }
  const mapped=session.mapLegal();
  const index=mapped?session.choose(request.policy,mapped):null;
  if(session.fault||index==null){
   return {ok:false,fault:true,endReason:session.endReason||'illegal',error:session.error||'no-advice'};
  }
  return {ok:true,index,endReason:null,fault:false};
 }
 else if(cmd==='advance')engineSteps=session.advance(request.policy||'rule');
 else if(cmd==='turn')engineSteps=session.turn(request.index,request.policy||'rule');
 else if(cmd==='one'){
  const mapped=session.mapLegal();
  if(mapped){
   const index=session.choose(request.policy||'rule',mapped);
   if(index!=null)engineSteps=session.applyIndex(index);
  }
 }
 else if(cmd==='shapes'){
  const mapped=session.mapLegal();
  return {ok:!session.fault,shapes:mapped?[...mapped.byIndex.values()].map(publicShape):[],
   endReason:session.endReason,error:session.error};
 }else if(cmd==='catalog'){
  const mapped=session.mapLegal();
  const catalog=[];
  if(mapped)for(const [index,action] of mapped.byIndex){
   catalog.push({index,type:action?.type||'',mode:typeof action?.mode==='string'?action.mode:''});
  }
  return {
   ok:!session.fault,catalog,actor:session.actor(),active:session.state?.active??null,
   decision:session.state?.pending?.kind||session.state?.phase||'',
   endReason:session.endReason,error:session.error
  };
 }else return {ok:false,error:'unknown-command',endReason:'engine_error',fault:true};
 const view=session.view(engineSteps);
 view.engineMs=performance.now()-started;
 return view;
}

export function bootDimensions(){
 const session=new GymSession();
 session.reset({seed:1,first:0,seat:0,policySeed:2,maxSteps:1,debug:false});
 if(!OBS_DIM)throw new Error('observation width missing');
 return {actionDim:ACTION_DIM,obsDim:OBS_DIM};
}

function serveStream(input,output){
 const session=new GymSession();
 bootDimensions();
 readFrames(input,request=>{
  try{writeFrame(output,handle(session,request));}
  catch(error){
   writeFrame(output,{ok:false,fault:true,endReason:'engine_error',error:String(error?.message||error)});
  }
 });
 input.on('error',error=>process.stderr.write(String(error?.message||error)+'\n'));
}
function serveTcp(){
 const server=createServer(socket=>serveStream(socket,socket));
 server.listen(0,'127.0.0.1',()=>process.stderr.write('PORT '+server.address().port+'\n'));
}
function serveOnce(){
 const session=new GymSession();
 bootDimensions();
 readFrames(process.stdin,request=>{
  try{writeFrame(process.stdout,handle(session,request));}
  catch(error){
   writeFrame(process.stdout,{ok:false,fault:true,endReason:'engine_error',error:String(error?.message||error)});
  }
  setTimeout(()=>process.exit(0),20);
 });
}

const invoked=process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href;
if(invoked){
 const mode=process.argv[2]||'--stdio';
 if(mode==='--tcp')serveTcp();
 else if(mode==='--once')serveOnce();
 else serveStream(process.stdin,process.stdout);
}
