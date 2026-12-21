// Field selection is inferred from the entire legal decision, never from a
// card ID or series. Keep original actions and server indices intact.
const choiceKeys=new Set(['type','mode','uid','targetUid','index','label']);
const finishModes=new Set(['skip','done','finish','pass','skipActive','skipBuff','massConfirm']);
const series=new Set(['aot','aot2','csm','iys','kjn','kmr','kmr2','mmm2']);
const otherEffects=new Set(['attack-end-swap','energy-line-attack-end-swap','recovered-self-entry']);
function isFieldEffect(kind){
 return kind?.startsWith('effect-')||kind?.startsWith('main-')||series.has(kind)||otherEffects.has(kind);
}
function isMetadata(a,k){
 return (k==='zone'&&['field','opp','front','energy'].includes(a.zone))||(k==='bp'&&a.type==='kjn'&&a.mode==='buff')||
  (k==='key'&&a.type==='aot'&&a.mode==='rest');
}

export function fieldChoice(view,actions,seat=0,online=false,context={}){
 const q=view?.pending;
 if(!isFieldEffect(q?.kind)||q.player!==seat||view.actor!==seat||
  !Array.isArray(actions)||!actions.length||context.inspection||
  context.lookedAt||context.milled?.length)return null;

 if(series.has(q.kind)&&actions.some(a=>a?.type!==q.kind||a.mode==='first'))return null;
 // Some older packs offer both spellings for exactly the same grant.
 if(q.kind==='effect-grant-impact'){
  const primary=new Set(actions.filter(a=>a.type==='chooseGrantImpact').map(a=>a.uid));
  actions=actions.filter(a=>a.type!=='chooseImpactGrant'||!primary.has(a.uid));
 }
 if(q.kind==='effect-outside-raid'&&actions.every(a=>a.type==='chooseEnergyRaid'))
  return outsideRaid(view.players[seat],actions,context.raidBaseUid,online);
 const bases=actions.every(a=>a?.type==='choosePrintRaid'||a?.type==='uma'&&a.mode==='raidBase');
 if(!bases&&actions.some(a=>Number.isInteger(a?.slot)))
  return destinationChoice(view,actions,seat,online);
 const mass=q.kind==='effect-uma'&&actions.some(a=>a.mode==='massConfirm');
 const modeOf=a=>mass&&['massPick','massUnpick'].includes(a.mode)?'massPick':a.mode;
 const visible=new Set();
 for(const p of view.players||[]){
  for(const card of [...(p.front||[]),...(p.energy||[])]){
   if(!card?.uid||!card.cardId||card.faceDown)continue;
   if(visible.has(card.uid))return null;
   visible.add(card.uid);
  }
 }
 const targets=new Map(),indices=new Set();
 let skip=null,first=null;
 for(const a of actions){
  // Reject placement, payment and composite choices with extra parameters.
  if(!a?.type||!bases&&Object.keys(a).some(k=>!choiceKeys.has(k)&&!isMetadata(a,k)))return null;
  if(online){
   if(!Number.isInteger(a.index)||a.index<0||indices.has(a.index))return null;
   indices.add(a.index);
  }
  if('targetUid' in a&&'uid' in a)return null;
  const uid=bases?(a.baseUid||a.uid):'targetUid' in a?a.targetUid:a.uid;
  if(bases&&(!['front','energy'].includes(a.line)||!uid||
   view.players[seat][a.line]?.[a.slot]?.uid!==uid))return null;
  if(uid==null){
   if(skip||!(finishModes.has(a.mode)||(uid===null&&a.mode==null)))return null;
   skip=a;
   continue;
  }
  if(!visible.has(uid)||targets.has(uid)||finishModes.has(a.mode))return null;
  if(first&&(a.type!==first.type||modeOf(a)!==modeOf(first)||a.bp!==first.bp||
   ('targetUid' in a)!==('targetUid' in first)))return null;
  first??=a;
  targets.set(uid,a);
 }
 if(!first||skip&&skip.type!==first.type)return null;
 if(bases)return {targets,label:'突襲底座',hint:'點選亮起的角色作為突襲底座'};
 if(mass)return {targets,skip,skipLabel:'確認移動',label:'選擇',hint:'再點一次已選角色可取消'};
 const bottom=first.mode==='bottom';
 const done=skip&&(skip.mode==='done'||skip.mode==='finish'||first.type==='chooseTargetMany');
 return {targets,skip,skipLabel:done?'完成選擇':'不選擇',
  label:bottom?'放到牌庫底':'選擇',
  hint:bottom?'點選亮起的角色放到牌庫底':'點選亮起的角色作為效果對象'};
}

