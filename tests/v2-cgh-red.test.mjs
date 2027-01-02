import test from 'node:test';
import assert from 'node:assert/strict';
import {createCghStagingPack} from '../dist/universal-v2/cgh-staging-pack.mjs';
import {assertUniversalMatch,dispatchUniversalAction,newUniversalMatch,
 legalUniversalActions,universalBp,universalImpact,universalActor} from '../dist/universal-v2/engine.mjs';
import {validateUniversalDeck} from '../dist/universal-v2/pack.mjs';

const pack=createCghStagingPack();
const id=n=>'CGH-1-'+String(n).padStart(3,'0');
const roster={2:1,68:2,69:1,70:3,71:3,72:2,74:2,76:4,77:2,78:3,83:1,84:3,85:3,
 89:2,90:2,92:2,94:2,97:2,98:2,99:4,100:4};
const counts=Object.fromEntries(Object.entries(roster).map(([n,v])=>[id(n),v]));
const legal=s=>legalUniversalActions(pack,s);
const offered=(s,type,uid)=>legal(s).some(a=>a.type===type&&a.uid===uid);
const modes=(s,uid)=>legal(s).filter(a=>a.type==='activate'&&a.uid===uid).map(a=>a.mode);
const choices=s=>new Set(legal(s).map(a=>a.uid));
const readyAp=s=>s.players[0].apCards.filter(a=>a.inPlay&&a.ready).length;
function act(s,type,uid,more={}){
 const found=legal(s).find(a=>a.type===type&&a.uid===uid&&
  Object.entries(more).every(([k,v])=>a[k]===v));
 assert.ok(found,JSON.stringify({type,uid,more,pending:s.pending,actions:legal(s).slice(0,8)}));
 const t=dispatchUniversalAction(pack,s,found,{actor:universalActor(s)});
 assert.equal(assertUniversalMatch(pack,t),true);
 return t;
}
function pull(s,n,owner=0){
 const pl=s.players[owner];
 for(const pile of [pl.deck,pl.life]){
  const i=pile.findIndex(c=>c.cardId===id(n));
  if(i!==-1)return pile===pl.life?pile.splice(i,1,pl.deck.pop())[0]:pile.splice(i,1)[0];
 }
 throw Error('Fixture has no '+n);
}
function seat(s,n,slot=0,line='front',owner=0){
 const c=pull(s,n,owner);
 c.ready=true;c.fieldEntryStamp=s.nextFieldEntryStamp++;c.entryTurn=s.turn;
 assert.ok(!s.players[owner][line][slot]);
 s.players[owner][line][slot]=c;
 return c.uid;
}
function hold(s,n){
 const c=pull(s,n);s.players[0].hand.push(c);return c.uid;
}
function fixture(energy=[76,76,85]){
 let s=newUniversalMatch(pack,{decks:[counts,counts],seed:775,first:0});
 while(s.phase!=='main')s=dispatchUniversalAction(pack,s,{type:'next'});
 for(const a of s.players[0].apCards)a.inPlay=a.ready=true;
 for(const pl of s.players)pl.deck.push(...pl.hand.splice(0));
 energy.forEach((n,i)=>seat(s,n,i,'energy'));
 return s;
}
function outside(s,n,owner=0){
 for(let i=0;i<n;i++)s.players[owner].outside.push(pull(s,i%2?100:99,owner));
}
function enemy(s,n=70,i=0){return seat(s,n,i,'front',1);}
function battle(s,uid){s.phase='attack';return act(s,'attack',uid);}
function turnBuff(s,unit,bp){unit.buffs=[{bp,untilTurn:s.turn}];}

for(const first of ['apDraw','apBuff'])test('CGH-1-070 Q134 independent AP and UID limits, first '+first,()=>{
 let s=fixture([]);
 const source=seat(s,70,0,'energy');
 assert.deepEqual(modes(s,source),['apDraw']);
 const ally=seat(s,70,0);
 s.players[0].energy[0].ready=false;
 for(const [i,mode] of [first,first==='apDraw'?'apBuff':'apDraw'].entries()){
  s=act(s,'activate',source,{mode});
  assert.equal(readyAp(s),2-i);
  if(mode==='apBuff'){
   assert.deepEqual(choices(s),new Set([ally]));
   s=act(s,'chooseOwnBuff',ally);
   assert.equal(universalBp(pack,s,s.players[0].front[0]),5000);
  }else assert.equal(s.players[0].hand.length,1);
  assert.equal(modes(s,source).includes(mode),false);
 }
 assert.deepEqual(modes(s,source),[]);
 assert.deepEqual(new Set(modes(s,ally)),new Set(['apDraw','apBuff']));
 s=act(s,'activate',ally,{mode:'apDraw'});
 assert.equal(readyAp(s),0);
 assert.deepEqual(modes(s,ally),[]);
});

