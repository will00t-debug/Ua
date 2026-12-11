// Fixed-width observation and stable action indices for one white-sword mirror.
// Indices name a choice (hand slot, board slot, life bits), not a position in
// the current legal-action array. An action this deck's engine can offer is
// either mapped or rejected. Nothing is dropped to keep the width fixed.
import {WHITE_SWORD_IDS} from '../../dist/universal-v2/white-sword-ai/constants.mjs';
import {legalUniversalActions,universalBp,universalPrivateChoices,universalPublicView} from '../../dist/universal-v2/engine.mjs';

export class ContractError extends Error{
 constructor(code,detail){
  const text=detail?code+': '+safeDetail(detail):code;
  super(text);
  this.code=code;
 }
}
function safeDetail(value){
 return String(value).replace(/AP[01]-\d+/g,'AP').replace(/[01]-\d+/g,'#');
}

export const HAND=16;
export const BOARD=16;
export const OUTSIDE=24;
// One white-sword deck is 50 cards. Version 3 can name every card in that
// pile. Slots 0..23 keep the version-2 indices; later slots are appended.
export const OUTSIDE_FULL=50;
export const REMOVED=50;
export const WINDOW=8;
export const AP_CAP=8;
export const LIFE_SLOTS=7;
export const ORDER_CAP=8;
export const LAYER_CAP=3;
export const HISTORY_CAP=8;
export const OPEN_TRIGGER_CAP=4;
export const COLORS=['green','red','blue','yellow','purple'];
export const TYPES=['character','event','field'];
export const TRIGGERS=['color','get','active','raid','draw','special','final'];
export const PHASES=['setup','start','move','main','attack','end'];
export const RESTRICTIONS=[
 'skipNextActive','cannotActive','cannotAttack','cannotMove','selectionApTax',
 'frontEnergyPermission','originalEffectsDisabled','grantedOnAttack','grantedOnRetire',
 'cannotBeChosenByOppEffect','cannotBlock'
];
export const PENDING_KINDS=[
 'block','end-hand-limit','attack-life-target','life-trigger','effect-discard-gate',
 'private-top-place','opening-mulligan','effect-top-filter-many-choice','effect-top-order',
 'effect-top-filter-choice','effect-recover-outside','effect-retire-bp','effect-line-move',
 'effect-line-slot','effect-rest-two','effect-self-front','effect-raid-leave','effect-rest-lock',
 'effect-recover-ap','effect-discard','life-batch-order','phase-order','effect-move-order',
 'retirement-order','effect-field-leave-remove'
];
export const NULLARY=[
 'next','extraDraw','mulliganKeep','mulliganRedraw','blockDecline','discardGateSkip',
 'topTop','topBottom','triggerSkip','triggerGet','triggerDraw','triggerFinal',
 'lineMoveSkip','retireSkip','restLockSkip','recoverySkip','topManySkip','topOneSkip',
 'raidLeaveDecline','apSkip'
];
export const HAND_VERBS=['handLimit','discardGate','discard','event','raidLeavePay'];
export const BOARD_VERBS=[
 'attack','block','lineMove','retire','restLock','restTwo','triggerActive','triggerSpecial'
];
export const ACTIVATE_MODES=['restTwoMove'];
export const WINDOW_VERBS=['topOrder','topOne','topMany'];
export const ORDER_VERBS=['lifeOrder','lifeEffect','phase','retirement','moveEffect'];
export const HISTORY_TYPES=[
 'play','raid','event','move','attack','step','activate','next','extraDraw','openingMulligan',
 'chooseHandLimit','chooseAttackLife','chooseTrigger','chooseBlock','chooseDiscardGate',
 'chooseTopCard','chooseDiscard','chooseOutsideRecovery','chooseRetireBp','chooseLineMove',
 'chooseLineSlot','chooseRestTwo','chooseSelfFront','chooseRaidLeave','chooseRestLock',
 'chooseApRecovery','chooseTopFiltered','chooseTopFilteredMany','chooseTopOrder',
 'chooseLifeOrder','chooseLifeEffect','choosePhaseOrder','chooseRetirementOrder',
 'chooseMoveEffectOrder'
];
export const HISTORY_MODES=[
 '','keep','redraw','skip','get','draw','final','active','special','color','raid','pay',
 'decline','top','bottom','restTwoMove'
];

const ID_OF=new Map(WHITE_SWORD_IDS.map((id,index)=>[id,index]));

