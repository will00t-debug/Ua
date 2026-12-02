import test from 'node:test';
import assert from 'node:assert/strict';
import {onlinePendingDisplay} from '../server/domain.mjs';
import {uiActionLabel} from '../dist/universal-v2/preview-actions.mjs';
import {createDgmV2Pack} from '../dist/universal-v2/dgm-pack.mjs';
import {dispatchUniversalAction as dispatch,legalUniversalActions as legal,newUniversalMatch as fresh,
 universalBp,universalImpact,assertUniversalMatch,universalPublicView} from '../dist/universal-v2/engine.mjs';

const pack=createDgmV2Pack(),packs=[pack,pack],id=n=>'DGM-1-'+n;
function fixture(extra=[]){
 const counts={};
 for(const n of extra){const k=id(n);counts[k]=(counts[k]||0)+1;}
 for(const c of Object.values(pack.cards)){
  if(c.id in counts||!['draw','get','active',null].includes(c.trigger)||c.type!=='character')continue;
  const remaining=50-Object.values(counts).reduce((a,b)=>a+b,0);
  if(!remaining)break;
  counts[c.id]=Math.min(4,remaining);
 }
 let s=fresh(packs,{decks:[counts,counts],seed:58123,first:0});
 while(s.phase!=='main')s=dispatch(packs,s,{type:'next'});
 for(const ap of s.players[0].apCards){ap.inPlay=true;ap.ready=true;}
 return s;
}
function take(s,owner,n,to=null){
 const pl=s.players[owner];
 for(const pile of [pl.hand,pl.deck,pl.life,pl.outside]){
  const i=pile.findIndex(c=>c.cardId===id(n));
  if(i>=0){const c=pile.splice(i,1)[0];if(to)pl[to].push(c);return c;}
 }
 throw Error('Missing '+n);
}
function sit(s,owner,n,line){
 const c=take(s,owner,n),pl=s.players[owner];
 c.ready=true;c.entryTurn=0;c.fieldEntryStamp=s.nextFieldEntryStamp++;
 const slot=pl[line].findIndex(x=>!x);assert.ok(slot>=0);pl[line][slot]=c;return c;
}
function act(s,pred){
 const a=legal(packs,s).find(pred);
 assert.ok(a,'Expected legal action; pending='+JSON.stringify(s.pending));
 return dispatch(packs,s,a,{actor:s.pending?.player??s.active});
}
function payEnergy(s,color){
 for(let i=0;i<4;i++)sit(s,0,color==='blue'?'017':'043','energy');
}
function protect(s,n='029'){
 const ward=sit(s,1,'009','front');
 ward.stack=[take(s,1,'006')];
 return sit(s,1,n,'front');
}
const events=['035','037','077','078'];
for(const n of events)test('Q1119 '+n+' cannot charge AP without any mandatory target',()=>{
 const s=fixture([n,'017','017','017','017','043','043','043','043','067','029','006']);
 payEnergy(s,pack.cards[id(n)].color);
 const event=take(s,0,n,'hand');
 assert.equal(legal(packs,s).some(a=>a.type==='event'&&a.uid===event.uid),false);
 assert.throws(()=>dispatch(packs,s,{type:'event',uid:event.uid},{actor:0}),/not currently legal/);
 assert.ok(s.players[0].hand.some(c=>c.uid===event.uid));
 assert.equal(s.players[0].apCards.filter(c=>c.ready).length,3);
 // Positive control: adding an eligible target opens the same event.
 if(n==='037')take(s,0,'006','outside');
 else if(n==='077')take(s,0,'067','outside');
 else sit(s,1,'029','front');
 assert.ok(legal(packs,s).some(a=>a.type==='event'&&a.uid===event.uid));
});
test('Q1119 035/078 reject protected-only targets and respect the printed raised cap',()=>{
 for(const [n,qualifier] of [['035','029'],['078','006']]){
  const s=fixture([n,'017','017','017','017','041','041','041','041','009','006','029']);
  for(let i=0;i<4;i++)sit(s,0,n==='035'?'017':'041','energy');
  const event=take(s,0,n,'hand');
  const target=protect(s);
  assert.equal(legal(packs,s).some(a=>a.type==='event'&&a.uid===event.uid),false);
  sit(s,0,qualifier,'front');
  const next=act(s,a=>a.type==='event'&&a.uid===event.uid);
  assert.equal(next.pending.limit,5000);
  assert.equal(legal(packs,next).some(a=>a.uid===target.uid),false);
  assert.equal(legal(packs,next).filter(a=>a.uid).length,1);
 }
});
for(const n of ['037','038','039','040'])test('Q2438 '+n+' cannot select a protected opponent',()=>{
 let s=fixture([n,'017','017','017','017','011','009','006','007','029']);
 payEnergy(s,'blue');
 sit(s,0,'007','front');sit(s,0,'011','front');
 const event=take(s,0,n,'hand'),target=protect(s);
 s=act(s,a=>a.type==='event'&&a.uid===event.uid);
 if(n==='037')s=act(s,a=>a.mode==='bottom');
 assert.equal(legal(packs,s).some(a=>a.uid===target.uid),false);
});
test('Q2438 005 cannot lower the BP of a protected character',()=>{
 let s=fixture(['005','017','011','007','029','009','006']);
 sit(s,0,'017','energy');sit(s,0,'011','energy');sit(s,0,'007','front');
 sit(s,0,'029','front');const source=sit(s,0,'005','front');
 const target=protect(s);target.buffs=[{bp:2500,untilTurn:s.turn}];
 s=act(s,a=>a.uid===source.uid&&a.mode==='printCrowd');
 assert.equal(legal(packs,s).some(a=>a.uid===target.uid),false);
 assert.ok(legal(packs,s).some(a=>a.uid&&a.uid!==target.uid));
});
test('Q2438 009 has no protected-only bottom target',()=>{
 let s=fixture(['009','009','017','011','004','029','029','006','006']);
 sit(s,0,'017','energy');sit(s,0,'011','energy');sit(s,0,'004','energy');sit(s,0,'029','front');
 const target=protect(s);
 const top=take(s,0,'009','hand'),base=sit(s,0,'006','front');
 s=act(s,a=>a.type==='raid'&&a.uid===top.uid&&a.baseUid===base.uid);
 assert.equal(legal(packs,s).some(a=>a.uid===target.uid&&s.pending),false);
 assert.equal(s.pending,null);
});
test('Q2438 061 cannot retire a protected character',()=>{
 let s=fixture(['061','045','045','057','059','060','009','006','029']);
 sit(s,0,'045','energy');sit(s,0,'045','energy');sit(s,0,'057','energy');
 sit(s,0,'059','front');sit(s,0,'060','front');
 const target=protect(s),source=take(s,0,'061','hand');
 s=act(s,a=>a.type==='play'&&a.uid===source.uid&&a.line==='front');
 assert.equal(legal(packs,s).some(a=>a.uid===target.uid),false);
});
test('Q2438 068 cannot lock the protected target and can lock an unprotected one',()=>{
 let s=fixture(['068','045','045','043','009','006','006','029']);
 sit(s,0,'045','energy');sit(s,0,'045','energy');sit(s,0,'043','energy');
 const target=protect(s),source=sit(s,0,'068','front');source.stack=[take(s,0,'006')];
 while(s.phase!=='attack')s=act(s,a=>a.type==='next');
 s=act(s,a=>a.type==='next');
 assert.equal(legal(packs,s).some(a=>a.uid===target.uid),false);
 const choice=legal(packs,s).find(a=>a.uid);
 assert.ok(choice);
 s=act(s,a=>a.uid===choice.uid);
 assert.ok(s.continuousStates.some(x=>x.kind==='cannotAttack'&&x.targetUid===choice.uid));
});
test('016 source can be in energy or front; each physical card has its own turn limit',()=>{
 for(const line of ['energy','front']){
  let s=fixture(['016','016','029','029']);
  const src=sit(s,0,'016',line),target=sit(s,0,'029','front');
  s=act(s,a=>a.uid===src.uid&&a.mode==='printMoveEnergy');
  s=act(s,a=>a.uid===target.uid);
  s=act(s,a=>a.type==='choosePrintMoveCell');
  assert.ok(s.players[0].energy.some(c=>c?.uid===target.uid));
  sit(s,0,'029','front');
  const other=sit(s,0,'016',line);
  assert.ok(legal(packs,s).some(a=>a.uid===other.uid&&a.mode==='printMoveEnergy'));
  assert.equal(legal(packs,s).some(a=>a.uid===src.uid&&a.mode==='printMoveEnergy'),false);
 }
});
for(const full of [false,true])test('039 moves the opponent target to their own energy '+(full?'with explicit overflow removal':'without overflow'),()=>{
 let s=fixture(['039','017','017','017','017','011','029','002','002','006','007']);
 payEnergy(s,'blue');sit(s,0,'011','front');
 const target=sit(s,1,'029','front');
 if(full)for(const n of ['002','002','006','007'])sit(s,1,n,'energy');
 const source=take(s,0,'039','hand');
 s=act(s,a=>a.type==='event'&&a.uid===source.uid);
 s=act(s,a=>a.uid===target.uid);
 const dest=legal(packs,s).find(a=>a.type==='choosePrintMoreCell');
 assert.ok(dest);
 assert.equal(dest.line,'energy');
 s=dispatch(packs,s,dest,{actor:0});
 assert.ok(s.players[1].energy.some(c=>c?.uid===target.uid));
 assert.equal(s.players[1].front.some(c=>c?.uid===target.uid),false);
 if(full)assert.ok(s.players[1].removed.some(c=>c.uid===dest.replaceUid));
 assertUniversalMatch(packs,s);
});
test('008 + 009 both legal Raid resolution orders preserve queued effects',()=>{
 let s=fixture(['008','009','017','011','004','029','029','002']);
 sit(s,0,'017','energy');sit(s,0,'011','energy');sit(s,0,'004','energy');sit(s,0,'029','front');
 const base=sit(s,0,'008','front'),top=take(s,0,'009','hand');
 const big=sit(s,1,'002','front');big.buffs=[{bp:3000,untilTurn:s.turn}];
 const small=sit(s,1,'029','front');
 s=act(s,a=>a.type==='raid'&&a.uid===top.uid&&a.baseUid===base.uid);
 assert.equal(s.pending.kind,'raid-effect-order');
 for(const mode of ['baseFirst','entryFirst']){
  let next=act(s,a=>a.mode===mode);
  // The other printed effect remains queued while the first has a target choice.
  assert.ok(next.effectQueue.length);
  const forged=structuredClone(next);
  forged.effectQueue[0].op='definitelyNotPrinted';
  assert.throws(()=>assertUniversalMatch(packs,forged));
  const incorrect=structuredClone(next);
  incorrect.effectQueue[0].sourceUid='0-99999';
  assert.throws(()=>assertUniversalMatch(packs,incorrect));
  while(next.pending){
   const a=legal(packs,next).find(a=>a.uid===big.uid||a.uid===small.uid)||
    legal(packs,next).find(a=>a.mode==='skip'||a.uid===null);
   assert.ok(a,JSON.stringify(next.pending));
   next=dispatch(packs,next,a,{actor:next.pending.player});
  }
  assert.equal(universalBp(pack,next,next.players[1].front.find(c=>c?.uid===big.uid)),4500);
  assert.equal(next.players[1].front.some(c=>c?.uid===small.uid),false);
  assert.ok(next.players[1].deck.some(c=>c.uid===small.uid));
 }
});

