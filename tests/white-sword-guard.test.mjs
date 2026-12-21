import test from 'node:test';
import assert from 'node:assert/strict';
import {isDeepStrictEqual} from 'node:util';
import {getDeck} from '../dist/universal-v2/white-sword-ai/deck.mjs';
import {newUniversalMatch,legalUniversalActions,dispatchUniversalAction} from '../dist/universal-v2/engine.mjs';
import {buildV16Request,guardMemory,resolveSwordAction} from '../dist/universal-v2/white-sword-v16/bridge.mjs';
import {handleV16Request} from '../dist/universal-v2/white-sword-v16/browser-worker.mjs';
import {refine} from '../dist/universal-v2/white-sword-v16/guard.mjs';
import {chooseProgressSafeAiAction} from '../dist/universal-v2/ai-driver-safety.mjs';

const white=getDeck('white-sword'),other=getDeck('aot');
const custom={pack:white.pack,counts:{...white.counts,'BLC-3-009':3,'BLC-3-008':3}};
const ids={requestId:9,stateVersion:3,steps:0,actionsInPhase:0};
const fixtures=[
 ['other title',other,'AOT-1-079',true],
 ['custom BLEACH',custom,'BLC-2-069',true],
 ['starter mirror',white,'BLC-2-069',false]
];
function start(mine,first=1,openingMulligan=true){
 const packs=[mine.pack,white.pack];
 const state=newUniversalMatch(packs,{decks:[mine.counts,white.counts],seed:911,
  first,openingMulligan,attackerChoosesLife:true});
 return {packs,state};
}

// Synthetic board built from the printed lists. Move existing physical cards
// and let the engine declare the attack and compute legal responses.
function defense(mine,attacker,life=2){
 const {packs,state}=start(mine,0,false);
 state.turn=7;
 state.phase='attack';
 for(const [seat,id] of [attacker,'BLC-4-066'].entries()){
  const player=state.players[seat];
  player.ownTurns=seat===0?4:3;
  const pool=[player.deck,player.hand,player.life].find(xs=>xs.some(c=>c.cardId===id));
  const [unit]=pool.splice(pool.findIndex(c=>c.cardId===id),1);
  player.front[0]={...unit,ready:true,fieldEntryStamp:state.nextFieldEntryStamp++};
 }
 const us=state.players[1];
 us.outside.push(...us.life.splice(life));
 const attack=legalUniversalActions(packs,state).find(a=>a.type==='attack');
 const after=dispatchUniversalAction(packs,state,attack,{actor:0});
 assert.equal(after.pending.kind,'block');
 assert.equal(after.pending.player,1);
 return {packs,state:after};
}

function changeHidden(state){
 const copy=structuredClone(state);
 copy.rng=12345;
 for(const [seat,player] of copy.players.entries()){
  const cards=[...player.deck,...player.life,...(seat===0?player.hand:[])];
  const values=cards.map(c=>c.cardId);
  // Keep physical UIDs fixed while changing hidden identities across zones.
  cards.forEach((c,i)=>{c.cardId=values[(i+5)%values.length];});
  assert.notDeepEqual(cards.map(c=>c.cardId),values);
 }
 return copy;
}
function rotateHiddenCards(state){
 const copy=structuredClone(state);
 for(const [seat,player] of copy.players.entries()){
  // These fixtures have no inspected cards or revealed LIFE. Shift entire
  // physical cards, keeping every pre-shuffle UID tied to its real identity.
  const zones=seat===0?[player.deck,player.life,player.hand]:[player.deck,player.life];
  const cards=zones.flat();
  const shifted=cards.slice(1).concat(cards[0]);
  for(const zone of zones)zone.splice(0,zone.length,...shifted.splice(0,zone.length));
  assert.notEqual(player.deck[0].uid,state.players[seat].deck[0].uid);
 }
 return copy;
}
function choose(request,packs,state,cross){
 const result=handleV16Request(structuredClone(request));
 assert.equal(result.error,null);
 assert.equal(result.actor,1);
 assert.equal(result.strategy,cross?'white-sword-guard-cross':'white-sword-guard-mirror');
 const action=resolveSwordAction(request,result.action);
 assert.ok(legalUniversalActions(packs,state).some(a=>isDeepStrictEqual(a,action)));
 return result;
}