function familyLayout(){
 const families=[];
 let cursor=0;
 const add=(name,size)=>{
  families.push({name,start:cursor,size});
  cursor+=size;
 };
 add('nullary',NULLARY.length);
 add('hand',HAND_VERBS.length*HAND);
 add('discardPair',HAND*(HAND-1)/2);
 add('board',BOARD_VERBS.length*BOARD);
 add('activate',ACTIVATE_MODES.length*BOARD);
 add('play',HAND*2*4*2);
 add('playOutside',OUTSIDE*2*4*2);
 add('move',4*4*2);
 add('step',4*4*2);
 add('raid',HAND*8*8*2);
 add('snipe',BOARD*4);
 add('color',HAND*2*4*2);
 add('triggerRaid',8*8*2);
 add('lineSlot',2*4*2);
 add('window',WINDOW_VERBS.length*WINDOW);
 add('outside',OUTSIDE);
 add('life',(1<<LIFE_SLOTS)-1);
 add('selfFront',4);
 add('ap',AP_CAP);
 add('order',ORDER_VERBS.length*ORDER_CAP);
 add('getDeploy',2*4);
 return {families,n:cursor};
}
const LAYOUT=familyLayout();
const FAMILY=new Map(LAYOUT.families.map(family=>[family.name,family]));
export const ACTION_DIM=LAYOUT.n;
export const ACTION_FAMILIES=LAYOUT.families;

function layoutWith(families,cursor,name,size){
 families.push({name,start:cursor,size});
 return cursor+size;
}
let V3=null;
export function actionLayout(version=2){
 if(version!==2&&version!==3)throw new ContractError('schema-version',String(version));
 if(version===2)return {families:LAYOUT.families,n:LAYOUT.n,outside:OUTSIDE};
 if(V3)return V3;
 const families=LAYOUT.families.map(family=>({...family}));
 const extra=OUTSIDE_FULL-OUTSIDE;
 let cursor=LAYOUT.n;
 cursor=layoutWith(families,cursor,'playOutsideExtra',extra*2*4*2);
 cursor=layoutWith(families,cursor,'outsideExtra',extra);
 V3={families,n:cursor,outside:OUTSIDE_FULL};
 return V3;
}
function atVersion(version,name,offset){
 const family=actionLayout(version).families.find(item=>item.name===name);
 if(!family)throw new ContractError('unknown-family',name);
 if(!Number.isInteger(offset)||offset<0||offset>=family.size)
  throw new ContractError('index-range',name+' '+offset);
 return family.start+offset;
}
function outsideSlot(state,actor,uid,version){
 const cap=version===3?OUTSIDE_FULL:OUTSIDE;
 return zoneIndex(state.players[actor].outside,uid,cap,'outside-cap');
}

export function pairIndex(left,right){
 const i=Math.min(left,right);
 const j=Math.max(left,right);
 if(!Number.isInteger(i)||!Number.isInteger(j)||i===j||i<0||j>=HAND)
  throw new ContractError('discard-pair',String(left)+' '+String(right));
 let index=0;
 for(let a=0;a<i;a++)index+=HAND-1-a;
 return index+(j-i-1);
}
function at(name,offset){
 const family=FAMILY.get(name);
 if(!family)throw new ContractError('unknown-family',name);
 if(!Number.isInteger(offset)||offset<0||offset>=family.size)
  throw new ContractError('index-range',name+' '+offset);
 return family.start+offset;
}
function oneHot(index,size){
 const out=Array(size).fill(0);
 if(index!==null&&index!==undefined){
  if(!Number.isInteger(index)||index<0||index>=size)
   throw new ContractError('one-hot',String(index)+'/'+size);
  out[index]=1;
 }
 return out;
}
function mustId(cardId){
 const index=ID_OF.get(cardId);
 if(index===undefined)throw new ContractError('unknown-card',cardId||'');
 return index;
}
function colorIndex(color){
 const index=COLORS.indexOf(color);
 if(index<0)throw new ContractError('unknown-color',color||'');
 return index;
}
function finite(value,scale){
 const n=Number(value);
 if(!Number.isFinite(n))throw new ContractError('non-finite',String(value));
 return n/scale;
}

function definition(pack,cardId){
 const card=pack.cards[cardId];
 if(!card)throw new ContractError('unknown-card',cardId||'');
 return card;
}
function pushPrinted(out,pack,cardId){
 const card=definition(pack,cardId);
 out.push(...oneHot(mustId(cardId),WHITE_SWORD_IDS.length));
 out.push(...oneHot(colorIndex(card.color),COLORS.length));
 const typeIndex=TYPES.indexOf(card.type);
 if(typeIndex<0)throw new ContractError('unknown-type',card.type||'');
 out.push(...oneHot(typeIndex,TYPES.length));
 if(card.trigger==null)out.push(1,...Array(TRIGGERS.length).fill(0));
 else{
  const triggerIndex=TRIGGERS.indexOf(card.trigger);
  if(triggerIndex<0)throw new ContractError('unknown-trigger',card.trigger);
  out.push(0,...oneHot(triggerIndex,TRIGGERS.length));
 }
 out.push(
  finite(card.energy||0,8),finite(card.ap||0,2),finite(card.bp||0,10000),finite(card.gen||0,4),
  (card.traits||[]).includes('護廷十三隊')?1:0,
  card.frontForbidden?1:0,card.mustBlock?1:0,card.impactNull?1:0,card.bpDownImmune?1:0,
  card.step?1:0,card.raidName?1:0,
  finite(card.printedImpact||0,2),finite(card.raidImpact||0,2)
 );
}
const PRINTED_WIDTH=WHITE_SWORD_IDS.length+COLORS.length+TYPES.length+1+TRIGGERS.length+13;

