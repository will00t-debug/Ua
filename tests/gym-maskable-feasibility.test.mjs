// Round-1 checks for the Gymnasium bridge. Seeds start at 194100, past the
// white-sword research blocks. These tests do not train and do not write weights.
import assert from 'node:assert/strict';
import test from 'node:test';
import {getDeck} from '../dist/universal-v2/white-sword-ai/deck.mjs';
import {matchRules,newComparedMatch} from '../dist/universal-v2/ai-v3/opening.mjs';
import {dispatchUniversalAction,legalUniversalActions} from '../dist/universal-v2/engine.mjs';
import {digest,positionSlice} from '../training/white-sword-nn/loop.mjs';
import {
 ACTION_DIM,ACTION_FAMILIES,PHASES,assertObservationMatches,canonicalAction,encodeAction,
 encodeObservation,legalActionMap,pairIndex,publicShape
} from '../training/gym-maskable/encode.mjs';
import {GymSession,ruleIndex} from '../training/gym-maskable/session.mjs';

const DECK=getDeck('white-sword');
const RULES=matchRules('official');
const RARE=new Set([
 'raid','event','activate','chooseRaidLeave','chooseTopFilteredMany','chooseTopOrder',
 'chooseOutsideRecovery','chooseRestLock','chooseRetireBp','chooseLineMove','chooseLineSlot',
 'chooseRestTwo','chooseSelfFront','chooseApRecovery','chooseTopFiltered'
]);

function fresh(seed,first){
 return newComparedMatch([DECK.pack,DECK.pack],[DECK.counts,DECK.counts],seed,first,RULES);
}
function sameDigest(state){
 return digest(positionSlice(state));
}
function vectorsEqual(left,right){
 assert.equal(left.length,right.length);
 for(let i=0;i<left.length;i++)assert.equal(left[i],right[i]);
}
function coverageIndex(mapped){
 let best=null;
 let bestScore=Infinity;
 for(const [index,action] of mapped.byIndex){
  let rank=50;
  const skip=action.mode==='skip'||action.mode==='decline'||action.mode==='redraw'||
   (action.uid==null&&['chooseLineMove','chooseRetireBp','chooseRestLock','chooseDiscardGate',
    'chooseOutsideRecovery','chooseBlock','chooseApRecovery','chooseTopFilteredMany'].includes(action.type));
  if(skip)rank=36;
  else if(RARE.has(action.type))rank=1;
  else if(action.type==='chooseAttackLife'&&(action.indices||[]).length>1)rank=0;
  else if(action.type==='chooseTrigger'&&action.mode!=='skip')rank=2;
  else if(action.type==='play'&&action.line==='energy')rank=8;
  else if(action.type==='play')rank=10;
  else if(action.type==='attack')rank=16;
  else if(action.type==='next')rank=30;
  else if(action.type==='move')rank=48;
  const score=rank*100000+index;
  if(score<bestScore){bestScore=score;best=index;}
 }
 return best;
}
function assertMapped(state){
 const mapped=legalActionMap(DECK.pack,state);
 const unique=new Set(mapped.legal.map(canonicalAction));
 assert.equal(unique.size,mapped.byIndex.size);
 assert.ok(mapped.legal.length>=1);
 const enabled=new Set(mapped.byIndex.keys());
 for(const action of mapped.legal){
  const index=encodeAction(state,action);
  assert.ok(enabled.has(index));
  assert.equal(canonicalAction(mapped.byIndex.get(index)),canonicalAction(action));
 }
 for(const index of enabled){
  assert.ok(index>=0&&index<ACTION_DIM);
  const action=mapped.byIndex.get(index);
  assert.equal(encodeAction(state,action),index);
 }
 return mapped;
}

