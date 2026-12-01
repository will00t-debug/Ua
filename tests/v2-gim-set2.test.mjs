import test from 'node:test';
import assert from 'node:assert/strict';
import {gim2Catalog,GIM2_BOOSTER_RARITIES,GIM2_RAID_FRAME_NUMBERS} from '../dist/gim/set2/catalog.mjs';
import {gimSharedProgram} from '../dist/universal-v2/gim/programs.mjs';
import {createGimStagingPack,GIM_STAGING_IDS} from '../dist/universal-v2/gim-staging-pack.mjs';
import {TITLES} from '../dist/title-registry.mjs';
import {newUniversalMatch,legalUniversalActions,dispatchUniversalAction,
 assertUniversalMatch,universalPrivateChoices,universalPublicView,
 universalAttackDamage} from '../dist/universal-v2/engine.mjs';
import {raidBoxListed} from '../dist/universal-v2/raid-box.mjs';

const pack=createGimStagingPack();
const id=n=>'GIM-2-'+String(n).padStart(3,'0');
// Prints that already match a shared op. Raid frames and unmatched sentences stay out.
const READY=[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,36,37,38,39,40,41,42,43,44,45,46,47,48,49,50,51,52,53,54,55,56,57,58,59,60,61,62,63,64,65,66,67,68,69,70]
 .map(id);

test('Vol.2 catalog keeps the official 70 identities and 13 action-point cards',()=>{
 const catalog=gim2Catalog();
 const rarity={};
 for(const card of catalog.deck)rarity[card.rarity]=(rarity[card.rarity]||0)+1;
 assert.deepEqual(rarity,GIM2_BOOSTER_RARITIES);
 assert.equal(catalog.deck.length,70);
 assert.equal(catalog.ap.length,13);
 const colors={};
 for(const card of catalog.deck)colors[card.color]=(colors[card.color]||0)+1;
 assert.deepEqual(colors,{yellow:42,blue:14,red:14});
 const title=TITLES.find(row=>row.id==='gim');
 assert.equal(title.cards.length,150);
 assert.equal(title.playable,true);
 for(const card of catalog.cards){
  assert.equal(card.battleReady,false);
  assert.equal(card.confirmedTc,false);
  assert.equal(Array.isArray(card.officialFaqIds),true);
 }
 const neo=catalog.byId.get('GIM-2-001');
 assert.equal(neo.energy,0);
 assert.equal(neo.gen,1);
 assert.equal(neo.genMark,'+');
 const frames=catalog.deck.filter(card=>card.raidFrame).map(card=>card.id);
 assert.deepEqual(frames,GIM2_RAID_FRAME_NUMBERS.map(id));
 const kiyoka=catalog.byId.get('GIM-2-060');
 assert.equal(kiyoka.raidFrame.wholeInside,false);
 assert.match(kiyoka.effectJa,/【ステップ】/);
 assert.notEqual(kiyoka.raidFrame.outside,'');
 assert.equal(kiyoka.raidFrame.inside.includes('ステップ'),false);
});

test('only an exact Vol.2 shared print enters the battle pack',()=>{
 assert.deepEqual(GIM_STAGING_IDS.filter(cardId=>cardId.startsWith('GIM-2-')),READY);
 for(const card of gim2Catalog().deck){
  const program=gimSharedProgram(card);
  const ready=READY.includes(card.id);
  assert.equal(program.ready,ready,card.id);
  if(!ready)assert.equal(program.reason,'pending-shared-program');
  if(ready)assert.equal(pack.cards[card.id].name,card.nameJa);
 }
 const slash=pack.cards[id(21)];
 assert.deepEqual(slash.traitComponents,['1年生','Begrazia']);
 assert.equal(pack.cards[id(6)].traitComponents,undefined);
 assert.deepEqual(pack.cards[id(27)].traitComponents,['1年生','Re;IRIS']);
 assert.equal(pack.cards[id(1)].color,'yellow');
 assert.equal(pack.cards[id(1)].mainAbility.extraEnergy,1);
 assert.equal(pack.cards[id(1)].mainAbility.op,'restSelfGainEnergyRetireEndMain');
 assert.equal(pack.cards[id(58)].triggerEffect.op,'retireOppFrontUnderBp');
 assert.equal(pack.cards[id(7)].step,true);
 assert.equal(pack.cards[id(17)].impactNull,true);
 for(const number of GIM2_RAID_FRAME_NUMBERS)assert.equal(pack.cards[id(number)].raidName,pack.cards[id(number)].name);
 assert.equal(raidBoxListed('GIM-2-060','step'),false);
 assert.equal(raidBoxListed('GIM-2-060','onPlay'),true);
 assert.equal(raidBoxListed('GIM-2-060','ownTurnBp'),true);
 assert.equal(pack.cards[id(60)].step,true);
 assert.equal(pack.cards['GIM-2-999'],undefined);
 const changed={...gim2Catalog().byId.get('GIM-2-001'),effectJa:'この文は印刷と違う。'};
 assert.equal(gimSharedProgram(changed).ready,false);
});

