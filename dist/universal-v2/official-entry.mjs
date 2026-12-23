// Official V2 battle entry for decks built in the picture deck editor.
// A card that is not in the shared pack is reported and cannot start a match.
// Re:Zero set 1 and all 73 regular EX17BT Vol.2 cards share one pack.
// AP cards are not deck cards and stay out of this pack.
// This module does not add Re:Zero to the five-title census.
import {requireRegisteredV2TitlePack} from './title-packs/registry.mjs';
import {createUniversalPack,validateUniversalDeck} from './pack.mjs?v=20261205upd8';
import {REZERO_CARDS} from '../rezero-cards.mjs';
import {createRezeroV2Pack,rezeroPackCard} from './rezero-pack.mjs';
import {rezV2RawCards} from './rez-pack.mjs';
import {createStgV2Pack} from './stg-pack.mjs';
import {createMadokaV2Pack} from './mmm-pack.mjs';
import {createIysV2Pack} from './iys-pack.mjs';
import {createKjnV2Pack} from './kjn-pack.mjs';
import {createCsmV2Pack} from './csm-pack.mjs';
import {createAotV2Pack} from './aot-pack.mjs';
import {createKmrV2Pack,KMR_STARTER_IDS,kmrPackCard} from './kmr-pack.mjs';
import {createImcV2Pack,IMC_OFFICIAL_MATCH_CLOSED} from './imc-pack.mjs';
import {createMhaV2Pack} from './mha-pack.mjs';
import {createMha2Pack} from './mha2-pack.mjs';
import {createMhaPointPack} from './mha-point-pack.mjs';
import {createMha3Pack} from './mha3-pack.mjs';
import {createTrkV2Pack} from './trk-pack.mjs?v=20261120mha011';
import {createDgmV2Pack} from './dgm-pack.mjs?v=20261120dgm2';
import {createMgsV2Pack} from './mgs-pack.mjs?v=20261121mgs2';
import {createRnkBcdBatchStagingPack} from './rnk-bcd-batch-pack.mjs';
import {createEvaStagingPack} from './eva-staging-pack.mjs?v=20261122evaYellow0';
import {createMcrStagingPack} from './mcr-staging-pack.mjs?v=20261125mcr12';
import {createGimStagingPack} from './gim-staging-pack.mjs?v=20261201gim2c';
import {createCghStagingPack} from './cgh-staging-pack.mjs?v=20261223cgh02';
import {createUpdStagingPack} from './upd-staging-pack.mjs?v=20261205upd11';
import {KMR_CARDS} from '../kmr-cards.mjs';
import {kmrPointCardsFor} from '../kmr-point-cards.mjs';
import {kmr2PackCards,kmrPrPackCards} from './kmr2-pack.mjs?v=20261104kmrport1';

const CENSUS=['bleach','gurren-lagann','sword-art-online','solo-leveling','mushoku-tensei'];
let rezeroBattlePack=null;

export function createRezeroBattlePack(){
 if(rezeroBattlePack)return rezeroBattlePack;
 const set1=REZERO_CARDS.filter(c=>c.engineKind).map(rezeroPackCard);
 const vol2=rezV2RawCards();
 const seen=new Set();
 for(const card of [...set1,...vol2]){
  if(seen.has(card.id))throw Error('Duplicate Re:Zero battle id '+card.id);
  seen.add(card.id);
 }
 rezeroBattlePack=createUniversalPack({
  id:'rezero',version:'v2-rezero-set1-plus-vol2',cards:[...set1,...vol2]
 });
 return rezeroBattlePack;
}

let stgBattlePack=null;
export function createSteinsGateBattlePack(){
 if(!stgBattlePack)stgBattlePack=createStgV2Pack();
 return stgBattlePack;
}

let madokaBattlePack=null;
export function createMadokaBattlePack(){
 if(!madokaBattlePack)madokaBattlePack=createMadokaV2Pack();
 return madokaBattlePack;
}