test('the same seed and action sequence match the raw engine',()=>{
 const seed=194100;
 const first=0;
 const session=new GymSession();
 session.reset({seed,first,seat:0,policySeed:9,maxSteps:80,debug:true});
 let raw=fresh(seed,first);
 assert.equal(sameDigest(session.state),sameDigest(raw));
 for(let step=0;step<40&&session.state.status==='playing'&&!session.endReason;step++){
  const mapped=assertMapped(session.state);
  const rawLegal=legalUniversalActions(DECK.pack,raw);
  assert.equal(rawLegal.length,mapped.legal.length);
  const index=ruleIndex(mapped);
  const action=mapped.byIndex.get(index);
  const next=dispatchUniversalAction(DECK.pack,raw,action,{actor:mapped.actor});
  session.applyIndex(index);
  assert.equal(session.fault,false,session.error||'');
  assert.equal(sameDigest(session.state),sameDigest(next));
  raw=next;
 }
 assert.equal(session.fault,false,session.error||'');
 assert.ok(session.steps>=40);
});

test('first player and seat are independent',()=>{
 const seed=194101;
 const firstSeat=new GymSession();
 firstSeat.reset({seed,first:0,seat:0,policySeed:3,maxSteps:40});
 assert.equal(firstSeat.actor(),0);
 const firstBit=1+PHASES.length;
 const obsFirst=encodeObservation(DECK.pack,firstSeat.state,0,firstSeat.history,0);
 assert.equal(obsFirst[firstBit],1);
 const second=new GymSession();
 second.reset({seed,first:1,seat:0,policySeed:3,maxSteps:40});
 assert.equal(second.actor(),1);
 second.advance('rule');
 assert.equal(second.fault,false,second.error||'');
 if(second.state.status==='playing'&&!second.endReason){
  assert.equal(second.actor(),0);
  const obsSecond=encodeObservation(DECK.pack,second.state,0,second.history,1);
  assert.equal(obsSecond[1+PHASES.length],0);
 }
 const otherSeat=new GymSession();
 otherSeat.reset({seed,first:0,seat:1,policySeed:3,maxSteps:40});
 otherSeat.advance('rule');
 assert.equal(otherSeat.fault,false,otherSeat.error||'');
 if(otherSeat.state.status==='playing'&&!otherSeat.endReason){
  assert.equal(otherSeat.actor(),1);
  const mine=encodeObservation(DECK.pack,otherSeat.state,1,otherSeat.history,0);
  const seatZero=encodeObservation(DECK.pack,otherSeat.state,0,otherSeat.history,0);
  let differ=false;
  for(let i=0;i<mine.length;i++)if(mine[i]!==seatZero[i])differ=true;
  assert.equal(differ,true);
  assert.equal(mine[1+PHASES.length],0);
 }
});

test('a pending decision can belong to the player who is not active',()=>{
 const session=new GymSession();
 session.reset({seed:194102,first:0,seat:0,policySeed:4,maxSteps:220});
 let raw=fresh(194102,0);
 let crossed=null;
 while(session.state.status==='playing'&&!session.endReason&&session.steps<180){
  const mapped=assertMapped(session.state);
  if(mapped.actor!==session.state.active){
   crossed={actor:mapped.actor,active:session.state.active,kind:session.state.pending?.kind||''};
   const rawLegal=legalUniversalActions(DECK.pack,raw);
   assert.equal(rawLegal.length,mapped.legal.length);
   const index=ruleIndex(mapped);
   const action=mapped.byIndex.get(index);
   const next=dispatchUniversalAction(DECK.pack,raw,action,{actor:mapped.actor});
   session.applyIndex(index);
   assert.equal(session.fault,false,session.error||'');
   assert.equal(sameDigest(session.state),sameDigest(next));
   break;
  }
  const index=ruleIndex(mapped);
  const action=mapped.byIndex.get(index);
  const next=dispatchUniversalAction(DECK.pack,raw,action,{actor:mapped.actor});
  session.applyIndex(index);
  assert.equal(session.fault,false,session.error||'');
  assert.equal(sameDigest(session.state),sameDigest(next));
  raw=next;
 }
 assert.ok(crossed,'expected a block, trigger, or other off-turn decision');
 assert.notEqual(crossed.actor,crossed.active);
});

