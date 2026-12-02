import test from 'node:test';
import assert from 'node:assert/strict';
import {createBleachV2Pack} from '../dist/universal-v2/bleach-pack.mjs';
import {UNIVERSAL_V2_VERSION,newUniversalMatch,legalUniversalActions,dispatchUniversalAction,
 assertUniversalMatch,freezeUniversalMatch} from '../dist/universal-v2/engine.mjs';
import {summarizeDesignatedDecks,designatedPlayableCounts}
 from '../dist/universal-v2/bleach-designated-decks.mjs';
import {GymSession} from '../training/gym-maskable/session.mjs';

const pack=createBleachV2Pack(),packs=[pack,pack];
const white=summarizeDesignatedDecks(id=>!!pack.cards[id]).find(r=>r.key==='white-sword');
const counts=designatedPlayableCounts(white);

function take(s,p,id){
 for(const zone of ['hand','deck','life','outside']){
  const list=s.players[p][zone],i=list.findIndex(c=>c.cardId===id);
  if(i>=0)return list.splice(i,1)[0];
 }
 throw Error('Missing '+id);
}
function uids(s){
 const out=[],walk=c=>{out.push(c.uid);for(const x of c.stack||[])walk(x);for(const x of c.under||[])walk(x);};
 for(const p of s.players){
  for(const zone of ['hand','deck','life','lifeRevealed','outside','removed'])
   for(const c of p[zone])walk(c);
  for(const c of [...p.front,...p.energy])if(c)walk(c);
 }
 return out.sort();
}
function actorOf(s){return s.pending?.player??s.active;}
function play(s,pred){
 const action=legalUniversalActions(packs,s).find(pred);
 assert.ok(action,'missing legal action');
 const next=dispatchUniversalAction(packs,s,action,{actor:actorOf(s)});
 assert.deepEqual(uids(next),uids(s));
 assert.equal(assertUniversalMatch(packs,next),true);
 return next;
}
function phase(s,target){
 for(let i=0;i<8&&s.phase!==target;i++)s=play(s,a=>a.type==='next');
 assert.equal(s.phase,target);return s;
}
function sit(s,card,ready=true){
 card.ready=ready;card.fieldEntryStamp=s.nextFieldEntryStamp++;return card;
}
function place(s,p,id,line,slot,ready=true){
 const card=sit(s,take(s,p,id),ready);
 s.players[p][line][slot]=card;return card;
}
function hold(s,p,id){
 const card=take(s,p,id);s.players[p].hand.push(card);return card;
}
function zoneOf(s,player,uid){
 const owner=s.players[player];
 for(const zone of ['hand','deck','life','lifeRevealed','outside','removed'])
  if(owner[zone].some(c=>c.uid===uid))return zone;
 for(const line of ['front','energy'])
  if(owner[line].some(c=>c?.uid===uid))return line;
 return '';
}

// Round 5 match_seed 782088 is not restored. fault-position.json has no cards,
// pending entries, effect queue, or RNG. This is a legal white-sword sequence
// with the same window: two deferred life entries, and choosing the removed
// BLC-1-085 on-play. Official text and Q38 do not require the source to stay
// on the field. Q73 orders the two revealed life cards. A full line is removal.
function removedSourceWindow(){
 let s=phase(newUniversalMatch(packs,{decks:[counts,counts],first:0,seed:9001}),'main');
 place(s,0,'BLC-3-009','energy',0);
 place(s,0,'BLC-3-009','energy',1);
 const base=place(s,0,'BLC-3-008','front',0);
 const ken=hold(s,0,'BLC-2-067');
 s=play(s,a=>a.type==='raid'&&a.uid===ken.uid&&a.baseUid===base.uid);
 const attacker=s.players[0].front[0].uid;
 s=phase(s,'attack');
 place(s,1,'BLC-3-009','energy',0);
 place(s,1,'BLC-3-009','energy',1);
 const host=place(s,1,'BLC-1-083','front',0,false);
 place(s,1,'BLC-1-072','front',1,false);
 place(s,1,'BLC-2-069','front',2,false);
 place(s,1,'BLC-4-066','front',3,false);
 const handCard=hold(s,1,'BLC-4-066');
 const raidLife=take(s,1,'BLC-1-085'),colorLife=take(s,1,'BLC-3-009');
 s.players[1].deck.push(s.players[1].life.shift(),s.players[1].life.shift());
 s.players[1].life.unshift(colorLife,raidLife);
 s=play(s,a=>a.type==='attack'&&a.uid===attacker);
 s=play(s,a=>a.type==='chooseBlock'&&a.uid===null);
 s=play(s,a=>a.type==='chooseLifeOrder'&&a.uid===raidLife.uid);
 s=play(s,a=>a.type==='chooseTrigger'&&a.mode==='raid'&&a.baseUid===host.uid&&
  a.line==='front'&&a.slot===0);
 s=play(s,a=>a.type==='chooseLifeOrder'&&a.uid===colorLife.uid);
 s=play(s,a=>a.type==='chooseTrigger'&&a.mode==='color'&&a.uid===handCard.uid&&
  a.line==='front'&&a.slot===0&&a.replaceUid===raidLife.uid);
 const legal=legalUniversalActions(packs,s);
 assert.equal(s.pending.kind,'life-batch-order');
 assert.deepEqual(legal.map(a=>a.type),['chooseLifeEffect','chooseLifeEffect']);
 assert.equal(zoneOf(s,1,raidLife.uid),'removed');
 const buried=s.pending.entries.find(e=>e.sourceUid===raidLife.uid);
 const other=s.pending.entries.find(e=>e.sourceUid===handCard.uid);
 assert.equal(buried.jobs.some(j=>j.op==='restOppFrontLockActive'),true);
 assert.equal(other.jobs.some(j=>j.op==='discardGate'),true);
 return {s,raidLife,attacker,buried,handCard};
}

