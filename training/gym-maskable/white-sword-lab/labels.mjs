import {pack} from './duel.mjs';

const names={'BLC-3-009':'日番谷冬獅郎','BLC-4-060':'藍染惣右介','BLC-4-066':'卯之花烈','BLC-2-067':'更木劍八','BLC-2-069':'日番谷冬獅郎','BLC-4-070':'更木劍八','BLC-1-070':'卯之花八千流','BLC-1-072':'卯之花烈','BLC-1-083':'日番谷冬獅郎','BLC-1-085':'日番谷冬獅郎','BLC-3-008':'更木劍八','BLC-2-073':'野晒','BLC-4-080':'卍解'};
export const tips={
 'BLC-3-009':'登場時抽 1 張牌，留在能源線可提供 2 點能源。',
 'BLC-4-060':'不能直接登場到前線。登場時可換線，主階段可讓兩個己方前線角色休息，再移動自己。攻擊時抽牌。',
 'BLC-4-066':'登場時可棄 1 張牌，看牌庫頂並選擇放回頂端或移到底部，再抽 1 張。',
 'BLC-2-067':'可突襲更木劍八。高能源底牌可帶來 BP 和傷害加成，突襲後具有衝擊。',
 'BLC-2-069':'其他護廷十三隊角色達門檻時，可棄牌回收場外的日番谷。',
 'BLC-4-070':'可以阻擋時必須阻擋，能使衝擊無效。',
 'BLC-1-070':'可突襲卯之花烈。查看牌庫頂 4 張，選取符合條件的角色，並讓下一個符合條件的角色減少 AP 消耗。',
 'BLC-1-072':'登場時抽 1 張牌，也可作為突襲的底牌。',
 'BLC-1-083':'無需能源即可登場，可作為日番谷的突襲底牌。',
 'BLC-1-085':'可突襲日番谷。使對手的角色休息，並限制其下次轉為活動狀態。',
 'BLC-3-008':'自己的回合中，對手前線若有 BP 至少 3500 的角色，自己的 BP 增加 1000。',
 'BLC-2-073':'使符合 BP 條件的對手前線角色退場。更木劍八在場等條件會提高可選上限。',
 'BLC-4-080':'恢復最多 2 張 AP 卡。若它是最後一張生命，可能觸發 FINAL。'
};
export const phases={setup:'起手',start:'開始',move:'移動',main:'主階段',attack:'攻擊',end:'結束'};
export const name=id=>names[id]||pack.cards[id]?.name||'未公開的牌';
export const short=id=>name(id).replace('日番谷冬獅郎','日番谷').replace('藍染惣右介','藍染').replace('卯之花八千流','八千流');
export const number=id=>id?.replace('BLC-','')||'';
export const tag=id=>id?name(id)+' '+number(id):'';
export const line=n=>n==='front'?'前線':'能源';
export const triggers={get:'拿回手牌',raid:'突襲',active:'恢復活動',special:'特殊',draw:'抽牌',color:'顏色',final:'最終'};
const title={
 'opening-mulligan':'保留起手牌，還是重抽？',start:'開始回合',move:'移動角色',main:'安排出牌順序',attack:'選擇攻擊者',
 block:'要阻擋這次攻擊嗎？','attack-life-target':'選擇對手的生命牌','life-trigger':'結算生命觸發','life-batch-order':'選擇觸發順序',
 'effect-discard-gate':'要棄牌發動效果嗎？','private-top-place':'安排牌庫頂',
 'effect-top-filter-many-choice':'選擇加入手牌的角色','effect-top-order':'依序放到牌庫底',
 'effect-top-filter-choice':'選擇一張牌','effect-recover-outside':'從場外回收',
 'effect-retire-bp':'選擇要退場的對手角色','effect-line-move':'選擇換線角色',
 'effect-line-slot':'選擇換線後的位置','effect-rest-two':'選擇要休息的角色',
 'effect-self-front':'選擇前線位置','effect-raid-leave':'是否支付代價？','effect-rest-lock':'選擇休息的對手角色',
 'effect-recover-ap':'恢復 AP','effect-discard':'選擇棄牌','end-hand-limit':'棄牌至手牌上限',
 'phase-order':'選擇效果順序','effect-move-order':'選擇移動順序','retirement-order':'選擇退場順序'
};
export function prompt(view){
 const key=view.pending?.kind||view.phase;
 const top=title[key]||'選擇操作';
 const b=view.battle;
 if(b)return [top,name(b.cardId)+' 攻擊，BP '+b.bp+'，傷害 '+b.damage+(b.impact?'，衝擊 '+b.impact:'')+'。'];
 const note={'opening-mulligan':'開局只能重抽一次。先看看手上有沒有能直接登場、提供能源的角色。',
 start:'確認手牌需要的能源，再決定是否額外抽牌。',move:'從能源線移到前線後，角色通常不再提供能源。',
 main:'選擇手牌或效果，再指定位置。你也可以直接進入攻擊階段。',
 attack:'每次攻擊都會重新判斷阻擋與觸發。', 'attack-life-target':'只顯示位置。未翻開的生命牌內容保密。',
 'effect-top-filter-many-choice':'可從這些牌中取最多 1 張符合條件的角色。其他牌接著會放到牌庫底。',
 'effect-top-order':'從剩餘的牌中逐張選擇。先選的牌排在前面，最後選的牌會在最底下。',
 'private-top-place':'只有你能看到這張牌。', 'life-trigger':'選擇是否使用剛翻開的觸發效果。',
 'effect-line-slot':'若該線已滿，原位置的角色會被移除。'};
 return [top,note[key]||'以下是目前可以執行的操作。'];
}