function layerFeatures(layer){
 if(!layer)return [0,0,...Array(WHITE_SWORD_IDS.length).fill(0)];
 if(layer.faceDown===true&&!layer.cardId)
  return [1,1,...Array(WHITE_SWORD_IDS.length).fill(0)];
 return [1,layer.faceDown===true?1:0,...oneHot(mustId(layer.cardId),WHITE_SWORD_IDS.length)];
}
function pushLayers(out,layers){
 const list=layers||[];
 if(list.length>LAYER_CAP)throw new ContractError('layer-cap',String(list.length));
 for(let i=0;i<LAYER_CAP;i++)out.push(...layerFeatures(list[i]));
}
function restrictionBits(list){
 const bits=Array(RESTRICTIONS.length).fill(0);
 for(const entry of list||[]){
  const index=RESTRICTIONS.indexOf(entry.kind);
  if(index<0)throw new ContractError('unknown-restriction',entry.kind||'');
  bits[index]=1;
 }
 return bits;
}
function producesAmount(value){
 if(typeof value==='number')return value;
 if(value&&typeof value==='object'){
  return Object.values(value).reduce((sum,item)=>sum+Number(item||0),0);
 }
 return 0;
}

function boardSlot(state,player,uid){
 const side=state.players[player];
 for(let line=0;line<2;line++){
  const zone=line===0?side.front:side.energy;
  for(let slot=0;slot<4;slot++)if(zone[slot]?.uid===uid)return line*4+slot;
 }
 return -1;
}
function handSlot(state,player,uid){
 const index=state.players[player].hand.findIndex(card=>card.uid===uid);
 if(index>=HAND)throw new ContractError('hand-cap',String(state.players[player].hand.length));
 return index;
}
function zoneIndex(list,uid,cap,code){
 const index=list.findIndex(card=>card.uid===uid);
 if(index>=cap)throw new ContractError(code,String(list.length));
 return index;
}
function windowUids(state){
 const pending=state.pending;
 if(!pending||!Array.isArray(pending.uids))return [];
 if(pending.uids.length>WINDOW)throw new ContractError('window-cap',String(pending.uids.length));
 return pending.uids;
}
function replaceBit(action){
 return action.replaceUid!==undefined?1:0;
}
function requireSlot(action){
 if(!Number.isInteger(action.slot)||action.slot<0||action.slot>3)
  throw new ContractError('bad-slot',String(action.slot));
 return action.slot;
}

export function publicShape(action){
 const keys=Object.keys(action||{}).filter(key=>!/uid/i.test(key)).sort();
 return (action?.type||'?')+(action?.mode?'/'+action.mode:'')+' ['+keys.join(',')+']';
}
function shapeOf(action){
 const keys=Object.keys(action||{}).filter(key=>!/uid/i.test(key)).sort();
 return (action?.type||'?')+(action?.mode?'/'+action.mode:'')+' ['+keys.join(',')+']';
}

