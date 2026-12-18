// Single-tab handoff between V2 matchup selection and the dedicated battle page.
// A handoff contains only validated printed deck counts and setup preferences,
// never live card order. The existing V2 reducer owns all game state/actions.
import {officialV2Pack} from './official-entry.mjs';
import {IMC_OFFICIAL_MATCH_CLOSED} from './imc-pack.mjs';
import {validateUniversalDeck} from './pack.mjs';
import {DESIGNATED_BLEACH_DECKS} from './bleach-designated-decks.mjs';

export const SOLO_BATTLE_ENTRY_KEY='ua-v2-solo-battle-entry-v1';
export const SOLO_BATTLE_PROGRESS_KEY='ua-v2-solo-battle-progress-v1';
export const SOLO_BATTLE_URL='/universal-v2-battle.html';
export const SOLO_SETUP_URL='/universal-v2-preview.html';
const MAX_AGE=24*60*60*1000;
const isPlain=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const validFirst=x=>x===0||x===1;
const validFirstChoice=x=>validFirst(x)||x==='random';

// Keep the player's preference in the launch handoff. Resolve it only when
// starting a fresh match; the reducer and replay always use a numeric seat.
export function resolveSoloFirst(choice,{cryptoSource=globalThis.crypto,random=Math.random}={}){
 if(validFirst(choice))return choice;
 if(choice!=='random')throw Error('請重新選擇先後手。');
 if(cryptoSource?.getRandomValues){
  try{
   const sample=new Uint32Array(1);
   cryptoSource.getRandomValues(sample);
   return sample[0]&1; // Equal number of even and odd UInt32 values.
  }catch{/* Use the browser's fallback random source. */}
 }
 const fraction=random();
 if(typeof fraction!=='number'||!Number.isFinite(fraction)||fraction<0||fraction>=1)
  throw Error('無法隨機選擇先後手。');
 return fraction<0.5?0:1;
}

export function matchesSoloFirst(choice,first){
 return validFirst(first)&&(choice==='random'||choice===first);
}
const validDifficulty=x=>['easy','normal','hard','learned'].includes(x);
const WS=DESIGNATED_BLEACH_DECKS.find(item=>item.key==='white-sword');
const WS_COUNTS=Object.freeze(Object.fromEntries((WS?.entries||[]).map(item=>[item.cardId,item.copies])));
export function isDesignatedWhiteSword(packId,counts){
 if(packId!=='bleach'||!isPlain(counts)||Object.keys(WS_COUNTS).length!==13)return false;
 const entries=Object.entries(counts).filter(([,copies])=>Number(copies)>0);
 return entries.length===13&&entries.every(([id,copies])=>WS_COUNTS[id]===copies);
}

function checkWhiteSwordV16({whiteSwordV16,whiteSwordV2,decks}){
 if(whiteSwordV16===undefined||whiteSwordV16===false)return;
 // Preserve the existing handoff flag. Only the computer in seat 1 needs
 // the designated list. Both decks still pass the normal V2 checks.
 if(whiteSwordV16!==true||(whiteSwordV2!==undefined&&whiteSwordV2!==false)||
    !Array.isArray(decks)||decks.length!==2||
    !isDesignatedWhiteSword(decks[1]?.title,decks[1]?.counts))
  throw Error('白劍 AI 需要電腦使用指定的 50 張白劍牌組，不能同時啟用白劍 v2。');
}

function validatedStoredDeck(entry){
 if(!isPlain(entry)||typeof entry.title!=='string'||
   typeof entry.packVersion!=='string'||typeof entry.name!=='string'||
   entry.name.length>65||!isPlain(entry.counts)||Object.keys(entry.counts).length>50)
  throw Error('Invalid stored battle deck');
 const pack=officialV2Pack(entry.title);
 if(pack.version!==entry.packVersion)throw Error('Rule pack changed');
 const issues=validateUniversalDeck(pack,entry.counts);
 if(issues.length)throw Error('Stored deck no longer playable');
 return {pack,counts:{...entry.counts},label:entry.name};
}

