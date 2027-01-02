import test from 'node:test';
import assert from 'node:assert/strict';
import {createCghStagingPack} from '../dist/universal-v2/cgh-staging-pack.mjs';
import {assertUniversalMatch,dispatchUniversalAction,legalUniversalActions,newUniversalMatch,
 universalActor,universalBp,universalAttackDamage,universalImpact,
 universalPrivateChoices,universalPublicView} from '../dist/universal-v2/engine.mjs';

const pack=createCghStagingPack();
const id=n=>'CGH-1-'+String(n).padStart(3,'0');
const legal=s=>legalUniversalActions(pack,s);
const ids=pile=>pile.map(c=>c.uid);
const ready=s=>s.players[0].apCards.filter(c=>c.ready).length;
const bp=(s,i,side=0)=>universalBp(pack,s,s.players[side].front[i]);
const impact=(s,i)=>universalImpact(pack,s,s.players[0].front[i]);
const has=(s,type,uid)=>legal(s).some(a=>a.type===type&&a.uid===uid);
function fixture(extraEvent=false){
 const counts=Object.fromEntries(Array.from({length:34},(_,i)=>[id(i+34),1]));
 for(const n of [34,38,42,44,45,53,54,65])counts[id(n)]=3;
 if(extraEvent){counts[id(65)]--;counts[id(64)]++;}
 let s=newUniversalMatch(pack,{decks:[counts,counts],first:0,seed:526});
 while(s.phase!=='main')s=dispatchUniversalAction(pack,s,{type:'next'});
 for(const player of s.players){
  player.deck.push(...player.hand.splice(0));
  for(const c of player.apCards)c.inPlay=c.ready=true;
 }
 for(let i=0;i<3;i++)place(s,42,i,0,'energy');
 return s;
}
function take(s,n,side=0){
 const p=s.players[side],i=p.deck.findIndex(c=>c.cardId===id(n));
 if(i>=0)return p.deck.splice(i,1)[0];
 const j=p.life.findIndex(c=>c.cardId===id(n));
 assert.ok(j>=0,'missing '+id(n));
 return p.life.splice(j,1,p.deck.pop())[0];
}
function place(s,n,i,side=0,line='front'){
 const c=take(s,n,side);
 c.ready=true;c.entryTurn=s.turn;c.fieldEntryStamp=s.nextFieldEntryStamp++;
 s.players[side][line][i]=c;return c.uid;
}
function hold(s,n,side=0){
 const c=take(s,n,side);
 s.players[side].hand.push(c);return c.uid;
}
function top(s,numbers){
 const cards=numbers.map(n=>take(s,n));
 s.players[0].deck.unshift(...cards);return ids(cards);
}
function privateWindow(s,expected){
 assert.deepEqual(ids(universalPrivateChoices(pack,s,0).inspected),expected);
 assert.equal(universalPrivateChoices(pack,s,1),null);
 const enemy=JSON.stringify(universalPublicView(pack,s,1));
 for(const uid of expected)assert.ok(!enemy.includes(JSON.stringify(uid)));
}
function act(s,type,uid,extra={}){
 const a=legal(s).find(a=>a.type===type&&a.uid===uid&&Object.entries(extra).every(([k,v])=>a[k]===v));
 assert.ok(a,JSON.stringify({type,uid,extra,legal:legal(s).slice(0,6),phase:s.phase,pending:s.pending}));
 const t=dispatchUniversalAction(pack,s,a,{actor:universalActor(s)});
 assertUniversalMatch(pack,t);
 return t;
}

