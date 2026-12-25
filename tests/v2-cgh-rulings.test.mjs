import test from 'node:test';
import assert from 'node:assert/strict';
import {purple,green,red} from './helpers/cgh-ua01-decks.mjs';
import {createCghStagingPack} from '../dist/universal-v2/cgh-staging-pack.mjs';
import {assertUniversalMatch,dispatchUniversalAction,legalUniversalActions,newUniversalMatch,
 universalActor,universalBp,universalEnergy,universalImpact,universalPrivateChoices,
 universalPublicView} from '../dist/universal-v2/engine.mjs';

// JP UA01BT/CGH-1, per-print rulings in the official card list.
// https://www.unionarena-tcg.com/jp/cardlist/detail_iframe.php?card_no=UA01BT%2FCGH-1-014
const pack=createCghStagingPack();
const id=n=>'CGH-1-'+String(n).padStart(3,'0');
const ids=cards=>cards.map(c=>c.uid);
const legal=s=>legalUniversalActions(pack,s);
const choices=s=>new Set(ids(legal(s)));
const bp=(s,side,i)=>universalBp(pack,s,s.players[side].front[i]);
function fixture(deck){
 let s=newUniversalMatch(pack,{decks:[deck,deck],first:0,seed:110});
 while(s.phase!=='main')s=dispatchUniversalAction(pack,s,{type:'next'});
 for(const p of s.players)p.deck.push(...p.hand.splice(0));
 for(const c of s.players[0].apCards)c.inPlay=c.ready=true;
 const energy=deck===purple?[101,10]:deck===green?[49,43]:[71,85];
 energy.forEach((n,i)=>place(s,n,i,0,'energy'));
 return s;
}
function take(s,n,side=0){
 const p=s.players[side],i=p.deck.findIndex(c=>c.cardId===id(n));
 if(i>=0)return p.deck.splice(i,1)[0];
 const j=p.life.findIndex(c=>c.cardId===id(n));
 assert.ok(j>=0,'Missing fixture card '+id(n));
 return p.life.splice(j,1,p.deck.pop())[0];
}
function place(s,n,i,side=0,line='front'){
 const c=take(s,n,side);
 c.ready=true;c.entryTurn=s.turn;c.fieldEntryStamp=s.nextFieldEntryStamp++;
 assert.ok(!s.players[side][line][i]);
 s.players[side][line][i]=c;
 return c.uid;
}
function hold(s,n,side=0){
 const c=take(s,n,side);
 s.players[side].hand.push(c);
 return c.uid;
}
function act(s,type,uid,extra={}){
 const action=legal(s).find(a=>a.type===type&&a.uid===uid&&
  Object.entries(extra).every(([k,v])=>a[k]===v));
 assert.ok(action,JSON.stringify({type,uid,extra,pending:s.pending,legal:legal(s).slice(0,8)}));
 const t=dispatchUniversalAction(pack,s,action,{actor:universalActor(s)});
 assertUniversalMatch(pack,t);
 return t;
}

