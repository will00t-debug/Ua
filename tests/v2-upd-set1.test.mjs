// Uma Musume lands through the shared V2 pack. The catalog stays unverified.
// A print enters only when its Japanese text matches a shared program.
// Raid-frame text stays in the catalog until the frame is listed and resolved.
import test from 'node:test';
import assert from 'node:assert/strict';
import {updCatalog,UPD_BOOSTER_RARITIES,UPD_RAID_FRAME_IDS} from '../dist/upd/catalog.mjs';
import {updDisplayImage} from '../dist/upd/art.mjs';
import {updSharedProgram} from '../dist/universal-v2/upd/programs.mjs';
import {UPD_STAGING_IDS,createUpdStagingPack} from '../dist/universal-v2/upd-staging-pack.mjs';
import {createUpdBattlePack,officialV2Pack} from '../dist/universal-v2/official-entry.mjs';
import {editorV2Status} from '../dist/v2-editor-compat.mjs';
import {TITLES} from '../dist/title-registry.mjs';
import {newUniversalMatch,legalUniversalActions,dispatchUniversalAction,
 assertUniversalMatch,universalBp,universalImpact} from '../dist/universal-v2/engine.mjs';

const pack=createUpdStagingPack();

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
 assert.equal(pack.cards['UPD-1-006'],undefined);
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