// Only use the controller's own inspected window. Cards without matching
// options are still shown, but they never create new legal actions.
export function viewedCards(priv,seat){
 if(!priv||priv.player!==seat)return [];
 if(priv.inspected?.length)return priv.inspected;
 if(priv.kind==='effect-top-order')return (priv.options||[]).flatMap(({action,card})=>
   action?.uid&&card?.cardId?[{...card,uid:action.uid}]:[]);
 if(priv.kind==='private-top-place'&&priv.options?.[0]?.card)return [priv.options[0].card];
 return [];
}

export function describe(view,priv,a,seat){
 const lookup=new Map();
 for(const [p,side] of view.players.entries()){
   for(const zone of ['front','energy','hand','outside','removed','publicLife']){
     for(const [i,c] of (side[zone]||[]).entries()){
       if(c?.uid && c.cardId){
         const here=['front','energy'].includes(zone)?line(zone)+(i+1):zone==='hand'?'手牌'+(i+1):zone==='outside'?'場外'+(i+1):'';
         lookup.set(c.uid,(here?here+' · ':'')+tag(c.cardId));
       }
     }
   }
 }
 for(const [i,c] of viewedCards(priv,seat).entries())
  if(c.uid&&c.cardId)lookup.set(c.uid,'第 '+(i+1)+' 張 · '+tag(c.cardId));
 for(const c of view.openTriggers||[])if(c.uid&&c.cardId)lookup.set(c.uid,tag(c.cardId));
 const card=lookup.get(a.uid)||'', base=lookup.get(a.baseUid)||'';
 const zone=a.line||({move:'front',step:'energy',raid:'front',chooseSelfFront:'front'})[a.type];
 const spot=Number.isInteger(a.slot)?(zone?line(zone):'位置')+(a.slot+1)+(a.replaceUid?'（替換）':''):'';
 const dest=spot?' → '+spot:'';
 const target=card||'所選角色';
 switch(a.type){
  case 'openingMulligan':return a.mode==='keep'?'保留這手牌':'重抽 7 張';
  case 'next':return ({start:'進入移動階段',move:'結束移動',main:'進入攻擊階段',attack:'結束攻擊',end:'結束回合'})[view.phase]||'下一階段';
  case 'extraDraw':return '額外抽 1 張';
  case 'chooseAttackLife':return '選第 '+a.indices.map(i=>i+1).join('、')+' 張生命';
  case 'chooseBlock':return a.uid?'阻擋 · '+target:'不阻擋';
  case 'play':return '登場 · '+target+dest;
  case 'event':return '使用 · '+target;
  case 'raid':return '突襲 · '+target+' ／ '+base+dest;
  case 'attack':return '攻擊 · '+target;
  case 'activate':return '主啟動 · '+target;
  case 'move':return '移動 · '+target+dest;
  case 'step':return '滑步 · '+target+dest;
  case 'chooseTrigger':return ({skip:'不使用觸發',get:'拿回手牌',draw:'抽 1 張',final:'FINAL · 恢復生命',active:'轉為活動並加 BP · '+target,
   color:'顏色觸發 · '+target+dest,special:'使角色退場 · '+target,raid:'突襲 · '+base+dest})[a.mode]||'處理觸發';
  case 'chooseHandLimit':case 'chooseDiscard':case 'chooseDiscardGate':
    return a.uids?'棄 · '+a.uids.map(u=>lookup.get(u)).join('、'):a.uid?'棄 · '+target:'不支付代價';
  case 'chooseTopCard':return a.mode==='top'?'留在頂端':'放到牌庫底';
  case 'chooseRaidLeave':return a.mode==='pay'?'支付 · '+target:'不支付代價';
  case 'chooseRestTwo':return '轉為休息 · '+target;
  case 'chooseRestLock':return a.uid?'休息並限制活動 · '+target:'跳過';
  case 'chooseApRecovery':return a.uid?'恢復 AP '+(Number(a.uid.split('-').at(-1))+1):'不恢復';
  case 'chooseLineSlot':case 'chooseSelfFront':return spot||'跳過移動';
  case 'chooseTopOrder':return '放到牌庫底 · '+target;
  case 'chooseTopFiltered':case 'chooseTopFilteredMany':return a.uid?'加入手牌 · '+target:'不取牌';
  case 'chooseRetireBp':return a.uid?'使角色退場 · '+target:'不使角色退場';
  case 'chooseOutsideRecovery':return a.uid?'回收 · '+target:'不回收';
  case 'chooseLineMove':return a.uid?'換線 · '+target:'跳過換線';
  default:return '選擇順序'+(card?' · '+card:'');
 }
}

// Do not name a hidden hand card, a private inspection, or its position in the public log.
export function publicLog(a,view){
 if(a.type==='play'||a.type==='raid'||a.type==='event'){
   const seen=[...view.players[1].front,...view.players[1].energy,...view.players[1].outside].find(c=>c?.uid===a.uid);
   return ({play:'登場',event:'使用事件',raid:'突襲'})[a.type]+(seen?' · '+name(seen.cardId):'');
 }
 if(['attack','chooseBlock','move','step','activate','chooseAttackLife','next','openingMulligan','extraDraw'].includes(a.type))
   return describe(view,null,a,1);
 if(a.type==='chooseTrigger')return a.mode==='skip'?'不使用觸發':'使用'+(triggers[a.mode]||'')+'觸發';
 return '處理卡牌效果';
}
