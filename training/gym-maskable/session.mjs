// Resident bridge to the Universal V2 engine. One process serves a match for
// its whole episode. The Python env never restarts it between decisions.
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {createServer} from 'node:net';
import {performance} from 'node:perf_hooks';
import {pathToFileURL} from 'node:url';
import {chooseWhiteSwordAction} from '../../dist/universal-v2/white-sword-ai/choose.mjs';
import {BLEND_HARD_CAP,BLEND_SCALE} from '../../dist/universal-v2/white-sword-ai/constants.mjs';
import {getDeck} from '../../dist/universal-v2/white-sword-ai/deck.mjs';
import {observeActor} from '../../dist/universal-v2/white-sword-ai/observe.mjs';
import {matchRules,newComparedMatch} from '../../dist/universal-v2/ai-v3/opening.mjs';
import {UNIVERSAL_V2_VERSION,dispatchUniversalAction,freezeUniversalMatch,universalEnergyByColor} from '../../dist/universal-v2/engine.mjs';
import {LOOP_LIMIT,MAX_STEPS} from '../white-sword-nn/constants.mjs';
import {encodeDecision,visibleIndex} from '../white-sword-nn/encode.mjs';
import {digest,noteProgress,positionSlice} from '../white-sword-nn/loop.mjs';
import {greedyIndex,loadNet,scoreActions} from '../white-sword-nn/net.mjs';
import {loadOfficialV2} from '../white-sword-nn/play.mjs';
import {
 ACTION_DIM,ACTION_FAMILIES,ContractError,HISTORY_CAP,OBS_DIM,assertObservationMatches,
 canonicalAction,encodeObservation,legalActionMap,observationLayout,publicShape
} from './encode.mjs';
import {encodePosition,schema as entitySchema} from './entity.mjs';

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

function bridgeSha(session){
 return createHash('sha256').update(JSON.stringify({
  history:session.history,
  loop:session.loop,
  steps:session.steps,
  policyRng:session.rng.state>>>0,
  earlyTurns:session.earlyTurns,
  earlyByActor:session.earlyByActor,
  matchSeed:session.matchSeed,
  policySeed:session.policySeed,
  seat:session.seat,
  first:session.first,
  maxSteps:session.maxSteps,
  entityVersion:session.entityVersion,
  entityMode:session.entityMode,
  debug:session.debug,
  coverage:session.coverage,
  trace:session.trace,
  lastChoice:session.lastChoice,
  lastType:session.lastType,
  lastLine:session.lastLine,
  decisionKind:session.decisionKind,
  learnerChoice:session.learnerChoice,
  learnerLine:session.learnerLine,
  learnerDecision:session.learnerDecision,
  learnerBlock:session.learnerBlock
 })).digest('hex');
}

