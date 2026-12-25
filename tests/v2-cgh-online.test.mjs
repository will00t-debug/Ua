import test from 'node:test';
import assert from 'node:assert/strict';
import {cghCatalog} from '../dist/cgh/catalog.mjs';
import {editorV2Status} from '../dist/v2-editor-compat.mjs';
import {officialV2Pack,v2DeckReport} from '../dist/universal-v2/official-entry.mjs';
import {newUniversalMatch,dispatchUniversalAction,assertUniversalMatch} from '../dist/universal-v2/engine.mjs';
import {pendingEffectPrompt,boardEntryMode,V2_TITLE_LABELS} from '../dist/universal-v2/preview-actions.mjs';
import {purple,green,red} from './helpers/cgh-ua01-decks.mjs';
import {dispatchRoom} from '../server/domain.mjs';

const id=n=>'CGH-1-'+String(n).padStart(3,'0');
const pack=officialV2Pack('cgh'),catalog=cghCatalog().deck;
test('UA01BT + UA01ST: all 109 identities pass both registration gates across three legal lists',()=>{
 assert.match(V2_TITLE_LABELS.cgh,/魯路修/);
 assert.deepEqual(Object.keys({...purple,...green,...red}).sort(),catalog.map(c=>c.id));
 for(const counts of [purple,green,red]){
  const status=editorV2Status('cgh',counts);
  assert.equal(status.total,50);
  assert.equal(status.ready,true,status.issues.join(' '));
  assert.equal(status.supported.size,109);
  assert.ok(v2DeckReport('cgh',counts).ok);
 }
 const illegal={...red,[id(83)]:2,[id(68)]:1};
 assert.equal(editorV2Status('cgh',illegal).ready,false);
 assert.equal(v2DeckReport('cgh',illegal).ok,false);
});

