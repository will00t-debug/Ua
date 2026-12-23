// Entity tokens and shared candidate features. No training and no weight writes.
import assert from 'node:assert/strict';
import test from 'node:test';
import {getDeck} from '../dist/universal-v2/white-sword-ai/deck.mjs';
import {matchRules,newComparedMatch} from '../dist/universal-v2/ai-v3/opening.mjs';
import {dispatchUniversalAction} from '../dist/universal-v2/engine.mjs';
import {ContractError,actionLayout,encodeAction,legalActionMap} from '../training/gym-maskable/encode.mjs';
import {
 ACTION_TYPES,MAX_CANDIDATES,MAX_ENTITIES,SELECT_CAP,
 encodePosition,packObservation,scatterScores,schema
} from '../training/gym-maskable/entity.mjs';
import {SEARCH_INVENTORY} from '../training/gym-maskable/search-inventory.mjs';
import {buildFixtures} from '../training/gym-maskable/hand-swap-fixture.mjs';
import {GymSession, blockChoice, blockFacts} from '../training/gym-maskable/session.mjs';

const DECK=getDeck('white-sword');
const RULES=matchRules('official');
const CARD_AT=schema().entityNames.indexOf('card.0');

function fresh(seed,first=0){
 return newComparedMatch([DECK.pack,DECK.pack],[DECK.counts,DECK.counts],seed,first,RULES);
}
function sameFloats(left,right){
 assert.equal(left.length,right.length);
 for(let i=0;i<left.length;i++)assert.equal(left[i],right[i]);
}
function cardHot(row){
 return row.slice(CARD_AT,CARD_AT+13);
}
function coveragePick(mapped){
 const rare=new Set(['raid','event','activate','chooseRaidLeave','chooseTopFilteredMany','chooseTopOrder',
  'chooseOutsideRecovery','chooseRestLock','chooseRetireBp','chooseLineMove','chooseLineSlot','chooseRestTwo',
  'chooseSelfFront','chooseApRecovery','chooseTopFiltered']);
 let best=null;
 let bestScore=Infinity;
 for(const [index,action] of mapped.byIndex){
  let rank=50;
  const skip=action.mode==='skip'||action.mode==='decline'||action.mode==='redraw'||
   (action.uid==null&&['chooseLineMove','chooseRetireBp','chooseRestLock','chooseDiscardGate',
    'chooseOutsideRecovery','chooseBlock','chooseApRecovery','chooseTopFilteredMany'].includes(action.type));
  if(skip)rank=36;
  else if(rare.has(action.type))rank=1;
  else if(action.type==='chooseAttackLife'&&(action.indices||[]).length>1)rank=0;
  else if(action.type==='chooseTrigger'&&action.mode!=='skip')rank=2;
  else if(action.type==='play'&&action.line==='energy')rank=8;
  else if(action.type==='attack')rank=16;
  else if(action.type==='next')rank=30;
  const score=rank*100000+index;
  if(score<bestScore){bestScore=score;best=index;}
 }
 return best;
}

test('caps fail closed and the schema keeps the stable action width',()=>{
 const spec=schema();
 assert.equal(spec.actionDim,3815);
 assert.equal(spec.maxCandidates,MAX_CANDIDATES);
 assert.equal(spec.selectCap,SELECT_CAP);
 assert.ok(ACTION_TYPES.includes('chooseRestTwo'));
 assert.ok(!spec.entityNames.some(name=>/uid|seed/i.test(name)));
 assert.ok(!spec.candidateNames.some(name=>/uid|seed|hash|bucket/i.test(name)));
 const entity=Array.from({length:MAX_ENTITIES+1},()=>Array(spec.entityDim).fill(0));
 assert.throws(()=>packObservation(entity,[]),error=>error instanceof ContractError&&error.code==='entity-cap');
 const features=Array(spec.candidateDim).fill(0);
 const pointers=Array(spec.pointerDim).fill(-1);
 const candidates=Array.from({length:MAX_CANDIDATES+1},(_item,index)=>({
  actionIndex:index,features,pointers
 }));
 assert.throws(()=>packObservation([Array(spec.entityDim).fill(0)],candidates),
  error=>error instanceof ContractError&&error.code==='candidate-cap');
 const state=fresh(195300);
 const hand=state.players[0].hand;
 const nine={type:'chooseAttackLife',indices:[0,1,2,3,4,5,6,7,8]};
 const index=0;
 assert.throws(()=>encodePosition(DECK.pack,state,0,[],0,{byIndex:new Map([[index,nine]])}),
  error=>error instanceof ContractError&&error.code==='select-cap');
 const pairIndex=encodeAction(state,{type:'chooseDiscardGate',uids:[hand[0].uid,hand[2].uid]});
 const encoded=encodePosition(DECK.pack,state,0,[],0,{
  byIndex:new Map([[pairIndex,{type:'chooseDiscardGate',uids:[hand[0].uid,hand[2].uid]}]])
 });
 const select=encoded.candidates[0].pointers.slice(spec.pointerSelect,spec.pointerSelect+2);
 assert.deepEqual(select,[encoded.refs.uidToEntity.get(hand[0].uid),encoded.refs.uidToEntity.get(hand[2].uid)]);
 const flipped=encodePosition(DECK.pack,state,0,[],0,{
  byIndex:new Map([[pairIndex,{type:'chooseDiscardGate',uids:[hand[2].uid,hand[0].uid]}]])
 });
 const flippedSelect=flipped.candidates[0].pointers.slice(spec.pointerSelect,spec.pointerSelect+2);
 assert.deepEqual(flippedSelect,[encoded.refs.uidToEntity.get(hand[2].uid),encoded.refs.uidToEntity.get(hand[0].uid)]);
 assert.notDeepEqual(select,flippedSelect);
});

