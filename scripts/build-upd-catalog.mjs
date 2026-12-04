#!/usr/bin/env node
// Build the Uma Musume catalog from the official Japanese card list.
// Japanese text is the rules source. Rugia HK is the display transcription
// and the raid-frame split. battleReady stays false.
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const ROOT=join(dirname(fileURLToPath(import.meta.url)),'..');
const CACHE=join('/tmp','upd-fetch','rugia');
mkdirSync(CACHE,{recursive:true});
const RUGIA_ICONS={
 'ico_turn1.png':'【每回合1次】',
 'ico_trigger_color.png':'【顏色】',
 'ico_trigger_draw.png':'【抽牌】',
 'ico_trigger_get.png':'【獲得】',
 'ico_trigger_active.png':'【活動】',
 'ico_trigger_special.png':'【特殊】',
 'ico_trigger_final.png':'【最終】',
 'ico_trigger_raid.png':'【突襲】',
 'ico_trigger_life.png':'【生命】',
 'ico_raid.png':'【突襲】',
 'ico_circle_yellow.png':'【黃】',
 'ico_circle_blue.png':'【藍】',
 'ico_circle_red.png':'【紅】',
 'ico_circle_green.png':'【綠】',
 'ico_circle_purple.png':'【紫】',
 'ico_hexa_yellow.png':'【黃】',
 'ico_hexa_blue.png':'【藍】',
 'ico_hexa_red.png':'【紅】',
 'ico_hexa_green.png':'【綠】',
 'ico_hexa_purple.png':'【紫】',
 'ico_hexa_yellow2.png':'【黃×2】',
 'ico_hexa_blue2.png':'【藍×2】',
 'ico_hexa_red2.png':'【紅×2】',
 'ico_hexa_green2.png':'【綠×2】',
 'ico_hexa_purple2.png':'【紫×2】',
 'ico_hexa_yellow3.png':'【黃×3】',
 'ico_hexa_blue3.png':'【藍×3】',
 'ico_hexa_red3.png':'【紅×3】',
 'ico_hexa_green3.png':'【綠×3】',
 'ico_hexa_purple3.png':'【紫×3】',
 'keyword_impact_nullify.png':'【衝擊無效】',
 'keyword_impact1.png':'【衝擊（1）】',
 'keyword_impact2.png':'【衝擊（2）】',
 'keyword_impact+1.png':'【衝擊+1】',
 'keyword_damage2.png':'【傷害（2）】',
 'keyword_step.png':'【移動】',
 'keyword_2timesattack.png':'【2次攻擊】',
 'keyword_2timesblock.png':'【2次阻擋】',
 'keyword_snipe.png':'【狙擊】',
 'keyword_damage+1.png':'【傷害+1】'
};