for(const [title,mine,attacker,cross] of fixtures){
 test(title+' uses the correct seat 1 worker path and ignores hidden card identities',()=>{
  const {packs,state}=start(mine);
  const initial=structuredClone(state);
  const request=buildV16Request(packs,state,ids);
  assert.equal(request.cross===true,cross);
  assert.equal(Array.isArray(request.pack),cross);
  assert.notEqual(request.state.rng,state.rng);
  assert.deepEqual(request.state.players[1].hand,state.players[1].hand);
  if(cross){
   assert.notDeepEqual(request.state.initialCounts[0],state.initialCounts[0]);
   const ignored=buildV16Request(packs,state,{...ids,history:[{public:true,actor:0,type:'next'}]});
   assert.deepEqual(ignored,request);
  }
  const changed=changeHidden(state);
  const second=buildV16Request(packs,changed,ids);
  assert.deepEqual(second,request);
  assert.deepEqual(buildV16Request(packs,rotateHiddenCards(state),ids),request);
  assert.deepEqual(choose(request,packs,state,cross),choose(second,packs,changed,cross));
  assert.deepEqual(state,initial);
  assert.equal(buildV16Request(packs,start(mine,0).state,ids),null);
 });

 test(title+' covers a normal hit at two LIFE once and never spends the last LIFE',()=>{
  const {packs,state}=defense(mine,attacker);
  const request=buildV16Request(packs,state,ids);
  const changed=changeHidden(state);
  const second=buildV16Request(packs,changed,ids);
  assert.deepEqual(second,request);
  assert.deepEqual(buildV16Request(packs,rotateHiddenCards(state),ids),request);
  const options=legalUniversalActions(packs,state);
  const pass=options.find(a=>a.type==='chooseBlock'&&!a.uid);
  const block=options.find(a=>a.type==='chooseBlock'&&a.uid);
  assert.ok(pass&&block);
  if(cross){
   const base=chooseProgressSafeAiAction(request.pack,request.state,{difficulty:'hard',actionsInPhase:0});
   assert.deepEqual(base.action,pass);
  }
  const picked=choose(request,packs,state,cross);
  assert.deepEqual(picked,choose(second,packs,changed,cross));
  assert.deepEqual(picked.action,block);
  assert.deepEqual(picked.memory,{cover:true});
  assert.deepEqual(request.memory,{});
  const used=buildV16Request(packs,state,{...ids,memory:picked.memory});
  assert.equal(refine(used.pack,used.state,pass,1,used.memory),null);
  assert.deepEqual(choose(used,packs,state,cross).action,pass);
  const last=defense(mine,attacker,1);
  const urgent=buildV16Request(packs,last.state,{...ids,memory:picked.memory});
  const saved=choose(urgent,packs,last.state,cross);
  assert.deepEqual(saved.action,block);
  assert.deepEqual(saved.memory,{cover:true});
 });
}

test('changing an undisclosed custom list cannot change the sealed request or decision',()=>{
 const first=start(custom),second=start(getDeck('reject-blue'));
 assert.notDeepEqual(first.state.initialCounts[0],second.state.initialCounts[0]);
 const a=buildV16Request(first.packs,first.state,ids);
 const b=buildV16Request(second.packs,second.state,ids);
 assert.deepEqual(a,b);
 assert.deepEqual(choose(a,first.packs,first.state,true),choose(b,second.packs,second.state,true));
});

test('only the original page request can resolve aliases and the actual reply remains legal',()=>{
 const {packs,state}=defense(other,'AOT-1-079');
 const request=buildV16Request(packs,state,ids);
 const posted=structuredClone(request);
 const real=state.players[0].hand[0].uid;
 const alias=posted.state.players[0].hand[0].uid;
 assert.notEqual(alias,real);
 assert.equal(JSON.stringify(posted).includes(JSON.stringify(real)),false);
 // Probe nested action references separately. The real reply for this board
 // can only refer to a public blocker, never to the opponent's hand.
 const probe={uid:alias,targets:[alias]};
 assert.deepEqual(resolveSwordAction(posted,probe),probe);
 assert.deepEqual(resolveSwordAction(request,probe),{uid:real,targets:[real]});
 assert.deepEqual(probe,{uid:alias,targets:[alias]});
 const reply=handleV16Request(posted);
 assert.equal(reply.error,null);
 const move=resolveSwordAction(request,reply.action);
 assert.deepEqual(move,{type:'chooseBlock',uid:state.players[1].front[0].uid});
 assert.doesNotThrow(()=>dispatchUniversalAction(packs,state,move,{actor:1}));
});

test('seat 1 requires the designated list and only public flags and real turns survive',()=>{
 const {packs,state}=defense(other,'AOT-1-079');
 const memory={cover:true,released:1,attack:state.turn,placement:state.turn+1,optional:-1,
  uid:'private',history:[{}],unknown:true};
 const request=buildV16Request(packs,state,{...ids,memory});
 assert.deepEqual(request.memory,{cover:true,attack:state.turn});
 assert.deepEqual(guardMemory({attack:0,placement:2,optional:3,released:true,cover:'false'},3),
  {placement:2,optional:3,released:true});
 const forged=structuredClone(state);
 forged.initialCounts[1]=custom.counts;
 assert.equal(buildV16Request(packs,forged,ids),null);
 for(const patch of [{actor:0},{cross:false},{sealed:false},{state:forged},{pack:[white.pack]}]){
  const result=handleV16Request({...request,...patch});
  assert.equal(result.error,'invalid-v16-request');
  assert.equal(result.action,null);
 }
});
