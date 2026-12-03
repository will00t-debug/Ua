// Entity tokens and full legal-candidate features for one white-sword decision.
// Physical uids are step-local lookup keys. They are not written into the vector.
// A count past a declared cap throws. Nothing is shortened to fit.
import {WHITE_SWORD_IDS} from '../../dist/universal-v2/white-sword-ai/constants.mjs';
import {universalBp,universalPrivateChoices,universalPublicView} from '../../dist/universal-v2/engine.mjs';
import {
 ACTION_DIM,AP_CAP,COLORS,ContractError,HAND,HISTORY_CAP,HISTORY_MODES,HISTORY_TYPES,
 LAYER_CAP,LIFE_SLOTS,OPEN_TRIGGER_CAP,ORDER_CAP,OUTSIDE,OUTSIDE_FULL,PENDING_KINDS,PHASES,REMOVED,
 actionLayout,
 RESTRICTIONS,TRIGGERS,TYPES,WINDOW,encodeAction,legalActionMap
} from './encode.mjs';

export const MAX_ENTITIES=384;
export const MAX_CANDIDATES=256;
export const SELECT_CAP=8;
export const ROLES=[
 'context','hand','board','raid','under','outside','removed','life',
 'knownTop','history','orderEntry','orderChoice','ap','trigger'
];
export const ACTION_TYPES=[
 'next','extraDraw','openingMulligan','chooseBlock','chooseDiscardGate','chooseTopCard',
 'chooseTrigger','chooseLineMove','chooseRetireBp','chooseRestLock','chooseRestTwo','chooseOutsideRecovery',
 'chooseTopFilteredMany','chooseTopFiltered','chooseRaidLeave','chooseApRecovery',
 'chooseHandLimit','chooseDiscard','event','play','move','step','raid','attack','activate',
 'chooseLineSlot','chooseTopOrder','chooseAttackLife','chooseSelfFront',
 'chooseLifeOrder','chooseLifeEffect','choosePhaseOrder','chooseRetirementOrder',
 'chooseMoveEffectOrder'
];
export const FROM_ZONES=['','hand','outside','removed'];
const KEYWORDS=['gotei','frontForbidden','mustBlock','impactNull','bpDownImmune','step','raidName'];
const POINTER_NAMES=['source','base','target','dest','replaced'];
export const POINTER_DIM=POINTER_NAMES.length+SELECT_CAP+SELECT_CAP+1;

const ID_OF=new Map(WHITE_SWORD_IDS.map((id,index)=>[id,index]));
const WINDOW_TYPES=new Set(['chooseTopOrder','chooseTopFiltered','chooseTopFilteredMany']);
const ORDER_TYPES=new Set([
 'chooseLifeOrder','chooseLifeEffect','choosePhaseOrder','chooseRetirementOrder','chooseMoveEffectOrder'
]);
// pending.choices is an ordered list only while lives are being ordered.
// Every other choices array is a pool of single-card candidates.
const ORDER_CHOICE_KINDS=new Set(['life-batch-order']);

export function assertOrderLists(pending){
 const entries=Array.isArray(pending?.entries)?pending.entries:[];
 const choices=Array.isArray(pending?.choices)?pending.choices:[];
 if(entries.length>ORDER_CAP)throw new ContractError('order-cap',String(entries.length));
 if(ORDER_CHOICE_KINDS.has(pending?.kind)&&choices.length>ORDER_CAP)
  throw new ContractError('order-cap',String(choices.length));
 return {entries,choices};
}
 const ACTION_KEYS=new Set([
 'type','mode','uid','baseUid','targetUid','replaceUid','uids','indices','key','line','slot','from'
]);
const MODES=[...HISTORY_MODES,'getDeploy'];