let inuyashaBattlePack=null;
export function createInuyashaBattlePack(){
 if(!inuyashaBattlePack)inuyashaBattlePack=createIysV2Pack();
 return inuyashaBattlePack;
}

export function officialV2Pack(title){
 if(title==='rezero')return createRezeroBattlePack();
 if(title==='steins-gate')return createSteinsGateBattlePack();
 if(title==='madoka')return createMadokaBattlePack();
 if(title==='inuyasha')return createInuyashaBattlePack();
 if(title==='kjn')return createKjnBattlePack();
 if(title==='csm')return createCsmBattlePack();
 if(title==='aot')return createAotBattlePack();
 if(title==='kmr')return createKmrBattlePack();
 if(title==='imc')return createImcBattlePack();
 if(title==='mha')return createMhaBattlePack();
 if(title==='rnk')return createRnkBattlePack();
 if(title==='eva')return createEvaBattlePack();
 if(title==='mcr')return createMcrBattlePack();
 if(title==='gim')return createGimBattlePack();
 if(title==='cgh')return createCghStagingPack();
 if(title==='upd')return createUpdBattlePack();
 if(title==='toriko')return createTorikoBattlePack();
 if(title==='dgm')return createDgmBattlePack();
 if(title==='mgs')return createMgsBattlePack();
 if(!CENSUS.includes(title))throw Error('作品尚未提供正式 V2 牌組：'+String(title));
 return requireRegisteredV2TitlePack(title);
}

function positiveCounts(counts){
 if(!counts||typeof counts!=='object'||Array.isArray(counts))return [];
 return Object.entries(counts).filter(([,n])=>Number(n)>0);
}

export function v2UnsupportedIds(title,counts){
 const pack=officialV2Pack(title);
 return positiveCounts(counts).map(([id])=>id).filter(id=>!pack.cards[id]);
}

export function v2DeckReport(title,counts){
 let pack;
 try{pack=officialV2Pack(title);}catch(error){
  return {ok:false,issues:[error.message],warnings:[],pack:null,counts:{}};
 }
 const unsupported=v2UnsupportedIds(title,counts);
 const warnings=unsupported.length?[
  '尚未支援的效果：'+unsupported.slice(0,8).join('、')+
  (unsupported.length>8?' 等 '+unsupported.length+' 種':'')+
  '。這些卡不能進入 V2 對戰，效果也不會被略過。'
 ]:[];
 const issues=[...warnings];
 // Catalogue drafts store every card at 0. A zero is not in the deck, so an
 // A zero-count catalogue id is not in the deck and must not block a legal list.
 const listed=Object.fromEntries(positiveCounts(counts));
 if(!unsupported.length)issues.push(...validateUniversalDeck(pack,listed));
 else issues.push('包含尚未支援的卡片，目前不能開始對戰。');
 const playable={};
 for(const [id,n] of positiveCounts(counts))if(pack.cards[id])playable[id]=n;
 return {ok:issues.length===0,issues,warnings,pack,counts:playable};
}

export function practiceDeck(pack,{color=null}={}){
 const pool=Object.values(pack.cards).filter(c=>!color||c.color===color);
 const counts={},triggers={final:0,color:0,special:0};
 let total=0;
 const ordered=[...pool].sort((a,b)=>a.energy-b.energy||String(a.id).localeCompare(String(b.id)));
 for(const card of ordered){
  if(total>=50)break;
  let copies=Math.min(card.maxCopies||4,50-total);
  if(Object.prototype.hasOwnProperty.call(triggers,card.trigger))
   copies=Math.min(copies,4-triggers[card.trigger]);
  if(copies<=0)continue;
  counts[card.id]=copies;
  total+=copies;
  if(Object.prototype.hasOwnProperty.call(triggers,card.trigger))triggers[card.trigger]+=copies;
 }
 if(total!==50)throw Error((color||pack.id)+' cannot fill a legal 50-card deck');
 const problems=validateUniversalDeck(pack,counts);
 if(problems.length)throw Error(problems.join('; '));
 return Object.freeze(counts);
}

