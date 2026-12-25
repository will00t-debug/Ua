// No dependency on the catalogue here. Online fetches definitions on demand.
export function appendCardQa(el,dialog,card){
 if(card?.title!=='cgh'||!Array.isArray(card.rulings))return;
 const panel=el('section',{class:'cgh-qa','aria-label':'日版官方問答繁中摘要'});
 if(card.rulings.length){
  panel.append(el('h3',{text:'日版官方問答 · 繁中摘要'}));
  for(const {id,question,answer} of card.rulings)
   panel.append(el('details',{},el('summary',{text:id+'　'+question}),el('p',{class:'field-effect',text:answer})));
 }else panel.append(el('p',{class:'note',text:'日版官方卡頁未列個別問答。'}));
 const link=(href,text)=>el('a',{href,target:'_blank',rel:'noopener noreferrer',text});
 panel.append(link(card.source,'日版官方資料 ↗'));
 if(card.correction)panel.append(link(card.correction,'　日版勘誤 ↗'));
 if(card.rugia)panel.append(link(card.rugia,'　路基亞中文卡表 ↗'));
 dialog.append(panel);
}