function layout(fields){
 const names=[];
 const at={};
 for(const field of fields){
  at[field.name]=names.length;
  if(field.size===1)names.push(field.name);
  else for(let i=0;i<field.size;i++)names.push(field.name+'.'+i);
 }
 return {names,at,dim:names.length};
}
function hot(size,name){
 return {name,size};
}
const ENTITY_LAYOUT=layout([
 hot(1,'occupied'),hot(ROLES.length,'role'),hot(1,'ownerMe'),hot(1,'ownerOpp'),
 hot(1,'lineFront'),hot(1,'lineEnergy'),hot(1,'slotValid'),hot(1,'slot'),
 hot(1,'stackValid'),hot(1,'stack'),hot(1,'orderValid'),hot(1,'order'),
 hot(1,'lifeValid'),hot(1,'lifeIndex'),hot(1,'ready'),hot(1,'faceDown'),
 hot(1,'hasCurrentBp'),hot(1,'currentBp'),hot(WHITE_SWORD_IDS.length,'card'),
 hot(COLORS.length,'color'),hot(TYPES.length,'type'),hot(1,'triggerNone'),hot(TRIGGERS.length,'trigger'),
 hot(1,'printedEnergy'),hot(1,'printedAp'),hot(1,'printedBp'),hot(1,'gen'),hot(1,'produces'),
 hot(KEYWORDS.length,'keyword'),hot(RESTRICTIONS.length,'restriction'),hot(1,'raidDepth'),
 hot(1,'triggerChecking'),hot(1,'apInPlay'),
 hot(HISTORY_TYPES.length,'historyType'),hot(MODES.length,'historyMode'),
 hot(PHASES.length,'phase'),hot(1,'viewerFirst'),hot(1,'activeMe'),hot(1,'turn'),
 hot(1,'pendingNone'),hot(PENDING_KINDS.length,'pending'),hot(1,'pendingMe'),hot(1,'pendingCount'),
 hot(1,'lifeMe'),hot(1,'lifeOpp'),hot(1,'deckMe'),hot(1,'deckOpp'),hot(1,'handMe'),hot(1,'handOpp'),
 hot(1,'apMe'),hot(1,'apTotalMe'),hot(1,'apOpp'),hot(1,'apTotalOpp'),
 hot(1,'energyMe'),hot(1,'energyOpp'),hot(COLORS.length,'colorMe'),hot(COLORS.length,'colorOpp'),
 hot(1,'battle'),hot(1,'battleBp'),hot(1,'battleDamage'),hot(1,'battleImpact'),hot(1,'battleMine'),
 hot(WHITE_SWORD_IDS.length,'battleCard'),hot(1,'lifeDefenderMe'),hot(1,'playing')
]);
const CANDIDATE_LAYOUT=layout([
 hot(ACTION_TYPES.length,'type'),hot(MODES.length,'mode'),hot(FROM_ZONES.length,'from'),
 hot(1,'lineFront'),hot(1,'lineEnergy'),hot(1,'lineOmitted'),hot(1,'slotValid'),hot(1,'slot'),
 hot(1,'replace'),hot(1,'cardless'),hot(1,'selectCount'),hot(1,'groupCount'),
 hot(1,'chosenValid'),hot(1,'chosen'),
 hot(1,'pay'),hot(1,'decline'),hot(1,'payAp'),
 hot(1,'hasSource'),hot(1,'hasBase'),hot(1,'hasTarget'),hot(1,'hasDest'),hot(1,'hasReplaced')
]);
export const ENTITY_DIM=ENTITY_LAYOUT.dim;
export const CANDIDATE_DIM=CANDIDATE_LAYOUT.dim;

function offsets(){
 let cursor=0;
 const entityCount=cursor;cursor+=1;
 const candidateCount=cursor;cursor+=1;
 const entities=cursor;cursor+=MAX_ENTITIES*ENTITY_DIM;
 const candidates=cursor;cursor+=MAX_CANDIDATES*CANDIDATE_DIM;
 const pointers=cursor;cursor+=MAX_CANDIDATES*POINTER_DIM;
 const actionIndex=cursor;cursor+=MAX_CANDIDATES;
 return {obsDim:cursor,entityCount,candidateCount,entities,candidates,pointers,actionIndex};
}
const OFFSETS=offsets();

export function schema(version=2){
 if(version!==2&&version!==3)throw new ContractError('schema-version',String(version));
 const layout=actionLayout(version);
 return {
  version,
  outsideCap:version===3?OUTSIDE_FULL:OUTSIDE,
  maxEntities:MAX_ENTITIES,
  maxCandidates:MAX_CANDIDATES,
  selectCap:SELECT_CAP,
  entityDim:ENTITY_DIM,
  candidateDim:CANDIDATE_DIM,
  pointerDim:POINTER_DIM,
  actionDim:layout.n,
  flatObsDim:null,
  ...OFFSETS,
  pointerSource:0,pointerBase:1,pointerTarget:2,pointerDest:3,pointerReplaced:4,
  pointerSelect:5,pointerGroup:5+SELECT_CAP,pointerChosen:5+SELECT_CAP*2,
  roles:ROLES,actionTypes:ACTION_TYPES,modes:MODES,fromZones:FROM_ZONES,
  entityNames:ENTITY_LAYOUT.names,candidateNames:CANDIDATE_LAYOUT.names,
   notes:[
   'uids and the match seed are not features',
   'a hand card has no absolute hand-index feature; the index is only the step-local map to its stable action',
   'board slot, life index, and stack index stay on those entities',
   'select pointers are an unordered set; group pointers keep window and effect order',
   'a candidate past maxCandidates or a selection past selectCap throws',
   'an outside card past outsideCap throws; cards and candidates are not dropped or merged',
   'version 3 appends outside slots 24..49 and keeps version 2 indices for the earlier slots',
   'omitted raid line is recorded as lineOmitted and uses the front cell the stable index executes'
  ]
 };
}

