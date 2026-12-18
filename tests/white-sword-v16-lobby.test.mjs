import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {prepareSoloBattle,saveSoloBattle,loadSoloBattle} from '../dist/universal-v2/solo-battle-session.mjs';
import {getDeck} from '../dist/universal-v2/white-sword-ai/deck.mjs';

const white=getDeck('white-sword'),blue=getDeck('reject-blue'),aot=getDeck('aot');
const custom={pack:white.pack,label:'自組白劍',counts:{...white.counts,'BLC-3-009':3,'BLC-3-008':3}};
const now=1795290000000;
const defaults={mine:white,foe:white,first:'random',difficulty:'hard',now,nonce:1};
const stored=config=>loadSoloBattle({getItem:()=>JSON.stringify(config)},{now:now+1});

test('V16 is opt-in and survives a valid single-tab mirror handoff',()=>{
 const normal=prepareSoloBattle(defaults);
 assert.equal(Object.hasOwn(normal,'whiteSwordV16'),false);
 assert.equal(stored(normal).config.whiteSwordV16,undefined);
 const mirror=prepareSoloBattle({...defaults,whiteSwordV16:true});
 const tab=new Map();
 saveSoloBattle({setItem:(k,v)=>tab.set(k,v),removeItem:k=>tab.delete(k)},mirror);
 const restored=loadSoloBattle({getItem:k=>tab.get(k)},{now:now+1});
 assert.equal(restored.config.whiteSwordV16,true);
 assert.equal(restored.config.whiteSwordV2,undefined);
 assert.equal(restored.config.first,'random');
 assert.deepEqual(restored.decks.map(d=>d.counts),[white.counts,white.counts]);
});

test('White Sword accepts other BLEACH, custom and cross-title player lists',()=>{
 for(const mine of [blue,custom,aot]){
  const config=prepareSoloBattle({...defaults,mine,whiteSwordV16:true,recordDeckId:'my-deck'});
  const tab=new Map();
  saveSoloBattle({setItem:(k,v)=>tab.set(k,v),removeItem:k=>tab.delete(k)},config);
  const restored=loadSoloBattle({getItem:k=>tab.get(k)},{now:now+1});
  assert.equal(restored.config.whiteSwordV16,true);
  assert.equal(restored.config.recordDeckId,'my-deck');
  assert.deepEqual(restored.packs.map(p=>p.id),[mine.pack.id,'bleach']);
  assert.deepEqual(restored.decks.map(d=>d.counts),[mine.counts,white.counts]);
 }
});

test('White Sword rejects other AI lists, conflicting policies and forged handoffs',()=>{
 const mirror=prepareSoloBattle({...defaults,whiteSwordV16:true});
 const altered=prepareSoloBattle({...defaults,mine:blue,foe:blue});
 const foreign=prepareSoloBattle({...defaults,mine:aot,foe:aot});
 for(const replacement of [{foe:blue},{foe:custom},{foe:aot},{whiteSwordV2:true},{whiteSwordV16:1}]){
  assert.throws(()=>prepareSoloBattle({...defaults,whiteSwordV16:true,...replacement}),/白劍 AI/);
 }
 for(const replacement of [
  {decks:[mirror.decks[0],altered.decks[1]]},
  {decks:[mirror.decks[0],foreign.decks[1]]},
  {decks:[mirror.decks[0],{...mirror.decks[1],counts:custom.counts}]},
  {decks:[mirror.decks[0],{...mirror.decks[1],title:'aot'}]},
  {whiteSwordV2:true},{whiteSwordV2:'false'},{whiteSwordV16:'true'}
 ]){
  const forged={...mirror,...replacement};
  assert.equal(stored(forged),null);
  let wrote=false;
  assert.throws(()=>saveSoloBattle({setItem:()=>{wrote=true;}},forged),/白劍 AI/);
  assert.equal(wrote,false);
 }
});

test('custom player decks retain normal legality and pack-version checks before storage and on resume',()=>{
 const game=prepareSoloBattle({...defaults,mine:custom,whiteSwordV16:true});
 const [mine,foe]=game.decks;
 const short={...mine.counts,'BLC-3-009':2};
 assert.throws(()=>prepareSoloBattle({...defaults,mine:{...custom,counts:short},whiteSwordV16:true}));
 for(const bad of [null,{...mine,counts:short},{...mine,counts:aot.counts},{...mine,packVersion:'stale'}]){
  const changed={...game,decks:[bad,foe]};
  assert.equal(stored(changed),null);
  let wrote=false;
  assert.throws(()=>saveSoloBattle({setItem:()=>{wrote=true;}},changed));
  assert.equal(wrote,false);
 }
});

test('the legacy link preselects two starters and the new link leaves the player deck alone',()=>{
 const read=path=>readFileSync(new URL(path,import.meta.url),'utf8');
 const html=read('../dist/universal-v2-preview.html');
 const js=read('../dist/universal-v2-preview.mjs');
 const input=html.match(/<input id="white-sword-ai-v16"[^>]*>/)?.[0];
 assert.ok(input&&!input.includes('checked'));
 assert.ok(html.indexOf(input)<html.indexOf('<details class="flow-options">'));
 const presetFor=key=>js.split("get('ai')==='"+key+"'&&designatedReady.has('white-sword')")[1].split('}')[0];
 const legacy=presetFor('white-sword-v16'),open=presetFor('white-sword');
 assert.ok(legacy.includes("$('my-title').value='white-sword'"));
 assert.doesNotMatch(open,/my-title/);
 for(const preset of [legacy,open]){
  assert.ok(preset.includes("$('ai-title').value='white-sword'"));
  assert.ok(preset.includes('mirrorToggle.checked=true'));
  assert.ok(preset.includes('whiteSwordToggle.checked=false'));
  assert.doesNotMatch(preset,/launchBattle|startGame|location\.assign/);
 }
 assert.ok(js.includes('whiteSwordV16:whiteSwordV16On()'));
});
