// Uma Musume lands through the shared V2 pack. The catalog stays unverified.
// A print enters only when its Japanese text matches a shared program.
// Listed raid-frame text resolves only while that card is a face-up Raid.
import test from 'node:test';
import assert from 'node:assert/strict';
import {dispatchRoom} from '../server/domain.mjs';
import {fieldChoice,inspectedPlacement} from '../dist/universal-v2/field-choice-ui.mjs';
import {updCatalog,UPD_BOOSTER_RARITIES,UPD_RAID_FRAME_IDS} from '../dist/upd/catalog.mjs';
import {updDisplayImage} from '../dist/upd/art.mjs';
import {updSharedProgram} from '../dist/universal-v2/upd/programs.mjs';
import {UPD_STAGING_IDS,createUpdStagingPack} from '../dist/universal-v2/upd-staging-pack.mjs';
import {createUpdBattlePack,officialV2Pack} from '../dist/universal-v2/official-entry.mjs';
import {editorV2Status} from '../dist/v2-editor-compat.mjs';
import {TITLES} from '../dist/title-registry.mjs';
import {umaHandPlacementGroups,makeUmaHandPlacementPicker} from '../dist/universal-v2/uma-hand-placement-ui.mjs';
import {grantContinuousState} from '../dist/universal-v2/continuous-states.mjs';
import {uiActionLabel,V2_PENDING_LABELS} from '../dist/universal-v2/preview-actions.mjs';
import {newUniversalMatch,legalUniversalActions,dispatchUniversalAction,
 assertUniversalMatch,universalBp,universalImpact,universalImpactNull,effectiveRequiredEnergy,effectiveHandRequiredEnergy,
 universalCardEnergy,universalEnergyByColor,universalPrivateChoices,universalPublicView} from '../dist/universal-v2/engine.mjs';

const pack=createUpdStagingPack();

// New effect checks cite the Japanese prints and 2026-12-04 official FAQ:
// https://www.unionarena-tcg.com/jp/faq/list.php?series=UA59BT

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
function act(s,pred,actor=s.active){
 const found=legalUniversalActions(pack,s,actor).find(pred);
 assert.ok(found,JSON.stringify(s.pending||s.phase));
 return dispatchUniversalAction(pack,s,found,{actor});
}
test('Uma Musume catalog keeps the official identities and does not claim battle support',()=>{
 const catalog=updCatalog();
 assert.equal(catalog.booster.length,100);
 assert.equal(catalog.starter.length,13);
 assert.equal(catalog.deck.length,113);
 assert.equal(catalog.ap.length,13);
 assert.equal(catalog.ap.every(card=>card.deckLegal===false&&card.effectJa==='-'),true);
 const rarity={};
 for(const card of catalog.booster)rarity[card.rarity]=(rarity[card.rarity]||0)+1;
 assert.deepEqual(rarity,UPD_BOOSTER_RARITIES);
 const colors={};
 for(const card of catalog.booster)colors[card.color]=(colors[card.color]||0)+1;
 assert.deepEqual(colors,{blue:34,yellow:33,green:33});
 assert.deepEqual(catalog.deck.filter(card=>card.raidFrame).map(card=>card.id),[...UPD_RAID_FRAME_IDS]);
 for(const id of ['UPD-1-060','UPD-1-073','UPD-1-092']){
  assert.equal(catalog.byId.get(id).raidFrame.wholeInside,false);
  assert.ok(catalog.byId.get(id).raidFrame.outside);
 }
 assert.equal(catalog.deck.every(card=>card.battleReady===false&&card.playable===false&&
  card.effectImplemented===false&&card.confirmedTc===false),true);
 const cross=catalog.byId.get('UPD-1-011');
 assert.equal(cross.energy,0);
 assert.equal(cross.raidFrame,null);
 assert.equal(cross.nameJa,'タマモクロス');
 assert.match(updDisplayImage(cross),/^https:\/\/rugiacreation\.com\/ua\/cardlist\/small\/UA59BT_UPD-1-011\.jpg/);
 const discount=catalog.byId.get('UPD-1-040');
 assert.equal(discount.energy,3);
 assert.equal(discount.color,'blue');
 const title=TITLES.find(row=>row.id==='upd');
 assert.equal(title.label,'賽馬娘 Pretty Derby');
 assert.equal(title.playable,true);
 assert.equal(title.cards.length,113);
 const vodka=catalog.byId.get('UPD-1-069');
 assert.equal(vodka.name,'伏特加');
 assert.match(vodka.effect,/大和赤驥/);
 assert.equal(vodka.confirmedTc,false);
 assert.equal(catalog.deck.some(card=>/[\u3040-\u30ff]/.test(card.name)),false);
 assert.equal(title.cards.every(card=>card.battleReady===false&&card.onlineImage),true);
 assert.equal(TITLES.length,23);
});

test('only an exact shared print enters the battle pack',()=>{
 assert.equal(createUpdBattlePack(),officialV2Pack('upd'));
 assert.deepEqual(Object.keys(pack.cards).sort(),[...UPD_STAGING_IDS].sort());
 for(const card of updCatalog().deck){
  const program=updSharedProgram(card);
  assert.equal(program.ready,UPD_STAGING_IDS.includes(card.id));
  if(!program.ready){
   const framed=!!card.raidFrame||(!card.rugiaKnown&&(card.effectJa.includes('【レイド】')||card.trigger==='raid'));
   assert.equal(program.reason,framed?'pending-raid-frame':'pending-shared-program');
  }
 }
 assert.equal(pack.cards['UPD-1-006'].attackEndMassShift.onceName,'オグリキャップ');
 assert.equal(pack.cards['UPD-1-040'].emptyOwnFieldHandEnergyDiscount,3);
 assert.deepEqual(pack.cards['UPD-1-011'].selfLineMoveGrant,{bp:1000,blockAtLeast:4000});
 assert.equal(pack.cards['UPD-1-013'].effects.onPlay[0].op,'mayShiftOwnOnPlay');
 const changed={...updCatalog().byId.get('UPD-1-002'),effectJa:'【登場時】このカードは未収録の効果を持つ。'};
 assert.equal(updSharedProgram(changed).ready,false);
 const counts=deckOf({'UPD-1-002':4});
 assert.equal(editorV2Status('upd',counts,pack).ready,true);
});

test('energy 0 can be played and entering is not a line move',()=>{
 const counts=deckOf({'UPD-1-011':4,'UPD-1-002':4});
 let s=reach(counts,3);
 const cross=take(s,0,'UPD-1-011');
 s.players[0].hand.push(cross);
 s=act(s,a=>a.type==='play'&&a.uid===cross.uid&&a.line==='front');
 const entered=s.players[0].front.find(card=>card?.uid===cross.uid);
 assert.ok(entered);
 assert.equal(entered.blockAtLeastGranted,undefined);
 assert.equal(universalBp(pack,s,entered),1000);
 assert.equal(s.pending,null);
 assert.equal(assertUniversalMatch(pack,s),true);
});

test('a line change grants this turn and a second change stacks',()=>{
 const counts=deckOf({'UPD-1-011':4,'UPD-1-013':4,'UPD-1-002':4,'UPD-1-037':4});
 let s=reach(counts,5);
 const cross=seat(s,0,'UPD-1-011','front',0);
 seat(s,0,'UPD-1-002','energy',0);
 seat(s,0,'UPD-1-002','energy',1);
 seat(s,0,'UPD-1-002','energy',2);
 const shift=take(s,0,'UPD-1-013');
 s.players[0].hand.push(shift);
 s=act(s,a=>a.type==='play'&&a.uid===shift.uid);
 assert.equal(s.pending?.kind,'effect-line-move');
 s=act(s,a=>a.type==='chooseLineMove'&&a.uid===cross.uid);
 assert.equal(s.pending?.kind,'effect-line-slot');
 s=act(s,a=>a.type==='chooseLineSlot'&&a.slot===0);
 const moved=s.players[0].energy.find(card=>card?.uid===cross.uid);
 assert.ok(moved);
 assert.equal(universalBp(pack,s,moved),2000);
 assert.deepEqual(moved.blockAtLeastGranted,{turn:s.turn,stamp:moved.fieldEntryStamp,bp:4000});
 assert.equal(assertUniversalMatch(pack,s),true);
 s.phase='move';
 moved.ready=true;
 s=act(s,a=>a.type==='move'&&a.uid===moved.uid);
 const back=s.players[0].front.find(card=>card?.uid===cross.uid);
 assert.ok(back);
 assert.equal(universalBp(pack,s,back),3000);
 assert.equal(back.blockAtLeastGranted.bp,4000);
 const wall=seat(s,1,'UPD-1-037','front',0);
 const low=seat(s,1,'UPD-1-002','front',1);
 s.phase='attack';
 s=act(s,a=>a.type==='attack'&&a.uid===back.uid);
 assert.equal(s.pending?.kind,'block');
 const blocks=legalUniversalActions(pack,s,1).filter(a=>a.type==='chooseBlock').map(a=>a.uid);
 assert.equal(blocks.includes(wall.uid),false);
 assert.equal(blocks.includes(low.uid),true);
 assert.equal(blocks.includes(null),true);
 const forged=structuredClone(s);
 const victim=forged.players[0].front.find(card=>card?.uid===cross.uid);
 victim.blockAtLeastGranted={turn:forged.turn,stamp:victim.fieldEntryStamp,bp:4000};
 victim.movedThisTurn=null;
 forged.zoneMoveEvents=(forged.zoneMoveEvents||[]).filter(e=>e.uid!==victim.uid);
 assert.throws(()=>assertUniversalMatch(pack,forged));
 s=act(s,a=>a.type==='chooseBlock'&&a.uid===null,1);
 let guard=0;
 while(s.turn===1&&guard++<12){
  if(s.pending)s=dispatchUniversalAction(pack,s,legalUniversalActions(pack,s)[0]);
  else s=dispatchUniversalAction(pack,s,{type:'next'});
 }
 const later=s.players.flatMap(side=>[...side.front,...side.energy]).find(card=>card?.uid===cross.uid);
 if(later){
  assert.equal(later.blockAtLeastGranted,undefined);
  assert.equal(universalBp(pack,s,later),1000);
 }
 assert.equal(assertUniversalMatch(pack,s),true);
});

test('a facedown line change does not earn the move grant',()=>{
 const counts=deckOf({'UPD-1-011':4});
 let s=reach(counts,8);
 const cross=seat(s,0,'UPD-1-011','energy',0);
 cross.faceDown=true;
 s.phase='move';
 assert.ok(legalUniversalActions(pack,s).some(a=>a.type==='move'&&a.uid===cross.uid));
 s=act(s,a=>a.type==='move'&&a.uid===cross.uid);
 const landed=s.players[0].front.find(card=>card?.uid===cross.uid);
 assert.ok(landed);
 assert.equal(landed.blockAtLeastGranted,undefined);
 assert.equal(universalBp(pack,s,landed),1000);
 assert.equal(assertUniversalMatch(pack,s),true);
});

test('an empty field reduces the printed energy by the printed amount',()=>{
 const counts=deckOf({'UPD-1-040':4,'UPD-1-002':4});
 let s=reach(counts,9);
 const card=take(s,0,'UPD-1-040');
 s.players[0].hand.push(card);
 assert.equal(legalUniversalActions(pack,s).some(a=>a.type==='play'&&a.uid===card.uid),true);
 const other=seat(s,0,'UPD-1-002','energy',1);
 other.ready=false;
 assert.equal(legalUniversalActions(pack,s).some(a=>a.type==='play'&&a.uid===card.uid),false);
 assert.equal(assertUniversalMatch(pack,s),true);
});

test('a cheap bounce returns this character when no other legal character exists',()=>{
 const counts=deckOf({'UPD-1-007':4,'UPD-1-013':4});
 let s=reach(counts,12);
 seat(s,0,'UPD-1-013','energy',0);
 const card=take(s,0,'UPD-1-007');
 s.players[0].hand.push(card);
 s=act(s,a=>a.type==='play'&&a.uid===card.uid);
 assert.equal(s.pending,null);
 assert.equal(s.players[0].hand.some(c=>c.uid===card.uid),true);
 assert.equal(s.players[0].front.some(c=>c?.uid===card.uid),false);
 assert.equal(s.players[0].energy.some(c=>c?.uid===card.uid),false);
 assert.equal(assertUniversalMatch(pack,s),true);
});

test('four front characters grant the printed impact',()=>{
 const counts=deckOf({'UPD-1-074':4,'UPD-1-002':4});
 let s=reach(counts,15);
 const mejiro=seat(s,0,'UPD-1-074','front',0);
 assert.equal(universalImpact(pack,s,mejiro),0);
 seat(s,0,'UPD-1-002','front',1);
 seat(s,0,'UPD-1-002','front',2);
 seat(s,0,'UPD-1-002','front',3);
 assert.equal(universalImpact(pack,s,mejiro),1);
 assert.equal(assertUniversalMatch(pack,s),true);
});

const BATCH=['UPD-1-005','UPD-1-042','UPD-1-023','UPD-1-075','UPD-1-055','UPD-1-051','UPD-1-054','UPD-1-009','UPD-1-024','UPD-1-070','UPD-1-093','UPD-1-050','UPD-1-052','UPD-1-113','UPD-1-110','UPD-1-087','UPD-1-031','UPD-1-066','UPD-1-020','UPD-1-001','UPD-1-021','UPD-1-109','UPD-1-095','UPD-1-047','UPD-1-108','UPD-1-034','UPD-1-016','UPD-1-102','UPD-1-091','UPD-1-072'];

test('thirty more whole prints enter and raid frames stay out',()=>{
 for(const id of BATCH)assert.equal(updSharedProgram(updCatalog().byId.get(id)).ready,true);
 assert.equal(BATCH.every(id=>!UPD_RAID_FRAME_IDS.includes(id)),true);
 assert.equal(pack.cards['UPD-1-023'].lineDirectionGrant.toFrontBp,1000);
 assert.equal(pack.cards['UPD-1-051'].mainAbility.op,'moveSelfFromEnergyOnce');
 assert.equal(pack.cards['UPD-1-016'].printedImpact,1);
 assert.equal(pack.cards['UPD-1-102'].readyOnAttackCount,1);
});

function hold(s,player,cardId){
 const card=take(s,player,cardId);
 s.players[player].hand.push(card);
 return card;
}
function onlyHand(s,player,cards){
 const keep=new Set(cards.map(c=>c.uid));
 const hand=s.players[player].hand;
 const rest=hand.filter(c=>!keep.has(c.uid));
 s.players[player].deck.push(...rest);
 s.players[player].hand=cards;
}
function quietAp(s){
 for(const side of s.players)for(const ap of side.apCards)ap.ready=false;
}

test('a line change grants by direction and entry does not',()=>{
 const counts=deckOf({'UPD-1-023':4,'UPD-1-002':4});
 let s=reach(counts,21);
 const horse=seat(s,0,'UPD-1-023','energy',0);
 const stepper=seat(s,0,'UPD-1-023','front',0);
 const before=s.players[0].hand.length;
 s.phase='move';
 s=act(s,a=>a.type==='move'&&a.uid===horse.uid);
 const front=s.players[0].front.find(c=>c?.uid===horse.uid);
 assert.equal(universalBp(pack,s,front),4000);
 assert.equal(s.players[0].hand.length,before);
 s=act(s,a=>a.type==='step'&&a.uid===stepper.uid);
 const back=s.players[0].energy.find(c=>c?.uid===stepper.uid);
 assert.equal(universalBp(pack,s,back),3000);
 assert.equal(s.players[0].hand.length,before+1);
 const fresh=hold(s,0,'UPD-1-023');
 for(let i=0;i<3;i++)seat(s,0,'UPD-1-002','energy',i+1);
 s.phase='main';
 s=act(s,a=>a.type==='play'&&a.uid===fresh.uid&&a.line==='front');
 const entered=s.players[0].front.find(c=>c?.uid===fresh.uid);
 assert.equal(universalBp(pack,s,entered),3000);
 assert.equal(assertUniversalMatch(pack,s),true);
});

test('optional self-retire draws two and declining draws nothing',()=>{
 const counts=deckOf({'UPD-1-055':4});
 let s=reach(counts,22);
 const card=hold(s,0,'UPD-1-055');
 const hand=s.players[0].hand.length;
 s=act(s,a=>a.type==='play'&&a.uid===card.uid);
 assert.equal(s.pending.kind,'effect-retire-self-draw');
 s=act(s,a=>a.mode==='skip');
 assert.equal(s.players[0].hand.length,hand-1);
 assert.equal([...s.players[0].front,...s.players[0].energy].some(c=>c?.uid===card.uid),true);
 const again=hold(s,0,'UPD-1-055');
 const marked=s.players[0].hand.length;
 s=act(s,a=>a.type==='play'&&a.uid===again.uid&&a.line==='energy');
 s=act(s,a=>a.mode==='retire');
 assert.equal(s.players[0].outside.some(c=>c.uid===again.uid),true);
 assert.equal(s.players[0].hand.length,marked-1+2);
 assert.equal(assertUniversalMatch(pack,s),true);
});

test('an energy-line entry places one hand card outside',()=>{
 const counts=deckOf({'UPD-1-009':4,'UPD-1-016':4});
 let s=reach(counts,23);
 const victim=hold(s,0,'UPD-1-016');
 const card=hold(s,0,'UPD-1-009');
 onlyHand(s,0,[card,victim]);
 s=act(s,a=>a.type==='play'&&a.uid===card.uid&&a.line==='front');
 assert.equal(s.pending,null);
 assert.equal(s.players[0].hand.some(c=>c.uid===victim.uid),true);
 const energy=hold(s,0,'UPD-1-009');
 onlyHand(s,0,[energy,victim]);
 const deck=s.players[0].deck.length;
 s=act(s,a=>a.type==='play'&&a.uid===energy.uid&&a.line==='energy');
 assert.equal(s.pending.kind,'effect-discard');
 s=act(s,a=>a.uid===victim.uid);
 assert.equal(s.players[0].outside.some(c=>c.uid===victim.uid),true);
 assert.equal(s.players[0].hand.length,1);
 assert.equal(s.players[0].deck.length,deck-1);
 assert.equal(assertUniversalMatch(pack,s),true);
});

for(const readyAp of [0,3])test('UPD-1-051 energy move requires no AP, does not rest, and sets the block ceiling ('+readyAp+' AP)',()=>{
 const counts=deckOf({'UPD-1-051':4,'UPD-1-036':4,'UPD-1-005':4,'UPD-1-002':4});
 let s=reach(counts,24);
 const card=seat(s,0,'UPD-1-051','energy',0);
 for(const [i,ap] of s.players[0].apCards.entries())ap.ready=i<readyAp;
 const readyBefore=s.players[0].apCards.filter(c=>c.ready).length;
 s=act(s,a=>a.type==='activate'&&a.uid===card.uid&&a.mode==='energyFrontOnce');
 assert.equal(card.ready,true);
 assert.equal(s.players[0].apCards.filter(c=>c.ready).length,readyBefore);
 assert.equal(s.pending.kind,'effect-line-move');
 assert.equal(legalUniversalActions(pack,s).some(a=>a.uid===null),false);
 s=act(s,a=>a.type==='chooseLineMove'&&a.uid===card.uid);
 s=act(s,a=>a.type==='chooseLineSlot'&&a.slot===0);
 assert.equal(s.players[0].front.some(c=>c?.uid===card.uid),true);
 assert.equal(legalUniversalActions(pack,s).some(a=>a.mode==='energyFrontOnce'),false);
 const wall=seat(s,1,'UPD-1-005','front',0);
 const low=seat(s,1,'UPD-1-002','front',1);
 s.phase='attack';
 s=act(s,a=>a.type==='attack'&&a.uid===card.uid);
 const blocks=legalUniversalActions(pack,s,1).filter(a=>a.type==='chooseBlock').map(a=>a.uid);
 assert.equal(blocks.includes(wall.uid),false);
 assert.equal(blocks.includes(low.uid),true);
 assert.equal(assertUniversalMatch(pack,s),true);
});