// Some effects choose their card in a previous step. Only show cells
// when every remaining action is a single, exact destination.
const fixedEntries=new Set(['chooseRaidSource','chooseReenterRest','chooseOutsideEntry']);
const cellModes=new Set(['cell','frontSlot','fieldSlot','slot','emptySlot','enter','deploy','dest','rest']);
function destinationChoice(view,actions,seat,online){
 const cells=new Map(),indices=new Set();
 let skip=null;
 const first=actions.find(a=>Number.isInteger(a?.slot));
 for(const a of actions){
  if(!a?.type||a.type!==first.type||a.baseUid||a.targetUid)return null;
  if(online){
   if(!Number.isInteger(a.index)||a.index<0||indices.has(a.index))return null;
   indices.add(a.index);
  }
  if(a.mode==='skip'&&a.uid==null&&a.slot==null&&!skip&&['enter','deploy','cell','rest'].includes(first.mode)){skip=a;continue;}
  const under=a.type==='chooseRaidUnderRest';
  if(!under&&(!(cellModes.has(a.mode)||fixedEntries.has(a.type))||a.uid!=null))return null;
  if(a.uid!==first.uid||a.mode!==first.mode||!Number.isInteger(a.slot)||a.slot<0||a.slot>3)return null;
  const line=a.mode==='frontSlot'?'front':a.line;
  if(!['front','energy'].includes(line))return null;
  const row=view.players?.[seat]?.[line];
  if(!row||a.slot>=row.length||(row[a.slot]?.uid??null)!==(a.replaceUid??null))return null;
  const key=line+a.slot;
  if(cells.has(key))return null;
  cells.set(key,a);
 }
 return {cells,skip,skipLabel:'不登場',targets:new Map(),label:'選擇位置',hint:'請直接點亮起的格子'};
}

// RNK-1-059 already fixed the raider. Its UID argument names the base.
function outsideRaid(player,actions,selected,online){
 const targets=new Map(),cells=new Map(),indices=new Set();
 let skip=null;
 for(const a of actions){
  if(online){
   if(!Number.isInteger(a.index)||a.index<0||indices.has(a.index))return null;
   indices.add(a.index);
  }
  if(a.uid===null&&!skip){skip=a;continue;}
  if(![...player.front,...player.energy].some(c=>c?.uid===a.uid&&c.cardId&&!c.faceDown))return null;
  if(!['front','energy'].includes(a.line)||!Number.isInteger(a.slot)||a.slot<0||a.slot>3)return null;
  const occupant=player[a.line][a.slot];
  if(occupant&&occupant.uid!==a.uid)return null;
  targets.set(a.uid,a);
  if(a.uid===selected){
   const key=a.line+a.slot;
   if(cells.has(key))return null;
   cells.set(key,a);
  }
 }
 if(!targets.size)return null;
 const controls={skip,skipLabel:'不突襲',label:'突襲底座'};
 if(cells.size)return {...controls,cells,targets:new Map(),raid:true,hint:'點選突襲登場位置'};
 return {...controls,targets,pickBase:true,hint:'先點突襲底座，再點登場位置'};
}

// A previously inspected card may stay in the deck until the player
// picks a cell. Only use its name if the controller already saw that UID.
export function inspectedPlacement(choice,pending,cards){
 if(!choice?.cells||!cards?.length)return null;
 const uid=pending.mode==='restSlot'?pending.deployUid:
  pending.mode==='enterSlot'?pending.uid:null;
 const card=uid&&cards.find(c=>c.uid===uid);
 if(!card)return null;
 return {...choice,hint:(card.name||card.cardId)+' · 點亮起的格子登場'};
}

export function showFieldChoice(el,arena,middle,choice,submit){
 arena.classList.add('v2-blocking');
 middle.classList.add('v2-block-controls');
 const prompt=el('div',{class:'v2-block-prompt',role:'status'},
  el('div',{class:'v2-block-summary'},el('strong',{text:choice.hint}),
   el('span',{text:'長按可查看卡片'})));
 if(choice.skip)prompt.append(el('button',{type:'button',class:'v2-block-skip',
  text:choice.skipLabel,onClick:()=>submit(choice.skip)}));
 middle.replaceChildren(prompt);
}