function putLifeFirst(s,owner,n){
 const pl=s.players[owner];
 for(const pile of [pl.life,pl.hand,pl.deck,pl.outside]){
  const at=pile.findIndex(c=>c.cardId===id(n));
  if(at<0)continue;
  const old=pl.life[0];
  pl.life[0]=pile[at];pile[at]=old;
  return pl.life[0];
 }
 throw Error('Missing LIFE '+n);
}
for(const [trigger,mode] of [['025','draw'],['032','raid'],['032','get'],['032','skip'],['023',null]])test('032 unblocked attack resolves LIFE '+trigger+' '+mode+' before optional reactivation',()=>{
 let s=fixture(['032','032','029','029','017','017','017','017','011','006','025','023','028']);
 const src=sit(s,0,'032','front');src.stack=[take(s,0,'029')];
 sit(s,0,'017','energy');sit(s,0,'011','energy');
 const cost=sit(s,0,'006','front');
 sit(s,1,'029','front');
 for(let i=0;i<4;i++)sit(s,1,'017','energy');
 const life=putLifeFirst(s,1,trigger),lifeCount=s.players[1].life.length,hand=s.players[0].hand.length;
 while(s.phase!=='attack')s=act(s,a=>a.type==='next');
 s=act(s,a=>a.type==='attack'&&a.uid===src.uid);
 s=act(s,a=>a.type==='chooseBlock'&&a.uid===null);
 assert.equal(s.players[1].life.length,lifeCount-1);
 assert.equal(s.players[0].hand.length,hand+1);
 if(mode!==null){
  assert.equal(s.pending.kind,'life-trigger');assert.equal(s.pending.uid,life.uid);
  const shown=universalPublicView(packs,s,0).attackLifeReveals;
  assert.deepEqual(shown,universalPublicView(packs,s,1).attackLifeReveals);
  assert.equal(shown.length,1);assert.equal(shown[0].uid,life.uid);
  assert.equal(shown[0].choice,'pending');
  const invalid=structuredClone(s);
  const job=invalid.effectQueue.find(j=>j.op==='attackEndRestWake');
  assert.ok(job);job.minNames=1;
  assert.throws(()=>assertUniversalMatch(packs,invalid),/Unproven queued attack-end effect/);
  job.minNames=4;job.sourceUid=cost.uid;
  assert.throws(()=>assertUniversalMatch(packs,invalid),/Unproven queued attack-end effect/);
  s=act(s,a=>a.type==='chooseTrigger'&&a.mode===mode);
 }
 assert.equal(s.pending.kind,'effect-print');
 assert.equal(s.pending.step,'end-rest');
 const context=universalPublicView(packs,s,0).attackLifeReveals;
 assert.deepEqual(context,universalPublicView(packs,s,1).attackLifeReveals);
 assert.equal(context.length,1);assert.equal(context[0].uid,life.uid);
 assert.equal(context[0].choice,mode||'none');
 assert.equal(universalPublicView(packs,s,0).openTriggers.length,0);
 s=act(s,a=>a.uid===cost.uid);
 assert.equal(s.players[0].front.find(c=>c?.uid===src.uid).ready,true);
 assert.equal(s.players[0].front.find(c=>c?.uid===cost.uid).ready,false);
 assert.equal(s.players[1].life.length,lifeCount-1);
 assertUniversalMatch(packs,s);
 // Once per turn: the second hit has no second draw or reactivation.
 const nextLife=putLifeFirst(s,1,'028'),secondHand=s.players[0].hand.length;
 const defender=s.players[1].front.find(Boolean);
 if(defender)defender.buffs=[{bp:2000,untilTurn:s.turn}];
 s=act(s,a=>a.type==='attack'&&a.uid===src.uid);
 assert.deepEqual(universalPublicView(packs,s,0).attackLifeReveals,[]);
 if(s.pending?.kind==='block'){
  assert.equal(legal(packs,s).some(a=>a.type==='chooseBlock'&&a.uid===defender.uid),false);
  s=act(s,a=>a.type==='chooseBlock'&&a.uid===null);
 }
 assert.equal(s.players[1].life.length,lifeCount-2);
 assert.ok(s.players[1].outside.some(c=>c.uid===nextLife.uid));
 assert.equal(s.players[0].hand.length,secondHand);
 assert.equal(s.players[0].front.find(c=>c?.uid===src.uid).ready,false);
 assert.equal(s.pending,null);
 assertUniversalMatch(packs,s);
});