async function get(url,file){
 const path=join(CACHE,file);
 try{
  const cached=readFileSync(path,'utf8');
  if(cached.includes("cardHolder"))return cached;
 }catch{}
 let last=null;
 for(let attempt=0;attempt<4;attempt++){
  try{
   const res=await fetch(url,{headers:{'User-Agent':'Ua-UPD-catalog/1.0'},signal:AbortSignal.timeout(25000)});
   if(!res.ok)throw Error(url+' -> '+res.status);
   const text=await res.text();
   if(!text.includes("cardHolder"))throw Error(url+' has no card');
   writeFileSync(path,text);
   return text;
  }catch(error){
   last=error;
   await new Promise(resolve=>setTimeout(resolve,400*(attempt+1)));
  }
 }
 throw Error(url+' failed: '+(last&&last.message));
}
function spanByClass(html,className){
 const token=`<span class="${className}`;
 const alt=`<span class='${className}`;
 const start=html.indexOf(token)>=0?html.indexOf(token):html.indexOf(alt);
 if(start<0)return null;
 let cursor=html.indexOf('>',start)+1;
 let depth=1;
 const innerStart=cursor;
 while(cursor<html.length&&depth){
  const open=html.indexOf('<span',cursor);
  const close=html.indexOf('</span>',cursor);
  if(close<0)return null;
  if(open>=0&&open<close){depth+=1;cursor=open+5;continue;}
  depth-=1;
  if(depth===0)return {start,end:close+7,inner:html.slice(innerStart,close)};
  cursor=close+7;
 }
 return null;
}
function rugiaVisible(html){
 const unknown=[];
 const text=html
  .replace(/<br\s*\/?>/gi,'\n')
  .replace(/<img[^>]*src="([^"]+)"[^>]*>/gi,(_,src)=>{
   const file=src.split('/').pop().split('?')[0];
   if(RUGIA_ICONS[file])return RUGIA_ICONS[file];
   unknown.push(file);
   return '【'+file+'】';
  })
  .replace(/<a [^>]*>([\s\S]*?)<\/a>/gi,'$1')
  .replace(/<span class="timing">([\s\S]*?)<\/span>/gi,(_,body)=>'【'+body.replace(/&nbsp;?/g,'').replace(/\u00a0/g,'').trim()+'】')
  .replace(/<span class="underline">([\s\S]*?)<\/span>/gi,(_,body)=>'【'+body.replace(/&nbsp;?/g,'').replace(/\u00a0/g,'').trim()+'】')
  .replace(/<[^>]+>/g,'')
  .replace(/&nbsp;/g,' ')
  .replace(/\u00a0/g,' ')
  .replace(/[ \t]+\n/g,'\n')
  .replace(/\n{2,}/g,'\n')
  .replace(/[ \t]{2,}/g,' ')
  .replace(/】\s*【/g,'】【')
  .trim();
 return {text,unknown};
}
function rugiaFace(html,id){
 const holders=html.split("<span class='cardHolder'").filter(part=>part.includes(`_${id}'`)||part.includes(`_${id}_`));
 const exact=holders.find(part=>part.includes(`_${id}'`)&&!part.includes(`_${id}_`))||holders[0];
 if(!exact)return null;
 const name=(exact.match(/class='fontsize(?:2|_cardname)'>([^<]+)/)||[])[1]?.trim()||'';
 const effect=(exact.match(/<div class='effect[^']*'>([\s\S]*?)<\/div>/)||[])[1]||'';
 const trigger=(exact.match(/<div class='trigger'>([\s\S]*?)<\/div>/)||[])[1]||'';
 const frame=spanByClass(effect,'raidBorder');
 const inside=frame?rugiaVisible(frame.inner).text:'';
 const outside=frame?rugiaVisible(effect.slice(0,frame.start)+effect.slice(frame.end)).text:'';
 const shown=rugiaVisible(effect);
 const trig=rugiaVisible(trigger);
 return {
  name,effect:shown.text||'-',triggerText:trig.text||'-',
  unknown:[...shown.unknown,...(frame?rugiaVisible(frame.inner).unknown:[]),...trig.unknown],
  raidFrame:frame?{source:'rugia-hk',inside,outside,wholeInside:outside===''}:null
 };
}
async function mapPool(items,limit,fn){
 const out=new Array(items.length);
 let cursor=0;
 async function worker(){
  for(;;){
   const index=cursor++;
   if(index>=items.length)return;
   out[index]=await fn(items[index],index);
  }
 }
 await Promise.all(Array.from({length:limit},worker));
 return out;
}
function writeModule(path,name,cards,note){
 const header=`// Official printed Uma Musume cards. Fetched 2026-12-04 from unionarena-tcg.com.
// ${note}
// effectJa is the official Japanese print. name and effect are the Rugia HK
// Traditional Chinese transcription. battleReady stays false.
export const ${name}=\n`;
 writeFileSync(path,header+JSON.stringify(cards,null,1)+';\n');
}
function serial(id){
 const match=/^UPD-1-(\d+)$/.exec(id);
 return match?Number(match[1]):null;
}

const raw=JSON.parse(readFileSync('/tmp/upd-fetch/cards.json','utf8'));
const rows=new Map();
for(const card of [...raw.bt,...raw.st]){
 const id=card.full.replace(/_p\d+$/,'');
 const set=card.set;
 const parallel=/_p\d+$/.test(card.full);
 if(!rows.has(id)){
  rows.set(id,{
   id,identity:id,prints:[],jp:card,sets:new Set()
  });
 }
 const row=rows.get(id);
 row.sets.add(set);
 row.prints.push({
  number:`${set}/${card.full}`,set,rarity:card.rarity,
  source:`https://www.unionarena-tcg.com/jp/cardlist/detail_iframe.php?card_no=${encodeURIComponent(set+'/'+card.full)}`,
  image:card.image
 });
 if(!parallel&&(set==='UA59BT'||!row.base)){
  row.base={...card,set};
 }
}
const ids=[...rows.keys()].sort((a,b)=>a.localeCompare(b,'en',{numeric:true}));
const unknown=new Map();
const faces=new Map();
for(const set of ['UA59BT','UA59ST']){
 const html=await get(`https://rugiacreation.com/ua/search?Name=HK&Find1=${set}`,`${set}.html`);
 for(const id of ids){
  if(faces.has(id))continue;
  const face=rugiaFace(html,id);
  if(face?.name)faces.set(id,face);
 }
}
for(const id of ids){
 const row=rows.get(id);
 const face=faces.get(id)||null;
 if(row.base.type==='action-point'){
  row.face={name:face?.name||'行動點卡',effect:'-',triggerText:'-',raidFrame:null,unknown:face?.unknown||[],known:!!face};
 }else if(!face?.name){
  row.face={name:row.base.name,effect:row.base.effect||'-',triggerText:'-',raidFrame:null,unknown:[],known:false};
 }else row.face={...face,known:true};
 for(const file of row.face.unknown||[])unknown.set(file,(unknown.get(file)||0)+1);
}
if(unknown.size)throw Error('unmapped Rugia icons '+[...unknown.keys()].join(','));

const cards=ids.map(id=>{
 const row=rows.get(id);
 const card=row.base;
 const primary=row.sets.has('UA59BT')?'UA59BT':'UA59ST';
 const face=row.face;
 const deck=card.type!=='action-point';
 return {
  id,identity:id,
  number:`${primary}/${id}`,
  nameJa:card.name,ruby:card.ruby||'',title:'upd',set:primary,
  sets:[...row.sets].sort(),
  printings:row.prints.sort((a,b)=>a.number.localeCompare(b.number,'en')),
  color:card.color,energy:card.energy,ap:card.ap,bp:card.bp,bpMark:card.bpMark||'',
  gen:card.gen,genMark:card.genMark||'',type:card.type,traits:card.traits||[],
  rarity:card.rarity,trigger:card.trigger,
  triggerTextJa:card.triggerTextJa||'-',
  effectJa:deck?(card.effect||'-'):'-',
  image:card.image,
  source:`https://www.unionarena-tcg.com/jp/cardlist/detail_iframe.php?card_no=${encodeURIComponent(primary+'/'+id)}`,
  sourceTc:'',confirmedTc:false,officialFaqIds:[],
  auto:false,battleReady:false,deckLegal:deck,playable:false,
  effectImplemented:false,cardDataVerified:false,
  name:face.name,effect:deck?face.effect:'-',triggerText:deck?(face.triggerText||'-'):'-',
  raidFrame:deck&&face.known?face.raidFrame:null,
  rugiaKnown:face.known===true,
  displaySource:face.known?`https://rugiacreation.com/ua/search?Name=HK&Find1=${id}`:''
 };
});
const deck=cards.filter(card=>card.deckLegal);
const booster=deck.filter(card=>card.set==='UA59BT');
const starter=deck.filter(card=>card.set==='UA59ST');
const ap=cards.filter(card=>!card.deckLegal);
const dir=join(ROOT,'dist','upd');
mkdirSync(dir,{recursive:true});
writeModule(join(dir,'cards-001-050.mjs'),'UPD_CARDS_001_050',booster.filter(card=>serial(card.id)<=50),'UA59BT/UPD-1-001 through UPD-1-050.');
writeModule(join(dir,'cards-051-100.mjs'),'UPD_CARDS_051_100',booster.filter(card=>serial(card.id)>=51),'UA59BT/UPD-1-051 through UPD-1-100.');
writeModule(join(dir,'cards-starter.mjs'),'UPD_STARTER_CARDS',starter,'UA59ST cards that are not in the booster.');
writeModule(join(dir,'cards-ap.mjs'),'UPD_AP_CARDS',ap,'Action point cards. They are not deck cards.');
const frames=deck.filter(card=>card.raidFrame).map(card=>({
 id:card.id,whole:card.raidFrame.wholeInside,inside:card.raidFrame.inside.slice(0,80),outside:card.raidFrame.outside.slice(0,80)
}));
writeFileSync('/tmp/upd-fetch/frames.json',JSON.stringify(frames,null,1));
console.log(JSON.stringify({
 deck:deck.length,booster:booster.length,starter:starter.length,ap:ap.length,
 frames:frames.length,partial:frames.filter(card=>!card.whole).map(card=>card.id)
},null,2));