test('only own-effect hand leaves raise the printed BP',()=>{
 const counts=deckOf({'UPD-1-024':4,'UPD-1-009':4,'UPD-1-002':4});
 let s=reach(counts,25);
 const card=seat(s,0,'UPD-1-024','front',0);
 assert.equal(universalBp(pack,s,card),1500);
 const first=hold(s,0,'UPD-1-002');
 const entry=hold(s,0,'UPD-1-009');
 onlyHand(s,0,[entry,first]);
 s=act(s,a=>a.type==='play'&&a.uid===entry.uid&&a.line==='energy');
 s=act(s,a=>a.uid===first.uid);
 assert.equal(universalBp(pack,s,card),1500);
 const second=hold(s,0,'UPD-1-002');
 const other=hold(s,0,'UPD-1-009');
 onlyHand(s,0,[other,second]);
 s=act(s,a=>a.type==='play'&&a.uid===other.uid&&a.line==='energy'&&a.slot===1);
 s=act(s,a=>a.uid===second.uid);
 assert.equal(universalBp(pack,s,card),3000);
 assert.equal(assertUniversalMatch(pack,s),true);
});

test('a move-phase step does not open the low-BP block lock',()=>{
 const counts=deckOf({'UPD-1-052':4,'UPD-1-036':4,'UPD-1-013':4,'UPD-1-002':4,'UPD-1-005':4,'UPD-1-012':4});
 let s=reach(counts,26);
 const card=seat(s,0,'UPD-1-052','front',0);
 const walker=seat(s,0,'UPD-1-012','front',1);
 for(let i=0;i<3;i++)seat(s,0,'UPD-1-002','energy',i);
 s.phase='move';
 s=act(s,a=>a.type==='step'&&a.uid===walker.uid);
 const low=seat(s,1,'UPD-1-002','front',0);
 s.phase='attack';
 s=act(s,a=>a.type==='attack'&&a.uid===card.uid);
 assert.equal(legalUniversalActions(pack,s,1).some(a=>a.type==='chooseBlock'&&a.uid===low.uid),true);
 s=act(s,a=>a.type==='chooseBlock'&&a.uid===null,1);
 s.phase='main';
 s.pending=null;
 const later=[...s.players[0].front,...s.players[0].energy].find(c=>c?.uid===card.uid);
 const shift=hold(s,0,'UPD-1-013');
 s=act(s,a=>a.type==='play'&&a.uid===shift.uid);
 const mover=s.players[0].front.find(c=>c&&c.uid!==later.uid)||s.players[0].energy.find(c=>c&&c.uid!==later.uid);
 s=act(s,a=>a.type==='chooseLineMove'&&a.uid===mover.uid);
 s=act(s,a=>a.type==='chooseLineSlot');
 s.phase='attack';
 const body=[...s.players[0].front,...s.players[0].energy].find(c=>c?.uid===card.uid);
 body.ready=true;
 const small=s.players[1].front.find(c=>c?.uid===low.uid)||seat(s,1,'UPD-1-002','front',0);
 s=act(s,a=>a.type==='attack'&&a.uid===body.uid);
 assert.equal(legalUniversalActions(pack,s,1).some(a=>a.type==='chooseBlock'&&a.uid===small.uid),false);
 assert.equal(assertUniversalMatch(pack,s),true);
});

test('a named witness may replace the printed front result',()=>{
 const counts=deckOf({'UPD-1-031':4,'UPD-1-011':4,'UPD-1-002':4,'UPD-1-004':4});
 let s=reach(counts,27);
 for(let i=0;i<4;i++)seat(s,0,'UPD-1-011','energy',i);
 const foe=seat(s,1,'UPD-1-004','front',0);
 const event=hold(s,0,'UPD-1-031');
 s=act(s,a=>a.type==='event'&&a.uid===event.uid);
 assert.deepEqual(legalUniversalActions(pack,s).map(a=>a.mode),['base']);
 s=act(s,a=>a.mode==='base');
 s=act(s,a=>a.uid===foe.uid);
 assert.equal(s.players[1].front.find(c=>c?.uid===foe.uid).ready,false);
 const witness=seat(s,0,'UPD-1-002','front',0);
 const second=hold(s,0,'UPD-1-031');
 const other=seat(s,1,'UPD-1-004','front',1);
 s=act(s,a=>a.type==='event'&&a.uid===second.uid);
 assert.deepEqual(legalUniversalActions(pack,s).map(a=>a.mode).sort(),['base','instead']);
 s=act(s,a=>a.mode==='base');
 s=act(s,a=>a.type==='chooseRestBp'&&a.uid===other.uid);
 assert.equal(s.players[1].front.find(c=>c?.uid===other.uid).ready,false);
 assert.equal(s.players[1].front.some(c=>c?.uid===other.uid),true);
 assert.equal(witness.uid.length>0,true);
 assert.equal(assertUniversalMatch(pack,s),true);
});

test('the named witness raises the retirement cap',()=>{
 const counts=deckOf({'UPD-1-109':4,'UPD-1-069':4,'UPD-1-082':4,'UPD-1-005':4});
 let s=reach(counts,28);
 for(let i=0;i<4;i++)seat(s,0,'UPD-1-069','energy',i);
 const wall=seat(s,1,'UPD-1-005','front',0);
 const event=hold(s,0,'UPD-1-109');
 assert.equal(legalUniversalActions(pack,s).some(a=>a.type==='event'&&a.uid===event.uid),false);
 seat(s,0,'UPD-1-082','front',0);
 assert.equal(legalUniversalActions(pack,s).some(a=>a.type==='event'&&a.uid===event.uid),true);
 s=act(s,a=>a.type==='event'&&a.uid===event.uid);
 s=act(s,a=>a.uid===wall.uid);
 assert.equal(s.players[1].outside.some(c=>c.uid===wall.uid),true);
 assert.equal(assertUniversalMatch(pack,s),true);
});

test('the previous hand card draws or reduces AP',()=>{
 const counts=deckOf({'UPD-1-091':4,'UPD-1-069':4,'UPD-1-072':4,'UPD-1-088':4});
 let s=reach(counts,29);
 for(let i=0;i<3;i++)seat(s,0,'UPD-1-069','energy',i);
 const first=hold(s,0,'UPD-1-091');
 onlyHand(s,0,[first]);
 const before=s.players[0].deck.length;
 s=act(s,a=>a.type==='play'&&a.uid===first.uid&&a.line==='front');
 assert.equal(s.players[0].deck.length,before);
 const vodka=hold(s,0,'UPD-1-069');
 const next=hold(s,0,'UPD-1-091');
 onlyHand(s,0,[vodka,next]);
 s=act(s,a=>a.type==='play'&&a.uid===vodka.uid&&a.line==='energy'&&a.slot===3);
 const drawn=s.players[0].deck.length;
 s=act(s,a=>a.type==='play'&&a.uid===next.uid&&a.line==='front'&&a.slot===1);
 assert.equal(s.players[0].deck.length,drawn-1);
 const scarlet=hold(s,0,'UPD-1-088');
 const discount=hold(s,0,'UPD-1-072');
 onlyHand(s,0,[scarlet,discount]);
 for(const ap of s.players[0].apCards)ap.ready=true;
 s=act(s,a=>a.type==='play'&&a.uid===scarlet.uid&&a.line==='front'&&a.slot===2);
 quietAp(s);
 assert.equal(legalUniversalActions(pack,s).some(a=>a.type==='play'&&a.uid===discount.uid),false);
 const rich=hold(s,0,'UPD-1-091');
 onlyHand(s,0,[rich,discount]);
 for(const ap of s.players[0].apCards)ap.ready=true;
 s=act(s,a=>a.type==='play'&&a.uid===rich.uid&&a.line==='front'&&a.slot===3);
 quietAp(s);
 assert.equal(legalUniversalActions(pack,s).some(a=>a.type==='play'&&a.uid===discount.uid),true);
 assert.equal(assertUniversalMatch(pack,s),true);
});

test('exclusive Mejiro field draws when the character retires',()=>{
 const counts=deckOf({'UPD-1-054':4,'UPD-1-057':4,'UPD-1-044':4,'UPD-1-109':4,'UPD-1-069':4});
 let s=reach(counts,30);
 const live=seat(s,1,'UPD-1-054','front',0);
 seat(s,1,'UPD-1-057','energy',0);
 for(let i=0;i<4;i++)seat(s,0,'UPD-1-069','energy',i);
 const deck=s.players[1].deck.length;
 const event=hold(s,0,'UPD-1-109');
 s=act(s,a=>a.type==='event'&&a.uid===event.uid);
 s=act(s,a=>a.uid===live.uid);
 assert.equal(s.players[1].outside.some(c=>c.uid===live.uid),true);
 assert.equal(s.players[1].deck.length,deck-1);
 const other=seat(s,1,'UPD-1-054','front',0);
 const foreign=seat(s,1,'UPD-1-044','front',1);
 const again=hold(s,0,'UPD-1-109');
 const after=s.players[1].deck.length;
 s=act(s,a=>a.type==='event'&&a.uid===again.uid);
 s=act(s,a=>a.uid===other.uid);
 assert.equal(s.players[1].outside.some(c=>c.uid===other.uid),true);
 assert.equal(s.players[1].deck.length,after);
 assert.equal(foreign.cardId,'UPD-1-044');
 assert.equal(assertUniversalMatch(pack,s),true);
});

test('attack phase end may move the energy character and a full front removes',()=>{
 const counts=deckOf({'UPD-1-075':4,'UPD-1-002':4});
 let s=reach(counts,41);
 const horse=seat(s,0,'UPD-1-075','energy',0);
 s.phase='attack';
 s=dispatchUniversalAction(pack,s,{type:'next'});
 assert.equal(s.pending.kind,'effect-line-move');
 s=act(s,a=>a.type==='chooseLineMove'&&a.uid===null);
 assert.equal(s.players[0].energy.some(c=>c?.uid===horse.uid),true);
 s=reach(counts,42);
 const mover=seat(s,0,'UPD-1-075','energy',0);
 const occupied=[];
 for(let i=0;i<4;i++)occupied.push(seat(s,0,'UPD-1-002','front',i));
 s.phase='attack';
 s=dispatchUniversalAction(pack,s,{type:'next'});
 s=act(s,a=>a.type==='chooseLineMove'&&a.uid===mover.uid);
 s=act(s,a=>a.type==='chooseLineSlot'&&a.replaceUid===occupied[0].uid);
 assert.equal(s.players[0].front.some(c=>c?.uid===mover.uid),true);
 assert.equal(s.players[0].removed.some(c=>c.uid===occupied[0].uid),true);
 assert.equal(assertUniversalMatch(pack,s),true);
});

test('a named witness grants impact and opponent-turn BP stays on that turn',()=>{
 const counts=deckOf({'UPD-1-005':4,'UPD-1-011':4,'UPD-1-042':4,'UPD-1-036':4});
 let s=reach(counts,43);
 const oguri=seat(s,0,'UPD-1-005','front',0);
 assert.equal(universalImpact(pack,s,oguri),0);
 const witness=seat(s,0,'UPD-1-011','energy',0);
 assert.equal(universalImpact(pack,s,oguri),1);
 s=reach(counts,44);
 for(let i=0;i<3;i++)seat(s,0,'UPD-1-036','energy',i);
 const wall=seat(s,1,'UPD-1-005','front',0);
 const card=hold(s,0,'UPD-1-042');
 onlyHand(s,0,[card]);
 s=act(s,a=>a.type==='play'&&a.uid===card.uid&&a.line==='front');
 const played=s.players[0].front.find(c=>c?.uid===card.uid);
 assert.equal(universalBp(pack,s,played),2000);
 s=act(s,a=>a.type==='chooseTarget'&&a.uid===wall.uid);
 s.active=1;
 const body=s.players[0].front.find(c=>c?.uid===card.uid);
 const reduced=s.players[1].front.find(c=>c?.uid===wall.uid);
 assert.equal(universalBp(pack,s,body),4000);
 assert.equal(universalBp(pack,s,reduced),3000);
 assert.equal(assertUniversalMatch(pack,s),true);
});

test('an exclusive trait may draw the top or the bottom',()=>{
 const counts=deckOf({'UPD-1-113':4,'UPD-1-036':4,'UPD-1-044':4});
 let s=reach(counts,45);
 for(let i=0;i<3;i++)seat(s,0,'UPD-1-036','energy',i);
 const card=hold(s,0,'UPD-1-113');
 onlyHand(s,0,[card]);
 const bottom=s.players[0].deck.at(-1).cardId;
 s=act(s,a=>a.type==='play'&&a.uid===card.uid&&a.line==='front');
 assert.equal(s.pending.kind,'effect-deck-end');
 assert.equal(legalUniversalActions(pack,s).some(a=>a.mode==='bottom'),true);
 s=act(s,a=>a.type==='chooseDeckEnd'&&a.mode==='bottom');
 assert.equal(s.players[0].hand.some(c=>c.cardId===bottom),true);
 s=reach(counts,46);
 for(let i=0;i<3;i++)seat(s,0,'UPD-1-036','energy',i);
 seat(s,0,'UPD-1-044','front',0);
 const blocked=hold(s,0,'UPD-1-113');
 onlyHand(s,0,[blocked]);
 const deck=s.players[0].deck.length;
 s=act(s,a=>a.type==='play'&&a.uid===blocked.uid&&a.line==='front'&&a.slot===1);
 assert.equal(s.pending,null);
 assert.equal(s.players[0].deck.length,deck);
 assert.equal(assertUniversalMatch(pack,s),true);
});

test('a step shift chooses another stepped character',()=>{
 const counts=deckOf({'UPD-1-110':4,'UPD-1-012':4,'UPD-1-002':4});
 let s=reach(counts,47);
 for(let i=0;i<2;i++)seat(s,0,'UPD-1-002','energy',i);
 const other=seat(s,0,'UPD-1-012','front',0);
 const card=hold(s,0,'UPD-1-110');
 onlyHand(s,0,[card]);
 s=act(s,a=>a.type==='play'&&a.uid===card.uid&&a.line==='energy'&&a.slot===2);
 assert.equal(s.pending.choices.includes(card.uid),false);
 assert.equal(s.pending.choices.includes(other.uid),true);
 s=act(s,a=>a.type==='chooseLineMove'&&a.uid===other.uid);
 s=act(s,a=>a.type==='chooseLineSlot'&&a.slot===3);
 assert.equal(s.players[0].energy.some(c=>c?.uid===other.uid),true);
 assert.equal(assertUniversalMatch(pack,s),true);
});

test('a front source keeps the buff until the next own turn',()=>{
 const counts=deckOf({'UPD-1-087':4,'UPD-1-069':4});
 let s=reach(counts,48);
 for(let i=0;i<3;i++)seat(s,0,'UPD-1-069','energy',i);
 const ally=s.players[0].energy[0];
 const card=hold(s,0,'UPD-1-087');
 onlyHand(s,0,[card]);
 s=act(s,a=>a.type==='play'&&a.uid===card.uid&&a.line==='front');
 s=act(s,a=>a.type==='chooseOwnBuff'&&a.uid===ally.uid);
 const kept=s.players[0].energy.find(c=>c?.uid===ally.uid);
 assert.equal(Number.isInteger(kept.buffs.at(-1).untilOwnTurnStart),true);
 const later=hold(s,0,'UPD-1-087');
 onlyHand(s,0,[later]);
 for(const ap of s.players[0].apCards)ap.ready=true;
 s=act(s,a=>a.type==='play'&&a.uid===later.uid&&a.line==='energy'&&a.slot===3);
 const target=s.players[0].front.find(c=>c?.uid===card.uid);
 s=act(s,a=>a.type==='chooseOwnBuff'&&a.uid===target.uid);
 const short=s.players[0].front.find(c=>c?.uid===card.uid);
 assert.equal(short.buffs.at(-1).untilTurn,s.turn);
 assert.equal(short.buffs.at(-1).untilOwnTurnStart,undefined);
 assert.equal(assertUniversalMatch(pack,s),true);
});

test('a named witness may bounce instead of retiring',()=>{
 const counts=deckOf({'UPD-1-066':4,'UPD-1-036':4,'UPD-1-002':4,'UPD-1-057':4});
 let s=reach(counts,49);
 for(let i=0;i<4;i++)seat(s,0,'UPD-1-036','energy',i);
 const foe=seat(s,1,'UPD-1-002','front',0);
 const event=hold(s,0,'UPD-1-066');
 s=act(s,a=>a.type==='event'&&a.uid===event.uid);
 assert.deepEqual(legalUniversalActions(pack,s).map(a=>a.mode),['base']);
 s=act(s,a=>a.mode==='base');
 s=act(s,a=>a.type==='chooseBounceBp'&&a.uid===foe.uid);
 assert.equal(s.players[1].hand.some(c=>c.uid===foe.uid),true);
 const queen=seat(s,0,'UPD-1-057','front',0);
 const other=seat(s,1,'UPD-1-002','front',0);
 const second=hold(s,0,'UPD-1-066');
 for(const ap of s.players[0].apCards)ap.ready=true;
 s=act(s,a=>a.type==='event'&&a.uid===second.uid);
 assert.deepEqual(legalUniversalActions(pack,s).map(a=>a.mode).sort(),['base','instead']);
 s=act(s,a=>a.mode==='instead');
 s=act(s,a=>a.type==='chooseRetireBp'&&a.uid===other.uid);
 assert.equal(s.players[1].outside.some(c=>c.uid===other.uid),true);
 assert.equal(queen.cardId,'UPD-1-057');
 assert.equal(assertUniversalMatch(pack,s),true);
});

test('three or fewer cards may draw and then pay for two more',()=>{
 const counts=deckOf({'UPD-1-020':4,'UPD-1-002':4});
 let s=reach(counts,50);
 for(let i=0;i<3;i++)seat(s,0,'UPD-1-002','energy',i);
 const card=hold(s,0,'UPD-1-020');
 onlyHand(s,0,[card]);
 const deck=s.players[0].deck.length;
 const ready=s.players[0].apCards.filter(c=>c.ready).length;
 s=act(s,a=>a.type==='play'&&a.uid===card.uid&&a.line==='front');
 assert.equal(s.players[0].deck.length,deck-1);
 assert.equal(s.pending.kind,'effect-pay-draw');
 s=act(s,a=>a.type==='choosePayDraw'&&a.mode==='skip');
 assert.equal(s.players[0].apCards.filter(c=>c.ready).length,ready-1);
 assert.equal(s.players[0].deck.length,deck-1);
 const crowded=s.players[0].deck.splice(0,4);
 const again=hold(s,0,'UPD-1-020');
 onlyHand(s,0,[again,...crowded]);
 for(const ap of s.players[0].apCards)ap.ready=true;
 const held=s.players[0].deck.length;
 s=act(s,a=>a.type==='play'&&a.uid===again.uid&&a.line==='energy'&&a.slot===3);
 assert.equal(s.pending,null);
 assert.equal(s.players[0].deck.length,held);
 assert.equal(assertUniversalMatch(pack,s),true);
});