export function prepareSoloBattle({mine,foe,first,difficulty,recordDeckId=null,whiteSwordV2=false,whiteSwordV16=false,now=Date.now(),nonce=0}){
 if(!validFirstChoice(first)||!validDifficulty(difficulty)||!Number.isSafeInteger(now)||now<1)
  throw Error('請重新選擇對戰設定。');
 if(whiteSwordV2===true&&!isDesignatedWhiteSword(foe?.pack?.id,foe?.counts))
  throw Error('白劍專屬 AI 僅適用電腦使用指定 50 張白劍牌組。');
 const items=[mine,foe].map((entry,index)=>{
  if(!isPlain(entry)||!isPlain(entry.pack)||!isPlain(entry.counts))
   throw Error('第 '+(index+1)+' 副牌組未準備好。');
  const pack=officialV2Pack(entry.pack.id);
  if(pack.version!==entry.pack.version)
   throw Error('牌組規則版本已更新，請重新選擇。');
  const issues=validateUniversalDeck(pack,entry.counts);
  if(issues.length)throw Error('牌組尚未符合 V2 規則：'+issues[0]);
  return {title:pack.id,packVersion:pack.version,
   name:String(entry.label||pack.id).slice(0,65),
   counts:Object.fromEntries(Object.entries(entry.counts).filter(([,n])=>n>0))};
 });
 checkWhiteSwordV16({whiteSwordV16,whiteSwordV2,decks:items});
 const id=String(now)+'-'+String(nonce);
 return {version:1,id,createdAt:now,first,difficulty,
  recordDeckId:typeof recordDeckId==='string'&&recordDeckId.length<=80?recordDeckId:null,
  ...(whiteSwordV2===true?{whiteSwordV2:true}:{}),
  ...(whiteSwordV16===true?{whiteSwordV16:true}:{}),
  decks:items};
}

export function saveSoloBattle(storage,config){
 if(!storage?.setItem)throw Error('此瀏覽器不支援開局暫存。');
 checkWhiteSwordV16(config);
 if(config.whiteSwordV16===true){
  validatedStoredDeck(config.decks[0]);
  validatedStoredDeck(config.decks[1]);
 }
 storage.setItem(SOLO_BATTLE_ENTRY_KEY,JSON.stringify(config));
 try{storage.removeItem(SOLO_BATTLE_PROGRESS_KEY);}catch{}
}

export function loadSoloBattle(storage,{now=Date.now()}={}){
 let data=null;
 try{
  const serialized=storage?.getItem(SOLO_BATTLE_ENTRY_KEY);
  if(!serialized||serialized.length>18000)return null;
  data=JSON.parse(serialized);
 }catch{return null;}
 if(!isPlain(data)||data.version!==1||typeof data.id!=='string'||
  !/^\d{10,17}-\d{1,10}$/.test(data.id)||
  !Number.isSafeInteger(data.createdAt)||data.createdAt>now+60000||
  now-data.createdAt>MAX_AGE||!validFirstChoice(data.first)||
  !validDifficulty(data.difficulty)||!Array.isArray(data.decks)||data.decks.length!==2||
  !(data.recordDeckId===null||typeof data.recordDeckId==='string'&&data.recordDeckId.length<=80)||
  !(data.whiteSwordV2===undefined||typeof data.whiteSwordV2==='boolean'))
  return null;
 try{
  checkWhiteSwordV16(data);
  const decks=data.decks.map(validatedStoredDeck);
  if(data.whiteSwordV2===true&&!isDesignatedWhiteSword(decks[1].pack.id,decks[1].counts))
   throw Error('Stored opponent is not the designated white-sword deck');
  return {config:data,decks,packs:decks.map(d=>d.pack)};
 }catch{return null;}
}

export function clearSoloBattle(storage){
 try{storage?.removeItem(SOLO_BATTLE_ENTRY_KEY);}catch{}
 try{storage?.removeItem(SOLO_BATTLE_PROGRESS_KEY);}catch{}
}
