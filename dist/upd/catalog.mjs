// Uma Musume Pretty Derby catalog. Official Japanese print is the rules source.
// UA59BT is the booster. UA59ST adds the starter cards that are not reprints.
// Rugia HK is the display transcription and the raid-frame split. A card Rugia
// has not transcribed yet uses a display transcription, keeps confirmedTc false,
// and does not invent a raid frame.
// battleReady stays false. A shared V2 program, not this file, admits a card.
import {UPD_CARDS_001_050} from './cards-001-050.mjs?v=20261205upd11';
import {UPD_CARDS_051_100} from './cards-051-100.mjs?v=20261204upd5';
import {UPD_STARTER_CARDS} from './cards-starter.mjs?v=20261204upd5';
import {UPD_AP_CARDS} from './cards-ap.mjs?v=20261204upd2';
import {updDisplayImage} from './art.mjs?v=20261204upd2';

const COLORS=new Set(['yellow','blue','green']);
const DECK_TYPES=new Set(['character','event','field']);
const IMAGE='https://www.unionarena-tcg.com/jp/images/cardlist/card/';
const PAGE='https://www.unionarena-tcg.com/jp/cardlist/detail_iframe.php?card_no=';
const RUGIA='https://rugiacreation.com/ua/search?Name=HK&Find1=';
export const UPD_BOOSTER_RARITIES=Object.freeze({C:35,U:35,R:18,SR:12});
// Rugia HK span.raidBorder on 2026-12-04. 060, 073 and 092 leave text outside.
export const UPD_RAID_FRAME_IDS=Object.freeze([
 'UPD-1-006','UPD-1-014','UPD-1-027','UPD-1-048','UPD-1-060','UPD-1-071',
 'UPD-1-073','UPD-1-081','UPD-1-090','UPD-1-092','UPD-1-106'
]);
const PARTIAL=new Set(['UPD-1-060','UPD-1-073','UPD-1-092']);

function serial(id){
 const match=/^UPD-1-(\d{3})$/.exec(id);
 return match?Number(match[1]):null;
}
function requireRow(card,group){
 if(card.battleReady!==false||card.auto!==false||card.playable!==false||
  card.effectImplemented!==false)
  throw Error(card.id+' catalog row cannot claim battle support');
 if(card.cardDataVerified!==false)throw Error(card.id+' is not an independently signed rules audit');
 if(card.confirmedTc!==false)throw Error(card.id+' Traditional Chinese is not an official confirmation');
 if(card.title!=='upd')throw Error(card.id+' is not an Uma Musume catalog row');
 if(typeof card.effectJa!=='string'||!card.effectJa)throw Error(card.id+' is missing the Japanese print');
 if(!card.image?.startsWith(IMAGE)||!card.source?.startsWith(PAGE))
  throw Error(card.id+' is missing an official Japanese page');
 if(!Array.isArray(card.traits)||card.traits.some(trait=>typeof trait!=='string'||!trait.trim()))
  throw Error(card.id+' traits are not a printed list');
 if(!Array.isArray(card.officialFaqIds))throw Error(card.id+' FAQ ids are not a list');
 if(typeof card.rugiaKnown!=='boolean')throw Error(card.id+' is missing the Rugia split flag');
 if(card.rugiaKnown){
  if(card.displaySource!==RUGIA+card.id)throw Error(card.id+' display source is not its Rugia page');
  if(typeof card.name!=='string'||!card.name.trim())throw Error(card.id+' is missing the Rugia name');
 }else if(card.displaySource!==''||card.raidFrame!==null)
  throw Error(card.id+' missing Rugia page cannot invent a frame');
 else if(card.type==='action-point'&&card.name!=='行動點卡'&&card.name!==card.nameJa)
  throw Error(card.id+' action-point name drifted');
 if(card.deckLegal&&/[\u3040-\u30ff]/.test(card.name||''))
  throw Error(card.id+' display name is still Japanese');
 if(card.deckLegal&&card.effectJa&&card.effectJa!=='-'&&card.effect===card.effectJa)
  throw Error(card.id+' effect is still the Japanese print');
 if(!Number.isInteger(card.energy)||card.energy<0||card.energy>30)
  throw Error(card.id+' required energy is not a printed integer');
 if(!Number.isInteger(card.gen)||card.gen<0||card.gen>8)
  throw Error(card.id+' generated energy is not a printed integer');
 if(card.genMark!==''&&card.genMark!=='+')throw Error(card.id+' generated-energy mark is unknown');
 if(card.bpMark!==''&&card.bpMark!=='+')throw Error(card.id+' BP mark is unknown');
 if(card.raidFrame!==null&&(
  card.raidFrame?.source!=='rugia-hk'||typeof card.raidFrame.inside!=='string'||
  typeof card.raidFrame.outside!=='string'||
  card.raidFrame.wholeInside!==(card.raidFrame.outside==='')||
  !card.rugiaKnown))
  throw Error(card.id+' raid frame is not a Rugia split');
 const n=serial(card.id);
 if(group==='001-050'||group==='051-100'){
  const low=group==='001-050'?1:51,high=group==='001-050'?50:100;
  if(n==null||n<low||n>high||card.set!=='UA59BT'||card.deckLegal!==true||
   !COLORS.has(card.color)||!DECK_TYPES.has(card.type))
   throw Error(card.id+' is outside its booster range');
 }else if(group==='starter'){
  if(n==null||n<101||n>113||card.set!=='UA59ST'||card.deckLegal!==true||
   !COLORS.has(card.color)||!DECK_TYPES.has(card.type))
   throw Error(card.id+' is outside the starter-only range');
 }else if(group==='ap'){
  if(!/^UPD-1-AP\d{2}$/.test(card.id)||card.deckLegal!==false||
   card.type!=='action-point'||card.raidFrame!==null)
   throw Error(card.id+' is not an action-point card');
 }
 return Object.freeze({...card,group});
}

