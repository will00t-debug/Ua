import test from 'node:test';
import assert from 'node:assert/strict';
import {createCghStagingPack} from '../dist/universal-v2/cgh-staging-pack.mjs';
import {
 assertUniversalMatch, dispatchUniversalAction, legalUniversalActions, newUniversalMatch,
 universalBp, universalEnergy, universalImpact, universalPrivateChoices, universalPublicView
} from '../dist/universal-v2/engine.mjs';

// Purple UA01BT. All actions below use the same paid hand/decision paths as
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
 const counts=Object.fromEntries([1,2,5,7,8,9,12,13,15,17,18,19,20,21,22,23,24,25,26,28,29,30,31,32,101,102,104,34].map(n=>[id(n),1]));
 for(const n of [2,12,18,19,101,104,20])counts[id(n)]=4;
 counts[id(15)]=2;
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
 function act(state,type,uid,extra={},actor=0){
  const action=legal(state).find(a=>a.type===type&&a.uid===uid&&
   Object.entries(extra).every(([k,v])=>a[k]===v));
  assert.ok(action,JSON.stringify({type,uid,extra,pending:state.pending,legal:legal(state).slice(0,5)}));
  const next=dispatchUniversalAction(pack,state,action,{actor});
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

const outside=(s,n)=>{
 const c=take(s,0,n);s.players[0].outside.push(c);return c.uid;
};
const impact=(s,slot=0)=>universalImpact(pack,s,s.players[0].front[slot]);
const has=(s,type,uid)=>legal(s).some(a=>a.type===type&&a.uid===uid);

for(const used of [true,false])test('CGH-1-007 Q109 / Q514 counts a used AP2 card after AP recovery = '+used,()=>{
 let {s,act}=fixture([15,101]);
 const cc=hold(s,7);
 if(used){
  const event=hold(s,30),target=seat(s,1,2,'front',0);
  s=act(s,'event',event);
  s=act(s,'chooseRetireBp',target);
  s=act(s,'chooseApRecovery',s.players[0].apCards.find(c=>!c.ready).uid);
 }else{
  outside(s,30);
  s=act(s,'play',hold(s,2),{line:'front',slot:1});
  s=act(s,'play',hold(s,2),{line:'front',slot:2});
 }
 s=act(s,'play',cc,{line:'front',slot:0});
 assert.equal(s.players[0].hand.length,used?2:1);
});

for(const n of [13,24])test(id(n)+' front MAIN is separate from attack, snapshots only present Sword allies',()=>{
 let {s,act}=fixture([101,101,19]);
 const base=seat(s,0,12,'front',0),ally=seat(s,0,18,'front',1);
 const u=hold(s,n);
 if(n===13)s=act(s,'play',u,{line:'front',slot:2});
 else s=act(s,'raid',u,{slot:0,baseUid:base});
 s=act(s,'activate',u);
 assert.ok(!has(s,'activate',u));
 assert.equal(bp(s,'front',1),3000);
 assert.equal(bp(s,'energy',2),2500);
 assert.equal(bp(s,'energy',0),pack.cards[id(101)].bp);
 const later=hold(s,20);
 s=act(s,'play',later,{line:'front',slot:3});
 assert.equal(bp(s,'front',3),1500);
 if(n===24){
  s.players[0].front[1].ready=false;
  s.phase='attack';
  s=act(s,'attack',u);
  assert.deepEqual(new Set(legal(s).map(a=>a.uid)),new Set([null,ally,later,s.players[0].energy[2].uid]));
  s=act(s,'chooseActiveOwnTrait',ally);
  assert.ok(s.players[0].front[1].ready);
  assert.ok(s.onceEffectUses[0].includes('uid:'+u));
 }
});

test('CGH-1-018 Q112: discard before one recovery, including the payment itself',()=>{
 let {s,act}=fixture();
 const source=seat(s,0,18,'front',0);
 const cost=hold(s,19),named=outside(s,12),namedTop=outside(s,24);
 outside(s,17);
 s.phase='attack';
 s=act(s,'attack',source);
 assert.ok(has(s,'chooseDiscardGate',null));
 s=act(s,'chooseDiscardGate',cost);
 assert.deepEqual(new Set(legal(s).map(a=>a.uid)),new Set([null,cost,named,namedTop]));
 s=act(s,'chooseOutsideRecovery',cost);
 assert.deepEqual(uids(s.players[0].hand),[cost]);
 assert.notEqual(s.pending?.kind,'effect-recover-outside');
});
test('CGH-1-020 Q113/Q114: on retirement, only its owner sees all three, selects at most one, and orders bottom',()=>{
 let {s,act}=fixture();
 const source=seat(s,0,21,'energy',3),target=seat(s,1,20,'front',0);
 s.players[1].front[0].buffs=[{bp:-1000,untilTurn:s.turn}];
 const cards=[12,2,18].map(n=>take(s,1,n));
 s.players[1].deck.unshift(...cards);
 s=act(s,'activate',source);
 s=act(s,'chooseTarget',target);
 assert.equal(s.pending.player,1);
 assert.deepEqual(uids(universalPrivateChoices(pack,s,1).inspected),uids(cards));
 assert.equal(universalPrivateChoices(pack,s,0),null);
 assert.deepEqual(new Set(legal(s).map(a=>a.uid)),new Set([null,cards[0].uid,cards[2].uid]));
 s=act(s,'chooseTopFiltered',cards[0].uid,{},1);
 for(const c of cards.slice(1).reverse())s=act(s,'chooseTopOrder',c.uid,{},1);
 assert.deepEqual(uids(s.players[1].hand),[cards[0].uid]);
 assert.deepEqual(uids(s.players[1].deck.slice(-2)),uids(cards.slice(1).reverse()));
});
test('CGH-1-021 must have enemy front to pay REST, no AP used',()=>{
 let {s,act}=fixture();
 const source=seat(s,0,21,'energy',3);
 seat(s,1,12,'energy',0);
 assert.ok(!has(s,'activate',source));
 const target=seat(s,1,18,'front',0);
 s=act(s,'activate',source);
 assert.deepEqual(legal(s).map(a=>a.uid),[target]);
 s=act(s,'chooseTarget',target);
 assert.equal(s.players[0].energy[3].ready,false);
 assert.equal(readyAp(s),3);
 assert.equal(universalBp(pack,s,s.players[1].front[0]),2000);
});

for(const named of [false,true])test('CGH-1-023 Q116 must block if possible, including the Zero alias = '+named,()=>{
 let {s,act}=fixture();
 const baseUid=seat(s,0,2,'front',0),u=hold(s,23);
 if(named)seat(s,0,9,'front',1);
 const blocker=seat(s,1,2,'front',0);
 s=act(s,'raid',u,{baseUid,slot:0});
 assert.equal(impact(s),named?1:0);
 s.phase='attack';
 s=act(s,'attack',u);
 assert.equal(has(s,'chooseBlock',null),!named);
 assert.ok(has(s,'chooseBlock',blocker));
});
test('CGH-1-025 only other face-up matches count for live Impact, weak blockers cannot block',()=>{
 let {s,act}=fixture([101,12,18]);
 const baseUid=seat(s,0,19,'front',0),u=hold(s,25);
 seat(s,1,2,'front',0);
 const strong=seat(s,1,18,'front',1);
 s=act(s,'raid',u,{baseUid,slot:0});
 assert.equal(impact(s),0);
 seat(s,0,24,'front',1);
 assert.equal(impact(s),1);
 s.players[0].front[1].faceDown=true;
 assert.equal(impact(s),0);
 s.players[0].front[1].faceDown=false;
 s.phase='attack';
 s=act(s,'attack',u);
 assert.deepEqual(new Set(legal(s).map(a=>a.uid)),new Set([null,strong]));
});
for(const base of [18,12])test('CGH-1-026 Q118/Q119 mixed trait or name Raid, private top four, base '+base,()=>{
 let {s,act}=fixture();
 const baseUid=seat(s,0,base,'front',0),u=hold(s,26);
 const wrong=seat(s,0,2,'front',1),raid=seat(s,0,25,'front',2);
 const window=top(s,[18,12,24,2]);
 assert.ok(!legal(s).some(a=>a.type==='raid'&&[wrong,raid].includes(a.baseUid)));
 s=act(s,'raid',u,{baseUid,slot:0});
 privateWindow(s,window);
 assert.deepEqual(new Set(legal(s).map(a=>a.uid)),new Set([null,...window.slice(0,3)]));
 s=act(s,'chooseTopFiltered',window[2]);
 for(const uid of [window[3],window[1],window[0]])s=act(s,'chooseTopOrder',uid);
 assert.deepEqual(uids(s.players[0].hand),[window[2]]);
 assert.equal(s.pending,null);
});
for(const n of [23,24,25,26])test(id(n)+' Q51 ordinary play has no Raid-frame text',()=>{
 let {s,act}=fixture();
 const u=hold(s,n);
 seat(s,0,9,'front',1);seat(s,0,18,'front',2);seat(s,0,12,'front',3);seat(s,0,20,'energy',3);
 const low=seat(s,1,2,'front',0);
 s=act(s,'play',u,{line:'front',slot:0});
 assert.equal(s.pending,null);assert.equal(impact(s),0);
 assert.ok(!has(s,'activate',u));
 s.phase='attack';s.players[0].front[0].ready=true;
 s=act(s,'attack',u);
 assert.equal(s.pending.kind,'block');
 assert.ok(has(s,'chooseBlock',null)&&has(s,'chooseBlock',low));
});
test('CGH-1-028 Q1119 requires eligible outside character and deploys an ordinary REST Raid print',()=>{
 let {s,act}=fixture();
 const u=hold(s,28);
 outside(s,17);outside(s,29);outside(s,24);
 assert.ok(!has(s,'event',u));
 const target=outside(s,26);
 s=act(s,'event',u);
 assert.deepEqual(new Set(legal(s).map(a=>a.uid)),new Set([target]));
 const forged=structuredClone(s);
 forged.pending.optional=true;
 assert.throws(()=>assertUniversalMatch(pack,forged));
 s=act(s,'chooseOutsideRest',target,{line:'front',slot:1});
 assert.equal(s.pending,null);
 const c=s.players[0].front[1];
 assert.equal(c.uid,target);assert.equal(c.ready,false);assert.equal(c.entryTurn,s.turn);
 assert.equal(readyAp(s),2);
});
for(const count of [0,3])test('CGH-1-031 mandatory enemy choice and scaled field count '+count,()=>{
 let {s,act}=fixture();
 const u=hold(s,31);
 if(count){seat(s,0,12,'front',0);seat(s,0,24,'front',1);seat(s,0,19,'energy',3);}
 seat(s,0,18,'front',2);s.players[0].front[2].faceDown=true;
 assert.ok(!has(s,'event',u));
 const target=seat(s,1,23,'front',0);
 s=act(s,'event',u);
 assert.deepEqual(legal(s).map(a=>a.uid),[target]);
 const forged=structuredClone(s);
 forged.pending.bp+=1000;
 assert.throws(()=>assertUniversalMatch(pack,forged));
 s=act(s,'chooseTarget',target);
 assert.equal(universalBp(pack,s,s.players[1].front[0]),4000-count*1000);
});
test('CGH-1-032 grants low blocker restriction before drawing, no skip',()=>{
 let {s,act}=fixture();
 const u=hold(s,32),attacker=seat(s,0,104,'front',0);
 const green=seat(s,0,34,'energy',3);
 seat(s,1,2,'front',0);
 const strong=seat(s,1,18,'front',1);
 const next=s.players[0].deck[0].uid;
 s=act(s,'event',u);
 assert.ok(!has(s,'chooseBlockFloor',null));
 assert.ok(!has(s,'chooseBlockFloor',green));
 assert.equal(s.players[0].hand.length,0);
 s=act(s,'chooseBlockFloor',attacker);
 assert.deepEqual(uids(s.players[0].hand),[next]);
 s.phase='attack';
 s=act(s,'attack',attacker);
 assert.deepEqual(new Set(legal(s).map(a=>a.uid)),new Set([null,strong]));
});
test('CGH-1-023 Q116 a buried Lelouch does not satisfy the Raid condition',()=>{
 let {s,act}=fixture();
 const base=seat(s,0,15,'front',0),kallen=seat(s,0,2,'front',1);
 s=act(s,'raid',hold(s,22),{baseUid:base,slot:0});
 s=act(s,'raid',hold(s,23),{baseUid:kallen,slot:1});
 assert.equal(impact(s,1),0);
 assert.equal(s.players[0].front[1].mustBlockGranted,undefined);
});
test('CGH-1-026 Q119 taking zero is legal even with three different matching cards',()=>{
 let {s,act}=fixture();
 const baseUid=seat(s,0,12,'front',0),window=top(s,[19,24,2,12]);
 s=act(s,'raid',hold(s,26),{baseUid,slot:0});
 s=act(s,'chooseTopFiltered',null);
 for(const uid of window)s=act(s,'chooseTopOrder',uid);
 assert.deepEqual(uids(s.players[0].deck.slice(-4)),window);
 assert.equal(s.players[0].hand.length,0);
});
test('CGH-1-013 cannot activate from energy, even with a Sword ally',()=>{
 const {s}=fixture([101,13,19]);
 assert.ok(!has(s,'activate',s.players[0].energy[1].uid));
});
