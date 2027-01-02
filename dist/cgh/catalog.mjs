// 2023-03-24 JP products. A reprint is a printing of the same deck identity.
// https://www.unionarena-tcg.com/jp/products/boosters/cgh-1.php
// https://www.unionarena-tcg.com/jp/products/decks/cgh-1.php
import {rows} from './ua01.mjs';
const idOf=n=>'CGH-1-'+String(n).padStart(3,'0');
const source=number=>'https://www.unionarena-tcg.com/jp/cardlist/detail_iframe.php?card_no='+encodeURIComponent(number);
const freeze=Object.freeze;
// UA01ST quantities cross-checked against https://exburst.dev/ja/ua/starter-decks/cgh
const four=[5,11,15,101,102,104,105],two=[1,2,8,29,30,33,103,106,107,108,109];
export const CGH_STARTER=freeze({
 id:'cgh-ua01st',title:'cgh',name:'反叛的魯路修｜UA01ST 紫色預組',
 counts:freeze(Object.fromEntries([...four,...two].map(n=>[idOf(n),four.includes(n)?4:2]))),
 actionPoints:3
});
const triggers={
 get:'【GET】此卡加入手牌。',draw:'【DRAW】抽 1 張。',
 active:'【ACTIVE】重置我方場上 1 名角色，本回合 BP +3000。',
 final:'【FINAL】我方生命區為空時，將牌庫頂 1 張置入生命區。',
 raid:'【RAID】此卡加入手牌，或滿足能源需求時進行突襲。',
 special:'【SPECIAL】使對方前線 1 名角色退場。',
 purple:'【COLOR】將我方場外需求能源 ≤2、消耗 1 AP 的紫色角色 1 張，以重置狀態放到前線。',
 green:'【COLOR】從手牌將需求能源 ≤2、消耗 1 AP 的綠色角色 1 張，以重置狀態登場。',
 red:'【COLOR】使對方前線 1 名 BP ≤2500 的角色退場。'
};
const traitsZh={'黒の騎士団':'黑色騎士團','四聖剣':'四聖劍','神聖ブリタニア帝国':'神聖不列顛帝國',
 'アッシュフォード学園':'亞什弗德學園','ピザ':'披薩'};
function printing(set,id,rarity,suffix=''){
 const number=set+'/'+id+suffix;
 return freeze({set,number,rarity,source:source(number)});
}
function compile(row,index){
 const {sn,parallel=[],traits,officialFaqIds=[],...data}=row;
 if(sn!==index+1)throw Error('CGH source order mismatch at '+sn);
 const id=idOf(sn),copies=CGH_STARTER.counts[id]||0;
 const sets=[...(sn<=100?['UA01BT']:[]),...(copies?['UA01ST']:[])];
 const printings=freeze([...sets.map(set=>printing(set,id,data.rarity)),
  ...parallel.map((rarity,i)=>printing('UA01BT',id,rarity,'_p'+(i+1)))]);
 const aliases=freeze(printings.map(p=>p.number));
 const triggerText=triggers[data.trigger==='color'?data.color:data.trigger]||'';
 const tag=[...aliases,...traits.map(t=>traitsZh[t]||t),data.originalNameJa,
   copies?'預組':'',sn<=100?'第一彈':'',sn===9?'魯路修・蘭佩洛基 ルルーシュ・ランペルージ':'',
   sn===83?'限一':'',data.name.replaceAll(' ','')].filter(Boolean).join(' ');
 return freeze({title:'cgh',id,identity:id,...data,traits:freeze([...traits]),officialFaqIds:freeze([...officialFaqIds]),
  nameZh:data.name,tag,triggerText,genMark:data.genMark||'',bpMark:data.bpMark||'',
  set:sets[0],sets:freeze(sets),number:printings[0].number,source:printings[0].source,
  printings,aliases,starterCopies:copies,deckLegal:true,
  // JP restricted cards: https://www.unionarena-tcg.com/jp/rules/limited.php
  maxCopies:sn===83?1:4,confirmedTc:false,cardDataVerified:false,
  auto:false,playable:false,battleReady:false,effectImplemented:false});
}
const deck=freeze(rows.map(compile));
const booster=freeze(deck.filter(c=>c.set==='UA01BT'));
const starter=freeze(deck.filter(c=>c.starterCopies));
const ap=freeze(['UA01BT','UA01ST'].flatMap(set=>
 Array.from({length:set==='UA01BT'?6:2},(_,i)=>{
  const id='CGH-1-AP0'+(i+1),number=set+'/'+id;
  return freeze({id:number,number,set,title:'cgh',type:'action-point',deckLegal:false,source:source(number)});
 })));
if(deck.length!==109||starter.length!==18||booster.length!==100||
 starter.reduce((sum,c)=>sum+c.starterCopies,0)!==50)throw Error('Invalid CGH roster');
const catalog=freeze({deck,booster,starter,ap});
export function cghCatalog(){return catalog;}