test('hidden hand, life and deck order do not change the actor observation',()=>{
 const session=new GymSession();
 session.reset({seed:194103,first:0,seat:0,policySeed:5,maxSteps:80});
 while(session.actor()!==0&&session.state.status==='playing'&&!session.endReason)
  session.advance('rule');
 assert.equal(session.fault,false,session.error||'');
 const actor=session.actor();
 const before=encodeObservation(DECK.pack,session.state,actor,session.history,session.first);
 const maskOf=state=>[...legalActionMap(DECK.pack,state).byIndex.keys()].sort((a,b)=>a-b);
 const maskBefore=maskOf(session.state);
 const opp=session.state.players[1-actor];
 let swapped=false;
 for(let i=0;i<opp.deck.length;i++){
  if(opp.hand[0]&&opp.deck[i].cardId!==opp.hand[0].cardId){
   const held=opp.hand[0];
   opp.hand[0]=opp.deck[i];
   opp.deck[i]=held;
   swapped=true;
   break;
  }
 }
 assert.equal(swapped,true);
 const after=encodeObservation(DECK.pack,session.state,actor,session.history,session.first);
 vectorsEqual(before,after);
 const life=opp.life;
 for(let i=0;i<opp.deck.length;i++){
  if(life[0]&&opp.deck[i].cardId!==life[0].cardId){
   const hidden=life[0];
   life[0]=opp.deck[i];
   opp.deck[i]=hidden;
   break;
  }
 }
 const afterLife=encodeObservation(DECK.pack,session.state,actor,session.history,session.first);
 vectorsEqual(before,afterLife);
 assert.deepEqual(maskOf(session.state),maskBefore);
 const mine=session.state.players[actor].hand;
 let own=false;
 for(let i=1;i<mine.length;i++){
  if(mine[0].cardId!==mine[i].cardId){
   const first=mine[0];
   mine[0]=mine[i];
   mine[i]=first;
   own=true;
   break;
  }
 }
 assert.equal(own,true);
 const changed=encodeObservation(DECK.pack,session.state,actor,session.history,session.first);
 let differs=false;
 for(let i=0;i<changed.length;i++)if(changed[i]!==before[i])differs=true;
 assert.equal(differs,true);
});

test('an illegal index is rejected and does not move the match',()=>{
 const session=new GymSession();
 session.reset({seed:194104,first:0,seat:0,policySeed:6,maxSteps:20});
 const before=sameDigest(session.state);
 const mapped=legalActionMap(DECK.pack,session.state);
 let illegal=-1;
 for(let index=0;index<ACTION_DIM;index++)if(!mapped.byIndex.has(index)){illegal=index;break;}
 assert.ok(illegal>=0);
 session.applyIndex(illegal);
 assert.equal(session.endReason,'illegal');
 assert.equal(session.fault,true);
 assert.equal(session.state.winner,null);
 assert.equal(sameDigest(session.state),before);
});

test('two matches keep independent state and policy streams',()=>{
 const left=new GymSession();
 const right=new GymSession();
 left.reset({seed:194105,first:0,seat:0,policySeed:11,maxSteps:30});
 right.reset({seed:194105,first:0,seat:0,policySeed:11,maxSteps:30});
 assert.equal(sameDigest(left.state),sameDigest(right.state));
 const other=new GymSession();
 other.reset({seed:194106,first:0,seat:0,policySeed:11,maxSteps:30});
 assert.notEqual(sameDigest(left.state),sameDigest(other.state));
 const seen=[];
 for(let step=0;step<6;step++){
  const mapped=legalActionMap(DECK.pack,left.state);
  const indexes=[...mapped.byIndex.keys()];
  const index=indexes[Math.floor(left.rng()*indexes.length)];
  seen.push(index);
  left.applyIndex(index);
  right.applyIndex(index);
  assert.equal(sameDigest(left.state),sameDigest(right.state));
 }
 left.reset({seed:194105,first:0,seat:0,policySeed:99,maxSteps:30});
 const again=[];
 for(let step=0;step<6&&left.state.status==='playing'&&!left.endReason;step++){
  const mapped=legalActionMap(DECK.pack,left.state);
  const indexes=[...mapped.byIndex.keys()];
  const index=indexes[Math.floor(left.rng()*indexes.length)];
  again.push(index);
  left.applyIndex(index);
 }
 assert.notDeepEqual(seen,again);
});