export function encodeAction(state,action,version=2){
 if(version!==2&&version!==3)throw new ContractError('schema-version',String(version));
 if(!action||typeof action.type!=='string')throw new ContractError('unmapped-action',shapeOf(action));
 const actor=state.pending?.player??state.active;
 const type=action.type;
 const mode=action.mode;
 if(type==='next')return at('nullary',0);
 if(type==='extraDraw')return at('nullary',1);
 if(type==='openingMulligan'&&mode==='keep')return at('nullary',2);
 if(type==='openingMulligan'&&mode==='redraw')return at('nullary',3);
 if(type==='chooseBlock'&&action.uid==null)return at('nullary',4);
 if(type==='chooseDiscardGate'&&action.uid==null&&!action.uids)return at('nullary',5);
 if(type==='chooseTopCard'&&mode==='top')return at('nullary',6);
 if(type==='chooseTopCard'&&mode==='bottom')return at('nullary',7);
 if(type==='chooseTrigger'&&mode==='skip')return at('nullary',8);
 if(type==='chooseTrigger'&&mode==='get')return at('nullary',9);
 if(type==='chooseTrigger'&&mode==='draw')return at('nullary',10);
 if(type==='chooseTrigger'&&mode==='final')return at('nullary',11);
 if(type==='chooseLineMove'&&action.uid==null)return at('nullary',12);
 if(type==='chooseRetireBp'&&action.uid==null)return at('nullary',13);
 if(type==='chooseRestLock'&&action.uid==null)return at('nullary',14);
 if(type==='chooseOutsideRecovery'&&action.uid==null)return at('nullary',15);
 if(type==='chooseTopFilteredMany'&&action.uid==null)return at('nullary',16);
 if(type==='chooseTopFiltered'&&action.uid==null)return at('nullary',17);
 if(type==='chooseRaidLeave'&&mode==='decline')return at('nullary',18);
 if(type==='chooseApRecovery'&&action.uid==null)return at('nullary',19);
 if(type==='chooseDiscardGate'&&Array.isArray(action.uids)){
  if(action.uids.length!==2)throw new ContractError('unmapped-discard-pair',String(action.uids.length));
  const left=handSlot(state,actor,action.uids[0]);
  const right=handSlot(state,actor,action.uids[1]);
  if(left<0||right<0)throw new ContractError('unmapped-action',shapeOf(action));
  return at('discardPair',pairIndex(left,right));
 }

 const handVerb=type==='chooseHandLimit'?0:type==='chooseDiscardGate'?1:type==='chooseDiscard'?2:
  type==='event'?3:type==='chooseRaidLeave'&&mode==='pay'?4:-1;
 if(handVerb>=0){
  const slot=handSlot(state,actor,action.uid);
  if(slot<0)throw new ContractError('unmapped-action',shapeOf(action));
  return at('hand',handVerb*HAND+slot);
 }
 const boardVerb=type==='attack'&&action.targetUid==null?0:type==='chooseBlock'?1:
  type==='chooseLineMove'?2:type==='chooseRetireBp'?3:type==='chooseRestLock'?4:
  type==='chooseRestTwo'?5:type==='chooseTrigger'&&mode==='active'?6:
  type==='chooseTrigger'&&mode==='special'&&action.uid!=null?7:-1;
 if(boardVerb>=0){
  const owner=(type==='chooseRetireBp'||type==='chooseRestLock'||(type==='chooseTrigger'&&mode==='special'))
   ?1-actor:actor;
  const slot=boardSlot(state,owner,action.uid);
  if(slot<0)throw new ContractError('unmapped-action',shapeOf(action)+' off-board');
  return at('board',boardVerb*BOARD+slot);
 }
 if(type==='activate'){
  const modeIndex=ACTIVATE_MODES.indexOf(mode);
  if(modeIndex<0)throw new ContractError('unmapped-activate',mode||'');
  const slot=boardSlot(state,actor,action.uid);
  if(slot<0)throw new ContractError('unmapped-action',shapeOf(action));
  return at('activate',modeIndex*BOARD+slot);
 }
 if(type==='play'){
  const line=action.line==='energy'?1:action.line==='front'?0:-1;
  if(line<0)throw new ContractError('unmapped-action',shapeOf(action));
  const slot=requireSlot(action);
  const replace=replaceBit(action);
  if(action.from==='outside'){
   const source=outsideSlot(state,actor,action.uid,version);
   if(source<0)throw new ContractError('unmapped-action',shapeOf(action));
   const local=((source>=OUTSIDE?source-OUTSIDE:source)*2+line)*4+slot;
   const family=source>=OUTSIDE?'playOutsideExtra':'playOutside';
   return atVersion(source>=OUTSIDE?3:2,family,local*2+replace);
  }
  if(action.from)throw new ContractError('unmapped-play-from',action.from);
  const source=handSlot(state,actor,action.uid);
  if(source<0)throw new ContractError('unmapped-action',shapeOf(action));
  return at('play',((source*2+line)*4+slot)*2+replace);
 }
 if(type==='move'){
  const source=state.players[actor].energy.findIndex(card=>card?.uid===action.uid);
  if(source<0)throw new ContractError('unmapped-action',shapeOf(action));
  return at('move',(source*4+requireSlot(action))*2+replaceBit(action));
 }
 if(type==='step'){
  const source=state.players[actor].front.findIndex(card=>card?.uid===action.uid);
  if(source<0)throw new ContractError('unmapped-action',shapeOf(action));
  return at('step',(source*4+requireSlot(action))*2+replaceBit(action));
 }
 if(type==='raid'){
  const source=handSlot(state,actor,action.uid);
  const base=boardSlot(state,actor,action.baseUid);
  if(source<0||base<0)throw new ContractError('unmapped-action',shapeOf(action));
  const dest=(action.line==='energy'?1:0)*4+requireSlot(action);
  return at('raid',(((source*8+base)*8+dest)*2+replaceBit(action)));
 }
 if(type==='attack'&&action.targetUid!=null){
  const source=boardSlot(state,actor,action.uid);
  const target=state.players[1-actor].front.findIndex(card=>card?.uid===action.targetUid);
  if(source<0||target<0)throw new ContractError('unmapped-action',shapeOf(action));
  return at('snipe',source*4+target);
 }
 if(type==='chooseTrigger'&&mode==='color'){
  const source=handSlot(state,actor,action.uid);
  const line=action.line==='energy'?1:action.line==='front'?0:-1;
  if(source<0||line<0)throw new ContractError('unmapped-action',shapeOf(action));
  return at('color',((source*2+line)*4+requireSlot(action))*2+replaceBit(action));
 }
 if(type==='chooseTrigger'&&mode==='raid'){
  const base=boardSlot(state,actor,action.baseUid);
  const line=action.line==='energy'?1:action.line==='front'?0:-1;
  if(base<0||line<0)throw new ContractError('unmapped-action',shapeOf(action));
  return at('triggerRaid',((base*8+(line*4+requireSlot(action)))*2+replaceBit(action)));
 }
 if(type==='chooseTrigger'&&mode==='getDeploy'){
  const line=action.line==='energy'?1:action.line==='front'?0:-1;
  if(line<0)throw new ContractError('unmapped-action',shapeOf(action));
  return at('getDeploy',line*4+requireSlot(action));
 }
 if(type==='chooseLineSlot'){
  const line=state.pending?.line==='energy'?1:state.pending?.line==='front'?0:-1;
  if(line<0)throw new ContractError('unmapped-action',shapeOf(action));
  return at('lineSlot',(line*4+requireSlot(action))*2+replaceBit(action));
 }
 if(type==='chooseTopOrder'||type==='chooseTopFiltered'||type==='chooseTopFilteredMany'){
  const verb=type==='chooseTopOrder'?0:type==='chooseTopFiltered'?1:2;
  const uids=windowUids(state);
  const slot=uids.indexOf(action.uid);
  if(slot<0)throw new ContractError('unmapped-action',shapeOf(action));
  return at('window',verb*WINDOW+slot);
 }
 if(type==='chooseOutsideRecovery'){
  const slot=outsideSlot(state,actor,action.uid,version);
  if(slot<0)throw new ContractError('unmapped-action',shapeOf(action));
  if(slot>=OUTSIDE)return atVersion(3,'outsideExtra',slot-OUTSIDE);
  return at('outside',slot);
 }
 if(type==='chooseAttackLife'){
  let bits=0;
  for(const index of action.indices||[]){
   if(!Number.isInteger(index)||index<0||index>=LIFE_SLOTS)
    throw new ContractError('life-index',String(index));
   bits|=1<<index;
  }
  if(bits<1||bits>=(1<<LIFE_SLOTS))throw new ContractError('life-mask',String(bits));
  return at('life',bits-1);
 }
 if(type==='chooseSelfFront')return at('selfFront',requireSlot(action));
 if(type==='chooseApRecovery'){
  const slot=state.players[actor].apCards.findIndex(card=>card.uid===action.uid);
  if(slot<0||slot>=AP_CAP)throw new ContractError('unmapped-action',shapeOf(action));
  return at('ap',slot);
 }
 const orderVerb=type==='chooseLifeOrder'?0:type==='chooseLifeEffect'?1:type==='choosePhaseOrder'?2:
  type==='chooseRetirementOrder'?3:type==='chooseMoveEffectOrder'?4:-1;
 if(orderVerb>=0){
  const pending=state.pending;
  const list=orderVerb===0?(pending?.choices||[]):(pending?.entries||[]);
  const slot=orderVerb===0
   ?list.indexOf(action.uid)
   :list.findIndex(entry=>entry.key===action.key);
  if(slot<0)throw new ContractError('unmapped-action',shapeOf(action));
  if(slot>=ORDER_CAP)throw new ContractError('order-cap',String(list.length));
  return at('order',orderVerb*ORDER_CAP+slot);
 }
 throw new ContractError('unmapped-action',shapeOf(action));
}

