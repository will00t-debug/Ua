import test from 'node:test';
import assert from 'node:assert/strict';
import {officialV2Pack} from '../dist/universal-v2/official-entry.mjs';
import {validateUniversalDeck} from '../dist/universal-v2/pack.mjs';
import {newUniversalMatch,dispatchUniversalAction,legalUniversalActions,assertUniversalMatch}
 from '../dist/universal-v2/engine.mjs';
import {unblockedDrawGrants} from '../dist/universal-v2/unblocked-draw-grants.mjs';

// UA44BT/EVA-1-056, official Q1740: the granted optional draw resolves
// after the blocker decision, BEFORE the life is checked.
const pack=officialV2Pack('eva');
const deck={'EVA-1-056':4,'EVA-1-054':4,'EVA-1-040':4,'EVA-1-025':4,'EVA-1-042':4};
let remaining=30;
for(const d of Object.values(pack.cards)){
 if(!remaining)break;
 if(d.color!=='purple'||d.type!=='character'||d.id in deck||d.energy>3)continue;
 const count=Math.min(4,remaining);deck[d.id]=count;remaining-=count;
}
function take(s,id,p=0){
 for(const zone of ['hand','deck','life','outside']){
  const arr=s.players[p][zone],i=arr.findIndex(c=>c.cardId===id);
  if(i>=0)return arr.splice(i,1)[0];
 }
 throw Error('Missing '+id);
}
function seat(s,id,line,slot,p=0){
 const c=take(s,id,p);c.ready=true;c.entryTurn=s.turn;
 c.fieldEntryStamp=s.nextFieldEntryStamp++;s.players[p][line][slot]=c;
 return c;
}
function act(s,predicate){
 const a=legalUniversalActions(pack,s).find(predicate);
 assert.ok(a,JSON.stringify(s.pending||s.phase));
 return dispatchUniversalAction(pack,s,a);
}
function fixture(count=2){
 assert.deepEqual(validateUniversalDeck(pack,deck),[]);
 let s=newUniversalMatch(pack,{decks:[deck,deck],first:0,seed:172});
 for(let i=0;i<6&&s.phase!=='main';i++)s=act(s,a=>a.type==='next');
 for(const ap of s.players[0].apCards){ap.inPlay=true;ap.ready=true;}
 const ally=seat(s,'EVA-1-054','front',0);
 seat(s,'EVA-1-040','energy',0);seat(s,'EVA-1-040','energy',1);
 // Actually play each copy from hand, and activate independently.
 const sources=[];
 for(let i=0;i<count;i++){
  const mari=take(s,'EVA-1-056');s.players[0].hand.push(mari);
  s=act(s,a=>a.type==='play'&&a.uid===mari.uid&&a.line==='front'&&a.slot===i+1);
  sources.push(mari.uid);
  s=act(s,a=>a.type==='activate'&&a.uid===mari.uid&&a.mode==='entryDraw');
  s=act(s,a=>a.type==='chooseGrantTraitDraw'&&a.uid===ally.uid);
  assert.ok(!legalUniversalActions(pack,s).some(a=>a.type==='activate'&&a.uid===mari.uid&&a.mode==='entryDraw'));
 }
 const life=take(s,'EVA-1-025',1);s.players[1].life.unshift(life);
 return {s,ally:ally.uid,sources};
}
function direct(s,ally){
 s=act(s,a=>a.type==='next');
 s=act(s,a=>a.type==='attack'&&a.uid===ally);
 return act(s,a=>a.type==='chooseBlock'&&a.uid===null);
}
function drawChoice(s,mode){
 assert.equal(s.pending?.kind,'effect-may-draw');
 return act(s,a=>a.type==='chooseMayDraw'&&a.mode===mode);
}
for(const modes of [['draw','draw'],['skip','draw'],['draw','skip'],['skip','skip'],['draw','draw','draw']]){
 test('EVA-1-056 '+modes.length+' physical copies: '+modes.join(',')+' before LIFE',()=>{
  let {s,ally,sources}=fixture(modes.length);
  assert.deepEqual(unblockedDrawGrants(s.players[0].front[0]).map(g=>g.sourceUid),sources);
  const hand=s.players[0].hand.length,life=s.players[1].life.length;
  // Verify restoring a match with multiple grants and in-between choices.
  s=JSON.parse(JSON.stringify(s));assertUniversalMatch(pack,s);
  s=direct(s,ally);
  for(const mode of modes){
   assert.equal(s.players[1].life.length,life,'LIFE must not be revealed before the draw choices');
   s=drawChoice(s,mode);
   s=JSON.parse(JSON.stringify(s));assertUniversalMatch(pack,s);
  }
  assert.equal(s.players[0].hand.length,hand+modes.filter(x=>x==='draw').length);
  assert.notEqual(s.pending?.kind,'effect-may-draw');
  assert.equal(s.players[1].life.length,life-1);
 });
}
test('EVA-1-056 stacked grants do not draw when blocked',()=>{
 let {s,ally}=fixture();
 const blocker=seat(s,'EVA-1-056','front',0,1);
 const hand=s.players[0].hand.length,life=s.players[1].life.length;
 s=act(s,a=>a.type==='next');s=act(s,a=>a.type==='attack'&&a.uid===ally);
 s=act(s,a=>a.type==='chooseBlock'&&a.uid===blocker.uid);
 assert.notEqual(s.pending?.kind,'effect-may-draw');
 assert.equal(s.players[0].hand.length,hand);
 assert.equal(s.players[1].life.length,life);
 assertUniversalMatch(pack,s);
});
test('EVA-1-056 rejects duplicated or unearned grants on saved target',()=>{
 const {s,sources}=fixture();
 for(const corrupt of [
  target=>target.unblockedDrawAdditionalGrants.push({...target.unblockedDrawGranted}),
  target=>target.unblockedDrawAdditionalGrants[0].sourceUid='0-forged',
  target=>target.unblockedDrawAdditionalGrants[0].stamp++,
  target=>target.unblockedDrawAdditionalGrants[0].turn++
 ]){
  const copy=structuredClone(s);corrupt(copy.players[0].front[0]);
  assert.throws(()=>assertUniversalMatch(pack,copy),/unblocked.*grant/i);
 }
 const other=structuredClone(s);
 const target=other.players[0].front[0],second=other.players[0].front[1];
 second.unblockedDrawGranted={...target.unblockedDrawGranted,sourceUid:sources[0],stamp:second.fieldEntryStamp};
 assert.throws(()=>assertUniversalMatch(pack,other),/Duplicate entry-turn draw grant source/);
});
test('EVA-1-056 grants expire at the next turn, including the additional grant',()=>{
 let {s,ally}=fixture();
 const initial=s.turn; s=act(s,a=>a.type==='next');
 for(let i=0;i<8&&s.turn===initial;i++)s=act(s,a=>a.type==='next');
 assert.notEqual(s.turn,initial);
 const target=s.players[0].front.find(c=>c?.uid===ally);
 assert.equal(target.unblockedDrawGranted,undefined);
 assert.equal(target.unblockedDrawAdditionalGrants,undefined);
 assertUniversalMatch(pack,s);
});