for(const n of [74,92])test('CGH-1-0'+n+' Q51 ordinary play cannot use framed effects',()=>{
 let s=fixture();
 const uid=hold(s,n);
 enemy(s,68);
 s=act(s,'play',uid,{line:'front',slot:0});
 assert.equal(s.pending,null);
 assert.equal(universalImpact(pack,s,s.players[0].front[0]),0);
 if(n===74){
  s.players[0].front[0].ready=true;
  s=battle(s,uid);
  assert.equal(s.pending?.kind,'block');
 }
});

for(const skip of [false,true])test('CGH-1-074 Q135 once per turn, both lines, current BP, skip '+skip,()=>{
 let s=fixture([76,76]);
 const uid=hold(s,74),baseUid=seat(s,72);
 const ally=seat(s,78,1);
 s.players[0].front[1].ready=false;
 turnBuff(s,s.players[0].energy[0],1000);
 const other=s.players[0].energy[1].uid;
 enemy(s);
 s=act(s,'raid',uid,{baseUid,slot:0});
 assert.equal(universalImpact(pack,s,s.players[0].front[0]),1);
 s=battle(s,uid);
 assert.deepEqual(choices(s),new Set([null,ally,other]));
 const forged=structuredClone(s);
 forged.pending.choices.push(s.players[0].energy[0].uid);
 assert.throws(()=>assertUniversalMatch(pack,forged));
 s=act(s,'chooseActiveOwnOther',skip?null:ally);
 assert.equal(s.players[0].front[1].ready,!skip);
 s=act(s,'chooseBlock',s.players[1].front[0].uid);
 // A second attack this turn cannot earn the same optional wake, even if it was declined.
 s.players[0].front[0].ready=true;
 s=act(s,'attack',uid);
 assert.equal(s.pending?.kind,'block');
});

for(const count of [1,2,3,4,5,6])test('CGH-1-077 Q138 cumulative Pizza thresholds at '+count,()=>{
 let s=fixture([85,85]);
 outside(s,count);
 outside(s,6,1);
 s.players[0].outside.push(pull(s,97));
 const uid=hold(s,77);
 enemy(s);
 s=act(s,'play',uid,{line:'front',slot:0});
 const c=s.players[0].front[0];
 assert.equal(c.ready,count>=2);
 assert.equal(universalBp(pack,s,c),count>=6?5000:4000);
 assert.equal(universalImpact(pack,s,c),count>=4?1:0);
 s.active=1;
 assert.equal(universalBp(pack,s,c),4000);
 s.active=0;
 if(c.ready){
  s=battle(s,uid);
  assert.equal(s.players[0].front[0].ready,count>=6);
 }
});

test('CGH-1-083 limited to one, both lines, grants a live blocker ceiling until end of turn',()=>{
 const illegal={...counts,[id(83)]:2,[id(76)]:3};
 assert.ok(validateUniversalDeck(pack,illegal).some(t=>t.includes(id(83))));
 let s=fixture([]);
 const source=seat(s,83,0,'energy'),ally=seat(s,68);
 enemy(s);
 const below=enemy(s,78,1);
 enemy(s,71,2);
 turnBuff(s,s.players[1].front[2],1000);
 s=act(s,'activate',source);
 assert.deepEqual(choices(s),new Set([source,ally]));
 s=act(s,'chooseGrantBlockAtLeast',ally);
 assert.deepEqual(modes(s,source),[]);
 s=battle(s,ally);
 assert.deepEqual(choices(s),new Set([below,null]));
});

test('CGH-1-084 Q140 REST cost, other characters only, current BP and additive Impact',()=>{
 let s=fixture([]);
 const source=seat(s,84,0,'energy');
 assert.deepEqual(modes(s,source),[]);
 seat(s,78);
 turnBuff(s,s.players[0].front[0],1000);
 assert.deepEqual(modes(s,source),[]);
 const ally=seat(s,70,1);
 turnBuff(s,s.players[0].front[1],-2000);
 for(let i=1;i<=2;i++){
  s=act(s,'activate',source);
  assert.equal(s.players[0].energy[0].ready,false);
  assert.deepEqual(choices(s),new Set([ally]));
  s=act(s,'chooseOwnBuff',ally);
  const unit=s.players[0].front[1];
  assert.equal(universalBp(pack,s,unit),2000+1000*i);
  assert.equal(universalImpact(pack,s,unit),i);
  assert.deepEqual(modes(s,source),[]);
  s.players[0].energy[0].ready=true;
 }
 assert.deepEqual(modes(s,source),[]);
});