export function canonicalAction(action){
 const keys=Object.keys(action).sort();
 return JSON.stringify(action,keys);
}

export function legalActionMap(pack,state,version=2){
 if(version!==2&&version!==3)throw new ContractError('schema-version',String(version));
 if(state.status!=='playing')return {actor:null,byIndex:new Map(),legal:[]};
 const actor=state.pending?.player??state.active;
 const legal=legalUniversalActions(pack,state);
 if(!legal.length)throw new ContractError('no-legal-action');
 const byIndex=new Map();
 for(const action of legal){
  const index=encodeAction(state,action,version);
  const previous=byIndex.get(index);
  if(previous&&canonicalAction(previous)!==canonicalAction(action))
   throw new ContractError('action-collision',shapeOf(action)+' ~ '+shapeOf(previous));
  if(!previous)byIndex.set(index,action);
 }
 return {actor,byIndex,legal};
}

function countIds(cards){
 const counts=Array(WHITE_SWORD_IDS.length).fill(0);
 for(const card of cards||[]){
  if(!card?.cardId)continue;
  counts[mustId(card.cardId)]++;
 }
 return counts.map(count=>count/4);
}
function pushHand(out,pack,hand){
 if(hand.length>HAND)throw new ContractError('hand-cap',String(hand.length));
 for(let i=0;i<HAND;i++){
  const card=hand[i];
  if(!card){out.push(0,...Array(PRINTED_WIDTH).fill(0));continue;}
  out.push(1);
  pushPrinted(out,pack,card.cardId);
 }
}
function pushBoard(out,pack,state,player,viewSide){
 const physical=state.players[player];
 for(let line=0;line<2;line++){
  const zone=line===0?viewSide.front:viewSide.energy;
  const bodies=line===0?physical.front:physical.energy;
  for(let slot=0;slot<4;slot++){
   const card=zone[slot];
   const body=bodies[slot];
   if(!card){
    out.push(0,0,...Array(PRINTED_WIDTH).fill(0),0,0,0,...Array(RESTRICTIONS.length).fill(0),0,0);
    pushLayers(out,[]);
    pushLayers(out,[]);
    continue;
   }
   if(!body)throw new ContractError('board-body-missing');
   out.push(1,card.ready?1:0);
   pushPrinted(out,pack,card.cardId);
   // universalBp is the engine's existing read-only calculator. The website
   // view is unchanged; only this learner vector asks for the live value.
   out.push(finite(universalBp(pack,state,body),10000),1,finite(producesAmount(card.produces),8));
   out.push(...restrictionBits(card.restrictions));
   const granted=body?.attackDamageGranted;
   out.push(granted&&granted.turn===state.turn?finite(granted.amount||0,2):0);
   out.push(finite(card.raidDepth||(card.raidLayers||[]).length||0,4));
   pushLayers(out,card.raidLayers);
   pushLayers(out,card.underLayers);
  }
 }
}
function attackerId(state,uid){
 if(!uid)return null;
 for(const player of [0,1]){
  const slot=boardSlot(state,player,uid);
  if(slot>=0){
   const line=slot<4?'front':'energy';
   return state.players[player][line][slot%4].cardId;
  }
 }
 return null;
}

