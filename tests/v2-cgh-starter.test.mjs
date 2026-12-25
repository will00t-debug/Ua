import test from 'node:test';
import assert from 'node:assert/strict';
import {CGH_STARTER} from '../dist/cgh/catalog.mjs';
import {createCghStagingPack} from '../dist/universal-v2/cgh-staging-pack.mjs';
import {
 assertUniversalMatch, dispatchUniversalAction, legalUniversalActions, newUniversalMatch,
 universalBp, universalEnergy, universalImpact, universalPrivateChoices, universalPublicView
} from '../dist/universal-v2/engine.mjs';

// Japanese UA01ST. All actions below use the same paid hand/decision paths as
// an online player. Fixtures move existing physical cards only.
const pack=createCghStagingPack();
const id=n=>'CGH-1-'+String(n).padStart(3,'0');
const uids=cards=>cards.map(c=>c.uid);
const legal=s=>legalUniversalActions(pack,s);
const readyAp=s=>s.players[0].apCards.filter(c=>c.inPlay&&c.ready).length;
const bp=(s,line,slot)=>universalBp(pack,s,s.players[0][line][slot]);
function inventory(side){
 const walk=c=>c?[c,...c.stack.flatMap(walk),...c.under.flatMap(walk)]:[];
 return ['deck','life','hand','front','energy','outside','resolvingEvents','removed']
  .flatMap(zone=>side[zone].flatMap(walk)).map(c=>[c.uid,c.cardId]).sort();
}
function fixture(energy=[101,101,101]){
 const counts=CGH_STARTER.counts;
 let s=newUniversalMatch(pack,{decks:[counts,counts],first:0,seed:103107});
 const initial=s.players.map(inventory);
 for(let i=0;i<8&&s.phase!=='main';i++)s=dispatchUniversalAction(pack,s,{type:'next'});
 assert.equal(s.phase,'main');
 for(const card of s.players[0].apCards)card.inPlay=card.ready=true;
 // Arrange a known hand while keeping both players' seven LIFE cards.
 for(const p of s.players)p.deck.push(...p.hand.splice(0));
 energy.forEach((n,i)=>seat(s,0,n,'energy',i));
 function check(state){
  assert.equal(assertUniversalMatch(pack,state),true);
  assert.deepEqual(state.players.map(inventory),initial);
 }
 function act(state,type,uid,extra={}){
  const action=legal(state).find(a=>a.type===type&&a.uid===uid&&
   Object.entries(extra).every(([k,v])=>a[k]===v));
  assert.ok(action,JSON.stringify({type,uid,extra,pending:state.pending}));
  const next=dispatchUniversalAction(pack,state,action,{actor:0});
  check(next);
  return next;
 }
 return {s,act,check};
}
function take(s,player,n){
 const p=s.players[player];
 const i=p.deck.findIndex(c=>c.cardId===id(n));
 if(i>=0)return p.deck.splice(i,1)[0];
 const j=p.life.findIndex(c=>c.cardId===id(n));
 assert.ok(j>=0,'Missing fixture card '+id(n));
 return p.life.splice(j,1,p.deck.pop())[0];
}
function seat(s,player,n,line,slot){
 const c=take(s,player,n);
 c.ready=true;
 c.fieldEntryStamp=s.nextFieldEntryStamp++;
 c.entryTurn=s.turn;
 s.players[player][line][slot]=c;
 return c.uid;
}
function hold(s,n){
 const c=take(s,0,n);
 s.players[0].hand.push(c);
 return c.uid;
}
function top(s,numbers){
 const cards=numbers.map(n=>take(s,0,n));
 s.players[0].deck.unshift(...cards);
 return uids(cards);
}
function privateWindow(s,expected){
 assert.deepEqual(uids(universalPrivateChoices(pack,s,0).inspected),expected);
 assert.equal(universalPrivateChoices(pack,s,1),null);
 const opponent=JSON.stringify(universalPublicView(pack,s,1));
 for(const uid of expected)assert.equal(opponent.includes(JSON.stringify(uid)),false);
}