for(const n of [3,4])test('CGH-1-092 Raid with '+n+' own events outside',()=>{
 let s=fixture();
 const uid=hold(s,92),baseUid=seat(s,90);
 outside(s,n);outside(s,4,1);
 const low=enemy(s,68),high=enemy(s,70,1);
 s=act(s,'raid',uid,{baseUid,slot:0});
 assert.deepEqual(choices(s),new Set(n===4?[high,low,null]:[low,null]));
 s=act(s,'chooseRetireBp',n===4?high:low);
 assert.equal(s.players[1].outside.at(-1).uid,n===4?high:low);
});

test('CGH-1-094 Q144 field enters active and checks trait, entry turn and current BP before REST',()=>{
 let s=fixture([76]);
 turnBuff(s,s.players[0].energy[0],1000);
 const field=hold(s,94);
 s=act(s,'play',field,{line:'energy',slot:1});
 assert.equal(s.players[0].energy[1].ready,true);
 seat(s,2);
 seat(s,78,1);
 s.players[0].front[1].entryTurn=s.turn-1;
 seat(s,71,2);
 turnBuff(s,s.players[0].front[2],1000);
 assert.deepEqual(modes(s,field),[]);
 const ally=seat(s,78,2,'energy');
 s.players[0].energy[2].ready=false;
 s=act(s,'activate',field);
 assert.equal(s.players[0].energy[1].ready,false);
 assert.deepEqual(choices(s),new Set([ally]));
 const forged=structuredClone(s);
 forged.pending.sourceUid=ally;
 assert.throws(()=>assertUniversalMatch(pack,forged));
 s=act(s,'chooseActiveCharacter',ally);
 assert.equal(s.players[0].energy[2].ready,true);
});

for(const n of [97,98])test('CGH-1-0'+n+' Q1119 mandatory current limit, before and after payment',()=>{
 let s=fixture();
 const uid=hold(s,n);
 const victim=enemy(s,70);
 turnBuff(s,s.players[1].front[0],1000);
 if(n===97)outside(s,2);
 else s.players[1].deck.push(...s.players[1].life.splice(5));
 assert.equal(offered(s,'event',uid),false);
 assert.equal(readyAp(s),3);
 // With only two events in OUTSIDE, playing Chess is not a third.
 const low=enemy(s,78,1);
 let t=act(s,'event',uid);
 assert.equal(t.pending.limit,3000);
 assert.deepEqual(choices(t),new Set([low]));
 t=act(t,'chooseRetireBp',low);
 assert.equal(t.players[1].outside.at(-1).uid,low);
 if(n===97)outside(s,1);
 else s.players[1].deck.push(s.players[1].life.pop());
 s=act(s,'event',uid);
 assert.equal(s.pending.limit,5000);
 assert.equal(readyAp(s),2);
 assert.deepEqual(choices(s),new Set([victim,low]));
 s=act(s,'chooseRetireBp',victim);
 assert.equal(s.players[1].outside.at(-1).uid,victim);
});

test('CGH-1-084 an earned grant survives its issuer leaving, then expires before the opponent turn',()=>{
 let s=fixture([]);
 const source=seat(s,84,0,'energy'),ally=seat(s,78);
 s=act(s,'activate',source);
 s=act(s,'chooseOwnBuff',ally);
 const pl=s.players[0];
 pl.hand.push(pl.energy[0]);pl.energy[0]=null;
 assert.equal(universalImpact(pack,s,pl.front[0]),1);
 s=act(s,'next');
 s=act(s,'next');
 assert.equal(s.active,1);
 assert.equal(universalBp(pack,s,s.players[0].front[0]),3000);
 assert.equal(universalImpact(pack,s,s.players[0].front[0]),0);
});

test('CGH-1-077 dynamic thresholds can fall before attack and are never double-counted',()=>{
 let s=fixture([85,85]);
 outside(s,6);
 const uid=hold(s,77);
 enemy(s);
 s=act(s,'play',uid,{line:'front',slot:0});
 const pl=s.players[0];
 pl.hand.push(...pl.outside.splice(3));
 assert.equal(universalBp(pack,s,pl.front[0]),4000);
 assert.equal(universalImpact(pack,s,pl.front[0]),0);
 s=battle(s,uid);
 assert.equal(s.players[0].front[0].ready,false);
});