test('032 unblocked LIFE still resolves when four different Order names are absent',()=>{
 let s=fixture(['032','029','006','025']);
 const src=sit(s,0,'032','front');src.stack=[take(s,0,'029')];
 const cost=sit(s,0,'006','front');
 sit(s,1,'029','front');
 const life=putLifeFirst(s,1,'025'),count=s.players[1].life.length;
 while(s.phase!=='attack')s=act(s,a=>a.type==='next');
 s=act(s,a=>a.type==='attack'&&a.uid===src.uid);
 s=act(s,a=>a.type==='chooseBlock'&&a.uid===null);
 assert.equal(s.pending.uid,life.uid);
 s=act(s,a=>a.type==='chooseTrigger'&&a.mode==='draw');
 assert.equal(s.players[1].life.length,count-1);
 assert.equal(s.pending,null);
 assert.equal(s.players[0].front.find(c=>c?.uid===src.uid).ready,false);
 assert.equal(s.players[0].front.find(c=>c?.uid===cost.uid).ready,true);
 assertUniversalMatch(packs,s);
});

test('032 waits for the opposing 009 LIFE RAID and both nested effects; the same public card remains visible',()=>{
 let s=fixture(['032','029','029','017','017','011','011','006','008','009','004','002']);
 const src=sit(s,0,'032','front');src.stack=[take(s,0,'029')];
 sit(s,0,'017','energy');sit(s,0,'011','energy');
 const cost=sit(s,0,'006','front');cost.buffs=[{bp:3000,untilTurn:s.turn}];
 const small=sit(s,0,'002','front');
 const base=sit(s,1,'008','front');
 for(const n of ['017','011','004','029'])sit(s,1,n,'energy');
 const life=putLifeFirst(s,1,'009');
 while(s.phase!=='attack')s=act(s,a=>a.type==='next');
 s=act(s,a=>a.type==='attack'&&a.uid===src.uid);
 s=act(s,a=>a.type==='chooseBlock'&&a.uid===null);
 assert.equal(s.pending.kind,'life-trigger');
 s=act(s,a=>a.mode==='raid'&&a.baseUid===base.uid&&a.line==='front');
 assert.equal(s.pending.kind,'raid-effect-order');
 for(const mode of ['baseFirst','entryFirst']){
  let next=act(s,a=>a.mode===mode);
  let decisions=0;
  while(next.pending&&next.pending.step!=='end-rest'){
   assert.ok(decisions++<8);
   const r=universalPublicView(packs,next,0).attackLifeReveals;
   assert.equal(r.length,1);assert.equal(r[0].uid,life.uid);assert.equal(r[0].choice,'raid');
   assert.equal(r[0].targetName,pack.cards[id('008')].name);
   const a=(next.pending.player===1?legal(packs,next).find(a=>a.uid===cost.uid||a.uid===small.uid):null)||
    legal(packs,next).find(a=>a.mode==='skip'||a.uid===null);
   assert.ok(a,JSON.stringify(next.pending));next=dispatch(packs,next,a,{actor:next.pending.player});
  }
  assert.ok(decisions>=2);
  assert.equal(next.pending?.player,0);
  assert.equal(next.pending?.step,'end-rest');
  assert.equal(universalPublicView(packs,next,0).attackLifeReveals[0].cardId,id('009'));
  next=act(next,a=>a.uid===cost.uid);
  assert.equal(next.players[0].front.find(c=>c?.uid===src.uid).ready,true);
 }
});