test('legal candidates match stable indices and keep raid, block, life, and cross-turn pending',()=>{
 const found={raid:0,block:0,multi:0,cross:0,window:0,stack:0};
 for(let seed=195310;seed<195314&&Object.values(found).some(count=>count===0);seed++){
  for(const first of [0,1]){
   let state=fresh(seed,first);
   const history=[];
   for(let step=0;step<120&&state.status==='playing';step++){
    const mapped=legalActionMap(DECK.pack,state);
    const actor=mapped.actor;
    const encoded=encodePosition(DECK.pack,state,actor,history,first,mapped);
    assert.equal(encoded.candidates.length,mapped.byIndex.size);
    const indices=encoded.candidates.map(candidate=>candidate.actionIndex);
    assert.equal(new Set(indices).size,indices.length);
    for(const candidate of encoded.candidates){
     assert.equal(candidate.actionIndex,encodeAction(state,candidate.action));
     const select=candidate.pointers.slice(schema().pointerSelect,schema().pointerSelect+SELECT_CAP).filter(value=>value>=0);
     if(Array.isArray(candidate.action.indices))assert.equal(select.length,candidate.action.indices.length);
     if(Array.isArray(candidate.action.uids))assert.equal(select.length,candidate.action.uids.length);
     if(candidate.action.type==='raid'){
      found.raid++;
      const raidRole=schema().entityNames.indexOf('role.'+schema().roles.indexOf('raid'));
      const stackAt=schema().entityNames.indexOf('stackValid');
      const layers=encoded.rows.filter(row=>row[raidRole]===1);
      if(layers.length){
       assert.ok(layers.every(row=>row[stackAt]===1));
       found.stack++;
      }
      assert.ok(candidate.pointers[schema().pointerBase]>=0);
      assert.ok(candidate.pointers[schema().pointerDest]>=0);
      assert.equal(candidate.features[schema().candidateNames.indexOf('lineOmitted')],candidate.action.line?0:1);
     }
     if(candidate.action.type==='chooseBlock')found.block++;
     if((candidate.action.indices||[]).length>1)found.multi++;
     if(candidate.action.type==='chooseTopFilteredMany'&&candidate.action.uid!=null){
      const group=candidate.pointers.slice(schema().pointerGroup,schema().pointerGroup+SELECT_CAP).filter(value=>value>=0);
      assert.ok(group.length>=2);
      found.window++;
     }
    }
    if(state.pending&&state.pending.player!==state.active){
     found.cross++;
     assert.equal(encoded.rows[0][schema().entityNames.indexOf('pendingMe')],1);
    }
    const index=coveragePick(mapped);
    const action=mapped.byIndex.get(index);
    state=dispatchUniversalAction(DECK.pack,state,action,{actor});
    history.push({
     actor,type:action.type,mode:typeof action.mode==='string'?action.mode:'',
     line:action.line==='front'||action.line==='energy'?action.line:'',
     slot:Number.isInteger(action.slot)?action.slot:null,cardId:'',public:true
    });
    if(history.length>8)history.shift();
   }
  }
 }
 for(const [name,count] of Object.entries(found))assert.ok(count>0,name);
});

test('reordering candidates moves scores onto the same stable actions',()=>{
 const indices=[4,11,2,90];
 const scores=[0.2,-1,3,0.5];
 const left=scatterScores(indices,scores);
 const order=[2,0,3,1];
 const right=scatterScores(order.map(item=>indices[item]),order.map(item=>scores[item]));
 assert.deepEqual(left,right);
 assert.equal(left[4],0.2);
 assert.equal(left[90],0.5);
 assert.throws(()=>scatterScores([1,1],[0,1]),error=>error.code==='scatter-collision');
});