test('retirement grants this-turn impact null to the chosen card',()=>{
 const counts=deckOf({'UPD-1-001':4,'UPD-1-011':4,'UPD-1-109':4,'UPD-1-069':4});
 let s=reach(counts,51);
 const live=seat(s,1,'UPD-1-001','front',0);
 const ally=seat(s,1,'UPD-1-011','front',1);
 for(let i=0;i<4;i++)seat(s,0,'UPD-1-069','energy',i);
 const event=hold(s,0,'UPD-1-109');
 s=act(s,a=>a.type==='event'&&a.uid===event.uid);
 s=act(s,a=>a.uid===live.uid);
 assert.equal(s.pending.kind,'effect-impact-null-turn');
 s=act(s,a=>a.type==='chooseImpactNullTurn'&&a.uid===ally.uid,1);
 const granted=s.players[1].front.find(c=>c?.uid===ally.uid);
 assert.equal(universalImpactNull(pack,s,granted),true);
 assert.equal(assertUniversalMatch(pack,s),true);
});

// Official printed cost: 【起動メイン】【レストにする】【ターン1】.
for(const readyAp of [0,3])for(const line of ['front','energy'])test('UPD-1-021 uses REST only, at three or fewer cards, on '+line+' ('+readyAp+' AP)',()=>{
 const counts=deckOf({'UPD-1-021':4,'UPD-1-002':4});
 let s=reach(counts,52);
 const card=seat(s,0,'UPD-1-021',line,0);
 const otherLine=line==='front'?'energy':'front';
 const ally=seat(s,0,'UPD-1-002',otherLine,1);
 const foe=seat(s,1,'UPD-1-002','front',0);
 for(const [i,ap] of s.players[0].apCards.entries())ap.ready=i<readyAp;
 const isMain=a=>a.type==='activate'&&a.uid===card.uid&&a.mode==='restBuffHand';
 const own=()=>s.players[0][line].find(c=>c?.uid===card.uid);
 const extras=s.players[0].deck.splice(0,4);
 onlyHand(s,0,extras);
 assert.equal(legalUniversalActions(pack,s).some(isMain),false);
 onlyHand(s,0,extras.slice(0,3));
 own().ready=false;
 assert.equal(legalUniversalActions(pack,s).some(isMain),false);
 own().ready=true;
 s.phase='move';
 assert.equal(legalUniversalActions(pack,s).some(isMain),false);
 s.phase='main';
 const before=universalBp(pack,s,ally);
 const legal=legalUniversalActions(pack,s),action=legal.find(isMain);
 assert.ok(action,'AP is not a printed activation cost');
 assert.equal(uiActionLabel(action,{pack,state:s}).includes('AP'),false);
 s=act(s,isMain);
 assert.equal(own().ready,false);
 assert.equal(s.players[0].apCards.filter(c=>c.ready).length,readyAp);
 assert.equal(s.pending.choices.includes(card.uid),false);
 assert.equal(s.pending.choices.includes(foe.uid),false);
 assert.equal(s.pending.choices.includes(ally.uid),true);
 assert.ok(legalUniversalActions(pack,s).some(a=>a.type==='chooseOwnBuff'&&a.uid===null));
 s=act(s,a=>a.type==='chooseOwnBuff'&&a.uid===ally.uid);
 assert.equal(universalBp(pack,s,s.players[0][otherLine].find(c=>c?.uid===ally.uid)),before+1000);
 own().ready=true; // Readying does not reset TURN1.
 assert.equal(legalUniversalActions(pack,s).some(isMain),false);
 assert.equal(assertUniversalMatch(pack,s),true);
});
test('UPD-1-021 may activate with no other target and pay only REST',()=>{
 const counts=deckOf({'UPD-1-021':4,'UPD-1-002':4});
 let s=reach(counts,56);
 const card=seat(s,0,'UPD-1-021','energy',0);
 onlyHand(s,0,[]);
 for(const ap of s.players[0].apCards)ap.ready=false;
 s=act(s,a=>a.type==='activate'&&a.uid===card.uid&&a.mode==='restBuffHand');
 assert.equal(s.pending,null);
 assert.equal(s.players[0].energy[0].ready,false);
 assert.equal(s.players[0].apCards.every(c=>!c.ready),true);
 assert.equal(assertUniversalMatch(pack,s),true);
});
for(const readyAp of [0,3])test('UPD-1-050 energy move also requires no AP ('+readyAp+' AP)',()=>{
 const counts=deckOf({'UPD-1-050':4,'UPD-1-002':4});
 let s=reach(counts,57);
 const card=seat(s,0,'UPD-1-050','energy',0);
 for(const [i,ap] of s.players[0].apCards.entries())ap.ready=i<readyAp;
 s=act(s,a=>a.type==='activate'&&a.uid===card.uid&&a.mode==='energyFrontOnce');
 s=act(s,a=>a.type==='chooseLineMove'&&a.uid===card.uid);
 s=act(s,a=>a.type==='chooseLineSlot'&&a.slot===0);
 assert.equal(s.players[0].front[0].uid,card.uid);
 assert.equal(s.players[0].front[0].ready,true);
 assert.equal(s.players[0].apCards.filter(c=>c.ready).length,readyAp);
 assert.equal(assertUniversalMatch(pack,s),true);
});

for(const readyAp of [0,3])test('seven generated energy opens the buff and does not rest ('+readyAp+' AP)',()=>{
 const counts=deckOf({'UPD-1-095':4,'UPD-1-101':4});
 let s=reach(counts,53);
 for(const [i,ap] of s.players[0].apCards.entries())ap.ready=i<readyAp;
 const card=seat(s,0,'UPD-1-095','front',0);
 for(let i=0;i<3;i++)seat(s,0,'UPD-1-101','energy',i);
 assert.equal(legalUniversalActions(pack,s).some(a=>a.mode==='energyGateBuff'),false);
 seat(s,0,'UPD-1-101','energy',3);
 s=act(s,a=>a.type==='activate'&&a.uid===card.uid&&a.mode==='energyGateBuff');
 assert.equal(s.players[0].front.find(c=>c?.uid===card.uid).ready,true);
 s=act(s,a=>a.type==='chooseOwnBuff'&&a.uid===card.uid);
 assert.equal(universalBp(pack,s,s.players[0].front.find(c=>c?.uid===card.uid)),5500);
 assert.equal(s.players[0].apCards.filter(c=>c.ready).length,readyAp);
 assert.equal(legalUniversalActions(pack,s).some(a=>a.mode==='energyGateBuff'),false);
 assert.equal(assertUniversalMatch(pack,s),true);
});

for(const readyAp of [0,3])test('bottoming a low-energy character draws and adds this turn energy ('+readyAp+' AP)',()=>{
 const counts=deckOf({'UPD-1-047':4,'UPD-1-036':4});
 let s=reach(counts,54);
 for(const [i,ap] of s.players[0].apCards.entries())ap.ready=i<readyAp;
 const card=seat(s,0,'UPD-1-047','energy',0);
 const small=seat(s,0,'UPD-1-036','energy',1);
 assert.equal(universalCardEnergy(pack,s,0,card),2);
 const deck=s.players[0].deck.length;
 s=act(s,a=>a.type==='activate'&&a.uid===card.uid&&a.mode==='restBottomEnergy');
 s=act(s,a=>a.type==='chooseBottomColor'&&a.uid===small.uid);
 const body=s.players[0].energy.find(c=>c?.uid===card.uid);
 assert.equal(body.ready,false);
 assert.equal(universalCardEnergy(pack,s,0,body),3);
 assert.equal(s.players[0].deck.at(-1).uid,small.uid);
 assert.equal(s.players[0].deck.length,deck);
 assert.equal(s.players[0].apCards.filter(c=>c.ready).length,readyAp);
 assert.equal(assertUniversalMatch(pack,s),true);
});

for(const readyAp of [0,3])test('a field payment does not draw and then raises BP ('+readyAp+' AP)',()=>{
 const counts=deckOf({'UPD-1-108':4,'UPD-1-016':4,'UPD-1-069':4});
 let s=reach(counts,55);
 for(const [i,ap] of s.players[0].apCards.entries())ap.ready=i<readyAp;
 const field=seat(s,0,'UPD-1-108','energy',0);
 const ally=seat(s,0,'UPD-1-069','front',0);
 onlyHand(s,0,[]);
 assert.equal(legalUniversalActions(pack,s).some(a=>a.mode==='fieldRestHand'),false);
 const pay=hold(s,0,'UPD-1-016');
 onlyHand(s,0,[pay]);
 const deck=s.players[0].deck.length;
 s=act(s,a=>a.type==='activate'&&a.uid===field.uid&&a.mode==='fieldRestHand');
 s=act(s,a=>a.type==='chooseDiscard'&&a.uid===pay.uid);
 assert.equal(s.players[0].deck.length,deck);
 assert.equal(s.players[0].outside.some(c=>c.uid===pay.uid),true);
 assert.equal(s.pending.kind,'effect-buff-own');
 s=act(s,a=>a.type==='chooseOwnBuff'&&a.uid===ally.uid);
 assert.equal(universalBp(pack,s,s.players[0].front.find(c=>c?.uid===ally.uid)),2500);
 assert.equal(s.players[0].energy.find(c=>c?.uid===field.uid).ready,false);
 assert.equal(s.players[0].apCards.filter(c=>c.ready).length,readyAp);
 assert.equal(assertUniversalMatch(pack,s),true);
});

test('retirement may recover one final trigger',()=>{
 const counts=deckOf({'UPD-1-034':4,'UPD-1-029':4,'UPD-1-002':4,'UPD-1-109':4,'UPD-1-069':4});
 let s=reach(counts,56);
 const live=seat(s,1,'UPD-1-034','front',0);
 const finalCard=take(s,1,'UPD-1-029');
 const plain=take(s,1,'UPD-1-002');
 s.players[1].outside.push(finalCard,plain);
 for(let i=0;i<4;i++)seat(s,0,'UPD-1-069','energy',i);
 const event=hold(s,0,'UPD-1-109');
 s=act(s,a=>a.type==='event'&&a.uid===event.uid);
 s=act(s,a=>a.uid===live.uid);
 assert.equal(s.pending.kind,'effect-recover-outside');
 assert.deepEqual(s.pending.choices,[finalCard.uid]);
 s=act(s,a=>a.type==='chooseOutsideRecovery'&&a.uid===finalCard.uid,1);
 assert.equal(s.players[1].hand.some(c=>c.uid===finalCard.uid),true);
 assert.equal(s.players[1].outside.some(c=>c.uid===plain.uid),true);
 assert.equal(assertUniversalMatch(pack,s),true);
});

test('the first attack readies again and a hand card returns this card to the top',()=>{
 const counts=deckOf({'UPD-1-102':4,'UPD-1-069':4,'UPD-1-109':4,'UPD-1-082':4,'UPD-1-002':4});
 let s=reach(counts,57);
 const card=seat(s,0,'UPD-1-102','front',0);
 seat(s,1,'UPD-1-002','front',0);
 s.phase='attack';
 s=act(s,a=>a.type==='attack'&&a.uid===card.uid);
 assert.equal(s.players[0].front.find(c=>c?.uid===card.uid).ready,true);
 s=act(s,a=>a.type==='chooseBlock'&&a.uid===null,1);
 assert.equal([...s.players[0].front,...s.players[0].energy].find(c=>c?.uid===card.uid).ready,true);
 s=reach(counts,58);
 const retired=seat(s,1,'UPD-1-102','front',0);
 seat(s,0,'UPD-1-082','front',0);
 for(let i=0;i<4;i++)seat(s,0,'UPD-1-069','energy',i);
 const pay=hold(s,1,'UPD-1-002');
 onlyHand(s,1,[pay]);
 const event=hold(s,0,'UPD-1-109');
 s=act(s,a=>a.type==='event'&&a.uid===event.uid);
 s=act(s,a=>a.uid===retired.uid);
 s=act(s,a=>a.type==='chooseRestBp'&&a.uid===null,1);
 assert.equal(s.pending.kind,'effect-optional-hand-top');
 s=act(s,a=>a.type==='chooseHandDeckTop'&&a.uid===pay.uid,1);
 assert.equal(s.players[1].deck[0].uid,retired.uid);
 assert.equal(s.players[1].outside.some(c=>c.uid===pay.uid),true);
 assert.equal(s.players[1].hand.some(c=>c.uid===retired.uid),false);
 assert.equal(assertUniversalMatch(pack,s),true);
});

test('both names on the line apply both block floors',()=>{
 const counts=deckOf({'UPD-1-050':4,'UPD-1-052':4,'UPD-1-051':4,'UPD-1-002':4,'UPD-1-005':4});
 let s=reach(counts,59);
 const card=seat(s,0,'UPD-1-050','front',0);
 const hayahide=seat(s,0,'UPD-1-052','front',1);
 seat(s,0,'UPD-1-051','front',2);
 const low=seat(s,1,'UPD-1-002','front',0);
 const high=seat(s,1,'UPD-1-005','front',1);
 s.phase='attack';
 s=act(s,a=>a.type==='attack'&&a.uid===card.uid);
 const blocks=legalUniversalActions(pack,s,1).filter(a=>a.type==='chooseBlock');
 assert.equal(blocks.some(a=>a.uid===low.uid),false);
 assert.equal(blocks.some(a=>a.uid===high.uid),false);
 s=reach(counts,62);
 const open=seat(s,0,'UPD-1-050','front',0);
 seat(s,0,'UPD-1-051','front',1);
 const small=seat(s,1,'UPD-1-002','front',0);
 s.phase='attack';
 s=act(s,a=>a.type==='attack'&&a.uid===open.uid);
 assert.equal(legalUniversalActions(pack,s,1).some(a=>a.type==='chooseBlock'&&a.uid===small.uid),true);
 assert.equal(hayahide.cardId,'UPD-1-052');
 assert.equal(assertUniversalMatch(pack,s),true);
});

test('two other low-energy front characters raise BP',()=>{
 const counts=deckOf({'UPD-1-093':4,'UPD-1-069':4,'UPD-1-070':4,'UPD-1-088':4});
 let s=reach(counts,60);
 const card=seat(s,0,'UPD-1-093','front',0);
 assert.equal(universalBp(pack,s,card),1500);
 const one=seat(s,0,'UPD-1-069','front',1);
 assert.equal(universalBp(pack,s,card),1500);
 seat(s,0,'UPD-1-070','front',2);
 assert.equal(universalBp(pack,s,card),3000);
 one.faceDown=true;
 assert.equal(universalBp(pack,s,card),1500);
 const scarlet=seat(s,0,'UPD-1-088','energy',0);
 const vodka=seat(s,0,'UPD-1-070','front',3);
 const blocker=seat(s,1,'UPD-1-069','front',0);
 s.phase='attack';
 s=act(s,a=>a.type==='attack'&&a.uid===vodka.uid);
 assert.equal(legalUniversalActions(pack,s,1).some(a=>a.type==='chooseBlock'&&a.uid===blocker.uid),true);
 scarlet.faceDown=true;
 assert.equal(legalUniversalActions(pack,s,1).some(a=>a.type==='chooseBlock'&&a.uid===blocker.uid),true);
 assert.equal(assertUniversalMatch(pack,s),true);
});

test('playing from hand is not an own-effect leave',()=>{
 const counts=deckOf({'UPD-1-016':4,'UPD-1-002':4});
 let s=reach(counts,61);
 for(let i=0;i<2;i++)seat(s,0,'UPD-1-002','energy',i);
 const card=hold(s,0,'UPD-1-016');
 onlyHand(s,0,[card]);
 const deck=s.players[0].deck.length;
 s=act(s,a=>a.type==='play'&&a.uid===card.uid&&a.line==='front');
 assert.equal(s.players[0].deck.length,deck);
 assert.equal(universalImpact(pack,s,s.players[0].front.find(c=>c?.uid===card.uid)),1);
 assert.equal(assertUniversalMatch(pack,s),true);
});

const NEXT=['UPD-1-094','UPD-1-058','UPD-1-059','UPD-1-068','UPD-1-053','UPD-1-112','UPD-1-080','UPD-1-018','UPD-1-019','UPD-1-025','UPD-1-032','UPD-1-033','UPD-1-063','UPD-1-065','UPD-1-096','UPD-1-084','UPD-1-003','UPD-1-077','UPD-1-056','UPD-1-111','UPD-1-022','UPD-1-038','UPD-1-039','UPD-1-043','UPD-1-067','UPD-1-085','UPD-1-035','UPD-1-100','UPD-1-098','UPD-1-010'];

test('the next thirty whole prints enter and raid frames stay out',()=>{
 for(const id of NEXT)assert.equal(updSharedProgram(updCatalog().byId.get(id)).ready,true);
 assert.equal(NEXT.every(id=>!UPD_RAID_FRAME_IDS.includes(id)),true);
 assert.equal(Object.keys(pack.cards).length,113);
 assert.equal(pack.cards['UPD-1-080'].frontEnergyWhen.checks[0].kind,'ownFrontOnlyName');
 assert.equal(pack.cards['UPD-1-098'].previousRaidHandApCut.raidedAmount,2);
});

test('five or fewer hand cards reduce BP and a missing ally does not start the main',()=>{
 const counts=deckOf({'UPD-1-058':4,'UPD-1-036':4});
 let s=reach(counts,80);
 const card=seat(s,0,'UPD-1-058','front',0);
 while(s.players[0].hand.length>5)s.players[0].deck.push(s.players[0].hand.pop());
 while(s.players[0].hand.length<5)s.players[0].hand.push(take(s,0,'UPD-1-036'));
 assert.equal(s.players[0].hand.length,5);
 assert.equal(universalBp(pack,s,card),500);
 s.players[0].hand.push(take(s,0,'UPD-1-036'));
 assert.equal(universalBp(pack,s,card),2500);
 assert.equal(legalUniversalActions(pack,s).some(a=>a.type==='activate'&&a.uid===card.uid),false);
 const pile=s.players[0].deck;
 const ally=pile.splice(pile.findIndex(c=>c.cardId==='UPD-1-036'),1)[0];
 ally.ready=true;
 ally.fieldEntryStamp=s.nextFieldEntryStamp++;
 ally.entryTurn=s.turn;
 s.players[0].front[1]=ally;
 assert.equal(legalUniversalActions(pack,s).some(a=>a.type==='activate'&&a.uid===card.uid),true);
 const before=s.players[0].apCards.filter(c=>c.ready).length;
 s=act(s,a=>a.type==='activate'&&a.uid===card.uid);
 assert.equal(s.players[0].apCards.filter(c=>c.ready).length,before);
 assert.equal(s.pending.kind,'effect-buff-own');
 assert.equal(s.pending.choices.includes(ally.uid),true);
 assert.equal(s.pending.choices.includes(card.uid),false);
 assert.equal(assertUniversalMatch(pack,s),true);
});