// Each inspected window contains both hits and misses. All hits may be declined.
for(const [q,n,deck,numbers,hits] of [
 [107,4,purple,[23,24,107,2,1],[0,2]],
 [129,48,green,[55,58,61,34,64],[0,1,2]],
 [141,88,red,[95,94,69,99,90],[0,3]],
 [142,91,red,[68,100,89,95,90,94,99],[1,6]],
 [143,93,red,[68,100,89,95,90,94,99],[1,6]],
 [145,96,red,[94,75,72,100],[1,2]]
])test(id(n)+' Q'+q+' may take zero even with eligible cards, keeping the window private',()=>{
 let s=fixture(deck);
 const source=hold(s,n),spare=hold(s,deck===purple?12:deck===green?44:78);
 const cards=numbers.map(j=>take(s,j)),window=ids(cards);
 s.players[0].deck.unshift(...cards);
 if(n===93)s=act(s,'raid',source,{baseUid:place(s,69,0),slot:0});
 else if(n===96)s=act(s,'event',source);
 else s=act(s,'play',source,{line:'front',slot:0});
 assert.deepEqual(ids(universalPrivateChoices(pack,s,0).inspected),window);
 assert.equal(universalPrivateChoices(pack,s,1),null);
 const inspecting=JSON.stringify(universalPublicView(pack,s,1));
 for(const uid of window)assert.ok(!inspecting.includes(JSON.stringify(uid)));
 assert.deepEqual(choices(s),new Set([null,...hits.map(i=>window[i])]));
 s=act(s,n===96?'chooseTopFilteredMany':'chooseTopFiltered',null);
 const rest=[...window].reverse();
 for(const uid of rest)s=act(s,'chooseTopOrder',uid);
 assert.equal(s.pending,null);
 assert.deepEqual(ids(s.players[0].deck.slice(-rest.length)),rest);
 assert.deepEqual(ids(s.players[0].hand),[spare]);
 assert.deepEqual(ids(s.players[0].outside),n===96?[source]:[]);
 const enemy=JSON.stringify(universalPublicView(pack,s,1));
 for(const uid of window)assert.ok(!enemy.includes(JSON.stringify(uid)));
});

for(const target of [55,58,61])test('CGH-1-048 Q128 takes only one of KMF, KGF or Trailer, choosing '+id(target),()=>{
 let s=fixture(green);
 const source=hold(s,48),cost=hold(s,44);
 const cards=[55,58,61,34,64].map(n=>take(s,n));
 s.players[0].deck.unshift(...cards);
 const picked=cards.find(c=>c.cardId===id(target)).uid;
 s=act(s,'play',source,{line:'front',slot:0});
 s=act(s,'chooseTopFiltered',picked);
 const rest=ids(cards).filter(uid=>uid!==picked).reverse();
 for(const uid of rest)s=act(s,'chooseTopOrder',uid);
 assert.deepEqual(choices(s),new Set([cost,picked]));
 s=act(s,'chooseDiscard',cost);
 assert.equal(s.pending,null);
 assert.deepEqual(ids(s.players[0].deck.slice(-4)),rest);
 assert.deepEqual(ids(s.players[0].hand),[picked]);
 assert.deepEqual(ids(s.players[0].outside),[cost]);
});

for(const kmf of [false,true])test('CGH-1-014 Q110 may activate with no KMF, must recover if possible, KMF='+kmf,()=>{
 let s=fixture(purple);
 const source=place(s,14,0),other=take(s,2);
 s.players[0].outside.push(other);
 const target=kmf?take(s,23):null;
 if(kmf)s.players[0].outside.push(target);
 const options=legal(s).filter(a=>a.type==='activate'&&a.uid===source);
 assert.equal(options.length,1);
 if(kmf)assert.equal(options[0].recoverUid,target.uid);
 assert.throws(()=>dispatchUniversalAction(pack,s,{...options[0],recoverUid:other.uid}));
 if(kmf)assert.throws(()=>dispatchUniversalAction(pack,s,{...options[0],recoverUid:null}));
 s=act(s,'activate',source);
 assert.equal(s.pending,null);
 assert.equal(s.players[0].front[0],null);
 assert.deepEqual(ids(s.players[0].hand),kmf?[target.uid]:[]);
 assert.deepEqual(ids(s.players[0].outside),[other.uid,source]);
});

test('CGH-1-017 Q111 only the opposing hand owner chooses the discard',()=>{
 let s=fixture(purple);
 const kept=hold(s,2,1),lost=hold(s,12,1);
 s=act(s,'play',hold(s,17),{line:'front',slot:0});
 assert.equal(universalActor(s),1);
 assert.deepEqual(choices(s),new Set([kept,lost]));
 assert.throws(()=>dispatchUniversalAction(pack,s,{type:'chooseDiscard',uid:lost},{actor:0}));
 s=act(s,'chooseDiscard',lost);
 assert.equal(universalActor(s),0);
 assert.deepEqual(ids(s.players[1].hand),[kept]);
 assert.deepEqual(ids(s.players[1].outside),[lost]);
});