function visibleId(view,actor,uid){
 if(typeof uid!=='string'||!/^[01]-\d+$/.test(uid))return null;
 const me=view.players[actor];
 const opp=view.players[1-actor];
 const scan=(card,allowHidden)=>{
  if(!card)return null;
  if(card.uid===uid&&card.cardId&&(allowHidden||card.faceDown!==true))return card.cardId;
  for(const layer of [...(card.raidLayers||[]),...(card.underLayers||[])])
   if(layer?.uid===uid&&layer.cardId&&(allowHidden||layer.faceDown!==true))return layer.cardId;
  return null;
 };
 for(const card of me.hand||[]){
  const found=scan(card,true);
  if(found)return found;
 }
 for(const side of [me,opp]){
  const own=side===me;
  for(const zone of [side.front,side.energy,side.outside,side.removed,side.faceUpLife,side.publicLife])
   for(const card of zone||[]){
    const found=scan(card,own);
    if(found)return found;
   }
 }
 return null;
}
function entryCardId(view,actor,entry){
 const matches=String(entry?.key||'').match(/[01]-\d+/g)||[];
 for(const uid of matches){
  const id=visibleId(view,actor,uid);
  if(id)return id;
 }
 return null;
}
function pushSlots(out,cards,cap,code){
 const list=cards||[];
 if(list.length>cap)throw new ContractError(code,String(list.length));
 for(let i=0;i<cap;i++){
  const card=list[i];
  if(!card){out.push(0,...Array(WHITE_SWORD_IDS.length).fill(0));continue;}
  if(!card.cardId)throw new ContractError('slot-without-id',code);
  out.push(1,...oneHot(mustId(card.cardId),WHITE_SWORD_IDS.length));
 }
}

export function observationLayout(){
 // These cursors mirror the prefix of encodeObservation. The feasibility
 // test compares them with a live energy line; a drift fails that test.
 const side=3+COLORS.length+5;
 let cursor=1+PHASES.length+3;
 const me=cursor;
 cursor+=side*2;
 cursor+=1+PENDING_KINDS.length+2;
 cursor+=1+3+1+WHITE_SWORD_IDS.length+1+LIFE_SLOTS;
 cursor+=AP_CAP*3*2;
 const layer=2+WHITE_SWORD_IDS.length;
 const stride=2+PRINTED_WIDTH+3+RESTRICTIONS.length+2+LAYER_CAP*layer*2;
 return {phaseHot:1,apReady:me,energyTotal:me+2,green:me+3,board:cursor,stride,idOffset:2};
}
export function assertObservationMatches(pack,state,actor,history,first){
 const encoded=encodeObservation(pack,state,actor,history,first);
 const view=universalPublicView(pack,state,actor);
 const layout=observationLayout();
 const me=view.players[actor];
 const phase=view.phase||state.phase;
 const phaseIndex=PHASES.indexOf(phase);
 if(phaseIndex<0||encoded[layout.phaseHot+phaseIndex]!==1)
  throw new ContractError('observation-phase');
 for(let i=0;i<PHASES.length;i++){
  if(i!==phaseIndex&&encoded[layout.phaseHot+i]!==0)
   throw new ContractError('observation-phase');
 }
 const apScale=AP_CAP;
 if(Math.abs(encoded[layout.apReady]*apScale-Number(me.apReady||0))>1e-4)
  throw new ContractError('observation-ap');
 const liveGreen=Number(me.energyByColor?.green||0);
 if(Math.abs(encoded[layout.green]*16-liveGreen)>1e-4)
  throw new ContractError('observation-energy');
 if(Math.abs(encoded[layout.energyTotal]*16-Number(me.energyTotal||0))>1e-4)
  throw new ContractError('observation-energy');
 for(const [line,zone] of [[0,me.front],[1,me.energy]]){
  for(let slot=0;slot<4;slot++){
   const card=(zone||[])[slot];
   const at=layout.board+(line*4+slot)*layout.stride;
   if(!card){
    if(encoded[at]!==0)throw new ContractError('observation-board');
    continue;
   }
   if(encoded[at]!==1)throw new ContractError('observation-board');
   if(!card.cardId)continue;
   const idIndex=WHITE_SWORD_IDS.indexOf(card.cardId);
   if(idIndex<0||encoded[at+layout.idOffset+idIndex]!==1)
    throw new ContractError('observation-board');
  }
 }
 return {green:liveGreen,ap:Number(me.apReady||0),phase,layout};
}