test('a look shows every inspected card and only the printed trait can be taken',()=>{
 const counts=deckOf({'UPD-1-053':4,'UPD-1-036':4,'UPD-1-058':4,'UPD-1-002':4});
 let s=reach(counts,81);
 seat(s,0,'UPD-1-036','energy',0);
 const card=hold(s,0,'UPD-1-053');
 const trait=take(s,0,'UPD-1-058');
 const plain=take(s,0,'UPD-1-002');
 const other=take(s,0,'UPD-1-002');
 s.players[0].deck.unshift(plain,other,trait);
 s=act(s,a=>a.type==='play'&&a.uid===card.uid&&a.line==='front');
 assert.equal(s.pending.kind,'effect-uma');
 const mine=universalPrivateChoices(pack,s,0);
 assert.deepEqual(mine.inspected.map(c=>c.uid),[plain.uid,other.uid,trait.uid]);
 const picks=mine.options.filter(o=>o.action.mode==='pick').map(o=>o.action.uid);
 assert.deepEqual(picks,[trait.uid]);
 assert.equal(universalPrivateChoices(pack,s,1),null);
 assert.equal(V2_PENDING_LABELS['effect-uma'].includes('不能選'),true);
 const skip=mine.options.find(o=>o.action.mode==='skipTake');
 const takeLabel=uiActionLabel(mine.options.find(o=>o.action.uid===trait.uid).action,{pack,state:s});
 const skipLabel=uiActionLabel(skip.action,{pack,state:s});
 assert.equal(takeLabel.includes('加入手牌'),true);
 assert.equal(skipLabel.includes('不取'),true);
 assert.equal(takeLabel===skipLabel,false);
 s=act(s,a=>a.type==='uma'&&a.mode==='pick'&&a.uid===trait.uid);
 assert.equal(s.pending.mode,'restChoice');
 s=act(s,a=>a.type==='uma'&&a.mode==='allOutside');
 assert.equal(s.players[0].hand.some(c=>c.uid===trait.uid),true);
 assert.equal(s.players[0].outside.some(c=>c.uid===plain.uid),true);
 assert.equal(s.pending.kind,'effect-uma');
 assert.equal(assertUniversalMatch(pack,s),true);
});

test('a facedown front card stops the exclusive energy',()=>{
 const counts=deckOf({'UPD-1-080':4,'UPD-1-002':4});
 let s=reach(counts,82);
 const card=seat(s,0,'UPD-1-080','front',0);
 assert.equal(universalCardEnergy(pack,s,0,card),1);
 const hidden=seat(s,0,'UPD-1-002','front',1);
 hidden.faceDown=true;
 assert.equal(universalCardEnergy(pack,s,0,card),0);
 hidden.faceDown=false;
 assert.equal(universalCardEnergy(pack,s,0,card),0);
 s.players[0].deck.push(hidden);
 s.players[0].front[1]=null;
 const energy=seat(s,0,'UPD-1-080','energy',0);
 assert.equal(universalCardEnergy(pack,s,0,energy),1);
 assert.equal(assertUniversalMatch(pack,s),true);
});

test('a named character reduces the event AP and a mandatory retire needs a target',()=>{
 const blue=deckOf({'UPD-1-065':2,'UPD-1-042':4,'UPD-1-044':4,'UPD-1-002':4});
 let s=reach(blue,83);
 for(let i=0;i<3;i++)seat(s,0,'UPD-1-042','energy',i);
 for(const ap of s.players[0].apCards)ap.ready=false;
 s.players[0].apCards[0].ready=true;
 const event=hold(s,0,'UPD-1-065');
 onlyHand(s,0,[event]);
 assert.equal(legalUniversalActions(pack,s).some(a=>a.type==='event'&&a.uid===event.uid),false);
 seat(s,0,'UPD-1-044','front',0);
 assert.equal(legalUniversalActions(pack,s).some(a=>a.type==='event'&&a.uid===event.uid),true);
 const foe=seat(s,1,'UPD-1-002','front',0);
 s=act(s,a=>a.type==='event'&&a.uid===event.uid);
 s=act(s,a=>a.type==='uma'&&a.mode==='bottom'&&a.uid===foe.uid);
 assert.equal(s.players[1].deck.at(-1).uid,foe.uid);
 assert.equal(s.players[1].front[0],null);
 const green=deckOf({'UPD-1-098':2,'UPD-1-088':4,'UPD-1-101':4,'UPD-1-002':4});
 s=reach(green,84);
 for(let i=0;i<2;i++)seat(s,0,'UPD-1-101','energy',i);
 seat(s,0,'UPD-1-088','front',0);
 const locked=hold(s,0,'UPD-1-098');
 onlyHand(s,0,[locked]);
 assert.equal(legalUniversalActions(pack,s).some(a=>a.type==='event'&&a.uid===locked.uid),false);
 const small=seat(s,1,'UPD-1-002','front',0);
 assert.ok(universalBp(pack,s,small)<=5000);
 assert.equal(legalUniversalActions(pack,s).some(a=>a.type==='event'&&a.uid===locked.uid),true);
 s.pending={kind:'effect-uma',player:0,sourceUid:'0-forged',op:'lookFiltered'};
 assert.throws(()=>assertUniversalMatch(pack,s),/Forged Uma choice/);
});

const LAST=['UPD-1-006','UPD-1-014','UPD-1-017','UPD-1-026','UPD-1-027','UPD-1-030','UPD-1-048','UPD-1-049','UPD-1-060','UPD-1-071','UPD-1-073','UPD-1-081','UPD-1-090','UPD-1-092','UPD-1-097','UPD-1-106'];

function bury(s,player,top,baseId){
 const base=take(s,player,baseId);
 base.faceDown=false;
 top.stack=[base];
 top.raidedTurn=s.turn;
 return base;
}

// UPD-1-003 / official Q2509: the optional move is earned after the Raid
// destination is settled. Its physical source is now underneath that Raid.
function oguriRaidedMove({baseLine='front',raidLine='front',order='baseFirst',full=false}={}){
 const counts=deckOf({'UPD-1-003':4,'UPD-1-004':4,'UPD-1-006':4,'UPD-1-011':4,'UPD-1-002':4});
 let s=reach(counts,3903);
 const base=seat(s,0,'UPD-1-003',baseLine,0);
 seat(s,0,'UPD-1-004','energy',1);
 seat(s,0,'UPD-1-004','energy',2);
 const mover=seat(s,0,'UPD-1-011',raidLine==='energy'?'energy':'front',raidLine==='energy'?3:1);
 if(full){
  if(baseLine==='front')seat(s,0,'UPD-1-002','energy',0);
  if(!s.players[0].energy[3])seat(s,0,'UPD-1-002','energy',3);
 }
 const top=hold(s,0,'UPD-1-006');
 s=act(s,a=>a.type==='raid'&&a.uid===top.uid&&a.baseUid===base.uid&&(a.line||'front')===raidLine&&a.slot===0);
 assert.equal(s.pending.kind,'raid-effect-order');
 s=act(s,a=>a.type==='chooseRaidOrder'&&a.mode===order);
 if(order==='entryFirst'){
  assert.equal(s.pending.kind,'effect-recover-ap');
  s=act(s,a=>a.type==='chooseApRecovery');
 }
 assert.equal(s.pending.kind,'effect-line-move');
 assert.equal(s.pending.sourceUid,base.uid);
 assert.equal(s.players[0][raidLine][0].uid,top.uid);
 assert.equal(s.players[0][raidLine][0].stack[0].uid,base.uid);
 assert.equal(s.pending.raidUid,undefined,'existing saved choices have no new provenance flag');
 return {s,counts,base,top,mover};
}

for(const order of ['baseFirst','entryFirst'])for(const full of [false,true])
test('UPD-1-003 buried base completes move, order='+order+', full='+full,()=>{
 const f=oguriRaidedMove({order,full});
 let s=JSON.parse(JSON.stringify(f.s));
 const before=s.players[0].apCards.filter(c=>c.ready).length;
 s=act(s,a=>a.type==='chooseLineMove'&&a.uid===f.mover.uid);
 assert.equal(s.pending.kind,'effect-line-slot');
 const slot=full?0:3,occupant=s.players[0].energy[slot];
 s=act(s,a=>a.type==='chooseLineSlot'&&a.slot===slot);
 assert.equal(s.players[0].energy[slot].uid,f.mover.uid);
 assert.equal(s.players[0].energy[slot].ready,true,'moving does not REST the mover');
 assert.equal(s.players[0].removed.some(c=>c.uid===occupant?.uid),full);
 if(order==='baseFirst')s=act(s,a=>a.type==='chooseApRecovery');
 assert.equal(s.pending,null);
 assert.equal(s.players[0].apCards.filter(c=>c.ready).length,before+(order==='baseFirst'?1:0));
 assert.equal(assertUniversalMatch(pack,s),true);
});

for(const raidLine of ['front','energy'])test('Q2509 base energy Raid settles '+raidLine+' before its buried move',()=>{
 const f=oguriRaidedMove({baseLine:'energy',raidLine});
 let s=f.s;
 s=act(s,a=>a.type==='chooseLineMove'&&a.uid===f.mover.uid);
 const line=raidLine==='front'?'energy':'front';
 assert.equal(s.pending.line,line);
 const action=legalUniversalActions(pack,s).find(a=>a.type==='chooseLineSlot'&&a.slot===0);
 assert.ok(action);
 assert.match(uiActionLabel(action,{pack,state:s}),line==='front'?/前線/:/能源線/);
 s=dispatchUniversalAction(pack,s,action);
 assert.equal(s.players[0][line][0].uid,f.mover.uid);
 s=act(s,a=>a.type==='chooseApRecovery');
 assert.equal(s.pending,null);
 assert.equal(assertUniversalMatch(pack,s),true);
});

test('UPD-1-003 may move its own Raid top without losing or duplicating the base',()=>{
 const f=oguriRaidedMove();
 let s=act(f.s,a=>a.type==='chooseLineMove'&&a.uid===f.top.uid);
 s=act(s,a=>a.type==='chooseLineSlot'&&a.slot===3);
 assert.equal(s.players[0].energy[3].uid,f.top.uid);
 assert.deepEqual(s.players[0].energy[3].stack.map(c=>c.uid),[f.base.uid]);
 assert.equal(s.players[0].outside.filter(c=>c.uid===f.base.uid).length,0);
 s=act(s,a=>a.type==='chooseApRecovery');
 assert.equal(s.pending,null);
 assert.equal(assertUniversalMatch(pack,s),true);
});

test('UPD-1-003 optional move can decline and rejects unproven buried sources',()=>{
 const f=oguriRaidedMove();
 for(const uid of ['0-forged',f.s.players[1].hand[0].uid]){
  const forged=structuredClone(f.s);forged.pending.sourceUid=uid;
  assert.throws(()=>act(forged,a=>a.type==='chooseLineMove'&&a.uid===f.mover.uid));
 }
 const unsupported=structuredClone(f.s);
 const host=unsupported.players[0].front[0];
 const other=take(unsupported,0,'UPD-1-002');
 unsupported.players[0].outside.push(host.stack[0]);
 host.stack=[other];host.raidBaseUid=other.uid;
 unsupported.pending.sourceUid=other.uid;
 assert.throws(()=>act(unsupported,a=>a.type==='chooseLineMove'&&a.uid===f.mover.uid),/Illegal line-move character/);
 let s=act(f.s,a=>a.type==='chooseLineMove'&&a.uid===null);
 s=act(s,a=>a.type==='chooseApRecovery');
 assert.equal(s.players[0].front[1].uid,f.mover.uid);
 assert.equal(s.pending,null);
 assert.equal(assertUniversalMatch(pack,s),true);
});

test('UPD-1-003 online resumes its saved buried-source choice through server action indexes',()=>{
 const f=oguriRaidedMove();
 let room={code:'ABCD2345',status:'playing',revision:1,first:0,match:f.s,log:[],updatedAt:1,
  seats:[0,1].map(side=>({userId:'user'+side,username:'玩家'+side,title:'upd',battleCounts:f.counts}))};
 const repos={pruneRooms(){},loadRoom:()=>JSON.parse(JSON.stringify(room)),saveRoom:r=>{room=structuredClone(r);}};
 const view=seat=>dispatchRoom(repos,{op:'view',code:room.code,userId:'user'+seat},2).public;
 const choose=predicate=>{
  const mine=view(0),action=mine.choices.find(predicate);
  assert.ok(action,JSON.stringify(mine.choices));
  return dispatchRoom(repos,{op:'act',code:room.code,userId:'user0',index:action.index},3).public;
 };
 assert.equal(view(0).view.pending.kind,'effect-line-move');
 assert.equal(view(1).choices.length,0);
 choose(a=>a.type==='chooseLineMove'&&a.uid===f.mover.uid);
 assert.equal(view(0).view.pending.kind,'effect-line-slot');
 choose(a=>a.type==='chooseLineSlot'&&a.slot===3);
 choose(a=>a.type==='chooseApRecovery');
 assert.equal(room.match.pending,null);
 assert.equal(room.match.players[0].energy[3].uid,f.mover.uid);
 assert.equal(room.match.players[0].front[0].stack[0].uid,f.base.uid);
 assert.equal(assertUniversalMatch(pack,room.match),true);
});

test('UPD-1-006 Q2510 swaps full lines together without removing either character',()=>{
 const counts=deckOf({'UPD-1-006':2,'UPD-1-004':4,'UPD-1-013':4,'UPD-1-002':4,'UPD-1-005':4,'UPD-1-075':2});
 let s=reach(counts,3001);
 const oguri=seat(s,0,'UPD-1-006','front',0);bury(s,0,oguri,'UPD-1-004');
 const step=seat(s,0,'UPD-1-013','front',1);
 seat(s,0,'UPD-1-002','front',2);seat(s,0,'UPD-1-002','front',3);
 const energy=seat(s,0,'UPD-1-005','energy',0);
 seat(s,0,'UPD-1-002','energy',1);seat(s,0,'UPD-1-002','energy',2);seat(s,0,'UPD-1-075','energy',3);
 s.phase='attack';s=act(s,a=>a.type==='next');
 const before=s.players[0];
 const plain=structuredClone(s);plain.players[0].front[0].stack=[];
 assert.throws(()=>assertUniversalMatch(pack,plain),/Forged Uma choice/);
 s=act(s,a=>a.mode==='massPick'&&a.uid===step.uid);
 s=act(s,a=>a.mode==='massPick'&&a.uid===energy.uid);
 const confirm=legalUniversalActions(pack,s).find(a=>a.mode==='massConfirm');
 assert.match(uiActionLabel(confirm,{pack,state:s}),/2 張角色/);
 const massPick=fieldChoice(universalPublicView(pack,s,0),legalUniversalActions(pack,s));
 assert.equal(massPick.targets.get(step.uid).mode,'massUnpick');
 assert.deepEqual(massPick.skip,confirm);
 s=dispatchUniversalAction(pack,s,confirm);
 assert.ok(legalUniversalActions(pack,s).every(a=>a.replaceUid===undefined));
 assert.match(uiActionLabel(legalUniversalActions(pack,s)[0],{pack,state:s}),/玉藻十字|タマモ|013/);
 s=act(s,a=>a.mode==='fieldSlot'&&a.line==='energy'&&a.slot===0);
 assert.deepEqual(s.players[0],before,'selection and destination planning do not move physical cards');
 assert.equal(assertUniversalMatch(pack,s),true);
 const forged=structuredClone(s);
 forged.pending.plans[0].replaceUid=energy.uid;
 assert.throws(()=>assertUniversalMatch(pack,forged),/Forged Uma choice/);
 s=act(s,a=>a.mode==='fieldSlot'&&a.line==='front'&&a.slot===1);
 assert.equal(s.players[0].energy[0].uid,step.uid);
 assert.equal(s.players[0].front[1].uid,energy.uid);
 assert.equal(s.players[0].removed.length,before.removed.length);
 assert.equal(s.players[0].outside.length,before.outside.length);
 const moves=s.zoneMoveEvents.filter(e=>[step.uid,energy.uid].includes(e.uid)&&
  e.reason==='own-effect'&&e.sourceUid===oguri.uid);
 assert.equal(moves.length,2);
 assert.equal(assertUniversalMatch(pack,s),true);
});

test('UPD-1-006 Q2511 chooses all overflow removals before moving, and Q61 sends Raid bases outside',()=>{
 const counts=deckOf({'UPD-1-006':2,'UPD-1-004':4,'UPD-1-014':2,'UPD-1-011':4,'UPD-1-002':4,'UPD-1-005':4});
 let s=reach(counts,3006);
 const oguri=seat(s,0,'UPD-1-006','front',0);bury(s,0,oguri,'UPD-1-004');
 seat(s,0,'UPD-1-002','front',1);
 const raid=seat(s,0,'UPD-1-014','front',2),base=bury(s,0,raid,'UPD-1-011');
 const ordinary=seat(s,0,'UPD-1-002','front',3);
 const first=seat(s,0,'UPD-1-005','energy',0),second=seat(s,0,'UPD-1-005','energy',1);
 s.phase='attack';s=act(s,a=>a.type==='next');
 s=act(s,a=>a.mode==='massPick'&&a.uid===first.uid);
 s=act(s,a=>a.mode==='massPick'&&a.uid===second.uid);
 s=act(s,a=>a.mode==='massConfirm');
 s=act(s,a=>a.mode==='fieldSlot'&&a.replaceUid===raid.uid);
 assert.equal(s.players[0].front[2].uid,raid.uid);
 assert.equal(s.players[0].removed.some(c=>c.uid===raid.uid),false);
 assert.equal(legalUniversalActions(pack,s).some(a=>a.slot===2),false,'a reserved mover cannot be replaced');
 s=act(s,a=>a.mode==='fieldSlot'&&a.replaceUid===ordinary.uid);
 assert.equal(s.players[0].front[2].uid,first.uid);
 assert.equal(s.players[0].front[3].uid,second.uid);
 assert.ok(s.players[0].removed.some(c=>c.uid===raid.uid));
 assert.ok(s.players[0].removed.some(c=>c.uid===ordinary.uid));
 assert.ok(s.players[0].outside.some(c=>c.uid===base.uid));
 assert.equal(s.zoneMoveEvents.some(e=>[raid.uid,ordinary.uid].includes(e.uid)&&
  ['front','energy'].includes(e.to)),false,'displaced cards do not earn line-movement triggers');
 assert.equal(assertUniversalMatch(pack,s),true);
});

test('UPD-1-006 Q2512 allows deselection and decline while consuming the name-wide use only once',()=>{
 const counts=deckOf({'UPD-1-006':2,'UPD-1-004':4,'UPD-1-005':4});
 let s=reach(counts,3007);
 for(let i=0;i<2;i++)bury(s,0,seat(s,0,'UPD-1-006','front',i),'UPD-1-004');
 const energy=seat(s,0,'UPD-1-005','energy',0);
 s.phase='attack';s=act(s,a=>a.type==='next');
 s=act(s,a=>a.mode==='massPick'&&a.uid===energy.uid);
 s=act(s,a=>a.mode==='massUnpick'&&a.uid===energy.uid);
 s=act(s,a=>a.mode==='skip');
 assert.notEqual(s.pending?.op,'offerAttackEndShift');
 assert.equal(s.players[0].energy[0].uid,energy.uid);
 assert.equal(assertUniversalMatch(pack,s),true);
});