for(const n of [106,107])test('CGH-1-'+n+' Q51: no framed effect on ordinary play',()=>{
 let {s,act}=fixture();
 const uid=hold(s,n),target=seat(s,1,101,'front',0);
 const deck=uids(s.players[0].deck);
 s=act(s,'play',uid,{line:'front',slot:0});
 assert.equal(readyAp(s),2);
 assert.equal(s.pending,null);
 assert.equal(s.players[0].front[0].ready,false);
 assert.equal(universalImpact(pack,s,s.players[0].front[0]),0);
 assert.equal(s.players[1].front[0].uid,target);
 assert.deepEqual(uids(s.players[0].deck),deck);
});

test('CGH-1-106: a Black Knights base enables the draw, a facedown base does not',()=>{
 let {s,act}=fixture();
 const baseUid=seat(s,0,104,'front',0),uid=hold(s,106);
 const card=s.players[0].deck[0].uid;
 s.players[0].front[0].faceDown=true;
 assert.ok(!legal(s).some(a=>a.type==='raid'&&a.uid===uid&&a.baseUid===baseUid));
 s.players[0].front[0].faceDown=false;
 s=act(s,'raid',uid,{baseUid,slot:0});
 assert.equal(s.pending,null);
 assert.equal(readyAp(s),2);
 assert.equal(s.players[0].front[0].ready,true);
 assert.deepEqual(uids(s.players[0].front[0].stack),[baseUid]);
 assert.deepEqual(uids(s.players[0].hand),[card]);
});

for(const skip of [false,true])test('CGH-1-107: BP cap 3000 and Impact even if removal skipped = '+skip,()=>{
 let {s,act}=fixture([103,103,104]);
 const baseUid=seat(s,0,2,'front',0),uid=hold(s,107);
 const wrong=seat(s,0,104,'front',1);
 const target=seat(s,1,101,'front',0),large=seat(s,1,106,'front',1);
 seat(s,1,104,'energy',0);
 assert.ok(!legal(s).some(a=>a.type==='raid'&&a.uid===uid&&a.baseUid===wrong));
 s=act(s,'raid',uid,{baseUid,slot:0});
 assert.deepEqual(new Set(legal(s).map(a=>a.uid)),new Set([target,null]));
 s=act(s,'chooseRetireBp',skip?null:target);
 assert.equal(s.pending,null);
 assert.equal(s.players[1].front[1].uid,large);
 assert.equal(s.players[1].front[0]?.uid,skip?target:undefined);
 assert.deepEqual(uids(s.players[1].outside),skip?[]:[target]);
 assert.equal(universalImpact(pack,s,s.players[0].front[0]),1);
 assert.deepEqual(uids(s.players[0].front[0].stack),[baseUid]);
});

test('CGH-1-108 Q147: active field pays REST, boosting only present Knights on both lines',()=>{
 let {s,act}=fixture([101]);
 seat(s,0,104,'front',0);
 const field=hold(s,108),later=hold(s,104);
 s=act(s,'play',field,{line:'energy',slot:1});
 assert.equal(s.players[0].energy[1].ready,true);
 s=act(s,'activate',field);
 assert.equal(s.players[0].energy[1].ready,false);
 assert.ok(!legal(s).some(a=>a.type==='activate'&&a.uid===field));
 assert.equal(readyAp(s),2);
 assert.equal(bp(s,'front',0),2500);
 assert.equal(bp(s,'energy',0),3500);
 s=act(s,'play',later,{line:'front',slot:1});
 assert.equal(bp(s,'front',1),2000);
 assert.equal(bp(s,'front',0),2500);
});