export function steinsGatePracticeDeck(){
 const pack=createSteinsGateBattlePack();
 const counts=practiceDeck(pack,{color:'blue'});
 const green=Object.keys(counts).filter(id=>pack.cards[id].color!=='blue');
 if(green.length)throw Error('Steins;Gate blue practice deck included another color');
 return {pack,counts};
}

export function madokaPracticeDeck(){
 const pack=createMadokaBattlePack();
 const counts=practiceDeck(pack,{color:'red'});
 const other=Object.keys(counts).filter(id=>pack.cards[id].color!=='red');
 if(other.length)throw Error('Madoka red practice deck included another color');
 return {pack,counts};
}

let torikoBattlePack=null;
export function createTorikoBattlePack(){
 if(!torikoBattlePack)torikoBattlePack=createTrkV2Pack();
 return torikoBattlePack;
}

export function torikoPracticeDeck(){
 const pack=createTorikoBattlePack();
 const counts=practiceDeck(pack,{color:'blue'});
 const other=Object.keys(counts).filter(id=>pack.cards[id].color!=='blue');
 if(other.length)throw Error('Toriko blue practice deck included another color');
 return {pack,counts};
}

let dgmBattlePack=null;
export function createDgmBattlePack(){
 if(!dgmBattlePack)dgmBattlePack=createDgmV2Pack();
 return dgmBattlePack;
}

export function dgmPracticeDeck(){
 const pack=createDgmBattlePack();
 // Twelve supported identities of one color cannot fill 50 cards at four copies.
 const counts=practiceDeck(pack);
 return {pack,counts};
}

let mgsBattlePack=null;
export function createMgsBattlePack(){
 if(!mgsBattlePack)mgsBattlePack=createMgsV2Pack();
 return mgsBattlePack;
}

export function mgsPracticeDeck(){
 const pack=createMgsBattlePack();
 const counts=practiceDeck(pack);
 return {pack,counts};
}

export function inuyashaPracticeDeck(){
 const pack=createInuyashaBattlePack();
 const counts=practiceDeck(pack,{color:'purple'});
 const other=Object.keys(counts).filter(id=>pack.cards[id].color!=='purple');
 if(other.length)throw Error('Inuyasha purple practice deck included another color');
 return {pack,counts};
}

let kjnBattlePack=null;
export function createKjnBattlePack(){
 if(!kjnBattlePack)kjnBattlePack=createKjnV2Pack();
 return kjnBattlePack;
}

export function kjnPracticeDeck(){
 const pack=createKjnBattlePack();
 const counts=practiceDeck(pack,{color:'purple'});
 const other=Object.keys(counts).filter(id=>pack.cards[id].color!=='purple');
 if(other.length)throw Error('Eminence in Shadow purple practice deck included another color');
 return {pack,counts};
}

let csmBattlePack=null;
export function createCsmBattlePack(){
 if(!csmBattlePack)csmBattlePack=createCsmV2Pack();
 return csmBattlePack;
}

export function csmPracticeDeck(){
 const pack=createCsmBattlePack();
 const counts=practiceDeck(pack,{color:'purple'});
 const other=Object.keys(counts).filter(id=>pack.cards[id].color!=='purple');
 if(other.length)throw Error('Chainsaw Man purple practice deck included another color');
 return {pack,counts};
}


let aotBattlePack=null;
export function createAotBattlePack(){
 if(!aotBattlePack)aotBattlePack=createAotV2Pack();
 return aotBattlePack;
}

export function aotPracticeDeck(){
 const pack=createAotBattlePack();
 const counts=practiceDeck(pack,{color:'red'});
 const other=Object.keys(counts).filter(id=>pack.cards[id].color!=='red');
 if(other.length)throw Error('Attack on Titan red practice deck included another color');
 return {pack,counts};
}

let imcBattlePack=null;
export function createImcBattlePack(){
 if(!imcBattlePack)imcBattlePack=createImcV2Pack();
 return imcBattlePack;
}