test('UPD-1-058 can pay REST again after UPD-1-025 readies it, with no invented TURN1 or AP cost',()=>{
 const counts=deckOf({'UPD-1-058':4,'UPD-1-025':4,'UPD-1-002':4});
 let s=reach(counts,3002);
 const mcqueen=seat(s,0,'UPD-1-058','energy',0),target=seat(s,0,'UPD-1-002','front',0);
 const rice=seat(s,0,'UPD-1-025','front',1);
 while(s.players[0].hand.length<8)s.players[0].hand.push(s.players[0].deck.pop());
 const readyAp=s.players[0].apCards.filter(c=>c.ready).length;
 s=act(s,a=>a.type==='activate'&&a.uid===mcqueen.uid);
 s=act(s,a=>a.uid===target.uid);
 s=act(s,a=>a.type==='activate'&&a.uid===rice.uid);
 s=act(s,a=>a.mode==='discard');s=act(s,a=>a.mode==='discard');
 s=act(s,a=>a.mode==='active'&&a.uid===mcqueen.uid);
 s=act(s,a=>a.mode==='skipBuff');
 assert.equal(s.players[0].hand.length,6);
 s=act(s,a=>a.type==='activate'&&a.uid===mcqueen.uid);
 s=act(s,a=>a.uid===target.uid);
 assert.equal(universalBp(pack,s,s.players[0].front[0]),4000);
 assert.equal(s.players[0].energy[0].ready,false);
 assert.equal(s.players[0].apCards.filter(c=>c.ready).length,readyAp);
 assert.equal(assertUniversalMatch(pack,s),true);
});

test('two UPD-1-100 grants both draw and buff a later Raid, without rewarding an earlier entry (Q2538)',()=>{
 const counts=deckOf({'UPD-1-100':4,'UPD-1-090':4,'UPD-1-088':4,'UPD-1-077':4});
 let s=reach(counts,3003);
 seat(s,0,'UPD-1-077','energy',0);seat(s,0,'UPD-1-077','energy',1);
 const base=seat(s,0,'UPD-1-088','front',0);
 const one=take(s,0,'UPD-1-100'),two=take(s,0,'UPD-1-100'),top=take(s,0,'UPD-1-090');
 s.players[0].hand.push(one,two,top);
 const startHand=s.players[0].hand.length;
 s=act(s,a=>a.type==='event'&&a.uid===one.uid);
 s=act(s,a=>a.type==='event'&&a.uid===two.uid);
 assert.equal(s.players[0].hand.length,startHand-2,'no retrospective Raid draw');
 assert.equal(universalBp(pack,s,s.players[0].front[0]),2000);
 const before=s.players[0].hand.length;
 s=act(s,a=>a.type==='raid'&&a.uid===top.uid&&a.baseUid===base.uid);
 assert.equal(s.pending,null);
 assert.equal(s.players[0].hand.length,before-1+2);
 assert.equal(universalBp(pack,s,s.players[0].front[0]),5000);
 assert.equal(assertUniversalMatch(pack,s),true);
});

for(const handCount of [5,6])test('UPD-1-030 sums current required energy with '+handCount+' remaining hand cards',()=>{
 const counts=deckOf({'UPD-1-030':4,'UPD-1-039':4,'UPD-1-013':4,'UPD-1-002':4});
 let s=reach(counts,3004+handCount);
 const target=seat(s,0,'UPD-1-002','front',0);
 for(let i=0;i<3;i++)seat(s,0,'UPD-1-013','energy',i);
 const teio=take(s,0,'UPD-1-039'),other=take(s,0,'UPD-1-013');
 s.players[0].deck.unshift(teio,other);
 const event=hold(s,0,'UPD-1-030');
 while(s.players[0].hand.length<handCount+1)s.players[0].hand.push(s.players[0].deck.pop());
 onlyHand(s,0,[event,...s.players[0].hand.filter(c=>c.uid!==event.uid).slice(0,handCount)]);
 s=act(s,a=>a.type==='event'&&a.uid===event.uid);
 assert.equal(effectiveRequiredEnergy(pack,s,teio),handCount===6?4:7);
 s=act(s,a=>a.mode==='revealPick'&&a.uid===target.uid);
 s=act(s,a=>a.mode==='toBottom'&&a.uid===teio.uid);
 s=act(s,a=>a.mode==='toBottom'&&a.uid===other.uid);
 assert.equal(s.players[0].outside.some(c=>c.uid===target.uid),handCount===5);
 if(handCount===6){
  assert.equal(universalImpact(pack,s,s.players[0].front[0]),2);
  assert.equal(s.players[0].front[0].attackDamageGranted,undefined,'sum 7 does not grant damage 2');
 }
 assert.equal(assertUniversalMatch(pack,s),true);
});

for(const firstDraw of ['draw','done'])test('UPD-1-030 offers the draw on each attack, even after choosing '+firstDraw,()=>{
 const counts=deckOf({'UPD-1-030':4,'UPD-1-102':4,'UPD-1-048':4,'UPD-1-013':4,'UPD-1-002':4});
 let s=reach(counts,3010);
 const target=seat(s,0,'UPD-1-102','front',0),wall=seat(s,1,'UPD-1-048','front',0);
 for(let i=0;i<3;i++)seat(s,0,'UPD-1-013','energy',i);
 const event=take(s,0,'UPD-1-030'),reveal=take(s,0,'UPD-1-030'),zero=take(s,0,'UPD-1-002');
 s.players[0].hand.push(event);s.players[0].deck.unshift(reveal,zero);
 s=act(s,a=>a.type==='event'&&a.uid===event.uid);
 s=act(s,a=>a.mode==='revealPick'&&a.uid===target.uid);
 s=act(s,a=>a.mode==='toBottom'&&a.uid===reveal.uid);
 s=act(s,a=>a.mode==='toBottom'&&a.uid===zero.uid);
 s=act(s,a=>a.type==='next');
 s=act(s,a=>a.type==='attack'&&a.uid===target.uid);
 assert.equal(s.pending?.kind,'effect-next');
 const before=s.players[0].hand.length;
 s=act(s,a=>a.type==='nextPrint'&&a.mode===firstDraw);
 s=act(s,a=>a.type==='chooseBlock'&&a.uid===wall.uid,1);
 assert.equal(s.players[0].front[0].ready,true);
 s=act(s,a=>a.type==='attack'&&a.uid===target.uid);
 assert.equal(s.pending?.kind,'effect-next');
 s=act(s,a=>a.type==='nextPrint'&&a.mode==='draw');
 assert.equal(s.players[0].hand.length,before+(firstDraw==='draw'?2:1));
 assert.equal(assertUniversalMatch(pack,s),true);
});

test('the last sixteen prints enter and listed raid frames stay quiet off a raid',()=>{
 for(const id of LAST)assert.equal(updSharedProgram(updCatalog().byId.get(id)).ready,true);
 for(const id of UPD_RAID_FRAME_IDS)assert.ok(pack.cards[id]);
 assert.equal(Object.keys(pack.cards).length,113);
 assert.equal(pack.cards['UPD-1-060'].handBattleLock.max,5);
 assert.equal(pack.cards['UPD-1-073'].previousRaidHandApCut.amount,1);
 assert.equal(pack.cards['UPD-1-092'].previousRaidHandApCut.raidedAmount,2);
 assert.equal(pack.cards['UPD-1-006'].effects.onPlay[0].op,'recoverAp');
 const counts=deckOf({'UPD-1-006':2,'UPD-1-017':4,'UPD-1-002':4});
 let s=reach(counts,90);
 for(let i=0;i<2;i++)seat(s,0,'UPD-1-017','energy',i);
 s.players[0].apCards[0].ready=false;
 const plain=hold(s,0,'UPD-1-006');
 onlyHand(s,0,[plain]);
 s=act(s,a=>a.type==='play'&&a.uid===plain.uid&&a.line==='front');
 assert.equal(s.pending,null);
 const seated=s.players[0].front.find(c=>c?.uid===plain.uid);
 assert.equal(universalImpact(pack,s,seated),0);
 s=reach(counts,91);
 for(let i=0;i<2;i++)seat(s,0,'UPD-1-017','energy',i);
 const base=seat(s,0,'UPD-1-002','front',0);
 s.players[0].apCards[0].ready=false;
 const raider=hold(s,0,'UPD-1-006');
 onlyHand(s,0,[raider]);
 s=act(s,a=>a.type==='raid'&&a.uid===raider.uid&&a.baseUid===base.uid);
 assert.equal(s.pending?.kind,'effect-recover-ap');
 assert.equal(assertUniversalMatch(pack,s),true);
});

test('five or fewer hand cards block attack off a raid, and the look keeps an ineligible card',()=>{
 const counts=deckOf({'UPD-1-060':2,'UPD-1-057':4,'UPD-1-036':4,'UPD-1-030':2,'UPD-1-042':4});
 let s=reach(counts,92);
 const card=seat(s,0,'UPD-1-060','front',0);
 while(s.players[0].hand.length>5)s.players[0].deck.push(s.players[0].hand.pop());
 while(s.players[0].hand.length<5)s.players[0].hand.push(take(s,0,'UPD-1-036'));
 s.phase='attack';
 assert.equal(legalUniversalActions(pack,s).some(a=>a.type==='attack'&&a.uid===card.uid),false);
 s.players[0].hand.push(take(s,0,'UPD-1-036'));
 assert.equal(legalUniversalActions(pack,s).some(a=>a.type==='attack'&&a.uid===card.uid),true);
 s=reach(counts,93);
 for(let i=0;i<2;i++)seat(s,0,'UPD-1-042','energy',i);
 const host=seat(s,0,'UPD-1-057','front',0);
 const top=hold(s,0,'UPD-1-060');
 onlyHand(s,0,[top]);
 const legal=take(s,0,'UPD-1-036');
 const other=take(s,0,'UPD-1-030');
 s.players[0].deck.push(other,legal);
 s=act(s,a=>a.type==='raid'&&a.uid===top.uid&&a.baseUid===host.uid);
 assert.equal(s.pending?.op,'lookFiltered');
 assert.deepEqual(universalPrivateChoices(pack,s,0).inspected.map(c=>c.uid).sort(),[legal.uid,other.uid].sort());
 assert.equal(universalPrivateChoices(pack,s,1),null);
 const picks=legalUniversalActions(pack,s).filter(a=>a.mode==='pick');
 assert.deepEqual(picks.map(a=>a.uid),[legal.uid]);
 const label=uiActionLabel(picks[0],{pack,state:s});
 assert.match(label,/加入手牌|登場/);
 assert.equal(assertUniversalMatch(pack,s),true);
});

test('the previous-raid AP cut works in hand, and the raid-turn bonus needs a face-up raid',()=>{
 const counts=deckOf({'UPD-1-073':2,'UPD-1-088':4,'UPD-1-071':4,'UPD-1-090':2});
 let s=reach(counts,94);
 const plain=seat(s,0,'UPD-1-073','front',0);
 assert.equal(universalBp(pack,s,plain),4000);
 assert.equal(universalImpact(pack,s,plain),0);
 bury(s,0,plain,'UPD-1-090');
 assert.equal(universalBp(pack,s,plain),5000);
 assert.equal(universalImpact(pack,s,plain),1);
 plain.faceDown=true;
 assert.equal(universalBp(pack,s,plain),4000);
 assert.equal(universalImpact(pack,s,plain),0);
 s=reach(counts,95);
 for(let i=0;i<2;i++)seat(s,0,'UPD-1-071','energy',i);
 for(const ap of s.players[0].apCards)ap.ready=false;
 s.players[0].apCards[0].ready=true;
 const vodka=hold(s,0,'UPD-1-073');
 onlyHand(s,0,[vodka]);
 assert.equal(legalUniversalActions(pack,s).some(a=>a.type==='play'&&a.uid===vodka.uid),false);
 s.players[0].apCards[1].ready=true;
 const scarlet=hold(s,0,'UPD-1-088');
 onlyHand(s,0,[scarlet,vodka]);
 s=act(s,a=>a.type==='play'&&a.uid===scarlet.uid);
 assert.equal(legalUniversalActions(pack,s).some(a=>a.type==='play'&&a.uid===vodka.uid),true);
 assert.equal(assertUniversalMatch(pack,s),true);
});

test('UPD-1-073 low-BP grant lasts the attack and expires on the next turn',()=>{
 const counts=deckOf({'UPD-1-073':2,'UPD-1-069':4});
 let s=reach(counts,173);
 for(let i=0;i<3;i++)seat(s,0,'UPD-1-069','energy',i);
 const base=seat(s,0,'UPD-1-069','front',0);
 const top=hold(s,0,'UPD-1-073');
 s=act(s,a=>a.type==='raid'&&a.uid===top.uid&&a.baseUid===base.uid);
 s=act(s,a=>a.mode==='low'&&a.uid===top.uid);
 const vodka=()=>s.players[0].front.find(c=>c?.uid===top.uid);
 assert.equal(vodka().lowBpUnblockable.bp,3000);
 assert.equal(universalImpact(pack,s,vodka()),1);
 while(s.phase!=='attack')s=act(s,a=>a.type==='next');
 s=act(s,a=>a.type==='attack'&&a.uid===top.uid);
 while(s.pending)s=act(s,a=>a.uid==null||a.mode==='skip',s.pending.player);
 assert.equal(s.phase,'attack');
 assert.equal(vodka().lowBpUnblockable.bp,3000);
 s=act(s,a=>a.type==='next');
 assert.equal(s.active,1);
 assert.equal(s.phase,'start');
 assert.equal(vodka().lowBpUnblockable,undefined);
 const lived=vodka();
 lived.lowBpUnblockable={turn:s.turn,stamp:lived.fieldEntryStamp,bp:3000};
 assert.throws(()=>assertUniversalMatch(pack,s),/Forged low-BP unblockable/);
});

test('Haru Urara reenters from a hand leave only with yellow energy and stops at 113',()=>{
 const counts=deckOf({'UPD-1-017':4,'UPD-1-026':4,'UPD-1-002':4});
 let s=reach(counts,96);
 for(let i=0;i<2;i++)seat(s,0,'UPD-1-017','energy',i);
 const rice=hold(s,0,'UPD-1-026');
 const haru=hold(s,0,'UPD-1-017');
 onlyHand(s,0,[rice,haru]);
 s=act(s,a=>a.type==='play'&&a.uid===rice.uid);
 s=act(s,a=>a.type==='uma'&&a.mode==='discard'&&a.uid===haru.uid);
 const kept=[...s.players[0].energy];
 for(let i=0;i<2;i++){
  s.players[0].outside.push(s.players[0].energy[i]);
  s.players[0].energy[i]=null;
 }
 s=act(s,a=>a.mode==='skip');
 assert.equal(s.pending,null);
 assert.equal(s.players[0].outside.some(c=>c.uid===haru.uid),true);
 assert.equal(s.players[0].front.some(c=>c?.uid===haru.uid),false);
 for(let i=0;i<2;i++){
  const card=kept[i];
  s.players[0].outside.splice(s.players[0].outside.indexOf(card),1);
  s.players[0].energy[i]=card;
 }
 s=reach(counts,97);
 for(let i=0;i<2;i++)seat(s,0,'UPD-1-017','energy',i);
 const rice2=hold(s,0,'UPD-1-026');
 const haru2=hold(s,0,'UPD-1-017');
 onlyHand(s,0,[rice2,haru2]);
 s=act(s,a=>a.type==='play'&&a.uid===rice2.uid);
 s=act(s,a=>a.type==='uma'&&a.mode==='discard'&&a.uid===haru2.uid);
 s.players[0].hand.push(s.players[0].deck.shift());
 s=act(s,a=>a.mode==='skip');
 const pay=legalUniversalActions(pack,s).find(a=>a.mode==='payOne');
 assert.ok(pay);
 assert.match(uiActionLabel(pay,{pack,state:s}),/休息/);
 assert.match(uiActionLabel(legalUniversalActions(pack,s).find(a=>a.mode==='payTwo'),{pack,state:s}),/活動/);
 s=act(s,a=>a.mode==='payOne');
 s=act(s,a=>a.mode==='discard');
 s=act(s,a=>a.mode==='fieldSlot'&&a.line==='front'&&!a.replaceUid);
 const returned=s.players[0].front.find(c=>c?.uid===haru2.uid);
 assert.equal(returned.ready,false);
 s=reach(counts,98);
 for(let i=0;i<2;i++)seat(s,0,'UPD-1-017','energy',i);
 const rice3=hold(s,0,'UPD-1-026');
 const haru3=hold(s,0,'UPD-1-017');
 onlyHand(s,0,[rice3,haru3]);
 s.umaHandRetire[0]['ハルウララ']=113;
 s=act(s,a=>a.type==='play'&&a.uid===rice3.uid);
 s=act(s,a=>a.type==='uma'&&a.mode==='discard'&&a.uid===haru3.uid);
 s=act(s,a=>a.mode==='skip');
 assert.equal(legalUniversalActions(pack,s).some(a=>a.mode==='payOne'),false);
 assert.equal(s.players[0].front.some(c=>c?.uid===haru3.uid),false);
 assert.equal(assertUniversalMatch(pack,s),true);
});

test('the needle event needs a character and does not spend AP without one',()=>{
 const counts=deckOf({'UPD-1-030':2,'UPD-1-017':4,'UPD-1-049':4});
 let s=reach(counts,99);
 for(const ap of s.players[0].apCards)ap.ready=true;
 const event=hold(s,0,'UPD-1-030');
 onlyHand(s,0,[event]);
 assert.equal(legalUniversalActions(pack,s).some(a=>a.type==='event'&&a.uid===event.uid),false);
 assert.equal(s.players[0].apCards.every(c=>c.ready),true);
 for(let i=0;i<3;i++)seat(s,0,'UPD-1-017','energy',i);
 const high=[];
 for(let i=0;i<2;i++)high.push(take(s,0,'UPD-1-049'));
 for(const card of high)s.players[0].deck.unshift(card);
 const target=s.players[0].energy[0];
 s=act(s,a=>a.type==='event'&&a.uid===event.uid);
 s=act(s,a=>a.mode==='revealPick'&&a.uid===target.uid);
 assert.equal(universalPrivateChoices(pack,s,0).inspected.length,2);
 s=act(s,a=>a.mode==='toBottom');
 s=act(s,a=>a.mode==='toBottom');
 assert.equal(s.players[0].energy[0],null);
 assert.equal(s.players[0].outside.some(c=>c.uid===target.uid),true);
 assert.equal(high.every(c=>s.players[0].deck.some(card=>card.uid===c.uid)),true);
 assert.equal(assertUniversalMatch(pack,s),true);
});

test('the opponent chooses the shift, and a full energy line removes',()=>{
 const counts=deckOf({'UPD-1-049':2,'UPD-1-002':4,'UPD-1-004':4,'UPD-1-042':4});
 let s=reach(counts,100);
 const brian=seat(s,0,'UPD-1-049','front',0);
 const low=seat(s,1,'UPD-1-002','front',0);
 const higher=seat(s,1,'UPD-1-004','energy',0);
 s.phase='attack';
 s=act(s,a=>a.type==='attack'&&a.uid===brian.uid);
 if(s.pending?.kind==='block')s=act(s,a=>a.type==='passBlock'||a.mode==='pass'||a.type==='declineBlock',1);
 s=act(s,a=>a.mode==='shiftPick'&&a.uid===low.uid);
 assert.equal(s.pending.player,1);
 assert.equal(universalPrivateChoices(pack,s,0),null);
 const swap=legalUniversalActions(pack,s,1).find(a=>a.mode==='oppSwap'&&a.uid===higher.uid);
 assert.ok(swap);
 assert.match(uiActionLabel(swap,{pack,state:s}),/交換/);
 s=act(s,a=>a.mode==='oppSwap'&&a.uid===higher.uid,1);
 assert.equal(s.players[1].front[0].uid,higher.uid);
 assert.equal(s.players[1].energy[0].uid,low.uid);
 assert.equal(assertUniversalMatch(pack,s),true);
});