for(const skip of [false,true])test('CGH-1-105 Q146: private top four, ordered bottom, conditional discard, skip = '+skip,()=>{
 let {s,act}=fixture([104]);
 const uid=hold(s,105),cost=hold(s,2);
 const window=top(s,[104,107,29,106]);
 const tail=uids(s.players[0].deck.slice(4));
 s=act(s,'play',uid,{line:'front',slot:0});
 privateWindow(s,window);
 assert.deepEqual(new Set(legal(s).map(a=>a.uid)),new Set([null,window[1],window[3]]));
 assert.throws(()=>dispatchUniversalAction(pack,s,{type:'chooseTopFiltered',uid:window[0]}));
 const picked=skip?null:window[1];
 s=act(s,'chooseTopFiltered',picked);
 const rest=window.filter(uid=>uid!==picked).reverse();
 for(const card of rest)s=act(s,'chooseTopOrder',card);
 assert.deepEqual(uids(s.players[0].deck),[...tail,...rest]);
 if(!skip){
  assert.equal(s.pending?.kind,'effect-discard');
  assert.deepEqual(new Set(legal(s).map(a=>a.uid)),new Set([picked,cost]));
  s=act(s,'chooseDiscard',cost);
 }
 assert.equal(s.pending,null);
 assert.deepEqual(uids(s.players[0].hand),[skip?cost:picked]);
 assert.deepEqual(uids(s.players[0].outside),skip?[]:[cost]);
});

for(const count of [0,1,2])test('CGH-1-109 Q148: choose '+count+' Knights, including duplicate names, with private remainder',()=>{
 let {s,act}=fixture([104]);
 const uid=hold(s,109);
 const window=top(s,[104,29,104]);
 const tail=uids(s.players[0].deck.slice(3));
 s=act(s,'event',uid);
 privateWindow(s,window);
 assert.deepEqual(new Set(legal(s).map(a=>a.uid)),new Set([null,window[0],window[2]]));
 const picks=[window[2],window[0]].slice(0,count);
 for(const picked of picks){
  s=act(s,'chooseTopFilteredMany',picked);
  assert.ok(!legal(s).some(a=>a.uid===picked));
 }
 if(count<2)s=act(s,'chooseTopFilteredMany',null);
 const rest=window.filter(uid=>!picks.includes(uid)).reverse();
 for(const card of rest)s=act(s,'chooseTopOrder',card);
 assert.equal(s.pending,null);
 assert.deepEqual(uids(s.players[0].hand),picks);
 assert.deepEqual(uids(s.players[0].deck),[...tail,...rest]);
 assert.deepEqual(uids(s.players[0].outside),[uid]);
 assert.deepEqual(s.publicReveals.filter(c=>c.kind==='searched-to-hand').map(c=>c.uid),picks);
});

for(const named of [false,true])test('CGH-1-030 Q1119: required enemy front before payment, Lelouch AP recovery = '+named,()=>{
 let {s,act,check}=fixture([101,named?15:101]);
 const uid=hold(s,30);
 seat(s,1,104,'energy',0);
 assert.ok(!legal(s).some(a=>a.type==='event'&&a.uid===uid));
 assert.throws(()=>dispatchUniversalAction(pack,s,{type:'event',uid}));
 assert.equal(readyAp(s),3);
 check(s);
 const target=seat(s,1,102,'front',0);
 s=act(s,'event',uid);
 assert.equal(readyAp(s),1);
 assert.deepEqual(legal(s).map(a=>a.uid),[target]);
 s=act(s,'chooseRetireBp',target);
 if(named){
  assert.ok(legal(s).some(a=>a.uid===null));
  s=act(s,'chooseApRecovery',s.players[0].apCards.find(c=>!c.ready).uid);
 }
 assert.equal(s.pending,null);
 assert.equal(readyAp(s),named?2:1);
 assert.deepEqual(uids(s.players[1].outside),[target]);
 assert.deepEqual(uids(s.players[0].outside),[uid]);
});

for(const named of [false,true])test('CGH-1-033: mandatory front buff, Impact conditioned on Lelouch = '+named,()=>{
 let {s,act}=fixture([named?15:101]);
 const uid=hold(s,33);
 assert.ok(!legal(s).some(a=>a.type==='event'&&a.uid===uid));
 const target=seat(s,0,104,'front',0);
 s=act(s,'event',uid);
 assert.deepEqual(legal(s).map(a=>a.uid),[target]);
 s=act(s,'chooseOwnBuff',target);
 assert.equal(s.pending,null);
 assert.equal(bp(s,'front',0),4000);
 assert.equal(universalImpact(pack,s,s.players[0].front[0]),named?1:0);
});