function mulberry32(seed){
 let value=seed>>>0;
 function rng(){
  value|=0;value=value+0x6D2B79F5|0;
  let next=Math.imul(value^value>>>15,1|value);
  next=next+Math.imul(next^next>>>7,61|next)^next;
  rng.state=value>>>0;
  return ((next^next>>>14)>>>0)/4294967296;
 }
 rng.state=value>>>0;
 return rng;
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
  this.learnerBlock='';
  this.coverage=false;
  this.trace=false;
  this.learnerCoverage=null;
  this.learnerTrace=null;
  this.earlyTurns=[];
  this.earlyByActor=[[],[]];
  this.entityMode=false;
  this.entityVersion=2;
  this.failNextView=null;
  this.pendingEcho=false;
 }
 actionWidth(){
  return this.entityMode?entitySchema(this.entityVersion).actionDim:ACTION_DIM;
 }
 reset({seed,first,seat=0,policySeed,maxSteps=MAX_STEPS,debug=false,coverage=false,trace=false,entity=false,entityVersion=2}={}){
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
  this.learnerBlock='';
  this.coverage=coverage===true;
  this.trace=trace===true;
  this.learnerCoverage=null;
  this.learnerTrace=null;
  this.earlyTurns=[];
  this.earlyByActor=[[],[]];
  this.entityMode=entity===true;
  this.entityVersion=entity===true&&entityVersion===3?3:2;
  this.failNextView=null;
  this.pendingEcho=false;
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
   const mapped=legalActionMap(PACK,this.state,this.entityVersion);
   this.shapes=[...mapped.byIndex.values()].map(publicShape);
   return mapped;
  }catch(error){
   this.preAction=freezeUniversalMatch(this.state);
   this.attemptedAction='unrecorded';
   this.fail(error);return null;
  }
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
   this.preAction=freezeUniversalMatch(this.state);
   this.attemptedAction='unrecorded';
   this.endReason='illegal';
   this.fault=true;
   this.error='illegal-action';
   return 0;
  }
  return this.applyAction(action,mapped.actor);
 }
 applyAction(action,actor){
  this.attemptedAction=action;
  this.preAction=freezeUniversalMatch(this.state);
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
  this.learnerBlock=blockChoice(chosen);
  this.learnerDecision=this.state?.pending?.kind||this.state?.phase||'';
  this.learnerCoverage=this.coverage?this.noteCoverage(mapped):null;
  this.learnerTrace=this.trace&&mapped?this.noteTrace(mapped,chosen):null;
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
 noteTrace(mapped,action){
  const actor=this.actor();
  const checked=assertObservationMatches(PACK,this.state,actor,this.history,this.first);
  const player=this.state.players[actor];
  const acted=actedCard(player,action);
  let moveLegal=false;
  let raidLegal=false;
  let eventLegal=false;
  let playEnergyLegal=false;
  let extraDrawLegal=false;
  for(const item of mapped.byIndex.values()){
   if(item.type==='move')moveLegal=true;
   else if(item.type==='raid'&&!item.from)raidLegal=true;
   else if(item.type==='event'&&!item.from)eventLegal=true;
   else if(item.type==='play'&&item.line==='energy'&&!item.from)playEnergyLegal=true;
   else if(item.type==='extraDraw')extraDrawLegal=true;
  }
  const hand=[];
  for(const card of player.hand){
   if(!card?.cardId||card.faceDown)continue;
   hand.push(card.cardId);
  }
  return {
   observationOk:true,
   phase:checked.phase,
   pending:this.state.pending?.kind||'',
   turn:this.state.turn??null,
   early:this.earlyMark(actor),
   green:checked.green,
   apReady:checked.ap,
   window:this.state.phase==='main'&&!this.state.pending,
   legalCount:mapped.byIndex.size,
   moveLegal,raidLegal,eventLegal,playEnergyLegal,extraDrawLegal,
   energy:linePublic(player.energy),
   front:linePublic(player.front),
   hand,
   type:action?.type||'',
   mode:typeof action?.mode==='string'?action.mode:'',
   line:action?.line==='energy'||action?.line==='front'?action.line:'',
   slot:Number.isInteger(action?.slot)?action.slot:null,
   cardId:acted.id,
   cardGen:acted.gen,
   layout:observationLayout()
  };
 }
 earlyMark(actor){
  const windowOpen=this.state.phase==='main'&&!this.state.pending;
  if(!windowOpen)return 0;
  const turns=this.earlyByActor[actor];
  const turn=this.state.turn;
  if(!turns.includes(turn)&&turns.length<3)turns.push(turn);
  const index=turns.indexOf(turn);
  return index<0?0:index+1;
 }
 collectMirror({seed,first,file,maxSteps=MAX_STEPS,store=true,paired=false}={}){
  const storeBin=store!==false;
  const binPath=storeBin?teacherFile(file):'';
  const metaPath=storeBin?binPath.replace(/\.bin$/,'')+'.json':'';
  const pairPath=storeBin&&paired===true?binPath.replace(/\.bin$/,'')+'.pair':'';
  this.reset({
   seed,first,seat:0,policySeed:(seed^0xA5A5A5A5)>>>0,
   maxSteps,debug:false,coverage:false,trace:false
  });
  const fd=storeBin&&!pairPath?fs.openSync(binPath,'w'):0;
  const pairFd=pairPath?fs.openSync(pairPath,'w'):0;
  if(pairFd)writePairPreamble(pairFd);
  const decisions=[];
  try{
   while(this.state?.status==='playing'&&!this.endReason){
    const actor=this.actor();
    const mapped=this.mapLegal();
    if(!mapped)break;
    const checked=assertObservationMatches(PACK,this.state,actor,this.history,this.first);
    const index=this.choose('official-v2',mapped);
    if(index==null||!mapped.byIndex.has(index))break;
    const action=mapped.byIndex.get(index);
    const obs=encodeObservation(PACK,this.state,actor,this.history,this.first);
    const mask=Buffer.alloc(ACTION_DIM);
    for(const key of mapped.byIndex.keys())mask[key]=1;
    if(mask[index]!==1)throw new ContractError('teacher-mask');
    if(fd){
     const record=Buffer.alloc(OBS_DIM*4+ACTION_DIM+4);
     Buffer.from(obs.buffer,obs.byteOffset,obs.byteLength).copy(record,0);
     mask.copy(record,OBS_DIM*4);
     record.writeInt32LE(index,OBS_DIM*4+ACTION_DIM);
     fs.writeSync(fd,record);
    }
    if(pairFd){
     const encoded=encodePosition(PACK,this.state,actor,this.history,this.first,mapped);
     writePairRecord(pairFd,obs,mask,index,encoded);
    }
    const trace=this.noteTrace(mapped,action);
    decisions.push({
     actor,seed,first,step:decisions.length,
     phase:trace.phase,pending:trace.pending,turn:trace.turn,early:trace.early,
     green:trace.green,apReady:trace.apReady,window:trace.window,
     legalCount:trace.legalCount,forced:trace.legalCount===1,
     moveLegal:trace.moveLegal,raidLegal:trace.raidLegal,
     eventLegal:trace.eventLegal,playEnergyLegal:trace.playEnergyLegal,
     extraDrawLegal:trace.extraDrawLegal,
     type:trace.type,mode:trace.mode,line:trace.line,slot:trace.slot,
     cardId:trace.cardId,cardGen:trace.cardGen,
     energy:trace.energy,front:trace.front,hand:trace.hand,
     observationOk:checked.green===trace.green
    });
    this.applyIndex(index);
   }
  }finally{
   if(fd)fs.closeSync(fd);
   if(pairFd)fs.closeSync(pairFd);
  }
  const types={};
  for(const row of decisions)types[row.type]=(types[row.type]||0)+1;
  if(storeBin){
   fs.writeFileSync(metaPath,JSON.stringify({
    seed,first,endReason:this.endReason,winner:this.state?.winner??null,
    steps:this.steps,decisions
   }));
  }
  return {
   ok:!this.fault,fault:this.fault,endReason:this.endReason,error:this.error,
   winner:this.state?.winner??null,steps:this.steps,
   decisions:storeBin?decisions.length:decisions,
   decisionCount:decisions.length,
   binPath,metaPath,pairPath,recordBytes:OBS_DIM*4+ACTION_DIM+4,
   obsDim:OBS_DIM,actionDim:ACTION_DIM,types
  };
 }
 turn(index,policy){
  const applied=this.learner(index);
  if(this.endReason||!applied)return applied;
  return applied+this.advance(policy);
 }
 // Diagnostic copy. It does not dispatch an action or draw a new match.
 capture(){
  if(this.failNextView)throw new ContractError('capture','pending-probe');
  if(this.fault||this.endReason||this.state?.status!=='playing')throw new ContractError('capture','not-playing');
  const snapshot={
   version:UNIVERSAL_V2_VERSION,
   engineBehavior:'front-rest-lock-any-zone',
   match:freezeUniversalMatch(this.state),
   history:JSON.parse(JSON.stringify(this.history)),
   loop:JSON.parse(JSON.stringify(this.loop)),
   endReason:this.endReason,
   fault:this.fault,
   error:this.error,
   steps:this.steps,
   seat:this.seat,
   first:this.first,
   policySeed:this.policySeed,
   matchSeed:this.matchSeed,
   policyRng:this.rng.state>>>0,
   maxSteps:this.maxSteps,
   debug:this.debug,
   lastChoice:this.lastChoice,
   lastType:this.lastType,
   lastLine:this.lastLine,
   decisionKind:this.decisionKind,
   learnerOpportunity:JSON.parse(JSON.stringify(this.learnerOpportunity)),
   learnerChoice:this.learnerChoice,
   learnerLine:this.learnerLine,
   learnerDecision:this.learnerDecision,
   learnerBlock:this.learnerBlock,
   coverage:this.coverage,
   trace:this.trace,
   learnerCoverage:JSON.parse(JSON.stringify(this.learnerCoverage)),
   learnerTrace:JSON.parse(JSON.stringify(this.learnerTrace)),
   earlyTurns:JSON.parse(JSON.stringify(this.earlyTurns)),
   earlyByActor:JSON.parse(JSON.stringify(this.earlyByActor)),
   entityMode:this.entityMode,
   entityVersion:this.entityVersion,
   shapes:JSON.parse(JSON.stringify(this.shapes)),
   preAction:this.preAction?freezeUniversalMatch(this.preAction):null,
   attemptedAction:this.attemptedAction?JSON.parse(JSON.stringify(this.attemptedAction)):null,
   positionDigest:digest(positionSlice(this.state)),
   bridgeSha:bridgeSha(this)
  };
  return snapshot;
 }
 restore(snapshot){
  if(!snapshot||typeof snapshot!=='object')throw new ContractError('restore','snapshot');
  if(snapshot.version!==UNIVERSAL_V2_VERSION)throw new ContractError('restore','version');
  if(snapshot.engineBehavior!=='front-rest-lock-any-zone')throw new ContractError('restore','behavior');
  if(!snapshot.match||typeof snapshot.match!=='object')throw new ContractError('restore','match');
  if(!Number.isInteger(snapshot.policyRng))throw new ContractError('restore','rng');
  if(!Array.isArray(snapshot.history)||!snapshot.loop||typeof snapshot.loop!=='object')
   throw new ContractError('restore','history');
  if(!Number.isInteger(snapshot.steps)||snapshot.endReason||snapshot.fault)
   throw new ContractError('restore','not-playing');
  const match=freezeUniversalMatch(snapshot.match);
  const history=JSON.parse(JSON.stringify(snapshot.history));
  const loop=JSON.parse(JSON.stringify(snapshot.loop));
  this.state=match;
  this.history=history;
  this.loop=loop;
  this.endReason=null;
  this.fault=false;
  this.error=null;
  this.steps=snapshot.steps;
  this.seat=snapshot.seat;
  this.first=snapshot.first;
  this.policySeed=snapshot.policySeed;
  this.matchSeed=snapshot.matchSeed;
  // policyRng is the current internal value. The generator keeps that value in
  // its closure, so writing the state property does not resume the stream.
  this.rng=mulberry32(snapshot.policyRng>>>0);
  this.maxSteps=snapshot.maxSteps;
  this.debug=snapshot.debug===true;
  this.lastChoice=snapshot.lastChoice||'';
  this.lastType=snapshot.lastType||'';
  this.lastLine=snapshot.lastLine||'';
  this.decisionKind=snapshot.decisionKind||'';
  this.learnerOpportunity=JSON.parse(JSON.stringify(snapshot.learnerOpportunity));
  this.learnerChoice=snapshot.learnerChoice||'';
  this.learnerLine=snapshot.learnerLine||'';
  this.learnerDecision=snapshot.learnerDecision||'';
  this.learnerBlock=snapshot.learnerBlock||'';
  this.coverage=snapshot.coverage===true;
  this.trace=snapshot.trace===true;
  this.learnerCoverage=JSON.parse(JSON.stringify(snapshot.learnerCoverage));
  this.learnerTrace=JSON.parse(JSON.stringify(snapshot.learnerTrace));
  this.earlyTurns=JSON.parse(JSON.stringify(snapshot.earlyTurns||[]));
  this.earlyByActor=JSON.parse(JSON.stringify(snapshot.earlyByActor||[[],[]]));
  this.entityMode=snapshot.entityMode===true;
  this.entityVersion=snapshot.entityVersion===3?3:2;
  this.shapes=JSON.parse(JSON.stringify(snapshot.shapes||[]));
  this.preAction=snapshot.preAction?freezeUniversalMatch(snapshot.preAction):null;
  this.attemptedAction=snapshot.attemptedAction?JSON.parse(JSON.stringify(snapshot.attemptedAction)):null;
  this.failNextView=null;
  this.pendingEcho=true;
 }
 view(engineSteps){
  const ended=!!this.endReason;
  // A finished or truncated step is always the learner's own public view.
  // The opponent's mask is not returned with that step.
  const audience=ended?this.seat:(this.actor()??this.seat);
  let observation=null;
  let mapped=null;
  let entityMs=0;
  let encoded=false;
  if(!this.fault&&this.state){
   try{
    if(this.failNextView){
     const code=this.failNextView;
     this.failNextView=null;
     throw new ContractError(code,'51');
    }
    if(this.state.status==='playing'&&!ended&&this.actor()===audience)
     mapped=legalActionMap(PACK,this.state,this.entityVersion);
    if(this.entityMode){
     const startedEncode=performance.now();
     observation=encodePosition(PACK,this.state,audience,this.history,this.first,mapped,this.entityVersion).observation;
     entityMs=performance.now()-startedEncode;
    }else observation=encodeObservation(PACK,this.state,audience,this.history,this.first);
    encoded=true;
   }catch(error){
    this.fail(error);
    if(error instanceof ContractError&&/-cap$|collision|scatter/.test(error.code||''))
     this.endReason='representation';
    observation=null;
    mapped=null;
    encoded=false;
   }
  }
  const width=this.actionWidth();
  const mask=Buffer.alloc(width);
  if(mapped)for(const index of mapped.byIndex.keys()){
   if(index<0||index>=width)throw new ContractError('scatter-index',String(index));
   mask[index]=1;
  }
  const obsWidth=this.entityMode?entitySchema(this.entityVersion).obsDim:OBS_DIM;
  const body={
   ok:true,actor:this.state?.status==='playing'&&!this.endReason?this.actor():null,
   seat:this.seat,first:this.first,status:this.state?.status||'error',
   winner:this.endReason==='normal'?this.state.winner:null,
   endReason:this.endReason,fault:this.fault,error:this.error,steps:this.steps,
   engineSteps,engineTotal:this.steps,legalCount:mapped?mapped.byIndex.size:0,
   active:this.state?.active??null,
   phase:this.state?.phase||'',
   pendingKind:this.state?.pending?.kind||'',
   opportunity:this.learnerOpportunity,
   learnerChoice:this.learnerChoice||'',
   learnerLine:this.learnerLine||'',
   learnerDecision:this.learnerDecision||'',
   learnerBlock:this.learnerBlock||'',
   ...(this.coverage?{coverage:this.learnerCoverage}:{}),
   ...(this.trace?{trace:this.learnerTrace}:{}),
   actionDim:width,obsDim:obsWidth,entityMs,encoded,
   ...(encoded?{obs:Buffer.from(observation.buffer,observation.byteOffset,observation.byteLength).toString('base64')}:{}),
   mask:mask.toString('base64'),
   decision:this.decisionKind||this.state?.pending?.kind||this.state?.phase||'',
   turn:this.state?.turn??null,
   lastChoice:this.lastChoice||'',
   lastType:this.lastType||'',
   lastLine:this.lastLine||''
  };
  if(this.fault){
   body.shapes=this.shapes;
   body.debug=faultDebug(this);
  }
  if(this.debug&&this.state)body.digest=digest(positionSlice(this.state));
  if(this.pendingEcho){
   body.echo={
    positionDigest:digest(positionSlice(this.state)),
    bridgeSha:bridgeSha(this),
    steps:this.steps,
    policyRng:this.rng.state>>>0,
    historyCount:this.history.length,
    matchSeed:this.matchSeed,
    seat:this.seat,
    first:this.first
   };
   this.pendingEcho=false;
  }
  return body;
 }
}

