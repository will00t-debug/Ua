// Offline regression sweep. Neither reads player records nor updates any policy.
import assert from 'node:assert/strict';
import {purple,green,red} from '../tests/helpers/cgh-ua01-decks.mjs';
import {CGH_STARTER} from '../dist/cgh/catalog.mjs';
import {createCghStagingPack} from '../dist/universal-v2/cgh-staging-pack.mjs';
import {assertUniversalMatch,dispatchUniversalAction,newUniversalMatch,universalActor} from '../dist/universal-v2/engine.mjs';
import {chooseUniversalAiAction} from '../dist/universal-v2/ai.mjs';

const names=['starter','purple','green','red'];
const lists=[CGH_STARTER.counts,purple,green,red];
const pack=createCghStagingPack(),packs=[pack,pack];
const seen=new Set(),played=new Set();
let steps=0;
for(let i=0;i<32;i++){
 const left=i%4,right=(left+Math.floor(i/4)+1)%4;
 const first=(i+Math.floor(i/4)+Math.floor(i/16))%2,seed=12100+i;
 const tag=[seed,names[left],names[right],'first='+first].join(' ');
 let state=newUniversalMatch(packs,{decks:[lists[left],lists[right]],first,seed,
  openingMulligan:true,attackerChoosesLife:true});
 let n=0;
 while(state.status==='playing'&&n<600){
  const actor=universalActor(state);
  const action=chooseUniversalAiAction(packs,state,{difficulty:'normal'});
  assert.ok(action,tag+' no legal action in '+(state.pending?.kind||state.phase));
  // Record only card types used for coverage, after making the decision.
  for(const player of state.players)for(const card of player.hand)seen.add(card.cardId);
  if(['play','raid','event'].includes(action.type)){
   const source=state.players[actor].hand.find(c=>c.uid===action.uid);
   if(source)played.add(source.cardId);
  }
  state=dispatchUniversalAction(packs,state,action,{actor});
  n++;
 }
 assertUniversalMatch(packs,state);
 assert.equal(state.status,'finished',tag+' did not finish');
 assert.ok([0,1].includes(state.winner),tag+' missing winner');
 steps+=n;
 console.log(tag,'turns='+state.turn,'actions='+n);
}
console.log(JSON.stringify({matches:32,actions:steps,seen:seen.size,played:played.size,
 missingFromHandPlays:Object.keys(pack.cards).filter(id=>!played.has(id))}));