test('distinct rest entry uses an empty cell and a zero-gen aura is green only while raided',()=>{
 const counts=deckOf({'UPD-1-048':2,'UPD-1-044':4,'UPD-1-042':4,'UPD-1-036':4,'UPD-1-034':4});
 let s=reach(counts,101);
 for(let i=0;i<4;i++)seat(s,0,'UPD-1-042','energy',i);
 const host=seat(s,0,'UPD-1-044','front',0);
 const rudolf=hold(s,0,'UPD-1-048');
 const zero=hold(s,0,'UPD-1-036');
 onlyHand(s,0,[rudolf,zero]);
 s=act(s,a=>a.type==='raid'&&a.uid===rudolf.uid&&a.baseUid===host.uid);
 s=act(s,a=>a.mode==='deployPick'&&a.uid===zero.uid);
 const slots=legalUniversalActions(pack,s);
 assert.equal(slots.some(a=>a.replaceUid),false);
 assert.ok(slots.some(a=>a.mode==='emptySlot'));
 assert.match(uiActionLabel(slots.find(a=>a.mode==='emptySlot'),{pack,state:s}),/空位/);
 s=act(s,a=>a.mode==='emptySlot'&&a.line==='front');
 if(s.pending?.mode==='distinct')s=act(s,a=>a.mode==='skip');
 if(s.pending?.mode==='wake')s=act(s,a=>a.mode==='skip');
 assert.equal(s.players[0].front.some(c=>c?.uid===zero.uid),true);
 assert.equal(s.players[0].energy.every(Boolean),true);
 const green=deckOf({'UPD-1-081':2,'UPD-1-078':4,'UPD-1-107':4,'UPD-1-002':4});
 s=reach(green,102);
 const quiet=seat(s,0,'UPD-1-081','front',0);
 const fuel=seat(s,0,'UPD-1-107','energy',0);
 assert.equal(universalEnergyByColor(pack,s,0).green||0,0);
 bury(s,0,quiet,'UPD-1-078');
 assert.equal(universalEnergyByColor(pack,s,0).green,2);
 quiet.faceDown=true;
 assert.equal(universalEnergyByColor(pack,s,0).green||0,0);
 assert.equal(fuel.cardId,'UPD-1-107');
 assert.equal(assertUniversalMatch(pack,s),true);
});

// UPD-1-081: Q2532 uses printed generation, Q2533 explicitly stacks two
// face-up front Raids. The source also meets its own printed-zero condition.
test('Suzuka aura gives each printed-zero field card live front energy and public production',()=>{
 const counts=deckOf({'UPD-1-081':4,'UPD-1-078':4,'UPD-1-107':4,'UPD-1-079':4,'UPD-1-082':4});
 const s=reach(counts,3081);
 const source=seat(s,0,'UPD-1-081','front',0);
 bury(s,0,source,'UPD-1-078');
 const sky=seat(s,0,'UPD-1-107','front',1);
 const printedOne=seat(s,0,'UPD-1-078','front',2);
 const zeroEnergy=seat(s,0,'UPD-1-107','energy',0);
 const vanilla=seat(s,0,'UPD-1-079','energy',1);
 const printedOneEnergy=seat(s,0,'UPD-1-082','energy',2);
 source.ready=false;
 sky.ready=false;
 assert.equal(universalCardEnergy(pack,s,0,source),1,'the Raid grants itself energy');
 for(const c of [sky,zeroEnergy,vanilla])assert.equal(universalCardEnergy(pack,s,0,c),1);
 assert.equal(universalCardEnergy(pack,s,0,printedOne),0,'printed generation 1 is not a front producer');
 assert.equal(universalCardEnergy(pack,s,0,printedOneEnergy),1,'required energy 0 does not mean generation 0');
 assert.equal(universalEnergyByColor(pack,s,0).green,5);
 const view=universalPublicView(pack,s,1);
 assert.deepEqual(view.players[0].front.slice(0,3).map(c=>c.produces),[1,1,undefined]);
 assert.deepEqual(view.players[0].energy.slice(0,3).map(c=>c.produces),[1,1,1]);
 assert.equal(view.players[0].energyTotal,5);
 assert.equal(view.players[0].hand,null,'production does not expose the opponent hand');
 assert.equal(assertUniversalMatch(pack,s),true);
});

test('Q2533 two Suzuka Raids stack per printed-zero physical card',()=>{
 const counts=deckOf({'UPD-1-081':4,'UPD-1-078':4,'UPD-1-107':4,'UPD-1-079':4,'UPD-1-082':4});
 const s=reach(counts,3082);
 const sources=[0,1].map(slot=>seat(s,0,'UPD-1-081','front',slot));
 for(const c of sources)bury(s,0,c,'UPD-1-078');
 const sky=seat(s,0,'UPD-1-107','front',2);
 const vanilla=seat(s,0,'UPD-1-079','energy',0);
 const one=seat(s,0,'UPD-1-082','energy',1);
 for(const c of [...sources,sky,vanilla])assert.equal(universalCardEnergy(pack,s,0,c),2);
 assert.equal(universalEnergyByColor(pack,s,0).green,9);
 assert.equal(universalPublicView(pack,s).players[0].energyTotal,9);
 assert.equal(assertUniversalMatch(pack,s),true);
 // Arithmetic-only fixture: Uma's deck has no energy-doubling print. Do not
 // pass a synthetic grant off as a legal persisted match or weaken its guard.
 const doubled=structuredClone(s);
 doubled.energyDoubles[0]=1;
 for(const c of [...sources,sky,vanilla])assert.equal(universalCardEnergy(pack,doubled,0,c),4);
 assert.equal(universalCardEnergy(pack,doubled,0,one),2);
 assert.equal(universalEnergyByColor(pack,doubled,0).green,18);
});

test('Suzuka aura follows live source line, Raid, suppression and UID without disabling a recipient',()=>{
 const counts=deckOf({'UPD-1-081':4,'UPD-1-078':4,'UPD-1-107':4});
 const s=reach(counts,3083);
 const source=seat(s,0,'UPD-1-081','front',0);
 bury(s,0,source,'UPD-1-078');
 const sky=seat(s,0,'UPD-1-107','front',1);
 const stale={...sky};
 grantContinuousState(s,{kind:'originalEffectsDisabled',controller:0,sourceUid:sky.uid,
  targetUid:sky.uid,until:{player:0,phase:'attack',edge:'start'},sourceLinked:false});
 assert.equal(universalCardEnergy(pack,s,0,stale),1,'recipient original text loss does not erase the external aura');
 s.players[0].front[0]=null;
 s.players[0].energy[0]=source;
 assert.equal(universalCardEnergy(pack,s,0,stale),0,'the source must remain on the front');
 s.players[0].energy[0]=null;
 s.players[0].front[0]=source;
 source.faceDown=true;
 assert.equal(universalEnergyByColor(pack,s,0).green||0,0);
 source.faceDown=false;
 const base=source.stack.pop();
 s.players[0].outside.push(base);
 assert.equal(universalCardEnergy(pack,s,0,stale),0,'ordinary play does not unlock Raid text');
 source.stack.push(s.players[0].outside.pop());
 grantContinuousState(s,{kind:'originalEffectsDisabled',controller:0,sourceUid:source.uid,
  targetUid:source.uid,until:{player:0,phase:'attack',edge:'start'},sourceLinked:false});
 assert.equal(universalEnergyByColor(pack,s,0).green||0,0,'source suppression removes the aura');
 s.players[0].front[1]=null;
 s.players[0].outside.push(sky);
 assert.equal(universalCardEnergy(pack,s,0,stale),0,'an old UID reference cannot produce after leaving');
 assert.equal(assertUniversalMatch(pack,s),true);
});

test('Suzuka aura uses printed zero even after UPD-1-080 gains its own energy',()=>{
 const counts=deckOf({'UPD-1-081':4,'UPD-1-078':4,'UPD-1-080':4,'UPD-1-107':4});
 let s=reach(counts,3084);
 const source=seat(s,0,'UPD-1-081','front',0);
 bury(s,0,source,'UPD-1-078');
 const exclusive=seat(s,0,'UPD-1-080','front',1);
 const exclusiveEnergy=seat(s,0,'UPD-1-080','energy',0);
 assert.equal(universalCardEnergy(pack,s,0,exclusive),2);
 assert.equal(universalCardEnergy(pack,s,0,exclusiveEnergy),2);
 const sky=seat(s,0,'UPD-1-107','front',2);
 assert.equal(universalCardEnergy(pack,s,0,exclusive),1,'another name stops only the exclusive printed ability');
 assert.equal(universalCardEnergy(pack,s,0,exclusiveEnergy),1);
 assert.equal(universalCardEnergy(pack,s,0,sky),1);
 const toPlay=hold(s,0,'UPD-1-078');
 s=act(s,a=>a.type==='play'&&a.uid===toPlay.uid&&a.line==='energy'&&a.slot===1);
 assert.equal(universalEnergyByColor(pack,s,0).green,5,'paid play uses the same production as the public view');
 assert.equal(assertUniversalMatch(pack,s),true);
});

test('Suzuka aura never changes the recipient printed color or lends energy across players',()=>{
 // A color-variant fixture exercises the shared color accounting; it is not
 // a claim that the real green UPD-1-107 is printed blue.
 const mixed={...pack,cards:{...pack.cards,'UPD-1-107':{...pack.cards['UPD-1-107'],color:'blue'}}};
 const counts=deckOf({'UPD-1-081':4,'UPD-1-078':4,'UPD-1-107':4});
 const s=reach(counts,3085);
 const source=seat(s,0,'UPD-1-081','front',0);
 bury(s,0,source,'UPD-1-078');
 const blue=seat(s,0,'UPD-1-107','front',1);
 const enemy=seat(s,1,'UPD-1-107','front',0);
 assert.equal(universalCardEnergy(mixed,s,0,blue),1);
 assert.equal(universalEnergyByColor(mixed,s,0).green,2);
 assert.equal(universalEnergyByColor(mixed,s,0).blue||0,0,'the extra pip is green regardless of printed color');
 assert.equal(universalCardEnergy(mixed,s,1,enemy),0);
 assert.equal(mixed.cards[blue.cardId].color,'blue');
 s.players[0].front[1]=null;
 s.players[0].energy[0]=blue;
 blue.buffs.push({energy:2,color:'blue',untilTurn:s.turn});
 assert.equal(universalCardEnergy(mixed,s,0,blue),3);
 assert.deepEqual({...universalEnergyByColor(mixed,s,0)},{green:2,blue:2});
 assert.equal(assertUniversalMatch(mixed,s),true);
});

test('step and impact null stay inside the raid frame',()=>{
 const counts=deckOf({'UPD-1-014':2,'UPD-1-011':4,'UPD-1-090':2,'UPD-1-088':4});
 let s=reach(counts,103);
 const cross=seat(s,0,'UPD-1-014','front',0);
 s.phase='move';
 assert.equal(legalUniversalActions(pack,s).some(a=>a.type==='step'&&a.uid===cross.uid),false);
 bury(s,0,cross,'UPD-1-011');
 assert.equal(legalUniversalActions(pack,s).some(a=>a.type==='step'&&a.uid===cross.uid),true);
 const scarlet=seat(s,0,'UPD-1-090','front',1);
 assert.equal(universalImpactNull(pack,s,scarlet),false);
 bury(s,0,scarlet,'UPD-1-088');
 assert.equal(universalImpactNull(pack,s,scarlet),true);
 assert.equal(assertUniversalMatch(pack,s),true);
});

// Reported Rice Shower / Haru Urara / Teio interactions. These use actual
// printed programs and physical UIDs, including both sides of each gate.
for(const readyAp of [0,3])test('UPD-1-025 pays REST and two hand cards, without AP ('+readyAp+' ready)',()=>{
 const counts=deckOf({'UPD-1-025':2,'UPD-1-027':2,'UPD-1-024':4,'UPD-1-002':4});
 let s=reach(counts,201);
 const rice=seat(s,0,'UPD-1-025','energy',0);
 const ally=seat(s,0,'UPD-1-002','front',0);
 const raided=seat(s,0,'UPD-1-027','front',1);
 bury(s,0,raided,'UPD-1-024');
 ally.ready=false;
 const costs=[take(s,0,'UPD-1-002'),take(s,0,'UPD-1-002')];
 onlyHand(s,0,costs);
 for(const [i,ap] of s.players[0].apCards.entries())ap.ready=i<readyAp;
 s=act(s,a=>a.type==='activate'&&a.uid===rice.uid);
 assert.equal(s.players[0].apCards.filter(c=>c.ready).length,readyAp);
 assert.equal(s.players[0].energy[0].ready,false);
 for(const cost of costs)s=act(s,a=>a.mode==='discard'&&a.uid===cost.uid);
 s=act(s,a=>a.mode==='active'&&a.uid===ally.uid);
 s=act(s,a=>a.mode==='buff'&&a.uid===ally.uid);
 assert.equal(s.players[0].front[0].ready,true);
 assert.equal(universalBp(pack,s,s.players[0].front[0]),3000);
 assert.equal(costs.every(c=>s.players[0].outside.some(x=>x.uid===c.uid)),true);
 assert.equal(s.players[0].apCards.filter(c=>c.ready).length,readyAp);
 s=act(s,a=>a.type==='activate'&&a.uid===raided.uid);
 assert.equal(s.players[0].front[1].sniperGranted.turn,s.turn);
 assert.equal(s.players[0].apCards.filter(c=>c.ready).length,readyAp);
 assert.equal(legalUniversalActions(pack,s).some(a=>a.type==='activate'&&a.uid===raided.uid),false);
 assert.equal(assertUniversalMatch(pack,s),true);
});

test('a Haru Urara draw waits until Rice Shower completes its two-card cost and choices',()=>{
 const counts=deckOf({'UPD-1-025':2,'UPD-1-016':4,'UPD-1-002':4});
 let s=reach(counts,205);
 const rice=seat(s,0,'UPD-1-025','front',0);
 const ally=seat(s,0,'UPD-1-002','front',1);
 const haru=take(s,0,'UPD-1-016'),ordinary=take(s,0,'UPD-1-002');
 onlyHand(s,0,[haru,ordinary]);
 const top=s.players[0].deck[0].uid;
 quietAp(s);
 s=act(s,a=>a.type==='activate'&&a.uid===rice.uid);
 s=act(s,a=>a.mode==='discard'&&a.uid===haru.uid);
 assert.deepEqual(s.players[0].hand.map(c=>c.uid),[ordinary.uid]);
 assert.equal(s.players[0].deck[0].uid,top);
 s=act(s,a=>a.mode==='discard'&&a.uid===ordinary.uid);
 assert.equal(s.players[0].hand.length,0);
 assert.equal(fieldChoice(universalPublicView(pack,s,0),legalUniversalActions(pack,s)).skip.mode,'skipActive');
 s=act(s,a=>a.mode==='skipActive');
 s=act(s,a=>a.mode==='buff'&&a.uid===ally.uid);
 assert.deepEqual(s.players[0].hand.map(c=>c.uid),[top]);
 assert.equal(assertUniversalMatch(pack,s),true);
});

test('UPD-1-111 can earn its second attack with no ready AP, and only once',()=>{
 const counts=deckOf({'UPD-1-111':2,'UPD-1-002':4});
 let s=reach(counts,202);
 const rice=seat(s,0,'UPD-1-111','front',0);
 const ally=seat(s,0,'UPD-1-002','front',1);
 onlyHand(s,0,[]);
 quietAp(s);
 s=act(s,a=>a.type==='activate'&&a.uid===rice.uid);
 s=act(s,a=>a.mode==='restOther'&&a.uid===ally.uid);
 assert.equal(s.players[0].front[1].ready,false);
 assert.equal(s.players[0].front[0].readyOnAttackGranted.turn,s.turn);
 assert.equal(legalUniversalActions(pack,s).some(a=>a.type==='activate'&&a.uid===rice.uid),false);
 assert.equal(s.players[0].apCards.some(c=>c.ready),false);
 assert.equal(assertUniversalMatch(pack,s),true);
});

test('UPD-1-026 dumps the existing hand, then UPD-1-016 leaves its earned draws in hand',()=>{
 const counts=deckOf({'UPD-1-026':2,'UPD-1-016':4,'UPD-1-002':4,'UPD-1-004':4});
 let s=reach(counts,203);
 for(let i=0;i<3;i++)seat(s,0,'UPD-1-004','energy',i);
 const rice=hold(s,0,'UPD-1-026');
 onlyHand(s,0,[rice]);
 s=act(s,a=>a.type==='play'&&a.uid===rice.uid&&a.line==='front');
 s=act(s,a=>a.mode==='discard');
 s=act(s,a=>a.mode==='payDump');
 s=act(s,a=>a.mode==='discard');
 const haru=take(s,0,'UPD-1-016');
 const haru2=take(s,0,'UPD-1-016');
 const ordinary=take(s,0,'UPD-1-002');
 onlyHand(s,0,[haru,ordinary,haru2]);
 const drawn=s.players[0].deck.slice(0,2).map(c=>c.uid);
 const before=s.players[0].deck.length;
 s=act(s,a=>a.type==='next');
 assert.equal(s.phase,'attack');
 assert.deepEqual(s.players[0].hand.map(c=>c.uid),drawn);
 assert.equal(s.players[0].deck.length,before-2);
 assert.equal([haru,ordinary,haru2].every(c=>s.players[0].outside.some(x=>x.uid===c.uid)),true);
 assert.equal(s.umaDumpHand,null);
 assert.equal(assertUniversalMatch(pack,s),true);
});

for(const handCount of [5,6])test('UPD-1-060 uses Teio current deck energy with '+handCount+' hand cards',()=>{
 const counts=deckOf({'UPD-1-060':2,'UPD-1-057':2,'UPD-1-039':2,'UPD-1-042':4});
 let s=reach(counts,204);
 for(let i=0;i<3;i++)seat(s,0,'UPD-1-042','energy',i);
 const base=seat(s,0,'UPD-1-057','front',0);
 const mcqueen=hold(s,0,'UPD-1-060');
 const teio=take(s,0,'UPD-1-039');
 s.players[0].deck.push(...s.players[0].hand.filter(c=>c.uid!==mcqueen.uid));
 s.players[0].hand=[mcqueen,...s.players[0].deck.splice(0,handCount)];
 s.players[0].deck.push(teio);
 s=act(s,a=>a.type==='raid'&&a.uid===mcqueen.uid&&a.baseUid===base.uid);
 assert.equal(s.players[0].hand.length,handCount);
 assert.equal(effectiveRequiredEnergy(pack,s,teio),handCount>=6?4:7);
 const inspected=universalPrivateChoices(pack,s,0).inspected;
 assert.ok(inspected.some(c=>c.uid===teio.uid));
 const eligible=legalUniversalActions(pack,s).some(a=>a.mode==='pick'&&a.uid===teio.uid);
 assert.equal(eligible,handCount>=6);
 if(eligible){
  s=act(s,a=>a.mode==='pick'&&a.uid===teio.uid);
  s=act(s,a=>a.mode==='fieldSlot'&&a.line==='front'&&a.slot===1);
  while(s.pending)s=act(s,a=>a.mode==='toBottom'||a.mode==='skipTake');
  assert.equal(s.players[0].front[1].uid,teio.uid);
  assert.equal(s.players[0].front[1].ready,true);
  assert.equal(universalImpact(pack,s,s.players[0].front[1]),1);
  assert.equal(universalPrivateChoices(pack,s,1),null);
 }
 assert.equal(assertUniversalMatch(pack,s),true);
});

 // The two printed line-change effects on the face-up Raid must finish at
 // the actual move, not at the next phase or after the turn changes.
