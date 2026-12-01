// Gakuen Idolmaster Vol.2 catalog. Official Japanese print is the rules source.
// EX13BT adds yellow. Display is Rugia HK and confirmedTc stays false.
// battleReady stays false. A shared V2 program, not this file, admits a card.
import {GIM2_CARDS_001_040} from './cards-001-040.mjs?v=20261201gim2b';
import {GIM2_CARDS_041_070} from './cards-041-070.mjs?v=20261201gim2b';
import {GIM2_AP_CARDS} from './cards-ap.mjs?v=20261201gim2b';
import {gimDisplayImage} from '../art.mjs?v=20261201gim2b';

const COLORS=new Set(['blue','red','yellow']);
const DECK_TYPES=new Set(['character','event','field']);
const IMAGE='https://www.unionarena-tcg.com/jp/images/cardlist/card/';
const PAGE='https://www.unionarena-tcg.com/jp/cardlist/detail_iframe.php?card_no=';
const RUGIA='https://rugiacreation.com/ua/search?Name=HK&Find1=';
export const GIM2_BOOSTER_RARITIES=Object.freeze({C:24,U:20,R:13,SR:13});
// Rugia HK span.raidBorder. 060 keeps 【ステップ】 outside the frame.
// The other four enclose the whole print. A framed keyword stays out of the
// battle pack until raid-box.mjs lists it.
export const GIM2_RAID_FRAME_NUMBERS=Object.freeze([12,16,20,47,60]);

function serial(id){
 const match=/^GIM-2-(\d{3})$/.exec(id);
 return match?Number(match[1]):null;
}
function requireRow(card,group){
 if(card.battleReady!==false||card.auto!==false||card.playable!==false||
  card.effectImplemented!==false)
  throw Error(card.id+' catalog row cannot claim battle support');
 if(card.cardDataVerified!==false)throw Error(card.id+' is not an independently signed rules audit');
 if(card.confirmedTc!==false)throw Error(card.id+' Traditional Chinese is not an official confirmation');
 if(card.displaySource!==RUGIA+card.id)throw Error(card.id+' display source is not its Rugia page');
 if(card.title!=='gim'||card.set!=='EX13BT')throw Error(card.id+' is not Vol.2');
 if(typeof card.effectJa!=='string'||!card.effectJa)throw Error(card.id+' is missing the Japanese print');
 if(!card.image?.startsWith(IMAGE)||!card.source?.startsWith(PAGE))
  throw Error(card.id+' is missing an official Japanese page');
 if(!Array.isArray(card.traits)||card.traits.some(trait=>typeof trait!=='string'||!trait.trim()))
  throw Error(card.id+' traits are not a printed list');
 if(card.traits.length>1)throw Error(card.id+' prints one trait string');
 if(!Array.isArray(card.officialFaqIds))throw Error(card.id+' FAQ ids are not a list');
 if(!Number.isInteger(card.energy)||card.energy<0||card.energy>30)
  throw Error(card.id+' required energy is not a printed integer');
 if(!Number.isInteger(card.gen)||card.gen<0||card.gen>8)
  throw Error(card.id+' generated energy is not a printed integer');
 if(card.genMark!==''&&card.genMark!=='+')throw Error(card.id+' generated-energy mark is unknown');
 if(card.bpMark!==''&&card.bpMark!=='+')throw Error(card.id+' BP mark is unknown');
 const n=serial(card.id);
 if(group==='001-040'||group==='041-070'){
  const low=group==='001-040'?1:41,high=group==='001-040'?40:70;
  if(n==null||n<low||n>high||card.deckLegal!==true||
   !COLORS.has(card.color)||!DECK_TYPES.has(card.type))
   throw Error(card.id+' is outside its booster range');
  const framed=GIM2_RAID_FRAME_NUMBERS.includes(n);
  if(framed!==(card.raidFrame!==null))throw Error(card.id+' raid frame does not match the Rugia split');
  if(card.raidFrame!==null){
   if(card.raidFrame.source!=='rugia-hk'||typeof card.raidFrame.inside!=='string'||
    typeof card.raidFrame.outside!=='string')
    throw Error(card.id+' raid frame is not a Rugia span');
   if(n===60){
    if(card.raidFrame.wholeInside!==false||card.raidFrame.outside==='')
     throw Error(card.id+' keeps its step text outside the raid frame');
   }else if(card.raidFrame.wholeInside!==true||card.raidFrame.outside!=='')
    throw Error(card.id+' raid frame is not a whole Rugia span');
  }
 }else if(group==='ap'){
  if(!/^GIM-2-AP\d{2}$/.test(card.id)||card.deckLegal!==false||
   card.type!=='action-point'||card.raidFrame!==null)
   throw Error(card.id+' is not an action-point card');
 }
 return Object.freeze({...card,group});
}

let cached=null;
export function gim2Catalog(){
 if(cached)return cached;
 const cards=[
  ...GIM2_CARDS_001_040.map(card=>requireRow(card,'001-040')),
  ...GIM2_CARDS_041_070.map(card=>requireRow(card,'041-070')),
  ...GIM2_AP_CARDS.map(card=>requireRow(card,'ap'))
 ];
 const byId=new Map(cards.map(card=>[card.id,card]));
 if(byId.size!==cards.length)throw Error('Duplicate Gakuen Idolmaster Vol.2 identity');
 const deck=cards.filter(card=>card.deckLegal);
 const rarity={};
 for(const card of deck)rarity[card.rarity]=(rarity[card.rarity]||0)+1;
 for(const [rare,count] of Object.entries(GIM2_BOOSTER_RARITIES)){
  if(rarity[rare]!==count)throw Error('EX13BT '+rare+' count is '+rarity[rare]);
 }
 if(deck.length!==70)throw Error('Vol.2 deck identity count drifted');
 const ap=cards.filter(card=>card.group==='ap');
 if(ap.length!==13)throw Error('Vol.2 AP identity count drifted');
 const colors={yellow:0,blue:0,red:0};
 for(const card of deck)colors[card.color]+=1;
 if(colors.yellow!==42||colors.blue!==14||colors.red!==14)
  throw Error('Vol.2 colors drifted');
 const frames=deck.filter(card=>card.raidFrame).map(card=>serial(card.id));
 if(JSON.stringify(frames)!==JSON.stringify([...GIM2_RAID_FRAME_NUMBERS]))
  throw Error('Vol.2 raid frame identities drifted: '+frames.join(','));
 const neo=byId.get('GIM-2-001');
 if(neo.energy!==0||neo.gen!==1||neo.genMark!=='+'||neo.color!=='yellow')
  throw Error('GIM-2-001 printed energy drifted');
 cached={cards,byId,deck,ap};
 return cached;
}

export function gim2EditorCards(){
 return gim2Catalog().deck.map(card=>{
  const onlineImage=gimDisplayImage(card);
  if(!onlineImage)throw Error(card.id+' has no embeddable card image');
  return {...card,onlineImage,playable:false,battleReady:false,deckLegal:true};
 });
}