test('CGH-1-106 Q52: an ordinary, unstacked printed Raid cannot be another base',()=>{
 let {s,act}=fixture();
 const baseUid=hold(s,106),next=hold(s,106);
 s=act(s,'play',baseUid,{line:'front',slot:0});
 assert.ok(!legal(s).some(a=>a.type==='raid'&&a.uid===next&&a.baseUid===baseUid));
 assert.throws(()=>dispatchUniversalAction(pack,s,{type:'raid',uid:next,baseUid,slot:0}));
});

test('CGH-1-001 and 002: printed zero plays with no energy, Ohgi gains only while active',()=>{
 let {s,act}=fixture([]);
 const uid=hold(s,2);
 assert.equal(universalEnergy(pack,s,0),0);
 s=act(s,'play',uid,{line:'energy',slot:0});
 assert.equal(universalEnergy(pack,s,0),1);
 seat(s,0,1,'energy',1);
 assert.equal(universalEnergy(pack,s,0),3);
 s.players[0].energy[1].ready=false;
 assert.equal(universalEnergy(pack,s,0),2);
});

for(const raid of [false,true])test('CGH-1-005 Q108: temporary energy and end-main retirement, raided = '+raid,()=>{
 let {s,act}=fixture([5,104]);
 const baseUid=s.players[0].energy[0].uid,uid=hold(s,106);
 assert.equal(universalEnergy(pack,s,0),2);
 s=act(s,'activate',baseUid);
 assert.equal(universalEnergy(pack,s,0),3);
 assert.equal(s.players[0].energy[0].ready,false);
 assert.ok(!legal(s).some(a=>a.type==='activate'&&a.uid===baseUid));
 if(raid)s=act(s,'raid',uid,{baseUid,slot:0,line:'energy'});
 s=act(s,'next');
 assert.notEqual(s.phase,'main');
 assert.equal(s.pending,null);
 assert.deepEqual(uids(s.players[0].outside),raid?[]:[baseUid]);
 if(raid){
  assert.equal(s.players[0].energy[0].uid,uid);
  assert.deepEqual(uids(s.players[0].energy[0].stack),[baseUid]);
  assert.equal(universalEnergy(pack,s,0),2);
 }else assert.equal(s.players[0].energy[0],null);
});

for(const other of [false,true])test('CGH-1-008: mandatory bounce with eligible ally = '+other,()=>{
 let {s,act}=fixture([101]);
 const uid=hold(s,8);
 const target=other?seat(s,0,104,'front',1):uid;
 s=act(s,'play',uid,{line:'front',slot:0});
 if(other){
  assert.deepEqual(legal(s).map(a=>a.uid),[target]);
  s=act(s,'chooseOwnBounce',target);
 }
 assert.equal(s.pending,null);
 assert.deepEqual(uids(s.players[0].hand),[target]);
 assert.equal(s.players[0].front[0]?.uid,other?uid:undefined);
});

for(const mode of ['top','bottom'])test('CGH-1-011: private peek then place on '+mode,()=>{
 let {s,act}=fixture([]);
 const uid=hold(s,11);
 const deck=uids(s.players[0].deck);
 s=act(s,'play',uid,{line:'front',slot:0});
 assert.equal(s.pending?.kind,'private-top-place');
 assert.equal(universalPrivateChoices(pack,s,1),null);
 assert.ok(!JSON.stringify(universalPublicView(pack,s,1)).includes(JSON.stringify(deck[0])));
 s=act(s,'chooseTopCard',undefined,{mode});
 assert.equal(s.pending,null);
 assert.deepEqual(uids(s.players[0].deck),mode==='top'?deck:[...deck.slice(1),deck[0]]);
});