function fixture(decks){
 let state=newUniversalMatch(pack,{decks,first:0,seed:679});
 while(state.phase!=='main')state=dispatchUniversalAction(pack,state,{type:'next'});
 for(const p of state.players){
  p.deck.push(...p.hand.splice(0));
  for(const a of p.apCards)a.ready=a.inPlay=true;
 }
 const take=(n,side=0)=>{
  const p=state.players[side],i=p.deck.findIndex(c=>c.cardId===id(n));
  if(i!==-1)return p.deck.splice(i,1)[0];
  const j=p.life.findIndex(c=>c.cardId===id(n));assert.ok(j>=0);
  return p.life.splice(j,1,p.deck.pop())[0];
 };
 const put=(n,side=0,zone='hand',slot)=>{
  const c=take(n,side),p=state.players[side];
  if(slot===undefined)p[zone].push(c);
  else{
   c.entryTurn=state.turn;c.ready=true;c.fieldEntryStamp=state.nextFieldEntryStamp++;
   p[zone][slot]=c;
  }
  return c.uid;
 };
 const top=ns=>{
  const cards=ns.map(n=>take(n));state.players[0].deck.unshift(...cards);
  return cards.map(c=>c.uid);
 };
 const start=()=>{
  assertUniversalMatch(pack,state);
  let stored={code:'BCDE2345',status:'playing',revision:1,first:0,log:[],updatedAt:1,
   match:state,seats:decks.map((battleCounts,i)=>({userId:'p'+i,username:'side'+i,title:'cgh',battleCounts}))};
  // This exercises the server's real hydration and public projection after every decision.
  const repos={pruneRooms(){},loadRoom:()=>JSON.parse(JSON.stringify(stored)),saveRoom:r=>{stored=JSON.parse(JSON.stringify(r));}};
  const call=(op,i,index)=>dispatchRoom(repos,{code:stored.code,userId:'p'+i,op,index},2+stored.revision).public;
  const view=(i=0)=>call('view',i);
  const act=(type,uid,slot)=>{
   const option=view().choices.find(a=>a.type===type&&a.uid===uid&&(slot===undefined||a.slot===slot));
   assert.ok(option,'missing '+type+' for '+uid);
   return call('act',0,option.index);
  };
  return {view,act};
 };
 return {put,top,start};
}
for(const [n,picks] of [[40,[63,35,64]],[66,[56,67,61,62,34]]]){
 test(id(n)+' private room inspection, selectable cards and source-specific prompt',()=>{
  const {put,top,start}=fixture([green,red]);
  put(43,0,'energy',0);put(42,0,'energy',1);
  const uid=put(n),window=top(picks),{act,view}=start();
  act(n===40?'play':'event',uid,n===40?0:undefined);
  const mine=view(),theirs=view(1);
  assert.equal(theirs.inspection,null);
  for(const key of window)assert.ok(!JSON.stringify(theirs).includes(JSON.stringify(key)));
  assert.deepEqual(mine.inspection.cards.map(c=>c.uid),window);
  assert.match(mine.pendingDisplay.prompt,n===40?/不公開/:/KMF.*KGF/);
  assert.deepEqual(mine.inspection.cards.map(c=>c.actions.length),n===40?[1,1,1]:[1,0,1,0,1]);
  const selected=mine.inspection.cards[0];
  assert.ok(selected.actions[0].label!=='執行操作');
  act(n===40?'chooseTopScript':'chooseTopTraitEvent',selected.uid);
  assert.equal(JSON.stringify(view(1)).includes(JSON.stringify(selected.uid)),n===66);
 });
}
test('CGH-1-028 and 032: mandatory actions and a board destination survive a room reload',()=>{
 const {put,start}=fixture([purple,red]);
 put(15,0,'energy',0);put(8,0,'energy',1);
 const enter=put(28),buff=put(32),unit=put(25,0,'outside');
 const {act,view}=start();
 act('event',enter);
 const pick=view();
 assert.match(pick.pendingDisplay.prompt,/休息狀態登場/);
 assert.ok(pick.choices.every(a=>a.uid===unit&&boardEntryMode(a)==='normal'));
 act('chooseOutsideRest',unit,1);
 act('event',buff);
 assert.match(view().pendingDisplay.prompt,/紫色.*2000/);
 assert.ok(view().choices.every(a=>a.uid&&a.label.includes('2000')));
 act('chooseBlockFloor',unit);
 assert.equal(view().view.pending,null);
});
test('CGH-1-031 vs 046: opponent hand event can only choose Euphemia, even after reload',()=>{
 const {put,start}=fixture([purple,green]);
 put(15,0,'energy',0);put(8,0,'energy',1);put(20,0,'front',0);
 const event=put(31),ward=put(46,1,'front',0);
 put(34,1,'front',1);
 const {act,view}=start();
 act('event',event);
 assert.deepEqual(view().choices.map(a=>a.uid),[ward]);
 act('chooseTarget',ward);
 assert.ok(view().view.players[1].outside.some(c=>c.uid===ward));
});
test('CGH prompts distinguish optional abilities, blocker limits and the other titles’ searches',()=>{
 assert.match(pendingEffectPrompt({kind:'effect-active-character',mainTargetMode:'restActiveEntryTrait'}),/本回合登場/);
 assert.match(pendingEffectPrompt({kind:'effect-grant-block-at-least',optional:false,bp:4000}),/4000 以上/);
 assert.match(pendingEffectPrompt({kind:'effect-active-own-other',bpAtMost:3000}),/3000 以下/);
 assert.match(pendingEffectPrompt({kind:'effect-top-trait-event',trait:'王選候補者'}),/王選候補者/);
 assert.match(pendingEffectPrompt({kind:'effect-outside-rest',optional:true}),/^可/);
});

test('CGH-1-060: paid 8-energy Raid reaches the server target choice and retires a unit',()=>{
 const {put,start}=fixture([green,red]);
 for(const [i,n] of [47,43,35,44].entries())put(n,0,'energy',i);
 const base=put(34,0,'front',0),raid=put(60),enemy=put(70,1,'front',0);
 const {act,view}=start();
 assert.ok(view().choices.some(c=>c.type==='raid'&&c.uid===raid&&c.baseUid===base));
 act('raid',raid,0);
 assert.match(view().pendingDisplay.prompt,/5000/);
 act('chooseRetireBp',enemy);
 assert.ok(view().view.players[1].outside.some(c=>c.uid===enemy));
 assert.equal(view().view.players[0].front[0].uid,raid);
});
for(const enemy of [null,34])test('CGH-1-085: 2 red energy and opposing green card = '+!!enemy,()=>{
 const {put,start}=fixture([red,green]);
 put(89,0,'energy',0);
 if(enemy)put(enemy,1,'energy',0);
 const unit=put(85),{act,view}=start();
 assert.equal(view().choices.some(c=>c.type==='play'&&c.uid===unit),!!enemy);
 if(enemy){
  act('play',unit,0);
  assert.ok(view().view.players[0].front[0]?.uid===unit||view().view.players[0].energy[0]?.uid===unit);
 }
});