function faultDebug(session){
 const before=session.preAction||freezeUniversalMatch(session.state);
 const action=session.attemptedAction||'unrecorded';
 const policyRng=session.rng?.state??'unrecorded';
 if(!before)return {
  engineVersion:UNIVERSAL_V2_VERSION,engineBehavior:'front-rest-lock-any-zone',program:'unrecorded',
  packVersion:'unrecorded',packIds:'unrecorded',packVersions:'unrecorded',
  action,before:'unrecorded',pending:'unrecorded',effectQueue:'unrecorded',rng:'unrecorded',policyRng
 };
 return {
  engineVersion:before.version||UNIVERSAL_V2_VERSION,
  engineBehavior:'front-rest-lock-any-zone',
  program:'unrecorded',
  packVersion:before.packVersion??'unrecorded',
  packIds:Array.isArray(before.packIds)?before.packIds:'unrecorded',
  packVersions:Array.isArray(before.packVersions)?before.packVersions:'unrecorded',
  matchSeed:session.matchSeed,
  policySeed:session.policySeed,
  first:session.first,
  seat:session.seat,
  rng:Number.isInteger(before.rng)?before.rng:'unrecorded',
  policyRng,
  action,
  pending:before.pending??null,
  effectQueue:Array.isArray(before.effectQueue)?before.effectQueue:'unrecorded',
  before
 };
}

