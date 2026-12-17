import test from 'node:test';
import assert from 'node:assert/strict';
import {getDeck} from '../dist/universal-v2/white-sword-ai/deck.mjs';
import {newUniversalMatch,legalUniversalActions,dispatchUniversalAction} from '../dist/universal-v2/engine.mjs';
import {appendV16History,buildV16Request} from '../dist/universal-v2/white-sword-v16/bridge.mjs';
import {handleV16Request} from '../dist/universal-v2/white-sword-v16/browser-worker.mjs';
import {acceptAiV3Result} from '../dist/universal-v2/ai-v3/worker-entry.mjs';

const {pack,counts}=getDeck('white-sword'),packs=[pack,pack];
const start=first=>newUniversalMatch(packs,{decks:[counts,counts],seed:888123,first,
 openingMulligan:true,attackerChoosesLife:true});
const ids={requestId:27,stateVersion:42,steps:0};
test('V16 replaces human hand, hidden zones and RNG, and cannot choose for seat zero',()=>{
 const state=start(1);
 const other=structuredClone(state);
 for(const p of other.players){
  p.deck.reverse();
  p.life.reverse();
 }
 other.players[0].hand.reverse();
 other.rng=125;
 // Swap identities in hidden slots without changing their physical UIDs.
 const changed=structuredClone(state);
 for(let i=0;i<2;i++){
  for(const zone of i?['deck','life']:['deck','life','hand']){
   changed.players[i][zone].forEach((c,k)=>{c.cardId=other.players[i][zone][k].cardId;});
  }
 }
 changed.rng=other.rng;
 const request=buildV16Request(packs,state,ids);
 assert.deepEqual(buildV16Request(packs,changed,ids),request);
 assert.notEqual(request.state.rng,state.rng);
 assert.deepEqual(request.state.players[1].hand,state.players[1].hand);
 assert.equal(buildV16Request(packs,start(0),ids),null);
 for(const patch of [{sealed:false},{actor:0},{history:[{public:false}]}])
  assert.equal(handleV16Request({...request,...patch}).action,null);
});
test('V16 opening and first AI turn use only current legal actions after a human mulligan',()=>{
 let state=start(1),history=[],ai=0;
 for(let steps=0;steps<38;steps++){
  const actor=state.pending?.player??state.active;
  if(state.turn>0&&actor===0)break;
  const legal=legalUniversalActions(packs,state);
  let action=legal[0];
  if(actor===1){
   const request=buildV16Request(packs,state,{requestId:steps,stateVersion:steps+1,steps,history});
   const reply=handleV16Request(structuredClone(request));
   const current={requestId:steps,stateVersion:steps+1,actor,legal};
   assert.equal(reply.error,null);
   assert.equal(acceptAiV3Result({...current,stateVersion:-1},reply).ok,false);
   const accepted=acceptAiV3Result(current,reply);
   assert.equal(accepted.ok,true);
   action=accepted.action;
   ai++;
  }
  state=dispatchUniversalAction(packs,state,action,{actor});
  history=appendV16History(packs,state,actor,action,history);
  assert.equal(history.length,Math.min(steps+1,8));
 }
 assert.ok(ai>=3);
 assert.equal(state.pending?.player??state.active,0);
});