for(const rested of [0,1,2])test('UPD-1-014 move opens REST immediately only with <=1 resting enemy ('+rested+')',()=>{
 const counts=deckOf({'UPD-1-014':2,'UPD-1-011':4,'UPD-1-002':4});
 let s=reach(counts,4014+rested);
 const cross=seat(s,0,'UPD-1-014','energy',0);bury(s,0,cross,'UPD-1-011');
 const foes=[0,1,2].map(i=>seat(s,1,'UPD-1-002','front',i));
 for(let i=0;i<rested;i++)foes[i].ready=false;
 const energyOnly=seat(s,1,'UPD-1-002','energy',0);
 s.phase='move';
 const turn=s.turn;
 s=act(s,a=>a.type==='move'&&a.uid===cross.uid&&a.slot===0);
 assert.equal(s.players[0].front[0].uid,cross.uid);
 assert.equal(s.phase,'move');
 assert.equal(s.turn,turn);
 if(rested<=1){
  assert.equal(s.pending?.kind,'effect-rest-bp');
  assert.equal(s.pending.sourceUid,cross.uid);
  const choices=legalUniversalActions(pack,s);
  assert.ok(choices.some(a=>a.type==='chooseRestBp'&&a.uid===null));
  assert.equal(choices.some(a=>a.type==='next'||a.uid===energyOnly.uid),false);
  const chosen=choices.find(a=>a.type==='chooseRestBp'&&a.uid===foes[2].uid);
  assert.ok(chosen);
  assert.match(uiActionLabel(chosen,{pack,state:s}),/休息/);
  s=act(s,a=>a.type==='chooseRestBp'&&a.uid===foes[2].uid);
  assert.equal(s.players[1].front[2].ready,false);
 }else{
  assert.equal(s.pending,null);
  assert.equal(s.players[1].front[2].ready,true);
 }
 assert.equal(s.players[1].energy[0].ready,true);
 assert.equal(s.effectQueue.length,0);
 assert.equal(assertUniversalMatch(pack,s),true);
});

test('UPD-1-014 normal play has no Raid-frame REST trigger, and Raid STEP draws immediately',()=>{
 const counts=deckOf({'UPD-1-014':2,'UPD-1-011':4,'UPD-1-002':4});
 let s=reach(counts,4018);
 const plain=seat(s,0,'UPD-1-014','energy',0);
 const raid=seat(s,0,'UPD-1-014','front',0);bury(s,0,raid,'UPD-1-011');
 seat(s,1,'UPD-1-002','front',0);
 s.phase='move';
 s=act(s,a=>a.type==='move'&&a.uid===plain.uid&&a.slot===1);
 assert.equal(s.pending,null);
 assert.equal(s.players[1].front[0].ready,true);
 const hand=s.players[0].hand.length;
 s=act(s,a=>a.type==='step'&&a.uid===raid.uid&&a.slot===0);
 assert.equal(s.players[0].energy[0].uid,raid.uid);
 assert.equal(s.players[0].hand.length,hand+1);
 assert.equal(s.pending,null);
 assert.equal(s.effectQueue.length,0);
 assert.equal(assertUniversalMatch(pack,s),true);
});

for(const decline of [false,true])test('UPD-1-006 moving UPD-1-014 at attack end resolves REST before turn advance (skip='+decline+')',()=>{
 const counts=deckOf({'UPD-1-006':2,'UPD-1-004':4,'UPD-1-014':2,'UPD-1-011':4,'UPD-1-002':4});
 let s=reach(counts,4020+Number(decline));
 const oguri=seat(s,0,'UPD-1-006','front',0);bury(s,0,oguri,'UPD-1-004');
 const cross=seat(s,0,'UPD-1-014','energy',0);bury(s,0,cross,'UPD-1-011');
 const foe=seat(s,1,'UPD-1-002','front',0);
 // Keep the end-hand-limit choice open so the opponent's next-turn
 // refresh cannot hide whether REST was actually applied.
 while(s.players[0].hand.length<9)s.players[0].hand.push(s.players[0].deck.pop());
 s.phase='attack';
 const turn=s.turn;
 s=act(s,a=>a.type==='next');
 s=act(s,a=>a.mode==='massPick'&&a.uid===cross.uid);
 s=act(s,a=>a.mode==='massConfirm');
 s=act(s,a=>a.mode==='fieldSlot'&&a.line==='front'&&a.slot===1);
 assert.equal(s.players[0].front[1].uid,cross.uid);
 assert.equal(s.turn,turn);
 assert.equal(s.phase,'attack');
 assert.equal(s.pending?.kind,'effect-rest-bp');
 assert.equal(s.pending.sourceUid,cross.uid);
 s=act(s,a=>a.type==='chooseRestBp'&&a.uid===(decline?null:foe.uid));
 assert.equal(s.turn,turn);
 assert.equal(s.active,0);
 assert.equal(s.pending?.kind,'end-hand-limit');
 assert.equal(s.players[1].front[0].ready,decline);
 assert.equal(assertUniversalMatch(pack,s),true);
});

// FAQ Q757: a Raid from ENERGY onto FRONT is a move by the new Raid,
// even though its physical card came from hand or LIFE.
for(const rested of [0,1,2])test('UPD-1-014 paid Raid onto front earns REST when legal (enemy REST='+rested+')',()=>{
 const counts=deckOf({'UPD-1-014':2,'UPD-1-011':4,'UPD-1-002':4});
 let s=reach(counts,4114+rested);
 const base=seat(s,0,'UPD-1-011','energy',0);
 for(let i=1;i<=3;i++)seat(s,0,'UPD-1-002','energy',i);
 const foes=[0,1,2].map(i=>seat(s,1,'UPD-1-002','front',i));
 for(let i=0;i<rested;i++)foes[i].ready=false;
 const top=hold(s,0,'UPD-1-014');
 const beforeAp=s.players[0].apCards.filter(c=>c.ready).length;
 s=act(s,a=>a.type==='raid'&&a.uid===top.uid&&a.baseUid===base.uid&&a.line!=='energy'&&a.slot===0);
 assert.equal(s.players[0].front[0].uid,top.uid);
 assert.equal(s.players[0].front[0].stack[0].uid,base.uid);
 assert.equal(s.players[0].energy[0],null);
 assert.equal(s.players[0].apCards.filter(c=>c.ready).length,beforeAp-1);
 if(rested<=1){
  assert.equal(s.pending?.kind,'effect-rest-bp');
  assert.equal(s.pending.sourceUid,top.uid);
  s=act(s,a=>a.type==='chooseRestBp'&&a.uid===foes[2].uid);
  assert.equal(s.players[1].front[2].ready,false);
 }else{
  assert.equal(s.pending,null);
  assert.equal(s.players[1].front[2].ready,true);
 }
 assert.equal(s.effectQueue.length,0);
 assert.equal(assertUniversalMatch(pack,s),true);
});

for(const line of ['energy','front'])test('UPD-1-014 Raid staying in '+line+' does not earn a movement effect',()=>{
 const counts=deckOf({'UPD-1-014':2,'UPD-1-011':4,'UPD-1-002':4});
 let s=reach(counts,4120+(line==='front'?1:0));
 const base=seat(s,0,'UPD-1-011',line,0);
 for(let i=line==='energy'?1:0;i<4;i++)seat(s,0,'UPD-1-002','energy',i);
 seat(s,1,'UPD-1-002','front',0);
 const top=hold(s,0,'UPD-1-014');
 s=act(s,a=>a.type==='raid'&&a.uid===top.uid&&a.baseUid===base.uid&&(a.line||'front')===line&&a.slot===0);
 assert.equal(s.players[0][line][0].uid,top.uid);
 assert.equal(s.players[1].front[0].ready,true);
 assert.equal(s.pending,null);
 assert.equal(s.effectQueue.length,0);
 assert.equal(assertUniversalMatch(pack,s),true);
});

test('UPD-1-014 LIFE Raid moving to front can REST another attacking-side character during the opponent turn',()=>{
 const counts=deckOf({'UPD-1-014':2,'UPD-1-011':4,'UPD-1-002':4});
 let s=reach(counts,4122);
 const attacker=seat(s,0,'UPD-1-002','front',0);
 const victim=seat(s,0,'UPD-1-002','front',1);
 const base=seat(s,1,'UPD-1-011','energy',0);
 for(let i=1;i<4;i++)seat(s,1,'UPD-1-002','energy',i);
 const lifeCount=s.players[1].life.length;
 const top=take(s,1,'UPD-1-014');
 if(s.players[1].life.length===lifeCount)s.players[1].deck.push(s.players[1].life.shift());
 s.players[1].life.unshift(top);
 const beforeAp=s.players[1].apCards.filter(c=>c.ready).length;
 s.phase='attack';
 s=act(s,a=>a.type==='attack'&&a.uid===attacker.uid,0);
 s=act(s,a=>a.type==='chooseBlock'&&a.uid===null,1);
 assert.equal(s.pending?.kind,'life-trigger');
 assert.equal(s.pending.uid,top.uid);
 s=act(s,a=>a.type==='chooseTrigger'&&a.mode==='raid'&&a.baseUid===base.uid&&a.line==='front'&&a.slot===0,1);
 assert.equal(s.players[1].front[0].uid,top.uid);
 assert.equal(s.active,0);
 assert.equal(s.pending?.kind,'effect-rest-bp');
 assert.equal(s.pending.player,1);
 s=act(s,a=>a.type==='chooseRestBp'&&a.uid===victim.uid,1);
 assert.equal(s.players[0].front[1].ready,false);
 assert.equal(s.players[1].apCards.filter(c=>c.ready).length,beforeAp);
 assert.equal(s.pending,null);
 assert.equal(assertUniversalMatch(pack,s),true);
});

// UA59BT/UPD-1-039: "other" hand cards exclude the physical Teio itself.
for(const otherCount of [5,6])test('UPD-1-039 hand play at 4 blue energy with '+otherCount+' other hand cards',()=>{
 const counts=deckOf({'UPD-1-039':2,'UPD-1-042':4,'UPD-1-036':4});
 let s=reach(counts,3900+otherCount);
 for(let i=0;i<2;i++)seat(s,0,'UPD-1-042','energy',i);
 assert.equal(universalEnergyByColor(pack,s,0).blue,4);
 const teio=hold(s,0,'UPD-1-039');
 while(s.players[0].hand.length<otherCount+1)s.players[0].hand.push(s.players[0].deck.pop());
 onlyHand(s,0,[teio,...s.players[0].hand.filter(c=>c.uid!==teio.uid).slice(0,otherCount)]);
 const expected=otherCount===6?4:7;
 assert.equal(effectiveRequiredEnergy(pack,s,teio),expected);
 assert.equal(effectiveHandRequiredEnergy(pack,s,0,pack.cards[teio.cardId],teio),expected);
 assert.equal(pack.cards[teio.cardId].energy,7,'the printed cost does not change');
 assert.equal(universalPublicView(pack,s,0).players[0].hand.find(c=>c.uid===teio.uid).currentRequiredEnergy,expected);
 assert.equal(universalPublicView(pack,s,1).players[0].hand,null);
 assert.equal(JSON.stringify(universalPublicView(pack,s,1)).includes(teio.uid),false);
 const action=legalUniversalActions(pack,s).find(a=>a.type==='play'&&a.uid===teio.uid&&a.line==='front');
 assert.equal(!!action,otherCount===6);
 if(action){
  const ap=s.players[0].apCards.filter(c=>c.ready).length;
  s=dispatchUniversalAction(pack,s,action);
  const live=s.players[0].front.find(c=>c?.uid===teio.uid);
  assert.ok(live?.ready);
  assert.equal(s.players[0].apCards.filter(c=>c.ready).length,ap-1);
  assert.equal(effectiveRequiredEnergy(pack,s,live),4);
  assert.equal(universalPublicView(pack,s,1).players[0].front.find(c=>c?.uid===teio.uid).currentRequiredEnergy,4);
  s.players[0].deck.push(s.players[0].hand.pop());
  assert.equal(effectiveRequiredEnergy(pack,s,live),7);
  assert.equal(universalPublicView(pack,s,0).players[0].front.find(c=>c?.uid===teio.uid).currentRequiredEnergy,7);
 }
 assert.equal(assertUniversalMatch(pack,s),true);
});


test('UPD-1-034 Chinese effect identifies itself and attack-end move remains optional',()=>{
 const printed=updCatalog().byId.get('UPD-1-034');
 assert.match(printed.effect,/可將此角色移動到前線/);
 assert.doesNotMatch(printed.effect,/[?？]/);
 const counts=deckOf({'UPD-1-034':4,'UPD-1-002':4});
 for(const move of [false,true]){
  let s=reach(counts,3400+Number(move));
  const ship=seat(s,0,'UPD-1-034','energy',0);
  ship.ready=false;
  // A second attack-end mover keeps resolution open before the normal end refresh.
  const other=seat(s,0,'UPD-1-034','energy',1);
  s.phase='attack';
  s=dispatchUniversalAction(pack,s,{type:'next'});
  assert.equal(s.pending.kind,'effect-line-move');
  assert.deepEqual(s.pending.choices,[ship.uid],'only Gold Ship itself can move');
  s=act(s,a=>a.type==='chooseLineMove'&&a.uid===(move?ship.uid:null));
  if(move)s=act(s,a=>a.type==='chooseLineSlot'&&a.slot===0);
  assert.equal(s.pending?.kind,'effect-line-move');
  assert.deepEqual(s.pending.choices,[other.uid]);
  const shipAfter=s.players[0][move?'front':'energy'][0];
  assert.equal(shipAfter.uid,ship.uid);
  assert.equal(shipAfter.ready,false,'moving does not ready the character');
  assert.equal(s.players[0].energy[1].uid,other.uid);
  s=act(s,a=>a.type==='chooseLineMove'&&a.uid===null);
  assert.equal(assertUniversalMatch(pack,s),true);
 }
});


// Regression for the reported online room: after Palmer's entry the deck
// remainder used to exist at the top and could be drawn, leaving a legal
// toBottom button that the server rejected with Illegal deck order.
for(const retire of [false,true])test('UPD-1-060 online: finish deck-bottom ordering before Palmer '+(retire?'retires and draws 2':'declines retirement'),()=>{
 const counts=deckOf({'UPD-1-060':2,'UPD-1-057':2,'UPD-1-059':2,'UPD-1-055':2,'UPD-1-042':4});
 const s=reach(counts,710);
 for(let i=0;i<3;i++)seat(s,0,'UPD-1-042','energy',i);
 const base=seat(s,0,'UPD-1-057','front',0),raid=hold(s,0,'UPD-1-060');
 const palmer=take(s,0,'UPD-1-055'),queen=take(s,0,'UPD-1-059');
 s.players[0].deck.push(queen,palmer);
 const originalDeck=s.players[0].deck.map(c=>c.uid);
 let room={code:'ABCD2345',status:'playing',revision:1,first:0,match:s,log:[],updatedAt:1,
  seats:[0,1].map(side=>({userId:'user'+side,username:'玩家'+side,title:'upd',battleCounts:counts}))};
 const repos={pruneRooms(){},loadRoom:()=>structuredClone(room),saveRoom:r=>{room=structuredClone(r);}};
 const view=seat=>dispatchRoom(repos,{op:'view',code:room.code,userId:'user'+seat},2).public;
 const choose=predicate=>{
  const before=view(0);
  const action=before.choices.find(predicate);
  assert.ok(action,JSON.stringify(before.choices));
  return dispatchRoom(repos,{op:'act',code:room.code,userId:'user0',index:action.index},3).public;
 };
 let mine=choose(a=>a.type==='raid'&&a.uid===raid.uid&&a.baseUid===base.uid&&a.slot===0);
 assert.deepEqual(room.match.players[0].deck.map(c=>c.uid),originalDeck);
 assert.equal(mine.inspection.direction,'bottom');
 assert.equal(mine.inspection.stage,'take');
 assert.deepEqual(mine.inspection.cards.map(c=>c.uid),[queen.uid,palmer.uid]);
 assert.ok(mine.inspection.cards.every(c=>c.actions.length===1));
 assert.ok(mine.choices.some(a=>a.mode==='skipTake'&&a.label==='不登場任何卡'));
 assert.ok(mine.choices.some(a=>a.mode==='pick'&&a.uid===palmer.uid&&a.label.includes('休息狀態登場')));
 assert.equal(view(1).inspection,null);
 mine=choose(a=>a.mode==='pick'&&a.uid===palmer.uid);
 assert.equal(mine.inspection.stage,'restSlot');
 assert.equal(mine.inspection.placementUid,palmer.uid);
 const slots=fieldChoice(mine.view,legalUniversalActions(pack,room.match));
 const seen=universalPrivateChoices(pack,room.match,0).inspected;
 assert.ok(inspectedPlacement(slots,room.match.pending,seen)?.cells.has('front1'));
 assert.equal(inspectedPlacement(slots,room.match.pending,seen.filter(c=>c.uid!==palmer.uid)),null);
 assert.ok(mine.inspection.cards.some(c=>c.uid===palmer.uid));
 assert.ok(mine.choices.every(a=>a.type==='uma'&&a.mode==='fieldSlot'&&!a.uid));
 assert.equal(view(1).inspection,null);
 mine=choose(a=>a.mode==='fieldSlot'&&a.line==='front'&&a.slot===1);
 assert.equal(room.match.players[0].front[1].uid,palmer.uid);
 assert.equal(room.match.players[0].front[1].ready,false);
 assert.equal(mine.inspection.stage,'order');
 assert.deepEqual(mine.inspection.cards.map(c=>c.uid),[queen.uid]);
 assert.equal(view(1).inspection,null);
 mine=choose(a=>a.mode==='toBottom'&&a.uid===queen.uid);
 assert.equal(room.match.players[0].deck.at(-1).uid,queen.uid);
 assert.equal(room.match.pending.kind,'effect-retire-self-draw');
 assert.equal(room.match.pending.sourceUid,palmer.uid);
 const before=room.match.players[0].hand.length;
 mine=choose(a=>a.type==='chooseRetireSelfDraw'&&a.mode===(retire?'retire':'skip'));
 assert.equal(room.match.pending,null);
 assert.equal(room.match.players[0].deck.at(-1).uid,queen.uid);
 assert.equal(room.match.players[0].hand.length,before+(retire?2:0));
 if(retire){
  assert.ok(room.match.players[0].outside.some(c=>c.uid===palmer.uid));
  assert.deepEqual(room.match.players[0].hand.slice(-2).map(c=>c.uid),originalDeck.slice(0,2));
 }else assert.equal(room.match.players[0].front[1].uid,palmer.uid);
 assert.equal(assertUniversalMatch(pack,room.match),true);
});