test('a hand reorder moves the entity and the play index together',()=>{
 const state=fresh(195320);
 const hand=state.players[0].hand;
 const left=hand[0];
 const right=hand.find(card=>card.cardId!==left.cardId);
 assert.ok(right);
 const before=encodePosition(DECK.pack,state,0,[],0,legalActionMap(DECK.pack,state));
 const handRole=schema().entityNames.indexOf('role.'+schema().roles.indexOf('hand'));
 const orderAt=schema().entityNames.indexOf('orderValid');
 assert.ok(before.rows.some(row=>row[handRole]===1));
 for(const row of before.rows)if(row[handRole]===1)assert.equal(row[orderAt],0);
 const play=encodeAction(state,{type:'play',uid:left.uid,line:'front',slot:0});
 const other=hand.indexOf(right);
 const held=hand[0];
 hand[0]=hand[other];
 hand[other]=held;
 const after=encodePosition(DECK.pack,state,0,[],0,legalActionMap(DECK.pack,state));
 sameFloats(cardHot(before.rows[before.refs.uidToEntity.get(left.uid)]),cardHot(after.rows[after.refs.uidToEntity.get(left.uid)]));
 const moved=encodeAction(state,{type:'play',uid:left.uid,line:'front',slot:0});
 assert.notEqual(play,moved);
 const mapped={byIndex:new Map([[moved,{type:'play',uid:left.uid,line:'front',slot:0}]])};
 const pointed=encodePosition(DECK.pack,state,0,[],0,mapped);
 assert.equal(pointed.candidates[0].pointers[schema().pointerSource],pointed.refs.uidToEntity.get(left.uid));
 assert.equal(pointed.candidates[0].actionIndex,moved);
});

test('hidden cards, deck order, and the match rng do not change the visible vector',()=>{
 const state=fresh(195321,1);
 const actor=state.pending?.player??state.active;
 const before=encodePosition(DECK.pack,state,actor,[],1);
 const hidden=state.players[1-actor];
 const deck=hidden.deck;
 const top=deck[0];
 deck[0]=deck[deck.length-1];
 deck[deck.length-1]=top;
 const swapIds=(cards)=>{
  const first=cards[0];
  const second=cards.find(card=>card&&card!==first&&card.cardId!==first.cardId);
  if(!first||!second)return;
  const held=first.cardId;
  first.cardId=second.cardId;
  second.cardId=held;
 };
 swapIds(hidden.hand);
 swapIds(hidden.deck);
 swapIds(hidden.life.filter(card=>card&&card.faceUp!==true&&card.lifePublic!==true));
 state.rng=(state.rng+99)>>>0;
 const after=encodePosition(DECK.pack,state,actor,[],1);
 sameFloats(before.observation,after.observation);
});

test('the entity wire uses the stable mask and does not publish a uid field',()=>{
 const session=new GymSession();
 const view=session.reset({seed:195322,first:0,seat:0,policySeed:3,maxSteps:20,entity:true});
 assert.equal(view.fault,false,view.error||'');
 assert.equal(view.obsDim,schema().obsDim);
 assert.equal(Object.hasOwn(view,'uid'),false);
 const obs=new Float32Array(Buffer.from(view.obs,'base64').buffer);
 assert.equal(obs.length,schema().obsDim);
 assert.equal(obs[schema().candidateCount],view.legalCount);
 const mask=Buffer.from(view.mask,'base64');
 assert.equal(mask.length,3815);
 assert.equal([...mask].reduce((sum,bit)=>sum+bit,0),view.legalCount);
});

test('a hand permutation keeps semantic actions and drops the hand index',()=>{
 const built=buildFixtures();
 assert.equal(built.swap.handOrderClear,true);
 assert.equal(built.swap.boardSlotKept,true);
 assert.equal(built.swap.lifeKept,true);
 assert.equal(built.swap.sourced,true);
 assert.ok(built.swap.groups.length>=2);
 assert.equal(built.mulligan.cardless,true);
 assert.notEqual(built.mulligan.keep,built.mulligan.redraw);
});

test('a block window separates a legal blocker from a pass',()=>{
 const facts=blockFacts([
  {type:'chooseBlock',uid:null},
  {type:'chooseBlock',uid:'1-2'},
  {type:'next'}
 ]);
 assert.equal(facts.legalBlockers,1);
 assert.equal(facts.legalPasses,1);
 assert.equal(facts.opportunity,true);
 assert.equal(blockChoice({type:'chooseBlock',uid:null}),'pass');
 assert.equal(blockChoice({type:'chooseBlock',uid:'1-2'}),'assign');
 assert.equal(blockChoice({type:'next'}),'');
 const passOnly=blockFacts([{type:'chooseBlock',uid:null}]);
 assert.equal(passOnly.opportunity,false);
 assert.equal(passOnly.legalPasses,1);
});

