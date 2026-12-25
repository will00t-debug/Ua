// Q1210/Q2161: only the next matching hand use consumes the effect.
// Q1209: printed BP; Q670: repeated next-use reductions stack on that use.
import {cardHasTrait,cardHasName} from './field-conditions.mjs';
import {csmCardCountsAsEvent} from './csm-continuous.mjs';
// Card-face required energy (necessary cost), never the card's generated energy.
// 「全ての場所で必要エナジーを【色×N】としても扱う」adds N as a second legal
// reading for effect comparisons. Paying the card still uses the printed cost.
export function requiredEnergyValues(definition){
 const values=[];
 if(Number.isInteger(definition?.energy))values.push(definition.energy);
 const also=definition?.alsoRequiredEnergy;
 if(Number.isInteger(also)&&also>=0&&also<=30&&also!==definition?.energy)values.push(also);
 return values;
}
export function matchesPrintedRequiredEnergyAtMost(definition,max){
 return Number.isInteger(max)&&max>=0&&max<=30&&requiredEnergyValues(definition).some(n=>n<=max);
}
export function matchesPrintedRequiredEnergyAtLeast(definition,min){
 return Number.isInteger(min)&&min>=0&&min<=30&&requiredEnergyValues(definition).some(n=>n>=min);
}
export function matchesPrintedRequiredEnergyExact(definition,value){
 return Number.isInteger(value)&&value>=0&&value<=30&&requiredEnergyValues(definition).some(n=>n===value);
}
export const DISCOUNT_KIND='nextEligibleHandPlayApDiscount';
export function validatePrintedPlayFilter(f){
 if(!f||typeof f!=='object'||Array.isArray(f)||!Object.keys(f).length||
  Object.keys(f).some(k=>!['cardType','printedBp','printedBpAtMost','printedGenAtLeast','printedRequiredEnergyAtMost','trait','namesAny','name','noRaid','anyOfTraitOrName','triggerNot','noSpecialFinal','color'].includes(k))||
  (f.anyOfTraitOrName!==undefined&&f.anyOfTraitOrName!==true)||
  (f.anyOfTraitOrName===true&&(typeof f.trait!=='string'||typeof f.name!=='string'))||
  (f.cardType!==undefined&&!['character','field','event'].includes(f.cardType))||
  (f.printedBp!==undefined&&(!Number.isInteger(f.printedBp)||f.printedBp<0||f.printedBp>50000))||
  (f.printedBpAtMost!==undefined&&(!Number.isInteger(f.printedBpAtMost)||f.printedBpAtMost<0||f.printedBpAtMost>50000))||
  (f.printedGenAtLeast!==undefined&&(!Number.isInteger(f.printedGenAtLeast)||f.printedGenAtLeast<0||f.printedGenAtLeast>50))||
  (f.printedRequiredEnergyAtMost!==undefined&&(!Number.isInteger(f.printedRequiredEnergyAtMost)||f.printedRequiredEnergyAtMost<0||f.printedRequiredEnergyAtMost>30))||
  (f.namesAny!==undefined&&(!Array.isArray(f.namesAny)||f.namesAny.length<2||f.namesAny.length>5||f.namesAny.some(n=>typeof n!=='string'||!n.trim()||n.length>80)||new Set(f.namesAny).size!==f.namesAny.length))||
  (f.trait!==undefined&&(typeof f.trait!=='string'||!f.trait.trim()||f.trait.length>80))||
  (f.name!==undefined&&(typeof f.name!=='string'||!f.name.trim()||f.name.length>80))||
  (f.noRaid!==undefined&&f.noRaid!==true)||
  (f.noSpecialFinal!==undefined&&f.noSpecialFinal!==true)||
  (f.triggerNot!==undefined&&f.triggerNot!=='final')||
  (f.color!==undefined&&!['yellow','red','blue','green','purple'].includes(f.color)))
  throw Error('Invalid printed hand-play discount filter');
 return true;
}
export function matchesPrintedPlayFilter(d,f){
 return (f.cardType===undefined||d.type===f.cardType)&&
  (f.printedBp===undefined||d.bp===f.printedBp)&&
  (f.printedBpAtMost===undefined||d.bp<=f.printedBpAtMost)&&
  (f.printedGenAtLeast===undefined||d.gen>=f.printedGenAtLeast)&&
  (f.printedRequiredEnergyAtMost===undefined||matchesPrintedRequiredEnergyAtMost(d,f.printedRequiredEnergyAtMost))&&
  (f.namesAny===undefined||f.namesAny.some(name=>cardHasName(d,name)))&&
  (f.anyOfTraitOrName===true?cardHasTrait(d,f.trait)||cardHasName(d,f.name):
   (f.name===undefined||cardHasName(d,f.name))&&
   (f.trait===undefined||cardHasTrait(d,f.trait)))&&
  (f.noRaid!==true||(d.trigger!=='raid'&&!d.raidName))&&
  (f.noSpecialFinal!==true||(d.trigger!=='special'&&d.trigger!=='final'))&&
  (f.triggerNot===undefined||d.trigger!==f.triggerNot)&&
  (f.color===undefined||d.color===f.color);
}
export function validateHandDiscount(s,e){
 validatePrintedPlayFilter(e.filter);
 if(Object.keys(e).length!==10||Object.keys(e).some(k=>!['id','kind','controller','sourceUid','sourceCardId','sourceStamp','turn','until','consumed','filter'].includes(k))||
  e.kind!==DISCOUNT_KIND||![0,1].includes(e.controller)||!Number.isInteger(e.id)||e.id<1||e.id>=s.nextContinuousStateId||
  typeof e.sourceUid!=='string'||!new RegExp('^'+e.controller+'-\\d+$').test(e.sourceUid)||
  typeof e.sourceCardId!=='string'||!e.sourceCardId||!Number.isInteger(e.sourceStamp)||e.sourceStamp<0||
  (e.sourceStamp!==0&&(e.sourceStamp<1||e.sourceStamp>=s.nextFieldEntryStamp))||
  e.turn!==s.turn||e.consumed!==false||e.until?.player!==s.active||e.until?.phase!=='attack'||e.until?.edge!=='end'||Object.keys(e.until).length!==3)
  throw Error('Invalid hand-play discount accounting');
 return true;
}
export function grantHandDiscount(s,owner,source,filter){
 validatePrintedPlayFilter(filter);
 if(!source||!Number.isInteger(source.fieldEntryStamp))throw Error('Hand discount requires stamped source');
 const e={id:s.nextContinuousStateId,kind:DISCOUNT_KIND,controller:owner,
  sourceUid:source.uid,sourceCardId:source.cardId,sourceStamp:source.fieldEntryStamp,
  turn:s.turn,until:{player:s.active,phase:'attack',edge:'end'},consumed:false,filter:{...filter}};
 s.nextContinuousStateId++;validateHandDiscount(s,e);s.continuousStates.push(e);
}
// An event has already left the field. The discount is proved by the printed
// op on that physical card, not by a field-entry stamp.
export function grantHandDiscountFromUsedEvent(s,owner,source,filter){
 validatePrintedPlayFilter(filter);
 if(!source)throw Error('Hand discount requires a used event');
 const e={id:s.nextContinuousStateId,kind:DISCOUNT_KIND,controller:owner,
  sourceUid:source.uid,sourceCardId:source.cardId,sourceStamp:0,
  turn:s.turn,until:{player:s.active,phase:'attack',edge:'end'},consumed:false,filter:{...filter}};
 s.nextContinuousStateId++;validateHandDiscount(s,e);s.continuousStates.push(e);
}
// A payment plan only; spendAp remains the single AP payment implementation.
export function handPlayApPlan(s,owner,d,{raid=false,uid=null,nameOnField=false,frontNameOnField=false,traitNameCount=null}={}){
 // A Makima aura makes other purple characters events as well as characters.
 // Test both identities without changing their printed card type.
 const alsoEvent=d.type==='character'&&csmCardCountsAsEvent(s,owner,d,
  c=>({id:c?.cardId}));
 const ids=s.continuousStates.filter(e=>e.kind===DISCOUNT_KIND&&e.controller===owner&&
  !e.consumed&&e.turn===s.turn&&
  (matchesPrintedPlayFilter(d,e.filter)||
   (alsoEvent&&matchesPrintedPlayFilter({...d,type:'event'},e.filter)))).map(e=>e.id);
 // Raid-only printed AP reduction. A zero-AP hand use of another card with
 // the same name voids it. Effect entries are not recorded as hand uses.
 let raidCut=0;
 const rule=d.raidHandApDiscount;
 const colorGate=!!(rule?.requiresEffectApColor&&
  (s.effectApPaidColors?.[owner]||[]).includes(rule.requiresEffectApColor));
 const nameGate=!!(rule&&Number.isInteger(rule.minDistinctTraitNames)&&
  traitNameCount>=rule.minDistinctTraitNames);
 if(raid&&rule&&(colorGate||nameGate)){
  // A zero-AP hand raid of the same name voids the printed discount.
  // Plays stay in the older ledger unless the print says レイド only.
  const voided=rule.voidIfOtherZeroApHandName&&(s.handZeroApUses||[]).some(e=>
   e.turn===s.turn&&e.owner===owner&&e.uid!==uid&&cardHasName(d,e.name)&&
   (rule.voidRaidOnly!==true||e.raid===true));
  if(!voided)raidCut=rule.amount;
 }
 let nameCut=0;
 if(raid)for(const cut of s.handRaidCuts?.[owner]||[])
  if(cut.names.includes(d.name))nameCut+=cut.amount;
 // A printed name on the controller's own field reduces only this card,
 // once, while that name is present. It is not a stored next-use grant.
 const namedCut=nameOnField&&d.handApDiscountWhileName?.amount===1?1:0;
 const frontCut=frontNameOnField&&d.handApDiscountWhileFrontName?.amount===1?1:0;
 return {cost:Math.max(0,d.ap-ids.length-raidCut-nameCut-namedCut-frontCut),ids};
}
// A room restored from JSON has fresh arrays even when every printed name matches.
function samePrintedFilter(printed,filter){
 return Object.keys(printed).length===Object.keys(filter).length&&Object.keys(printed).every(k=>{
  if(!Object.hasOwn(filter,k))return false;
  if(k!=='namesAny')return printed[k]===filter[k];
  const names=printed[k],other=filter[k];
  return Array.isArray(names)&&Array.isArray(other)&&names.length===other.length&&
   names.every((name,i)=>name===other[i]);
 });
}
export function definitionGrantsDiscount(value,filter){
 if(!value||typeof value!=='object')return false;
 if(value.op===DISCOUNT_KIND&&value.filter&&
  samePrintedFilter(value.filter,filter))return true;
 // REST, discard one, then the next matching trait play costs 1 less AP.
 // The discount is the printed follow-up of that main, so the card proves it.
 if(value.op==='frontNameOnceApDiscount'&&value.filter&&
  samePrintedFilter(value.filter,filter))return true;
 if(value.op==='restDiscardNextTraitAp'&&value.amount===1&&
  typeof value.trait==='string'&&Object.keys(filter).length===1&&
  filter.trait===value.trait)return true;
 return Object.values(value).some(v=>v&&typeof v==='object'&&definitionGrantsDiscount(v,filter));
}
// Stamp 0 belongs only to an event that has already left the field.
// A field character cannot borrow that stamp.
export function definitionGrantsUsedEventDiscount(value,filter){
 if(!value||typeof value!=='object')return false;
 if(value.op===DISCOUNT_KIND&&value.fromUsedEvent===true&&value.filter&&
  samePrintedFilter(value.filter,filter))return true;
 return Object.values(value).some(v=>v&&typeof v==='object'&&
  definitionGrantsUsedEventDiscount(v,filter));
}