// Nonofficial red 50-card practice build with energy curve, Raid sources and triggers.
// This is NOT the UA55ST starter: official per-card starter copy counts remain unknown.
export function imcPracticeDeck(){
 const pack=createImcBattlePack();
 const counts={
  'IMC-1-088':3,'IMC-1-091':3,'IMC-1-095':2,
  'IMC-1-092':3,'IMC-1-096':3,'IMC-1-105':2,
  'IMC-1-090':4,'IMC-1-093':2,'IMC-1-082':2,'IMC-1-084':2,'IMC-1-086':2,
  'IMC-1-089':3,'IMC-1-083':2,'IMC-1-069':2,'IMC-1-074':2,'IMC-1-100':1,
  'IMC-1-101':3,'IMC-1-103':3,'IMC-1-106':2,'IMC-1-098':2,
  'IMC-1-094':2
 };
 const issues=validateUniversalDeck(pack,counts);
 if(issues.length)throw Error('IMC red practice deck: '+issues.join('; '));
 return {pack,counts:Object.freeze(counts)};
}

let rnkBattlePack=null;
let evaBattlePack=null;
let mcrBattlePack=null;
let gimBattlePack=null;
let updBattlePack=null;
export function createEvaBattlePack(){
 if(evaBattlePack)return evaBattlePack;
 const pack=createEvaStagingPack();
 if(Object.keys(pack.cards).length!==113)throw Error('EVA live pack drifted: '+Object.keys(pack.cards).length);
 evaBattlePack=pack;
 return evaBattlePack;
}

// Landed Macross subset only. Catalog cards outside this pack stay unplayable.
// The count is the shared-program subset, not the 190-card catalog.
export function createMcrBattlePack(){
 if(mcrBattlePack)return mcrBattlePack;
 mcrBattlePack=createMcrStagingPack();
 return mcrBattlePack;
}

// Landed Gakuen Idolmaster subset only. Catalog cards outside this pack stay
// unplayable. The count is the shared-program subset, not the 150-card catalog.
export function createGimBattlePack(){
 if(gimBattlePack)return gimBattlePack;
 gimBattlePack=createGimStagingPack();
 return gimBattlePack;
}

// Landed Uma Musume subset. Catalog cards outside this pack stay unplayable.
// The count is the shared-program subset, not the 113-card catalog.
export function createUpdBattlePack(){
 if(updBattlePack)return updBattlePack;
 updBattlePack=createUpdStagingPack();
 return updBattlePack;
}

export function gimPracticeDeck(){
 const pack=createGimBattlePack();
 const counts={
  'GIM-1-041':4,'GIM-1-042':4,'GIM-1-045':4,'GIM-1-047':4,'GIM-1-049':4,
  'GIM-1-050':4,'GIM-1-055':4,'GIM-1-056':4,'GIM-1-060':4,'GIM-1-061':4,
  'GIM-1-064':4,'GIM-1-065':4,'GIM-1-069':2
 };
 const issues=validateUniversalDeck(pack,counts);
 if(issues.length)throw Error('Gakuen Idolmaster red practice deck: '+issues.join('; '));
 return {pack,counts:Object.freeze(counts)};
}

export function mcrPracticeDeck(){
 const pack=createMcrBattlePack();
 const counts={
  'MCR-1-001':4,'MCR-1-002':4,'MCR-1-003':4,'MCR-1-005':4,'MCR-1-006':4,
  'MCR-1-007':4,'MCR-1-013':4,'MCR-1-016':4,'MCR-1-017':4,'MCR-1-018':4,
  'MCR-1-025':4,'MCR-1-027':4,'MCR-1-110':2
 };
 const issues=validateUniversalDeck(pack,counts);
 if(issues.length)throw Error('Macross yellow practice deck: '+issues.join('; '));
 return {pack,counts:Object.freeze(counts)};
}