function linePublic(zone){
 const rows=[];
 for(let slot=0;slot<(zone||[]).length;slot++){
  const card=zone[slot];
  if(!card||card.faceDown||!card.cardId)continue;
  const printed=PACK.cards[card.cardId];
  rows.push({slot,id:card.cardId,gen:printed?.gen||0,ready:card.ready===true});
 }
 return rows;
}
function printedId(player,uid){
 if(!uid)return '';
 for(const zone of [player.hand,player.front,player.energy,player.outside]){
  const card=(zone||[]).find(item=>item?.uid===uid);
  if(!card?.cardId||card.faceDown)continue;
  return card.cardId;
 }
 return '';
}
function describeAction(state,action){
 const actor=state.pending?.player??state.active;
 const player=state.players[actor];
 const other=state.players[actor===0?1:0];
 const hand=(player.hand||[]).findIndex(card=>card?.uid&&card.uid===action?.uid);
 return {
  type:action?.type||'',
  mode:typeof action?.mode==='string'?action.mode:'',
  line:action?.line==='energy'||action?.line==='front'?action.line:'',
  slot:Number.isInteger(action?.slot)?action.slot:null,
  cardId:printedId(player,action?.uid),
  handSlot:hand<0?null:hand,
  baseId:printedId(player,action?.baseUid),
  targetId:printedId(other,action?.targetUid)
 };
}
function samePublicResult(state,actor,left,right){
 if(canonicalAction(left)===canonicalAction(right))return true;
 try{
  const a=dispatchUniversalAction(PACK,structuredClone(state),left,{actor});
  const b=dispatchUniversalAction(PACK,structuredClone(state),right,{actor});
  if(!a||!b)return false;
  return digest(positionSlice(a))===digest(positionSlice(b));
 }catch{return false;}
}
function actedCard(player,action){
 if(!action?.uid)return {id:'',gen:0};
 for(const zone of [player.hand,player.front,player.energy]){
  const card=(zone||[]).find(item=>item?.uid===action.uid);
  if(!card?.cardId)continue;
  const printed=PACK.cards[card.cardId];
  return {id:card.cardId,gen:printed?.gen||0};
 }
 return {id:'',gen:0};
}
function teacherFile(file){
 const roots=[
  path.resolve('training/gym-maskable/runs/round6'),
  path.resolve('training/gym-maskable/runs/phase2-round2')
 ];
 const target=path.resolve(String(file||''));
 const allowed=roots.some(root=>target===root||target.startsWith(root+path.sep));
 if(!allowed)throw new ContractError('teacher-path');
 fs.mkdirSync(path.dirname(target),{recursive:true});
 return target;
}
function writePairPreamble(fd){
 const spec=entitySchema();
 const head=Buffer.alloc(20);
 head.write('UA2P',0,'ascii');
 head.writeUInt16LE(spec.entityDim,4);
 head.writeUInt16LE(spec.candidateDim,6);
 head.writeUInt16LE(spec.pointerDim,8);
 head.writeUInt16LE(spec.obsDim>65535?0:spec.obsDim,10);
 head.writeUInt16LE(ACTION_DIM,12);
 head.writeUInt32LE(OBS_DIM,14);
 head.writeUInt16LE(spec.version,18);
 fs.writeSync(fd,head);
}
function writePairRecord(fd,flat,mask,action,encoded){
 const spec=entitySchema();
 const entityCount=encoded.rows.length;
 const candidateCount=encoded.candidates.length;
 const indices=encoded.candidates.map(candidate=>candidate.actionIndex).sort((left,right)=>left-right);
 const legal=[];
 for(let index=0;index<mask.length;index++)if(mask[index])legal.push(index);
 if(indices.join(',')!==legal.join(','))throw new ContractError('pair-mask');
 const bodyBytes=OBS_DIM*4+ACTION_DIM+4+4+
  entityCount*spec.entityDim*4+
  candidateCount*(spec.candidateDim+spec.pointerDim)*4+
  candidateCount*2;
 const body=Buffer.alloc(bodyBytes);
 let cursor=0;
 Buffer.from(flat.buffer,flat.byteOffset,flat.byteLength).copy(body,cursor);
 cursor+=OBS_DIM*4;
 mask.copy(body,cursor);
 cursor+=ACTION_DIM;
 body.writeInt32LE(action,cursor);
 cursor+=4;
 body.writeUInt16LE(entityCount,cursor);
 body.writeUInt16LE(candidateCount,cursor+2);
 cursor+=4;
 for(const row of encoded.rows){
  const view=Float32Array.from(row);
  Buffer.from(view.buffer,view.byteOffset,view.byteLength).copy(body,cursor);
  cursor+=view.byteLength;
 }
 for(const candidate of encoded.candidates){
  const view=Float32Array.from(candidate.features);
  Buffer.from(view.buffer,view.byteOffset,view.byteLength).copy(body,cursor);
  cursor+=view.byteLength;
 }
 for(const candidate of encoded.candidates){
  const view=Float32Array.from(candidate.pointers);
  Buffer.from(view.buffer,view.byteOffset,view.byteLength).copy(body,cursor);
  cursor+=view.byteLength;
 }
 for(const candidate of encoded.candidates){
  body.writeInt16LE(candidate.actionIndex,cursor);
  cursor+=2;
 }
 const size=Buffer.alloc(4);
 size.writeUInt32LE(bodyBytes);
 fs.writeSync(fd,size);
 fs.writeSync(fd,body);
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
export function blockFacts(actions){
 let legalBlockers=0;
 let legalPasses=0;
 for(const action of actions||[]){
  if(!action||action.type!=='chooseBlock')continue;
  if(action.uid==null)legalPasses+=1;
  else legalBlockers+=1;
 }
 return {legalBlockers,legalPasses,opportunity:legalBlockers>0};
}
export function blockChoice(action){
 if(!action||action.type!=='chooseBlock')return '';
 return action.uid==null?'pass':'assign';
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
  legalCount:mapped.byIndex.size,
  block:blockFacts([...mapped.byIndex.values()])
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
 if(cmd==='spec'){
  const version=request.entity===true&&request.version===3?3:2;
  session.entityVersion=version;
  const entity=entitySchema(version);
  const actionDim=request.entity===true?entity.actionDim:ACTION_DIM;
  const obsDim=request.entity===true?entity.obsDim:OBS_DIM;
  return {
   ok:true,actionDim,obsDim,
   families:ACTION_FAMILIES,pendingNote:'fixed catalogs',
   entity:{...entity,flatObsDim:OBS_DIM||null},
   engineMs:0
  };
 }
 if(cmd==='fail-next-view'){
  if(!session.debug)return {ok:false,fault:true,endReason:'engine_error',error:'debug-only'};
  session.failNextView=typeof request.code==='string'?request.code:'outside-cap';
  return {ok:true,endReason:null,fault:false};
 }
 if(cmd==='reset'){
  session.reset(request);
  if(request.advance===true&&!session.endReason)engineSteps=session.advance(request.policy||'rule');
 } else if(cmd==='step')engineSteps=session.applyIndex(request.index);
 else if(cmd==='learner')engineSteps=session.learner(request.index);
 else if(cmd==='collect'){
  try{
   const result=session.collectMirror(request);
   result.engineMs=performance.now()-started;
   return result;
  }catch(error){
   session.fail(error);
   return {ok:false,fault:true,endReason:session.endReason||'engine_error',error:session.error};
  }
 }
 else if(cmd==='reference'){
  if(session.actor()!==session.seat){
   session.endReason='illegal';
   session.fault=true;
   session.error='not-learner-turn';
   return {ok:false,fault:true,endReason:'illegal',error:'not-learner-turn'};
  }
  const before=digest(positionSlice(session.state));
  const mapped=session.mapLegal();
  const teacherIndex=mapped?session.choose('official-v2',mapped):null;
  const after=digest(positionSlice(session.state));
  if(before!==after){
   session.fail(new ContractError('reference-mutated'));
  }
  if(session.fault||teacherIndex==null||!mapped?.byIndex.has(request.index)||!mapped.byIndex.has(teacherIndex)){
   return {ok:false,fault:true,endReason:session.endReason||'illegal',error:session.error||'no-reference'};
  }
  const student=mapped.byIndex.get(request.index);
  const teacher=mapped.byIndex.get(teacherIndex);
  const equivalent=samePublicResult(session.state,mapped.actor,student,teacher);
  if(digest(positionSlice(session.state))!==before){
   session.fail(new ContractError('reference-mutated'));
   return {ok:false,fault:true,endReason:'engine_error',error:'reference-mutated'};
  }
  return {
   ok:true,fault:false,endReason:null,
   teacherIndex,equivalent,legalCount:mapped.byIndex.size,
   student:describeAction(session.state,student),
   teacher:describeAction(session.state,teacher)
  };
 }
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
 else if(cmd==='debug-finish'){
  if(!session.debug)session.fail(new ContractError('debug-only'));
  else if(request.winner!==0&&request.winner!==1)session.fail(new ContractError('winner'));
  else{
   session.endReason='normal';
   session.fault=false;
   session.error=null;
   session.state.status='finished';
   session.state.winner=request.winner;
  }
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
 else if(cmd==='capture'){
  try{
   const snapshot=session.capture();
   return {ok:true,snapshot,engineMs:performance.now()-started};
  }catch(error){
   session.fail(error);
  }
 }
 else if(cmd==='restore'){
  try{session.restore(request.snapshot);}
  catch(error){session.fail(error);}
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