test('UPD-1-060 may decline entry and return both cards to the actual bottom in either order',()=>{
 const counts=deckOf({'UPD-1-060':2,'UPD-1-057':2,'UPD-1-059':2,'UPD-1-055':2,'UPD-1-042':4});
 let s=reach(counts,711);
 for(let i=0;i<3;i++)seat(s,0,'UPD-1-042','energy',i);
 const base=seat(s,0,'UPD-1-057','front',0),raid=hold(s,0,'UPD-1-060');
 const palmer=take(s,0,'UPD-1-055'),queen=take(s,0,'UPD-1-059');
 s.players[0].deck.push(queen,palmer);
 const unchanged=s.players[0].deck.slice(0,-2).map(c=>c.uid);
 s=act(s,a=>a.type==='raid'&&a.uid===raid.uid&&a.baseUid===base.uid);
 s=act(s,a=>a.mode==='skipTake');
 s=act(s,a=>a.mode==='toBottom'&&a.uid===palmer.uid);
 s=act(s,a=>a.mode==='toBottom'&&a.uid===queen.uid);
 assert.equal(s.pending,null);
 assert.deepEqual(s.players[0].deck.map(c=>c.uid),[...unchanged,palmer.uid,queen.uid]);
 assert.equal(assertUniversalMatch(pack,s),true);
});

// UPD-1-067: the publicly revealed Teio can be selected for REST entry,
// then all legal positions must belong to that already selected instance.
for(const full of [false,true])test('UPD-1-067 online: revealed Teio goes from choice to '+(full?'full-line replacement':'empty-cell placement'),()=>{
 const counts=deckOf({'UPD-1-067':2,'UPD-1-039':2,'UPD-1-042':4,'UPD-1-001':3});
 const s=reach(counts,715);
 for(let i=0;i<3;i++)seat(s,0,'UPD-1-042','energy',i);
 const occupant=seat(s,0,'UPD-1-039','front',0);
 if(full)for(let i=1;i<4;i++)seat(s,0,'UPD-1-001','front',i);
 const teio=take(s,0,'UPD-1-039'),event=hold(s,0,'UPD-1-067');
 s.players[0].deck.push(teio);
 let room={code:'ABCD2345',status:'playing',revision:1,first:0,match:s,log:[],updatedAt:1,
  seats:[0,1].map(side=>({userId:'user'+side,username:'玩家'+side,title:'upd',battleCounts:counts}))};
 const repos={pruneRooms(){},loadRoom:()=>structuredClone(room),saveRoom:r=>{room=structuredClone(r);}};
 const view=seat=>dispatchRoom(repos,{op:'view',code:room.code,userId:'user'+seat},2).public;
 const choose=predicate=>{
  const before=view(0),action=before.choices.find(predicate);
  assert.ok(action,JSON.stringify(before.choices));
  return dispatchRoom(repos,{op:'act',code:room.code,userId:'user0',index:action.index},3).public;
 };
 let mine=choose(a=>a.type==='event'&&a.uid===event.uid);
 assert.equal(mine.inspection.direction,'bottom');
 assert.equal(mine.inspection.stage,'bottomReveal');
 assert.equal(mine.inspection.placementUid,undefined);
 assert.deepEqual(mine.inspection.cards.map(c=>c.uid),[teio.uid]);
 assert.ok(mine.choices.some(a=>a.mode==='toHand'));
 mine=choose(a=>a.mode==='restEnter');
 assert.equal(mine.inspection.stage,'enterSlot');
 assert.equal(mine.inspection.placementUid,teio.uid);
 const slots=fieldChoice(mine.view,legalUniversalActions(pack,room.match));
 assert.ok(inspectedPlacement(slots,room.match.pending,universalPrivateChoices(pack,room.match,0).inspected));
 assert.deepEqual(mine.inspection.cards.map(c=>c.uid),[teio.uid]);
 assert.ok(mine.choices.every(a=>a.type==='uma'&&a.mode==='slot'&&!a.uid));
 assert.equal(view(1).inspection,null);
 assert.equal(view(1).choices.length,0);
 const front=mine.choices.filter(a=>a.line==='front');
 assert.equal(front.length,full?4:3);
 assert.ok(!mine.choices.some(a=>a.line==='energy'&&a.slot<3));
 assert.equal(front.find(a=>a.slot===0)?.replaceUid,full?occupant.uid:undefined);
 if(!full)assert.ok(!front.some(a=>a.slot===0));
 const ap=room.match.players[0].apCards.filter(a=>a.ready).length;
 const slot=full?0:1;
 mine=choose(a=>a.mode==='slot'&&a.line==='front'&&a.slot===slot);
 assert.equal(mine.inspection,null);
 const entered=room.match.players[0].front[slot];
 assert.equal(entered.uid,teio.uid);
 assert.equal(entered.ready,true,'Teio activates itself on entry');
 assert.equal(universalBp(pack,room.match,entered),5000);
 assert.equal(universalImpact(pack,room.match,entered),1);
 assert.equal(room.match.players[0].apCards.filter(a=>a.ready).length,ap);
 assert.equal(room.match.players[0].removed.some(c=>c.uid===occupant.uid),full);
 assert.equal(assertUniversalMatch(pack,room.match),true);
});

test('UPD-1-056: select one physical hand card, then its legal outside or deck-bottom destination',()=>{
 const counts=deckOf({'UPD-1-056':4,'UPD-1-042':4,'UPD-1-044':4});
 let s=reach(counts,1956);
 for(let i=0;i<2;i++)seat(s,0,'UPD-1-042','energy',i);
 const bright=hold(s,0,'UPD-1-056');
 const a=take(s,0,'UPD-1-044'),b=take(s,0,'UPD-1-044');
 onlyHand(s,0,[bright,a,b]);
 s=act(s,x=>x.type==='play'&&x.uid===bright.uid&&x.line==='front');
 assert.equal(s.pending.mode,'payActive');
 const ap=s.players[0].apCards.filter(c=>c.ready).length;
 s=act(s,x=>x.mode==='pay');
 assert.equal(s.pending.mode,'placeOne');
 assert.equal(s.players[0].front.find(c=>c?.uid===bright.uid).ready,true);
 assert.equal(s.players[0].apCards.filter(c=>c.ready).length,ap-1);
 const legal=legalUniversalActions(pack,s),view=universalPublicView(pack,s,0);
 const args={pending:s.pending,seat:0,hand:view.players[0].hand,actions:legal};
 const groups=umaHandPlacementGroups(args);
 assert.equal(groups.length,4);
 assert.equal(legal.length,8);
 assert.deepEqual(groups.map(g=>g.card.uid),view.players[0].hand.map(c=>c.uid));
 assert.equal(groups.filter(g=>g.card.cardId===a.cardId).length>=2,true);
 assert.equal(umaHandPlacementGroups({...args,seat:1,hand:null}).length,0);
 assert.equal(umaHandPlacementGroups({...args,actions:legal.filter(x=>x.mode==='discard')}).length,0);
 assert.equal(umaHandPlacementGroups({...args,actions:[...legal,{type:'uma',mode:'bottomHand',uid:'1-private'}]}).length,0);

 // Exercise the same two-stage picker used by the solo and online clients.
 // Choosing / changing a card never submits an action.
 const el=(tag,props,...children)=>({tag,props,children,
  append(...nodes){this.children.push(...nodes);},
  replaceChildren(...nodes){this.children=nodes;}});
 let room={code:'ABCD2345',status:'playing',revision:1,first:0,match:s,log:[],updatedAt:1,
  seats:[0,1].map(side=>({userId:'user'+side,username:'玩家'+side,title:'upd',battleCounts:counts}))};
 const repos={pruneRooms(){},loadRoom:()=>structuredClone(room),saveRoom:r=>{room=structuredClone(r);}};
 const onlineView=seat=>dispatchRoom(repos,{op:'view',code:room.code,userId:'user'+seat},2).public;
 const mine=onlineView(0),foe=onlineView(1);
 assert.equal(mine.inspection,null);
 assert.equal(foe.view.players[0].hand,null);
 assert.equal(foe.choices.length,0);
 for(const online of [false,true]){
  const choices=online?mine.choices:legal;
  let sent=[],allowed=true;
  const picker=makeUmaHandPlacementPicker({...args,actions:choices,el,
   pending:online?mine.view.pending:s.pending,hand:online?mine.view.players[0].hand:args.hand,
   gridProps:{},optionsProps:{},
   cardName:card=>card.cardId,cardTile:(card,caption,onClick)=>el('button',{card,caption,onClick}),
   onAction:action=>sent.push(action),canChoose:()=>allowed});
  assert.ok(picker);
  const grid=()=>picker.children[1];
  const tile=uid=>grid().children.find(node=>node.props.card.uid===uid);
  assert.equal(grid().children.length,4);
  tile(a.uid).props.onClick();
  assert.deepEqual(sent,[]);
  assert.equal(grid().children.length,1);
  assert.equal(grid().children[0].props.card.uid,a.uid);
  const buttons=()=>picker.children[2].children;
  assert.deepEqual(buttons().map(btn=>btn.props.text),['放到場外','放到牌庫下面','返回選牌']);
  buttons()[2].props.onClick();
  assert.equal(grid().children.length,4);
  tile(b.uid).props.onClick();
  allowed=false;
  buttons()[0].props.onClick();
  assert.deepEqual(sent,[]);
  allowed=true;
  buttons()[online?1:0].props.onClick();
  const mode=online?'bottomHand':'discard';
  assert.deepEqual(sent,[choices.find(x=>x.uid===b.uid&&x.mode===mode)]);
  let result;
  if(online){
   dispatchRoom(repos,{op:'act',code:room.code,userId:'user0',index:sent[0].index},3);
   result=room.match;
  }else result=dispatchUniversalAction(pack,s,sent[0]);
  assert.equal(result.players[0].hand.length,3);
  assert.equal(result.players[0].hand.some(c=>c.uid===a.uid),true);
  assert.equal(result.players[0].hand.some(c=>c.uid===b.uid),false);
  assert.equal(result.players[0].apCards.filter(c=>c.ready).length,ap-1);
  assert.equal(result.pending,null);
  if(online)assert.equal(result.players[0].deck.at(-1).uid,b.uid);
  else assert.equal(result.players[0].outside.at(-1).uid,b.uid);
  assert.equal(assertUniversalMatch(pack,result),true);
 }
});

test('UPD-1-043 puts one current-energy character under the deck, then adds up to two characters',()=>{
 const counts=deckOf({'UPD-1-043':2,'UPD-1-010':2,'UPD-1-005':2,'UPD-1-001':2,'UPD-1-003':2,
  'UPD-1-029':2,'UPD-1-031':2,'UPD-1-004':4,'UPD-1-016':2});
 let s=reach(counts,1043);
 const groove=seat(s,0,'UPD-1-043','front',0);
 const creek=seat(s,0,'UPD-1-010','front',1);
 const printedFour=seat(s,0,'UPD-1-005','front',2);
 const taxed=seat(s,0,'UPD-1-001','energy',0);
 const border=seat(s,0,'UPD-1-003','energy',1);
 taxed.buffs=[{requiredEnergy:2,untilTurn:s.turn}];
 border.buffs=[{requiredEnergy:2,untilTurn:s.turn}];
 const stack=[];
 for(const id of ['UPD-1-029','UPD-1-004','UPD-1-016','UPD-1-031','UPD-1-004'])
  stack.push(take(s,0,id));
 for(const card of [...stack].reverse())s.players[0].deck.unshift(card);
 const [eventA,oguri,haru,eventB,keeper]=stack;
 assert.equal(effectiveRequiredEnergy(pack,s,taxed),4);
 assert.equal(effectiveRequiredEnergy(pack,s,border),3);
 assert.equal(effectiveRequiredEnergy(pack,s,creek),3);
 const closed=structuredClone(s);
 closed.players[0].front[0].entryTurn=closed.turn-1;
 assert.equal(legalUniversalActions(pack,closed).some(a=>a.type==='activate'&&a.uid===groove.uid),false);
 s=act(s,a=>a.type==='activate'&&a.uid===groove.uid&&a.mode==='main');
 assert.equal(s.pending.op,'entryTurnBottomLook');
 assert.equal(s.pending.mode,'bottomOne');
 assert.deepEqual([...s.pending.choices].sort(),[creek.uid,border.uid].sort());
 assert.equal(s.pending.choices.includes(groove.uid),false);
 assert.equal(s.pending.choices.includes(printedFour.uid),false);
 assert.equal(s.pending.choices.includes(taxed.uid),false);
 const legal=legalUniversalActions(pack,s);
 const direct=fieldChoice(universalPublicView(pack,s,0),legal);
 assert.deepEqual([...direct.targets.keys()].sort(),[creek.uid,border.uid].sort());
 assert.equal(direct.targets.get(creek.uid),legal.find(a=>a.uid===creek.uid));
 const room={code:'ABCD2345',status:'playing',revision:1,first:0,match:s,log:[],updatedAt:1,
  seats:[0,1].map(side=>({userId:'user'+side,username:'玩家'+side,title:'upd',battleCounts:counts}))};
 const repos={pruneRooms(){},loadRoom:()=>structuredClone(room),saveRoom(){}};
 const mine=dispatchRoom(repos,{op:'view',code:room.code,userId:'user0'},2).public;
 assert.equal(mine.inspection,null);
 const online=fieldChoice(mine.view,mine.choices,mine.seat,true);
 assert.equal(online.targets.get(border.uid),mine.choices.find(a=>a.uid===border.uid));
 assert.equal(fieldChoice(mine.view,mine.choices,1,true),null);
 assert.equal(fieldChoice(mine.view,[...mine.choices,mine.choices[0]],0,true),null);
 assert.equal(uiActionLabel({type:'uma',mode:'bottom',uid:creek.uid},{pack,state:s}),
  '將 '+pack.cards['UPD-1-010'].name+' 放到牌庫下面');
 s=act(s,a=>a.type==='uma'&&a.mode==='bottom'&&a.uid===creek.uid);
 assert.equal(s.pending.op,'lookFiltered');
 assert.equal(s.pending.take,undefined);
 assert.equal(s.players[0].deck.at(-1).uid,creek.uid);
 assert.equal(fieldChoice(universalPublicView(pack,s,0),legalUniversalActions(pack,s)),null);
 assert.deepEqual(s.pending.uids,[eventA.uid,oguri.uid,haru.uid,eventB.uid]);
 const looked=universalPrivateChoices(pack,s,0);
 assert.deepEqual(looked.inspected.map(card=>card.uid),s.pending.uids);
 assert.equal(legalUniversalActions(pack,s).some(a=>a.mode==='pick'&&a.uid===eventA.uid),false);
 assert.equal(legalUniversalActions(pack,s).some(a=>a.mode==='pick'&&a.uid===oguri.uid),true);
 const forged=structuredClone(s);
 forged.pending.uids=[keeper.uid,oguri.uid,haru.uid,eventB.uid];
 assert.throws(()=>assertUniversalMatch(pack,forged),/Forged Uma choice/);
 const stale=structuredClone(s);
 stale.pending.take=2;
 assert.throws(()=>assertUniversalMatch(pack,stale),/Forged Uma choice/);
 const skip=structuredClone(s);
 let skipped=act(skip,a=>a.mode==='skipTake');
 skipped=act(skipped,a=>a.mode==='skipTake');
 assert.equal(skipped.pending,null);
 for(const card of [eventA,oguri,haru,eventB])
  assert.equal(skipped.players[0].outside.some(c=>c.uid===card.uid),true);
 assert.equal(skipped.players[0].deck[0].uid,keeper.uid);
 assert.equal(skipped.players[0].hand.some(c=>c.uid===oguri.uid),false);
 let one=act(structuredClone(s),a=>a.mode==='pick'&&a.uid===oguri.uid);
 one=act(one,a=>a.mode==='skipTake');
 assert.equal(one.pending,null);
 assert.equal(one.players[0].hand.some(c=>c.uid===oguri.uid),true);
 assert.equal(one.publicReveals.some(r=>r.uid===oguri.uid&&r.kind==='searched-to-hand'),true);
 for(const card of [eventA,haru,eventB])
  assert.equal(one.players[0].outside.some(c=>c.uid===card.uid),true);
 let both=act(s,a=>a.mode==='pick'&&a.uid===haru.uid);
 both=act(both,a=>a.mode==='pick'&&a.uid===oguri.uid);
 assert.equal(both.pending,null);
 assert.equal(both.players[0].deck[0].uid,keeper.uid);
 assert.equal(both.players[0].deck.at(-1).uid,creek.uid);
 for(const card of [oguri,haru]){
  assert.equal(both.players[0].hand.some(c=>c.uid===card.uid),true);
  assert.equal(both.publicReveals.some(r=>r.uid===card.uid&&r.kind==='searched-to-hand'),true);
 }
 for(const card of [eventA,eventB])
  assert.equal(both.players[0].outside.some(c=>c.uid===card.uid),true);
 assert.equal(legalUniversalActions(pack,both).some(a=>a.type==='activate'&&a.uid===groove.uid),false);
 assert.equal(assertUniversalMatch(pack,both),true);
});

// UPD-1-048 prints a face-up Raid on-play that rests blue AP-1 characters
// with distinct printed energy. Air Groove has no Raid, so she can enter
// that way. The entry-turn main stays legal while she is still rested.
test('UPD-1-048 rest entry lets Air Groove activate on that same turn',()=>{
 const counts=deckOf({'UPD-1-048':2,'UPD-1-043':2,'UPD-1-044':4,'UPD-1-034':2,'UPD-1-042':4});
 let s=reach(counts,1048);
 for(let i=0;i<4;i++)seat(s,0,'UPD-1-042','energy',i);
 const host=seat(s,0,'UPD-1-044','front',0);
 const rudolf=hold(s,0,'UPD-1-048');
 const groove=hold(s,0,'UPD-1-043');
 const ship=hold(s,0,'UPD-1-034');
 onlyHand(s,0,[rudolf,groove,ship]);
 s=act(s,a=>a.type==='raid'&&a.uid===rudolf.uid&&a.baseUid===host.uid);
 s=act(s,a=>a.type==='uma'&&a.mode==='deployPick'&&a.uid===groove.uid);
 s=act(s,a=>a.mode==='emptySlot'&&a.line==='front'&&a.slot===1);
 s=act(s,a=>a.type==='uma'&&a.mode==='deployPick'&&a.uid===ship.uid);
 s=act(s,a=>a.mode==='emptySlot'&&a.line==='front'&&a.slot===2);
 if(s.pending?.mode==='distinct')s=act(s,a=>a.mode==='skip');
 assert.equal(s.pending.mode,'wake');
 assert.equal(legalUniversalActions(pack,s).some(a=>a.type==='activate'),false);
 s=act(s,a=>a.mode==='skip');
 const entered=s.players[0].front.find(c=>c?.uid===groove.uid);
 const ally=s.players[0].front.find(c=>c?.uid===ship.uid);
 assert.equal(entered.ready,false);
 assert.equal(entered.entryTurn,s.turn);
 assert.equal(ally.entryTurn,s.turn);
 assert.equal(effectiveRequiredEnergy(pack,s,ally),2);
 s=act(s,a=>a.type==='activate'&&a.uid===groove.uid&&a.mode==='main');
 assert.equal(s.pending.op,'entryTurnBottomLook');
 assert.equal(s.pending.choices.includes(ship.uid),true);
 assert.equal(s.pending.choices.includes(host.uid),false);
 s=act(s,a=>a.type==='uma'&&a.mode==='bottom'&&a.uid===ship.uid);
 assert.equal(s.pending.op,'lookFiltered');
 assert.equal(s.players[0].deck.at(-1).uid,ship.uid);
 s=act(s,a=>a.mode==='skipTake');
 s=act(s,a=>a.mode==='skipTake');
 assert.equal(s.pending,null);
 assert.equal(s.players[0].deck.at(-1).uid,ship.uid);
 assert.equal(legalUniversalActions(pack,s).some(a=>a.type==='activate'&&a.uid===groove.uid),false);
 assert.equal(assertUniversalMatch(pack,s),true);
});