function deckOf(extra={}){
 const counts={...extra};
 let total=Object.values(counts).reduce((n,v)=>n+v,0);
 const caps={final:0,color:0,special:0};
 for(const [cardId,num] of Object.entries(counts)){
  const trigger=pack.cards[cardId].trigger;
  if(Object.prototype.hasOwnProperty.call(caps,trigger))caps[trigger]+=num;
 }
 for(const card of Object.values(pack.cards)){
  if(total>=50)break;
  const trigger=card.trigger;
  const capped=Object.prototype.hasOwnProperty.call(caps,trigger);
  if(capped&&caps[trigger]>=4)continue;
  const have=counts[card.id]||0;
  const room=Math.min(4-have,50-total,capped?4-caps[trigger]:4);
  if(room<=0)continue;
  counts[card.id]=have+room;
  total+=room;
  if(capped)caps[trigger]+=room;
 }
 return counts;
}
function take(s,player,cardId){
 for(const zone of ['hand','deck','life','outside']){
  const pile=s.players[player][zone];
  const index=pile.findIndex(c=>c.cardId===cardId);
  if(index>=0)return pile.splice(index,1)[0];
 }
 throw Error('Missing '+cardId);
}
function reach(counts,seed){
 let s=newUniversalMatch(pack,{decks:[counts,counts],first:0,seed});
 for(let i=0;i<8&&s.phase!=='main';i++){
  if(s.pending)throw Error('Unexpected pending '+s.pending.kind);
  s=dispatchUniversalAction(pack,s,{type:'next'});
 }
 assert.equal(s.phase,'main');
 for(const side of s.players)for(const ap of side.apCards){ap.inPlay=true;ap.ready=true;}
 return s;
}
function seat(s,player,cardId,line,slot){
 const card=take(s,player,cardId);
 card.ready=true;
 card.fieldEntryStamp=s.nextFieldEntryStamp++;
 card.entryTurn=s.turn;
 s.players[player][line][slot]=card;
 return card;
}
function act(s,pred){
 const found=legalUniversalActions(pack,s).find(pred);
 assert.ok(found,JSON.stringify(s.pending||s.phase));
 return dispatchUniversalAction(pack,s,found);
}
function play(s,cardId,line){
 const card=take(s,0,cardId);
 s.players[0].hand.push(card);
 return act(s,a=>(a.type==='play'||a.type==='event')&&a.uid===card.uid&&(!line||a.line===line)&&
  (a.type!=='play'||s.players[0][a.line][a.slot]==null));
}

test('the three-card look shows every card and puts at most one outside',()=>{
 const counts=deckOf({[id('059')]:4,[id('001')]:4,[id('022')]:4,[id('063')]:4});
 let s=reach(counts,59);
 seat(s,0,id('063'),'energy',0);
 const played=take(s,0,id('059'));
 const top=take(s,0,id('022'));
 const mid=take(s,0,id('001'));
 const end=take(s,0,id('059'));
 s.players[0].deck.unshift(top,mid,end);
 s.players[0].hand.push(played);
 s=act(s,a=>a.type==='play'&&a.uid===played.uid&&a.line==='front'&&s.players[0].front[a.slot]==null);
 assert.equal(s.pending?.kind,'effect-top-inspect-many');
 const own=universalPrivateChoices(pack,s,0);
 assert.deepEqual(own.inspected.map(card=>card.uid),[top.uid,mid.uid,end.uid]);
 assert.equal(universalPrivateChoices(pack,s,1),null);
 assert.equal(JSON.stringify(universalPublicView(pack,s,1)).includes(mid.uid),false);
 const choices=legalUniversalActions(pack,s);
 assert.equal(choices.some(a=>a.uid===null),true);
 assert.deepEqual(choices.filter(a=>a.uid).map(a=>a.uid).sort(),[top.uid,mid.uid,end.uid].sort());
 s=dispatchUniversalAction(pack,s,{type:'chooseInspectedOutside',uid:mid.uid});
 assert.equal(s.pending?.kind,'effect-top-order');
 while(s.pending?.kind==='effect-top-order'){
  s=dispatchUniversalAction(pack,s,legalUniversalActions(pack,s)[0]);
 }
 assert.equal(s.pending,null);
 assert.equal(s.players[0].outside.some(card=>card.uid===mid.uid),true);
 assert.equal(s.players[0].deck.slice(0,2).map(card=>card.uid).includes(top.uid),true);
 assert.equal(s.players[0].deck.slice(0,2).map(card=>card.uid).includes(end.uid),true);
 assert.equal(assertUniversalMatch(pack,s),true);
});