for(const accept of [false,true])test('CGH-1-036 Q122: retirement at main end offers an optional move, accept='+accept,()=>{
 let s=fixture();
 const watcher=place(s,36,3,0,'energy'),euphemia=place(s,45,0);
 s=act(s,'activate',euphemia);
 s=act(s,'next');
 assert.deepEqual(new Set(legal(s).map(a=>a.uid)),new Set([watcher,null]));
 s=act(s,'chooseLineMove',accept?watcher:null);
 if(accept)s=act(s,'chooseLineSlot',undefined,{slot:0});
 assert.equal(s.players[0][accept?'front':'energy'][accept?0:3].uid,watcher);
 assert.deepEqual(ids(s.players[0].outside),[euphemia]);
});
test('CGH-1-040 Q123–125: mandatory private hand take and automatic first-event AP reduction',()=>{
 let s=fixture();
 const print=hold(s,40),unit=hold(s,34),first=hold(s,65),second=hold(s,65);
 const window=top(s,[64,54,44]);
 s=act(s,'play',print,{line:'front',slot:0});
 privateWindow(s,window);
 assert.equal(legal(s).length,3);
 assert.ok(legal(s).every(a=>a.mode==='pick'));
 s=act(s,'chooseTopScript',window[1]);
 assert.ok(!JSON.stringify(universalPublicView(pack,s,1)).includes(JSON.stringify(window[1])));
 assert.ok(!s.publicReveals.some(r=>r.uid===window[1]));
 for(const uid of [window[2],window[0]])s=act(s,'chooseTopOrder',uid);
 assert.deepEqual(ids(s.players[0].deck.slice(-2)),[window[2],window[0]]);
 assert.ok(ids(s.players[0].hand).includes(window[1]));
 s=act(s,'play',unit,{line:'front',slot:1});
 assert.equal(ready(s),0);
 s=act(s,'event',first);
 s=act(s,'chooseOwnBuff',unit);
 assert.equal(ready(s),0);
 assert.ok(!has(s,'event',second));
});
test('CGH-1-046 Q126: front ward excludes other names from a hand event, including energy-line allies',()=>{
 let s=fixture();
 const a=place(s,46,0,1),b=place(s,45,1,1),protectedUid=place(s,34,2,1);
 place(s,53,0,1,'energy');
 const event=hold(s,63);
 s=act(s,'event',event);
 assert.deepEqual(new Set(legal(s).map(a=>a.uid)),new Set([a,b]));
 assert.ok(!has(s,'chooseRetireBp',protectedUid));
 s=act(s,'chooseRetireBp',a);
 assert.equal(s.players[1].front[2].uid,protectedUid);
});
test('CGH-1-046 Q127: a LIFE special can still target a protected ally',()=>{
 let s=fixture();
 const attacker=place(s,34,0),other=place(s,44,1);
 place(s,46,2);
 const life=s.players[1].life;
 life.push(...life.splice(0,1,take(s,67,1)));
 s.players[1].deck.push(life.pop());
 s.phase='attack';
 s=act(s,'attack',attacker);
 if(s.pending?.kind==='block')s=act(s,'chooseBlock',null);
 assert.ok(has(s,'chooseTrigger',other),JSON.stringify(s.pending));
 s=act(s,'chooseTrigger',other,{mode:'special'});
 assert.equal(s.players[0].front[1],null);
});
test('CGH-1-053/054: other front BP plus own-turn parity count include equality',()=>{
 let s=fixture();
 place(s,34,0,1);place(s,38,1,1);
 const first=hold(s,54),second=hold(s,53),third=hold(s,53);
 s=act(s,'play',first,{line:'front',slot:0});
 assert.equal(bp(s,0),2500);
 s=act(s,'play',second,{line:'front',slot:1});
 assert.deepEqual([bp(s,0),bp(s,1)],[3500,2000]);
 s=act(s,'play',third,{line:'energy',slot:3});
 assert.equal(universalBp(pack,s,s.players[0].energy[3]),1500);
 s.active=1;
 assert.equal(bp(s,0),2500);
});
for(const raid of [false,true])test('CGH-1-056: both front scaling and 4000 Impact require raid='+raid,()=>{
 let s=fixture();
 const baseUid=place(s,54,0),uid=hold(s,56);
 place(s,34,1);place(s,44,2);
 s=raid?act(s,'raid',uid,{baseUid,slot:0}):act(s,'play',uid,{line:'front',slot:3});
 const slot=raid?0:3;
 assert.equal(bp(s,slot),raid?3500:2500);
 assert.equal(impact(s,slot),0);
 if(raid){
  const last=hold(s,34);
  s=act(s,'play',last,{line:'front',slot:3});
  assert.equal(bp(s,slot),4000);
  assert.equal(impact(s,slot),1);
 }else{
  s=act(s,'event',hold(s,65));
  s=act(s,'chooseOwnBuff',uid);
  assert.equal(impact(s,slot),0);
 }
});
for(const raid of [false,true])test('CGH-1-059 Q130: Damage 2 is outside the frame; BP and bottom return require Raid='+raid,()=>{
 let s=fixture();
 const baseUid=place(s,34,0),uid=hold(s,59);
 s=raid?act(s,'raid',uid,{baseUid,slot:0}):act(s,'play',uid,{line:'front',slot:1});
 const slot=raid?0:1;
 assert.equal(bp(s,slot),raid?5000:4000);
 assert.equal(universalAttackDamage(pack,s,s.players[0].front[slot]),2);
 for(let i=0;i<4;i++)place(s,34+(i===3?4:0),i,1);
 for(let i=0;i<2;i++)place(s,42,i,1,'energy');
 s.active=1;
 s=act(s,'event',hold(s,67,1));
 s=act(s,'chooseRetireBp',uid);
 assert.ok(ids(s.players[0].outside).includes(uid));
 assert.equal(ids(s.players[0].hand).includes(baseUid),raid);
});
for(const withName of [false,true])test('CGH-1-064: mandatory front, trait snapshot, Impact and name draw='+withName,()=>{
 let s=fixture();
 const event=hold(s,64);
 assert.ok(!has(s,'event',event));
 const target=place(s,withName?40:34,0),before=bp(s,0);
 const top=s.players[0].deck[0].uid;
 s=act(s,'event',event);
 assert.equal(bp(s,0),before+1000);
 assert.equal(universalBp(pack,s,s.players[0].energy[0]),3500);
 assert.deepEqual(legal(s).map(a=>a.uid),[target]);
 s=act(s,'chooseTraitBuff',target);
 assert.equal(impact(s,0),1);
 assert.deepEqual(ids(s.players[0].hand),withName?[top]:[]);
});
for(const index of [null,0,1,2])test('CGH-1-066 Q131–132: choose zero/one and check selected trait only, index='+index,()=>{
 let s=fixture();
 const event=hold(s,66),window=top(s,[34,56,61,62,63]);
 s=act(s,'event',event);
 privateWindow(s,window);
 assert.deepEqual(new Set(legal(s).map(a=>a.uid)),new Set([null,...window.slice(0,3)]));
 const selected=index===null?null:window[index];
 s=act(s,'chooseTopTraitEvent',selected);
 const rest=window.filter(uid=>uid!==selected).reverse();
 for(const uid of rest)s=act(s,'chooseTopOrder',uid);
 assert.deepEqual(ids(s.players[0].deck.slice(-rest.length)),rest);
 assert.deepEqual(ids(s.players[0].hand),selected?[selected]:[]);
 assert.equal(s.pending?.kind,index===1?'effect-recover-ap':undefined);
 if(index===1){
  assert.ok(has(s,'chooseApRecovery',null));
  s=act(s,'chooseApRecovery',s.players[0].apCards.find(c=>!c.ready).uid);
 }
 assert.equal(ready(s),index===1?3:2);
});
test('CGH-1-067 Q133: 2 allies give a mandatory 3000 ceiling before AP payment',()=>{
 let s=fixture();
 const event=hold(s,67),hit=place(s,52,0,1),miss=place(s,36,1,1);
 place(s,34,0);
 assert.ok(!has(s,'event',event));
 assert.equal(ready(s),3);
 place(s,44,1);
 s=act(s,'event',event);
 assert.deepEqual(legal(s).map(a=>a.uid),[hit]);
 s=act(s,'chooseRetireBp',hit);
 assert.deepEqual(ids(s.players[1].outside),[hit]);
 assert.equal(s.players[1].front[1].uid,miss);
});

