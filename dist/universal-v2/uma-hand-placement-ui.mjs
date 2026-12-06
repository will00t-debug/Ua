// Presentation only: UPD-1-056 has two legal destinations for each physical
// hand card. Group by UID (not printed ID) and submit only the original action
// after both selections. No AP, undo, engine or online revision is consumed
// when choosing or reselecting a card.
export function umaHandPlacementGroups({pending,seat,hand,actions}){
 if(pending?.kind!=='effect-uma'||pending.player!==seat||
  !Array.isArray(hand)||!Array.isArray(actions)||!actions.length)return [];
 const groups=new Map();
 const visible=new Map(hand.filter(card=>card?.uid&&card.cardId&&!card.faceDown)
  .map(card=>[card.uid,card]));
 for(const action of actions){
  if(action?.type!=='uma'||!['discard','bottomHand'].includes(action.mode)||
   !visible.has(action.uid))return [];
  if(!groups.has(action.uid))groups.set(action.uid,{card:visible.get(action.uid),actions:[]});
  const group=groups.get(action.uid);
  if(group.actions.some(item=>item.mode===action.mode))return [];
  group.actions.push(action);
 }
 // Other Uma effects can require a single discard. Do not change their UI,
 // or accidentally offer a destination that the reducer did not authorize.
 if([...groups.values()].some(group=>group.actions.length!==2))return [];
 return hand.flatMap(card=>groups.has(card.uid)?[groups.get(card.uid)]:[]);
}

export function makeUmaHandPlacementPicker({el,pending,seat,hand,actions,gridProps,
 optionsProps,cardTile,cardName,onAction,canChoose=()=>true}){
 const groups=umaHandPlacementGroups({pending,seat,hand,actions});
 if(!groups.length)return null;
 const root=el('div',{class:'uma-hand-placement-picker',role:'group',
  'aria-label':'選擇手牌及放置位置'});
 const showCards=()=>{
  const grid=el('div',gridProps);
  for(const group of groups)grid.append(cardTile(group.card,'選擇此手牌',()=>{
   if(canChoose())showDestination(group);
  }));
  root.replaceChildren(el('p',{class:'note',text:'先選擇 1 張手牌，再選擇放到場外或牌庫下面。'}),grid);
 };
 const showDestination=group=>{
  const grid=el('div',gridProps);
  grid.append(cardTile(group.card,'已選擇 · 點此重選',()=>{
   if(canChoose())showCards();
  }));
  const options=el('div',optionsProps);
  for(const mode of ['discard','bottomHand']){
   const action=group.actions.find(item=>item.mode===mode);
   options.append(el('button',{type:'button',
    text:mode==='discard'?'放到場外':'放到牌庫下面',
    onClick:()=>{if(canChoose())onAction(action);}}));
  }
  options.append(el('button',{type:'button',text:'返回選牌',
   onClick:()=>{if(canChoose())showCards();}}));
  root.replaceChildren(el('p',{class:'note',text:'已選擇：'+cardName(group.card)+'。請選擇放置位置。'}),
   grid,options);
 };
 showCards();
 return root;
}