test('coverage play maps every legal action that comes up',()=>{
 const seen=new Set();
 const seeds=[194110,194111,194112,194113,194114,194115];
 for(const seed of seeds)for(const first of [0,1]){
  const session=new GymSession();
  session.reset({seed,first,seat:0,policySeed:seed+first,maxSteps:220});
  while(session.state.status==='playing'&&!session.endReason&&session.steps<180){
   const mapped=assertMapped(session.state);
   for(const action of mapped.legal)seen.add(publicShape(action).split(' ')[0]);
   const view=session.view(0);
   assert.equal(view.fault,false);
   assert.equal(Object.hasOwn(view,'uid'),false);
   assert.equal(JSON.stringify(Object.keys(view)).includes('uid'),false);
   const index=coverageIndex(mapped);
   session.applyIndex(index);
   assert.equal(session.fault,false,session.error||'');
   if(session.endReason&&session.endReason!=='normal'&&session.endReason!=='step_cap'&&
    session.endReason!=='repeated_position')
    assert.fail(session.endReason+' '+session.error);
  }
  if(session.endReason==='normal')assert.ok(session.state.winner===0||session.state.winner===1);
  if(session.fault)assert.fail(session.error||session.endReason);
 }
 for(const required of ['play','move','attack','raid','event','activate/restTwoMove','next',
  'chooseBlock','chooseTrigger/color','chooseTrigger/raid','chooseAttackLife','chooseHandLimit',
  'openingMulligan/keep','chooseLineMove','chooseLineSlot','chooseRestTwo',
  'chooseApRecovery','chooseTopFilteredMany','chooseTopOrder','chooseRetireBp','chooseRestLock'])
  assert.ok([...seen].some(shape=>shape.startsWith(required)),'missing '+required+' in '+[...seen].join(','));
});

test('an outside index is the same slot the learner sees',()=>{
 const session=new GymSession();
 session.reset({seed:194116,first:0,seat:0,policySeed:1,maxSteps:20});
 const me=session.state.players[0];
 const first=me.hand[0];
 const second=me.hand.find(card=>card.cardId!==first.cardId);
 assert.ok(second);
 me.hand=me.hand.filter(card=>card!==first&&card!==second);
 me.outside.push(first,second);
 const before=encodeObservation(DECK.pack,session.state,0,session.history,0);
 const held=me.outside[0];
 me.outside[0]=me.outside[1];
 me.outside[1]=held;
 const after=encodeObservation(DECK.pack,session.state,0,session.history,0);
 let differs=false;
 for(let i=0;i<before.length;i++)if(before[i]!==after[i])differs=true;
 assert.equal(differs,true);
 const family=ACTION_FAMILIES.find(item=>item.name==='outside');
 const index=encodeAction(session.state,{type:'chooseOutsideRecovery',uid:me.outside[1].uid});
 assert.equal(index,family.start+1);
});

test('two-card discard keeps both hand slots',()=>{
 const session=new GymSession();
 session.reset({seed:194118,first:0,seat:0,policySeed:1,maxSteps:20});
 const hand=session.state.players[0].hand;
 const family=ACTION_FAMILIES.find(item=>item.name==='discardPair');
 const pair=encodeAction(session.state,{type:'chooseDiscardGate',uids:[hand[0].uid,hand[2].uid]});
 const flipped=encodeAction(session.state,{type:'chooseDiscardGate',uids:[hand[2].uid,hand[0].uid]});
 const other=encodeAction(session.state,{type:'chooseDiscardGate',uids:[hand[0].uid,hand[1].uid]});
 assert.equal(pair,flipped);
 assert.equal(pair,family.start+pairIndex(0,2));
 assert.notEqual(pair,other);
 assert.throws(()=>encodeAction(session.state,{type:'chooseDiscardGate',uids:[hand[0].uid,hand[1].uid,hand[2].uid]}),
  /unmapped-discard-pair/);
});

test('energy line BP follows the live calculator',()=>{
 const session=new GymSession();
 session.reset({seed:194119,first:0,seat:0,policySeed:1,maxSteps:20});
 const card=session.state.players[0].hand.pop();
 session.state.players[0].energy[0]=card;
 const before=encodeObservation(DECK.pack,session.state,0,session.history,0);
 card.buffs=[{bp:1000,untilTurn:session.state.turn}];
 const after=encodeObservation(DECK.pack,session.state,0,session.history,0);
 let differs=false;
 for(let i=0;i<before.length;i++)if(before[i]!==after[i])differs=true;
 assert.equal(differs,true);
});