test('Q2451–Q2456 Allen 047 may Raid from outside after a Nea battle',()=>{
 let s=fixture(['047','047','043','043','043','043','044','044','067','068','029','029']);
 const nea=sit(s,0,'067','front'),base=take(s,0,'043');
 nea.stack=[base];
 nea.raidBaseUid=base.uid;
 const allen=take(s,0,'047','outside');
 for(const n of ['047','043','043','043','044'])take(s,0,n,'outside');
 const block=sit(s,1,'029','front');
 const ap=s.players[0].apCards.filter(c=>c.ready).length;
 while(s.phase!=='attack')s=act(s,a=>a.type==='next');
 s=act(s,a=>a.type==='attack'&&a.uid===nea.uid);
 assert.equal(s.pending.kind,'effect-discard');
 s=act(s,a=>a.uid);
 s=act(s,a=>a.type==='chooseBlock'&&a.uid===block.uid);
 assert.equal(s.pending?.step,'chain');
 assert.equal(onlinePendingDisplay(packs,s,0,null).effectSource.cardId,id('047'));
 const chainAction=legal(packs,s).find(a=>a.type==='choosePrintMore'&&a.mode==='yes');
 assert.match(uiActionLabel(chainAction,{pack:packs,state:s}),/場外突襲/);
 s=act(s,a=>a.type==='choosePrintMore'&&a.mode==='yes');
 const top=s.players[0].front[0];
 assert.equal(top.uid,allen.uid);
 assert.equal(top.stack[0].uid,base.uid);
 assert.equal(top.ready,true);
 assert.equal(universalBp(pack,s,top),5000);
 assert.equal(universalImpact(pack,s,top),1);
 assert.equal(s.players[0].apCards.filter(c=>c.ready).length,ap);
 assert.equal(s.players[0].outside.some(c=>c.uid===allen.uid),false);
 assert.ok(s.players[0].outside.some(c=>c.uid===nea.uid));
 assert.ok(s.zoneMoveEvents.some(e=>e.uid===nea.uid&&e.from==='front'&&e.to==='outside'&&e.sourceUid===allen.uid));
 assertUniversalMatch(packs,s);
});