test('CGH-1-046 Q126: event used from removed area is not a hand event',()=>{
 let s=fixture();
 place(s,46,0,1);
 const ally=place(s,34,1,1);
 const event=take(s,63);
 event.kjnRemovedPlay=s.turn;
 s.players[0].removed.push(event);
 s=act(s,'event',event.uid,{from:'removed'});
 assert.ok(has(s,'chooseRetireBp',ally));
 s=act(s,'chooseRetireBp',ally);
 assert.equal(s.players[1].front[1],null);
});
test('CGH-1-059 Q130: a face-down attachment cannot be returned instead of the raid base',()=>{
 let s=fixture();
 const baseUid=place(s,34,0),uid=hold(s,59),hidden=take(s,38);
 hidden.faceDown=true;
 s.players[0].front[0].under.push(hidden);
 s=act(s,'raid',uid,{baseUid,slot:0});
 for(let i=0;i<4;i++)place(s,i===3?38:34,i,1);
 for(let i=0;i<2;i++)place(s,42,i,1,'energy');
 s.active=1;
 s=act(s,'event',hold(s,67,1));
 s=act(s,'chooseRetireBp',uid);
 assert.deepEqual(ids(s.players[0].hand),[baseUid]);
 assert.ok(ids(s.players[0].outside).includes(hidden.uid));
});

test('CGH-1-064: the second event adds to the first one and respects the new target BP',()=>{
 let s=fixture(true);
 const target=place(s,34,0);
 for(const uid of [hold(s,64),hold(s,64)]){
  s=act(s,'event',uid);
  s=act(s,'chooseTraitBuff',target);
 }
 assert.equal(bp(s,0),3500);
 assert.equal(impact(s,0),2);
});