let cached=null;
export function updCatalog(){
 if(cached)return cached;
 const cards=[
  ...UPD_CARDS_001_050.map(card=>requireRow(card,'001-050')),
  ...UPD_CARDS_051_100.map(card=>requireRow(card,'051-100')),
  ...UPD_STARTER_CARDS.map(card=>requireRow(card,'starter')),
  ...UPD_AP_CARDS.map(card=>requireRow(card,'ap'))
 ];
 const byId=new Map(cards.map(card=>[card.id,card]));
 if(byId.size!==cards.length)throw Error('Duplicate Uma Musume identity');
 const deck=cards.filter(card=>card.deckLegal);
 const booster=deck.filter(card=>card.set==='UA59BT');
 const starter=deck.filter(card=>card.set==='UA59ST');
 const rarity={};
 for(const card of booster)rarity[card.rarity]=(rarity[card.rarity]||0)+1;
 for(const [rare,count] of Object.entries(UPD_BOOSTER_RARITIES)){
  if(rarity[rare]!==count)throw Error('UA59BT '+rare+' count is '+rarity[rare]);
 }
 if(booster.length!==100||starter.length!==13||deck.length!==113)
  throw Error('Deck identity count drifted');
 const ap=cards.filter(card=>card.group==='ap');
 if(ap.length!==13)throw Error('AP identity count drifted');
 const frames=deck.filter(card=>card.raidFrame).map(card=>card.id);
 if(JSON.stringify(frames)!==JSON.stringify([...UPD_RAID_FRAME_IDS]))
  throw Error('Raid frame identities drifted: '+frames.join(','));
 for(const id of PARTIAL){
  const frame=byId.get(id).raidFrame;
  if(!frame||frame.wholeInside||!frame.outside)throw Error(id+' partial raid frame drifted');
 }
 const oguri=byId.get('UPD-1-006');
 if(oguri.energy!==4||oguri.color!=='yellow'||oguri.nameJa!=='オグリキャップ')
  throw Error('UPD-1-006 printed profile drifted');
 const cross=byId.get('UPD-1-011');
 if(cross.energy!==0||cross.raidFrame!==null||cross.rugiaKnown!==true)
  throw Error('UPD-1-011 printed energy or raid frame drifted');
 const discount=byId.get('UPD-1-040');
 if(discount.energy!==3||discount.color!=='blue')
  throw Error('UPD-1-040 printed energy drifted');
 cached={cards,byId,deck,booster,starter,ap};
 return cached;
}

export function updEditorCards(){
 return updCatalog().deck.map(card=>{
  const onlineImage=updDisplayImage(card);
  if(!onlineImage)throw Error(card.id+' has no embeddable card image');
  return {...card,onlineImage,playable:false,battleReady:false,deckLegal:true};
 });
}