test('Q2456 Allen after unblocked attack waits for LIFE trigger',()=>{
 let s=fixture(['047','043','043','043','043','044','044','067','068','029']);
 const nea=sit(s,0,'068','front'),base=take(s,0,'043');
 nea.stack=[base];nea.raidBaseUid=base.uid;
 const allen=take(s,0,'047','outside');
 for(const n of ['043','043','043','044','044'])take(s,0,n,'outside');
 // Give opponent a draw-trigger LIFE.
 const life=take(s,1,'043');
 s.players[1].life.unshift(life);
 // Keep exactly the original life count by returning its last card to deck.
 if(s.players[1].life.length>7)s.players[1].deck.push(s.players[1].life.pop());
 while(s.phase!=='attack')s=act(s,a=>a.type==='next');
 s=act(s,a=>a.type==='attack'&&a.uid===nea.uid);
 s=act(s,a=>a.uid);
 s=act(s,a=>a.type==='chooseBlock'&&a.uid===null);
 while(s.pending?.kind==='attack-life-target')s=act(s,a=>a.type==='chooseAttackLifeTarget');
 assert.equal(s.pending?.kind,'life-trigger');
 const queued=s.effectQueue.find(e=>e.op==='chainRaidOffer');
 assert.ok(queued);
 const forged=structuredClone(s);
 forged.effectQueue.find(e=>e.op==='chainRaidOffer').min=5;
 assert.throws(()=>assertUniversalMatch(packs,forged),/Unproven outside chain Raid continuation/);
 s=act(s,a=>a.mode==='activate'||a.mode==='draw'||a.mode==='skip');
 assert.equal(s.pending?.step,'chain');
 s=act(s,a=>a.mode==='yes');
 assert.equal(s.players[0].front[0].uid,allen.uid);
 assertUniversalMatch(packs,s);
});

