// Character entry from hand, outside, or removed. The action must already be
// in the legal list; this only decides which click submits it.
const NORMAL_BOARD_ENTRY=new Set([
 'chooseHandReenterUnder','chooseTopDeploy','chooseTopDeployRest','chooseLockedEntry','chooseRestDeploy',
 'chooseHandActive','chooseOrDeploy','chooseHandScaled','chooseDifferentField',
 'play','chooseOutsideExactRest','chooseOutsideColorApRest','chooseOutsideTraitApRest',
 'chooseOutsideActivePair','chooseOutsideNameRest','chooseOutsideRest',
 'chooseOutsidePrintedRest','chooseOutsidePrintedActive','chooseOutsidePrinted',
 'chooseHandNamedRest','chooseHandRest','chooseHandRestCap','chooseHandGirlRest',
 'chooseHandActiveNoRaid',
 'chooseMayHandRest','chooseOppFrontRest',
 'chooseRemovedEnter','chooseNamedZoneDeploy',
  'chooseOutsideUse','chooseOutsideReferenced','chooseRestReenter',
  'chooseDeployOutside','chooseOutsideExcept','chooseOutsideColorRest',
  'chooseOutsideColorTraitActive','chooseHandFreshName','chooseHandRestEntry',
  'chooseRaidBaseRest','chooseRaidBottomActive','chooseHandFrontActive','chooseDeploySelfActive'
]);
// kmr, kjn, mmm2 and aot2 character entry use this set too: select the physical card,
// then 突襲進場 or 普通進場 only when the print allows both.
// Ordinary entry taps the destination cell. Raid taps the base, then the
// destination cell, the same two clicks as a paid Raid.
// Do not list one execute button per destination. A REST-only print such as
// Epsilon, Beta, or a raidless yellow Zeke stays normal entry and does not
// invent Raid.
const MODE_BOARD_ENTRY=new Set([
 'choosePrintedRestRaid','chooseOutsideRestOrRaid','chooseHandRestOrRaid','chooseHandActiveOrRaid','chooseTopScript',
 'chooseNamedOutside','chooseOutsideTraitlessRest','chooseRemovedRestPair',
 'chooseOutsideOrRest','chooseSayakaReenter','kmr','kjn','mmm2','aot2','csm','iys'
]);
export function boardEntryMode(action){
 if(!action||typeof action.uid!=='string'||!action.uid)return null;
 if(!Number.isInteger(action.slot)||action.slot<0||action.slot>3)return null;
 if(action.type==='raid'){
  if(action.line!=null&&action.line!=='front'&&action.line!=='energy')return null;
  return 'raid';
 }
 if(action.line!=='front'&&action.line!=='energy')return null;
 if(action.type==='play'||NORMAL_BOARD_ENTRY.has(action.type))return 'normal';
 if(action.type==='chooseAttackEndRaid'||action.type==='chooseRemovedOkabeRaid'||action.type==='chooseOutsideRaid')return 'raid';
 if(action.type==='chooseTrigger'&&(action.mode==='color'||action.mode==='colorOutside'))
  return 'normal';
 // RAID life is staged in the dialog first. Once the player chooses 突襲,
 // the revealed card's uid is stamped on and this becomes the shared
 // base-then-cell gesture. An unstamped engine action stays a text choice.
 if(action.type==='chooseTrigger'&&action.mode==='raid')return 'raid';
 // Standard effect actions are shared across titles, including future ones.
 // A bare destination without a physical UID is handled separately below.
 // AOT also uses dest to move a character already on the field.
 if(action.type==='aot'&&action.mode==='dest')return action.from==='hand'?'normal':null;
 if(action.type==='chooseGim'&&['fresh','front'].includes(action.mode))return 'normal';
 if(action.type==='kjn')return action.mode==='dest'?'normal':null;
 if(action.type==='iys'||action.type==='csm')return action.mode==='deploy'?'normal':null;
 if(action.mode==='deploy'||action.mode==='enter')return 'normal';
 if(action.mode==='raid'&&action.baseUid)return 'raid';
 if(!MODE_BOARD_ENTRY.has(action.type))return null;
 if(action.mode==='raid')return 'raid';
 if(action.mode==='place'||action.mode==='rest'||action.mode==='active')return 'normal';
 return null;
}
export function boardEntrySelection(legal,uid){
 const mine=(Array.isArray(legal)?legal:[]).filter(action=>
  boardEntryMode(action)&&action.uid===uid);
 const normal=mine.filter(action=>boardEntryMode(action)==='normal');
 const raid=mine.filter(action=>boardEntryMode(action)==='raid');
 // Only effects explicitly presenting both entry modes require a mode button.
 // Paid hand cards choose ordinary entry by cell, or Raid by tapping a base.
 const paidRaid=raid.some(action=>action.type==='raid');
 return {normal,raid,needsMode:normal.length>0&&raid.length>0&&!paidRaid};
}
function entryDestination(action,line,slot,slotUid){
 const dest=action.line==='energy'?'energy':'front';
 if(dest!==line||action.slot!==slot)return false;
 // TTG-1-056 fixes its base to the attacker, including its occupied cell.
 if(action.type==='chooseAttackEndRaid')return true;
 if(typeof action.replaceUid==='string')return action.replaceUid===slotUid;
 if(boardEntryMode(action)==='raid'&&action.baseUid&&slotUid&&action.baseUid===slotUid)
  return true;
 if(slotUid&&action.baseUid&&action.baseUid!==slotUid)return false;
 return !slotUid;
}
// Select the character first. When both rest entry and raid are legal, the
// mode click comes next. Ordinary entry then taps the cell. Raid taps the
// base, then the destination cell. One matching action submits.
export function entryClickPlan({selectedUid,entryMode,raidBaseUid=null,line,slot,slotUid,legal}){
 const selection=boardEntrySelection(legal,selectedUid);
 if(!selection.normal.length&&!selection.raid.length)return {type:'idle'};
 const paidRaid=selection.raid.some(action=>action.type==='raid');
 // Standard paid play: empty legal cell = ordinary entry. Tapping a legal
 // Raid base enters the two-step base -> destination flow; no mode button.
 if(paidRaid){
  // A locked base means this tap is a destination, including occupied slots
  // bearing another valid base card. Changing base requires the explicit UI button.
  if(raidBaseUid){
   const hits=selection.raid.filter(action=>action.baseUid===raidBaseUid&&
    entryDestination(action,line,slot,slotUid));
   return hits.length?{type:'entry',mode:'raid',actions:hits}:{type:'entry-wait',mode:'raid'};
  }
  const baseCandidate=slotUid&&selection.raid.some(action=>action.baseUid===slotUid);
  if(entryMode!=='normal'&&baseCandidate)
   return {type:'raid-base',baseUid:slotUid};
  // An explicitly entered Raid gesture cannot silently become ordinary play
  // by clicking another occupied cell before choosing its legitimate base.
  if(entryMode==='raid')return {type:'entry-wait',mode:'raid'};
  const hits=selection.normal.filter(action=>entryDestination(action,line,slot,slotUid));
  return hits.length?{type:'entry',mode:'normal',actions:hits}:{type:'entry-wait',mode:'normal'};
 }
 // Effect entry, including kmr and EX15BT/BLC-4-054: choose the card, then
 // 普通進場 or 突襲進場 only when both are printed. Ordinary entry taps the
 // cell. Raid uses the same base, then destination, clicks as a paid Raid.
 const mode=entryMode==='raid'&&selection.raid.length?'raid':
  entryMode==='normal'&&selection.normal.length?'normal':
  selection.needsMode?null:selection.raid.length?'raid':'normal';
 if(!mode)return {type:'entry-mode'};
 if(mode==='raid'&&selection.raid.some(action=>action.baseUid)){
  if(raidBaseUid){
   const hits=selection.raid.filter(action=>action.baseUid===raidBaseUid&&
    entryDestination(action,line,slot,slotUid));
   return hits.length?{type:'entry',mode:'raid',actions:hits}:{type:'entry-wait',mode:'raid'};
  }
  const baseCandidate=slotUid&&selection.raid.some(action=>action.baseUid===slotUid);
  if(baseCandidate)return {type:'raid-base',baseUid:slotUid};
  return {type:'entry-wait',mode:'raid'};
 }
 const hits=(mode==='raid'?selection.raid:selection.normal)
  .filter(action=>entryDestination(action,line,slot,slotUid));
 return hits.length?{type:'entry',mode,actions:hits}:{type:'entry-wait',mode};
}
