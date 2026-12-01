// Both clients consume the same public, attack-scoped LIFE records. This is
// read-only context, never a second trigger confirmation or a new action.
const RESULTS={
 pending:'等待結算',none:'無觸發',unavailable:'不符合發動條件',skip:'未發動',
 get:'已選擇加入手牌',draw:'已選擇抽卡',active:'已選擇活動觸發',
 special:'已選擇特殊觸發',colorRetire:'已選擇退場效果',
 colorBounce:'已選擇返回手牌',colorRestSkip:'已選擇橫置效果',
 colorOutside:'已選擇場外登場',color:'已選擇角色登場',
 colorField:'已選擇場地登場',colorMayField:'已選擇場地效果',
 raid:'已選擇突襲登場',final:'已選擇最終觸發',
 getDeploy:'已選擇替代登場',swapGet:'已選擇替代加入手牌'
};
export function attackLifeResult(card){
 const result=RESULTS[card.choice]||'已選擇發動';
 return result+(card.targetName?' · 對象：'+card.targetName:'');
}
export function attackLifeSummary({el,cards,seat,definition,imageSource,openCard}){
 if(!Array.isArray(cards)||!cards.length)return null;
 const section=el('section',{class:'v2-attack-life-summary',role:'region',
  'aria-label':'本次攻擊公開 LIFE 觸發',
  style:'padding:8px;border:1px solid #536882;border-radius:7px;margin:6px 0;min-width:0'},
  el('strong',{text:'本次攻擊 · 公開 LIFE 觸發'}),
  el('p',{class:'note',text:'已翻開的 LIFE 保留至下一次攻擊；發動後的衍生效果仍依規則結算。'}));
 const rows=el('div',{style:'display:grid;gap:6px;max-height:30dvh;overflow:auto'});
 for(const card of cards){
  if(!card?.cardId||![0,1].includes(card.owner))continue;
  const side=card.owner===seat?0:1;
  const printed=definition(side,card.cardId)||{};
  const name=printed.name||card.name||card.cardId;
  const art=el('img',{src:imageSource(side,card.cardId)||'assets/mark.svg',
   alt:name,decoding:'async',style:'display:block;width:52px;height:73px;object-fit:contain'});
  art.addEventListener('error',()=>{if(!art.src.endsWith('/assets/mark.svg'))art.src='assets/mark.svg';});
  const who=side===0?'你':'對手';
  const trigger=card.trigger?String(card.trigger).toUpperCase():'無觸發';
  const copy=el('div',{style:'min-width:0;overflow-wrap:anywhere'},
   el('strong',{text:name}),
   el('small',{style:'display:block',text:who+' · '+trigger}),
   el('small',{style:'display:block',text:attackLifeResult(card)}),
   el('button',{type:'button',text:'查看觸發／完整卡圖',
    'aria-label':'查看觸發／完整卡圖 '+name,
    onClick:()=>openCard(side,'public',{cardId:card.cardId,name})}));
  const triggerText=printed.triggerText||printed.triggerTextJa||printed.triggerEffectText;
  if(typeof triggerText==='string'&&triggerText.trim())
   copy.append(el('p',{class:'note',text:triggerText}));
  rows.append(el('div',{style:'display:grid;grid-template-columns:52px minmax(0,1fr);gap:8px;align-items:start'},art,copy));
 }
 if(!rows.childElementCount)return null;
 section.append(rows);return section;
}
