// Uma Musume -> Universal V2 adapter. Shared ability DSL only.
// Title data is converted here. There is no second Uma Musume effects engine.
import {createUniversalPack} from './pack.mjs?v=20261204upd4';
import {updSharedProgram} from './upd/programs.mjs?v=20261204upd4';

const SHARED_KEYS=new Set([
 'ready','implementation','effects','mainAbility','activeExtraEnergy','impactNull',
 'triggerEffect','passiveBonuses','step','readyOnBlockCount','raidName',
 'emptyOwnFieldHandEnergyDiscount','blockBpRestriction','selfLineMoveGrant',
 'energyEndMayFront','lineDirectionGrant','unblockedByRaidedName','sameLineBlockPair',
 'previousHandApCut','handOutsideByColorDraw','printedImpact','readyOnAttackCount',
 'opponentTurnBp','energyLineAttack','frontProtectsLowBp','lineChangeBuff',
 'allZoneHandCountEnergyCut','previousRaidHandApCut','handApWhileName',
 'playRequiresOwnName','frontEnergyWhen','oppCharacterChooseImmune','ownTurnBp',
 'raidImpactNull','handBattleLock','zeroGenFrontAura','raidTurnImpact',
 'attackEndMassShift','lineShiftRestOrDraw','handOutsideFiresRetire'
]);
const PRINT_TYPES=new Set(['character','event','field']);
const COLORS=new Set(['yellow','blue','green']);

export function updSharedCard(card,program=updSharedProgram(card)){
 if(program?.ready!==true)return null;
 if(!card||card.title!=='upd'||card.deckLegal!==true||card.battleReady!==false||
  card.cardDataVerified!==false)
  throw Error((card?.id||'unknown')+' source catalog must not claim battle readiness');
 if(!PRINT_TYPES.has(card.type)||!COLORS.has(card.color))
  throw Error(card.id+' invalid source type or color');
 if(typeof card.nameJa!=='string'||!card.nameJa.trim()||
  typeof card.effectJa!=='string'||!card.effectJa||
  !card.source?.startsWith('https://www.unionarena-tcg.com/jp/cardlist/'))
  throw Error(card.id+' requires the official Japanese printed card');
 if(program.implementation!=='vanilla'&&program.implementation!=='dsl')
  throw Error(card.id+' must provide Universal V2 DSL or vanilla');
 const printed=card.effectJa!=='-'&&card.effectJa!=='';
 if(!printed&&program.implementation!=='vanilla')
  throw Error(card.id+' no-effect print must use vanilla');
 if(printed&&program.implementation==='vanilla')
  throw Error(card.id+' printed effects cannot be vanilla');
 for(const key of Object.keys(program)){
  if(!SHARED_KEYS.has(key))throw Error(card.id+' unsupported Uma Musume program field '+key);
 }
 const {ready,implementation,...shared}=program;
 return Object.freeze({
  id:card.id,name:card.nameJa,color:card.color,type:card.type,
  energy:card.energy,ap:card.ap,bp:card.bp,gen:card.gen,trigger:card.trigger,
  traits:[...(card.traits||[])],
  implementation,effects:{},...shared
 });
}

export function createUpdSharedStagingPack({cards,version}){
 if(!Array.isArray(cards)||typeof version!=='string')
  throw Error('Uma Musume staging requires source cards and a version');
 const seen=new Set();
 const ready=[];
 for(const card of cards){
  if(seen.has(card.id))throw Error('Duplicate Uma Musume numbered card '+card.id);
  seen.add(card.id);
  const compiled=updSharedCard(card);
  if(compiled)ready.push(compiled);
 }
 if(!ready.length)throw Error('No verified Uma Musume programs');
 return createUniversalPack({id:'upd',version,cards:ready});
}