test('a legally removed BLC-1-085 still offers its deferred front rest lock',()=>{
 const opened=removedSourceWindow();
 let s=play(opened.s,a=>a.type==='chooseLifeEffect'&&a.key===opened.buried.key);
 assert.equal(s.pending.kind,'effect-rest-lock');
 assert.equal(zoneOf(s,1,opened.raidLife.uid),'removed');
 assert.equal(s.pending.choices.includes(opened.attacker),true);
 s=play(s,a=>a.type==='chooseRestLock'&&a.uid===opened.attacker);
 const attacker=s.players[0].front.find(c=>c?.uid===opened.attacker);
 assert.equal(attacker.ready,false);
 assert.equal(s.continuousStates.some(e=>e.kind==='cannotActive'&&e.targetUid===opened.attacker),true);
 assert.equal(s.pending.kind,'effect-discard-gate');
 assert.equal(UNIVERSAL_V2_VERSION,'ua-v2.0');
});

test('declining the removed BLC-1-085 lock leaves the other life entry',()=>{
 const opened=removedSourceWindow();
 let s=play(opened.s,a=>a.type==='chooseLifeEffect'&&a.key===opened.buried.key);
 s=play(s,a=>a.type==='chooseRestLock'&&a.uid===null);
 assert.equal(s.continuousStates.some(e=>e.kind==='cannotActive'),false);
 assert.equal(s.pending.kind,'effect-discard-gate');
 assert.equal(s.pending.sourceUid,opened.handCard.uid);
});

function replay(state,action){
 const saved=JSON.stringify(freezeUniversalMatch(state));
 const restored=JSON.parse(saved);
 assert.equal(assertUniversalMatch(packs,restored),true);
 assert.deepEqual(legalUniversalActions(packs,restored),legalUniversalActions(packs,state));
 const actor=actorOf(state);
 const left=dispatchUniversalAction(packs,state,action,{actor});
 const right=dispatchUniversalAction(packs,restored,action,{actor});
 assert.equal(assertUniversalMatch(packs,left),true);
 assert.equal(assertUniversalMatch(packs,right),true);
 assert.deepEqual(freezeUniversalMatch(left),freezeUniversalMatch(right));
 return right;
}

test('an opening keep matches after the pre-action state is reloaded',()=>{
 const state=newUniversalMatch(packs,{decks:[counts,counts],first:0,seed:9001,openingMulligan:true});
 const action=legalUniversalActions(packs,state).find(a=>a.type==='openingMulligan'&&a.mode==='keep');
 const next=replay(state,action);
 assert.equal(next.pending.kind,'opening-mulligan');
 assert.equal(next.pending.player,1);
 assert.equal(next.packVersion,'v2-bleach-port-20261015');
 assert.deepEqual(next.packVersions,['v2-bleach-port-20261015','v2-bleach-port-20261015']);
});

test('the removed Hitsugaya choice matches after the pre-action state is reloaded',()=>{
 const opened=removedSourceWindow();
 const action=legalUniversalActions(packs,opened.s).find(a=>a.type==='chooseLifeEffect'&&a.key===opened.buried.key);
 const next=replay(opened.s,action);
 assert.equal(next.pending.kind,'effect-rest-lock');
 assert.equal(next.pending.choices.includes(opened.attacker),true);
 assert.equal(zoneOf(next,1,opened.raidLife.uid),'removed');
 assert.equal(next.version,UNIVERSAL_V2_VERSION);
 assert.equal(next.packVersion,'v2-bleach-port-20261015');
});

test('a fault snapshot is separate from the model observation',()=>{
 const session=new GymSession();
 const opened=session.reset({seed:1,first:0,seat:0,policySeed:2,maxSteps:4,debug:false});
 assert.equal(opened.debug,undefined);
 assert.equal(typeof opened.obs,'string');
 const before=freezeUniversalMatch(session.state);
 session.applyAction({type:'chooseLifeEffect',key:'1-4:entry:1'},session.actor());
 const view=session.view(1);
 assert.equal(view.obs,undefined);
 assert.equal(view.debug.engineVersion,'ua-v2.0');
 assert.equal(view.debug.engineBehavior,'front-rest-lock-any-zone');
 assert.equal(view.debug.packVersion,before.packVersion);
 assert.deepEqual(view.debug.packVersions,before.packVersions);
 assert.equal(typeof view.debug.packVersion,'string');
 assert.equal(view.debug.action.key,'1-4:entry:1');
 assert.equal(view.debug.pending.kind,'opening-mulligan');
 assert.ok(Array.isArray(view.debug.effectQueue));
 assert.equal(typeof view.debug.rng,'number');
 assert.equal(view.debug.rng,before.rng);
 assert.equal(typeof view.debug.policyRng,'number');
 assert.deepEqual(view.debug.before,before);
 const hidden=view.debug.before.players[0].deck[0].uid;
 assert.equal(String(view.obs||'').includes(hidden),false);
});