function scale(value,denom){
 const n=Number(value);
 if(!Number.isFinite(n))throw new ContractError('non-finite',String(value));
 return n/denom;
}
function put(row,name,value){
 const at=ENTITY_LAYOUT.at[name];
 if(at===undefined)throw new ContractError('unknown-feature',name);
 row[at]=value;
}
function putHot(row,name,size,index){
 if(index===null||index===undefined)return;
 if(!Number.isInteger(index)||index<0||index>=size)throw new ContractError('one-hot',name);
 const at=ENTITY_LAYOUT.at[name];
 row[at+index]=1;
}
function putCand(row,name,value){
 const at=CANDIDATE_LAYOUT.at[name];
 if(at===undefined)throw new ContractError('unknown-feature',name);
 row[at]=value;
}
function putCandHot(row,name,size,index){
 if(!Number.isInteger(index)||index<0||index>=size)throw new ContractError('one-hot',name);
 row[CANDIDATE_LAYOUT.at[name]+index]=1;
}
function blank(){
 return Array(ENTITY_DIM).fill(0);
}
function producesAmount(value){
 if(typeof value==='number')return value;
 if(value&&typeof value==='object')
  return Object.values(value).reduce((sum,item)=>sum+Number(item||0),0);
 return 0;
}
function keywordBits(card){
 return [
  (card.traits||[]).includes('護廷十三隊')?1:0,
  card.frontForbidden?1:0,card.mustBlock?1:0,card.impactNull?1:0,card.bpDownImmune?1:0,
  card.step?1:0,card.raidName?1:0
 ];
}
function writePrinted(row,pack,cardId){
 if(!cardId)return;
 const card=pack.cards[cardId];
 const id=ID_OF.get(cardId);
 if(!card||id===undefined)throw new ContractError('unknown-card',cardId||'');
 putHot(row,'card',WHITE_SWORD_IDS.length,id);
 putHot(row,'color',COLORS.length,COLORS.indexOf(card.color));
 if(!COLORS.includes(card.color))throw new ContractError('unknown-color',card.color||'');
 const typeIndex=TYPES.indexOf(card.type);
 if(typeIndex<0)throw new ContractError('unknown-type',card.type||'');
 putHot(row,'type',TYPES.length,typeIndex);
 if(card.trigger==null)put(row,'triggerNone',1);
 else{
  const triggerIndex=TRIGGERS.indexOf(card.trigger);
  if(triggerIndex<0)throw new ContractError('unknown-trigger',card.trigger);
  putHot(row,'trigger',TRIGGERS.length,triggerIndex);
 }
 put(row,'printedEnergy',scale(card.energy||0,8));
 put(row,'printedAp',scale(card.ap||0,2));
 put(row,'printedBp',scale(card.bp||0,10000));
 put(row,'gen',scale(card.gen||0,4));
 keywordBits(card).forEach((bit,index)=>{row[ENTITY_LAYOUT.at.keyword+index]=bit;});
}
function writeRestrictions(row,list){
 for(const entry of list||[]){
  const index=RESTRICTIONS.indexOf(entry.kind);
  if(index<0)throw new ContractError('unknown-restriction',entry?.kind||'');
  row[ENTITY_LAYOUT.at.restriction+index]=1;
 }
}
function visibleId(view,actor,uid){
 if(typeof uid!=='string'||!/^[01]-\d+$/.test(uid))return null;
 const sides=[view.players[actor],view.players[1-actor]];
 const scan=(card,allowHidden)=>{
  if(!card)return null;
  if(card.uid===uid&&card.cardId&&(allowHidden||card.faceDown!==true))return card.cardId;
  for(const layer of [...(card.raidLayers||[]),...(card.underLayers||[])]){
   const found=scan(layer,allowHidden);
   if(found)return found;
  }
  return null;
 };
 for(const card of view.players[actor].hand||[]){
  const found=scan(card,true);
  if(found)return found;
 }
 for(const side of sides){
  const own=side===view.players[actor];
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

export function packObservation(entityRows,candidateRows,version=2){
 if(version!==2&&version!==3)throw new ContractError('schema-version',String(version));
 if(entityRows.length>MAX_ENTITIES)throw new ContractError('entity-cap',String(entityRows.length));
 if(candidateRows.length>MAX_CANDIDATES)throw new ContractError('candidate-cap',String(candidateRows.length));
 const actionDim=actionLayout(version).n;
 const out=new Float32Array(OFFSETS.obsDim);
 out[OFFSETS.entityCount]=entityRows.length;
 out[OFFSETS.candidateCount]=candidateRows.length;
 entityRows.forEach((row,index)=>{
  if(row.length!==ENTITY_DIM)throw new ContractError('entity-width',String(row.length));
  out.set(row,OFFSETS.entities+index*ENTITY_DIM);
 });
 const seen=new Set();
 candidateRows.forEach((row,index)=>{
  if(row.features.length!==CANDIDATE_DIM)throw new ContractError('candidate-width',String(row.features.length));
  if(row.pointers.length!==POINTER_DIM)throw new ContractError('pointer-width',String(row.pointers.length));
  if(!Number.isInteger(row.actionIndex)||row.actionIndex<0||row.actionIndex>=actionDim)
   throw new ContractError('scatter-index',String(row.actionIndex));
  if(seen.has(row.actionIndex))throw new ContractError('scatter-collision',String(row.actionIndex));
  seen.add(row.actionIndex);
  out.set(row.features,OFFSETS.candidates+index*CANDIDATE_DIM);
  for(let p=0;p<POINTER_DIM;p++)out[OFFSETS.pointers+index*POINTER_DIM+p]=row.pointers[p];
  out[OFFSETS.actionIndex+index]=row.actionIndex;
 });
 for(let index=candidateRows.length;index<MAX_CANDIDATES;index++){
  out[OFFSETS.actionIndex+index]=-1;
  for(let pointer=0;pointer<POINTER_DIM;pointer++)out[OFFSETS.pointers+index*POINTER_DIM+pointer]=-1;
 }
 for(const value of out)if(!Number.isFinite(value))throw new ContractError('non-finite');
 return out;
}

function selectionPayload(action){
 const kinds=['uid','uids','indices','key'].filter(key=>{
  if(key==='uid')return action.uid!=null;
  if(key==='uids')return Array.isArray(action.uids);
  if(key==='indices')return Array.isArray(action.indices);
  return action.key!=null;
 });
 if(kinds.length>1)throw new ContractError('unmapped-action-field',kinds.join('+'));
 if(Array.isArray(action.uids)&&action.uids.length>SELECT_CAP)
  throw new ContractError('select-cap',String(action.uids.length));
 if(Array.isArray(action.indices)&&action.indices.length>SELECT_CAP)
  throw new ContractError('select-cap',String(action.indices.length));
 return kinds[0]||'';
}

export function encodePosition(pack,state,actor,history,first,mapped=null,version=2){
 if(version!==2&&version!==3)throw new ContractError('schema-version',String(version));
 const outsideCap=version===3?OUTSIDE_FULL:OUTSIDE;
 for(const player of state.players||[]){
  if((player.outside||[]).length>outsideCap)
   throw new ContractError('outside-cap',String(player.outside.length));
  if((player.removed||[]).length>REMOVED)
   throw new ContractError('removed-cap',String(player.removed.length));
 }
 if(actor!==0&&actor!==1)throw new ContractError('bad-seat');
 if(first!==0&&first!==1)throw new ContractError('bad-first');
 if((history||[]).length>HISTORY_CAP)throw new ContractError('history-cap',String(history.length));
 const view=universalPublicView(pack,state,actor);
 if(view.players[1-actor].hand!=null)throw new ContractError('hidden-hand-leak');
 const rows=[];
 const records=[];
 const uidToEntity=new Map();
 const cells=new Map();
 const lifeSlots=new Map();
 function add(spec,uid=null){
  if(rows.length>=MAX_ENTITIES)throw new ContractError('entity-cap',String(rows.length+1));
  const row=blank();
  put(row,'occupied',spec.occupied?1:0);
  putHot(row,'role',ROLES.length,ROLES.indexOf(spec.role));
  if(!ROLES.includes(spec.role))throw new ContractError('unknown-role',spec.role||'');
  put(row,'ownerMe',spec.owner===actor?1:0);
  put(row,'ownerOpp',spec.owner===1-actor?1:0);
  put(row,'lineFront',spec.line==='front'?1:0);
  put(row,'lineEnergy',spec.line==='energy'?1:0);
  if(Number.isInteger(spec.slot)){
   put(row,'slotValid',1);
   put(row,'slot',scale(spec.slot,3));
  }
  if(Number.isInteger(spec.stack)){
   put(row,'stackValid',1);
   put(row,'stack',scale(spec.stack,4));
  }
  if(Number.isInteger(spec.order)){
   put(row,'orderValid',1);
   put(row,'order',scale(spec.order,SELECT_CAP));
  }
  if(Number.isInteger(spec.lifeIndex)){
   put(row,'lifeValid',1);
   put(row,'lifeIndex',scale(spec.lifeIndex,LIFE_SLOTS-1));
  }
  put(row,'ready',spec.ready?1:0);
  put(row,'faceDown',spec.faceDown?1:0);
  if(Number.isFinite(spec.currentBp)){
   put(row,'hasCurrentBp',1);
   put(row,'currentBp',scale(spec.currentBp,10000));
  }
  if(spec.cardId)writePrinted(row,pack,spec.cardId);
  if(Number.isFinite(spec.produces))put(row,'produces',scale(spec.produces,8));
  writeRestrictions(row,spec.restrictions);
  if(Number.isFinite(spec.raidDepth))put(row,'raidDepth',scale(spec.raidDepth,4));
  if(spec.checking)put(row,'triggerChecking',1);
  if(spec.inPlay)put(row,'apInPlay',1);
  if(spec.role==='history'){
   const typeIndex=HISTORY_TYPES.indexOf(spec.historyType||'');
   if(typeIndex<0)throw new ContractError('unknown-history',spec.historyType||'');
   putHot(row,'historyType',HISTORY_TYPES.length,typeIndex);
  }
  if(spec.historyMode!==undefined&&spec.role==='history'){
   const modeIndex=MODES.indexOf(spec.historyMode||'');
   if(modeIndex<0)throw new ContractError('unknown-history-mode',spec.historyMode||'');
   putHot(row,'historyMode',MODES.length,modeIndex);
  }
  const index=rows.length;
  rows.push(row);
  records.push({role:spec.role,owner:spec.owner??null,line:spec.line||'',slot:spec.slot??null,uid:uid||null});
  if(uid){
   if(uidToEntity.has(uid))throw new ContractError('duplicate-uid');
   uidToEntity.set(uid,index);
  }
  return index;
 }
 function addLayers(layers,role,owner,line,slot){
  const list=layers||[];
  if(list.length>LAYER_CAP)throw new ContractError('layer-cap',String(list.length));
  list.forEach((layer,index)=>{
   if(!layer)return;
   const hidden=layer.faceDown===true&&!layer.cardId;
   add({
    role,owner,line,slot,stack:index,occupied:1,
    faceDown:layer.faceDown===true,cardId:hidden?'':(layer.cardId||''),ready:layer.ready===true
   },layer.uid||null);
   if((layer.stack||[]).length||(layer.under||[]).length){
    addLayers(layer.raidLayers||layer.stack,role,owner,line,slot);
    addLayers(layer.underLayers||layer.under,'under',owner,line,slot);
   }
  });
 }

 const context=add({role:'context',occupied:1,owner:actor});
 const me=view.players[actor];
 const opp=view.players[1-actor];
 putHot(rows[context],'phase',PHASES.length,PHASES.indexOf(view.phase));
 if(!PHASES.includes(view.phase))throw new ContractError('unknown-phase',view.phase||'');
 put(rows[context],'viewerFirst',actor===first?1:0);
 put(rows[context],'activeMe',view.active===actor?1:0);
 put(rows[context],'turn',scale(view.turn||0,40));
 const pending=view.pending;
 if(pending&&!PENDING_KINDS.includes(pending.kind))throw new ContractError('unknown-pending',pending.kind||'');
 if(pending)putHot(rows[context],'pending',PENDING_KINDS.length,PENDING_KINDS.indexOf(pending.kind));
 else put(rows[context],'pendingNone',1);
 put(rows[context],'pendingMe',pending&&pending.player===actor?1:0);
 put(rows[context],'pendingCount',scale(state.pending?.count||0,LIFE_SLOTS));
 put(rows[context],'playing',state.status==='playing'?1:0);
 for(const [side,prefix] of [[me,'Me'],[opp,'Opp']]){
  put(rows[context],'life'+prefix,scale(side.lifeCount,LIFE_SLOTS));
  put(rows[context],'deck'+prefix,scale(side.deckCount,50));
  put(rows[context],'hand'+prefix,scale(side.handCount,HAND));
  put(rows[context],'ap'+prefix,scale(side.apReady,AP_CAP));
  put(rows[context],'apTotal'+prefix,scale(side.apTotal,AP_CAP));
  put(rows[context],'energy'+prefix,scale(side.energyTotal,16));
  for(const color of COLORS){
   const amount=Number(side.energyByColor?.[color]||0);
   rows[context][ENTITY_LAYOUT.at['color'+prefix]+COLORS.indexOf(color)]=scale(amount,16);
  }
  for(const key of Object.keys(side.energyByColor||{}))
   if(!COLORS.includes(key))throw new ContractError('unknown-color',key);
 }
 const battle=view.battle;
 if(battle){
  put(rows[context],'battle',1);
  put(rows[context],'battleBp',scale(battle.bp,10000));
  put(rows[context],'battleDamage',scale(battle.damage,4));
  put(rows[context],'battleImpact',scale(battle.impact,2));
  put(rows[context],'battleMine',battle.owner===actor?1:0);
  if(battle.cardId){
   const id=ID_OF.get(battle.cardId);
   if(id===undefined)throw new ContractError('unknown-card',battle.cardId);
   putHot(rows[context],'battleCard',WHITE_SWORD_IDS.length,id);
  }
 }
 if(pending?.kind==='attack-life-target')
  put(rows[context],'lifeDefenderMe',pending.defender===actor?1:0);

 if((me.hand||[]).length>HAND)throw new ContractError('hand-cap',String(me.hand.length));
 (me.hand||[]).forEach(card=>{
  add({role:'hand',owner:actor,occupied:1,cardId:card.cardId,ready:true},card.uid);
 });
 for(const owner of [actor,1-actor]){
  for(const line of ['front','energy']){
   const zone=view.players[owner][line];
   if(!Array.isArray(zone)||zone.length!==4)throw new ContractError('board-line');
   for(let slot=0;slot<4;slot++){
    const card=zone[slot];
    const physical=state.players[owner][line][slot];
    if(!card){
     const index=add({role:'board',owner,line,slot,occupied:0});
     cells.set(owner+'|'+line+'|'+slot,index);
     continue;
    }
    if(!physical)throw new ContractError('board-body-missing');
    const currentBp=typeof card.bp==='number'?card.bp:universalBp(pack,state,physical);
    const index=add({
     role:'board',owner,line,slot,occupied:1,cardId:card.cardId,ready:card.ready===true,
     currentBp,produces:producesAmount(card.produces??card.baseProduces),
     restrictions:card.restrictions,raidDepth:card.raidDepth||(card.raidLayers||[]).length||0
    },card.uid);
    cells.set(owner+'|'+line+'|'+slot,index);
    addLayers(card.raidLayers,'raid',owner,line,slot);
    addLayers(card.underLayers,'under',owner,line,slot);
   }
  }
 }
 for(const [owner,zone,role,cap,code] of [
  [actor,me.outside,'outside',outsideCap,'outside-cap'],
  [1-actor,opp.outside,'outside',outsideCap,'outside-cap'],
  [actor,me.removed,'removed',REMOVED,'removed-cap'],
  [1-actor,opp.removed,'removed',REMOVED,'removed-cap']
 ]){
  if((zone||[]).length>cap)throw new ContractError(code,String(zone.length));
  (zone||[]).forEach((card,index)=>{
   add({role,owner,occupied:1,order:index,cardId:card.cardId},card.uid);
  });
 }
 for(const owner of [actor,1-actor]){
  const side=view.players[owner];
  const physical=state.players[owner].life||[];
  if((side.lifeCount||0)>LIFE_SLOTS)throw new ContractError('life-cap',String(side.lifeCount));
  if(physical.length!==side.lifeCount)throw new ContractError('life-count');
  const published=new Map();
  for(const entry of side.publicLife||[])published.set(entry.uid,{cardId:entry.cardId,index:entry.index});
  for(const entry of side.faceUpLife||[]){
   const prior=published.get(entry.uid)||{};
   prior.cardId=entry.cardId;
   prior.faceUp=true;
   published.set(entry.uid,prior);
  }
  physical.forEach((card,index)=>{
   const pub=card?.uid?published.get(card.uid):null;
   const id=add({
    role:'life',owner,occupied:card?1:0,lifeIndex:index,
    cardId:pub?.cardId||'',faceDown:card?pub==null:false
   },pub?card.uid:null);
   lifeSlots.set(owner+'|'+index,id);
  });
 }
 const windowEntities=[];
 if(state.pending?.player===actor&&Array.isArray(state.pending.uids)){
  if(state.pending.uids.length>WINDOW)throw new ContractError('window-cap',String(state.pending.uids.length));
  const owned=[...(state.players[actor].deck||[]),...(state.players[actor].hand||[])];
  state.pending.uids.forEach((uid,index)=>{
   const card=owned.find(item=>item?.uid===uid);
   if(!card?.cardId)throw new ContractError('window-card-missing');
   windowEntities.push(add({role:'knownTop',owner:actor,occupied:1,order:index,cardId:card.cardId}));
  });
 }
 if(state.pending?.kind==='private-top-place'&&state.pending.player===actor){
  const peeked=universalPrivateChoices(pack,state,actor)?.options?.[0]?.card?.cardId;
  if(!peeked)throw new ContractError('peek-missing');
  windowEntities.push(add({
   role:'knownTop',owner:actor,occupied:1,order:windowEntities.length,cardId:peeked
  }));
 }
 (history||[]).forEach((step,index)=>{
  add({
   role:'history',owner:step.actor,occupied:1,order:index,
   historyType:step.type||'',historyMode:step.mode||'',
   line:step.line==='front'||step.line==='energy'?step.line:'',
   slot:Number.isInteger(step.slot)?step.slot:null,
   cardId:step.cardId||''
  });
 });
 const orderEntities=[];
 const choiceEntities=[];
 if(state.pending?.player===actor){
  // An entry list is the sequence being ordered. A long candidate pool is not.
  const {entries,choices}=assertOrderLists(state.pending);
  entries.forEach((entry,index)=>{
   orderEntities.push(add({
    role:'orderEntry',owner:actor,occupied:1,order:index,cardId:entryCardId(view,actor,entry)||''
   }));
  });
  choices.forEach((choice,index)=>{
   const cardId=typeof choice==='string'?visibleId(view,actor,choice):null;
   choiceEntities.push(add({
    role:'orderChoice',owner:actor,occupied:1,order:index,cardId:cardId||''
   }));
  });
 }
 for(const owner of [actor,1-actor]){
  const cards=view.players[owner].apCards||[];
  if(cards.length>AP_CAP)throw new ContractError('ap-cap',String(cards.length));
  const physical=state.players[owner].apCards||[];
  if(physical.length!==cards.length)throw new ContractError('ap-count');
  cards.forEach((card,index)=>{
   const id=add({
    role:'ap',owner,occupied:1,slot:index,ready:card.ready===true,inPlay:card.inPlay===true,
    cardId:card.cardId||''
   });
   if(owner===actor&&physical[index]?.uid){
    if(uidToEntity.has(physical[index].uid))throw new ContractError('duplicate-uid');
    uidToEntity.set(physical[index].uid,id);
   }
  });
 }
 const triggers=(view.openTriggers||[]);
 if(triggers.length>OPEN_TRIGGER_CAP)throw new ContractError('trigger-cap',String(triggers.length));
 for(const trigger of triggers){
  const existing=trigger.uid?uidToEntity.get(trigger.uid):undefined;
  if(existing!==undefined){
   if(trigger.checking)rows[existing][ENTITY_LAYOUT.at.triggerChecking]=1;
   continue;
  }
  add({
   role:'trigger',owner:trigger.owner,occupied:1,cardId:trigger.cardId,checking:trigger.checking===true
  },trigger.uid||null);
 }

 const legal=mapped||(state.status==='playing'?legalActionMap(pack,state,version):{byIndex:new Map()});
 const candidates=[];
 const pointersOf=action=>candidatePointers(action);
 function pointer(uid,code){
  if(uid==null)return -1;
  const at=uidToEntity.get(uid);
  if(at===undefined)throw new ContractError(code||'candidate-unmapped');
  return at;
 }
 function candidatePointers(action){
  for(const key of Object.keys(action))
   if(!ACTION_KEYS.has(key))throw new ContractError('unmapped-action-field',key);
  const payload=selectionPayload(action);
  const typeIndex=ACTION_TYPES.indexOf(action.type);
  if(typeIndex<0)throw new ContractError('unmapped-action',action.type||'');
  const mode=typeof action.mode==='string'?action.mode:'';
  const modeIndex=MODES.indexOf(mode);
  if(modeIndex<0)throw new ContractError('unknown-history-mode',mode);
  const from=action.from||'';
  const fromIndex=FROM_ZONES.indexOf(from);
  if(fromIndex<0)throw new ContractError('unmapped-play-from',from);
  const features=Array(CANDIDATE_DIM).fill(0);
  putCandHot(features,'type',ACTION_TYPES.length,typeIndex);
  putCandHot(features,'mode',MODES.length,modeIndex);
  putCandHot(features,'from',FROM_ZONES.length,fromIndex);
  const line=resolveLine(action,state);
  putCand(features,'lineFront',line.line==='front'?1:0);
  putCand(features,'lineEnergy',line.line==='energy'?1:0);
  putCand(features,'lineOmitted',line.omitted?1:0);
  if(Number.isInteger(action.slot)){
   putCand(features,'slotValid',1);
   putCand(features,'slot',scale(action.slot,3));
  }
  putCand(features,'replace',action.replaceUid!=null?1:0);
  const pointers=Array(POINTER_DIM).fill(-1);
  const select=[];
  if(payload==='uids')for(const uid of action.uids)select.push(pointer(uid));
  if(payload==='indices'){
   const defender=state.pending?.defender;
   if(defender!==0&&defender!==1)throw new ContractError('life-defender');
   for(const index of action.indices){
    if(!Number.isInteger(index)||index<0||index>=LIFE_SLOTS)throw new ContractError('life-index',String(index));
    const at=lifeSlots.get(defender+'|'+index);
    if(at===undefined)throw new ContractError('life-index',String(index));
    select.push(at);
   }
  }
  let source=-1;
  let target=-1;
  if(WINDOW_TYPES.has(action.type)){
   if(action.uid!=null){
    const slot=(state.pending?.uids||[]).indexOf(action.uid);
    if(slot<0||slot>=windowEntities.length)throw new ContractError('candidate-unmapped');
    source=windowEntities[slot];
   }
  }else if(payload==='uid'&&!ORDER_TYPES.has(action.type)){
   const at=pointer(action.uid);
   if(records[at].owner===1-actor)target=at;
   else source=at;
  }else if(action.type==='chooseTrigger'&&action.uid==null&&state.pending?.uid&&mode&&mode!=='skip'){
   const at=uidToEntity.get(state.pending.uid);
   if(at!==undefined)source=at;
  }
  const base=pointer(action.baseUid,'candidate-base');
  if(action.targetUid!=null){
   if(target!==-1)throw new ContractError('unmapped-action-field','two-targets');
   target=pointer(action.targetUid,'candidate-target');
  }
  const replaced=pointer(action.replaceUid,'candidate-replaced');
  let dest=-1;
  if(line.line&&Number.isInteger(action.slot)){
   const owner=action.type==='attack'?1-actor:actor;
   dest=cells.get(owner+'|'+line.line+'|'+action.slot);
   if(dest===undefined)throw new ContractError('dest-missing');
  }else if(action.type==='chooseSelfFront'){
   dest=cells.get(actor+'|front|'+action.slot);
   if(dest===undefined)throw new ContractError('dest-missing');
   if(source<0&&records[dest].uid)source=dest;
  }
  const group=[];
  let chosen=-1;
  if(WINDOW_TYPES.has(action.type)){
   if(windowEntities.length>SELECT_CAP)throw new ContractError('select-cap',String(windowEntities.length));
   group.push(...windowEntities);
   chosen=action.uid==null?-1:windowEntities.indexOf(source);
   if(action.uid!=null&&chosen<0)throw new ContractError('candidate-unmapped');
  }else if(action.type==='chooseLifeOrder'){
   if(choiceEntities.length>SELECT_CAP)throw new ContractError('select-cap',String(choiceEntities.length));
   group.push(...choiceEntities);
   chosen=(state.pending.choices||[]).indexOf(action.uid);
   if(chosen<0)throw new ContractError('candidate-unmapped');
   if(source<0)source=group[chosen];
  }else if(ORDER_TYPES.has(action.type)){
   if(orderEntities.length>SELECT_CAP)throw new ContractError('select-cap',String(orderEntities.length));
   group.push(...orderEntities);
   chosen=(state.pending.entries||[]).findIndex(entry=>entry.key===action.key);
   if(chosen<0)throw new ContractError('candidate-unmapped');
   source=group[chosen];
  }else if(action.type==='chooseAttackLife'){
   const defender=state.pending.defender;
   for(let index=0;index<LIFE_SLOTS;index++){
    const at=lifeSlots.get(defender+'|'+index);
    if(at===undefined)break;
    group.push(at);
   }
   if(group.length>SELECT_CAP)throw new ContractError('select-cap',String(group.length));
  }
  const cardless=source<0&&target<0&&base<0&&dest<0&&replaced<0&&select.length===0&&group.length===0;
  putCand(features,'cardless',cardless?1:0);
  putCand(features,'selectCount',scale(select.length,SELECT_CAP));
  putCand(features,'groupCount',scale(group.length,SELECT_CAP));
  putCand(features,'chosenValid',chosen>=0?1:0);
  putCand(features,'chosen',chosen>=0?scale(chosen,SELECT_CAP):0);
  putCand(features,'pay',mode==='pay'?1:0);
  putCand(features,'decline',mode==='decline'?1:0);
  putCand(features,'payAp',action.type==='chooseApRecovery'&&action.uid!=null?1:0);
  pointers[0]=source;pointers[1]=base;pointers[2]=target;pointers[3]=dest;pointers[4]=replaced;
  for(let i=0;i<SELECT_CAP;i++)pointers[5+i]=select[i]??-1;
  for(let i=0;i<SELECT_CAP;i++)pointers[5+SELECT_CAP+i]=group[i]??-1;
  pointers[POINTER_DIM-1]=chosen;
  putCand(features,'hasSource',source>=0?1:0);
  putCand(features,'hasBase',base>=0?1:0);
  putCand(features,'hasTarget',target>=0?1:0);
  putCand(features,'hasDest',dest>=0?1:0);
  putCand(features,'hasReplaced',replaced>=0?1:0);
  return {features,pointers,select,group,chosen};
 }
 for(const [actionIndex,action] of legal.byIndex){
  const built=pointersOf(action);
  const stable=encodeAction(state,action,version);
  if(stable!==actionIndex)throw new ContractError('action-index',String(actionIndex));
  candidates.push({actionIndex,features:built.features,pointers:built.pointers,action});
 }
 const observation=packObservation(rows,candidates,version);
 return {observation,rows,records,candidates,refs:{uidToEntity,cells,lifeSlots,windowEntities}};
}

function resolveLine(action,state){
 if(action.type==='chooseLineSlot'){
  const line=state.pending?.line;
  if(line!=='front'&&line!=='energy')throw new ContractError('unmapped-action','line-slot');
  return {line,omitted:false};
 }
 if(action.type==='move')return {line:'front',omitted:false};
 if(action.type==='step')return {line:'energy',omitted:false};
 if(action.type==='chooseSelfFront')return {line:'front',omitted:false};
 if(action.line==='front'||action.line==='energy')return {line:action.line,omitted:false};
 if(action.line==null||action.line===''){
  if(action.type==='raid'&&Number.isInteger(action.slot))return {line:'front',omitted:true};
  if(action.type==='chooseTrigger'&&action.mode==='raid'&&Number.isInteger(action.slot))
   return {line:'front',omitted:true};
  return {line:'',omitted:false};
 }
 throw new ContractError('unmapped-action-field',String(action.line));
}

export function scatterScores(actionIndices,scores,width=ACTION_DIM){
 if(actionIndices.length!==scores.length)throw new ContractError('scatter-width');
 const out=Array(width).fill(-1e8);
 const seen=new Set();
 for(let i=0;i<scores.length;i++){
  const index=actionIndices[i];
  if(!Number.isInteger(index)||index<0||index>=width)throw new ContractError('scatter-index',String(index));
  if(seen.has(index))throw new ContractError('scatter-collision',String(index));
  seen.add(index);
  out[index]=scores[i];
 }
 return out;
}