test('CGH-1-015: a 2000 BP blocker is excluded, a 2500 BP blocker can respond',()=>{
 let {s,act}=fixture([101,101]);
 const uid=hold(s,15),attacker=seat(s,0,104,'front',0);
 seat(s,1,104,'front',0);
 const large=seat(s,1,1,'front',1);
 s=act(s,'play',uid,{line:'front',slot:1});
 assert.ok(legal(s).some(a=>a.uid===null));
 s=act(s,'chooseBlockFloor',attacker);
 s.phase='attack';
 s=act(s,'attack',attacker);
 assert.equal(s.pending?.kind,'block');
 assert.deepEqual(new Set(legal(s).filter(a=>a.type==='chooseBlock').map(a=>a.uid)),new Set([large,null]));
});

test('CGH-1-029: spend one AP, then recover two different used AP',()=>{
 let {s,act}=fixture([101,101]);
 const uid=hold(s,29);
 s.players[0].apCards[0].ready=false;
 s=act(s,'event',uid);
 assert.equal(readyAp(s),1);
 const spent=s.players[0].apCards.filter(c=>!c.ready);
 for(const c of spent){
  assert.ok(legal(s).some(a=>a.uid===null));
  s=act(s,'chooseApRecovery',c.uid);
 }
 assert.equal(readyAp(s),3);
 assert.equal(s.pending,null);
 assert.deepEqual(uids(s.players[0].outside),[uid]);
});

test('CGH-1-102: recover up to one purple character, never a field or event',()=>{
 let {s,act}=fixture();
 const uid=hold(s,102),eligible=take(s,0,104);
 s.players[0].outside.push(eligible,take(s,0,108),take(s,0,29));
 s=act(s,'play',uid,{line:'front',slot:0});
 assert.equal(readyAp(s),1);
 assert.deepEqual(new Set(legal(s).map(a=>a.uid)),new Set([null,eligible.uid]));
 s=act(s,'chooseOutsideRecovery',eligible.uid);
 assert.equal(s.pending,null);
 assert.deepEqual(uids(s.players[0].hand),[eligible.uid]);
});

test('CGH-1-103: optional front-only BP reduction retires a 3000 BP target at zero',()=>{
 let {s,act}=fixture();
 const uid=hold(s,103);
 const target=seat(s,1,101,'front',0);
 seat(s,1,104,'energy',0);
 s=act(s,'play',uid,{line:'energy',slot:3});
 assert.equal(readyAp(s),1);
 assert.equal(universalEnergy(pack,s,0),8);
 assert.deepEqual(new Set(legal(s).map(a=>a.uid)),new Set([null,target]));
 s=act(s,'chooseTarget',target);
 assert.equal(s.pending,null);
 assert.equal(s.players[1].front[0],null);
 assert.deepEqual(uids(s.players[1].outside),[target]);
});

test('UA01ST mirror can finish through the normal V2 action loop',async()=>{
 const {chooseUniversalAiAction}=await import('../dist/universal-v2/ai.mjs');
 const {universalActor}=await import('../dist/universal-v2/engine.mjs');
 let state=newUniversalMatch(pack,{decks:[CGH_STARTER.counts,CGH_STARTER.counts],first:1,
  seed:1,openingMulligan:true,attackerChoosesLife:true});
 for(let i=0;i<600&&state.status==='playing';i++){
  const action=chooseUniversalAiAction(pack,state,{difficulty:'normal'});
  assert.ok(action,'needs a legal action in '+state.phase);
  state=dispatchUniversalAction(pack,state,action,{actor:universalActor(state)});
 }
 assertUniversalMatch(pack,state);
 assert.equal(state.status,'finished');
 assert.ok([0,1].includes(state.winner));
});

test('CGH-1-033: two distinct event uses add two Impact, a duplicated use is invalid',()=>{
 let {s,act}=fixture([15]);
 const target=seat(s,0,104,'front',0);
 const first=hold(s,33),second=hold(s,33);
 for(const uid of [first,second]){
  s=act(s,'event',uid);
  s=act(s,'chooseOwnBuff',target);
 }
 assert.equal(bp(s,'front',0),6000);
 assert.equal(universalImpact(pack,s,s.players[0].front[0]),2);
 const invalid=structuredClone(s);
 const grant=invalid.players[0].front[0].impactPlus;
 grant.uses[1]=grant.uses[0];
 assert.throws(()=>assertUniversalMatch(pack,invalid),/impact plus/i);
});