export function createRnkBattlePack(){
 if(rnkBattlePack)return rnkBattlePack;
 const pack=createRnkBcdBatchStagingPack();
 if(Object.keys(pack.cards).length!==114)throw Error('RNK live pack drifted: '+Object.keys(pack.cards).length);
 rnkBattlePack=pack;
 return rnkBattlePack;
}

export function rnkPracticeDeck(){
 const pack=createRnkBattlePack();
 const counts=practiceDeck(pack,{color:'blue'});
 const other=Object.keys(counts).filter(id=>pack.cards[id].color!=='blue');
 if(other.length)throw Error('Rurouni Kenshin blue practice deck included another color');
 return {pack,counts};
}

let mhaBattlePack=null;
export function createMhaBattlePack(){
 if(mhaBattlePack)return mhaBattlePack;
 const set1=createMhaV2Pack();
 const set2=createMha2Pack();
 const points=createMhaPointPack();
 const book=createMha3Pack();
 const cards={...set1.cards,...set2.cards,...points.cards,...book.cards};
 const ids=Object.keys(cards);
 if(ids.length!==196)throw Error('MHA live pack drifted: '+ids.length);
 for(const id of ['MHA-P-001','MHA-P-002','MHA-P-003'])
  if(!cards[id])throw Error('MHA ready point card missing: '+id);
 mhaBattlePack=Object.freeze({
  kind:'ua-v2-pack',id:'mha',version:'mha-live-109-73-3-11',
  restrictColors:false,cards:Object.freeze(cards)
 });
 return mhaBattlePack;
}

let kmrBattlePack=null;
export function createKmrBattlePack(){
 if(kmrBattlePack)return kmrBattlePack;
 const cards=[...KMR_CARDS.map(kmrPackCard),...kmr2PackCards(),...kmrPrPackCards()];
 if(cards.length!==216)throw Error('Kamen Rider registered count drifted');
 const seen=new Set();
 for(const card of cards){
  if(seen.has(card.id))throw Error('Duplicate Kamen Rider battle id '+card.id);
  seen.add(card.id);
 }
 const pack=createUniversalPack({id:'kmr',version:'kmr-ua29-ex12-20261102',cards});
 kmrBattlePack=Object.freeze({...pack,pointCards:kmrPointCardsFor('battle')});
 return kmrBattlePack;
}

export function kmrPracticeDeck(){
 const pack=createKmrBattlePack();
 const pool=KMR_STARTER_IDS.map(id=>{
  const card=pack.cards[id];
  if(!card||card.color!=='yellow')throw Error('Starter identity is not a yellow Kamen Rider card '+id);
  return card;
 });
 const counts={},triggers={final:0,color:0,special:0};
 let total=0;
 const ordered=[...pool].sort((a,b)=>a.energy-b.energy||String(a.id).localeCompare(String(b.id)));
 for(const card of ordered){
  if(total>=50)break;
  let copies=Math.min(card.maxCopies||4,50-total);
  if(Object.prototype.hasOwnProperty.call(triggers,card.trigger))
   copies=Math.min(copies,4-triggers[card.trigger]);
  if(copies<=0)continue;
  counts[card.id]=copies;
  total+=copies;
  if(Object.prototype.hasOwnProperty.call(triggers,card.trigger))triggers[card.trigger]+=copies;
 }
 if(total!==50)throw Error('Kamen Rider starter identities cannot fill a legal 50-card deck');
 const problems=validateUniversalDeck(pack,counts);
 if(problems.length)throw Error(problems.join('; '));
 return {pack,counts};
}

export function rezeroSet1PracticeDeck(){
 const pack=createRezeroBattlePack();
 const set1=createRezeroV2Pack();
 const counts=practiceDeck(set1,{color:'yellow'});
 const problems=validateUniversalDeck(pack,counts);
 if(problems.length)throw Error('Set-1 practice deck left the shared Re:Zero pack: '+problems.join('; '));
 const vol2=Object.keys(counts).filter(id=>id.startsWith('REZ-2-'));
 if(vol2.length)throw Error('Set-1 practice deck included Vol.2 cards');
 return {pack,counts};
}