test('paying one hand card raises this character for the turn',()=>{
 const counts=deckOf({[id('061')]:4,[id('063')]:4});
 let s=reach(counts,61);
 const paid=take(s,0,id('063'));
 const source=take(s,0,id('061'));
 source.ready=true;
 source.fieldEntryStamp=s.nextFieldEntryStamp++;
 source.entryTurn=s.turn;
 s.players[0].front[0]=source;
 const held=s.players[0].hand.splice(0);
 s.players[0].outside.push(...held,paid);
 assert.equal(legalUniversalActions(pack,s).some(a=>a.mode==='gimPayHandBuff'),false);
 s.players[0].hand.push(...s.players[0].outside.splice(-(held.length+1)));
 s=act(s,a=>a.type==='activate'&&a.uid===source.uid&&a.mode==='gimPayHandBuff'&&a.discardUid===paid.uid);
 assert.equal(s.pending,null);
 assert.equal(s.players[0].outside.some(card=>card.uid===paid.uid),true);
 const landed=s.players[0].front.find(card=>card?.uid===source.uid);
 assert.equal(landed.buffs.some(buff=>buff.bp===1500&&buff.untilTurn===s.turn),true);
 assert.equal(legalUniversalActions(pack,s).some(a=>a.mode==='gimPayHandBuff'),false);
 assert.equal(assertUniversalMatch(pack,s),true);
});

test('an arranged look shows every card and keeps the rest outside',()=>{
 const counts=deckOf({[id('018')]:4,[id('001')]:4});
 let s=reach(counts,18);
 seat(s,0,id('001'),'energy',0);
 seat(s,0,id('001'),'energy',1);
 const played=take(s,0,id('018'));
 const top=take(s,0,id('001'));
 const end=take(s,0,id('018'));
 s.players[0].deck.unshift(top,end);
 s.players[0].hand.push(played);
 s=act(s,a=>a.type==='play'&&a.uid===played.uid&&a.line==='energy'&&s.players[0].energy[a.slot]==null);
 assert.equal(s.pending?.kind,'effect-gim-finish');
 const own=universalPrivateChoices(pack,s,0);
 assert.deepEqual(own.inspected.map(card=>card.uid),[top.uid,end.uid]);
 assert.equal(universalPrivateChoices(pack,s,1),null);
 assert.equal(JSON.stringify(universalPublicView(pack,s,1)).includes(end.uid),false);
 s=dispatchUniversalAction(pack,s,{type:'chooseGim',mode:'top',uid:top.uid});
 s=dispatchUniversalAction(pack,s,{type:'chooseGim',mode:'done',uid:null});
 assert.equal(s.players[0].deck[0].uid,top.uid);
 assert.equal(s.players[0].outside.some(card=>card.uid===end.uid),true);
 assert.equal(assertUniversalMatch(pack,s),true);
});

test('a line shift removes a full line and an ordinary raid print keeps its outside step',()=>{
 const counts=deckOf({[id('002')]:4,[id('001')]:4,[id('060')]:4,[id('063')]:4});
 let s=reach(counts,2);
 const watcher=seat(s,0,id('002'),'energy',0);
 for(let slot=1;slot<4;slot++)seat(s,0,id('063'),'energy',slot);
 for(let slot=0;slot<3;slot++)seat(s,0,id('001'),'front',slot);
 const kiyoka=take(s,0,id('060'));
 s.players[0].hand.push(kiyoka);
 s=act(s,a=>a.type==='play'&&a.uid===kiyoka.uid&&a.line==='front'&&a.slot===3);
 assert.equal(s.pending?.mode,'shift');
 assert.equal(legalUniversalActions(pack,s).some(a=>typeof a.replaceUid==='string'),true);
 s=dispatchUniversalAction(pack,s,{type:'chooseGim',mode:'skip',uid:null});
 assert.equal(s.players[0].energy.some(card=>card?.uid===watcher.uid),true);
 const landed=s.players[0].front.find(card=>card?.uid===kiyoka.uid);
 assert.notEqual(universalAttackDamage(pack,s,landed),2);
 s.phase='move';
 assert.equal(legalUniversalActions(pack,s).some(a=>a.type==='step'&&a.uid===kiyoka.uid),true);
 s.pending={kind:'effect-gim-finish',player:0,sourceUid:watcher.uid,op:'gim2Arrange',mode:'arrange',uids:['forged']};
 assert.throws(()=>legalUniversalActions(pack,s),/Forged Gakuen Idolmaster window/);
});

test('a mandatory retirement with no target does not spend AP',()=>{
 const counts=deckOf({[id('038')]:1,[id('001')]:4});
 let s=reach(counts,38);
 for(let slot=0;slot<4;slot++)seat(s,0,id('001'),'energy',slot);
 const event=take(s,0,id('038'));
 s.players[0].hand.push(event);
 assert.equal(legalUniversalActions(pack,s).some(a=>a.type==='event'&&a.uid===event.uid),false);
 assert.equal(s.players[0].apCards.every(card=>card.ready),true);
 assert.equal(assertUniversalMatch(pack,s),true);
});