test('a truncated opponent turn stays in the learner view',()=>{
 const session=new GymSession();
 session.reset({seed:194117,first:1,seat:0,policySeed:3,maxSteps:1});
 assert.equal(session.actor(),1);
 session.advance('rule');
 assert.equal(session.endReason,'step_cap');
 const view=session.view(1);
 assert.equal(view.fault,false);
 assert.equal(view.actor,null);
 const expected=encodeObservation(DECK.pack,session.state,0,session.history,1);
 const obs=new Float32Array(Buffer.from(view.obs,'base64').buffer);
 assert.equal(obs.length,expected.length);
 for(let i=0;i<obs.length;i++)assert.equal(obs[i],expected[i]);
 const mask=Buffer.from(view.mask,'base64');
 assert.equal([...mask].every(bit=>bit===0),true);
 const opp=session.state.players[1];
 const held=opp.hand[0];
 opp.hand[0]=opp.deck[0];
 opp.deck[0]=held;
 const hidden=encodeObservation(DECK.pack,session.state,0,session.history,1);
 for(let i=0;i<hidden.length;i++)assert.equal(hidden[i],expected[i]);
});

test('the other seat keeps its own hand and misses the learner hidden hand',()=>{
 const session=new GymSession();
 session.reset({seed:194129,first:1,seat:0,policySeed:4,maxSteps:40});
 assert.equal(session.actor(),1);
 const before=encodeObservation(DECK.pack,session.state,1,session.history,session.first);
 const learner=session.state.players[0];
 let swapped=false;
 for(let i=0;i<learner.deck.length;i++){
  if(learner.hand[0]&&learner.deck[i].cardId!==learner.hand[0].cardId){
   const held=learner.hand[0];
   learner.hand[0]=learner.deck[i];
   learner.deck[i]=held;
   swapped=true;
   break;
  }
 }
 assert.equal(swapped,true);
 vectorsEqual(before,encodeObservation(DECK.pack,session.state,1,session.history,session.first));
 const own=session.state.players[1].hand;
 let moved=false;
 for(let i=1;i<own.length;i++){
  if(own[0].cardId!==own[i].cardId){
   const first=own[0];
   own[0]=own[i];
   own[i]=first;
   moved=true;
   break;
  }
 }
 assert.equal(moved,true);
 const changed=encodeObservation(DECK.pack,session.state,1,session.history,session.first);
 let differs=false;
 for(let i=0;i<before.length;i++)if(before[i]!==changed[i])differs=true;
 assert.equal(differs,true);
});

test('coverage names printed cards and keeps private ids out',()=>{
 const session=new GymSession();
 session.reset({seed:194132,first:0,seat:0,policySeed:5,maxSteps:40,coverage:true});
 assert.equal(session.actor(),0);
 const mapped=session.mapLegal();
 const note=session.noteCoverage(mapped);
 assert.equal(typeof note.window,'boolean');
 assert.equal(note.phase.length>0,true);
 assert.equal(typeof note.raid.seen,'number');
 assert.equal(typeof note.event.seen,'number');
 const text=JSON.stringify(note);
 assert.equal(text.includes('uid'),false);
 assert.equal(/"(?:0|1)-\d+"/.test(text),false);
 const index=ruleIndex(mapped);
 session.learner(index);
 assert.equal(session.learnerCoverage.phase,note.phase);
});