test('EVA-1-056: grants survive a grantor leaving, without transferring to the replacement',()=>{
 let {s,ally,sources}=fixture();
 seat(s,'EVA-1-054','front',3);
 const replacement=take(s,'EVA-1-054');s.players[0].hand.push(replacement);
 s=act(s,a=>a.type==='play'&&a.uid===replacement.uid&&a.line==='front'&&a.slot===1&&a.replaceUid===sources[0]);
 assert.ok(s.players[0].removed.some(c=>c.uid===sources[0]));
 assert.equal(unblockedDrawGrants(s.players[0].front[0]).length,2);
 assert.equal(unblockedDrawGrants(s.players[0].front[1]).length,0);
 const hand=s.players[0].hand.length;
 s=direct(s,ally);s=drawChoice(s,'draw');s=drawChoice(s,'draw');
 assert.equal(s.players[0].hand.length,hand+2);
 assertUniversalMatch(pack,s);
});
test('EVA-1-056: Raid onto a granted character clears both grants on the buried base',()=>{
 let {s,ally}=fixture();
 seat(s,'EVA-1-040','energy',2);
 const top=take(s,'EVA-1-042');s.players[0].hand.push(top);
 s=act(s,a=>a.type==='raid'&&a.uid===top.uid&&a.baseUid===ally);
 assert.equal(s.players[0].front[0].uid,top.uid);
 const base=s.players[0].front[0].stack[0];
 assert.equal(base.uid,ally);
 assert.equal(unblockedDrawGrants(base).length,0);
 assert.equal(unblockedDrawGrants(s.players[0].front[0]).length,0);
 assertUniversalMatch(pack,s);
});