export function encodeObservation(pack,state,actor,history,first){
 const out=[];
 const view=universalPublicView(pack,state,actor);
 const phase=view.phase||state.phase;
 const phaseIndex=PHASES.indexOf(phase);
 if(phaseIndex<0)throw new ContractError('unknown-phase',phase||'');
 out.push(1,...oneHot(phaseIndex,PHASES.length));
 out.push(actor===first?1:0,state.status==='playing'&&view.active===actor?1:0,finite(state.turn||0,40));
 const me=view.players[actor];
 const opp=view.players[1-actor];
 const sides=[me,opp];
 for(const side of sides){
  out.push(finite(side.apReady,AP_CAP),finite(side.apTotal,AP_CAP),finite(side.energyTotal,16));
  for(const color of COLORS){
   if(side.energyByColor&&Object.prototype.hasOwnProperty.call(side.energyByColor,color))
    out.push(finite(side.energyByColor[color],16));
   else out.push(0);
  }
  for(const key of Object.keys(side.energyByColor||{}))
   if(!COLORS.includes(key))throw new ContractError('unknown-color',key);
  out.push(
   finite(side.lifeCount,LIFE_SLOTS),finite(side.handCount,HAND),finite(side.deckCount,50),
   finite((side.outside||[]).length,OUTSIDE),finite((side.removed||[]).length,REMOVED)
  );
 }
 const pending=view.pending;
 if(pending&&!PENDING_KINDS.includes(pending.kind))
  throw new ContractError('unknown-pending',pending.kind||'');
 out.push(pending?0:1,...oneHot(pending?PENDING_KINDS.indexOf(pending.kind):null,PENDING_KINDS.length));
 out.push(pending&&pending.player===actor?1:0);
 out.push(finite(pending?.count||0,LIFE_SLOTS));
 const battle=view.battle;
 const lifeBattle=pending?.kind==='attack-life-target';
 out.push(battle||lifeBattle?1:0);
 out.push(battle?finite(battle.bp,10000):0,battle?finite(battle.damage,4):0,battle?finite(battle.impact,2):0);
 out.push(battle&&battle.owner===actor?1:0);
 const battleCard=battle?.cardId||(lifeBattle?attackerId(state,state.pending?.attackerUid):null);
 out.push(...oneHot(battleCard?mustId(battleCard):null,WHITE_SWORD_IDS.length));
 const choosingLife=pending?.kind==='attack-life-target';
 const defender=choosingLife?state.pending?.defender:null;
 out.push(defender===actor?1:0);
 const lifeLen=choosingLife&&(defender===0||defender===1)?(state.players[defender].life||[]).length:0;
 if(lifeLen>LIFE_SLOTS)throw new ContractError('life-cap',String(lifeLen));
 for(let i=0;i<LIFE_SLOTS;i++)out.push(i<lifeLen?1:0);
 for(const side of [state.players[actor],state.players[1-actor]]){
  const cards=side.apCards||[];
  if(cards.length>AP_CAP)throw new ContractError('ap-cap',String(cards.length));
  for(let i=0;i<AP_CAP;i++){
   const card=cards[i];
   if(card?.cardId)throw new ContractError('unexpected-point-card',card.cardId);
   out.push(card?1:0,card?.ready?1:0,card?.inPlay?1:0);
  }
 }
 pushBoard(out,pack,state,actor,me);
 pushBoard(out,pack,state,1-actor,opp);
 if(me.hand==null)throw new ContractError('missing-own-hand');
 if(opp.hand!=null)throw new ContractError('hidden-hand-leak');
 pushHand(out,pack,me.hand);
 for(const cards of [me.outside,opp.outside,me.removed,opp.removed,
  me.faceUpLife,opp.faceUpLife,me.publicLife,opp.publicLife]){
  if((cards||[]).length>(cards===me.outside||cards===opp.outside?OUTSIDE:REMOVED)&&
   cards!==me.faceUpLife&&cards!==opp.faceUpLife&&cards!==me.publicLife&&cards!==opp.publicLife)
   throw new ContractError('zone-cap',String(cards.length));
  if((cards===me.outside||cards===opp.outside)&&(cards||[]).length>OUTSIDE)
   throw new ContractError('outside-cap',String(cards.length));
  if((cards===me.removed||cards===opp.removed)&&(cards||[]).length>REMOVED)
   throw new ContractError('removed-cap',String(cards.length));
  out.push(...countIds(cards));
 }
 pushSlots(out,me.outside,OUTSIDE,'outside-cap');
 pushSlots(out,opp.outside,OUTSIDE,'outside-cap');
 const window=[];
 if(pending?.player===actor&&Array.isArray(state.pending?.uids)){
  if(state.pending.uids.length>WINDOW)throw new ContractError('window-cap',String(state.pending.uids.length));
  const owned=[...state.players[actor].deck,...state.players[actor].hand];
  for(const uid of state.pending.uids){
   const card=owned.find(item=>item.uid===uid);
   if(!card)throw new ContractError('window-card-missing');
   window.push(card.cardId);
  }
 }
 if(pending?.kind==='private-top-place'&&pending.player===actor){
  const peeked=universalPrivateChoices(pack,state,actor)?.options?.[0]?.card?.cardId;
  if(!peeked)throw new ContractError('peek-missing');
  window[0]=peeked;
 }
 if(window.length>WINDOW)throw new ContractError('window-cap',String(window.length));
 for(let i=0;i<WINDOW;i++){
  if(!window[i]){out.push(0,...Array(WHITE_SWORD_IDS.length).fill(0));continue;}
  out.push(1,...oneHot(mustId(window[i]),WHITE_SWORD_IDS.length));
 }
 const recent=(history||[]).slice(-HISTORY_CAP);
 if((history||[]).length>HISTORY_CAP){
  // The session keeps only the last HISTORY_CAP. A longer list is a caller bug.
  throw new ContractError('history-cap',String(history.length));
 }
 for(let i=0;i<HISTORY_CAP;i++){
  const step=recent[i];
  if(!step){
   out.push(0,0,...Array(HISTORY_TYPES.length+HISTORY_MODES.length+WHITE_SWORD_IDS.length+4).fill(0));
   continue;
  }
  const typeIndex=HISTORY_TYPES.indexOf(step.type);
  if(typeIndex<0)throw new ContractError('unknown-history',step.type||'');
  const modeIndex=HISTORY_MODES.indexOf(step.mode||'');
  if(modeIndex<0)throw new ContractError('unknown-history-mode',step.mode||'');
  out.push(1,step.actor===actor?1:0,...oneHot(typeIndex,HISTORY_TYPES.length),
   ...oneHot(modeIndex,HISTORY_MODES.length));
  out.push(...oneHot(step.cardId?mustId(step.cardId):null,WHITE_SWORD_IDS.length));
  out.push(step.line==='front'?1:0,step.line==='energy'?1:0);
  out.push(Number.isInteger(step.slot)?finite(step.slot,3):0,step.cardId?1:0);
 }
 const triggers=(view.openTriggers||[]).slice(0,OPEN_TRIGGER_CAP);
 if((view.openTriggers||[]).length>OPEN_TRIGGER_CAP)
  throw new ContractError('trigger-cap',String(view.openTriggers.length));
 for(let i=0;i<OPEN_TRIGGER_CAP;i++){
  const trigger=triggers[i];
  if(!trigger){out.push(0,0,...Array(WHITE_SWORD_IDS.length+1+TRIGGERS.length).fill(0));continue;}
  out.push(1,trigger.owner===actor?1:0,...oneHot(mustId(trigger.cardId),WHITE_SWORD_IDS.length));
  if(trigger.trigger==null)out.push(1,...Array(TRIGGERS.length).fill(0));
  else{
   const triggerIndex=TRIGGERS.indexOf(trigger.trigger);
   if(triggerIndex<0)throw new ContractError('unknown-trigger',trigger.trigger);
   out.push(0,...oneHot(triggerIndex,TRIGGERS.length));
  }
 }
 const entries=pending?.player===actor&&Array.isArray(state.pending?.entries)?state.pending.entries:[];
 const choices=pending?.player===actor&&Array.isArray(state.pending?.choices)?state.pending.choices:[];
 if(entries.length>ORDER_CAP)throw new ContractError('order-cap',String(entries.length));
 if(choices.length>ORDER_CAP&&pending?.kind==='life-batch-order')
  throw new ContractError('order-cap',String(choices.length));
 for(let i=0;i<ORDER_CAP;i++){
  const entry=entries[i];
  const choice=choices[i];
  out.push(entry?1:0);
  out.push(i<choices.length?1:0);
  const entryId=entry?entryCardId(view,actor,entry):null;
  out.push(...oneHot(entryId?mustId(entryId):null,WHITE_SWORD_IDS.length));
  const choiceId=typeof choice==='string'?visibleId(view,actor,choice):null;
  out.push(...oneHot(choiceId?mustId(choiceId):null,WHITE_SWORD_IDS.length));
 }
 return finish(out);
}

export let OBS_DIM=0;
function finish(out){
 if(!OBS_DIM)OBS_DIM=out.length;
 else if(out.length!==OBS_DIM)throw new ContractError('obs-width',String(out.length));
 for(const value of out)if(!Number.isFinite(value))throw new ContractError('non-finite');
 return Float32Array.from(out);
}