test('live energy, AP, phase and board cards match the observation',()=>{
 let sawPlay=false;
 let sawSplit=false;
 let sawDrop=false;
 for(let seed=194150;seed<194158&&!(sawPlay&&sawSplit&&sawDrop);seed++){
  const session=new GymSession();
  session.reset({seed,first:0,seat:0,policySeed:3,maxSteps:400,trace:true});
  let kept=null;
  for(let step=0;step<240&&session.state.status==='playing'&&!session.endReason;step++){
   const actor=session.actor();
   const mapped=session.mapLegal();
   assertMapped(session.state);
   const before=assertObservationMatches(DECK.pack,session.state,actor,session.history,session.first);
   if(!sawSplit&&before.green>0&&mapped.byIndex.size>1){
    const extra=[...mapped.byIndex.entries()].find(([,action])=>action.type==='extraDraw');
    if(extra){
     session.applyIndex(extra[0]);
     const now=session.actor();
     if(now==null||session.endReason)break;
     const after=assertObservationMatches(DECK.pack,session.state,now,session.history,session.first);
     assert.equal(after.green,before.green);
     assert.ok(after.ap<before.ap);
     sawSplit=true;
     continue;
    }
   }
   const energyPlay=generatorEnergyIndex(session.state,mapped);
   if(energyPlay!=null){
    const action=mapped.byIndex.get(energyPlay);
    const card=session.state.players[actor].hand.find(item=>item.uid===action.uid);
    session.applyIndex(energyPlay);
    const now=session.actor();
    if(now!=null&&!session.endReason){
     const seen=assertObservationMatches(DECK.pack,session.state,now,session.history,session.first);
     assert.ok(seen.green>before.green);
     kept={id:card.cardId,owner:actor};
     sawPlay=true;
    }
    continue;
   }
   if(kept&&actor===kept.owner&&before.green>0){
    const move=[...mapped.byIndex.entries()].find(([,action])=>{
     if(action.type!=='move')return false;
     const card=session.state.players[actor].energy.find(item=>item?.uid===action.uid);
     return card?.cardId===kept.id;
    });
    if(move){
     session.applyIndex(move[0]);
     const now=session.actor();
     if(now!=null&&!session.endReason){
      const seen=assertObservationMatches(DECK.pack,session.state,now,session.history,session.first);
      assert.ok(seen.green<before.green);
      sawDrop=true;
      kept=null;
     }
     continue;
    }
   }
   session.applyIndex(ruleIndex(mapped));
  }
 }
 assert.equal(sawPlay,true);
 assert.equal(sawSplit,true);
 assert.equal(sawDrop,true);
});

test('bridge restore resumes the consumed mulberry32 stream and random legal choices',()=>{
 const session=new GymSession();
 const policySeed=0xC0FFEE;
 session.reset({
  seed:194211,first:0,seat:0,policySeed,maxSteps:600,debug:true,entity:true,entityVersion:3
 });
 assert.notEqual(policySeed,0);
 for(let i=0;i<5;i++)session.rng();
 const snapshot=session.capture();
 assert.notEqual(snapshot.policyRng,0);
 assert.notEqual(snapshot.policyRng,policySeed);
 const drawn=[];
 for(let i=0;i<8;i++)drawn.push(session.rng());
 assert.notEqual(drawn[0],drawn[1]);
 session.restore(snapshot);
 const once=[];
 for(let i=0;i<8;i++)once.push(session.rng());
 assert.deepEqual(once,drawn);
 session.restore(snapshot);
 const twice=[];
 for(let i=0;i<8;i++)twice.push(session.rng());
 assert.deepEqual(twice,drawn);
 session.restore(snapshot);
 const mapped=session.mapLegal();
 assert.ok(mapped.byIndex.size>1);
 const choices=[];
 for(let i=0;i<16;i++)choices.push(session.choose('random',mapped));
 assert.equal(choices.every(index=>mapped.byIndex.has(index)),true);
 assert.ok(new Set(choices).size>1);
 session.restore(snapshot);
 const choicesOnce=[];
 for(let i=0;i<16;i++)choicesOnce.push(session.choose('random',mapped));
 assert.deepEqual(choicesOnce,choices);
 session.restore(snapshot);
 const choicesTwice=[];
 for(let i=0;i<16;i++)choicesTwice.push(session.choose('random',mapped));
 assert.deepEqual(choicesTwice,choices);
});

function generatorEnergyIndex(state,mapped){
 const actor=state.pending?.player??state.active;
 for(const [index,action] of mapped.byIndex){
  if(action.type!=='play'||action.line!=='energy'||action.from)continue;
  const card=state.players[actor].hand.find(item=>item?.uid===action.uid);
  const printed=DECK.pack.cards[card?.cardId];
  if(printed&&printed.gen>0&&(printed.energy||0)===0)return index;
 }
 return null;
}