function moveZone(state,player,target){
 const person=state.players[player];
 for(const zone of ['deck','hand','life','removed']){
  while(person.outside.length<target&&person[zone].length)person.outside.push(person[zone].pop());
 }
 if(person.outside.length!==target)throw new Error('outside '+person.outside.length);
}
function outsideRows(encoded,version){
 const spec=schema(version);
 const role=spec.entityNames.indexOf('role.'+spec.roles.indexOf('outside'));
 return encoded.rows.filter(row=>row[role]===1);
}

test('version 3 keeps version 2 indices and stores every outside card',()=>{
 const state=fresh(11,0);
 const mapped2=legalActionMap(DECK.pack,state,2);
 const mapped3=legalActionMap(DECK.pack,state,3);
 assert.deepEqual([...mapped2.byIndex.keys()].sort((a,b)=>a-b),[...mapped3.byIndex.keys()].sort((a,b)=>a-b));
 const open2=encodePosition(DECK.pack,state,0,[],0,mapped2,2);
 const open3=encodePosition(DECK.pack,state,0,[],0,mapped3,3);
 sameFloats(open2.observation,open3.observation);
 assert.equal(schema(2).actionDim,3815);
 assert.equal(schema(2).obsDim,schema(3).obsDim);
 assert.equal(schema(3).outsideCap,50);
 assert.ok(schema(3).actionDim>schema(2).actionDim);

 moveZone(state,0,24);
 const full2=encodePosition(DECK.pack,state,0,[],0,legalActionMap(DECK.pack,state,2),2);
 const full3=encodePosition(DECK.pack,state,0,[],0,legalActionMap(DECK.pack,state,3),3);
 sameFloats(full2.observation,full3.observation);
 const early={type:'chooseOutsideRecovery',uid:state.players[0].outside[0].uid};
 assert.equal(encodeAction(state,early,2),encodeAction(state,early,3));

 moveZone(state,0,25);
 assert.throws(()=>encodePosition(DECK.pack,state,0,[],0,null,2),error=>error instanceof ContractError&&error.code==='outside-cap'&&error.message.includes('25'));
 const held=encodePosition(DECK.pack,state,0,[],0,legalActionMap(DECK.pack,state,3),3);
 assert.equal(outsideRows(held,3).length,25);
 assert.ok(held.rows.length<=MAX_ENTITIES);
 assert.ok(held.candidates.length<=MAX_CANDIDATES);
 const lateUid=state.players[0].outside[24].uid;
 const late={type:'chooseOutsideRecovery',uid:lateUid};
 assert.throws(()=>encodeAction(state,late,2),error=>error instanceof ContractError&&error.code==='outside-cap');
 const lateIndex=encodeAction(state,late,3);
 assert.ok(lateIndex>=actionLayout(2).n);
 assert.ok(lateIndex<actionLayout(3).n);
 const play={type:'play',from:'outside',uid:lateUid,line:'front',slot:0};
 const played=encodeAction(state,play,3);
 assert.notEqual(played,lateIndex);
 assert.ok(played>=actionLayout(2).n);

 moveZone(state,0,50);
 const all=encodePosition(DECK.pack,state,0,[],0,legalActionMap(DECK.pack,state,3),3);
 assert.equal(outsideRows(all,3).length,50);
 assert.ok(all.rows.length<=MAX_ENTITIES);
 state.players[0].outside.push(state.players[0].outside[0]);
 assert.throws(()=>encodePosition(DECK.pack,state,0,[],0,null,3),error=>error instanceof ContractError&&error.code==='outside-cap'&&error.message.includes('51'));
 state.players[0].outside.pop();

 const sample=all.candidates[0]||open3.candidates[0];
 const overflow=Array.from({length:MAX_CANDIDATES+1},(_,index)=>({
  features:sample.features,pointers:sample.pointers,actionIndex:index
 }));
 assert.throws(()=>packObservation(all.rows,overflow,3),error=>error instanceof ContractError&&error.code==='candidate-cap');
 const tooMany=Array.from({length:MAX_ENTITIES+1},()=>all.rows[0]);
 assert.throws(()=>packObservation(tooMany,[sample],3),error=>error instanceof ContractError&&error.code==='entity-cap');
});

test('lookahead stays unwired',()=>{
 assert.equal(SEARCH_INVENTORY.connected,false);
 assert.equal(SEARCH_INVENTORY.takesOfficialDecisions,false);
 assert.equal(SEARCH_INVENTORY.cost.measured,false);
 assert.ok(SEARCH_INVENTORY.outputsAreNotWinRates.includes('candidate logits'));
});