function raidedNea(s,n,baseNumber){
 const nea=sit(s,0,n,'front'),base=take(s,0,baseNumber);
 nea.stack=[base];nea.raidBaseUid=base.uid;
 return nea;
}
function declareNea(s,nea){
 s=act(s,a=>a.type==='attack'&&a.uid===nea.uid);
 return act(s,a=>a.uid&&s.players[0].hand.some(c=>c.uid===a.uid&&
  pack.cards[c.cardId].name!=='アレン・ウォーカー'));
}
function placeLife(s,n){
 const top=take(s,1,n);
 s.players[1].life.unshift(top);
 if(s.players[1].life.length>7)s.players[1].deck.push(s.players[1].life.pop());
}
function directNea(s,nea){
 s=declareNea(s,nea);
 s=act(s,a=>a.type==='chooseBlock'&&a.uid===null);
 while(s.pending?.kind==='attack-life-target')s=act(s,a=>a.type==='chooseAttackLifeTarget');
 return s;
}
test('Q2451 declining a chain is not activation; only one successful Allen chain per name per turn',()=>{
 let s=fixture(['047','047','043','043','043','043','044','044','045','067','067','068','029','029','029']);
 const attackers=[raidedNea(s,'067','043'),raidedNea(s,'068','043'),raidedNea(s,'067','045')];
 for(const n of ['047','047','043','043','044','044'])take(s,0,n,'outside');
 const walls=[sit(s,1,'029','front'),sit(s,1,'029','front'),sit(s,1,'029','front')];
 while(s.phase!=='attack')s=act(s,a=>a.type==='next');
 for(let i=0;i<3;i++){
  s=declareNea(s,attackers[i]);
  s=act(s,a=>a.type==='chooseBlock'&&a.uid===walls[i].uid);
  if(i===2){assert.equal(s.pending,null);break;}
  assert.equal(s.pending?.step,'chain');
  s=act(s,a=>a.type==='choosePrintMore'&&a.mode===(i===0?'skip':'yes'));
 }
 assert.equal(s.players[0].front.filter(c=>c?.cardId===id('047')).length,1);
 assert.equal(s.players[0].outside.filter(c=>c.cardId===id('047')).length,1);
 assertUniversalMatch(packs,s);
});
test('Q2456 evaluate Allen count and physical source only after the LIFE check',()=>{
 let s=fixture(['047','043','043','043','043','044','044','045','067','078','029']);
 const nea=raidedNea(s,'067','043'),allen=sit(s,0,'047','front');
 for(const n of ['043','043','043','044','044'])take(s,0,n,'outside');
 placeLife(s,'078');
 while(s.phase!=='attack')s=act(s,a=>a.type==='next');
 s=directNea(s,nea);
 assert.equal(s.pending?.kind,'life-trigger');
 s=act(s,a=>a.mode==='special'&&a.uid===allen.uid);
 assert.equal(s.pending?.step,'chain');
 assert.equal(s.pending.sourceUid,allen.uid);
 const forged=structuredClone(s);
 forged.pending.sourceUid=forged.players[0].outside.find(c=>c.cardId===id('043')).uid;
 assert.throws(()=>assertUniversalMatch(packs,forged),/Unproven outside chain Raid choice/);
 s=act(s,a=>a.type==='choosePrintMore'&&a.mode==='yes');
 assert.equal(s.players[0].front[0].uid,allen.uid);
 assertUniversalMatch(packs,s);
});
test('Q2456 do not offer a stale chain if a SPECIAL LIFE trigger retired the attacking Nea',()=>{
 let s=fixture(['047','043','043','043','043','044','044','067','078','029']);
 const nea=raidedNea(s,'067','043');
 for(const n of ['047','043','043','043','044','044'])take(s,0,n,'outside');
 placeLife(s,'078');
 while(s.phase!=='attack')s=act(s,a=>a.type==='next');
 s=directNea(s,nea);
 assert.equal(s.pending?.kind,'life-trigger');
 s=act(s,a=>a.mode==='special'&&a.uid===nea.uid);
 assert.equal(s.pending,null);
 assert.ok(s.players[0].outside.some(c=>c.uid===nea.uid));
 assert.equal(s.players[0].front[0],null);
 assertUniversalMatch(packs,s);
});
for(const mode of ['only-five','not-raided'])test('047 does not offer a chain: '+mode,()=>{
 let s=fixture(['047','043','043','043','043','044','044','067','029']);
 const nea=mode==='not-raided'?sit(s,0,'067','front'):raidedNea(s,'067','043');
 for(const n of ['047','043','043','043','044',...(mode==='not-raided'?['044']:[])])take(s,0,n,'outside');
 const wall=sit(s,1,'029','front');
 while(s.phase!=='attack')s=act(s,a=>a.type==='next');
 s=declareNea(s,nea);
 s=act(s,a=>a.type==='chooseBlock'&&a.uid===wall.uid);
 assert.equal(s.pending,null);
 assert.equal(s.players[0].front[0].uid,nea.uid);
 assertUniversalMatch(packs,s);
});