test('CGH-1-022 Q115 only existing front units lose BP, a later LIFE deployment does not',()=>{
 let s=fixture(purple);
 const baseUid=place(s,15,0),raid=hold(s,22);
 place(s,2,0,1);
 const foe=s.players[1],later=take(s,104,1),trigger=take(s,3,1);
 foe.outside.push(later);
 foe.deck.push(...foe.life.splice(0,1,trigger));
 s=act(s,'raid',raid,{baseUid,slot:0});
 assert.equal(bp(s,1,0),500);
 s=act(s,'next');
 s=act(s,'attack',raid);
 if(s.pending?.kind==='block')s=act(s,'chooseBlock',null);
 s=act(s,'chooseTrigger',later.uid,{mode:'colorOutside',slot:1});
 assert.equal(bp(s,1,0),500);
 assert.equal(bp(s,1,1),2000);
});

for(const n of [30,33])test(id(n)+' Q'+(n===30?120:121)+' a buried Lelouch grants no event bonus',()=>{
 let s=fixture(purple);
 const baseUid=place(s,15,0),raid=hold(s,22),enemy=place(s,101,0,1);
 s=act(s,'raid',raid,{baseUid,slot:0});
 assert.deepEqual(ids(s.players[0].front[0].stack),[baseUid]);
 s=act(s,'event',hold(s,n));
 if(n===30){
  s=act(s,'chooseRetireBp',enemy);
  assert.deepEqual(ids(s.players[1].outside),[enemy]);
  assert.equal(s.players[0].apCards.filter(c=>c.ready).length,0);
 }else{
  s=act(s,'chooseOwnBuff',raid);
  assert.equal(bp(s,0,0),6000);
  assert.equal(universalImpact(pack,s,s.players[0].front[0]),0);
 }
 assert.equal(s.pending,null);
});

for(const n of [99,100])test('CGH-1-076 Q'+(n===99?136:137)+' one bonus per distinct Pizza name, second '+id(n),()=>{
 let s=fixture(red);
 place(s,76,0);
 const ally=place(s,69,1),event=hold(s,n);
 s.players[0].outside.push(take(s,100));
 if(n===100)s.players[0].deck.unshift(take(s,72));
 assert.equal(bp(s,0,0),3500);
 s=act(s,'event',event);
 if(n===99)s=act(s,'chooseOwnBuff',ally);
 else s=act(s,'chooseDiscard',s.players[0].hand[0].uid);
 s=act(s,'chooseApRecovery',null);
 assert.ok(ids(s.players[0].outside).includes(event));
 assert.equal(bp(s,0,0),n===99?4000:3500);
});

for(const raid of [false,true])test('CGH-1-079 Q139 main-end retirement follows the activated card, Raid='+raid,()=>{
 let s=fixture(red);
 const baseUid=place(s,79,2,0,'energy'),top=hold(s,81);
 const energy=universalEnergy(pack,s,0);
 s=act(s,'activate',baseUid);
 assert.equal(universalEnergy(pack,s,0),energy+1);
 if(raid)s=act(s,'raid',top,{baseUid,line:'energy',slot:2});
 s=act(s,'next');
 assert.equal(s.pending,null);
 assert.deepEqual(ids(s.players[0].outside),raid?[]:[baseUid]);
 if(raid){
  assert.equal(s.players[0].energy[2].uid,top);
  assert.deepEqual(ids(s.players[0].energy[2].stack),[baseUid]);
  assert.equal(universalEnergy(pack,s,0),energy);
 }else assert.equal(s.players[0].energy[2],null);
});

test('CGH-1-063 Q385 the corrected Lancelot substring raises the ceiling through 5000',()=>{
 let s=fixture(green);
 const event=hold(s,63),enemy=place(s,60,0,1);
 assert.ok(!legal(s).some(a=>a.type==='event'&&a.uid===event));
 place(s,60,0);
 s=act(s,'event',event);
 assert.deepEqual(choices(s),new Set([enemy]));
 s=act(s,'chooseRetireBp',enemy);
 assert.deepEqual(ids(s.players[1].outside),[enemy]);
});
