import {validatePrintedPlayFilter} from './ap-discounts.mjs';
import {SHARED_PRINT_OPS,verifySharedPrintOp,assertSharedPrintPlacement,sharedPrintMain} from './shared-print.mjs';
import {SHARED_PRINT_MORE_OPS,verifySharedPrintMoreOp,sharedPrintMoreMain,validateSharedPrintMoreCard} from './shared-print-more.mjs';
import {SHARED_PRINT_NEXT_OPS,verifySharedPrintNextOp,assertSharedPrintNextPlacement,sharedPrintNextMain,validateSharedPrintNextCard} from './shared-print-next.mjs';
import {SHARED_PRINT_LAST_OPS,verifySharedPrintLastOp,assertSharedPrintLastPlacement,sharedPrintLastMain,validateSharedPrintLastCard} from './shared-print-last.mjs';
import {SHARED_PRINT_VOL2_OPS,verifySharedPrintVol2Op,sharedPrintVol2Main,validateSharedPrintVol2Card} from './shared-print-vol2.mjs';
import {MCR_FINISH_OPS,verifyMcrFinishOp,mcrFinishMain,validateMcrFinishCard} from './mcr-finish.mjs?v=20261125mcr12';
import {GIM_FINISH_OPS,verifyGimFinishOp,gimFinishMain,validateGimFinishCard} from './gim-finish.mjs?v=20261201gim2c';
import {GIM2_OPS,verifyGim2Op,gim2Main,validateGim2Card} from './gim2-finish.mjs?v=20261201gim2c';
import {UMA_OPS,verifyUmaOp,umaMain,validateUmaCard} from './shared-uma.mjs?v=20261205upd8';
// UNION ARENA Universal Rules v2 (experimental; NOT used by Production matches).
import {expandAbilityTemplates} from './ability-templates.mjs';
import {validateCompletedMoveCondition} from './zone-move-events.mjs?v=20261204upd2';
import {validateSelectionHandTaxProfile} from './selection-hand-tax.mjs';
// Data schema and *explicit* ability coverage. No automatic inference from
// Japanese/translated prose and no optimistic `auto:true` for unported cards.
export const V2_PHASES=Object.freeze(['start','move','main','attack']);
export const V2_CARD_TYPES=Object.freeze(['character','event','field']);
export const V2_TRIGGERS=Object.freeze(['draw','get','final','active','special','color','raid']);
export const V2_EFFECT_TIMINGS=Object.freeze(['onPlay','onRaid','onAttack','onAttackBlocked','onBlock','onRaided','onRetire','onOutsideRecover']);
export const V2_EFFECT_OPS=Object.freeze(['mayRetireSelfDraw','handOutsideIfEnergy','drawEndIfExclusiveTrait','mayShiftStepOther','buffOwnByFrontDuration','frontBaseOrInstead','drawThenMayPayDraw','grantImpactNullThisTurn','retireOppFrontByNameCap','recoverOutsideTrigger','drawIfPreviousHandName','mayHandThenSelfDeckTop','stripOwnRaidThenReraid','bounceOrRetireDuringAttack','handIncludesRestOrRaid','buffSelfIfAttackerRaid','chooseUpToPayTwo','chooseRetireCapOrPeek','searchTopDeployInstead','grantFieldNameIncludesMustBlock','placeOppFrontOnTheirDeck','placeOppFrontDeckSide','activeSelfIfNameIncludes','grantFrontIncludesWinDraw','inspectTopDistinctTraitAndName','drawUpToFacedownUnder','bounceOppFrontHalfSelfBp','returnRaidBottomToHand','grantNamedSelectHandTax','mayDiscardActiveFrontBuff','grantOtherSelectionApTax','grantFrontAttackBlockBan','sumDiscardRecoverMinEnergy','millIfEnteredFromOutside','outsideEntryTraitDown','mayMoveOppLowGenToFront','deployOutsideActiveFront','activeOwnName','drawUpToIfHandAtMost','deployNamedLocked','optionalBounceUnionBuff','traitlessFieldAttackKit','optionalUnionDiscardEnterActive','millRetireScale','lookFacedownToHand','optionalRetireFrontTuck','optionalRevealUnionTopMoveGen','optionalHandThenRestSelf','optionalEnergyRaidSelf','nonHandEntryDrawImpact','optionalRestNamedThenBattle','retireOrRemoveFront','recoverOutsideType','optionalHandOutsideThenRestDeploy','grantSelfColorEnergyThisTurn','grantNamedAttackEndReactive','optionalDiscardThenActive','frontMillScaleBp','optionalDiscardActiveUnattacked','optionalRestDrawIfNoOppRetired','optionalRestOwnFrontThenImpact','moveOppFrontEnergyVacate','lookUnderReorderThenOutside','activeOwnRequiredEnergyBuff','optionalDrawOne','payHandThenActive','discardUntilHand','discardThenRetireScaled','damagePlayer','grantNextBpWindow','grantSelfFirstAttackBlockAtLeast','stripNamedFacedownPairBuff','recoverOutsideAny','nextEligibleHandPlayApDiscount','draw','drawEach','drawOpponent','drawIfOwnName','drawIfOwnTraitCount','drawIfOwnOutsideNamedCountAtLeast','drawThenIfTriggerless','drawIfOwnTriggerlessAtLeast','activeOwnThenFollow','grantImpactOrDamage','activeUnraidedRaidGrant','buffNameOrIncludesUntilNext','optionalRestNamedActiveDraw','deployOrFilterRest','deployHandRestScaled','restEnergySumGrant','optionalDiscardReenterRest','stripAllUnder','activeOwnColor','peekTopTriggerlessMayHand','drawIfOwnFieldExists','drawIfOwnEnergyAtLeast','drawIfOppRestCharacter','drawIfOppCharacterBpAtLeast','drawIfOwnNameAndHandFewer','activeOwnNamed','buffNamedThisTurn','grantNamedSniperThisTurn','grantNamedCharacterSniperShield','grantSelfSniperThisTurn','grantSelfEnergyAttackThisTurn','grantSelfBpSniper','grantHandEnergyNameIncludes','grantConditionalSniperThisTurn','optionalReadyApThen','grantAttackPhaseEndHand','grantSelfAttackWinDrawThisTurn','grantSelfMustBlockThisTurn','buffSelfUntilNextOwnStart','grantSelfAttackEndSwapThisTurn','millTop','buffSelf','buffSelfPerOwnOutsideGroups','enemyBpDown','drawDiscard','recoverAp','peekTopOne','peekTopOrBottom','revealTopTraitHandElseTop','grantOppCannotMove','bounceOrRetireFrontByName','grantOwnFieldBpDownImmuneUntilNextOwnStart','buffOwnUnion','retireOppFrontPerName','retireOppFrontCategoryScale','optionalRestOppFrontIfFrontName','retireOppFieldUpTo','optionalRestOtherFrontTraitThenActive','peekTopOrOutside','searchTopConditionalDiscard','grantNamedUnblockedOptionalDraw','loseOwnTurnText','optionalRetireOwnTraitThen','activeNamedRestingFront','optionalRestNamedFrontThen','moveOppFrontBpOrBottom','outsideUnionToDeckTopThenActiveAp','retireOppFrontUnderBp','retireOppFrontOneUnderBp','conditionalBounceOrRetireByOwnOutsideNames','stripOppRaidTop','restOppFrontUnderBp','restOppFrontBpAtLeast','restOppFrontOne','skipNextActiveOppRest','forbidAttackOppFrontOne','restOrRetireOppFrontByLife','restSilenceOppFrontIfOwnOutsideField','retireOwnFieldOne','retireOwnCharacterOne','optionalRetireThenProgram','retireOppFrontIfFacedown','buffOwnTrait','drawIfRaidUnderFacedown','searchDeckOne','recoverOutsideOne','recoverOutsidePrintedBp','discardToDraw','searchDeckMany','discardGate','removeOutsideThen','searchDeckWhere','inspectTopArrange','inspectTopAnyOutside','revealTopHandOutsideUnlessRaid','restOppFrontStripLock','searchTopPlaceTop','searchTopOneBottomDiscard','searchTopExceptNameBottom','searchTopUpToTwoBottom','enemyFrontAllBpDown','retireOppFrontAllUnderBp','buffOwnTraitAllTurn','buffSelfIfFirstAttack','bounceOwnOtherUnderEnergy','recoverOutsideColorUnderEnergy','recoverOutsideTraitlessUnderEnergy','deployOutsideTraitlessRestOrRaid','deployOutsideRest','deployOutsideNameRest','deployNamedFromZones','deployTraitFromZones','payApDeployNamedRest','inspectTopTraitOutside','buffOwnField','buffOwnCurrentBp','oncePerTurnGate','chooseOne','deployOwnHandRest','deployOwnHandSpecial','deployOwnHandRestOrRaid','raidOwnHandNamed','optionalPayApThen','discardOppHand','retireSourceOnPhaseEnd','activeSelfIf','grantOnAttack','grantSelectionApTaxOwnOtherTrait','grantFrontEnergyOwnOtherFrontTrait','grantOwnFrontChoiceProtection','grantCauseBlockAtMost','handBottomGrantDoubleAttack','handBottomThenDraw','payApDeployMovedActive','noteEntryTurn','grantSelfEnergyMoveOnAttackStart','grantSelfTriggerUnchosen','outsideColorEnergyHandOrRest','moveOtherAcrossOrRemove','raidBaseEnergyThen','grantSelfAttackDamageThisTurn','restOppFrontLockActive','removeAnyOutsideScale','inspectTopColoredNamesOutside','drawDiscardIfEffectApPaid','activeSelf','grantSelfImpactThisTurn','grantOwnNameBlockAtLeast','drawIfNameOrDistinctColorNames','inspectTopNamesOutside','grantImpactNullUntilNextOwnStart','buffOtherIfFirstAttack','millUpToThenRecover','removeOppFrontUnderBp','discardUpToThenDraw','searchTopAddOneMillRest','buffDistinctTraitNames','grantFirstAttackUntilNextOwnStart','raidBaseNameThen','grantUnblockedDrawThisTurn','drawIfOwnNameOrRaidBase','replayRaidBase','returnOwnRaidBase','lookTopDeployRest','optionalRemovedNameSelfGrant','outsideRecoverOrRestPlay','buffMaxOwnBpImpact','gainSelfEnergyIfAtLeast','grantAllFrontEnergyThisTurn','outsideToDeckTop','recoverNamesThenHandRaidDiscount','buffOwnOtherScaled','mayStepFrontFromEnergy','lookTakeOrdered','facedownEntryScale','maySpendFacedown','galaxyBurstEntry','mayAbsorbFront','simonLowEntry','replayNamedEntry','mayRaidOntoSelf','lagannEntryLadder','drawIfOwnEventUsed','drawIfOppFrontBelowPrinted','drawDiscardIfEveryOwnCharacterNamed','retireOppFrontTiered','restOppFrontByOutsideEvents','searchTopTraitOrEventAp','discountNextNamedHandEnergy','retireOppFrontAtLeastBp','retireOppFrontAtMostBp','retireOppFrontScaledBp','grantHandCharacterBpMay','buffEitherOther','returnPrintedActiveBuff','removeNamedOutsideActive','payHandOrRestForNamed','handTopBuffSelf','optionalRestFrontRecoverAp','drawHandTop','optionalDiscardActiveSelf','deployOwnHandNamedRest','revealTopHandOrAffordableNamed','drawThenPlaceHand','optionalHandOutsideActiveIf','buffNamedImpactDuration','takeTopHandRestOutside','buffEitherField','revealHandBottomOutsideCharacter','restOwnActiveFrontDraw','deployOwnRaidBaseRest','deployRaidBottomActive','restOrRetireFrontAtMost','restSkipOrMayRetire','retireNamedThenDraw','peekTopOneIfFieldNames','buffNamedImpactDraw','deployOutsidePrintedRest','grantPrintedBlockAtLeast','moveOppFrontToEnergy','impactIfEveryOwnTraitless','deployOutsidePrintedActive','bounceThenAffordableSubaru','grantBounceInstead','removeOppFieldOne','handOutsideReenterFaceDown','activeOwnTrait','grantOwnOtherTraitImpact','grantOppBlockAtLeast','grantSelfAttackSkipThisTurn','deployOutsideFiltered','ifLiveThen','swapEnergyWithFrontSkip','drawTuckHandUnder','chainRaidHand','retireOppFrontOne','recoverOutsideCharacterUnderEnergy','payApDiscardOutsideRaid','activeOwnTraitLines','activeSkipPair','grantSelfSkipNextActive','drawBottomSkipNextActive','drawBpIfOwnFieldReturned','grantOwnFrontAuraThisTurn','grantSelfStayWardUntilNextOwnStart','grantOppFrontCannotBlockThisTurn','mayHandRestThenOppFrontRest','replayOnPlay','nextScaledEventApDiscount','allNamedEnergyBounce','drawIfAllOwnFieldNamed','grantSubaruHandTaxThisTurn','scheduleAttackStartAp','deployOutsideNamedRestRetireEnd','grantNamedLoseBattleReady','banAttackMoveOtherLine','optionalRetireExceptNamesTuckActive','restOwnFrontOne','searchTopDistinctBottomDiscard','buffOwnOthersFixed','grantSelfDoubleAttackThisTurn','frontGrantKit','ifEnteredFromRemoved','restEnterRemovedOne','grantSelfUnchosenThisTurn','activeOwnOther','grantSelfBlockAtLeastUntilNextOwnStart','grantOtherFieldFrontEnergyThisTurn','deployOutsidePrinted','buffOwnOthersUpTo','buffEnergyNamedIfRaidedFront','buffOwnIfAbovePrinted','recoverOutsideNameColor','drawDiscardOrDrawIfBelowPrinted','chooseOneIfBelowPrinted','grantNamedReadyOnAttack','grantNamedBuffSniper','banSelfAttackThisTurn','deployOwnHandFreshName','deployOutsideNameColorEnergy','grantSelfAttackDrawThisTurn','buffAnyCharacter','chooseFrontOrOwnTrait','revealHandBottom','deployOutsidePrintedExcept','activeApIfNameEntered','drawIfSelfBpAtLeast','returnRetiredToHand','activeEnergyNamed','grantFirstAttackKit','swapOrBuff','frontOppTriggerDrawDiscard','revealOppTopPlace','chooseEnergyRevealOutside','optionalRemoveHandThen','removeHandTraitScaleRetire','nameEnergyRevealHandRemove','removeHandTraitCapScale','retireOppFrontRest','markOppFrontRetireNextStart','bounceOppFrontOneUnderBp','oppFrontRestBranch','grantPrintedLock','drawRemoveIfName','retireOwnTraitFollow','lookTopHandOutsideBottom','drawDiscardIfFieldAny','retireOwnMissingTraitThen','deployOutsideColorTraitActive','recoverOutsideUnderEnergy','recoverOutsideFiltered','deployOutsideExactRest','deployOutsideTraitApRest','deployOutsideColorApNameOrTraitRest','buffNamedImpact','buffNameOrTraitImpact','restActiveNamedReadyAp','readyNameOrTrait','protectNameOrTrait','sacrificeNamedChain','retireEqualFrontPair','restOppFrontMinBp','discardOppHandIfFewer','grantNamedFieldProtection','grantOtherRequiredEnergyThisTurn','activeOtherTrait','moveEnergyTraitToFront','restOppFrontApLock','grantOtherImpactThisTurn','returnSourceToHand','optionalOwnLifeToHandThenDraw','grantSelfBlockAtLeast','inspectTopColorAnyOutside','buffOwnNameIfPrintedEnergy','retireLifeHandOrReturn','retireToRemovedHandRest','retireSelfToRemoved','retireSelfAtOwnStart','stripSelfRaidTopAtOwnStart','optionalRetireOtherIfFrontName','optionalRemoveOwnOtherThen','buffOwnOtherTraitUpTo','activeTraitlessOther','raidBaseRestIfName','optionalTuckDeckTopUnder','buffOwnNames','restNamedActiveFrontThenDraw','mayDrawDiscardIfOwnEvent','buffSelfIfFrontOpen','searchTopAnyReadyAp','buffOwnCharactersAll','grantPrintedApImpact','grantNamedBuffAttackDraw','mayMoveSelfToFront','grantSelfFrontEnergyUntilNextOwnStart','retireOwnFieldThenDifferent','outsideTriggerDrawBranch','drawIfOutsideEventTriggers','retireOppFrontByOutsideTriggers','grantSelfImpactIfOutsideTriggers','mayRemoveNamedZones','retireOwnOtherCardThen','moveOppFrontIfEvent','mayDrawOne','optionalDrawSkipNextActive','replayOnPlayIf','grantOtherUntargetable','drawDiscardIfFrontOpen','buffEnergyMoveFront','recoverOutsideEventNoFinal','gainRetireUnlessCharacterEntry','activeOwnOne','choosePrintedOptions','lookTopScript','bottomOwnCharacterThen','chooseUpToDistinctOrdered','readyApIfOutsideTriggerKinds','restActiveFieldThenDrawDiscard','deployOwnHandActiveNoRaid','okabeMayuriRestOrRaid','mayuriEntryFork','recoverOutsideNamedEnergy','skuldFollow','okabeZoneEntry','grantOnRetire','mayDiscardActiveIfOutsideFields','sniperRaidedStripSelf','grantSelfImpactIfNamedEvent','deployOutsideNameApRestOrRaid','protectMinGenTrait','activeOwnApIfName','raidBaseRestOrHand','optionalDrawIfOwnName','removeOutsideUpTo','retireSelfRemovedRestPair','noteNextRemovedApCut','inspectTopCharacterOutside','removeFrontWithSelf','bounceNamedFrontCut','revealTopNameOrTrait','revealTopTraitOptionalHand','tuckNamedDrawDeploy','noteNextHandEventApCut','grantOppBelowPrintedBlock','mayDrawDiscard','maySwapOwnFrontEnergy','mayShiftOwnCharacter','mayShiftOwnOnPlay','placeHandOnDeckTop','grantOwnFieldAttackKit','activeOwnTraitExceptName','buffNamedFrontsThisTurn','optionalLifeToHandUntilStart','armNextNamedTraitEntry','drawIfOwnTraitUsed','grantOwnBlockAtMost','grantOwnTraitBlockAtLeast','drawDiscardIfOwnName','retireOppFrontHandTraitScale','buffOwnFrontImpactIfName','grantFrontTraitImpactPlus','drawDiscardIfOwnNames','lookTopDeployAffordable','mayRemoveOutsideDiscardGrantDouble','lookTopTakeOneReadyIf','deployOutsideColorTraitRest','attackWinLookBuff','resolveFrontNamedAttackEndSwap','grantNamedTraitDouble','restGenEnergySwap','retireOppFieldGenAtMost','frontTraitImpactRaidToLife','lookTopNameOrLowEnergy','bottomThenRetireFront','grantTraitActiveEntryThisTurn','ownLifeToOutside','mmm2','iys','kjn','aot','aot2','kmr','kmr2','csm','bounceOrRetireOppByFieldTrait','optionalHandTraitOutsideThenActive','optionalHandOutsideThenRaidBase','silencePrintedSelf','optionalRetireOwnOtherThen','drawUntilHand','tuckFacedownUnder','stripFacedownToOutside','lookUnderToHandThenActive','deployOwnHandActiveOrRaid','placeHandOutside','optionalHandOutsideThen','optionalExceptHandOutsideRest','reorderOwnLife','returnOtherActiveThenHandActive','payHandOutsideIfFrontOpen','grantTraitLeaveDraw','retireSelfIfFacedownAtLeast','stripAnyOwnFacedown','optionalTriggerlessHandActive','ownTurnHandOutsideActiveAp','tuckOutsideUnderNamedHost','optionalOwnRetireFrontDiscount','activeOwnExceptName','revealFacedownUpTo','optionalRemoveTraitKit','tuckOutsideNamedPerEnergy','grantDoubleAttackIfOppBelowPrinted','optionalRemoveHandGrantMains','peekTopOrRemoved','grantChosenImpact','pairHandBuff',...SHARED_PRINT_OPS,...SHARED_PRINT_MORE_OPS,...SHARED_PRINT_NEXT_OPS,...SHARED_PRINT_LAST_OPS,...SHARED_PRINT_VOL2_OPS,...MCR_FINISH_OPS,...GIM_FINISH_OPS,...GIM2_OPS,...UMA_OPS]);
const integer=(v,low=0)=>Number.isInteger(v)&&v>=low;
function validPrintedLookFilter(f){
 return f&&typeof f==='object'&&!Array.isArray(f)&&Object.keys(f).length===2&&
  ['name','trait','color','type','printedRequiredEnergyAtMost','printedApAtLeast','traitlessCharacterOrField'].includes(f.field)&&
  (f.field==='traitlessCharacterOrField'?f.value===true:
   f.field==='printedRequiredEnergyAtMost'?integer(f.value)&&f.value<=30:
   f.field==='printedApAtLeast'?f.value===2:
   typeof f.value==='string'&&!!f.value.trim()&&f.value.length<=80&&
    (f.field!=='type'||V2_CARD_TYPES.includes(f.value)));
}
const own=(object,key)=>Object.prototype.hasOwnProperty.call(object,key);
// Shared board predicate used by passive bonuses and on-play ACTIVE.
// The shape is the printed query, never a title-specific reducer.
function assertLiveCondition(q,label,allowRequiredEnergy=false){
 if(q&&typeof q==='object'&&!Array.isArray(q)&&(q.logic==='all'||q.logic==='any')){
  if(!['own','opponent','any'].includes(q.turn)||!Array.isArray(q.checks)||
   q.checks.length<2||q.checks.length>3||
   Object.keys(q).some(k=>!['logic','turn','checks'].includes(k)))
   throw Error(label+' invalid compound condition');
  for(const check of q.checks)assertLiveCondition(check,label,allowRequiredEnergy);
  return;
 }
 if(!q||typeof q!=='object'||Array.isArray(q)||
  !['own','opponent','any'].includes(q.turn)||
  !['ownEffectHandOutsideAtLeast','ownOtherFrontEnergyAtMost','nonMovePhaseLineMove','outsideCount','ownNameExists','ownNameAbsent','ownFrontOnlyName','ownNameOrRaidBase','ownFieldHasAllNames','ownTraitCount','ownCardTraitCount','ownEnergyAtLeast','ownRequiredEnergySumAtLeast','ownHandCountAtLeast','ownHandCountAtMost','oppFrontCountAtLeast','ownFrontCountAtLeast','ownLifeAtMost','ownEffectHandOutsideOrRecovery','ownEventUsedThisTurn','ownNamedCardsUsedThisTurn','ownRetiredThisTurn','retireCountThisTurn','ownOutsideNamedCountAtLeast','ownDistinctUnionNames','ownOutsideTraitCountAtLeast','ownTraitOutsideRemovedAtLeast','ownRestPrintedBpAtMost','oppCharacterBpAtLeast','selfCurrentBpAtLeast','selfLiveBpAbovePrinted','ownFrontRaidedTraitExceptName','raidUnderPrintedBpAtLeast','ownEffectHandToOutside','otherOwnCharacterBpAtLeast','oppCharacterCurrentBpCount','oppRestCharacter','oppRestCharacterCount','ownPrintedApAtLeast','ownHandToOutsideThisTurn','ownLifeToHandThisTurn','ownHandFewerThanOpponent','ownEffectApPaidColor','ownNameOrDistinctPrintedColorNames','ownDistinctPrintedColorNames','oppFrontCurrentBpBelowPrinted','oppFieldCurrentBpBelowPrinted','ownAnyNameExists','ownNameAndDeckAtMost','ownFrontNoOtherCharacter','otherOwnCharacterRetiredThisTurn','ownPrintedCharacter','ownOutsideEventCountAtLeast','ownDeckCharacterEntryThisTurn','ownNameAndOutsideEvents','ownTurnFacedownUnder','ownDistinctTraitNames','ownPrintedTraitCount','ownDistinctTraitEntriesThisTurn','ownRestPrintedBpCount','selfOnField','oppFrontLiveBpBelowPrinted','oppFrontBelowPrintedCount','ownRemovedCountAtLeast','ownRemovedDistinctTrait','selfRequiredEnergyAtLeast','ownOtherRequiredEnergyAtLeast','ownTriggerEnteredThisTurn','ownTriggerlessAtLeast','ownOtherCardEnergyAtLeast','ownActivateMainAtLeast','oppLifeAtLeast','ownFieldNoOtherTrait','controllerTurn','selfMovedThisTurn','ownEffectCharacterEntryOrRaidThisTurn','selfOwnEffectRaid','selfEnteredByOwnEffect','sameLineName','ownTraitUsedThisTurn','ownCharacterFromOutsideThisTurn','selfFacedownUnder','ownNamedAttackedThisTurn','ownRemovedUseThisTurn','ownRaidColorTrait','ownNameInFieldOrOutside','ownNameLeftThisTurn','ownOtherLostBattleThisTurn','ownUnraidedRaidCharacter','ownFrontPrintedEnergies','ownEffectDeckToHandByName','selfLiveEnergyAtLeast','ownNameIncludes','selfOnEnergy','ownOutsideDistinctColorTraitNames','opponentDrewThisTurn','drawnThisTurnAtLeast','ownOutsideRaidNameAtLeast','ownNameIncludesAll','ownNameIncludesInFieldOrOutside','sameLineNameIncludes','ownOtherFrontPrintedBpAtMost','ownFrontPrintedBpAtMost','ownFrontLiveBpAtLeast','ownFrontLiveExceptName'].includes(q.kind))
  throw Error(label+' invalid passive condition');
 if(q.kind==='ownOtherFrontPrintedBpAtMost'||q.kind==='ownFrontPrintedBpAtMost'){
  if(q.turn!=='own'||!integer(q.maxPrintedBp,500)||q.maxPrintedBp>10000||q.maxPrintedBp%500!==0||
   Object.keys(q).length!==3||Object.keys(q).some(k=>!['kind','turn','maxPrintedBp'].includes(k)))
   throw Error(label+' invalid front printed BP');
  return;
 }
 if(q.kind==='ownFrontLiveBpAtLeast'){
  if(q.turn!=='any'||!integer(q.minBp,500)||q.minBp>50000||q.minBp%500!==0||
   Object.keys(q).length!==3||Object.keys(q).some(k=>!['kind','turn','minBp'].includes(k)))
   throw Error(label+' invalid front live BP');
  return;
 }
 if(q.kind==='ownEffectHandOutsideAtLeast'){
  if(q.turn!=='own'||!integer(q.min,2)||q.min>10||Object.keys(q).length!==3||
   Object.keys(q).some(k=>!['kind','turn','min'].includes(k)))
   throw Error(label+' invalid own-effect hand leave');
  return;
 }
 if(q.kind==='ownOtherFrontEnergyAtMost'){
  if(q.turn!=='own'||!integer(q.maxEnergy,0)||q.maxEnergy>9||!integer(q.min,1)||q.min>4||
   Object.keys(q).length!==4||
   Object.keys(q).some(k=>!['kind','turn','maxEnergy','min'].includes(k)))
   throw Error(label+' invalid other front energy');
  return;
 }
 if(q.kind==='nonMovePhaseLineMove'){
  if(q.turn!=='own'||Object.keys(q).length!==2||
   Object.keys(q).some(k=>!['kind','turn'].includes(k)))
   throw Error(label+' invalid non-move-phase line move');
  return;
 }
 if(q.kind==='ownFrontLiveExceptName'){
  if(q.turn!=='own'||typeof q.name!=='string'||!q.name.trim()||q.name.length>80||
   !integer(q.minBp,500)||q.minBp>50000||q.minBp%500!==0||
   Object.keys(q).length!==4||Object.keys(q).some(k=>!['kind','turn','name','minBp'].includes(k)))
   throw Error(label+' invalid named front BP');
  return;
 }
 if(q.kind==='ownNameIncludesInFieldOrOutside'&&(q.turn!=='any'||
  !Array.isArray(q.names)||q.names.length!==1||typeof q.names[0]!=='string'||
  !q.names[0].trim()||q.names[0].length>80))
  throw Error(label+' invalid field-or-outside name');
 if(q.kind==='sameLineNameIncludes'&&(q.turn!=='own'||
  typeof q.includes!=='string'||!q.includes.trim()||q.includes.length>80))
  throw Error(label+' invalid same-line name');
 if((q.kind==='ownNameIncludes'||q.kind==='ownNameIncludesAll')&&(
  !['field','front','energy'].includes(q.zone)||
  !Array.isArray(q.names)||q.names.length<1||q.names.length>3||
  q.names.some(n=>typeof n!=='string'||!n.trim()||n.length>80)||
  new Set(q.names).size!==q.names.length))
  throw Error(label+' invalid name-includes condition');
 if(q.kind==='ownOutsideDistinctColorTraitNames'&&(
  !['yellow','blue','red','green','purple'].includes(q.color)||
  typeof q.trait!=='string'||!q.trait.trim()||q.trait.length>80||
  !integer(q.min,1)||q.min>8))
  throw Error(label+' invalid outside distinct names');
 if((q.kind==='selfOnEnergy'||q.kind==='opponentDrewThisTurn')&&
  Object.keys(q).length!==2)
  throw Error(label+' invalid simple live condition');
 if(q.kind==='drawnThisTurnAtLeast'&&q.turn!=='any')
  throw Error(label+' cards drawn this turn are not a turn icon');
 if(q.kind==='ownOutsideRaidNameAtLeast'&&(q.turn!=='own'||
  typeof q.name!=='string'||!q.name.trim()||q.name.length>80||q.name!==q.name.trim()||
  !integer(q.min,1)||q.min>20))
  throw Error(label+' invalid outside Raid-name count');
 if(q.kind==='selfRequiredEnergyAtLeast'&&allowRequiredEnergy!==true)
  throw Error(label+' required-energy gate is only a name-once active');
 const namedZone=['ownNameInFieldOrOutside','ownNameLeftThisTurn','ownEffectDeckToHandByName'].includes(q.kind);
 const frontEnergies=q.kind==='ownFrontPrintedEnergies';
 const liveEnergy=q.kind==='selfLiveEnergyAtLeast';
 if(namedZone&&(typeof q.name!=='string'||!q.name.trim()||q.name.length>80||q.name!==q.name.trim()||
  (q.kind!=='ownNameInFieldOrOutside'&&q.turn!=='own')||
  (q.kind==='ownNameInFieldOrOutside'&&q.turn!=='own')))
  throw Error(label+' invalid named field condition');
 if(frontEnergies&&(q.turn==='opponent'||!Array.isArray(q.energies)||q.energies.length<2||
  q.energies.length>3||new Set(q.energies).size!==q.energies.length||
  q.energies.some(n=>!integer(n,1)||n>9)))
  throw Error(label+' invalid front energy pair');
 if(liveEnergy&&(q.turn!=='any'||!integer(q.min,1)||q.min>30))
  throw Error(label+' invalid live energy gate');
 if((q.kind==='ownOtherLostBattleThisTurn'||q.kind==='ownUnraidedRaidCharacter')&&q.turn!=='own')
  throw Error(label+' battle and raid gates are own-turn');
 const otherEnergy=q.kind==='ownOtherRequiredEnergyAtLeast';
 // 他のキャラで必要エナジーがN以上のものがM枚以上. This card, a facedown
 // card, and a field are not counted. Front and energy are both 自分の場.
 if(otherEnergy&&(q.turn!=='any'||q.zone!=='field'||q.excludeSelf!==true||
  !integer(q.minEnergy,1)||q.minEnergy>30||!integer(q.min,1)||q.min>8))
  throw Error(label+' invalid other required-energy count');
 if(q.kind==='ownTriggerEnteredThisTurn'&&(q.turn!=='own'||
  !['draw','get','active','final','color','raid','special'].includes(q.trigger)||
  Object.keys(q).length!==3||
  Object.keys(q).some(k=>!['kind','turn','trigger'].includes(k))))
  throw Error(label+' invalid own-trigger entry condition');
 if(q.kind==='ownTriggerlessAtLeast'&&(q.turn!=='any'||q.zone!=='field'||
  !integer(q.min,1)||q.min>8||Object.keys(q).length!==4||
  Object.keys(q).some(k=>!['kind','turn','zone','min'].includes(k))))
  throw Error(label+' invalid triggerless field condition');
 if(q.kind==='ownOtherCardEnergyAtLeast'&&(q.turn!=='own'||q.zone!=='field'||
  q.excludeSelf!==true||!integer(q.min,1)||q.min>7||
  !integer(q.minEnergy,0)||q.minEnergy>9||Object.keys(q).length!==6||
  Object.keys(q).some(k=>!['kind','turn','zone','excludeSelf','min','minEnergy'].includes(k))))
  throw Error(label+' invalid other-card energy condition');
 if(q.kind==='ownActivateMainAtLeast'&&(q.turn!=='any'||q.zone!=='field'||
  !integer(q.min,1)||q.min>8||
  (q.excludeSelf!==undefined&&q.excludeSelf!==false&&q.excludeSelf!==true)||
  Object.keys(q).some(k=>!['kind','turn','zone','min','excludeSelf'].includes(k))))
  throw Error(label+' invalid passive condition');
 if(q.kind==='oppLifeAtLeast'&&(q.turn!=='any'||!integer(q.min,1)||q.min>7||
  Object.keys(q).some(k=>!['kind','turn','min'].includes(k))))
  throw Error(label+' invalid passive condition');
 if((q.kind==='ownRemovedCountAtLeast'||q.kind==='ownRemovedDistinctTrait')&&q.turn!=='any')
  throw Error(label+' removed-zone predicate is not turn-gated');
 if(q.kind==='ownEventUsedThisTurn'&&q.turn==='opponent')
  throw Error(label+' event-use predicate is not an opponent-turn gate');
 if(q.kind==='ownEventUsedThisTurn'&&q.turn!=='own'&&q.turn!=='any')
  throw Error(label+' event-use predicate requires own turn');
 if(q.kind==='ownNamedCardsUsedThisTurn'&&(q.turn!=='own'||
  !Array.isArray(q.names)||q.names.length<1||q.names.length>4||
  new Set(q.names).size!==q.names.length||
  q.names.some(n=>typeof n!=='string'||!n.trim()||n.length>80)||
  Object.keys(q).some(k=>!['kind','turn','names'].includes(k))))
  throw Error(label+' named-use predicate needs this turn and printed names');
 if(q.kind==='ownTraitUsedThisTurn'&&(q.turn==='opponent'||
  typeof q.trait!=='string'||!q.trait.trim()||q.trait.length>40))
  throw Error(label+' trait-use predicate needs this turn and a printed trait');
 if(q.kind==='controllerTurn'&&q.turn!=='own')
  throw Error(label+' controller turn is the printed own-turn gate');
 if(q.kind==='ownDeckCharacterEntryThisTurn'&&q.turn!=='own')
  throw Error(label+' deck character entry is an own-turn bonus');
 if(q.kind==='ownEffectCharacterEntryOrRaidThisTurn'&&q.turn!=='own')
  throw Error(label+' own-effect character entry is an own-turn bonus');
 if(q.kind==='selfOwnEffectRaid'&&q.turn!=='any')
  throw Error(label+' own-effect raid is not a turn gate');
 // Optional precise cause type. Omitting the field preserves all older
 // own-effect entry cards. A FIELD-source effect never passes this filter.
 if(q.kind==='selfLiveBpAbovePrinted'&&q.turn!=='any')
  throw Error(label+' live BP above printed BP is not a turn gate');
 if(q.kind==='ownFrontRaidedTraitExceptName'&&(q.turn!=='any'||
  typeof q.trait!=='string'||!q.trait.trim()||q.trait.length>80||q.trait!==q.trait.trim()||
  typeof q.nameExcludes!=='string'||!q.nameExcludes.trim()||q.nameExcludes.length>40||
  q.nameExcludes!==q.nameExcludes.trim()))
  throw Error(label+' invalid raided-trait front condition');
 if(q.kind==='selfEnteredByOwnEffect'&&q.sourceTypes!==undefined&&(
  !Array.isArray(q.sourceTypes)||q.sourceTypes.length!==2||
  !q.sourceTypes.includes('character')||!q.sourceTypes.includes('event')||
  new Set(q.sourceTypes).size!==2))
  throw Error(label+' invalid own-effect entry source kinds');
 // 場上同時符合顏色、特徵與突襲關鍵字。缺一項就不成立。
 if(q.kind==='ownRaidColorTrait'&&(q.turn!=='any'||
  !['field','front','energy'].includes(q.zone)||
  !['blue','yellow','green','purple','red'].includes(q.color)||
  typeof q.trait!=='string'||!q.trait.trim()||q.trait.length>80||
  q.raidKeyword!==true))
  throw Error(label+' invalid raid color and trait');
 if(q.kind==='ownCharacterFromOutsideThisTurn'&&q.turn!=='own')
  throw Error(label+' outside character entry is an own-turn bonus');
 if(q.kind==='selfFacedownUnder'&&q.turn==='opponent')
  throw Error(label+' direct facedown under is not an opponent-turn gate');
 if(q.kind==='ownRemovedUseThisTurn'&&q.turn!=='own')
  throw Error(label+' removed-area use is an own-turn bonus');
 if(q.kind==='ownNamedAttackedThisTurn'&&(q.turn!=='own'||
  typeof q.name!=='string'||!q.name.trim()||q.name.length>80))
  throw Error(label+' named attack is an own-turn bonus');
 if(q.kind==='sameLineName'&&(q.turn!=='own'||typeof q.name!=='string'||
  !q.name.trim()||q.name.length>80))
  throw Error(label+' same-line name is an own-turn bonus');
 if(q.kind==='ownNameAndOutsideEvents'&&q.turn!=='own')
  throw Error(label+' named character plus outside events is an own-turn bonus');
 if(q.kind==='ownTurnFacedownUnder'&&q.turn!=='own')
  throw Error(label+' facedown under is an own-turn bonus');
 if(q.kind==='ownEffectHandOutsideOrRecovery'&&q.turn!=='own')
  throw Error(label+' invalid effect-zone own-turn condition');
 // turn:'any' is the printed check with no extra turn icon. turn:'own'
 // is the printed 自分のターン中 icon. Opponent turn is not this sentence.
 if(q.kind==='ownHandToOutsideThisTurn'&&q.turn==='opponent')
  throw Error(label+' hand-to-outside history is not an opponent-turn gate');
 if(q.kind==='ownLifeToHandThisTurn'&&q.turn!=='own')
  throw Error(label+' life-to-hand history is an own-turn bonus');
 const retired=q.kind==='ownRetiredThisTurn';
 const retirementCount=q.kind==='retireCountThisTurn';
 const retirementExclude=retirementCount&&own(q,'excludeSelf');
 if(retirementCount&&(!['own','opponent','any'].includes(q.controller)||
  !['character','field','any'].includes(q.cardType)||!integer(q.min,1)||q.min>50||
  (retirementExclude&&q.excludeSelf!==true)))
  throw Error(label+' invalid retirement count predicate');
 if(retired&&!['field','character'].includes(q.cardType))
  throw Error(label+' invalid retired-card type');
 const count=['outsideCount','ownTraitCount','ownCardTraitCount','ownEnergyAtLeast','ownRequiredEnergySumAtLeast','ownHandCountAtLeast','ownOutsideEventCountAtLeast','ownOutsideTraitCountAtLeast','ownTraitOutsideRemovedAtLeast','ownDistinctTraitNames','ownDistinctTraitEntriesThisTurn','ownRestPrintedBpCount','ownRemovedCountAtLeast','ownRemovedDistinctTrait','selfRequiredEnergyAtLeast','ownPrintedTraitCount','drawnThisTurnAtLeast'].includes(q.kind);
 const outsideRaidName=q.kind==='ownOutsideRaidNameAtLeast';
 if(q.kind==='ownRequiredEnergySumAtLeast'&&q.turn==='opponent')
  throw Error(label+' required-energy sum is not an opponent-turn gate');
 const frontCount=q.kind==='oppFrontCountAtLeast'||q.kind==='ownFrontCountAtLeast';
 if(frontCount&&(!integer(q.min,1)||q.min>4))
  throw Error(label+' invalid front character count');
 const printedTrait=q.kind==='ownPrintedTraitCount';
 if(printedTrait){
  const hasBp=Object.hasOwn(q,'printedBp'),hasEnergy=Object.hasOwn(q,'printedEnergy');
  if(hasBp===hasEnergy||!['any','own'].includes(q.turn)||!['field','front','energy'].includes(q.zone)||
   typeof q.excludeSelf!=='boolean'||typeof q.trait!=='string'||!q.trait.trim()||q.trait.length>80||
   !integer(q.min,1)||q.min>8||
   (hasBp&&(!integer(q.printedBp,0)||q.printedBp>50000||q.printedBp%500!==0))||
   (hasEnergy&&(!integer(q.printedEnergy,0)||q.printedEnergy>30)))
   throw Error(label+' invalid printed trait count');
 }
 const belowCount=q.kind==='oppFrontBelowPrintedCount';
 if(belowCount&&(!integer(q.min,1)||q.min>8))
  throw Error(label+' invalid below-printed count');
 const exclusive=q.kind==='ownFieldNoOtherTrait';
 if(exclusive&&(q.zone!=='field'||typeof q.trait!=='string'||!q.trait.trim()||q.trait.length>40))
  throw Error(label+' invalid exclusive-trait field');
 const paidColor=q.kind==='ownEffectApPaidColor';
 if(paidColor&&!['blue','yellow','green','purple','red'].includes(q.color))
  throw Error(label+' invalid effect-AP color');
 const namedOutside=q.kind==='ownOutsideNamedCountAtLeast';
 const unionNames=q.kind==='ownDistinctUnionNames';
 if(unionNames&&(!['field','front','energy'].includes(q.zone)||typeof q.excludeSelf!=='boolean'||
  typeof q.trait!=='string'||!q.trait.trim()||q.trait.length>80||q.trait!==q.trait.trim()||
  typeof q.name!=='string'||!q.name.trim()||q.name.length>80||q.name!==q.name.trim()||
  !integer(q.min,1)||q.min>8))
  throw Error(label+' invalid union of trait and name');
 const atMost=q.kind==='ownLifeAtMost';
 const handCeiling=q.kind==='ownHandCountAtMost';
 if(handCeiling&&(!['any','own'].includes(q.turn)||!integer(q.max,0)||q.max>10))
  throw Error(label+' invalid hand ceiling');
 const restEach=q.kind==='ownRestPrintedBpAtMost';
 const lowRest=q.kind==='ownRestPrintedBpCount';
 const oppBp=q.kind==='oppCharacterBpAtLeast';
 const selfBp=q.kind==='selfCurrentBpAtLeast';
 if(selfBp&&(q.turn!=='any'||!integer(q.minBp,500)||q.minBp>50000||q.minBp%500!==0))
  throw Error(label+' invalid current BP condition');
 const raidUnderBp=q.kind==='raidUnderPrintedBpAtLeast';
 if(raidUnderBp&&(q.turn!=='own'||!integer(q.minBp,500)||q.minBp>50000||q.minBp%500!==0))
  throw Error(label+' invalid raid-under printed BP');
 if(q.kind==='ownEffectHandToOutside'&&q.turn!=='any')
  throw Error(label+' own-effect hand leave is not a turn gate');
 const otherOwnBp=q.kind==='otherOwnCharacterBpAtLeast';
 if(otherOwnBp&&(q.turn!=='any'||q.excludeSelf!==true||
  !['field','front','energy'].includes(q.zone)||
  !integer(q.minBp,500)||q.minBp>50000||q.minBp%500!==0))
  throw Error(label+' invalid other own BP condition');
 const oppBpCount=q.kind==='oppCharacterCurrentBpCount';
 const oppRest=q.kind==='oppRestCharacter'||q.kind==='oppRestCharacterCount';
 const printedAp=q.kind==='ownPrintedApAtLeast';
 const nameOrKinds=q.kind==='ownNameOrDistinctPrintedColorNames';
 if(nameOrKinds&&q.turn!=='own')
  throw Error(label+' name-or-distinct-kinds bonus is an own-turn gate');
 const distinctKinds=q.kind==='ownDistinctPrintedColorNames';
 if(distinctKinds&&q.turn==='opponent')
  throw Error(label+' distinct printed names are not an opponent-turn gate');
 const belowPrinted=q.kind==='oppFrontCurrentBpBelowPrinted';
 if(belowPrinted&&q.turn!=='own')
  throw Error(label+' printed-BP gap is an own-turn front check');
 const fieldBelow=q.kind==='oppFieldCurrentBpBelowPrinted';
 if(fieldBelow&&q.turn!=='own')
  throw Error(label+' printed-BP gap on the field is an own-turn check');
 const anyNames=q.kind==='ownAnyNameExists';
 const printedChar=q.kind==='ownPrintedCharacter';
 const nameAndEvents=q.kind==='ownNameAndOutsideEvents';
 const sameLine=q.kind==='sameLineName';
 const field=['ownNameExists','ownNameAbsent','ownNameOrRaidBase','ownFieldHasAllNames','ownTraitCount','ownCardTraitCount','ownDistinctTraitNames','ownRestPrintedBpAtMost','ownRestPrintedBpCount','ownAnyNameExists','ownPrintedTraitCount'].includes(q.kind);
 const nameDeck=q.kind==='ownNameAndDeckAtMost';
 if(nameDeck&&(q.turn!=='own'||!['field','front','energy'].includes(q.zone)||
  typeof q.excludeSelf!=='boolean'||typeof q.name!=='string'||!q.name.trim()||
  q.name.length>80||!integer(q.max)||q.max>50))
  throw Error(label+' invalid name-and-deck condition');
 // ownNameAbsent may name 場外. Presence checks stay on the field lines.
 const nameZones=q.kind==='ownNameAbsent'?['field','front','energy','outside']:
  q.kind==='ownDistinctTraitNames'?['field','front','energy','fieldOutside']:['field','front','energy'];
 if((count&&(!integer(q.min,1)||q.min>(q.kind==='selfRequiredEnergyAtLeast'?30:200)))||
  (namedOutside&&(!integer(q.min,1)||q.min>200||
   !Array.isArray(q.names)||q.names.length<1||q.names.length>8||
   q.names.some(n=>typeof n!=='string'||!n.trim()||n.length>80)||
   new Set(q.names).size!==q.names.length))||
  (atMost&&(!integer(q.max)||q.max>10))||
  (field&&(!nameZones.includes(q.zone)||
   typeof q.excludeSelf!=='boolean'))||
  ((q.kind==='ownFrontNoOtherCharacter'||q.kind==='oppFrontLiveBpBelowPrinted')&&Object.keys(q).length!==2)||
  ((q.kind==='ownNameExists'||q.kind==='ownNameAbsent'||q.kind==='ownFrontOnlyName'||q.kind==='ownNameOrRaidBase')&&(!q.name||typeof q.name!=='string'||!q.name.trim()))||
  (q.kind==='ownFieldHasAllNames'&&(!Array.isArray(q.names)||q.names.length<2||q.names.length>8||q.names.some(n=>typeof n!=='string'||!n.trim())||new Set(q.names).size!==q.names.length))||
  ((q.kind==='ownTraitCount'||q.kind==='ownCardTraitCount'||q.kind==='ownOutsideTraitCountAtLeast'||q.kind==='ownTraitOutsideRemovedAtLeast'||q.kind==='ownDistinctTraitNames'||q.kind==='ownDistinctTraitEntriesThisTurn'||q.kind==='ownPrintedTraitCount'||restEach||lowRest)&&(!q.trait||typeof q.trait!=='string'||!q.trait.trim()))||
  ((restEach||lowRest)&&(!integer(q.maxPrintedBp,0)||q.maxPrintedBp>50000))||
  (oppBp&&(!['field','front','energy'].includes(q.zone)||!integer(q.minBp,1)||q.minBp>50000))||
  (oppBpCount&&(!['field','front','energy'].includes(q.zone)||!integer(q.minBp,1)||q.minBp>50000||
   !integer(q.min,1)||q.min>8))||
  (oppRest&&!['field','front','energy'].includes(q.zone))||
  (printedAp&&(!['field','front','energy'].includes(q.zone)||typeof q.excludeSelf!=='boolean'||
   !integer(q.minAp,1)||q.minAp>3))||
   (nameOrKinds&&(
   !['field','front','energy'].includes(q.zone)||
   typeof q.name!=='string'||!q.name.trim()||q.name.length>80||
   !['red','blue','yellow','green','purple'].includes(q.color)||
   !integer(q.min,2)||q.min>8))||
  (q.kind==='sameLineName'&&(typeof q.name!=='string'||!q.name.trim()))||
  (distinctKinds&&(
   !['field','front','energy'].includes(q.zone)||
   !['red','blue','yellow','green','purple'].includes(q.color)||
   !integer(q.min,2)||q.min>8))||
  (anyNames&&(!Array.isArray(q.names)||q.names.length<2||q.names.length>4||
   q.names.some(n=>typeof n!=='string'||!n.trim()||n.length>80)||
   new Set(q.names).size!==q.names.length))||
  (printedChar&&(!['field','front','energy'].includes(q.zone)||typeof q.excludeSelf!=='boolean'||
   typeof q.name!=='string'||!q.name.trim()||q.name.length>80||
   !['blue','yellow','green','purple','red'].includes(q.color)||
   !integer(q.energy)||q.energy>30))||
   (nameAndEvents&&(typeof q.name!=='string'||!q.name.trim()||q.name.length>80||
   !integer(q.min,1)||q.min>200))||
  Object.keys(q).length!==(2+(count?1:0)+(frontCount?1:0)+(belowCount?1:0)+(namedOutside?2:0)+(unionNames?5:0)+(atMost?1:0)+(handCeiling?1:0)+(retired?1:0)+(retirementCount?3:0)+(retirementExclude?1:0)+(field?2:0)+(exclusive?2:0)+(nameDeck?4:0)+(nameAndEvents?2:0)+(sameLine?1:0)+(printedTrait?1:0)+
   (otherEnergy?4:0)+(q.kind==='ownTriggerEnteredThisTurn'?1:0)+(q.kind==='ownTriggerlessAtLeast'?2:0)+(q.kind==='ownOtherCardEnergyAtLeast'?4:0)+(q.kind==='ownActivateMainAtLeast'?(2+(q.excludeSelf!==undefined?1:0)):0)+(q.kind==='oppLifeAtLeast'?1:0)+
   (['ownNameExists','ownNameAbsent','ownFrontOnlyName','ownNameOrRaidBase','ownFieldHasAllNames','ownTraitCount','ownCardTraitCount','ownOutsideTraitCountAtLeast','ownTraitOutsideRemovedAtLeast','ownDistinctTraitNames','ownDistinctTraitEntriesThisTurn','ownRestPrintedBpAtMost','ownRestPrintedBpCount','ownRemovedDistinctTrait','ownNamedAttackedThisTurn','ownNamedCardsUsedThisTurn','ownPrintedTraitCount'].includes(q.kind)?1:0)+(namedZone?1:0)+(frontEnergies?1:0)+(liveEnergy?1:0)+
   ((restEach||lowRest)?1:0)+(oppBp?2:0)+(selfBp?1:0)+(raidUnderBp?1:0)+(otherOwnBp?3:0)+(oppBpCount?3:0)+(oppRest?1:0)+(printedAp?3:0)+(paidColor?1:0)+(q.kind==='ownTraitUsedThisTurn'?1:0)+(nameOrKinds?4:0)+(distinctKinds?3:0)+(anyNames?1:0)+(printedChar?5:0)+(q.kind==='ownRaidColorTrait'?4:0)+(q.kind==='ownFrontRaidedTraitExceptName'?2:0)+(q.kind==='selfEnteredByOwnEffect'&&q.sourceTypes!==undefined?1:0)+(q.kind==='ownNameIncludes'||q.kind==='ownNameIncludesAll'?2:0)+(q.kind==='ownNameIncludesInFieldOrOutside'?1:0)+(q.kind==='sameLineNameIncludes'?1:0)+(q.kind==='ownOutsideDistinctColorTraitNames'?3:0)+(outsideRaidName?2:0))||
  Object.keys(q).some(k=>!['kind','turn',
   ...(count?['min']:[]),...(frontCount?['min']:[]),...(belowCount?['min']:[]),...(namedOutside?['min','names']:[]),...(unionNames?['zone','excludeSelf','trait','name','min']:[]),...(atMost?['max']:[]),...(handCeiling?['max']:[]),...(retired?['cardType']:[]),...(retirementCount?['controller','cardType','min']:[]),...(retirementExclude?['excludeSelf']:[]),...(field?['zone','excludeSelf']:[]),...(exclusive?['zone','trait']:[]),
   ...(q.kind==='ownNameExists'||q.kind==='ownNameAbsent'||q.kind==='ownFrontOnlyName'||q.kind==='ownNameOrRaidBase'||q.kind==='ownNamedAttackedThisTurn'?['name']:[]),
   ...(nameDeck?['zone','excludeSelf','name','max']:[]),
   ...(q.kind==='ownFieldHasAllNames'||q.kind==='ownNamedCardsUsedThisTurn'?['names']:[]),
   ...(q.kind==='ownTraitCount'||q.kind==='ownCardTraitCount'||q.kind==='ownOutsideTraitCountAtLeast'||q.kind==='ownTraitOutsideRemovedAtLeast'||q.kind==='ownDistinctTraitNames'||q.kind==='ownDistinctTraitEntriesThisTurn'||q.kind==='ownRemovedDistinctTrait'||q.kind==='ownPrintedTraitCount'||restEach||lowRest?['trait']:[]),
   ...(printedTrait?(Object.hasOwn(q,'printedBp')?['printedBp']:['printedEnergy']):[]),
   ...((restEach||lowRest)?['maxPrintedBp']:[]),
   ...(oppBp?['zone','minBp']:[]),
   ...(selfBp?['minBp']:[]),
   ...(raidUnderBp?['minBp']:[]),
   ...(otherOwnBp?['zone','excludeSelf','minBp']:[]),
   ...(oppBpCount?['zone','minBp','min']:[]),
   ...(oppRest?['zone']:[]),
   ...(printedAp?['zone','excludeSelf','minAp']:[]),
   ...(paidColor?['color']:[]),
   ...(q.kind==='ownTraitUsedThisTurn'?['trait']:[]),
   ...(nameOrKinds?['zone','name','color','min']:[]),
   ...(distinctKinds?['zone','color','min']:[]),
   ...(anyNames?['names']:[]),
   ...(printedChar?['zone','excludeSelf','name','color','energy']:[]),
   ...(q.kind==='ownRaidColorTrait'?['zone','color','trait','raidKeyword']:[]),
   ...(q.kind==='ownFrontRaidedTraitExceptName'?['trait','nameExcludes']:[]),
   ...(nameAndEvents?['name','min']:[]),
   ...(sameLine?['name']:[]),
   ...(otherEnergy?['zone','excludeSelf','minEnergy','min']:[]),
   ...(q.kind==='ownTriggerEnteredThisTurn'?['trigger']:[]),
   ...(q.kind==='ownTriggerlessAtLeast'?['zone','min']:[]),
   ...(q.kind==='ownOtherCardEnergyAtLeast'?['zone','excludeSelf','min','minEnergy']:[]),
   ...(q.kind==='ownActivateMainAtLeast'?['zone','min',...(q.excludeSelf!==undefined?['excludeSelf']:[])]:[]),
   ...(q.kind==='oppLifeAtLeast'?['min']:[]),
   ...(q.kind==='selfEnteredByOwnEffect'&&q.sourceTypes!==undefined?['sourceTypes']:[]),
   ...(namedZone?['name']:[]),...(frontEnergies?['energies']:[]),...(liveEnergy?['min']:[]),
   ...(q.kind==='ownNameIncludes'||q.kind==='ownNameIncludesAll'?['zone','names']:[]),
   ...(q.kind==='ownNameIncludesInFieldOrOutside'?['names']:[]),
   ...(q.kind==='sameLineNameIncludes'?['includes']:[]),
   ...(outsideRaidName?['name','min']:[]),
   ...(q.kind==='ownOutsideDistinctColorTraitNames'?['color','trait','min']:[])].includes(k)))
  throw Error(label+' invalid or cyclic passive condition');
}
function restNameOk(v){return typeof v==='string'&&!!v.trim()&&v===v.trim()&&v.length<=80;}
function restNamesOk(list,max=4){
 return Array.isArray(list)&&list.length>=1&&list.length<=max&&new Set(list).size===list.length&&
  list.every(restNameOk);
}
function verifyPrintedFieldOp(e,path,i){
 const keys=Object.keys(e);
 const same=(n,...allowed)=>keys.length===n&&keys.every(k=>allowed.includes(k));
 const bad=()=>{throw Error(path+'['+i+'] invalid printed field effect');};
 const nameOk=n=>typeof n==='string'&&!!n.trim()&&n.length<=80;
 if(e.op==='grantNamedSelectHandTax'){
  if(!(nameOk(e.name)&&e.optional===true&&e.zone==='field'&&e.count===1&&
   same(5,'op','name','optional','zone','count')))bad();
  return true;
 }
 if(e.op==='mayDiscardActiveFrontBuff'){
  if(!(e.count===2&&e.bp===1000&&same(3,'op','count','bp')))bad();
  return true;
 }
 if(e.op==='grantOtherSelectionApTax'){
  if(!(e.optional===true&&e.line==='front'&&e.excludeSelf===true&&
   same(4,'op','optional','line','excludeSelf')))bad();
  return true;
 }
 if(e.op==='grantFrontAttackBlockBan'){
  if(!(e.optional===true&&e.until==='nextOppAttackEnd'&&
   same(3,'op','optional','until')))bad();
  return true;
 }
 if(e.op==='sumDiscardRecoverMinEnergy'){
  if(!(e.min===20&&e.minEnergy===5&&same(3,'op','min','minEnergy')))bad();
  return true;
 }
 if(e.op==='millIfEnteredFromOutside'){
  if(!(e.count===2&&same(2,'op','count')))bad();
  return true;
 }
 if(e.op==='outsideEntryTraitDown'){
  if(!(nameOk(e.trait)&&e.min===3&&e.bp===2000&&same(4,'op','trait','min','bp')))bad();
  return true;
 }
 if(e.op==='mayMoveOppLowGenToFront'){
  if(!(e.maxGen===1&&e.optional===true&&e.once==='name'&&e.discard===1&&
   same(5,'op','maxGen','optional','once','discard')))bad();
  return true;
 }
 if(e.op==='deployOutsideActiveFront'){
  const names=e.names;
  if(!(e.color==='purple'&&e.maxEnergy===3&&e.ap===1&&e.optional===true&&
   Array.isArray(names)&&names.length===4&&new Set(names).size===4&&names.every(nameOk)&&
   same(6,'op','color','maxEnergy','ap','names','optional')))bad();
  return true;
 }
 if(e.op==='activeOwnName'){
  if(!(nameOk(e.name)&&e.optional===true&&same(3,'op','name','optional')))bad();
  return true;
 }
 if(e.op==='bounceOppFrontHalfSelfBp'){
  if(!same(1,'op'))bad();
  return true;
 }
 if(e.op==='returnRaidBottomToHand'){
  if(!same(1,'op'))bad();
  return true;
 }
 return false;
}
function verifySharedRestOp(e,path,i){
 const keys=Object.keys(e);
 const same=(n,...allowed)=>keys.length===n&&keys.every(k=>allowed.includes(k));
 const bad=()=>{throw Error(path+'['+i+'] invalid shared rest effect');};
 if(e.op==='drawUpToIfHandAtMost'){
  if(!(e.maxHand===3&&e.count===1&&same(3,'op','maxHand','count')))bad();
  return true;
 }
 if(e.op==='deployNamedLocked'){
  if(!(restNameOk(e.name)&&e.maxEnergy===2&&e.ap===1&&same(4,'op','name','maxEnergy','ap')))bad();
  return true;
 }
 if(e.op==='optionalBounceUnionBuff'){
  if(!(restNamesOk(e.names,3)&&e.names.length===3&&restNameOk(e.excludeSelfName)&&
   e.names.includes(e.excludeSelfName)&&e.bp===1500&&
   same(4,'op','names','excludeSelfName','bp')))bad();
  return true;
 }
 if(e.op==='traitlessFieldAttackKit'){
  if(!(e.bp===1000&&same(2,'op','bp')))bad();
  return true;
 }
 if(e.op==='optionalUnionDiscardEnterActive'||e.op==='optionalRevealUnionTopMoveGen'){
  const gen=e.op==='optionalRevealUnionTopMoveGen';
  if(!(restNamesOk(e.names,2)&&e.names.length===2&&restNameOk(e.trait)&&
   (!gen||e.maxGen===1)&&keys.length===(gen?4:3)&&
   keys.every(k=>['op','names','trait',...(gen?['maxGen']:[])].includes(k))))bad();
  return true;
 }
 if(e.op==='millRetireScale'){
  if(!(e.step===1000&&same(2,'op','step')))bad();
  return true;
 }
 if(e.op==='lookFacedownToHand'){
  if(!(e.count===1&&same(2,'op','count')))bad();
  return true;
 }
 if(e.op==='optionalRetireFrontTuck'){
  if(!(e.bp===500&&same(2,'op','bp')))bad();
  return true;
 }
 if(e.op==='optionalHandThenRestSelf'){
  if(!(e.once==='name'&&same(2,'op','once')))bad();
  return true;
 }
 if(e.op==='optionalEnergyRaidSelf'){
  if(!same(1,'op'))bad();
  return true;
 }
 if(e.op==='nonHandEntryDrawImpact'){
  if(!(e.draw===1&&e.impact===1&&same(3,'op','draw','impact')))bad();
  return true;
 }
 if(e.op==='optionalRestNamedThenBattle'){
  if(!(restNameOk(e.name)&&e.bp===1000&&e.impact===1&&same(4,'op','name','bp','impact')))bad();
  return true;
 }
 if(e.op==='retireOrRemoveFront'){
  if(!(e.maxBp===5000&&restNameOk(e.restName)&&same(3,'op','maxBp','restName')))bad();
  return true;
 }
 return false;
}
function mcrText(v){return typeof v==='string'&&!!v.trim()&&v.length<=80;}
function mcrEffectOk(e){
 const keys=Object.keys(e);
 const same=(...allowed)=>keys.length===allowed.length&&keys.every(k=>allowed.includes(k));
 if(e.op==='stripOwnRaidThenReraid')
  return e.optional===true&&e.different==='number'&&e.draw===1&&
   mcrText(e.hostName)&&mcrText(e.replacementName)&&
   same('op','optional','hostName','different','replacementName','draw');
 if(e.op==='bounceOrRetireDuringAttack'){
  const ok=e.optional===true&&e.bp===3500&&same('op','optional','bp','when')&&
   e.when?.kind==='ownNameIncludesInFieldOrOutside';
  if(ok)assertLiveCondition(e.when,'bounce or retire');
  return ok;
 }
 if(e.op==='handIncludesRestOrRaid')
  return e.optional===true&&e.requireAffordableEnergy===true&&e.raidOnOwnTurn===true&&
   mcrText(e.includes)&&same('op','optional','includes','requireAffordableEnergy','raidOnOwnTurn');
 if(e.op==='buffSelfIfAttackerRaid')return e.bp===500&&same('op','bp');
 if(e.op==='chooseUpToPayTwo'){
  const ok=e.payAp===1&&Array.isArray(e.options)&&e.options.length===2&&same('op','payAp','options')&&
   e.options.every(o=>o&&mcrText(o.id)&&Array.isArray(o.then)&&o.then.length===1&&o.when);
  if(ok)for(const o of e.options){
   assertLiveCondition(o.when,'paid choice');
   verifyProgram(o.then,'chooseUpToPayTwo');
  }
  return ok;
 }
 if(e.op==='chooseRetireCapOrPeek')
  return e.mandatory===true&&e.baseBp===4000&&Array.isArray(e.options)&&e.options.length===2&&
   same('op','mandatory','baseBp','options')&&
   e.options.every(o=>o&&mcrText(o.id)&&mcrText(o.name)&&Number.isInteger(o.bp));
 if(e.op==='searchTopDeployInstead')
  return e.count===5&&e.max===1&&e.rest==='bottom'&&e.filter?.color==='red'&&
   e.filter?.type==='character'&&mcrText(e.filter?.nameIncludes)&&
   e.instead?.energyAtMost===2&&e.instead?.enter==='rest'&&mcrText(e.instead?.includes)&&
   same('op','count','max','rest','filter','instead');
 if(e.op==='grantFieldNameIncludesMustBlock')
  return e.optional===true&&e.zone==='field'&&mcrText(e.includes)&&
   same('op','optional','includes','zone');
 if(e.op==='placeOppFrontOnTheirDeck'){
  const ok=e.optional===true&&e.bp===3000&&e.bonusBp===4000&&e.place==='bottom'&&
   e.bonusWhen?.kind==='ownHandCountAtLeast'&&e.bonusWhen.min===5&&
   same('op','optional','bp','bonusBp','bonusWhen','place');
  if(ok)assertLiveCondition(e.bonusWhen,'deck cap');
  return ok;
 }
 if(e.op==='placeOppFrontDeckSide')
  return e.mandatory===true&&e.bp===5000&&mcrText(e.witness)&&same('op','mandatory','bp','witness');
 if(e.op==='activeSelfIfNameIncludes')
  return e.zone==='field'&&mcrText(e.includes)&&same('op','includes','zone');
 if(e.op==='grantFrontIncludesWinDraw')
  return e.optional===false&&e.upTo===1&&mcrText(e.includes)&&same('op','optional','upTo','includes');
 return false;
}
// A single union of a trait and two names. A match counts once per physical card.
function traitOrTwoNames(filters){
 return Array.isArray(filters)&&filters.length===3&&
  filters.filter(f=>f?.field==='trait').length===1&&
  filters.filter(f=>f?.field==='name').length===2&&
  filters.every(f=>typeof f.value==='string'&&!!f.value.trim()&&f.value.length<=80&&Object.keys(f).length===2)&&
  new Set(filters.map(f=>f.field+':'+f.value)).size===3;
}
function verifyProgram(program,path){
 if(!Array.isArray(program))throw Error(path+' must be an array');
 for(const [i,e] of program.entries()){
  if(!e||typeof e!=='object'||Array.isArray(e)||!V2_EFFECT_OPS.includes(e.op))
   throw Error(path+'['+i+'] effect op unsupported');
  if(verifySharedPrintOp(e,path,i))continue;
  if(verifySharedPrintMoreOp(e,path,i))continue;
  if(verifySharedPrintNextOp(e,path,i))continue;
  if(verifySharedPrintLastOp(e))continue;
  if(verifySharedPrintVol2Op(e))continue;
  if(verifyMcrFinishOp(e))continue;
  if(verifyGimFinishOp(e))continue;
  if(verifyGim2Op(e))continue;
  if(verifyUmaOp(e))continue;
  if(verifySharedRestOp(e,path,i))continue;
  if(verifyPrintedFieldOp(e,path,i))continue;
  if(e.op==='mmm2'){
   if(!/^MMM-2-0\d\d$/.test(e.id)||
    !['onPlay','onAttack','onRetire','onRaided','attackEnd'].includes(e.slot)||
    Object.keys(e).length!==3||Object.keys(e).some(k=>!['op','id','slot'].includes(k)))
    throw Error(path+'['+i+'] invalid Madoka vol.2 job');
   continue;
  }
  if(e.op==='iys'){
   if(!/^IYS-1-0\d\d$/.test(e.id)||
    !['onPlay','onAttack','onRetire','after','moved','reenter','attackEnd'].includes(e.slot)||
    Object.keys(e).length!==3||Object.keys(e).some(k=>!['op','id','slot'].includes(k)))
    throw Error(path+'['+i+'] invalid Inuyasha job');
   continue;
  }
  if(e.op==='kjn'){
   if(!/^KJN-1-0\d\d$/.test(e.id)||
    !['onPlay','onAttack','onRetire','onRaided','after','deckTop'].includes(e.slot)||
    Object.keys(e).length!==3||Object.keys(e).some(k=>!['op','id','slot'].includes(k)))
    throw Error(path+'['+i+'] invalid Eminence in Shadow job');
   continue;
  }
  if(e.op==='csm'){
   if(!/^CSM-1-0\d\d$/.test(e.id)||
    !['onPlay','onAttack','onRetire','after','attackEnd','unblocked','win','moved'].includes(e.slot)||
    Object.keys(e).length!==3||Object.keys(e).some(k=>!['op','id','slot'].includes(k)))
    throw Error(path+'['+i+'] invalid Chainsaw Man job');
   continue;
  }
  if(e.op==='aot'){
   if(!/^AOT-1-\d\d\d$/.test(e.id)||
    !['onPlay','onAttack','onRetire','after','attackEnd','attackStart'].includes(e.slot)||
    Object.keys(e).length!==3||Object.keys(e).some(k=>!['op','id','slot'].includes(k)))
    throw Error(path+'['+i+'] invalid Attack on Titan job');
   continue;
  }
  if(e.op==='aot2'){
   if(!/^AOT-2-\d\d\d$/.test(e.id)||
    !['onPlay','onAttack','onRetire'].includes(e.slot)||
    Object.keys(e).length!==3||Object.keys(e).some(k=>!['op','id','slot'].includes(k)))
    throw Error(path+'['+i+'] invalid Attack on Titan vol.2 job');
   continue;
  }
  if(e.op==='kmr'){
   if(!/^KMR-1-\d\d\d$/.test(e.id)||
    !['onPlay','onAttack','onRetire','phase','attackEnd','moved','win','onRaidSeen','trigger'].includes(e.slot)||
    Object.keys(e).length!==3||Object.keys(e).some(k=>!['op','id','slot'].includes(k)))
    throw Error(path+'['+i+'] invalid Kamen Rider job');
   continue;
  }
  if(e.op==='kmr2'){
   if(!/^KMR-(?:2|P)-\d\d\d$/.test(e.id)||
    !['onPlay','onAttack','onRetire','phase','attackEnd','allyAttackEnd','removed','entered','blocked','unblocked','lost','win','main'].includes(e.slot)||
    Object.keys(e).length!==3||Object.keys(e).some(k=>!['op','id','slot'].includes(k)))
    throw Error(path+'['+i+'] invalid Kamen Rider vol.2 job');
   continue;
  }
  if(e.op==='drawUntilHand'&&(!integer(e.count,1)||e.count>7||
   Object.keys(e).length!==2||Object.keys(e).some(k=>!['op','count'].includes(k))))
   throw Error(path+'['+i+'] invalid draw-until-hand');
  if(e.op==='tuckFacedownUnder'){
   const hostSelf=e.host==='self';
   const names=e.host&&typeof e.host==='object'&&!Array.isArray(e.host)?e.host.names:null;
   const hostNames=Array.isArray(names)&&names.length>=1&&names.length<=4&&
    names.every(n=>typeof n==='string'&&!!n.trim()&&n.length<=80&&n===n.trim())&&
    new Set(names).size===names.length&&Object.keys(e.host).length===1;
   const countOk=e.count==='any'||(integer(e.count,1)&&e.count<=4);
   const anyOk=e.count!=='any'||(e.from==='hand'&&e.optional===true);
   const drawThen=e.then?.[0]?.op==='draw'&&e.then[0].count===1&&
    Object.keys(e.then[0]).length===2;
   const lookSelf=e.then?.[0]?.op==='takeTopHandRestOutside'&&e.then[0].count===2&&
    e.then[0].upTo===1&&e.then[0].whenHost==='self'&&Object.keys(e.then[0]).length===4;
   const thenOk=e.then===undefined||(Array.isArray(e.then)&&e.then.length===1&&(drawThen||lookSelf));
   const keys=Object.keys(e);
   if(!['hand','deckTop'].includes(e.from)||!(hostSelf||hostNames)||!countOk||!anyOk||
    typeof e.optional!=='boolean'||!thenOk||(e.from==='deckTop'&&!hostSelf)||
    (e.then!==undefined&&e.optional!==true)||
    keys.some(k=>!['op','from','host','count','optional','then'].includes(k)))
    throw Error(path+'['+i+'] invalid facedown tuck');
   if(e.then)verifyProgram(e.then,path+'['+i+'].then');
  }
  if(e.op==='stripFacedownToOutside'){
   const step=e.then?.[0];
   const buff=step?.op==='buffSelf'&&integer(step.bp,500)&&step.bp<=5000&&step.bp%500===0&&
    Object.keys(step).length===2;
   const retire=step?.op==='retireOppFrontUnderBp'&&step.optional===true&&
    integer(step.bp,500)&&step.bp<=50000&&step.bp%500===0&&Object.keys(step).length===3;
   const thenOk=e.then===undefined||(Array.isArray(e.then)&&e.then.length===1&&(buff||retire));
   const keys=Object.keys(e);
   if(e.optional!==true||e.max!==1||e.host!=='self'||e.to!=='outside'||!thenOk||
    keys.some(k=>!['op','optional','max','host','to','then'].includes(k)))
    throw Error(path+'['+i+'] invalid facedown strip');
   if(e.then)verifyProgram(e.then,path+'['+i+'].then');
  }
  if(e.op==='stripAnyOwnFacedown'&&(e.optional!==true||Object.keys(e).length!==2||
   Object.keys(e).some(k=>!['op','optional'].includes(k))))
   throw Error(path+'['+i+'] invalid field facedown strip');
  if(e.op==='retireSelfIfFacedownAtLeast'&&(!integer(e.min,1)||e.min>8||
   Object.keys(e).length!==2||Object.keys(e).some(k=>!['op','min'].includes(k))))
   throw Error(path+'['+i+'] invalid facedown self retirement');
  if(e.op==='optionalTriggerlessHandActive'&&(e.count!==2||e.bp!==3000||
   Object.keys(e).length!==3||Object.keys(e).some(k=>!['op','count','bp'].includes(k))))
   throw Error(path+'['+i+'] invalid triggerless hand payment');
  if(e.op==='ownTurnHandOutsideActiveAp'&&Object.keys(e).length!==1)
   throw Error(path+'['+i+'] invalid own-turn hand AP payment');
  if(e.op==='tuckOutsideUnderNamedHost'){
   const keys=Object.keys(e);
   if(typeof e.name!=='string'||!e.name.trim()||typeof e.host!=='string'||!e.host.trim()||
    e.optional!==true||e.hostNeedsEmptyUnder!==true||keys.length!==5||
    keys.some(k=>!['op','name','host','optional','hostNeedsEmptyUnder'].includes(k)))
    throw Error(path+'['+i+'] invalid outside facedown host');
  }
  if(e.op==='optionalOwnRetireFrontDiscount'){
   const then=e.then,retire=then?.[0],discount=then?.[1];
   if(!Array.isArray(then)||then.length!==2||Object.keys(e).length!==2||
    Object.keys(e).some(k=>!['op','then'].includes(k)))
    throw Error(path+'['+i+'] invalid own-front retirement discount');
   verifyProgram(then,path+'['+i+'].then');
   validatePrintedPlayFilter(discount.filter);
   if(retire?.op!=='retireOppFrontOneUnderBp'||discount?.op!=='nextEligibleHandPlayApDiscount')
    throw Error(path+'['+i+'] invalid own-front retirement discount');
  }
  if(e.op==='activeOwnExceptName'&&(
   typeof e.name!=='string'||!e.name.trim()||e.name.length>80||e.optional!==true||e.max!==1||
   Object.keys(e).length!==4||Object.keys(e).some(k=>!['op','name','optional','max'].includes(k))))
   throw Error(path+'['+i+'] invalid except-name activation');
  if(e.op==='revealFacedownUpTo'&&(e.count!==2||e.activateIf!==2||Object.keys(e).length!==3||
   Object.keys(e).some(k=>!['op','count','activateIf'].includes(k))))
   throw Error(path+'['+i+'] invalid facedown reveal');
  if(e.op==='optionalRemoveTraitKit'){
   const keys=Object.keys(e);
   if(typeof e.trait!=='string'||!e.trait.trim()||e.trait.length>80||e.count!==4||
    !integer(e.bp,500)||e.bp>5000||e.bp%500!==0||
    !integer(e.blockAtMost,500)||e.blockAtMost>5000||e.blockAtMost%500!==0||
    e.sendBase!==true||keys.length!==6||
    keys.some(k=>!['op','trait','count','bp','blockAtMost','sendBase'].includes(k)))
    throw Error(path+'['+i+'] invalid trait removal kit');
  }
  if(e.op==='tuckOutsideNamedPerEnergy'&&(
   !['yellow','red','blue','green','purple'].includes(e.color)||
   typeof e.name!=='string'||!e.name.trim()||e.name.length>80||
   Object.keys(e).length!==3||Object.keys(e).some(k=>!['op','color','name'].includes(k))))
   throw Error(path+'['+i+'] invalid per-energy facedown tuck');
  if(e.op==='grantDoubleAttackIfOppBelowPrinted'&&(e.min!==2||Object.keys(e).length!==2||
   Object.keys(e).some(k=>!['op','min'].includes(k))))
   throw Error(path+'['+i+'] invalid conditional double attack');
  if(e.op==='lookUnderToHandThenActive'){
   const named=e.excludeName!==undefined;
   const keys=Object.keys(e);
   if(e.optional!==true||e.max!==1||
    (named&&(typeof e.excludeName!=='string'||!e.excludeName.trim()||
     e.excludeName!==e.excludeName.trim()||e.excludeName.length>80))||
    keys.length!==(named?4:3)||
    keys.some(k=>!['op','optional','max','excludeName'].includes(k)))
    throw Error(path+'['+i+'] invalid facedown look');
  }
  if(e.op==='deployOwnHandActiveOrRaid'){
   const colors=['blue','yellow','green','purple','red'];
   const names=e.excludeNames;
   const namesOk=names===undefined||(Array.isArray(names)&&names.length>=1&&names.length<=4&&
    names.every(n=>typeof n==='string'&&!!n.trim()&&n.length<=80&&n===n.trim())&&
    new Set(names).size===names.length);
   const keys=Object.keys(e);
   const base=['op','type','color','trait','maxEnergy','ap','max','optional','requireAffordableEnergy'];
   if(e.type!=='character'||!(e.color===null||colors.includes(e.color))||
    !(e.trait===null||(typeof e.trait==='string'&&!!e.trait.trim()&&e.trait.length<=80&&e.trait===e.trait.trim()))||
    !(e.maxEnergy===null||(integer(e.maxEnergy,0)&&e.maxEnergy<=30))||
    !(e.ap===null||(integer(e.ap,1)&&e.ap<=3))||
    !integer(e.max,1)||e.max>4||typeof e.optional!=='boolean'||
    e.requireAffordableEnergy!==true||!namesOk||
    keys.length!==base.length+(names===undefined?0:1)||
    keys.some(k=>!(base.includes(k)||k==='excludeNames')))
    throw Error(path+'['+i+'] invalid active or raid hand entry');
  }
  if(e.op==='grantSelfAttackWinDrawThisTurn'&&Object.keys(e).length!==1)
   throw Error(path+'['+i+'] invalid self timed battle grant');
  if(e.op==='grantConditionalSniperThisTurn'&&(
   !integer(e.minBp,500)||e.minBp>50000||e.minBp%500!==0||
   Object.keys(e).length!==2||Object.keys(e).some(k=>!['op','minBp'].includes(k))))
   throw Error(path+'['+i+'] invalid conditional sniper');
  if(e.op==='grantAttackPhaseEndHand'&&Object.keys(e).length!==1)
   throw Error(path+'['+i+'] invalid attack-phase-end hand grant');
  if(e.op==='optionalReadyApThen'){
   if(!Array.isArray(e.then)||e.then.length!==1||e.then[0]?.op!=='grantAttackPhaseEndHand'||
    Object.keys(e.then[0]).length!==1||Object.keys(e).length!==2||
    Object.keys(e).some(k=>!['op','then'].includes(k)))
    throw Error(path+'['+i+'] invalid optional AP ready');
   verifyProgram(e.then,path+'['+i+'].then');
  }
  if(e.op==='grantSelfSniperThisTurn'){
   const keys=Object.keys(e);
   const plain=keys.length===1;
   // maxBp is the printed ceiling: the character cannot snipe that BP or higher.
   const capped=keys.length===2&&integer(e.maxBp,500)&&e.maxBp<=20000&&e.maxBp%500===0&&
    keys.every(k=>k==='op'||k==='maxBp');
   if(!(plain||capped))throw Error(path+'['+i+'] invalid self timed battle grant');
  }
  if(e.op==='grantFirstAttackKit'&&(
   typeof e.name!=='string'||!e.name.trim()||e.name.length>80||
   !integer(e.bp,1)||e.bp>5000||e.bp%500!==0||Object.keys(e).length!==3||
   Object.keys(e).some(k=>!['op','name','bp'].includes(k))))
   throw Error(path+'['+i+'] invalid first-attack kit');
  if(e.op==='grantSelfMustBlockThisTurn'&&Object.keys(e).length!==1)
   throw Error(path+'['+i+'] invalid onPlay current-turn mandatory block grant');
  if(e.op==='buffSelfUntilNextOwnStart'&&(
   !integer(e.bp,1)||e.bp>5000||
   (e.line!==undefined&&e.line!=='front')||
   Object.keys(e).length!==(e.line==='front'?3:2)||
   Object.keys(e).some(k=>!['op','bp',...(e.line==='front'?['line']:[])].includes(k))))
   throw Error(path+'['+i+'] invalid next-own-start physical BP effect');
  if(e.op==='grantSelfAttackEndSwapThisTurn'&&Object.keys(e).length!==1)
   throw Error(path+'['+i+'] invalid this-turn source-stamped attack-end swap');
  // 「山札の上から1枚を裏向きでこのキャラの下に置いてもよい」. Zero or one.
  if(e.op==='optionalTuckDeckTopUnder'&&Object.keys(e).length!==1)
   throw Error(path+'['+i+'] invalid optional facedown tuck');
  if(e.op==='lookUnderReorderThenOutside'&&Object.keys(e).length!==1)
   throw Error(path+'['+i+'] invalid facedown look and reorder');
  if(e.op==='optionalDrawOne'&&Object.keys(e).length!==1)
   throw Error(path+'['+i+'] invalid optional draw');
  if(e.op==='activeOwnRequiredEnergyBuff'&&(
   !integer(e.min,1)||e.min>30||!integer(e.bp,500)||e.bp>5000||e.bp%500!==0||
   Object.keys(e).length!==3||
   Object.keys(e).some(k=>!['op','min','bp'].includes(k))))
   throw Error(path+'['+i+'] invalid required-energy active buff');
  if(e.op==='optionalDrawIfOwnName'&&(
   typeof e.name!=='string'||!e.name.trim()||e.name.length>80||
   Object.keys(e).length!==2||
   Object.keys(e).some(k=>!['op','name'].includes(k))))
   throw Error(path+'['+i+'] invalid optional named draw');
  if(e.op==='draw'){
   if(!integer(e.count,1)||e.count>10)throw Error(path+'['+i+'] invalid count');
   // ownEffect is 「自分の効果」. ownCharacter is 「自分のキャラの効果」.
   // The two gates are not interchangeable. Any other entry stays illegal.
   if((e.entry!==undefined&&e.entry!=='ownEffect'&&e.entry!=='ownCharacter')||
    (e.ifUsedAp!==undefined&&!(e.ifUsedAp===2&&e.count===1&&path.endsWith('.onPlay')&&e.entry===undefined))||
    Object.keys(e).some(k=>!['op','count','entry','ifUsedAp'].includes(k)))
    throw Error(path+'['+i+'] invalid own-effect draw gate');
  }
  if(e.op==='drawOpponent'&&(e.count!==1||Object.keys(e).length!==2||
   Object.keys(e).some(k=>!['op','count'].includes(k))))
   throw Error(path+'['+i+'] invalid opponent draw');
  if(e.op==='drawEach'&&(e.count!==1||Object.keys(e).length!==2||
   Object.keys(e).some(k=>!['op','count'].includes(k))))
   throw Error(path+'['+i+'] invalid draw for both players');
  if(e.op==='grantSelfEnergyAttackThisTurn'&&Object.keys(e).length!==1)
   throw Error(path+'['+i+'] invalid energy-line attack grant');
  if(e.op==='grantSelfBpSniper'&&(
   !integer(e.bp,500)||e.bp>5000||e.bp%500!==0||Object.keys(e).length!==2||
   Object.keys(e).some(k=>!['op','bp'].includes(k))))
   throw Error(path+'['+i+'] invalid self BP and sniper grant');
  if(e.op==='grantHandEnergyNameIncludes'&&(
   !['red','blue','yellow','green','purple'].includes(e.color)||
   typeof e.includes!=='string'||!e.includes.trim()||e.includes.length>40||
   !integer(e.amount,1)||e.amount>3||Object.keys(e).length!==4||
   Object.keys(e).some(k=>!['op','color','includes','amount'].includes(k))))
   throw Error(path+'['+i+'] invalid hand energy name discount');
  if(e.op==='buffSelfPerOwnOutsideGroups'&&(
   !integer(e.unit,1)||e.unit>200||
   !integer(e.bpPerGroup,1)||e.bpPerGroup>5000||
   e.bpPerGroup%500!==0||Object.keys(e).length!==3||
   Object.keys(e).some(k=>!['op','unit','bpPerGroup'].includes(k))
  ))throw Error(path+'['+i+'] invalid outside group self buff');
  if(e.op==='millTop'||e.op==='drawDiscard'){
   if(!integer(e.count,1)||e.count>10)throw Error(path+'['+i+'] invalid count');
  }
  if(e.op==='drawDiscard'&&e.activeApIfDiscardedEvent!==undefined&&(
   e.activeApIfDiscardedEvent!==true||e.count!==2||
   Object.keys(e).some(k=>!['op','count','activeApIfDiscardedEvent'].includes(k))))
   throw Error(path+'['+i+'] event discard may active one AP only after drawing 2');
  // 「1枚まで」is a choice to mill zero or one. A missing optional key stays
  // the existing mandatory mill. Optional is rejected for any other count.
  // 「N枚まで」is zero through N blind mills. Count 1 stays the older
  // single choice. Count 2 is the same choice repeated, and a skip stops.
  // 「3枚を置いてもよい。そうした場合」is one accept-or-skip for the whole
  // window, then one optional purple-character recovery. Bare count 3 stays illegal.
  const purpleRecover=e.op==='millTop'&&e.optional===true&&e.count===3&&
   Array.isArray(e.then)&&e.then.length===1&&e.then[0]?.op==='recoverOutsideOne'&&
   e.then[0].optional===true&&e.then[0].logic==='all'&&
   Array.isArray(e.then[0].filters)&&e.then[0].filters.length===2&&
   e.then[0].filters[0]?.field==='color'&&e.then[0].filters[0]?.value==='purple'&&
   e.then[0].filters[1]?.field==='type'&&e.then[0].filters[1]?.value==='character'&&
   Object.keys(e.then[0]).length===4&&
   Object.keys(e.then[0]).every(k=>['op','filters','logic','optional'].includes(k))&&
   Object.keys(e).length===4&&
   Object.keys(e).every(k=>['op','count','optional','then'].includes(k));
  if(e.op==='millTop'&&e.optional===true&&e.then!==undefined&&!purpleRecover)
   throw Error(path+'['+i+'] optional mill follow-up must recover one purple character');
  if(e.op==='millTop'&&e.optional!==undefined&&!purpleRecover&&(
   e.optional!==true||![1,2].includes(e.count)||
   Object.keys(e).some(k=>!['op','count','optional'].includes(k))
  ))throw Error(path+'['+i+'] optional mill is one or two cards');
  if(purpleRecover)verifyProgram(e.then,path+'['+i+'].then');
  // そうした場合: the follow-up exists only after this mandatory mill
  // actually moved a card. It is one other own character, BP+500.
  if(e.op==='millTop'&&e.then!==undefined&&e.optional===undefined){
   const follow=e.then?.[0];
   const buff=follow?.op==='buffOwnField'&&follow.optional===true&&
    follow.excludeSelf===true&&follow.bp===500&&follow.also===undefined&&
    follow.zone===undefined&&follow.filter?.field==='type'&&
    follow.filter?.value==='character'&&Object.keys(follow).length===5&&
    Object.keys(follow.filter||{}).length===2&&
    Object.keys(follow).every(k=>['op','filter','bp','optional','excludeSelf'].includes(k));
   if(e.optional!==undefined||e.count!==1||!Array.isArray(e.then)||e.then.length!==1||
    !buff||Object.keys(e).length!==3||
    Object.keys(e).some(k=>!['op','count','then'].includes(k)))
    throw Error(path+'['+i+'] mill follow-up must be one other-character BP+500');
   verifyProgram(e.then,path+'['+i+'].then');
  }
  if(e.op==='drawIfSelfBpAtLeast'&&(
   !integer(e.bp,500)||e.bp>50000||e.bp%500!==0||e.count!==1||
   Object.keys(e).length!==3||
   Object.keys(e).some(k=>!['op','bp','count'].includes(k))
  ))throw Error(path+'['+i+'] invalid self-BP attack draw');
  if(e.op==='returnRetiredToHand'&&(
   typeof e.optional!=='boolean'||Object.keys(e).length!==2||
   Object.keys(e).some(k=>!['op','optional'].includes(k))
  ))throw Error(path+'['+i+'] invalid return of the retired card');
  if(e.op==='drawIfOwnEnergyAtLeast'&&(
   !integer(e.energy,1)||e.energy>50||
   !integer(e.count,1)||e.count>5||
   Object.keys(e).some(k=>!['op','energy','count'].includes(k))
  ))throw Error(path+'['+i+'] invalid own-energy draw profile');
  if(e.op==='drawIfOwnFieldExists'&&(
   !Number.isInteger(e.count)||e.count<1||e.count>5||
   Object.keys(e).length!==2||Object.keys(e).some(k=>!['op','count'].includes(k))
  ))throw Error(path+'['+i+'] invalid FIELD-gated draw profile');
  if(e.op==='drawIfOwnOutsideNamedCountAtLeast'&&(
   !integer(e.min,1)||e.min>200||!integer(e.count,1)||e.count>5||
   !Array.isArray(e.names)||e.names.length<1||e.names.length>8||
   e.names.some(n=>typeof n!=='string'||!n.trim()||n.length>80)||
   new Set(e.names).size!==e.names.length||
   (e.optional!==undefined&&(e.optional!==true||e.count!==1))||
   Object.keys(e).length!==(e.optional===true?5:4)||
   Object.keys(e).some(k=>!['op','min','count','names','optional'].includes(k))
  ))throw Error(path+'['+i+'] invalid named outside conditional draw');
  if(e.op==='drawIfOwnTraitCount'&&(
   typeof e.trait!=='string'||!e.trait.trim()||
   !['field','front','energy'].includes(e.zone)||
   typeof e.excludeSelf!=='boolean'||
   !integer(e.min,1)||e.min>8||
   !integer(e.count,1)||e.count>5||
   (e.cards!==undefined&&e.cards!==true)||
   Object.keys(e).length!==(e.cards===true?7:6)||
   Object.keys(e).some(k=>!['op','trait','zone','excludeSelf','min','count','cards'].includes(k))
  ))throw Error(path+'['+i+'] invalid live trait-count draw profile');
  if(e.op==='drawIfOwnName'){
   const keys=Object.keys(e);
   const named=typeof e.name==='string'&&!!e.name.trim()&&e.name.length<=80;
   const selfBp=e.minSelfBp===undefined||
    (integer(e.minSelfBp,500)&&e.minSelfBp<=50000&&e.minSelfBp%500===0);
   const single=named&&!own(e,'names')&&integer(e.count,1)&&e.count<=5&&selfBp&&
    keys.every(k=>['op','name','count','minSelfBp'].includes(k));
   const unionMin=e.min===undefined||(integer(e.min,2)&&e.min<=8);
   const union=!own(e,'name')&&e.minSelfBp===undefined&&Array.isArray(e.names)&&
    e.names.length>=2&&e.names.length<=4&&
    e.names.every(n=>typeof n==='string'&&!!n.trim()&&n.length<=80)&&
    new Set(e.names).size===e.names.length&&integer(e.count,1)&&e.count<=5&&
    unionMin&&
    keys.every(k=>['op','names','count',...(e.min===undefined?[]:['min'])].includes(k));
   if(!(single||union))throw Error(path+'['+i+'] invalid own-field-name draw profile');
  }
  if(e.op==='drawIfNameOrDistinctColorNames'&&(
   typeof e.name!=='string'||!e.name.trim()||e.name.length>80||
   !['red','blue','yellow','green','purple'].includes(e.color)||
   !integer(e.min,2)||e.min>8||!integer(e.count,1)||e.count>5||
   Object.keys(e).length!==5||
   Object.keys(e).some(k=>!['op','name','color','min','count'].includes(k))))
   throw Error(path+'['+i+'] invalid name-or-kinds draw');
  if(e.op==='drawIfOwnEventUsed'&&(
   e.count!==1||Object.keys(e).some(k=>!['op','count'].includes(k))
  ))throw Error(path+'['+i+'] invalid event-used draw');
  if(e.op==='drawIfOwnTraitUsed'&&(
   typeof e.trait!=='string'||!e.trait.trim()||e.trait.length>40||e.count!==1||
   Object.keys(e).length!==3||Object.keys(e).some(k=>!['op','trait','count'].includes(k))))
   throw Error(path+'['+i+'] invalid trait-used draw');
  if(e.op==='drawIfOppRestCharacter'&&(
   !integer(e.count,1)||e.count>5||Object.keys(e).length!==2||
   Object.keys(e).some(k=>!['op','count'].includes(k))
  ))throw Error(path+'['+i+'] invalid opponent REST-character draw');
  if(e.op==='drawIfOppCharacterBpAtLeast'&&(
   !integer(e.minBp,500)||e.minBp>50000||e.minBp%500!==0||
   !integer(e.count,1)||e.count>5||Object.keys(e).length!==3||
   Object.keys(e).some(k=>!['op','minBp','count'].includes(k))
  ))throw Error(path+'['+i+'] invalid opponent current-BP draw');
  if(e.op==='drawIfOppFrontBelowPrinted'&&(
   e.count!==1||Object.keys(e).length!==2||
   Object.keys(e).some(k=>!['op','count'].includes(k))))
   throw Error(path+'['+i+'] unsupported front printed-BP draw');
  if(e.op==='restOwnActiveFrontDraw'&&Object.keys(e).length!==1)
   throw Error(path+'['+i+'] unsupported active front rest draw');
  if(e.op==='deployOwnRaidBaseRest'&&(e.optional!==true||Object.keys(e).length!==2||
   Object.keys(e).some(k=>!['op','optional'].includes(k))))
   throw Error(path+'['+i+'] unsupported raid-base rest entry');
  if(e.op==='deployRaidBottomActive'){
   const when=e.when;
   const whenOk=!!when&&when.kind==='ownOtherRequiredEnergyAtLeast'&&
    when.turn==='any'&&when.zone==='field'&&when.excludeSelf===true&&
    integer(when.minEnergy,1)&&when.minEnergy<=30&&integer(when.min,1)&&when.min<=8;
   const gated=e.optional===true&&whenOk&&Object.keys(e).length===3&&
    Object.keys(e).every(k=>['op','optional','when'].includes(k));
   const bare=e.optional===true&&when===undefined&&Object.keys(e).length===2&&
    Object.keys(e).every(k=>['op','optional'].includes(k));
   if(!(gated||bare))throw Error(path+'['+i+'] invalid raid-bottom active entry');
   if(gated)assertLiveCondition(when,path+'['+i+'].when');
  }
  if(e.op==='placeHandOutside'&&(
   !integer(e.count,1)||e.count>4||e.optional!==false||
   Object.keys(e).length!==3||
   Object.keys(e).some(k=>!['op','count','optional'].includes(k))))
   throw Error(path+'['+i+'] invalid hand outside placement');
  if(e.op==='optionalHandOutsideThen'){
   const step=e.then?.[0];
   const down=step?.op==='enemyBpDown'&&integer(step.bp,500)&&step.bp<=5000&&
    step.bp%500===0&&integer(step.minBp,0)&&step.minBp<=50000&&step.zone==='front'&&
    Object.keys(step).length===4&&
    Object.keys(step).every(k=>['op','bp','minBp','zone'].includes(k));
   const peekDraw=e.then?.length===2&&e.then[0]?.op==='peekTopOrBottom'&&
    Object.keys(e.then[0]).length===1&&e.then[1]?.op==='draw'&&e.then[1].count===1&&
    Object.keys(e.then[1]).length===2;
   if(!Array.isArray(e.then)||!((e.then.length===1&&down)||peekDraw)||Object.keys(e).length!==2||
    Object.keys(e).some(k=>!['op','then'].includes(k)))
    throw Error(path+'['+i+'] invalid optional hand outside follow-up');
   verifyProgram(e.then,path+'['+i+'].then');
  }
  if(e.op==='optionalExceptHandOutsideRest'){
   const colors=['yellow','green','blue','purple','red'];
   const handOnly=e.hand===1&&e.payAp===undefined&&e.orAp===undefined;
   const handAndAp=e.hand===1&&e.payAp===1&&e.orAp===undefined;
   const handOrAp=e.hand===2&&e.payAp===undefined&&e.orAp===1;
   const allowed=['op','excludeName','hand','name','color','energy','ap',
    ...(e.payAp!==undefined?['payAp']:[]),...(e.orAp!==undefined?['orAp']:[])];
   const keys=Object.keys(e);
   if(!(handOnly||handAndAp||handOrAp)||
    typeof e.excludeName!=='string'||!e.excludeName.trim()||e.excludeName.length>80||
    e.excludeName!==e.excludeName.trim()||
    typeof e.name!=='string'||!e.name.trim()||e.name.length>80||e.name!==e.name.trim()||
    !colors.includes(e.color)||!integer(e.energy)||e.energy>30||
    !integer(e.ap,1)||e.ap>3||
    keys.length!==allowed.length||keys.some(k=>!allowed.includes(k)))
    throw Error(path+'['+i+'] invalid optional outside REST payment');
  }
  if(e.op==='reorderOwnLife'&&(
   e.optional!==true||Object.keys(e).length!==2||
   Object.keys(e).some(k=>!['op','optional'].includes(k))))
   throw Error(path+'['+i+'] invalid life reorder');
  if(e.op==='restOrRetireFrontAtMost'&&(e.bp!==5000||e.retireIfName!=='エミリア'||
   Object.keys(e).length!==3||Object.keys(e).some(k=>!['op','bp','retireIfName'].includes(k))))
   throw Error(path+'['+i+'] unsupported rest-or-retire front');
  if(e.op==='restSkipOrMayRetire'&&(e.bp!==5000||e.mayRetireIfName!=='巴 マミ'||
   Object.keys(e).length!==3||Object.keys(e).some(k=>!['op','bp','mayRetireIfName'].includes(k))))
   throw Error(path+'['+i+'] unsupported rest-skip or optional retirement');
  if(e.op==='retireNamedThenDraw'&&(e.name!=='佐倉 杏子'||e.draw!==2||
   Object.keys(e).length!==3||Object.keys(e).some(k=>!['op','name','draw'].includes(k))))
   throw Error(path+'['+i+'] unsupported named retirement and draw');
  if(e.op==='peekTopOneIfFieldNames'&&(!Array.isArray(e.names)||e.names.length!==2||
   e.names[0]!=='エミリア'||e.names[1]!=='パック'||Object.keys(e).length!==2||
   Object.keys(e).some(k=>!['op','names'].includes(k))))
   throw Error(path+'['+i+'] unsupported named top peek');
  if(e.op==='drawIfOwnNameAndHandFewer'&&(
   typeof e.name!=='string'||!e.name.trim()||e.name.length>80||
   !integer(e.count,1)||e.count>5||Object.keys(e).length!==3||
   Object.keys(e).some(k=>!['op','name','count'].includes(k))
  ))throw Error(path+'['+i+'] invalid named hand-count draw');
  if(e.op==='buffOwnNameIfPrintedEnergy'&&(
   typeof e.name!=='string'||!e.name.trim()||e.name.length>80||
   !integer(e.minEnergy,1)||e.minEnergy>10||
   !integer(e.bp,1)||e.bp>5000||
   Object.keys(e).length!==4||
   Object.keys(e).some(k=>!['op','name','minEnergy','bp'].includes(k))))
   throw Error(path+'['+i+'] invalid printed-energy name buff');
  if(e.op==='activeOwnNamed'&&(
   !((typeof e.name==='string'&&!!e.name.trim()&&e.name.length<=80&&e.nameIncludes===undefined&&
     e.impactPlus===undefined&&
     ((e.line===undefined&&Object.keys(e).length===4)||
      (e.line==='front'&&Object.keys(e).length===5)))||
    (e.name===undefined&&typeof e.nameIncludes==='string'&&!!e.nameIncludes.trim()&&
     e.nameIncludes.length<=40&&e.line==='front'&&e.impactPlus===1&&e.optional===true&&
     Object.keys(e).length===6))||
   e.max!==1||(e.optional!==true&&e.optional!==false)||
   Object.keys(e).some(k=>!['op','name','nameIncludes','line','impactPlus','max','optional'].includes(k))
  ))throw Error(path+'['+i+'] invalid named own ACTIVE');
  if(e.op==='buffNamedThisTurn'&&(
   typeof e.name!=='string'||!e.name.trim()||e.name.length>80||e.name!==e.name.trim()||
   !integer(e.bp,500)||e.bp>5000||e.bp%500!==0||Object.keys(e).length!==3||
   Object.keys(e).some(k=>!['op','name','bp'].includes(k))))
   throw Error(path+'['+i+'] invalid named this-turn BP');
  if((e.op==='grantNamedSniperThisTurn'||e.op==='grantNamedCharacterSniperShield')&&(
   typeof e.name!=='string'||!e.name.trim()||e.name.length>80||e.name!==e.name.trim()||
   Object.keys(e).length!==2||Object.keys(e).some(k=>!['op','name'].includes(k))))
   throw Error(path+'['+i+'] invalid named battle grant');
  if(e.op==='activeEnergyNamed'&&(
   !Array.isArray(e.names)||e.names.length!==2||new Set(e.names).size!==2||
   e.names.some(n=>typeof n!=='string'||!n.trim()||n.length>80)||
   e.optional!==true||Object.keys(e).length!==3||
   Object.keys(e).some(k=>!['op','names','optional'].includes(k))
  ))throw Error(path+'['+i+'] invalid energy-line named ACTIVE');
  if(e.op==='recoverOutsideOne'&&e.filters){
   const valid=f=>f&&typeof f==='object'&&!Array.isArray(f)&&
    Object.keys(f).length===2&&['name','trait','color','type'].includes(f.field)&&
    typeof f.value==='string'&&!!f.value.trim()&&f.value.length<=80&&
    (f.field!=='type'||V2_CARD_TYPES.includes(f.value));
   const energyCap=f=>f&&typeof f==='object'&&!Array.isArray(f)&&Object.keys(f).length===2&&
    f.field==='printedRequiredEnergyAtMost'&&integer(f.value)&&f.value<=30;
   const apExact=f=>f&&typeof f==='object'&&!Array.isArray(f)&&Object.keys(f).length===2&&
    f.field==='ap'&&integer(f.value,1)&&f.value<=3;
   const pair=Array.isArray(e.filters)&&e.filters.length===2&&e.filters.every(valid)&&
    new Set(e.filters.map(f=>f.field)).size===2&&
    ['all','any'].includes(e.logic)&&typeof e.optional==='boolean'&&
    Object.keys(e).length===4&&
    Object.keys(e).every(k=>['op','filters','logic','optional'].includes(k));
   const capped=Array.isArray(e.filters)&&e.filters.length===3&&e.logic==='all'&&
    e.optional===true&&e.filters.filter(valid).length===1&&
    e.filters.some(energyCap)&&e.filters.some(apExact)&&
    new Set(e.filters.map(f=>f?.field)).size===3&&
    Object.keys(e).length===4&&
    Object.keys(e).every(k=>['op','filters','logic','optional'].includes(k));
   const union=e.logic==='any'&&e.optional===true&&traitOrTwoNames(e.filters)&&Object.keys(e).length===4;
   if(!pair&&!capped&&!union)
    throw Error(path+'['+i+'] invalid compound outside recovery');
  }
  if(['searchDeckOne','searchDeckMany'].includes(e.op)||
   (e.op==='recoverOutsideOne'&&!e.filters)){
   const f=e.filter;
   const anyName=e.op==='recoverOutsideOne'&&f?.field==='printedNameAny';
   const validNameGroup=anyName&&f&&typeof f==='object'&&!Array.isArray(f)&&
     Object.keys(f).length===2&&Array.isArray(f.values)&&
     f.values.length>=2&&f.values.length<=4&&
     new Set(f.values).size===f.values.length&&
     f.values.every(n=>typeof n==='string'&&!!n.trim()&&n.length<=80);
   if(!f||typeof f!=='object'||Array.isArray(f)||
     (anyName?!validNameGroup:(
      Object.keys(f).length!==2||!['name','trait','color','type'].includes(f.field)||
      typeof f.value!=='string'||!f.value.trim()||
      (f.field==='type'&&!V2_CARD_TYPES.includes(f.value))))||
     typeof e.optional!=='boolean'||
     (['searchDeckOne','searchDeckMany'].includes(e.op)&&e.shuffle!==true)||
     (e.op==='searchDeckMany'&&(!integer(e.count,1)||e.count>5))||
     Object.keys(e).some(k=>!['op','filter','optional',
       ...(['searchDeckOne','searchDeckMany'].includes(e.op)?['shuffle']:[]),
       ...(e.op==='searchDeckMany'?['count']:[])].includes(k)))
    throw Error(path+'['+i+'] invalid searched-card filter/options');
  }
  if(e.op==='recoverOutsidePrintedBp'&&(
   !integer(e.bp,1)||e.bp>50000||typeof e.optional!=='boolean'||
   (e.excludeName!==undefined&&(typeof e.excludeName!=='string'||!e.excludeName.trim()||e.excludeName.length>80))||
   Object.keys(e).some(k=>!['op','bp','optional','excludeName'].includes(k))
  ))throw Error(path+'['+i+'] invalid printed-BP outside recovery');
  // Printed no-trait CHARACTER only; never infer 'traitless' from a generic filter.
  if(e.op==='recoverOutsideTraitlessUnderEnergy'&&(
   !integer(e.energy)||e.energy>30||typeof e.optional!=='boolean'||
   Object.keys(e).length!==3||
   Object.keys(e).some(k=>!['op','energy','optional'].includes(k))
  ))throw Error(path+'['+i+'] invalid traitless printed-energy recovery');
  if(e.op==='deployOutsideTraitlessRestOrRaid'&&(
    typeof e.color!=='string'||!e.color.trim()||
    !integer(e.energy)||e.energy>30||!integer(e.ap,1)||e.ap>3||
    e.optional!==true||e.perOtherOutsideField!==1||
    Object.keys(e).length!==6||
    Object.keys(e).some(k=>!['op','color','energy','ap','optional','perOtherOutsideField'].includes(k))
   ))throw Error(path+'['+i+'] invalid outside traitless REST/Raid scaled profile');
   if(e.op==='deployOutsideRest'&&!(e.optional===false&&e.ap===1&&e.energy===3&&
    e.color==='purple'&&Object.keys(e).length===5&&path.endsWith('.onPlay'))&&(
   typeof e.name!=='string'||!e.name.trim()||e.name.length>80||
   typeof e.color!=='string'||!e.color.trim()||
   !integer(e.energy)||e.energy>30||!integer(e.ap,1)||e.ap>3||
   e.optional!==true||Object.keys(e).length!==6||
   Object.keys(e).some(k=>!['op','name','color','energy','ap','optional'].includes(k))
   ))throw Error(path+'['+i+'] invalid outside-to-REST character');
  // Printed energy is exact, not a maximum. AP is not filtered, and a Raid
  // name does not exclude the character.
  if(e.op==='deployOutsidePrintedRest'&&(
   e.name!=='ナツキ・スバル'||e.color!=='blue'||e.energy!==0||e.optional!==true||
   Object.keys(e).length!==5||
   Object.keys(e).some(k=>!['op','name','color','energy','optional'].includes(k))
  ))throw Error(path+'['+i+'] unsupported exact outside REST');
  // Name only stays optional and excludes a printed Raid name. A second
  // shape names a color, includes Raid prints, and cannot be skipped when
  // a match is outside.
  if(e.op==='deployOutsideNameRest'){
   const named=typeof e.name==='string'&&!!e.name.trim()&&e.name.length<=80;
   const nameOnly=named&&e.optional===true&&Object.keys(e).length===3&&
    Object.keys(e).every(k=>['op','name','optional'].includes(k));
   const colorRaid=named&&e.includeRaid===true&&e.optional===false&&
    ['yellow','green','blue','purple','red'].includes(e.color)&&
    Object.keys(e).length===5&&
    Object.keys(e).every(k=>['op','name','color','includeRaid','optional'].includes(k));
   const apCapped=e.ap!==undefined;
   const capped=named&&e.includeRaid===true&&e.optional===true&&
    ['yellow','green','blue','purple','red'].includes(e.color)&&
    integer(e.maxEnergy,0)&&e.maxEnergy<=30&&
    (!apCapped||(integer(e.ap,1)&&e.ap<=3))&&
    Object.keys(e).length===(apCapped?7:6)&&
    Object.keys(e).every(k=>['op','name','color','includeRaid','optional','maxEnergy',
     ...(apCapped?['ap']:[])].includes(k));
   if(!nameOnly&&!colorRaid&&!capped)throw Error(path+'['+i+'] invalid name-only outside REST');
  }
  // Exact printed energy and color. AP is not a filter. A Raid name may
  // still enter as a normal REST character; this op does not offer Raid.
  if(e.op==='deployOutsideExactRest'&&(
   typeof e.name!=='string'||!e.name.trim()||e.name.length>80||
   !['yellow','green','blue','purple','red'].includes(e.color)||
   !integer(e.energy)||e.energy>30||e.optional!==true||
   Object.keys(e).length!==5||
   Object.keys(e).some(k=>!['op','name','color','energy','optional'].includes(k))
  ))throw Error(path+'['+i+'] invalid exact-energy outside REST');
  // Trait token plus exact printed AP. Required energy must be met by the
  // controller's current generated energy of that card's color. A Raid name
  // may still enter as a normal REST character; this op does not offer Raid.
  if(e.op==='deployOutsideTraitApRest'&&(
   typeof e.trait!=='string'||!e.trait.trim()||e.trait.length>80||
   !integer(e.ap,1)||e.ap>3||e.optional!==true||e.requireAffordableEnergy!==true||
   Object.keys(e).length!==5||
   Object.keys(e).some(k=>!['op','trait','ap','optional','requireAffordableEnergy'].includes(k))
  ))throw Error(path+'['+i+'] invalid trait AP outside REST');
  // Color and printed AP are equality. The bracket covers the name and the
  // trait. Required energy is not a filter. A Raid name still enters REST.
  if(e.op==='deployOutsideColorApNameOrTraitRest'&&(
   !['yellow','green','blue','purple','red'].includes(e.color)||
   !integer(e.ap,1)||e.ap>3||
   typeof e.name!=='string'||!e.name.trim()||e.name.length>80||
   typeof e.trait!=='string'||!e.trait.trim()||e.trait.length>80||
   e.optional!==false||Object.keys(e).length!==6||
   Object.keys(e).some(k=>!['op','color','ap','name','trait','optional'].includes(k))
  ))throw Error(path+'['+i+'] invalid color AP name-or-trait REST');
  // Hand entry, then an optional 1 AP payment, then up to one named character
  // whose required energy the controller currently meets. Color is the card's
  // own color. The payment is not the character's play cost.
  if(e.op==='deployNamedFromZones'){
   const keys=Object.keys(e);
   const hasStats=e.color!==undefined||e.ap!==undefined||e.maxEnergy!==undefined;
   const colorOk=(e.any===true&&e.color===null)||
    ['red','yellow','green','blue','purple'].includes(e.color);
   const statsOk=!hasStats||(e.color!==undefined&&e.ap!==undefined&&e.maxEnergy!==undefined&&
    colorOk&&integer(e.ap,1)&&e.ap<=3&&integer(e.maxEnergy)&&e.maxEnergy<=30);
   const grantOk=e.grantBp===undefined||(integer(e.grantBp,1)&&e.grantBp<=5000);
   const anyOk=e.any===undefined||e.any===true;
   const fieldOk=e.cardType===undefined||(
    e.cardType==='field'&&e.zones?.length===1&&e.zones[0]==='hand'&&
    e.line==='energy'&&e.ready===true&&
    ['red','yellow','green','blue','purple'].includes(e.color)&&e.grantBp===undefined);
   const expected=6+Number(hasStats)*3+Number(e.grantBp!==undefined)+
    Number(e.cardType!==undefined)+Number(e.any===true);
   if(typeof e.name!=='string'||!e.name.trim()||e.name.length>80||
    !Array.isArray(e.zones)||e.zones.length<1||e.zones.length>2||
    new Set(e.zones).size!==e.zones.length||
    e.zones.some(z=>!['hand','outside'].includes(z))||
    !['any','front','energy'].includes(e.line)||typeof e.ready!=='boolean'||
    e.optional!==true||!statsOk||!grantOk||!anyOk||!fieldOk||
    keys.length!==expected||
    keys.some(k=>!['op','name','zones','line','ready','optional','color','ap',
     'maxEnergy','grantBp','cardType','any'].includes(k)))
    throw Error(path+'['+i+'] invalid free named-zone entry');
  }
  if(e.op==='deployTraitFromZones'){
   const zonesOk=Array.isArray(e.zones)&&e.zones.length>=1&&e.zones.length<=2&&
    new Set(e.zones).size===e.zones.length&&
    e.zones.every(z=>z==='hand'||z==='outside');
   if(typeof e.trait!=='string'||!e.trait.trim()||e.trait.length>80||!zonesOk||
    !['front','energy','any'].includes(e.line)||typeof e.ready!=='boolean'||
    e.optional!==true||e.max!==1||Object.keys(e).length!==7||
    Object.keys(e).some(k=>!['op','trait','zones','line','ready','optional','max'].includes(k)))
    throw Error(path+'['+i+'] invalid trait zone entry');
  }
   if(e.op==='payApDeployNamedRest'&&(
   e.entry!=='hand'||typeof e.name!=='string'||!e.name.trim()||e.name.length>80||
   Object.keys(e).length!==3||
   Object.keys(e).some(k=>!['op','entry','name'].includes(k))
  ))throw Error(path+'['+i+'] invalid hand-entry AP named REST');
  // Look at the top N, send up to one exact trait token outside, order the
  // rest onto the top. Optional color is printed color AND the trait.
  // Color never combines with orName. Slash composites are not split.
  if(e.op==='inspectTopTraitOutside'&&!(
   e.count===2&&e.traitlessColor==='purple'&&e.rest==='top'&&
   Object.keys(e).length===4&&
   Object.keys(e).every(k=>['op','count','traitlessColor','rest'].includes(k))
  )&&!(
   e.count===2&&e.noTriggerColor==='red'&&e.rest==='top'&&
   Object.keys(e).length===4&&
   Object.keys(e).every(k=>['op','count','noTriggerColor','rest'].includes(k))
  )&&!(
   // 見る, one matching trait to outside, the rest ordered to the bottom.
   // Count 5 is this sentence only. Older windows stay on top.
   e.count===5&&typeof e.trait==='string'&&!!e.trait.trim()&&e.trait.length<=80&&
   e.rest==='bottom'&&e.orName===undefined&&e.color===undefined&&
   e.requiresOtherOwnTrait===undefined&&Object.keys(e).length===4&&
   Object.keys(e).every(k=>['op','count','trait','rest'].includes(k))
  )&&!(
   e.count===7&&e.rest==='bottom'&&(
    (typeof e.name==='string'&&!!e.name.trim()&&e.name.length<=80&&
     Object.keys(e).length===4&&Object.keys(e).every(k=>['op','count','name','rest'].includes(k)))||
    (typeof e.trait==='string'&&!!e.trait.trim()&&e.trait.length<=80&&e.to==='hand'&&
     Object.keys(e).length===5&&Object.keys(e).every(k=>['op','count','trait','rest','to'].includes(k))))
  )&&(
   !integer(e.count,2)||e.count>4||
   typeof e.trait!=='string'||!e.trait.trim()||e.trait.length>80||
   (e.orName!==undefined&&(typeof e.orName!=='string'||!e.orName.trim()||e.orName.length>80))||
   (e.color!==undefined&&(!['red','yellow','green','blue','purple'].includes(e.color)||e.orName!==undefined))||
   (e.requiresOtherOwnTrait!==undefined&&(typeof e.requiresOtherOwnTrait!=='string'||!e.requiresOtherOwnTrait.trim()||e.requiresOtherOwnTrait.length>80))||
   e.rest!=='top'||Object.keys(e).length!==4+Number(e.orName!==undefined)+Number(e.requiresOtherOwnTrait!==undefined)+Number(e.color!==undefined)||
   Object.keys(e).some(k=>!['op','count','trait','rest','orName','requiresOtherOwnTrait','color'].includes(k))
   ))throw Error(path+'['+i+'] invalid trait top-outside profile');
  if(e.op==='inspectTopDistinctTraitAndName'&&!(
   e.count===7&&e.color==='blue'&&e.rest==='bottom'&&
   typeof e.trait==='string'&&!!e.trait.trim()&&e.trait.length<=80&&
   typeof e.name==='string'&&!!e.name.trim()&&e.name.length<=80&&
   Object.keys(e).length===6&&
   Object.keys(e).every(k=>['op','count','color','trait','name','rest'].includes(k))))
   throw Error(path+'['+i+'] invalid distinct trait and name window');
  if(e.op==='drawUpToFacedownUnder'&&Object.keys(e).some(k=>k!=='op'))
   throw Error(path+'['+i+'] invalid facedown-count draw');
  if(e.op==='searchDeckWhere'){
   if(!Array.isArray(e.filters)||e.filters.length<2||e.filters.length>3||
    e.filters.some(f=>!f||typeof f!=='object'||Array.isArray(f)||
     Object.keys(f).length!==2||!['name','trait','color','type'].includes(f.field)||
     typeof f.value!=='string'||!f.value.trim()||
     (f.field==='type'&&!V2_CARD_TYPES.includes(f.value)))||
    new Set(e.filters.map(f=>f.field+':'+f.value)).size!==e.filters.length||
    !['all','any'].includes(e.logic)||!integer(e.count,1)||e.count>5||
    typeof e.optional!=='boolean'||e.shuffle!==true||
    Object.keys(e).some(k=>!['op','filters','logic','count','optional','shuffle'].includes(k)))
    throw Error(path+'['+i+'] invalid compound deck search');
  }
  if(e.op==='peekTopOrBottom'&&Object.keys(e).some(k=>k!=='op'))
   throw Error(path+'['+i+'] invalid top-or-bottom');
  if(e.op==='revealTopTraitHandElseTop'&&(
   typeof e.trait!=='string'||!e.trait.trim()||e.trait.length>80||
   Object.keys(e).length!==2||
   Object.keys(e).some(k=>!['op','trait'].includes(k))
  ))throw Error(path+'['+i+'] invalid reveal-top trait hand');
  if(e.op==='grantOppCannotMove'&&(
   e.optional!==true||e.zone!=='field'||Object.keys(e).length!==3||
   Object.keys(e).some(k=>!['op','optional','zone'].includes(k))
  ))throw Error(path+'['+i+'] invalid opponent move lock');
  if((e.op==='peekTopOrRemoved'||e.op==='peekTopOrOutside')&&Object.keys(e).some(k=>k!=='op'))
   throw Error(path+'['+i+'] invalid top look');
  if(e.op==='grantChosenImpact'&&(!integer(e.maxEnergy)&&e.maxEnergy!==0||e.maxEnergy>30||
   Object.keys(e).length!==2||Object.keys(e).some(k=>!['op','maxEnergy'].includes(k))))
   throw Error(path+'['+i+'] invalid chosen impact');
  if(e.op==='pairHandBuff'&&(
   e.bp!==500||e.max!==1||e.paidMax!==3||e.energy!==3||!e.when||
   Object.keys(e).length!==6||
   Object.keys(e).some(k=>!['op','bp','max','paidMax','energy','when'].includes(k))))
   throw Error(path+'['+i+'] invalid scaled hand buff');
  if(e.op==='pairHandBuff')assertLiveCondition(e.when,path+'['+i+'].when');
  if(e.op==='peekTopOrOutside'&&Object.keys(e).some(k=>k!=='op'))
   throw Error(path+'['+i+'] invalid top-or-outside');
  if(e.op==='retireOppFieldUpTo'&&Object.keys(e).some(k=>k!=='op'))
   throw Error(path+'['+i+'] invalid opponent field retirement');
  if(e.op==='buffOwnUnion'){
   const names=e.names;
   if(!Array.isArray(names)||names.length!==2||new Set(names).size!==2||
    names.some(n=>typeof n!=='string'||!n.trim()||n.length>80)||
    typeof e.trait!=='string'||!e.trait.trim()||e.trait.length>80||
    e.other!==true||e.bp!==1000||e.optional!==true||
    Object.keys(e).length!==6||
    Object.keys(e).some(k=>!['op','names','trait','other','bp','optional'].includes(k)))
    throw Error(path+'['+i+'] invalid union BP choice');
  }
  if(e.op==='retireOppFrontPerName'&&(
   e.base!==3000||e.step!==1000||typeof e.name!=='string'||!e.name.trim()||e.name.length>80||
   e.optional!==false||Object.keys(e).length!==5||
   Object.keys(e).some(k=>!['op','base','step','name','optional'].includes(k))))
   throw Error(path+'['+i+'] invalid per-name BP retirement');
  if(e.op==='retireOppFrontCategoryScale'){
   const names=e.names;
   if(e.base!==0||e.step!==1000||!Array.isArray(names)||names.length!==2||
    new Set(names).size!==2||names.some(n=>typeof n!=='string'||!n.trim()||n.length>80)||
    typeof e.trait!=='string'||!e.trait.trim()||e.trait.length>80||
    e.optional!==false||Object.keys(e).length!==6||
    Object.keys(e).some(k=>!['op','base','step','names','trait','optional'].includes(k)))
    throw Error(path+'['+i+'] invalid category-scale retirement');
  }
  if(e.op==='optionalRestOppFrontIfFrontName'&&(
   typeof e.name!=='string'||!e.name.trim()||e.name.length>80||
   Object.keys(e).length!==2||Object.keys(e).some(k=>!['op','name'].includes(k))))
   throw Error(path+'['+i+'] invalid named front rest');
  if(e.op==='optionalRestOtherFrontTraitThenActive'&&(
   typeof e.trait!=='string'||!e.trait.trim()||e.trait.length>80||
   Object.keys(e).length!==2||Object.keys(e).some(k=>!['op','trait'].includes(k))))
   throw Error(path+'['+i+'] invalid other-trait rest');
  if(e.op==='grantNamedUnblockedOptionalDraw'){
   const exact=typeof e.name==='string'&&!!e.name.trim()&&e.name.length<=80&&
    Object.keys(e).length===2&&Object.keys(e).every(k=>['op','name'].includes(k));
   const front=typeof e.nameIncludes==='string'&&!!e.nameIncludes.trim()&&
    e.nameIncludes.length<=80&&e.line==='front'&&e.optional===false&&
    Object.keys(e).length===4&&
    Object.keys(e).every(k=>['op','nameIncludes','line','optional'].includes(k));
   if(!exact&&!front)throw Error(path+'['+i+'] invalid named unblocked draw');
  }
  if(['stripOwnRaidThenReraid','bounceOrRetireDuringAttack','handIncludesRestOrRaid',
   'buffSelfIfAttackerRaid','chooseUpToPayTwo','chooseRetireCapOrPeek','searchTopDeployInstead',
   'grantFieldNameIncludesMustBlock','placeOppFrontOnTheirDeck','placeOppFrontDeckSide',
   'activeSelfIfNameIncludes','grantFrontIncludesWinDraw'].includes(e.op)&&
   !mcrEffectOk(e))
   throw Error(path+'['+i+'] invalid shared Macross effect');
  if(e.op==='loseOwnTurnText'&&(
   typeof e.name!=='string'||!e.name.trim()||e.name.length>80||e.optional!==true||
   Object.keys(e).length!==3||Object.keys(e).some(k=>!['op','name','optional'].includes(k))))
   throw Error(path+'['+i+'] invalid own-turn text loss');
  if(e.op==='optionalRetireOwnTraitThen'){
   const follow=e.then;
   const draw=follow?.[0]?.op==='draw'&&follow[0].count===1&&Object.keys(follow[0]).length===2;
   const retire=follow?.[1]?.op==='retireOppFrontOneUnderBp'&&follow[1].optional===true&&
    integer(follow[1].bp,500)&&follow[1].bp<=50000&&follow[1].bp%500===0&&
    Object.keys(follow[1]).length===3;
   if(typeof e.trait!=='string'||!e.trait.trim()||e.trait.length>80||
    !Array.isArray(follow)||follow.length!==2||!draw||!retire||
    Object.keys(e).length!==3||Object.keys(e).some(k=>!['op','trait','then'].includes(k)))
    throw Error(path+'['+i+'] invalid optional trait retirement');
   verifyProgram(follow,path+'['+i+'].then');
  }
  if(e.op==='activeNamedRestingFront'&&(
   typeof e.name!=='string'||!e.name.trim()||e.name.length>80||e.optional!==true||
   Object.keys(e).length!==3||Object.keys(e).some(k=>!['op','name','optional'].includes(k))))
   throw Error(path+'['+i+'] invalid resting front ACTIVE');
  if(e.op==='optionalRestNamedFrontThen'){
   const follow=e.then?.[0];
   const restFollow=follow?.op==='restOppFrontOne'&&follow.optional===true&&
    Object.keys(follow).length===2;
   const apFollow=follow?.op==='recoverAp'&&follow.count===1&&
    Object.keys(follow).length===2&&
    Object.keys(follow).every(k=>k==='op'||k==='count');
   if(typeof e.name!=='string'||!e.name.trim()||e.name.length>80||
    !Array.isArray(e.then)||e.then.length!==1||!(restFollow||apFollow)||
    Object.keys(e).length!==3||Object.keys(e).some(k=>!['op','name','then'].includes(k)))
    throw Error(path+'['+i+'] invalid named rest then opponent rest');
   verifyProgram(e.then,path+'['+i+'].then');
  }
  if(e.op==='moveOppFrontBpOrBottom'&&(
   e.bp!==5000||typeof e.name!=='string'||!e.name.trim()||e.name.length>80||
   e.optional!==true||Object.keys(e).length!==4||
   Object.keys(e).some(k=>!['op','bp','name','optional'].includes(k))))
   throw Error(path+'['+i+'] invalid BP move or bottom');
  if(e.op==='outsideUnionToDeckTopThenActiveAp'){
   const names=e.names;
   if(!Array.isArray(names)||names.length!==2||new Set(names).size!==2||
    names.some(n=>typeof n!=='string'||!n.trim()||n.length>80)||
    typeof e.trait!=='string'||!e.trait.trim()||e.trait.length>80||
    Object.keys(e).length!==3||
    Object.keys(e).some(k=>!['op','names','trait'].includes(k)))
    throw Error(path+'['+i+'] invalid outside union top');
  }
  if(e.op==='searchTopConditionalDiscard'){
   const names=e.logic==='any'&&Array.isArray(e.filters)&&e.filters.length===2&&
    e.filters.every(f=>f?.field==='name'&&typeof f.value==='string'&&!!f.value.trim()&&f.value.length<=80)&&
    e.filter===undefined&&e.discardIfEnergyAtLeast===4&&e.discardUnlessName===undefined&&
    Object.keys(e).every(k=>['op','count','logic','filters','discardIfEnergyAtLeast'].includes(k));
   const character=e.filter?.field==='type'&&e.filter?.value==='character'&&
    Object.keys(e.filter).length===2&&e.filters===undefined&&e.logic===undefined&&
    typeof e.discardUnlessName==='string'&&!!e.discardUnlessName.trim()&&
    e.discardUnlessName.length<=80&&e.discardIfEnergyAtLeast===undefined&&
    Object.keys(e).every(k=>['op','count','filter','discardUnlessName'].includes(k));
   if(e.count!==3||!(names||character)||Object.keys(e).length!==(names?5:4))
    throw Error(path+'['+i+'] invalid conditional top discard');
  }
  // 相手は山札の上から1枚を公開する。自分は山札の上か場外に置く。
  if(e.op==='revealOppTopPlace'&&Object.keys(e).some(k=>k!=='op'))
   throw Error(path+'['+i+'] invalid revealed opponent top');
  // 必要エナジーの数を指定してから公開する。残りは場外。手札に加えても棄牌しない。
  if(e.op==='chooseEnergyRevealOutside'&&(
   !integer(e.count,1)||e.count>4||Object.keys(e).length!==2||
   Object.keys(e).some(k=>!['op','count'].includes(k))))
   throw Error(path+'['+i+'] invalid printed-energy reveal');
  // 手札を1枚リムーブエリアに置いてもよい。そうした場合 runs then.
  // Skip, or no matching hand card, does not run then. Zone is removed only.
  if(e.op==='optionalRemoveHandThen'){
   const f=e.filter,follow=e.then?.[0];
   const buff=follow?.op==='buffSelf'&&integer(follow.bp,1)&&follow.bp<=5000&&
    Object.keys(follow).length===2&&Object.keys(follow).every(k=>['op','bp'].includes(k));
   const active=follow?.op==='activeSelf'&&Object.keys(follow).length===1;
   if(e.zone!=='removed'||!f||typeof f!=='object'||Array.isArray(f)||
    Object.keys(f).length!==2||f.field!=='trait'||
    typeof f.value!=='string'||!f.value.trim()||f.value.length>80||
    !Array.isArray(e.then)||e.then.length!==1||!(buff||active)||
    Object.keys(e).length!==4||
    Object.keys(e).some(k=>!['op','zone','filter','then'].includes(k)))
    throw Error(path+'['+i+'] invalid optional hand removal');
   verifyProgram(e.then,path+'['+i+'].then');
  }
  // 望む枚数 of one trait leave the hand for the removed area, including zero.
  // The following retirement cap starts at baseBp and rises per card moved.
  if(e.op==='removeHandTraitScaleRetire'&&(
   typeof e.trait!=='string'||!e.trait.trim()||e.trait.length>80||
   e.baseBp!==2500||e.per!==1000||Object.keys(e).length!==4||
   Object.keys(e).some(k=>!['op','trait','baseBp','per'].includes(k))))
   throw Error(path+'['+i+'] invalid scaled hand-trait retirement');
  // Name one printed required-energy number, reveal the top card, and only
  // a match may enter the hand. Adding it then removes one hand card.
  if(e.op==='nameEnergyRevealHandRemove'&&Object.keys(e).length!==1)
   throw Error(path+'['+i+'] invalid named-energy reveal');
  // Up to max cards of one trait leave the hand. The retirement is mandatory
  // and its cap starts at baseBp. Each removed card also draws one.
  if(e.op==='removeHandTraitCapScale'&&(
   typeof e.trait!=='string'||!e.trait.trim()||e.trait.length>80||
   e.max!==3||e.baseBp!==3000||e.per!==1000||e.draw!==true||
   Object.keys(e).length!==6||
   Object.keys(e).some(k=>!['op','trait','max','baseBp','per','draw'].includes(k))))
   throw Error(path+'['+i+'] invalid capped hand-trait retirement');
  if(e.op==='inspectTopAnyOutside'){
   const entered=e.whenEnteredByCharacter;
   const enteredOk=entered===undefined||(entered&&typeof entered==='object'&&
    !Array.isArray(entered)&&integer(entered.count,3)&&entered.count<=4&&
    entered.count>e.count&&Object.keys(entered).length===1&&
    Object.keys(entered).every(k=>k==='count'));
   const outsideFilter=e.filter;
   const filterOk=outsideFilter===undefined||(outsideFilter&&typeof outsideFilter==='object'&&
    !Array.isArray(outsideFilter)&&Object.keys(outsideFilter).length===2&&
    ((outsideFilter.field==='name'&&typeof outsideFilter.value==='string'&&
      !!outsideFilter.value.trim()&&outsideFilter.value.length<=80)||
     (outsideFilter.field==='trait'&&typeof outsideFilter.value==='string'&&
      !!outsideFilter.value.trim()&&outsideFilter.value.length<=80)||
     (outsideFilter.field==='type'&&outsideFilter.value==='event')));
   if(!integer(e.count,2)||e.count>4||!['top','bottom'].includes(e.rest)||
    (e.maxOutside!==undefined&&e.maxOutside!==1)||
    (e.whenName!==undefined&&(typeof e.whenName!=='string'||!e.whenName.trim()||
     e.whenName.length>80||e.whenName!==e.whenName.trim()))||
    (e.drawIfOutsideEnergyAtLeast!==undefined&&
     (!integer(e.drawIfOutsideEnergyAtLeast,1)||e.drawIfOutsideEnergyAtLeast>30))||
    !enteredOk||!filterOk||
    Object.keys(e).some(k=>!['op','count','rest','maxOutside','whenName','drawIfOutsideEnergyAtLeast','filter',
     ...(entered?['whenEnteredByCharacter']:[])].includes(k)))
    throw Error(path+'['+i+'] invalid arbitrary top-outside choice');
  }
  if(e.op==='inspectTopArrange'){
   const upgrade=e.whenDistinct;
   const upgraded=upgrade===undefined||(upgrade&&typeof upgrade==='object'&&
    !Array.isArray(upgrade)&&['red','blue','yellow','green','purple'].includes(upgrade.color)&&
    integer(upgrade.min,2)&&upgrade.min<=8&&integer(upgrade.count,2)&&upgrade.count<=4&&
    upgrade.count>e.count&&Object.keys(upgrade).length===3&&
    Object.keys(upgrade).every(k=>['color','min','count'].includes(k)));
   const split=e.split===true&&upgrade===undefined&&(e.count===2||e.count===3)&&
    e.maxTop===undefined&&e.maxRemoved===undefined&&e.perNames===undefined&&
    Object.keys(e).length===3&&
    Object.keys(e).every(k=>['op','count','split'].includes(k));
   const per=e.perNames;
   const scaled=e.split===true&&e.count===1&&e.maxTop===1&&upgrade===undefined&&
    per&&per.name==='羽川翼'&&per.each===2&&per.plus===1&&Object.keys(per).length===3&&
    Object.keys(per).every(k=>['name','each','plus'].includes(k))&&
    Object.keys(e).length===5&&
    Object.keys(e).every(k=>['op','count','split','maxTop','perNames'].includes(k));
   const removedTop=e.split===true&&e.count===2&&e.maxRemoved===1&&upgrade===undefined&&
    e.maxTop===undefined&&e.perNames===undefined&&Object.keys(e).length===4&&
    Object.keys(e).every(k=>['op','count','split','maxRemoved'].includes(k));
   const whole=integer(e.count,2)&&e.count<=4&&typeof e.toOutside==='boolean'&&
    ['top','bottom'].includes(e.rest)&&e.split===undefined&&upgraded&&
    Object.keys(e).every(k=>['op','count','toOutside','rest','whenDistinct'].includes(k));
   if(!(split||whole||scaled||removedTop))throw Error(path+'['+i+'] invalid top inspect/arrange');
  }
  if(e.op==='revealTopHandOutsideUnlessRaid'&&Object.keys(e).length!==1)
   throw Error(path+'['+i+'] invalid raid-gated top reveal');
  if(e.op==='restOppFrontStripLock'&&(
   e.optional!==true||Object.keys(e).length!==2||
   Object.keys(e).some(k=>!['op','optional'].includes(k))))
   throw Error(path+'['+i+'] invalid front rest and under-card lock');
  if(e.op==='recoverOutsideType'&&(
   e.type!=='event'||e.optional!==true||e.max!==1||Object.keys(e).length!==4||
   Object.keys(e).some(k=>!['op','type','optional','max'].includes(k))||
   !path.includes('.onPlay')))
   throw Error(path+'['+i+'] invalid outside type recovery');
  if(e.op==='optionalHandOutsideThenRestDeploy'){
   if(typeof e.name!=='string'||!e.name.trim()||e.name.length>80||
    !['blue','red','yellow','green','purple'].includes(e.color)||
    !integer(e.maxEnergy,0)||e.maxEnergy>30||
    Object.keys(e).length!==4||
    Object.keys(e).some(k=>!['op','name','color','maxEnergy'].includes(k))||
    !path.includes('.onRetire'))
    throw Error(path+'['+i+'] invalid hand outside then rested deploy');
  }
  if(e.op==='grantSelfColorEnergyThisTurn'&&(
   e.color!=='blue'||e.amount!==1||Object.keys(e).length!==3||
   Object.keys(e).some(k=>!['op','color','amount'].includes(k))||
   !path.includes('.options.')))
   throw Error(path+'['+i+'] invalid this-turn generated energy');
  if(e.op==='grantNamedAttackEndReactive'&&(
   typeof e.name!=='string'||!e.name.trim()||e.name.length>80||
   e.bp!==-1000||Object.keys(e).length!==3||
   Object.keys(e).some(k=>!['op','name','bp'].includes(k))||
   !path.includes('.onPlay')))
   throw Error(path+'['+i+'] invalid named attack-end grant');
  if(e.op==='optionalDiscardThenActive'){
   const energy=e.line==='energy'&&e.oncePerTurn===undefined;
   const once=e.oncePerTurn===true&&e.line===undefined;
   const plain=e.line===undefined&&e.oncePerTurn===undefined;
   const keys=Object.keys(e);
   const shape=e.optional===true&&(energy||once||plain)&&
    keys.every(k=>['op','optional','line','oncePerTurn'].includes(k))&&
    keys.length===(plain?2:3);
   const timing=energy||plain?path.includes('.onPlay'):path.includes('.onAttack');
   if(!shape||!timing)throw Error(path+'['+i+'] invalid discard then active');
  }
  if(e.op==='frontMillScaleBp'&&(
   e.step!==500||Object.keys(e).length!==2||
   Object.keys(e).some(k=>!['op','step'].includes(k))||
   !path.includes('mainAbility')))
   throw Error(path+'['+i+'] invalid milled energy BP scale');
  if(e.op==='optionalDiscardActiveUnattacked'&&(
   e.optional!==true||Object.keys(e).length!==2||
   Object.keys(e).some(k=>!['op','optional'].includes(k))||
   !path.includes('.onAttack')))
   throw Error(path+'['+i+'] invalid discard then unattacked active');
  if(e.op==='optionalRestDrawIfNoOppRetired'&&(
   e.once!=='name'||Object.keys(e).length!==2||
   Object.keys(e).some(k=>!['op','once'].includes(k))||
   !path.includes('phaseEffects')))
   throw Error(path+'['+i+'] invalid quiet attack-end draw');
  if(e.op==='optionalRestOwnFrontThenImpact'&&(
   e.optional!==true||Object.keys(e).length!==2||
   Object.keys(e).some(k=>!['op','optional'].includes(k))||
   !path.includes('.onAttack')))
   throw Error(path+'['+i+'] invalid rest then impact');
  if(e.op==='moveOppFrontEnergyVacate'&&(
   e.optional!==true||Object.keys(e).length!==2||
   Object.keys(e).some(k=>!['op','optional'].includes(k))||
   !path.includes('.onPlay')))
   throw Error(path+'['+i+'] invalid opponent energy move');
  if(e.op==='searchTopPlaceTop'){
   if(e.count!==3||e.filter?.field!=='trait'||typeof e.filter.value!=='string'||
    !e.filter.value.trim()||e.filter.value.length>40||Object.keys(e.filter).length!==2||
    Object.keys(e).length!==3||Object.keys(e).some(k=>!['op','count','filter'].includes(k)))
    throw Error(path+'['+i+'] invalid top-to-deck placement');
  }
  if(e.op==='searchTopOneBottomDiscard'){
   const colorAndType=/^(blue|yellow|green|purple|red):(event|field)$/;
   const isFilter=f=>f&&typeof f==='object'&&!Array.isArray(f)&&
    Object.keys(f).length===2&&(
     f.field==='traitlessCharacter'?f.value===true:
     f.field==='printedRequiredEnergyAtLeast'?integer(f.value,1)&&f.value<=30:
     f.field==='printedRequiredEnergyAtMost'?integer(f.value)&&f.value<=30:
     f.field==='triggerNot'?f.value==='final':
     f.field==='noTrigger'?f.value===true:
     f.field==='trigger'?['draw','get','active','final','color','raid','special'].includes(f.value):
     f.field==='printedBp'?integer(f.value,0)&&f.value<=50000&&f.value%500===0:
     f.field==='printedBpAtMost'?integer(f.value,0)&&f.value<=50000&&f.value%500===0:
     f.field==='colorAndType'?colorAndType.test(f.value):
     f.field==='nameIncludes'?typeof f.value==='string'&&!!f.value.trim()&&f.value.length<=40:
     f.field==='hasRaidKeyword'?f.value===true:
     ['name','trait','color','type'].includes(f.field)&&
     typeof f.value==='string'&&!!f.value.trim()&&
     (f.field!=='type'||V2_CARD_TYPES.includes(f.value)));
   // Absent excludeRaid keeps every older traitless window, including a
   // printed Raid character. True is only the レイドを持たない sentence.
   // Absent rest keeps the printed bottom order. outside is the only
   // closed alternative: the remainder goes straight to outside.
   // discard:false is the single-filter window, a name-any window, or a
   // non-character ALL window. Each adds at most one card and orders the
   // rest with no hand discard. A character compound still discards.
   const restOutside=e.rest==='outside';
   const restKey=restOutside?['rest']:[];
   const excludeRaid=e.excludeRaid===true&&e.filter?.field==='traitlessCharacter'&&
    e.filters===undefined&&e.logic===undefined&&e.discard===undefined&&e.whenTriggers===undefined;
   const noHandDiscard=e.noHandDiscard===true&&(e.count===3||e.count===4||e.count===5)&&
    e.filter?.field==='trait'&&e.rest===undefined&&e.excludeRaid===undefined&&
    e.filters===undefined&&e.groups===undefined&&e.logic===undefined&&
    e.discard===undefined&&e.whenTriggers===undefined;
   const discardOff=e.discard===false&&e.rest===undefined&&e.excludeRaid===undefined&&
    e.noHandDiscard===undefined&&e.groups===undefined&&e.whenTriggers===undefined&&
    e.filters===undefined&&e.logic===undefined;
   // 公開したカードが【レイド】を持つ［特徴］. Only the character window.
   // The life-trigger icon and the printed Raid keyword are both 【レイド】.
   const raidAp=e.readyApIfRaidTrait==='魔法少女'&&e.count===5&&discardOff&&
    e.filter?.field==='type'&&e.filter?.value==='character'&&
    e.excludeName===undefined;
   // 〈名前〉以外の［特徴］. Only a single trait window. The excluded name
   // still counts through a printed alias. Compound windows do not use it.
   const namedExclusion=typeof e.excludeName==='string'&&!!e.excludeName.trim()&&
    e.excludeName.length<=80&&e.filter?.field==='trait'&&e.rest===undefined&&
    e.excludeRaid===undefined&&e.noHandDiscard===undefined&&e.discard===undefined&&
    e.whenTriggers===undefined&&e.filters===undefined&&e.groups===undefined&&
    e.logic===undefined;
   const single=isFilter(e.filter)&&e.filters===undefined&&e.logic===undefined&&
    (e.excludeRaid===undefined||excludeRaid)&&(e.rest===undefined||restOutside)&&
    (e.noHandDiscard===undefined||noHandDiscard)&&(e.discard===undefined||discardOff)&&
    (e.excludeName===undefined||namedExclusion)&&
    e.whenTriggers===undefined&&
    Object.keys(e).every(k=>['op','count','filter',...(e.excludeRaid===true?['excludeRaid']:[]),...restKey,...(e.noHandDiscard===true?['noHandDiscard']:[]),...(discardOff?['discard']:[]),...(e.excludeName!==undefined?['excludeName']:[]),...(raidAp?['readyApIfRaidTrait']:[])].includes(k));
   const trig=e.whenTriggers;
   const trigOk=trig===undefined||(trig&&typeof trig==='object'&&!Array.isArray(trig)&&
    e.rest===undefined&&e.groups===undefined&&e.discard===undefined&&e.excludeRaid===undefined&&
    ['blue','yellow','green','purple','red'].includes(trig.color)&&
    integer(trig.maxEnergy)&&trig.maxEnergy<=30&&
    integer(trig.min,1)&&trig.min<=8&&
    integer(trig.count)&&trig.count<=7&&trig.count>e.count&&
    Object.keys(trig).length===4&&
    Object.keys(trig).every(k=>['color','maxEnergy','min','count'].includes(k)));
   const namesNoDiscard=e.discard===false&&e.rest===undefined&&e.logic==='any'&&
    e.filter===undefined&&Array.isArray(e.filters)&&e.filters.length>=2&&
    e.filters.every(f=>f?.field==='name')&&e.excludeRaid===undefined&&
    e.noHandDiscard===undefined&&e.groups===undefined&&e.whenTriggers===undefined;
   // 〈名前〉か［特徴］. One name and one trait, ANY, and no hand card.
   // A character compound that omits discard still puts a hand card outside.
   const nameOrTraitNoDiscard=e.discard===false&&e.rest===undefined&&e.logic==='any'&&
    e.filter===undefined&&Array.isArray(e.filters)&&e.filters.length===2&&
    e.filters.some(f=>f?.field==='name')&&e.filters.some(f=>f?.field==='trait')&&
    e.filters.every(isFilter)&&e.excludeRaid===undefined&&
    e.noHandDiscard===undefined&&e.groups===undefined&&e.whenTriggers===undefined;
   // フィールド or イベント, plus color and/or a printed energy ceiling.
   // A character filter is not this window. Combining discard:false with
   // noHandDiscard is not a second way to skip the hand card.
   const nonCharacterNoDiscard=e.discard===false&&e.rest===undefined&&e.logic==='all'&&
    e.filter===undefined&&Array.isArray(e.filters)&&e.filters.length>=2&&
    e.filters.length<=3&&e.filters.every(isFilter)&&
    e.filters.some(f=>f.field==='type'&&(f.value==='field'||f.value==='event'))&&
    e.filters.every(f=>f.field==='type'||f.field==='color'||
     f.field==='printedRequiredEnergyAtMost')&&
    e.excludeRaid===undefined&&e.noHandDiscard===undefined&&
    e.groups===undefined&&e.whenTriggers===undefined;
   // キャラカードで必要エナジーがN以下, and the print does not discard a hand card.
   // A character compound that omits discard:false still discards after an add.
   const characterEnergyNoDiscard=e.discard===false&&e.rest===undefined&&e.logic==='all'&&
    e.filter===undefined&&Array.isArray(e.filters)&&e.filters.length===2&&
    e.filters.every(isFilter)&&
    e.filters.some(f=>f.field==='type'&&f.value==='character')&&
    e.filters.some(f=>f.field==='printedRequiredEnergyAtMost')&&
    e.excludeRaid===undefined&&e.noHandDiscard===undefined&&
    e.groups===undefined&&e.whenTriggers===undefined;
   const unionNoDiscard=e.discard===false&&e.rest===undefined&&e.logic==='any'&&
    traitOrTwoNames(e.filters)&&e.whenTriggers===undefined;
   const keptNoDiscard=unionNoDiscard||namesNoDiscard||nonCharacterNoDiscard||nameOrTraitNoDiscard||characterEnergyNoDiscard;
   const compound=e.filter===undefined&&Array.isArray(e.filters)&&
    e.filters.length>=2&&e.filters.length<=5&&e.filters.every(isFilter)&&
    new Set(e.filters.map(f=>f.field+':'+f.value)).size===e.filters.length&&
    ['any','all'].includes(e.logic)&&(e.rest===undefined||restOutside)&&trigOk&&
    (e.discard===undefined||keptNoDiscard)&&e.excludeRaid===undefined&&
    e.noHandDiscard===undefined&&e.groups===undefined&&
    Object.keys(e).every(k=>['op','count','filters','logic',...restKey,
     ...(trig?['whenTriggers']:[]),...(keptNoDiscard?['discard']:[])].includes(k));
   const groupOk=g=>g&&typeof g==='object'&&!Array.isArray(g)&&
    g.logic==='all'&&Array.isArray(g.filters)&&g.filters.length>=1&&
    g.filters.length<=3&&g.filters.every(isFilter)&&
    new Set(g.filters.map(f=>f.field+':'+f.value)).size===g.filters.length&&
    Object.keys(g).length===2&&Object.keys(g).every(k=>k==='logic'||k==='filters');
   const groupSig=g=>g.filters.map(f=>f.field+':'+f.value).sort().join('&');
   // privateLook is 見て: the window stays hidden. 公開 applies only to the
   // card actually added to hand. It is closed to a grouped outside remainder.
   const privateLook=e.privateLook===true&&restOutside&&Array.isArray(e.groups);
   const grouped=e.filter===undefined&&e.filters===undefined&&e.logic===undefined&&
    e.excludeRaid===undefined&&e.discard===undefined&&e.whenTriggers===undefined&&
    Array.isArray(e.groups)&&e.groups.length>=2&&
    e.groups.length<=4&&e.groups.every(groupOk)&&
    new Set(e.groups.map(groupSig)).size===e.groups.length&&
    (e.rest===undefined||restOutside)&&
    (e.privateLook===undefined||privateLook)&&
    Object.keys(e).every(k=>['op','count','groups',...restKey,...(privateLook?['privateLook']:[])].includes(k));
   // Production windows reach 7. A rested compound or grouped window stays at 5.
   const singleOk=single&&integer(e.count,1)&&e.count<=7;
   const compoundOk=compound&&integer(e.count,1)&&e.count<=(e.rest===undefined?7:5);
   const groupedNoDiscard=e.discard===false&&e.rest===undefined&&e.privateLook===undefined&&
    e.filter===undefined&&e.filters===undefined&&e.logic===undefined&&
    e.excludeRaid===undefined&&e.whenTriggers===undefined&&
    Array.isArray(e.groups)&&e.groups.length>=2&&e.groups.length<=4&&
    e.groups.every(groupOk)&&new Set(e.groups.map(groupSig)).size===e.groups.length&&
    Object.keys(e).every(k=>['op','count','groups','discard'].includes(k));
   // 【レイド】を持ち、名前に「イサム」か「ガルド」. Seven cards, no hand discard.
   // This does not raise the older grouped window of five.
   const raidNameLook=e.count===7&&e.discard===false&&e.rest===undefined&&
    e.privateLook===undefined&&e.filter===undefined&&e.filters===undefined&&
    e.logic===undefined&&e.excludeRaid===undefined&&e.whenTriggers===undefined&&
    Array.isArray(e.groups)&&e.groups.length===2&&e.groups.every(groupOk)&&
    e.groups.every(g=>g.filters.length===3&&
     g.filters.some(f=>f.field==='hasRaidKeyword'&&f.value===true)&&
     g.filters.some(f=>f.field==='nameIncludes')&&
     g.filters.some(f=>f.field==='type'&&f.value==='character'))&&
    new Set(e.groups.map(groupSig)).size===e.groups.length&&
    Object.keys(e).every(k=>['op','count','groups','discard'].includes(k));
   const groupedOk=(grouped||groupedNoDiscard||raidNameLook)&&integer(e.count,1)&&
    e.count<=(raidNameLook?7:5);
   if(!(singleOk||compoundOk||groupedOk))
    throw Error(path+'['+i+'] invalid top-N filtered bottom/discard profile');
  }
  if(e.op==='searchTopTraitOrEventAp'){
   const named=typeof e.characterOrName==='string'&&e.characterOrName.trim()===e.characterOrName&&
    e.characterOrName.length>0&&e.characterOrName.length<=80&&
    [e.trait,e.alsoTrait].every(t=>typeof t==='string'&&t.trim()===t&&t.length>0&&t.length<=80)&&
    e.trait!==e.alsoTrait&&Object.keys(e).length===5;
   const event=e.trait==='王選候補者'&&Object.keys(e).length===3;
   if(e.count!==5||!(named||event))throw Error(path+'['+i+'] invalid trait or event search with AP recovery');
  }
  if(e.op==='searchTopAnyReadyAp'&&(
   e.count!==5||e.name!=='フェイリス・ニャンニャン'||e.type!=='field'||
   Object.keys(e).length!==4||
   Object.keys(e).some(k=>!['op','count','name','type'].includes(k))))
   throw Error(path+'['+i+'] unsupported any-card top search with AP recovery');
  if(e.op==='lookTopDeployAffordable'&&(
   e.count!==4||e.trait!=='ALO'||e.ap!==1||e.line!=='front'||e.ready!==true||
   Object.keys(e).length!==6||
   Object.keys(e).some(k=>!['op','count','trait','ap','line','ready'].includes(k))))
   throw Error(path+'['+i+'] invalid affordable top deployment');
  if(e.op==='lookTopTakeOneReadyIf'&&(
   e.count!==5||e.trait!=='歌'||typeof e.excludeName!=='string'||!e.excludeName.trim()||
   e.excludeName.length>80||typeof e.orName!=='string'||!e.orName.trim()||
   e.orName.length>80||Object.keys(e).length!==5||
   Object.keys(e).some(k=>!['op','count','trait','excludeName','orName'].includes(k))))
   throw Error(path+'['+i+'] invalid conditional ready after a mandatory take');
  if(e.op==='restGenEnergySwap'&&(
   e.maxGen!==1||(e.lockLifeAtMost!==undefined&&e.lockLifeAtMost!==4)||
   Object.keys(e).length!==(e.lockLifeAtMost===undefined?2:3)||
   Object.keys(e).some(k=>!['op','maxGen','lockLifeAtMost'].includes(k))))
   throw Error(path+'['+i+'] invalid generated-energy rest and swap');
  if(e.op==='retireOppFieldGenAtMost'&&(
   e.maxGen!==1||Object.keys(e).length!==2||
   Object.keys(e).some(k=>!['op','maxGen'].includes(k))))
   throw Error(path+'['+i+'] invalid low generated-energy field retirement');
  if(e.op==='frontTraitImpactRaidToLife'&&(
   e.trait!=='女神'||e.lifeAtMost!==4||Object.keys(e).length!==3||
   Object.keys(e).some(k=>!['op','trait','lifeAtMost'].includes(k))))
   throw Error(path+'['+i+'] invalid goddess raid-life impact');
  if(e.op==='lookTopNameOrLowEnergy'&&(
   e.count!==5||e.name!=='クリスタライト・インゴット'||e.maxEnergy!==3||
   !Array.isArray(e.names)||e.names.length!==2||e.names[0]!=='キリト'||e.names[1]!=='リズベット'||
   Object.keys(e).length!==5||
   Object.keys(e).some(k=>!['op','count','name','names','maxEnergy'].includes(k))))
   throw Error(path+'['+i+'] invalid ingot or low-energy look');
  if(e.op==='bottomThenRetireFront'&&(
   e.count!==5||e.bp!==2000||e.raisedBp!==5000||Object.keys(e).length!==4||
   Object.keys(e).some(k=>!['op','count','bp','raisedBp'].includes(k))))
   throw Error(path+'['+i+'] invalid bottom-five retire ceiling');
  if(e.op==='deployOutsideColorTraitRest'){
   const traited=typeof e.trait==='string'&&!!e.trait.trim()&&e.trait.length<=80;
   if(!['blue','green','red','yellow','purple'].includes(e.color)||
    !(traited||e.trait===undefined)||
    !integer(e.maxEnergy)||e.maxEnergy>30||e.ready!==false||e.optional!==true||
    Object.keys(e).length!==(traited?6:5)||
    Object.keys(e).some(k=>!['op','color',...(traited?['trait']:[]),'maxEnergy','ready','optional'].includes(k)))
    throw Error(path+'['+i+'] invalid colored trait outside REST entry');
  }
  if(e.op==='mayRemoveOutsideDiscardGrantDouble'&&(
   typeof e.name!=='string'||!e.name.trim()||e.name.length>80||
   typeof e.targetName!=='string'||!e.targetName.trim()||e.targetName.length>80||
   typeof e.targetTrait!=='string'||!e.targetTrait.trim()||e.targetTrait.length>80||
   Object.keys(e).length!==4||
   Object.keys(e).some(k=>!['op','name','targetName','targetTrait'].includes(k))))
   throw Error(path+'['+i+'] invalid outside removal double-attack grant');
  if(e.op==='attackWinLookBuff'&&(
   e.count!==2||e.bp!==1000||Object.keys(e).length!==3||
   Object.keys(e).some(k=>!['op','count','bp'].includes(k))))
   throw Error(path+'['+i+'] invalid battle-win look and buff');
  if(e.op==='resolveFrontNamedAttackEndSwap'&&(
   typeof e.name!=='string'||!e.name.trim()||Object.keys(e).length!==2))
   throw Error(path+'['+i+'] invalid front attack-end named swap');
  if(e.op==='grantNamedTraitDouble'&&(
   typeof e.name!=='string'||!e.name.trim()||typeof e.trait!=='string'||!e.trait.trim()||
   Object.keys(e).length!==3||
   Object.keys(e).some(k=>!['op','name','trait'].includes(k))))
   throw Error(path+'['+i+'] invalid named trait double attack');
  if(e.op==='buffOwnCharactersAll'&&(
   e.bp!==1000||(e.zone!==undefined&&e.zone!=='front')||
   Object.keys(e).length!==(e.zone==='front'?3:2)||
   Object.keys(e).some(k=>!['op','bp',...(e.zone==='front'?['zone']:[])].includes(k))))
   throw Error(path+'['+i+'] unsupported all-character turn buff');
  if(e.op==='grantPrintedApImpact'&&(
   e.ap!==1||e.amount!==1||e.optional!==true||Object.keys(e).length!==4||
   Object.keys(e).some(k=>!['op','ap','amount','optional'].includes(k))))
   throw Error(path+'['+i+'] unsupported printed-AP impact grant');
  if(e.op==='mayMoveSelfToFront'&&(
   (e.fullLine!==undefined&&e.fullLine!==true)||
   Object.keys(e).length!==(e.fullLine===true?2:1)||
   Object.keys(e).some(k=>!['op','fullLine'].includes(k))))
   throw Error(path+'['+i+'] unsupported attack-end self move');
  if(e.op==='grantSelfFrontEnergyUntilNextOwnStart'&&Object.keys(e).length!==1)
   throw Error(path+'['+i+'] unsupported front energy grant');
  if(e.op==='retireOwnFieldThenDifferent'&&(
   e.color!=='green'||Object.keys(e).length!==2||
   Object.keys(e).some(k=>!['op','color'].includes(k))))
   throw Error(path+'['+i+'] unsupported different-name field entry');
  if(e.op==='retireOppFrontAtLeastBp'){
   const plain=e.bp===4500&&Object.keys(e).length===2&&
    Object.keys(e).every(k=>['op','bp'].includes(k));
   const paid=e.bp===4500&&e.optional===true&&Object.keys(e).length===3&&
    Object.keys(e).every(k=>['op','bp','optional'].includes(k));
   if(!(plain||paid))throw Error(path+'['+i+'] unsupported minimum front retirement');
  }
  if(e.op==='retireOppFrontAtMostBp'&&(
   e.bp!==5000||Object.keys(e).length!==2||
   Object.keys(e).some(k=>!['op','bp'].includes(k))))
   throw Error(path+'['+i+'] unsupported maximum front retirement');
  if(e.op==='retireOppFrontScaledBp'&&(
   e.base!==1000||e.step!==1000||e.name!=='ナツキ・スバル'||e.color!=='blue'||
   e.energy!==0||e.optional!==true||Object.keys(e).length!==7||
   Object.keys(e).some(k=>!['op','base','step','name','color','energy','optional'].includes(k))))
   throw Error(path+'['+i+'] unsupported scaled front retirement');
  if(e.op==='grantHandCharacterBpMay'&&(
   e.amount!==1000||Object.keys(e).length!==2||
   Object.keys(e).some(k=>!['op','amount'].includes(k))))
   throw Error(path+'['+i+'] unsupported hand character BP option');
  if(e.op==='discountNextNamedHandEnergy'&&(
   e.name!=='エミリア'||e.color!=='purple'||e.amount!==1||
   Object.keys(e).length!==4||
   Object.keys(e).some(k=>!['op','name','color','amount'].includes(k))))
   throw Error(path+'['+i+'] unsupported next named hand energy');
  if(e.op==='searchTopExceptNameBottom'){
   if(!path.endsWith('.mainAbility.then')||e.count!==4||e.max!==2||e.rest!=='bottom'||
    typeof e.excludeName!=='string'||!e.excludeName.trim()||
    e.excludeName!==e.excludeName.trim()||e.excludeName.length>80||
    Object.keys(e).length!==5||
    Object.keys(e).some(k=>!['op','count','max','rest','excludeName'].includes(k)))
    throw Error(path+'['+i+'] invalid excluded-name top window');
  }
  if(e.op==='searchTopUpToTwoBottom'){
   const valid=f=>f&&typeof f==='object'&&!Array.isArray(f)&&Object.keys(f).length===2&&
    ['name','trait','color','type','printedRequiredEnergyAtMost','printedRequiredEnergyAtLeast','printedApAtLeast','traitlessCharacterOrField'].includes(f.field)&&
    (f.field==='traitlessCharacterOrField'?f.value===true:
      f.field==='printedRequiredEnergyAtMost'||f.field==='printedRequiredEnergyAtLeast'?integer(f.value)&&f.value<=30:
      f.field==='printedApAtLeast'?integer(f.value,1)&&f.value<=3:
     typeof f.value==='string'&&!!f.value.trim()&&f.value.length<=80&&
      (f.field!=='type'||V2_CARD_TYPES.includes(f.value)));
   const distinct=e.distinctNames===true&&e.max===3&&e.count===5&&e.logic==='all'&&
    e.skipSelfIfAdded===undefined&&e.rest==='bottom'&&
    Array.isArray(e.filters)&&e.filters.length===1&&e.filters[0]?.field==='trait';
   if(!integer(e.count,1)||e.count>5||!(distinct||[1,2].includes(e.max))||e.rest!=='bottom'||
    !Array.isArray(e.filters)||e.filters.length<1||e.filters.length>3||
    !e.filters.every(valid)||new Set(e.filters.map(f=>f.field+':'+f.value)).size!==e.filters.length||
    !['any','all'].includes(e.logic)||
    (e.skipSelfIfAdded!==undefined&&e.skipSelfIfAdded!==true)||
    (e.distinctNames!==undefined&&!distinct)||
    Object.keys(e).length!==6+Number(e.skipSelfIfAdded===true)+Number(distinct)||
    Object.keys(e).some(k=>!['op','count','max','rest','filters','logic','skipSelfIfAdded','distinctNames'].includes(k)))
    throw Error(path+'['+i+'] invalid TOP-N two-card hand search');
  }
  if(e.op==='lookTopHandOutsideBottom'&&(
   e.count!==5||Object.keys(e).length!==2||
   Object.keys(e).some(k=>!['op','count'].includes(k))
  ))throw Error(path+'['+i+'] invalid look-hand-outside-bottom window');
  if(e.op==='drawDiscardIfFieldAny'){
   const text=v=>typeof v==='string'&&!!v.trim()&&v.length<=80;
   if(!integer(e.count,1)||e.count>5||!integer(e.discardCount,1)||e.discardCount>5||
    !integer(e.min,1)||e.min>8||e.excludeSelf!==true||
    !Array.isArray(e.traits)||e.traits.length<1||e.traits.length>4||
    !e.traits.every(text)||new Set(e.traits).size!==e.traits.length||
    !Array.isArray(e.names)||e.names.length<1||e.names.length>4||
    !e.names.every(text)||new Set(e.names).size!==e.names.length||
    Object.keys(e).length!==7||
    Object.keys(e).some(k=>!['op','count','discardCount','min','excludeSelf','traits','names'].includes(k)))
    throw Error(path+'['+i+'] invalid field-any draw/discard');
  }
  if(e.op==='retireOwnMissingTraitThen'){
   if(typeof e.trait!=='string'||!e.trait.trim()||e.trait.length>80||
    !Array.isArray(e.then)||e.then.length!==1||
    Object.keys(e).length!==3||
    Object.keys(e).some(k=>!['op','trait','then'].includes(k)))
    throw Error(path+'['+i+'] invalid missing-trait retirement');
   verifyProgram(e.then,path+'['+i+'].then');
  }
  if(e.op==='deployOutsideColorTraitActive'&&(
   !['yellow','green','blue','purple','red'].includes(e.color)||
   typeof e.trait!=='string'||!e.trait.trim()||e.trait.length>80||
   Object.keys(e).length!==3||
   Object.keys(e).some(k=>!['op','color','trait'].includes(k))
  ))throw Error(path+'['+i+'] invalid color-trait ACTIVE deployment');
  if(e.op==='deployOwnHandRest'){
   const gated=e.when!==undefined;
   const named=Array.isArray(e.names);
   if(gated)assertLiveCondition(e.when,path+'['+i+'].when');
   if(e.traitless!==undefined&&e.traitless!==true)
    throw Error(path+'['+i+'] invalid traitless hand REST flag');
   const headGate=!gated||(e.when.kind==='ownNameExists'&&e.when.zone==='field'&&e.when.turn==='any'&&e.max===1);
   if(named&&(!e.names.length||e.names.length>6||new Set(e.names).size!==e.names.length||
    e.names.some(n=>typeof n!=='string'||!n.trim()||n.length>80)||e.max!==1))
    throw Error(path+'['+i+'] invalid named hand REST');
   const shared=!['character','field'].includes(e.type)||!['blue','yellow','green','purple','red'].includes(e.color)||
    !integer(e.energy)||e.energy>30||!integer(e.ap,1)||e.ap>3||
    !integer(e.max,1)||e.max>4;
   const headShape=!named&&e.traitless===undefined&&headGate&&
    Object.keys(e).length===(gated?7:6)&&
    Object.keys(e).every(k=>['op','type','color','energy','ap','max',...(gated?['when']:[])].includes(k));
   const v2Shape=!named&&Object.keys(e).length===6+Number(gated)+Number(e.traitless===true)&&
    Object.keys(e).every(k=>['op','type','color','energy','ap','max','when','traitless'].includes(k));
   const namedShape=named&&e.traitless===undefined&&headGate&&
    Object.keys(e).length===(gated?7:6)+1&&
    Object.keys(e).every(k=>['op','type','color','energy','ap','max',...(gated?['when']:[]),'names'].includes(k));
   // Front only, with a printed trait and a higher energy cap once the
   // remaining hand meets a count. The cap is chosen when the effect resolves.
   const handCap=e.energyIfHand;
   const frontTrait=!named&&!gated&&e.traitless===undefined&&e.line==='front'&&
    typeof e.trait==='string'&&!!e.trait.trim()&&e.trait.length<=80&&
    handCap&&typeof handCap==='object'&&!Array.isArray(handCap)&&
    handCap.min===5&&integer(handCap.energy,1)&&handCap.energy<=30&&
    integer(e.energy,1)&&e.energy<handCap.energy&&
    Object.keys(handCap).length===2&&
    Object.keys(handCap).every(k=>['min','energy'].includes(k))&&
    Object.keys(e).length===9&&
    Object.keys(e).every(k=>['op','type','color','energy','ap','max','trait','line','energyIfHand'].includes(k));
   // Printed trait and a maximum required energy, on either line.
   // 「自分の場」 is not forced onto the front line.
   const traitAny=!named&&!gated&&e.traitless===undefined&&e.line===undefined&&
    e.energyIfHand===undefined&&typeof e.trait==='string'&&!!e.trait.trim()&&
    e.trait.length<=80&&e.trait===e.trait.trim()&&
    Object.keys(e).length===7&&
    Object.keys(e).every(k=>['op','type','color','energy','ap','max','trait'].includes(k));
   // Color, printed energy cap and trait, with AP omitted when the print
   // does not name a consumption AP. line:'front' keeps the energy line closed.
   // sourceLine is where THIS card must be. line is the summoned card's
   // destination. Omitting sourceLine keeps every older hand REST profile.
   const sourceLine=e.sourceLine==='front'||e.sourceLine==='energy';
   const traitRest=!named&&!gated&&e.traitless===undefined&&e.energyIfHand===undefined&&
    (e.line===undefined||e.line==='front')&&(e.sourceLine===undefined||sourceLine)&&e.ap===null&&
    typeof e.trait==='string'&&!!e.trait.trim()&&e.trait.length<=80&&e.trait===e.trait.trim()&&
    Object.keys(e).length===(e.line===undefined?7:8)+(e.sourceLine===undefined?0:1)&&
    Object.keys(e).every(k=>['op','type','color','energy','ap','max','trait',
     ...(e.line===undefined?[]:['line']),...(e.sourceLine===undefined?[]:['sourceLine'])].includes(k));
   const activeIf=e.thenActiveIf;
   const energyRest=!named&&!gated&&e.traitless===undefined&&e.line===undefined&&
    e.trait===undefined&&e.energyIfHand===undefined&&e.ap===null&&e.name===undefined&&
    e.type==='character'&&['blue','yellow','green','purple','red'].includes(e.color)&&
    integer(e.energy)&&e.energy<=30&&e.max===1&&
    Object.keys(e).length===6&&
    Object.keys(e).every(k=>['op','type','color','energy','ap','max'].includes(k));
   const namedRest=!named&&e.traitless===undefined&&e.trait===undefined&&e.energyIfHand===undefined&&
    e.ap===null&&e.type==='character'&&['blue','yellow','green','purple','red'].includes(e.color)&&
    typeof e.name==='string'&&!!e.name.trim()&&e.name.length<=80&&e.name===e.name.trim()&&
    integer(e.energy)&&e.energy<=30&&e.max===1&&
    (e.line===undefined||e.line==='front')&&
    (!gated||(e.when?.kind==='controllerTurn'&&e.when.turn==='own'&&Object.keys(e.when).length===2))&&
    Object.keys(e).length===7+(e.line==='front'?1:0)+(gated?1:0)&&
    Object.keys(e).every(k=>['op','type','color','energy','ap','max','name',
     ...(e.line==='front'?['line']:[]),...(gated?['when']:[])].includes(k));
   const eitherType=!named&&!gated&&Array.isArray(e.types)&&e.types.length===2&&
    e.types[0]==='character'&&e.types[1]==='field'&&e.type===undefined&&e.ap===undefined&&
    e.color==='blue'&&integer(e.energy)&&e.energy<=30&&e.max===1&&e.optional===true&&
    Object.keys(e).length===6&&
    Object.keys(e).every(k=>['op','types','color','energy','max','optional'].includes(k));
   const openGreen=!named&&!gated&&e.trait===null&&e.energy===undefined&&e.ap===undefined&&
    e.type==='character'&&e.color==='green'&&e.max===1&&e.optional===true&&
    activeIf&&typeof activeIf==='object'&&!Array.isArray(activeIf)&&
    typeof activeIf.name==='string'&&!!activeIf.name.trim()&&activeIf.name.length<=80&&
    activeIf.oppFrontAtLeast===3&&Object.keys(activeIf).length===2&&
    Object.keys(activeIf).every(k=>k==='name'||k==='oppFrontAtLeast')&&
    Object.keys(e).length===7&&
    Object.keys(e).every(k=>['op','type','color','max','optional','trait','thenActiveIf'].includes(k));
   if((shared&&!traitRest&&!openGreen&&!energyRest&&!namedRest&&!eitherType)||!(headShape||v2Shape||namedShape||frontTrait||traitAny||traitRest||openGreen||energyRest||namedRest||eitherType))
    throw Error(path+'['+i+'] invalid hand REST entry');
  }
  if(e.op==='deployOwnHandSpecial'){
    // A null maxEnergy means NO printed energy cap.
    // A null color means the print does not name a color.
    // names plus raiseWhenOnlyNames is the printed replacement: the energy
    // ceiling rises only while every own field character is one of those names.
    const pair=Array.isArray(e.names);
    const namesOk=pair&&e.names.length===2&&new Set(e.names).size===2&&
     e.names.every(n=>typeof n==='string'&&!!n.trim()&&n.length<=80);
    const raised=pair&&e.type==='character'&&
     ['blue','yellow','green','purple','red'].includes(e.color)&&
     e.ap===1&&e.trait===null&&integer(e.maxEnergy)&&e.maxEnergy<=30&&
     integer(e.raiseWhenOnlyNames,1)&&e.raiseWhenOnlyNames>e.maxEnergy&&
     e.raiseWhenOnlyNames<=30&&e.ready===false&&e.max===1&&e.protectionScope===null&&
     e.name===undefined&&namesOk&&Object.keys(e).length===11&&
     Object.keys(e).every(k=>['op','type','color','ap','trait','maxEnergy','ready','max',
      'protectionScope','names','raiseWhenOnlyNames'].includes(k));
    const classic=!pair&&e.raiseWhenOnlyNames===undefined&&(
     !['character','field'].includes(e.type)||
     !(e.color===null||['blue','yellow','green','purple','red'].includes(e.color))||
     !integer(e.ap,1)||e.ap>3||!integer(e.max,1)||e.max>4||
     !(e.trait===null||typeof e.trait==='string'&&!!e.trait.trim()&&e.trait.length<=80)||
     !(e.maxEnergy===null||integer(e.maxEnergy)&&e.maxEnergy<=30)||
     typeof e.ready!=='boolean'||
     !(e.protectionScope===null||['any','character','trigger'].includes(e.protectionScope))||
     (e.protectionScope!==null&&(e.type!=='character'||e.max!==1))||
     (e.name!==undefined&&(typeof e.name!=='string'||!e.name.trim()||e.name.length>80))||
     Object.keys(e).length!==(e.name===undefined?9:10)||
     Object.keys(e).some(k=>!['op','type','color','ap','trait','maxEnergy','ready','max','protectionScope','name'].includes(k)));
    if(pair?!raised:classic||e.raiseWhenOnlyNames!==undefined)
     throw Error(path+'['+i+'] invalid special hand entry');
   }
  if(e.op==='deployOwnHandNamedRest'&&(
   e.color!=='yellow'||e.maxEnergy!==3||e.ap!==1||e.max!==1||e.optional!==true||
   !Array.isArray(e.names)||e.names.length!==2||e.names[0]!=='ラム'||e.names[1]!=='レム'||
   Object.keys(e).length!==7||
   Object.keys(e).some(k=>!['op','color','maxEnergy','ap','names','max','optional'].includes(k))))
   throw Error(path+'['+i+'] unsupported named hand REST');
   if(e.op==='deployOwnHandRestOrRaid'){
    const namesOk=e.names===null||(Array.isArray(e.names)&&e.names.length>=1&&
     e.names.length<=6&&new Set(e.names).size===e.names.length&&
     e.names.every(n=>typeof n==='string'&&!!n.trim()&&n.length<=80));
    const printedBp=e.maxPrintedBp===3500&&e.maxEnergy===null;
    const handExtras=Number(e.requireAffordableEnergy===true)+
     Number(e.trait!==undefined)+Number(e.energyPenalty!==undefined)+Number(printedBp);
    const openCost=e.color===null&&e.maxEnergy===null;
    const namedOpen=openCost&&e.requireAffordableEnergy===true&&
     (typeof e.trait==='string'||Array.isArray(e.names));
    if(e.type!=='character'||
     (openCost?!namedOpen:
      printedBp?!['blue','yellow','green','purple','red'].includes(e.color):
      !['blue','yellow','green','purple','red'].includes(e.color)||
      !integer(e.maxEnergy)||e.maxEnergy>30)||
     !integer(e.ap,1)||e.ap>3||
     !integer(e.max,1)||e.max>4||(e.optional!==true&&e.optional!==false)||!namesOk||
     (e.requireAffordableEnergy!==undefined&&e.requireAffordableEnergy!==true)||
     (e.trait!==undefined&&(typeof e.trait!=='string'||!e.trait.trim()||e.trait.length>80))||
     (e.energyPenalty!==undefined&&e.energyPenalty!==1000)||
     Object.keys(e).length!==8+handExtras||
     Object.keys(e).some(k=>!['op','type','color','maxEnergy','ap','max','optional','names','requireAffordableEnergy','trait','energyPenalty','maxPrintedBp'].includes(k)))
     throw Error(path+'['+i+'] invalid hand REST or Raid entry');
   }
   if(e.op==='raidOwnHandNamed'){
    const namesOk=Array.isArray(e.names)&&e.names.length>=1&&e.names.length<=2&&
     new Set(e.names).size===e.names.length&&
     e.names.every(n=>typeof n==='string'&&!!n.trim()&&n.length<=80);
    // レイドさせる only. REST entry is a different printed sentence.
    if(e.optional!==true||e.max!==1||e.requireAffordableEnergy!==true||!namesOk||
     Object.keys(e).length!==5||
     Object.keys(e).some(k=>!['op','optional','max','names','requireAffordableEnergy'].includes(k)))
     throw Error(path+'['+i+'] invalid named hand raid');
   }
   if(e.op==='optionalPayApThen'){
    if(e.when!==undefined)assertLiveCondition(e.when,path+'['+i+'].when');
    const paidRetire=x=>x?.op==='retireOppFrontAtLeastBp'&&x.bp===4500&&x.optional===true;
    const attackOnce=e.oncePerAttackTurn===true;
    // 【ターン1】 on an attack payment is only the attack trigger. A nested
    // choose-one branch cannot spend that flag.
    if(attackOnce&&!path.endsWith('.onAttack'))
     throw Error(path+'['+i+'] attack AP payment is once per attack turn only');
    const firstOwn=e.firstOwnAttack===true;
    // このターンで最初の自分のキャラのアタック. This is the turn counter,
    // not oncePerAttackTurn on this physical card.
    if(firstOwn&&attackOnce)
     throw Error(path+'['+i+'] first own attack is not once per this card');
    if(firstOwn&&!path.endsWith('.onAttack'))
     throw Error(path+'['+i+'] first own attack is an attack trigger only');
    if((e.ownTurn!==undefined&&e.ownTurn!==true)||
     (e.oncePerAttackTurn!==undefined&&e.oncePerAttackTurn!==true)||
     (e.firstOwnAttack!==undefined&&e.firstOwnAttack!==true)||
     e.ap!==1||e.optional!==true||!Array.isArray(e.then)||
     e.then.length<1||e.then.length>3||
     Object.keys(e).length!==4+Number(e.when!==undefined)+Number(e.ownTurn===true)+Number(attackOnce)+Number(firstOwn)||
     Object.keys(e).some(k=>!['op','ap','optional','then','when','ownTurn','oncePerAttackTurn','firstOwnAttack'].includes(k))||
     e.then.some(x=>!['draw','deployOwnHandRestOrRaid','raidOwnHandNamed','deployOutsideNameRest','revealTopHandOrAffordableNamed','chooseOne','bounceOppFrontOneUnderBp','bottomThenRetireFront','recoverOutsideFiltered','grantSelfImpactThisTurn','silencePrintedSelf','retireOppFrontOneUnderBp','retireOppFieldUpTo','activeOwnExceptName','inspectTopDistinctTraitAndName'].includes(x?.op)&&
      !paidRetire(x)))
     throw Error(path+'['+i+'] invalid optional AP payment');
    verifyProgram(e.then,path+'['+i+'].then');
   }
   if(e.op==='revealTopHandOrAffordableNamed'){
    const namesOk=Array.isArray(e.names)&&e.names.length>=1&&e.names.length<=2&&
     new Set(e.names).size===e.names.length&&
     e.names.every(n=>typeof n==='string'&&!!n.trim()&&n.length<=80);
    if(!namesOk||Object.keys(e).length!==2||
     Object.keys(e).some(k=>!['op','names'].includes(k)))
     throw Error(path+'['+i+'] invalid affordable named reveal');
   }
   if(e.op==='drawThenPlaceHand'&&Object.keys(e).some(k=>k!=='op'))
    throw Error(path+'['+i+'] invalid draw then hand placement');
   if(e.op==='optionalHandOutsideActiveIf'&&(
    typeof e.name!=='string'||!e.name.trim()||e.name.length>80||
    !integer(e.minEvents,1)||e.minEvents>20||Object.keys(e).length!==3||
    Object.keys(e).some(k=>!['op','name','minEvents'].includes(k))))
    throw Error(path+'['+i+'] invalid optional hand outside active');
   if(e.op==='buffNamedImpactDuration'&&(
    typeof e.name!=='string'||!e.name.trim()||e.name.length>80||
    !integer(e.bp,1)||e.bp>5000||e.impact!==1||e.optional!==true||
    !integer(e.otherOutsideEvents,1)||e.otherOutsideEvents>20||
    Object.keys(e).length!==6||
    Object.keys(e).some(k=>!['op','name','bp','impact','optional','otherOutsideEvents'].includes(k))))
    throw Error(path+'['+i+'] invalid named impact duration');
   if(e.op==='takeTopHandRestOutside'){
    const plain=e.count===2&&Object.keys(e).length===2&&
     Object.keys(e).every(k=>k==='op'||k==='count');
    const upToSelf=e.count===2&&e.upTo===1&&e.whenHost==='self'&&
     Object.keys(e).length===4&&
     Object.keys(e).every(k=>['op','count','upTo','whenHost'].includes(k));
    if(!plain&&!upToSelf)throw Error(path+'['+i+'] invalid top take then outside');
   }
   if(e.op==='buffEitherField'&&(
    !integer(e.bp,1)||e.bp>5000||e.optional!==true||
    Object.keys(e).length!==3||
    Object.keys(e).some(k=>!['op','bp','optional'].includes(k))))
    throw Error(path+'['+i+'] invalid either-field BP choice');
   if(e.op==='revealHandBottomOutsideCharacter'&&(
    e.optional!==true||e.ap!==1||
    !['blue','yellow','green','purple','red'].includes(e.color)||
    typeof e.excludeName!=='string'||!e.excludeName.trim()||e.excludeName.length>80||
    Object.keys(e).length!==5||
    Object.keys(e).some(k=>!['op','optional','excludeName','color','ap'].includes(k))))
    throw Error(path+'['+i+'] invalid reveal then outside character');
   if(e.op==='impactIfEveryOwnTraitless'&&Object.keys(e).some(k=>k!=='op'))
    throw Error(path+'['+i+'] invalid traitless impact');
   if(e.op==='deployOutsidePrintedActive'&&(
    e.name!=='ナツキ・スバル'||e.color!=='blue'||e.energy!==0||e.optional!==true||
    Object.keys(e).length!==5||
    Object.keys(e).some(k=>!['op','name','color','energy','optional'].includes(k))))
    throw Error(path+'['+i+'] unsupported exact outside ACTIVE');
   if(e.op==='bounceThenAffordableSubaru'&&(
    e.name!=='ナツキ・スバル'||e.color!=='blue'||e.ap!==1||
    Object.keys(e).length!==4||
    Object.keys(e).some(k=>!['op','name','color','ap'].includes(k))))
    throw Error(path+'['+i+'] invalid bounce then affordable Subaru');
   if(e.op==='grantBounceInstead'&&(
    e.name!=='ナツキ・スバル'||e.optional!==true||Object.keys(e).length!==3||
    Object.keys(e).some(k=>!['op','name','optional'].includes(k))))
    throw Error(path+'['+i+'] invalid bounce-instead grant');
   if(e.op==='removeOppFieldOne'&&Object.keys(e).some(k=>k!=='op'))
    throw Error(path+'['+i+'] invalid opponent field removal');
   if(e.op==='handOutsideReenterFaceDown'&&(
    e.name!=='エミリア'||Object.keys(e).length!==2||
    Object.keys(e).some(k=>!['op','name'].includes(k))))
    throw Error(path+'['+i+'] invalid facedown reenter');
   if(e.op==='chooseOne'){
   const nameLocked=e.nameLock!==undefined;
   const emptyOk=e.emptyOk===true;
   const cardLocked=e.cardLock===true;
   const chooseExtra=(e.entry!==undefined?1:0)+(e.ownTurnOnly!==undefined?1:0)+
    Number(nameLocked)+Number(emptyOk)+Number(cardLocked);
   if(typeof e.optional!=='boolean'||!Array.isArray(e.options)||
    (e.options.length<2||e.options.length>3)||
    Object.keys(e).length!==3+chooseExtra||
    (e.entry!==undefined&&e.entry!=='ownEffect')||
    (e.ownTurnOnly!==undefined&&e.ownTurnOnly!==true)||
    (e.emptyOk!==undefined&&e.emptyOk!==true)||
    (e.cardLock!==undefined&&e.cardLock!==true)||
    (nameLocked&&(typeof e.nameLock!=='string'||!e.nameLock.trim()||e.nameLock.length>80))||
    Object.keys(e).some(k=>!['op','optional','options','entry','ownTurnOnly','nameLock','emptyOk','cardLock'].includes(k)))
    throw Error(path+'['+i+'] invalid choose-one options');
   const seen=new Set();
   for(const o of e.options){
    if(!o||typeof o!=='object'||Array.isArray(o)||
     typeof o.id!=='string'||!(/^[a-zA-Z][a-zA-Z0-9]{0,32}$/).test(o.id)||
     seen.has(o.id)||typeof o.label!=='string'||!o.label.trim()||
     o.label.length>64||!['any','own','opponent'].includes(o.turn)||
     !Array.isArray(o.then)||o.then.length<1||o.then.length>3||
     (o.entry!==undefined&&o.entry!=='ownEffect')||
     (o.line!==undefined&&o.line!=='front')||
     (o.when!==undefined&&(!o.when||typeof o.when!=='object'||Array.isArray(o.when)))||
     Object.keys(o).some(k=>!['id','label','turn','then','entry','line','when'].includes(k))||
     Object.keys(o).length!==4+Number(o.entry!==undefined)+Number(o.line!==undefined)+Number(o.when!==undefined)||
     o.then.some(x=>!['draw','drawDiscard','buffOwnField','buffOwnCurrentBp',
      'recoverOutsideOne','recoverOutsideTraitlessUnderEnergy','buffSelf',
       'inspectTopAnyOutside','retireOwnCharacterOne',
       'stripOppRaidTop','forbidAttackOppFrontOne','optionalOwnLifeToHandThenDraw','retireOppFrontOneUnderBp','restOppFrontUnderBp','discardGate','grantFrontEnergyOwnOtherFrontTrait','bounceOwnOtherUnderEnergy','bounceOppFrontOneUnderBp','nextEligibleHandPlayApDiscount','searchTopUpToTwoBottom','searchTopOneBottomDiscard','outsideToDeckTop','deployOwnHandRest','buffSelfUntilNextOwnStart','grantSelfAttackEndSwapThisTurn','oncePerTurnGate','deployOwnHandRestOrRaid','enemyBpDown','activeSelf','activeOwnOne','grantSelfImpactThisTurn','peekTopOne','grantOwnNameBlockAtLeast','optionalPayApThen','drawThenPlaceHand','discardOppHand','enemyFrontAllBpDown','deployOutsidePrintedActive','bounceThenAffordableSubaru','deployOutsideFiltered','retireOppFrontOne','recoverOutsideCharacterUnderEnergy','payApDiscardOutsideRaid','grantSelfSkipNextActive','grantOppFrontCannotBlockThisTurn','mayHandRestThenOppFrontRest','replayOnPlay','buffAnyCharacter','revealHandBottom','deployOutsidePrinted','searchTopDistinctBottomDiscard','buffOwnOthersFixed','recoverOutsideNameColor','grantSelfAttackDrawThisTurn','activeOwnOther','grantSelfBlockAtLeastUntilNextOwnStart','grantOtherFieldFrontEnergyThisTurn','drawIfOwnName','scheduleAttackStartAp','deployOutsideNamedRestRetireEnd','grantNamedLoseBattleReady','retireEqualFrontPair','restOppFrontMinBp','restOppFrontOne','optionalOwnRetireFrontDiscount','damagePlayer','activeApIfNameEntered','drawIfOppFrontBelowPrinted','buffNamedImpact','readyNameOrTrait','protectNameOrTrait','buffOwnOtherTraitUpTo','buffOwnNames','activeOwnNamed','drawDiscardIfFrontOpen','sniperRaidedStripSelf','grantSelfImpactIfNamedEvent','deployOutsideNameApRestOrRaid','grantNamedBuffSniper','grantNamedUnblockedOptionalDraw','grantFrontIncludesWinDraw','moveOppFrontToEnergy','grantOtherImpactThisTurn','maySwapOwnFrontEnergy','mayShiftOwnCharacter','mayRemoveOutsideDiscardGrantDouble','restGenEnergySwap','retireOppFieldGenAtMost','optionalRetireOwnTraitThen','activeNamedRestingFront','optionalRestNamedFrontThen','grantSelfColorEnergyThisTurn','grantNextBpWindow','grantSelfFirstAttackBlockAtLeast'].includes(x?.op)))
     throw Error(path+'['+i+'] invalid choose-one option');
    if(o.then.some(x=>x.op==='damagePlayer'&&(x.amount!==1||Object.keys(x).length!==2)))
     throw Error(path+'['+i+'] invalid choose-one option');
    if(o.then.some(x=>x.op==='restOppFrontOne'&&
     !(x.optional===true&&((x.skipNextActive===true&&Object.keys(x).length===3)||
      (x.skipNextActive===undefined&&Object.keys(x).length===2)))))
     throw Error(path+'['+i+'] invalid choose-one option');
    if(o.then.some(x=>x.op==='restOppFrontUnderBp'&&
     !(x.optional===true&&x.skipNextActive===true&&integer(x.bp,500)&&
      x.bp<=50000&&x.bp%500===0&&Object.keys(x).length===4)))
     throw Error(path+'['+i+'] invalid choose-one option');
    if(o.then.some(x=>x.op==='grantNextBpWindow'||x.op==='grantSelfFirstAttackBlockAtLeast')&&
     !path.includes('mainAbility'))
     throw Error(path+'['+i+'] BP window and first-attack block belong to a front main');
    if(o.then.some(x=>x.op==='grantNextBpWindow')&&!(
     typeof e.nameLock==='string'&&
     o.then.some(x=>x.op==='grantNextBpWindow'&&x.amount===500&&Object.keys(x).length===2)&&
     o.then.some(x=>x.op==='buffOwnField'&&x.bp===500&&x.optional===false&&
      x.excludeSelf===false&&x.filter?.field==='type'&&x.filter?.value==='character')))
     throw Error(path+'['+i+'] invalid chosen BP window');
    if(o.then.some(x=>x.op==='grantSelfFirstAttackBlockAtLeast')&&!(
     typeof e.nameLock==='string'&&o.then.length===1&&
     o.then[0].bp===4000&&Object.keys(o.then[0]).length===2))
     throw Error(path+'['+i+'] invalid first-attack block choice');
    if(o.when)assertLiveCondition(o.when,path+'['+i+'].when');
    seen.add(o.id);
    // Reuse established nested effect verification AND reject stray fields
    // for draw/discard/boost primitives at the new nested trust boundary.
    for(const x of o.then){
     if((x.op==='draw'||x.op==='drawDiscard')&&
      Object.keys(x).some(k=>!['op','count',
       ...(x.op==='drawDiscard'?['discardCount']:[])].includes(k)))
      throw Error(path+'['+i+'] unknown branched draw field');
     if(x.op==='drawDiscard'&&x.discardCount!==undefined&&
      (!integer(x.discardCount,1)||x.discardCount>10))
      throw Error(path+'['+i+'] invalid branched discard count');
     if(x.op==='buffSelf'&&
      (!integer(x.bp,1)||x.bp>5000||Object.keys(x).some(k=>!['op','bp'].includes(k))))
      throw Error(path+'['+i+'] invalid branched self BP');
    }
    verifyProgram(o.then,path+'['+i+'].options.'+o.id+'.then');
   }
  }
  if(e.op==='discardOppHand'&&(
   e.count!==1||Object.keys(e).some(k=>!['op','count'].includes(k))
  ))throw Error(path+'['+i+'] invalid opponent hand discard');
  if(e.op==='discardOppHandIfFewer'&&(
   e.count!==1||Object.keys(e).some(k=>!['op','count'].includes(k))
  ))throw Error(path+'['+i+'] invalid fewer-hand opponent discard');
  if(e.op==='discardGate'){
   // Typed hand-name payment: only exact printed names, never an arbitrary UID.
   // An absent payment preserves the legacy unfiltered gate.
   const pay=e.payment;
   const namePay=pay&&typeof pay==='object'&&!Array.isArray(pay)&&
    Object.keys(pay).length===4&&pay.zone==='hand'&&pay.field==='name'&&
    ['exactAny','containsAny'].includes(pay.match)&&Array.isArray(pay.values)&&
    pay.values.length>=1&&pay.values.length<=4&&new Set(pay.values).size===pay.values.length&&
    pay.values.every(v=>typeof v==='string'&&!!v.trim()&&v.length<=48&&v===v.trim());
   const traitPay=pay&&typeof pay==='object'&&!Array.isArray(pay)&&
    Object.keys(pay).length===3&&pay.zone==='hand'&&pay.field==='trait'&&
    typeof pay.value==='string'&&!!pay.value.trim()&&pay.value.length<=80&&
    pay.value===pay.value.trim();
   const typePay=pay&&typeof pay==='object'&&!Array.isArray(pay)&&
    Object.keys(pay).length===3&&pay.zone==='hand'&&pay.field==='typeAny'&&
    Array.isArray(pay.values)&&pay.values.length>=1&&pay.values.length<=2&&
    new Set(pay.values).size===pay.values.length&&
    pay.values.every(v=>v==='event'||v==='field');
   const validPay=pay===undefined||namePay||traitPay||typePay;
   if(!validPay)throw Error(path+'['+i+'] invalid typed name payment');
   if(e.when!==undefined)assertLiveCondition(e.when,path+'['+i+'].when');
   if(typeof e.optional!=='boolean'||!Array.isArray(e.then)||
    !e.then.length||e.then.length>6||
    (e.count!==undefined&&e.count!==2)||
    (e.scope!==undefined&&e.scope!=='name')||
    Object.keys(e).some(k=>!['op','optional','then','payment','count','when','scope'].includes(k))||
    e.then.some(x=>!['draw','millTop','peekTopOne','peekTopOrBottom','searchDeckOne',
     'searchDeckMany','searchDeckWhere','inspectTopArrange','inspectTopAnyOutside',
       'peekTopOrBottom','recoverOutsideOne','recoverOutsidePrintedBp','deployOutsideRest','deployOutsideFiltered',
     'enemyBpDown','enemyFrontAllBpDown','retireOppFrontAllUnderBp','buffOwnTraitAllTurn',
     'recoverOutsideColorUnderEnergy','recoverOutsideFiltered','buffOwnField',
     'restOppFrontUnderBp','restOppFrontOne','buffSelf','activeSelf','activeOwnTrait','grantOnAttack','grantOtherImpactThisTurn','discardOppHand',
     'grantSelfEnergyMoveOnAttackStart','grantSelfTriggerUnchosen','grantFrontAttackBlockBan','activeOwnName','retireOppFrontUnderBp','bounceOppFrontOneUnderBp',
     'outsideColorEnergyHandOrRest','deployOutsideNameColorEnergy','deployOutsideNameRest','activeSkipPair','deployOutsideTraitApRest','swapOrBuff','grantSelfAttackDamageThisTurn','grantSelfAttackWinDrawThisTurn','grantSelfSniperThisTurn','grantSelfEnergyAttackThisTurn','grantSelfBlockAtLeast','recoverAp','searchTopAddOneMillRest','recoverOutsideEventNoFinal','recoverOutsideNamedEnergy'].includes(x?.op)))
    throw Error(path+'['+i+'] invalid gated payment');
   verifyProgram(e.then,path+'['+i+'].then');
  }
  if(e.op==='swapOrBuff'&&(
   e.bp!==1000||typeof e.allName!=='string'||!e.allName.trim()||e.allName.length>80||
   Object.keys(e).length!==3||
   Object.keys(e).some(k=>!['op','bp','allName'].includes(k))
  ))throw Error(path+'['+i+'] invalid swap or self BP');
   if(e.op==='removeOutsideThen'){
   // Own outside only. A short set may move, but the follow-up waits for
   // the printed count. Q575: two cards can leave, and the draw does not.
   // Q560: three cards can leave when four are printed, and the follow-up does not.
   if(!integer(e.count,1)||e.count>4||(e.optional!==true&&e.optional!==false)||
    !['character','any'].includes(e.cardType)||
    e.zone!=='outside'||e.controller!=='own'||
    !Array.isArray(e.then)||e.then.length<1||e.then.length>3||
    Object.keys(e).length!==7||
    Object.keys(e).some(k=>!['op','count','optional','cardType','zone','controller','then'].includes(k))||
    e.then.some(x=>!['draw','millTop','buffSelf','enemyBpDown','enemyFrontAllBpDown','grantSelfImpactThisTurn'].includes(x?.op)))
    throw Error(path+'['+i+'] invalid outside removal payment');
   verifyProgram(e.then,path+'['+i+'].then');
  }
  if(e.op==='markOppFrontRetireNextStart'){
   // Up to one opposing front character. The retirement waits until that
   // opponent's next turn start, then this character rests and moves.
   if(e.optional!==true||!integer(e.maxBp,1)||e.maxBp>50000||e.thenRestMove!=='energy'||
    Object.keys(e).length!==4||
    Object.keys(e).some(k=>!['op','optional','maxBp','thenRestMove'].includes(k)))
    throw Error(path+'['+i+'] invalid next-start front mark');
  }
  if(e.op==='removeAnyOutsideScale'){
   if(e.optional!==true||e.cardType!=='any'||e.zone!=='outside'||e.controller!=='own'||
    e.per!==500||Object.keys(e).length!==6||
    Object.keys(e).some(k=>!['op','optional','cardType','zone','controller','per'].includes(k)))
    throw Error(path+'['+i+'] invalid scaled outside removal');
  }
  if(e.op==='inspectTopColorAnyOutside'&&(
   e.count!==2||e.rest!=='top'||
   !['blue','yellow','green','purple','red'].includes(e.color)||
   !Array.isArray(e.names)||e.names.length!==2||new Set(e.names).size!==2||
   e.names.some(n=>typeof n!=='string'||!n.trim()||n.length>80)||
   typeof e.trait!=='string'||!e.trait.trim()||e.trait.length>80||
   Object.keys(e).length!==6||
   Object.keys(e).some(k=>!['op','count','rest','color','names','trait'].includes(k))))
   throw Error(path+'['+i+'] invalid colored name-or-trait top');
  if(e.op==='inspectTopColoredNamesOutside'){
   if(!integer(e.count,2)||e.count>4||e.rest!=='top'||e.max!==1||
    !['blue','yellow','green','purple','red'].includes(e.color)||
    !Array.isArray(e.names)||e.names.length!==2||new Set(e.names).size!==2||
    e.names.some(n=>typeof n!=='string'||!n.trim()||n.length>80)||
    Object.keys(e).length!==6||
    Object.keys(e).some(k=>!['op','count','rest','max','color','names'].includes(k)))
    throw Error(path+'['+i+'] invalid colored-name top outside');
  }
  // 〈カード名〉 with no color. Any card type matches, including an alias.
  // At most one inspected card leaves. The rest return to the top.
  if(e.op==='inspectTopNamesOutside'&&(
   !integer(e.count,2)||e.count>4||e.rest!=='top'||e.max!==1||
   !Array.isArray(e.names)||e.names.length<2||e.names.length>3||
   new Set(e.names).size!==e.names.length||
   e.names.some(n=>typeof n!=='string'||!n.trim()||n.length>80)||
   Object.keys(e).length!==5||
   Object.keys(e).some(k=>!['op','count','rest','max','names'].includes(k))))
   throw Error(path+'['+i+'] invalid named top outside');
  if(e.op==='drawDiscardIfEffectApPaid'){
   if(!['blue','yellow','green','purple','red'].includes(e.color)||e.discardCount!==1||
    Object.keys(e).length!==3||
    Object.keys(e).some(k=>!['op','color','discardCount'].includes(k)))
    throw Error(path+'['+i+'] invalid effect-AP draw/discard');
  }
  if(e.op==='activeSelf'&&Object.keys(e).some(k=>k!=='op'))
   throw Error(path+'['+i+'] invalid self ACTIVE');
  if(e.op==='handTopBuffSelf'&&(
   !integer(e.bp,1)||e.bp>5000||Object.keys(e).length!==2||
   Object.keys(e).some(k=>!['op','bp'].includes(k))))
   throw Error(path+'['+i+'] invalid hand-to-top buff');
  if(e.op==='optionalRestFrontRecoverAp'&&Object.keys(e).some(k=>k!=='op'))
   throw Error(path+'['+i+'] invalid optional front rest');
  if(e.op==='drawHandTop'&&Object.keys(e).some(k=>k!=='op'))
   throw Error(path+'['+i+'] invalid draw then hand-to-top');
  if(e.op==='optionalDiscardActiveSelf'&&Object.keys(e).some(k=>k!=='op'))
   throw Error(path+'['+i+'] invalid optional discard active');
  if(e.op==='mayDiscardActiveIfOutsideFields'&&(
   !integer(e.min,1)||e.min>20||e.once!=='name'||
   Object.keys(e).length!==3||
   Object.keys(e).some(k=>!['op','min','once'].includes(k))))
   throw Error(path+'['+i+'] invalid outside-field discard active');
  if(e.op==='grantSelfImpactThisTurn'&&(
   e.amount!==1||Object.keys(e).length!==2||
   Object.keys(e).some(k=>!['op','amount'].includes(k))))
   throw Error(path+'['+i+'] invalid this-turn impact grant');
  if(e.op==='grantTraitLeaveDraw'&&(
   typeof e.trait!=='string'||!e.trait.trim()||e.trait.length>80||e.trait!==e.trait.trim()||
   e.oncePerTurn!==true||e.count!==1||e.optional!==true||
   Object.keys(e).length!==5||
   Object.keys(e).some(k=>!['op','trait','oncePerTurn','count','optional'].includes(k))))
   throw Error(path+'['+i+'] invalid trait-leave draw grant');
  if(e.op==='optionalRemoveHandGrantMains'&&(
   typeof e.excludeName!=='string'||!e.excludeName.trim()||e.excludeName.length>80||
   e.excludeName!==e.excludeName.trim()||
   !['blue','yellow','green','purple','red'].includes(e.color)||
   e.requireMain!==true||e.noRaid!==true||e.draw!==1||e.optional!==true||
   Object.keys(e).length!==7||
   Object.keys(e).some(k=>!['op','excludeName','color','requireMain','noRaid','draw','optional'].includes(k))))
   throw Error(path+'['+i+'] invalid hand main copy');
  if(e.op==='silencePrintedSelf'&&(
   Object.keys(e).length!==1||!path.includes('phaseEffects')||!path.includes('].then')))
   throw Error(path+'['+i+'] printed silence follows an attack-start AP payment');
  if(e.op==='bounceOrRetireOppByFieldTrait'&&(
   !integer(e.bp,500)||e.bp>50000||e.bp%500!==0||
   !integer(e.min,1)||e.min>8||
   typeof e.trait!=='string'||!e.trait.trim()||e.trait.length>80||e.trait!==e.trait.trim()||
   Object.keys(e).length!==4||
   Object.keys(e).some(k=>!['op','bp','min','trait'].includes(k))))
   throw Error(path+'['+i+'] invalid field-trait bounce or retire');
  if(e.op==='optionalHandTraitOutsideThenActive'&&(
   typeof e.trait!=='string'||!e.trait.trim()||e.trait.length>80||e.trait!==e.trait.trim()||
   Object.keys(e).length!==2||
   Object.keys(e).some(k=>!['op','trait'].includes(k))))
   throw Error(path+'['+i+'] invalid hand-trait outside then active');
  if(e.op==='optionalHandOutsideThenRaidBase'&&Object.keys(e).length!==1)
   throw Error(path+'['+i+'] invalid hand payment then raid-base entry');
  if(e.op==='optionalRetireOwnOtherThen'){
   const named=typeof e.name==='string'&&!!e.name.trim()&&e.name===e.name.trim()&&e.name.length<=80;
   const pair=Array.isArray(e.then)&&e.then.length===2;
   const choice=Array.isArray(e.then)&&e.then.length===1&&e.then[0]?.op==='chooseOne';
   if(!(pair||choice)||(e.name!==undefined&&!named)||
    Object.keys(e).length!==(e.name===undefined?2:3)||
    Object.keys(e).some(k=>!['op','then','name'].includes(k)))
    throw Error(path+'['+i+'] invalid optional other retirement');
   verifyProgram(e.then,path+'['+i+'].then');
  }
  if(e.op==='grantUnblockedDrawThisTurn'&&Object.keys(e).length!==1)
   throw Error(path+'['+i+'] invalid unblocked-attack draw grant');
  if(e.op==='raidBaseNameThen'){
   if(!Array.isArray(e.branches)||e.branches.length<1||e.branches.length>4||
    Object.keys(e).length!==2||
    e.branches.some(b=>!b||typeof b!=='object'||typeof b.name!=='string'||!b.name.trim()||
     !Array.isArray(b.then)||b.then.length!==1||Object.keys(b).length!==2))
    throw Error(path+'['+i+'] invalid raid-base branch');
   if(new Set(e.branches.map(b=>b.name)).size!==e.branches.length)
    throw Error(path+'['+i+'] duplicate raid-base branch');
   for(const [n,b] of e.branches.entries())
    verifyProgram(b.then,path+'['+i+'].branches['+n+'].then');
  }
  if(e.op==='drawIfOwnNameOrRaidBase'&&(
   e.count!==1||typeof e.name!=='string'||!e.name.trim()||e.name.length>80||
   Object.keys(e).length!==3||
   Object.keys(e).some(k=>!['op','name','count'].includes(k))))
   throw Error(path+'['+i+'] invalid name-or-raid-base draw');
  if(e.op==='replayRaidBase'&&(
   e.optional!==true||!integer(e.activeEnergy,1)||e.activeEnergy>30||
   Object.keys(e).length!==3||
   Object.keys(e).some(k=>!['op','optional','activeEnergy'].includes(k))))
   throw Error(path+'['+i+'] invalid raid-base replay');
  if(e.op==='returnOwnRaidBase'){
   const when=e.when;
   const named=e.optional===true&&when?.kind==='ownNameExists'&&when.turn==='any'&&
    when.zone==='field'&&when.excludeSelf===false&&typeof when.name==='string'&&
    !!when.name.trim()&&when.name.length<=80&&Object.keys(e).length===3&&
    Object.keys(e).every(k=>['op','optional','when'].includes(k));
   // Up to one direct raid base, with no name already on the field.
   // The two-key optional probe stays illegal.
   const plain=e.optional===true&&e.max===1&&when===undefined&&
    Object.keys(e).length===3&&
    Object.keys(e).every(k=>['op','optional','max'].includes(k));
   if(!named&&!plain)throw Error(path+'['+i+'] invalid raid-base hand return');
   if(named)assertLiveCondition(when,path+'['+i+'].when');
  }
  if(e.op==='lookTopDeployRest'&&(
   e.count!==4||e.color!=='purple'||e.maxEnergy!==2||e.ap!==1||e.rest!=='bottom'||
   typeof e.impactTrait!=='string'||!e.impactTrait.trim()||e.impactTrait.length>80||
   e.impactOthers!==4||e.impact!==1||Object.keys(e).length!==9||
   Object.keys(e).some(k=>!['op','count','color','maxEnergy','ap','rest',
    'impactTrait','impactOthers','impact'].includes(k))))
   throw Error(path+'['+i+'] invalid looked REST deploy');
  if(e.op==='optionalRemovedNameSelfGrant'&&(
   e.optional!==true||e.bp!==1000||e.impact!==1||
   typeof e.name!=='string'||!e.name.trim()||e.name.length>80||
   Object.keys(e).length!==5||
   Object.keys(e).some(k=>!['op','optional','name','bp','impact'].includes(k))))
   throw Error(path+'['+i+'] invalid removed-name self grant');
  if(e.op==='outsideRecoverOrRestPlay'&&(
   e.optional!==true||!['blue','green','red','yellow','purple'].includes(e.color)||
   typeof e.trait!=='string'||!e.trait.trim()||e.trait.length>40||
   !integer(e.maxEnergy)||e.maxEnergy>30||e.ap!==1||
   !integer(e.restPlayEnergy,1)||e.restPlayEnergy>30||
   Object.keys(e).length!==7||
   Object.keys(e).some(k=>!['op','optional','color','trait','maxEnergy','ap','restPlayEnergy'].includes(k))))
   throw Error(path+'['+i+'] invalid outside hand-or-rest-play');
  if(e.op==='gainSelfEnergyIfAtLeast'&&(
   !integer(e.min,1)||e.min>30||!integer(e.amount,1)||e.amount>3||
   Object.keys(e).length!==3||
   Object.keys(e).some(k=>!['op','min','amount'].includes(k))))
   throw Error(path+'['+i+'] invalid conditional generated-energy gain');
  if(e.op==='grantAllFrontEnergyThisTurn'&&Object.keys(e).length!==1)
   throw Error(path+'['+i+'] invalid all-front energy grant');
  if(e.op==='outsideToDeckTop'){
   const anyNames=e.optional===true&&e.logic==='any'&&Array.isArray(e.filters)&&e.filters.length===2&&
    e.filters.every(f=>f&&Object.keys(f).length===2&&
     ((f.field==='name'&&typeof f.value==='string'&&!!f.value.trim())||
      (f.field==='printedRequiredEnergyAtLeast'&&integer(f.value,1)&&f.value<=30)))&&
    Object.keys(e).length===4&&
    Object.keys(e).every(k=>['op','optional','filters','logic'].includes(k));
   const traitEnergy=e.optional===true&&e.logic==='all'&&Array.isArray(e.filters)&&
    e.filters.length===2&&e.filters.every(f=>f&&Object.keys(f).length===2)&&
    e.filters.some(f=>f.field==='trait'&&typeof f.value==='string'&&!!f.value.trim()&&f.value.length<=80)&&
    e.filters.some(f=>f.field==='printedRequiredEnergyAtMost'&&integer(f.value)&&f.value<=30)&&
    Object.keys(e).length===4&&
    Object.keys(e).every(k=>['op','optional','filters','logic'].includes(k));
   if(!anyNames&&!traitEnergy)throw Error(path+'['+i+'] invalid outside-to-deck-top');
  }
  if(e.op==='recoverNamesThenHandRaidDiscount'&&(
   e.optional!==true||e.amount!==1||!Array.isArray(e.names)||e.names.length<2||
   e.names.length>4||e.names.some(n=>typeof n!=='string'||!n.trim()||n.length>80)||
   new Set(e.names).size!==e.names.length||Object.keys(e).length!==4||
   Object.keys(e).some(k=>!['op','optional','names','amount'].includes(k))))
   throw Error(path+'['+i+'] invalid named outside recovery and raid discount');
  if(e.op==='buffMaxOwnBpImpact'&&(
   e.optional!==false||e.contains!=='ラガン'||e.name!=='シモン'||e.impact!==1||
   Object.keys(e).length!==5||
   Object.keys(e).some(k=>!['op','optional','contains','name','impact'].includes(k))))
   throw Error(path+'['+i+'] invalid max-BP impact choice');
  if(e.op==='grantImpactNullUntilNextOwnStart'&&(
   e.optional!==true||Object.keys(e).length!==2||
   Object.keys(e).some(k=>!['op','optional'].includes(k))))
   throw Error(path+'['+i+'] invalid temporary impact-null grant');
  if(e.op==='buffOtherIfFirstAttack'&&(
   e.optional!==true||!integer(e.bp,1)||e.bp>5000||e.bp%500!==0||
   Object.keys(e).length!==3||
   Object.keys(e).some(k=>!['op','bp','optional'].includes(k))))
   throw Error(path+'['+i+'] invalid first-attack ally BP');
  if(e.op==='millUpToThenRecover'){
   const simple=integer(e.count,1)&&e.count<=2&&Object.keys(e).length===2&&
    Object.keys(e).every(k=>k==='op'||k==='count');
   const clause=x=>x&&typeof x==='object'&&!Array.isArray(x)&&
    ['trait','name'].includes(x.field)&&typeof x.value==='string'&&
    !!x.value.trim()&&x.value.length<=80&&Object.keys(x).length===2;
   const recover=e.recover;
   const named=recover?.excludeName;
   const optional=e.count===3&&e.optional===true&&recover&&typeof recover==='object'&&
    !Array.isArray(recover)&&recover.zone==='outside'&&recover.max===1&&
    recover.optional===true&&Array.isArray(recover.anyOf)&&
    recover.anyOf.length>=1&&recover.anyOf.length<=3&&recover.anyOf.every(clause)&&
    (named===undefined||typeof named==='string'&&!!named.trim()&&named.length<=80)&&
    Object.keys(recover).length===(named===undefined?4:5)&&
    Object.keys(recover).every(k=>['zone','max','optional','anyOf',...(named===undefined?[]:['excludeName'])].includes(k))&&
    Object.keys(e).length===4&&
    Object.keys(e).every(k=>['op','count','optional','recover'].includes(k));
   // 登場時只寫「上から3枚を場外に置いてもよい」. The recovery is a
   // separate main action, so this profile mills and then stops.
   const millOnly=e.count===3&&e.optional===true&&
    Object.keys(e).length===3&&
    Object.keys(e).every(k=>k==='op'||k==='count'||k==='optional');
   if(!simple&&!optional&&!millOnly)throw Error(path+'['+i+'] invalid mill-then-recover profile');
  }
  if(e.op==='discardUpToThenDraw'&&(
   e.optional!==true||!integer(e.max,1)||e.max>2||Object.keys(e).length!==3||
   Object.keys(e).some(k=>!['op','max','optional'].includes(k))))
   throw Error(path+'['+i+'] invalid discard-up-to draw');
  if(e.op==='discardUntilHand'&&(
   e.optional!==true||e.until!==3||Object.keys(e).length!==3||
   Object.keys(e).some(k=>!['op','until','optional'].includes(k))))
   throw Error(path+'['+i+'] invalid discard until hand');
  if(e.op==='discardThenRetireScaled'&&(
   e.optional!==true||e.per!==1000||Object.keys(e).length!==3||
   Object.keys(e).some(k=>!['op','per','optional'].includes(k))))
   throw Error(path+'['+i+'] invalid scaled retirement discard');
  if(e.op==='damagePlayer'&&(
   e.amount!==1||Object.keys(e).length!==2||
   Object.keys(e).some(k=>!['op','amount'].includes(k))))
   throw Error(path+'['+i+'] invalid player damage');
  if(e.op==='grantNextBpWindow'&&(
   ![500,1000].includes(e.amount)||Object.keys(e).length!==2||
   (e.amount===500&&!path.includes('.options.'))||
   Object.keys(e).some(k=>!['op','amount'].includes(k))))
   throw Error(path+'['+i+'] invalid BP window');
  if(e.op==='grantSelfFirstAttackBlockAtLeast'&&(
   e.bp!==4000||Object.keys(e).length!==2||!path.includes('.options.')||
   Object.keys(e).some(k=>!['op','bp'].includes(k))))
   throw Error(path+'['+i+'] invalid first-attack block floor');
  if(e.op==='stripNamedFacedownPairBuff'&&(
   typeof e.name!=='string'||!e.name.trim()||e.name.length>80||e.bp!==1000||
   Object.keys(e).length!==3||!path.includes('mainAbility')||
   Object.keys(e).some(k=>!['op','name','bp'].includes(k))))
   throw Error(path+'['+i+'] invalid named facedown strip');
  if(e.op==='recoverOutsideAny'){
   const clause=x=>x&&typeof x==='object'&&!Array.isArray(x)&&
    ((['trait','name'].includes(x.field)&&typeof x.value==='string'&&
     !!x.value.trim()&&x.value.length<=80)||
     (x.field==='type'&&x.value==='character'))&&
    Object.keys(x).length===2;
   const named=e.excludeName;
   if(e.zone!=='outside'||e.max!==1||e.optional!==true||
    !Array.isArray(e.anyOf)||e.anyOf.length<1||e.anyOf.length>3||!e.anyOf.every(clause)||
    (named!==undefined&&(typeof named!=='string'||!named.trim()||named.length>80))||
    Object.keys(e).length!==(named===undefined?5:6)||
    Object.keys(e).some(k=>!['op','zone','max','optional','anyOf',...(named===undefined?[]:['excludeName'])].includes(k)))
    throw Error(path+'['+i+'] invalid outside recovery');
  }
  if(e.op==='searchTopAddOneMillRest'&&(
   e.count!==2||Object.keys(e).length!==2||
   Object.keys(e).some(k=>!['op','count'].includes(k))))
   throw Error(path+'['+i+'] invalid top-add mill-rest');
  if(e.op==='buffDistinctTraitNames'&&(
   typeof e.trait!=='string'||!e.trait.trim()||e.trait.length>80||
   !integer(e.per,500)||e.per>5000||e.per%500!==0||
   Object.keys(e).length!==3||
   Object.keys(e).some(k=>!['op','trait','per'].includes(k))))
   throw Error(path+'['+i+'] invalid distinct-name BP scale');
  if(e.op==='grantFirstAttackUntilNextOwnStart'&&(
   !integer(e.bp,1)||e.bp>5000||e.bp%500!==0||e.impactNull!==true||
   e.doubleBlock!==true||Object.keys(e).length!==4||
   Object.keys(e).some(k=>!['op','bp','impactNull','doubleBlock'].includes(k))))
   throw Error(path+'['+i+'] invalid first-attack package');
  if(e.op==='buffNamedImpactDraw'&&(
   e.name!=='レム'||e.bp!==1000||e.impactPlus!==1||e.draw!==1||
   Object.keys(e).length!==5||
   Object.keys(e).some(k=>!['op','name','bp','impactPlus','draw'].includes(k))))
   throw Error(path+'['+i+'] unsupported named impact draw');
  if(e.op==='grantOwnOtherTraitImpact'&&(
   typeof e.trait!=='string'||!e.trait.trim()||e.trait.length>80||
   e.amount!==1||e.optional!==true||
   Object.keys(e).length!==4||
   Object.keys(e).some(k=>!['op','trait','amount','optional'].includes(k))))
   throw Error(path+'['+i+'] invalid other-trait impact grant');
  if(e.op==='grantOwnNameBlockAtLeast'){
   const named=typeof e.name==='string'&&!!e.name.trim()&&e.name.length<=80;
   const optionalCeiling=named&&integer(e.bp,1)&&e.bp<=50000&&e.optional===true&&
    Object.keys(e).length===4&&
    Object.keys(e).every(k=>['op','name','bp','optional'].includes(k));
   const mandatoryBuff=named&&e.name==='牧瀬 紅莉栖'&&e.bp===4000&&e.optional===false&&
    e.alsoBp===1500&&Object.keys(e).length===5&&
    Object.keys(e).every(k=>['op','name','bp','optional','alsoBp'].includes(k));
   if(!(optionalCeiling||mandatoryBuff))
    throw Error(path+'['+i+'] invalid named blocker ceiling');
  }
    if(e.op==='grantOtherImpactThisTurn'){
   const anyOther=e.anyOther===true;
   const orName=typeof e.orName==='string'&&!!e.orName.trim()&&e.orName.length<=80&&e.orName===e.orName.trim();
   const filters=[e.trait!==undefined,e.minPrintedAp!==undefined,anyOther].filter(Boolean).length;
   const alsoBp=e.alsoBp!==undefined;
   if(e.amount!==1||typeof e.optional!=='boolean'||filters!==1||
    (e.orName!==undefined&&(!orName||e.trait===undefined))||
    (e.plus!==undefined&&e.plus!==true)||
    (e.includeSelf!==undefined&&e.includeSelf!==true)||
    (alsoBp&&(!integer(e.alsoBp,500)||e.alsoBp>5000||e.alsoBp%500!==0))||
    (e.trait!==undefined&&(typeof e.trait!=='string'||!e.trait.trim()||e.trait.length>80))||
    (e.minPrintedAp!==undefined&&e.minPrintedAp!==2)||
    Object.keys(e).length!==4+(e.plus!==undefined?1:0)+(e.includeSelf!==undefined?1:0)+Number(alsoBp)+(e.orName!==undefined?1:0)||
    Object.keys(e).some(k=>!['op','trait','minPrintedAp','anyOther','amount','optional','plus','includeSelf','alsoBp','orName'].includes(k)))
    throw Error(path+'['+i+'] invalid other-character impact grant');
  }
  if(e.op==='bounceOrRetireFrontByName'&&(
   !integer(e.bp,500)||e.bp>20000||e.bp%500!==0||
   typeof e.name!=='string'||!e.name.trim()||e.name.length>80||
   Object.keys(e).length!==3||
   Object.keys(e).some(k=>!['op','bp','name'].includes(k))))
   throw Error(path+'['+i+'] invalid named bounce or retire');
  if(e.op==='grantOwnFieldBpDownImmuneUntilNextOwnStart'&&Object.keys(e).some(k=>k!=='op'))
   throw Error(path+'['+i+'] invalid field BP-down immunity');
  if(e.op==='returnSourceToHand'&&Object.keys(e).some(k=>k!=='op'))
   throw Error(path+'['+i+'] invalid source hand return');
  // Optional own LIFE card to hand, then a mandatory draw only after a take.
  // The follow-up draw is 1 or 2. Skipping the life card draws nothing.
  // Up to one retirement mode. Life to hand is hidden and does not trigger-check.
  // Doing so REST-enters this card. Two hand cards outside returns this card
  // to hand. A life-zero loss waits until that whole effect has finished.
  if(e.op==='retireLifeHandOrReturn'&&(
   e.optional!==true||e.life!==1||e.hand!==2||
   Object.keys(e).length!==4||
   Object.keys(e).some(k=>!['op','optional','life','hand'].includes(k))))
   throw Error(path+'['+i+'] invalid retirement life or hand return');
  // Retirement puts this card into the removed area, then up to one hand
  // card may REST-enter. The energy number is a printed filter. It starts
  // at baseEnergy and rises by per for each distinct removed name that has
  // the trait, including this card after it moves. Names and the trait are OR.
  if(e.op==='retireToRemovedHandRest'){
   const namesOk=Array.isArray(e.names)&&e.names.length===2&&
    new Set(e.names).size===2&&e.names.every(n=>typeof n==='string'&&!!n.trim()&&n.length<=80);
   if(e.color!=='purple'||e.ap!==1||e.baseEnergy!==0||e.per!==1||e.max!==1||
    typeof e.trait!=='string'||!e.trait.trim()||e.trait.length>80||!namesOk||
    Object.keys(e).length!==8||
    Object.keys(e).some(k=>!['op','color','ap','baseEnergy','per','trait','names','max'].includes(k)))
    throw Error(path+'['+i+'] invalid removed-area hand REST');
  }
  if(e.op==='retireSelfToRemoved'&&Object.keys(e).length!==1)
   throw Error(path+'['+i+'] invalid retirement into the removed area');
  if(e.op==='removeOutsideUpTo'&&(
   e.count!==2||e.cardType!=='character'||Object.keys(e).length!==3||
   Object.keys(e).some(k=>!['op','count','cardType'].includes(k))))
   throw Error(path+'['+i+'] invalid outside removal of up to two characters');
  if(e.op==='retireSelfRemovedRestPair'&&(
   e.color!=='yellow'||e.ap!==1||e.maxEnergy!==3||e.max!==2||
   typeof e.trait!=='string'||!e.trait.trim()||e.trait.length>80||
   typeof e.excludeName!=='string'||!e.excludeName.trim()||e.excludeName.length>80||
   Object.keys(e).length!==7||
   Object.keys(e).some(k=>!['op','color','ap','maxEnergy','trait','excludeName','max'].includes(k))))
   throw Error(path+'['+i+'] invalid removed-area rested pair');
  if(e.op==='noteNextRemovedApCut'&&(e.amount!==1||Object.keys(e).length!==2))
   throw Error(path+'['+i+'] invalid next removed-area AP cut');
  if(e.op==='inspectTopCharacterOutside'&&(![2,4].includes(e.count)||Object.keys(e).length!==2))
   throw Error(path+'['+i+'] invalid character top look');
  if(e.op==='removeFrontWithSelf'&&(e.bp!==5000||Object.keys(e).length!==2))
   throw Error(path+'['+i+'] invalid front removal with this card');
  if(e.op==='bounceNamedFrontCut'){
   const namesOk=Array.isArray(e.names)&&e.names.length===2&&new Set(e.names).size===2&&
    e.names.every(n=>typeof n==='string'&&!!n.trim()&&n.length<=80);
   if(typeof e.name!=='string'||!e.name.trim()||e.name.length>80||
    e.bp!==3000||e.raised!==4000||!namesOk||Object.keys(e).length!==5||
    Object.keys(e).some(k=>!['op','name','bp','raised','names'].includes(k)))
    throw Error(path+'['+i+'] invalid named bounce and front cut');
  }
  if(e.op==='revealTopNameOrTrait'&&(
   typeof e.name!=='string'||!e.name.trim()||e.name.length>80||
   typeof e.trait!=='string'||!e.trait.trim()||e.trait.length>80||
   Object.keys(e).length!==3||
   Object.keys(e).some(k=>!['op','name','trait'].includes(k))))
   throw Error(path+'['+i+'] invalid revealed top name or trait');
  if(e.op==='revealTopTraitOptionalHand'&&(
   typeof e.trait!=='string'||!e.trait.trim()||e.trait.length>80||
   Object.keys(e).length!==2||Object.keys(e).some(k=>k!=='op'&&k!=='trait')))
   throw Error(path+'['+i+'] invalid public trait reveal');
  if(e.op==='tuckNamedDrawDeploy'&&(
   typeof e.name!=='string'||!e.name.trim()||e.name.length>80||
   e.color!=='red'||typeof e.trait!=='string'||!e.trait.trim()||e.trait.length>80||
   e.maxEnergy!==4||e.ap!==1||Object.keys(e).length!==6||
   Object.keys(e).some(k=>!['op','name','color','trait','maxEnergy','ap'].includes(k))))
   throw Error(path+'['+i+'] invalid named tuck draw deploy');
  if(e.op==='noteNextHandEventApCut'&&(
   e.maxEnergy!==3||e.amount!==1||Object.keys(e).length!==3||
   Object.keys(e).some(k=>!['op','maxEnergy','amount'].includes(k))))
   throw Error(path+'['+i+'] invalid next hand-event AP cut');
  if(e.op==='retireSelfAtOwnStart'&&Object.keys(e).length!==1)
   throw Error(path+'['+i+'] invalid own-start self retirement');
  if(e.op==='stripSelfRaidTopAtOwnStart'&&Object.keys(e).length!==1)
   throw Error(path+'['+i+'] invalid own-start raid-top strip');
  if(e.op==='optionalRetireOtherIfFrontName'){
   const reward=e.then;
   const impact=reward?.[2];
   if(typeof e.name!=='string'||!e.name.trim()||e.name.length>80||
    !Array.isArray(reward)||reward.length!==3||
    reward[0]?.op!=='activeSelf'||Object.keys(reward[0]).length!==1||
    reward[1]?.op!=='grantSelfMustBlockThisTurn'||Object.keys(reward[1]).length!==1||
    impact?.op!=='grantSelfImpactThisTurn'||impact.amount!==1||
    Object.keys(impact).length!==2||
    Object.keys(e).length!==3||
    Object.keys(e).some(k=>!['op','name','then'].includes(k)))
    throw Error(path+'['+i+'] invalid front-name retirement reward');
   verifyProgram(reward,path+'['+i+'].then');
  }
  if(e.op==='optionalOwnLifeToHandThenDraw'){
   const step=e.then?.[0];
   const draw=step?.op==='draw'&&[1,2].includes(step.count)&&
    Object.keys(step).length===2&&Object.keys(step).every(k=>k==='op'||k==='count');
   const discard=step?.op==='drawDiscard'&&step.count===2&&step.discardCount===1&&
    Object.keys(step).length===3&&
    Object.keys(step).every(k=>['op','count','discardCount'].includes(k));
   // 他の自分のフロントLのキャラを1枚までアクティブ. Energy-line cards
   // are not this follow-up. The unrestricted field form stays a choice.
   const active=step?.op==='activeOwnOther'&&step.optional===true&&step.line==='front'&&
    Object.keys(step).length===3&&
    Object.keys(step).every(k=>['op','optional','line'].includes(k));
   const retire=step?.op==='retireOppFrontUnderBp'&&step.optional===true&&
    integer(step.bp,500)&&step.bp<=50000&&step.bp%500===0&&
    Object.keys(step).length===3&&
    Object.keys(step).every(k=>['op','optional','bp'].includes(k));
   const pair=e.optional===false&&Array.isArray(e.then)&&e.then.length===2&&draw&&
    e.then[1]?.op==='nextEligibleHandPlayApDiscount'&&e.then[1].filter&&
    Object.keys(e.then[1]).length===2&&
    Object.keys(e.then[1]).every(k=>k==='op'||k==='filter');
   const one=Array.isArray(e.then)&&e.then.length===1&&(draw||active||retire||discard);
   if(!(one||pair)||
    (e.optional!==undefined&&e.optional!==false)||
    Object.keys(e).length!==2+Number(e.optional===false)||
    Object.keys(e).some(k=>!['op','then','optional'].includes(k)))
    throw Error(path+'['+i+'] invalid optional life-to-hand draw');
   if(pair)verifyProgram(e.then,path+'['+i+'].then');
  }
  if(e.op==='outsideTriggerDrawBranch'&&(
   e.color!=='blue'||e.maxEnergy!==3||e.atMost!==3||Object.keys(e).length!==4||
   Object.keys(e).some(k=>!['op','color','maxEnergy','atMost'].includes(k))))
   throw Error(path+'['+i+'] unsupported outside-trigger draw branch');
  if(e.op==='drawIfOutsideEventTriggers'&&(
   e.color!=='blue'||e.maxEnergy!==3||e.min!==3||e.count!==1||
   (e.excludeSource!==undefined&&e.excludeSource!==true)||
   Object.keys(e).length!==5+Number(e.excludeSource===true)||
   Object.keys(e).some(k=>!['op','color','maxEnergy','min','count','excludeSource'].includes(k))))
   throw Error(path+'['+i+'] unsupported outside-trigger draw');
  if(e.op==='retireOppFrontByOutsideTriggers'&&(
   e.optional!==true||e.color!=='blue'||e.maxEnergy!==3||e.per!==1000||
   Object.keys(e).length!==5||
   Object.keys(e).some(k=>!['op','optional','color','maxEnergy','per'].includes(k))))
   throw Error(path+'['+i+'] unsupported trigger-kind front retirement');
  if(e.op==='grantSelfImpactIfOutsideTriggers'&&(
   e.color!=='blue'||e.maxEnergy!==3||e.min!==5||e.amount!==1||
   Object.keys(e).length!==5||
   Object.keys(e).some(k=>!['op','color','maxEnergy','min','amount'].includes(k))))
   throw Error(path+'['+i+'] unsupported trigger-kind impact');
  if(e.op==='mayRemoveNamedZones'&&(
   e.name!=='岡部 倫太郎'||!e.minOutside||typeof e.minOutside!=='object'||
   Array.isArray(e.minOutside)||e.minOutside.name!=='椎名 まゆり'||
   e.minOutside.color!=='blue'||e.minOutside.min!==7||
   Object.keys(e.minOutside).length!==3||
   Object.keys(e).length!==3||
   Object.keys(e).some(k=>!['op','name','minOutside'].includes(k))))
   throw Error(path+'['+i+'] unsupported named zone removal');
  if(e.op==='retireOwnOtherCardThen'&&(
   e.optional!==true||!Array.isArray(e.then)||e.then.length!==1||
   e.then[0]?.op!=='moveOppFrontIfEvent'||e.then[0].optional!==true||
   Object.keys(e.then[0]).length!==2||Object.keys(e).length!==3||
   Object.keys(e).some(k=>!['op','optional','then'].includes(k))))
   throw Error(path+'['+i+'] unsupported other-card retirement');
  if(e.op==='retireOwnOtherCardThen')verifyProgram(e.then,path+'['+i+'].then');
  if(e.op==='moveOppFrontIfEvent'&&(
   e.optional!==true||Object.keys(e).length!==2||
   Object.keys(e).some(k=>!['op','optional'].includes(k))))
   throw Error(path+'['+i+'] unsupported event-gated opponent move');
  if(e.op==='grantPrintedBlockAtLeast'&&(
   e.name!=='ナツキ・スバル'||e.color!=='blue'||e.energy!==0||e.bp!==4000||
   e.optional!==true||Object.keys(e).length!==6||
   Object.keys(e).some(k=>!['op','name','color','energy','bp','optional'].includes(k))))
   throw Error(path+'['+i+'] unsupported printed block ceiling');
  if(e.op==='moveOppFrontToEnergy'){
   const locked=e.lockIfEntry==='ownEffect';
   const open=e.lockIfEntry===undefined;
   if(e.optional!==true||!(locked||open)||
    Object.keys(e).length!==(locked?3:2)||
    Object.keys(e).some(k=>!['op','optional',...(locked?['lockIfEntry']:[])].includes(k)))
    throw Error(path+'['+i+'] unsupported opponent front move');
  }
  // Paid hand-to-outside, then THIS character cannot be blocked by BP at
  // least the printed number. The floor stays on the existing at-most grant.
  if(e.op==='grantSelfBlockAtLeast'&&(
   !integer(e.bp,500)||e.bp>20000||e.bp%500!==0||
   Object.keys(e).length!==2||
   Object.keys(e).some(k=>!['op','bp'].includes(k))))
   throw Error(path+'['+i+'] invalid self blocker ceiling');
  if(e.op==='grantOwnBlockAtMost'&&!(e.color==='purple'&&e.bp===2000&&
   e.optional===false&&Object.keys(e).length===4)&&(
   !integer(e.bp,500)||e.bp>20000||e.bp%500!==0||e.optional!==true||
   (e.nameIncludes!==undefined&&(typeof e.nameIncludes!=='string'||!e.nameIncludes.trim()||
    e.nameIncludes.length>40))||
   Object.keys(e).length!==(e.nameIncludes===undefined?3:4)||
   Object.keys(e).some(k=>!['op','bp','optional','nameIncludes'].includes(k))))
   throw Error(path+'['+i+'] invalid own blocker floor');
  if(e.op==='grantOwnTraitBlockAtLeast'&&(
   typeof e.trait!=='string'||!e.trait.trim()||e.trait.length>80||
   !integer(e.bp,500)||e.bp>20000||e.bp%500!==0||e.optional!==true||
   Object.keys(e).length!==4||
   Object.keys(e).some(k=>!['op','trait','bp','optional'].includes(k))))
   throw Error(path+'['+i+'] invalid trait blocker ceiling');
  if(e.op==='readyNameOrTrait'&&(
   typeof e.name!=='string'||!e.name.trim()||e.name.length>80||
   typeof e.trait!=='string'||!e.trait.trim()||e.trait.length>80||
   e.optional!==true||e.upTo!==1||
   Object.keys(e).length!==5||
   Object.keys(e).some(k=>!['op','name','trait','optional','upTo'].includes(k))))
   throw Error(path+'['+i+'] invalid name-or-trait ACTIVE');
  if(e.op==='activeTraitlessOther'&&Object.keys(e).length!==1)
   throw Error(path+'['+i+'] invalid traitless ACTIVE');
  if(e.op==='raidBaseRestIfName'&&(
   typeof e.name!=='string'||!e.name.trim()||e.name.length>80||
   Object.keys(e).length!==2||
   Object.keys(e).some(k=>!['op','name'].includes(k))))
   throw Error(path+'['+i+'] invalid raid-base REST');
  if(e.op==='protectNameOrTrait'&&(
   typeof e.name!=='string'||!e.name.trim()||e.name.length>80||
   typeof e.trait!=='string'||!e.trait.trim()||e.trait.length>80||
   e.scope!=='any'||e.until!=='nextOwnStart'||e.optional!==true||e.upTo!==1||
   Object.keys(e).length!==7||
   Object.keys(e).some(k=>!['op','name','trait','scope','until','optional','upTo'].includes(k))))
   throw Error(path+'['+i+'] invalid name-or-trait protection');
  if(e.op==='sacrificeNamedChain'&&(
   typeof e.name!=='string'||!e.name.trim()||e.name.length>80||
   e.optional!==true||e.per!==1000||e.impactMinEnergy!==5||
   e.when?.kind!=='ownNameAbsent'||e.when?.zone!=='outside'||
   Object.keys(e).length!==6||
   Object.keys(e).some(k=>!['op','name','optional','per','impactMinEnergy','when'].includes(k))))
   throw Error(path+'['+i+'] invalid named sacrifice chain');
  if(e.op==='sacrificeNamedChain')assertLiveCondition(e.when,path+'['+i+'].when');
  if(e.op==='buffNamedImpact'&&(
   typeof e.name!=='string'||!e.name.trim()||e.name.length>80||
   !integer(e.bp,500)||e.bp>5000||e.bp%500!==0||
   e.impact!==1||e.duration!=='turn'||e.upTo!==1||
   Object.keys(e).length!==6||
   Object.keys(e).some(k=>!['op','name','bp','impact','duration','upTo'].includes(k))))
   throw Error(path+'['+i+'] invalid named impact buff');
  if(e.op==='buffNameOrTraitImpact'&&(
   typeof e.name!=='string'||!e.name.trim()||e.name.length>80||
   typeof e.trait!=='string'||!e.trait.trim()||e.trait.length>80||
   !integer(e.bp,1000)||e.bp>5000||e.bp%1000!==0||
   e.impact!==1||e.duration!=='turn'||e.upTo!==1||e.optional!==true||
   Object.keys(e).length!==8||
   Object.keys(e).some(k=>!['op','name','trait','bp','impact','duration','upTo','optional'].includes(k))))
   throw Error(path+'['+i+'] invalid name-or-trait impact buff');
  if(e.op==='restActiveNamedReadyAp'&&(
   !Array.isArray(e.names)||e.names.length<1||e.names.length>2||
   !e.names.every(x=>typeof x==='string'&&!!x.trim()&&x.length<=80)||
   new Set(e.names).size!==e.names.length||e.recoverAp!==1||
   Object.keys(e).length!==3||
   Object.keys(e).some(k=>!['op','names','recoverAp'].includes(k))))
   throw Error(path+'['+i+'] invalid named rest-to-ready-AP effect');
  if(e.op==='oncePerTurnGate'){
   if(e.when!==undefined)assertLiveCondition(e.when,path+'['+i+'].when');
   if(!['card','name'].includes(e.scope)||typeof e.optional!=='boolean'||
    (e.ownTurnOnly!==undefined&&e.ownTurnOnly!==true)||
    !Array.isArray(e.then)||e.then.length<1||e.then.length>6||
    Object.keys(e).some(k=>!['op','scope','optional','then','ownTurnOnly','when'].includes(k))||
    e.then.some(x=>!['draw','millTop','peekTopOne','enemyBpDown',
     'restOppFrontUnderBp','restOppFrontOne','buffOwnField','searchDeckOne',
     'recoverOutsideOne','buffSelf','activeSelf','optionalDrawOne','nextEligibleHandPlayApDiscount','grantSelfAttackSkipThisTurn',
     'grantSelfSkipNextActive','payHandThenActive',
     'optionalPayApThen','deployOwnHandRestOrRaid','discardGate','ifLiveThen','activeOwnTrait'].includes(x?.op)&&
      !(x?.op==='activeOwnOther'&&x.bpAtMost!==undefined&&e.scope==='card'&&
        e.optional===false&&e.then.length===1&&path.endsWith('.onAttack'))))
    throw Error(path+'['+i+'] invalid once-per-turn gate');
   verifyProgram(e.then,path+'['+i+'].then');
  }
  if(e.op==='payHandThenActive'&&(
   e.optional!==true||!integer(e.maxEnergy,0)||e.maxEnergy>30||
   typeof e.excludeName!=='string'||!e.excludeName.trim()||e.excludeName.length>80||
   Object.keys(e).length!==4||
   Object.keys(e).some(k=>!['op','optional','maxEnergy','excludeName'].includes(k))))
   throw Error(path+'['+i+'] invalid hand payment then ACTIVE');
  if(e.op==='grantOppBlockAtLeast'&&(
   !integer(e.bp,1)||e.bp>50000||e.optional!==true||
   Object.keys(e).length!==3||
   Object.keys(e).some(k=>!['op','bp','optional'].includes(k))))
   throw Error(path+'['+i+'] invalid opponent blocker ceiling');
  if(e.op==='grantSelfAttackSkipThisTurn'&&Object.keys(e).length!==1)
   throw Error(path+'['+i+'] invalid this-turn attack skip grant');
  if(e.op==='activeOwnTraitLines'&&(
   typeof e.trait!=='string'||!e.trait.trim()||e.trait.length>80||
   e.frontMax!==1||e.energyMax!==1||Object.keys(e).length!==4||
   Object.keys(e).some(k=>!['op','trait','frontMax','energyMax'].includes(k))))
   throw Error(path+'['+i+'] invalid dual-line trait ACTIVE');
  if(e.op==='activeSkipPair'&&Object.keys(e).length!==1)
   throw Error(path+'['+i+'] invalid skip-pair ACTIVE');
  if(e.op==='grantSelfSkipNextActive'&&Object.keys(e).length!==1)
   throw Error(path+'['+i+'] invalid self next-ACTIVE skip');
  if(e.op==='grantOppFrontCannotBlockThisTurn'&&(
   !integer(e.minBp,500)||e.minBp>20000||e.minBp%500!==0||
   !integer(e.maxBp,500)||e.maxBp>20000||e.maxBp%500!==0||e.minBp>e.maxBp||
   e.max!==1||e.optional!==true||Object.keys(e).length!==5||
   Object.keys(e).some(k=>!['op','minBp','maxBp','max','optional'].includes(k))))
   throw Error(path+'['+i+'] invalid this-turn block ban');
  if(e.op==='mayHandRestThenOppFrontRest'&&(
   e.type!=='character'||!['blue','yellow','green','purple','red'].includes(e.color)||
   !integer(e.energy,0)||e.energy>30||!integer(e.ap,1)||e.ap>3||
   !integer(e.oppAp,1)||e.oppAp>3||e.skipOnPlay!==true||
   Object.keys(e).length!==7||
   Object.keys(e).some(k=>!['op','type','color','energy','ap','oppAp','skipOnPlay'].includes(k))))
   throw Error(path+'['+i+'] invalid optional REST then opponent front REST');
if(e.op==='drawBottomSkipNextActive'&&Object.keys(e).length!==1)
   throw Error(path+'['+i+'] invalid draw, bottom, and next-ACTIVE skip');
  if(e.op==='drawBpIfOwnFieldReturned'&&(
   !integer(e.bp,500)||e.bp>5000||e.bp%500!==0||Object.keys(e).length!==2||
   Object.keys(e).some(k=>!['op','bp'].includes(k))))
   throw Error(path+'['+i+'] invalid field-return draw and BP');
  if(e.op==='grantOwnFrontAuraThisTurn'&&(
   !integer(e.bp,500)||e.bp>5000||e.bp%500!==0||Object.keys(e).length!==2||
   Object.keys(e).some(k=>!['op','bp'].includes(k))))
   throw Error(path+'['+i+'] invalid this-turn front aura');
  if(e.op==='grantSelfStayWardUntilNextOwnStart'&&(
   typeof e.whenName!=='string'||!e.whenName.trim()||e.whenName.length>80||
   Object.keys(e).length!==2||
   Object.keys(e).some(k=>!['op','whenName'].includes(k))))
   throw Error(path+'['+i+'] invalid stay ward');

  if(e.op==='replayOnPlay'&&Object.keys(e).length!==1)
   throw Error(path+'['+i+'] invalid onPlay replay');
  if(e.op==='mayDrawOne'&&Object.keys(e).length!==1)
   throw Error(path+'['+i+'] invalid optional draw');
  if(e.op==='optionalDrawSkipNextActive'&&Object.keys(e).length!==1)
   throw Error(path+'['+i+'] invalid optional draw then next-active skip');
  if(e.op==='placeHandOnDeckTop'&&Object.keys(e).length!==1)
   throw Error(path+'['+i+'] invalid hand-to-deck-top');
  if(e.op==='replayOnPlayIf'&&(e.when!=='eventAndOwnField'||Object.keys(e).length!==2||
   Object.keys(e).some(k=>!['op','when'].includes(k))))
   throw Error(path+'['+i+'] invalid gated onPlay replay');
  if(e.op==='grantOtherUntargetable'&&(e.optional!==true||Object.keys(e).length!==2||
   Object.keys(e).some(k=>!['op','optional'].includes(k))))
   throw Error(path+'['+i+'] invalid untargetable grant');
  if(e.op==='drawDiscardIfFrontOpen'&&(e.count!==2||Object.keys(e).length!==2||
   Object.keys(e).some(k=>!['op','count'].includes(k))))
   throw Error(path+'['+i+'] invalid open-front draw');
  if(e.op==='buffEnergyMoveFront'&&(!integer(e.bp,500)||e.bp>5000||e.bp%500!==0||
   e.optional!==true||Object.keys(e).length!==3||
   Object.keys(e).some(k=>!['op','bp','optional'].includes(k))))
   throw Error(path+'['+i+'] invalid energy-line move buff');
  if(e.op==='recoverOutsideEventNoFinal'&&(!integer(e.maxEnergy)||e.maxEnergy>30||
   e.optional!==true||Object.keys(e).length!==3||
   Object.keys(e).some(k=>!['op','maxEnergy','optional'].includes(k))))
   throw Error(path+'['+i+'] invalid outside event recovery');
  if(e.op==='gainRetireUnlessCharacterEntry'&&Object.keys(e).length!==1)
   throw Error(path+'['+i+'] invalid delayed retirement grant');
  if(['okabeMayuriRestOrRaid','mayuriEntryFork','skuldFollow','okabeZoneEntry'].includes(e.op)&&
   Object.keys(e).length!==1)
   throw Error(path+'['+i+'] invalid printed rest-or-raid sentence');
  if(e.op==='recoverOutsideNamedEnergy'&&(
   typeof e.name!=='string'||!e.name.trim()||e.name.length>80||
   !integer(e.maxEnergy)||e.maxEnergy>30||e.optional!==true||
   (e.anyType!==undefined&&e.anyType!==true)||
   Object.keys(e).length!==(e.anyType===true?5:4)||
   Object.keys(e).some(k=>!['op','name','maxEnergy','optional','anyType'].includes(k))))
   throw Error(path+'['+i+'] invalid named printed-energy outside recovery');
  if(e.op==='activeOwnOne'&&(typeof e.optional!=='boolean'||
   (e.excludeSelf!==undefined&&e.excludeSelf!==true)||
   Object.keys(e).length!==(e.excludeSelf===true?3:2)||
   Object.keys(e).some(k=>!['op','optional','excludeSelf'].includes(k))))
   throw Error(path+'['+i+'] invalid mandatory own ACTIVE');
  if(e.op==='activeOwnColor'&&(
   !['yellow','red','blue','green','purple'].includes(e.color)||
   Object.keys(e).length!==2||
   Object.keys(e).some(k=>!['op','color'].includes(k))))
   throw Error(path+'['+i+'] invalid own-color ACTIVE');
  if(e.op==='drawThenIfTriggerless'&&(
   e.count!==2||e.min!==4||e.extra!==1||Object.keys(e).length!==4||
   Object.keys(e).some(k=>!['op','count','min','extra'].includes(k))))
   throw Error(path+'['+i+'] invalid triggerless extra draw');
  if(e.op==='peekTopTriggerlessMayHand'&&Object.keys(e).some(k=>k!=='op'))
   throw Error(path+'['+i+'] invalid triggerless top look');
  if(e.op==='drawIfOwnTriggerlessAtLeast'&&(
   e.count!==1||!integer(e.min,1)||e.min>8||Object.keys(e).length!==3||
   Object.keys(e).some(k=>!['op','min','count'].includes(k))))
   throw Error(path+'['+i+'] invalid triggerless draw');
  if(e.op==='activeOwnThenFollow'){
   const draw=e.drawIf;
   const drawOk=draw&&typeof draw==='object'&&!Array.isArray(draw)&&
    typeof draw.name==='string'&&!!draw.name.trim()&&draw.name.length<=80&&
    ['yellow','red','blue','green','purple'].includes(draw.colorExcept)&&
    Object.keys(draw).length===2;
   if(typeof e.ifName!=='string'||!e.ifName.trim()||e.ifName.length>80||
    e.thenAp!==1||!drawOk||Object.keys(e).length!==4||
    Object.keys(e).some(k=>!['op','ifName','thenAp','drawIf'].includes(k)))
    throw Error(path+'['+i+'] invalid active follow-up');
  }
  if(e.op==='grantImpactOrDamage'&&(
   e.optional!==true||!['yellow','red','blue','green','purple'].includes(e.color)||
   !integer(e.minEnergy,1)||e.minEnergy>30||e.impact!==1||e.damage!==2||
   Object.keys(e).length!==6||
   Object.keys(e).some(k=>!['op','optional','color','minEnergy','impact','damage'].includes(k))))
   throw Error(path+'['+i+'] invalid impact or damage grant');
  if(e.op==='activeUnraidedRaidGrant'&&(
   e.bp!==1000||e.sniper!==true||Object.keys(e).length!==3||
   Object.keys(e).some(k=>!['op','bp','sniper'].includes(k))))
   throw Error(path+'['+i+'] invalid unraided raid grant');
  if(e.op==='buffNameOrIncludesUntilNext'&&(
   e.optional!==true||typeof e.name!=='string'||!e.name.trim()||e.name.length>80||
   typeof e.includes!=='string'||!e.includes.trim()||e.includes.length>40||
   e.bp!==3000||Object.keys(e).length!==5||
   Object.keys(e).some(k=>!['op','optional','name','includes','bp'].includes(k))))
   throw Error(path+'['+i+'] invalid lasting name buff');
  if(e.op==='optionalRestNamedActiveDraw'&&(
   typeof e.name!=='string'||!e.name.trim()||e.name.length>80||
   Object.keys(e).length!==2||Object.keys(e).some(k=>!['op','name'].includes(k))))
   throw Error(path+'['+i+'] invalid named active rest');
  if(e.op==='deployOrFilterRest'){
   const namesOk=Array.isArray(e.names)&&e.names.length===2&&new Set(e.names).size===2&&
    e.names.every(n=>typeof n==='string'&&!!n.trim()&&n.length<=80);
   const zonesOk=Array.isArray(e.zones)&&e.zones.length===2&&
    e.zones[0]==='hand'&&e.zones[1]==='outside';
   if(!namesOk||!zonesOk||e.orType!=='field'||e.optional!==true||e.outsideDiscard!==true||
    !['yellow','red','blue','green','purple'].includes(e.color)||
    !integer(e.maxEnergy,0)&&e.maxEnergy!==0||e.maxEnergy>30||
    Object.keys(e).length!==8||
    Object.keys(e).some(k=>!['op','color','maxEnergy','optional','names','orType','zones','outsideDiscard'].includes(k)))
    throw Error(path+'['+i+'] invalid hand or outside REST');
  }
  if(e.op==='deployHandRestScaled'&&(
   e.type!=='character'||!['yellow','red','blue','green','purple'].includes(e.color)||
   e.noTrigger!==true||e.baseEnergy!==0||e.perTriggerless!==1||e.optional!==true||
   Object.keys(e).length!==7||
   Object.keys(e).some(k=>!['op','type','color','noTrigger','baseEnergy','perTriggerless','optional'].includes(k))))
   throw Error(path+'['+i+'] invalid scaled hand REST');
  if(e.op==='restEnergySumGrant'){
   const steps=e.thresholds;
   const ok=Array.isArray(steps)&&steps.length===2&&
    steps[0]?.min===4&&steps[0]?.bp===3000&&Object.keys(steps[0]).length===2&&
    steps[1]?.min===8&&steps[1]?.damage===2&&Object.keys(steps[1]).length===2&&
    Object.keys(e).length===2;
   if(!ok)throw Error(path+'['+i+'] invalid energy-sum grant');
  }
  if(e.op==='optionalDiscardReenterRest'&&Object.keys(e).some(k=>k!=='op'))
   throw Error(path+'['+i+'] invalid discard reenter');
  if(e.op==='stripAllUnder'&&(e.optional!==true||Object.keys(e).length!==2||
   Object.keys(e).some(k=>!['op','optional'].includes(k))))
   throw Error(path+'['+i+'] invalid under-card strip');
  if(e.op==='readyApIfOutsideTriggerKinds'&&(e.color!=='blue'||e.maxEnergy!==3||e.min!==3||
   e.excludeSource!==true||Object.keys(e).length!==5||
   Object.keys(e).some(k=>!['op','color','maxEnergy','min','excludeSource'].includes(k))))
   throw Error(path+'['+i+'] invalid outside-trigger AP recovery');
  if(e.op==='restActiveFieldThenDrawDiscard'&&Object.keys(e).length!==1)
   throw Error(path+'['+i+'] invalid active field rest');
  if(e.op==='deployOwnHandActiveNoRaid'){
   const capped=e.maxEnergy!==undefined;
   if(e.type!=='character'||!['blue','green','purple'].includes(e.color)||
    (capped&&(!integer(e.maxEnergy)||e.maxEnergy>30))||
    e.ap!==1||e.optional!==true||Object.keys(e).length!==(capped?6:5)||
    Object.keys(e).some(k=>!['op','type','color','maxEnergy','ap','optional'].includes(k)))
    throw Error(path+'['+i+'] invalid active no-raid hand entry');
  }
  if(e.op==='chooseUpToDistinctOrdered'){
   const ids=(e.options||[]).map(o=>o?.id).join(',');
   const thenOk=(index,op,extra)=>Array.isArray(e.options?.[index]?.then)&&
    e.options[index].then.length===1&&e.options[index].then[0]?.op===op&&extra(e.options[index].then[0]);
   if(e.max!==2||ids!=='active,buff,rest'||Object.keys(e).length!==3||
    Object.keys(e).some(k=>!['op','max','options'].includes(k))||
    e.options.some(o=>Object.keys(o).length!==3||!['id','label','then'].every(k=>k in o)||
     typeof o.label!=='string'||!o.label.trim()||o.label.length>64)||
    !thenOk(0,'activeOwnOne',x=>x.optional===false&&Object.keys(x).length===2)||
    !thenOk(1,'buffOwnField',x=>x.bp===2000&&x.optional===false&&x.excludeSelf===false&&
     x.filter?.field==='type'&&x.filter?.value==='character'&&Object.keys(x).length===5)||
    !thenOk(2,'restOppFrontOne',x=>x.optional===false&&Object.keys(x).length===2))
    throw Error(path+'['+i+'] invalid ordered subset');
   for(const o of e.options)verifyProgram(o.then,path+'['+i+'].options.'+o.id+'.then');
  }
  if(e.op==='choosePrintedOptions'){
   // Up to two different printed sentences. The option ids are not the
   // locked active/buff/rest trio. Settlement stays in printed order, and a
   // when is checked again after the earlier option changes the board.
   // A second profile chooses at most one of two composite sentences.
   // A bare draw plus an unguarded opponent retirement stays illegal.
   const stepOk=step=>{
    const active=step?.op==='activeOwnTrait'&&step.optional===true&&step.max===1&&
     typeof step.trait==='string'&&!!step.trait.trim()&&step.trait.length<=80&&
     Object.keys(step).length===4&&
     Object.keys(step).every(k=>['op','optional','max','trait'].includes(k));
    const bounce=step?.op==='bounceOwnOtherUnderEnergy'&&step.optional===true&&
     integer(step.energy)&&step.energy<=30&&
     typeof step.trait==='string'&&!!step.trait.trim()&&step.trait.length<=80&&
     Array.isArray(step.then)&&step.then.length===1&&
     step.then[0]?.op==='deployOwnHandRestOrRaid'&&
     Object.keys(step).length===5;
    return active||bounce;
   };
   const oneStep=step=>{
    const retireThen=step?.op==='optionalRetireOwnOtherThen'&&
     Array.isArray(step.then)&&step.then.length===2&&Object.keys(step).length===2;
    const opp=step?.op==='retireOppFrontOneUnderBp'&&step.optional===true&&
     integer(step.bp,500)&&step.bp<=50000&&step.bp%500===0&&
     Object.keys(step).length===3;
    return retireThen||opp;
   };
   const optionShape=(stepCheck,requireWhenOnOpp)=>o=>o&&typeof o==='object'&&!Array.isArray(o)&&
    typeof o.id==='string'&&/^[a-z][a-z0-9]{0,15}$/.test(o.id)&&
    typeof o.label==='string'&&!!o.label.trim()&&o.label.length<=80&&
    Array.isArray(o.then)&&o.then.length===1&&stepCheck(o.then[0])&&
    (o.when===undefined||(o.when&&typeof o.when==='object'&&!Array.isArray(o.when)))&&
    (!requireWhenOnOpp||o.then[0]?.op!=='retireOppFrontOneUnderBp'||o.when!==undefined)&&
    (o.then[0]?.op!=='optionalRetireOwnOtherThen'||o.when===undefined)&&
    Object.keys(o).length===(o.when===undefined?3:4)&&
    Object.keys(o).every(k=>['id','label','then','when'].includes(k));
   const ids=(e.options||[]).map(o=>o?.id);
   const shell=e.optional===true&&Array.isArray(e.options)&&e.options.length===2&&
    new Set(ids).size===ids.length&&Object.keys(e).length===4&&
    Object.keys(e).every(k=>['op','max','optional','options'].includes(k));
   const trioStep=step=>{
    const rest=step?.op==='restOppFrontOne'&&step.optional===true&&Object.keys(step).length===2;
    const enter=step?.op==='deployOwnHandActiveOrRaid'&&step.type==='character'&&
     step.color==='yellow'&&typeof step.trait==='string'&&!!step.trait.trim()&&
     step.maxEnergy===null&&step.ap===1&&step.max===1&&step.optional===true&&
     step.requireAffordableEnergy===true&&step.excludeNames===undefined;
    const buff=step?.op==='buffOwnField'&&step.all===true&&step.bp===1000&&
     step.optional===false&&step.excludeSelf===false&&
     step.filter?.field==='type'&&step.filter?.value==='character'&&
     Object.keys(step.filter||{}).length===2&&Object.keys(step).length===6;
    return rest||enter||buff;
   };
   const trioShell=e.optional===true&&Array.isArray(e.options)&&e.options.length===3&&
    e.max===2&&new Set(ids).size===ids.length&&Object.keys(e).length===4&&
    Object.keys(e).every(k=>['op','max','optional','options'].includes(k));
   const duo=shell&&e.max===2&&e.options.every(optionShape(stepOk,false));
   const one=shell&&e.max===1&&e.options.every(optionShape(oneStep,true))&&
    e.options.some(o=>o.then[0]?.op==='optionalRetireOwnOtherThen')&&
    e.options.some(o=>o.then[0]?.op==='retireOppFrontOneUnderBp');
   const trio=trioShell&&e.options.every(optionShape(trioStep,false))&&
    e.options[0].then[0].op==='restOppFrontOne'&&
    e.options[1].then[0].op==='deployOwnHandActiveOrRaid'&&
    e.options[2].then[0].op==='buffOwnField';
   if(!duo&&!one&&!trio)
    throw Error(path+'['+i+'] invalid printed option set');
   for(const o of e.options){
    if(o.when)assertLiveCondition(o.when,path+'['+i+'].options.'+o.id+'.when');
    verifyProgram(o.then,path+'['+i+'].options.'+o.id+'.then');
   }
  }
  if(e.op==='lookTopScript'){
   const colors=['blue','yellow','green','purple','red'];
   const takeOk=t=>{
    if(!t||typeof t!=='object'||Array.isArray(t))return false;
    const keys=Object.keys(t);
    if(t.to==='hand'&&t.eachName===true&&t.publish===true&&
     Array.isArray(t.names)&&t.names.length>=1&&t.names.length<=3&&
     t.names.every(n=>typeof n==='string'&&!!n.trim()&&n.length<=40)&&
     new Set(t.names).size===t.names.length&&keys.length===4&&
     keys.every(k=>['to','eachName','publish','names'].includes(k)))return true;
    if(t.to==='restOrRaid'&&t.type==='character'&&t.max===1&&colors.includes(t.color)&&
     typeof t.trait==='string'&&!!t.trait.trim()&&t.trait.length<=80&&
     keys.length===5&&keys.every(k=>['to','type','max','color','trait'].includes(k)))
     return true;
    if(t.to==='rest'&&t.type==='character'&&t.max===1&&colors.includes(t.color)&&
     typeof t.trait==='string'&&!!t.trait.trim()&&t.trait.length<=80&&
     (t.energyExact===undefined||(integer(t.energyExact)&&t.energyExact<=30))&&
     keys.length===(t.energyExact===undefined?5:6)&&
     keys.every(k=>['to','type','max','color','trait','energyExact'].includes(k)))
     return true;
    if(t.to==='hand'&&t.max===1&&t.publish===false&&
     (t.mandatory===undefined||t.mandatory===true)&&keys.length===(t.mandatory?4:3)&&
     keys.every(k=>['to','max','publish','mandatory'].includes(k)))return true;
    if(t.to==='hand'&&t.max===1&&t.publish===true&&t.type==='character'){
     const named=t.thenDrawIfName!==undefined;
     if((!named||(typeof t.thenDrawIfName==='string'&&!!t.thenDrawIfName.trim()&&
      t.thenDrawIfName.length<=80))&&keys.length===(named?5:4)&&
      keys.every(k=>['to','max','publish','type',...(named?['thenDrawIfName']:[])].includes(k)))
      return true;
    }
    return false;
   };
   const after=e.afterEntered==='discardActive';
   if(!integer(e.count,1)||e.count>10||e.rest!=='bottom'||
    !Array.isArray(e.takes)||![1,2].includes(e.takes.length)||!e.takes.every(takeOk)||
    (e.afterEntered!==undefined&&!after)||
    Object.keys(e).length!==(after?5:4)||
    Object.keys(e).some(k=>!['op','count','rest','takes','afterEntered'].includes(k)))
    throw Error(path+'['+i+'] invalid look script');
  }
  if(e.op==='bottomOwnCharacterThen'){
   if(e.optional!==true||e.max!==1||e.type!=='character'||
    !Array.isArray(e.then)||e.then.length!==1||e.then[0]?.op!=='lookTopScript'||
    Object.keys(e).length!==5||
    Object.keys(e).some(k=>!['op','optional','max','type','then'].includes(k)))
    throw Error(path+'['+i+'] invalid bottom-then look');
   verifyProgram(e.then,path+'['+i+'].then');
  }
  if(e.op==='swapEnergyWithFrontSkip'&&Object.keys(e).length!==1)
   throw Error(path+'['+i+'] invalid energy skip swap');
  if(e.op==='deployOutsideFiltered'&&(
   typeof e.trait!=='string'||!e.trait.trim()||e.trait.length>80||
   ![1,2].includes(e.count)||typeof e.ready!=='boolean'||e.optional!==true||
   (e.maxEnergy!==undefined&&(!integer(e.maxEnergy)||e.maxEnergy>30))||
   (e.color!==undefined&&!['blue','yellow','green','purple','red'].includes(e.color))||
   (e.ap!==undefined&&(!integer(e.ap,1)||e.ap>3))||
   (e.excludeName!==undefined&&(typeof e.excludeName!=='string'||!e.excludeName.trim()||e.excludeName.length>80))||
   Object.keys(e).length!==5+Number(e.maxEnergy!==undefined)+Number(e.color!==undefined)+
    Number(e.ap!==undefined)+Number(e.excludeName!==undefined)||
   Object.keys(e).some(k=>!['op','trait','count','ready','optional','maxEnergy','color','ap','excludeName'].includes(k))))
   throw Error(path+'['+i+'] invalid filtered outside deployment');
  if(e.op==='ifLiveThen'){
   const liveFollow=follow=>{
    const liveDraw=follow?.op==='draw'&&(follow.count===1||follow.count===2)&&
     Object.keys(follow).length===2&&Object.keys(follow).every(k=>k==='op'||k==='count');
    const liveDiscard=follow?.op==='drawDiscard'&&(
     (follow.count===1&&Object.keys(follow).length===2&&
      Object.keys(follow).every(k=>k==='op'||k==='count'))||
     (follow.count===2&&follow.discardCount===1&&Object.keys(follow).length===3&&
      Object.keys(follow).every(k=>k==='op'||k==='count'||k==='discardCount')));
    const reveal=follow?.op==='revealTopTraitOptionalHand'&&
     typeof follow.trait==='string'&&!!follow.trait.trim()&&follow.trait.length<=80&&
     Object.keys(follow).length===2&&Object.keys(follow).every(k=>k==='op'||k==='trait');
    const liveActive=follow?.op==='activeOwnTrait'&&follow.optional===true&&follow.max===1&&
     typeof follow.trait==='string'&&!!follow.trait.trim()&&follow.trait.length<=80&&
     Object.keys(follow).length===4;
    // 自分の効果でレイドしていた場合の【ダメージ（2）】. The live gate is the
    // only reason this grant is queued, so a paid raid never receives it.
    const raidDamage=follow?.op==='grantSelfAttackDamageThisTurn'&&follow.amount===2&&
     Object.keys(follow).length===2&&
     Object.keys(follow).every(k=>k==='op'||k==='amount');
    const sniper=follow?.op==='grantSelfSniperThisTurn'&&Object.keys(follow).length===1;
    const topTake=follow?.op==='takeTopHandRestOutside'&&follow.count===2&&
     Object.keys(follow).length===2;
    const grant=follow?.op==='grantTraitActiveEntryThisTurn'&&
     typeof follow.trait==='string'&&!!follow.trait.trim()&&follow.trait.length<=80&&
     (follow.scope==='next'||follow.scope==='all')&&Object.keys(follow).length===3&&
     Object.keys(follow).every(k=>k==='op'||k==='trait'||k==='scope');
    const liveRetire=follow?.op==='retireOppFrontUnderBp'&&follow.optional===true&&
     integer(follow.bp,500)&&follow.bp<=50000&&follow.bp%500===0&&
     Object.keys(follow).length===3&&
     Object.keys(follow).every(k=>k==='op'||k==='bp'||k==='optional');
    const liveRest=follow?.op==='restOppFrontUnderBp'&&follow.optional===true&&
     integer(follow.bp,500)&&follow.bp<=50000&&follow.bp%500===0&&
     Object.keys(follow).length===3&&
     Object.keys(follow).every(k=>k==='op'||k==='bp'||k==='optional');
    // 自分の効果で登場していた場合の自分 BP. The live gate is the only
    // reason the buff is queued.
    const selfBuff=follow?.op==='buffSelf'&&integer(follow.bp,500)&&follow.bp<=5000&&
     follow.bp%500===0&&Object.keys(follow).length===2&&
     Object.keys(follow).every(k=>k==='op'||k==='bp');
    const liveRecover=follow?.op==='recoverOutsideNamedEnergy'&&follow.optional===true&&
     typeof follow.name==='string'&&!!follow.name.trim()&&follow.name.length<=80&&
     integer(follow.maxEnergy)&&follow.maxEnergy<=30&&Object.keys(follow).length===4;
    const wakeSelf=follow?.op==='activeSelf'&&Object.keys(follow).length===1;
    const liveImpact=follow?.op==='grantChosenImpact'&&integer(follow.maxEnergy)&&
     follow.maxEnergy<=30&&Object.keys(follow).length===2;
    // 攻撃時に次の1回アクティブにならない. The same grant already covers
    // the next start refresh, end refresh, and effect activation.
    const skipActive=follow?.op==='grantSelfSkipNextActive'&&Object.keys(follow).length===1;
    const arrange=follow?.op==='inspectTopArrange'&&follow.count===2&&follow.split===true&&
     Object.keys(follow).length===3&&
     Object.keys(follow).every(k=>k==='op'||k==='count'||k==='split');
    const mayDraw=follow?.op==='optionalDrawOne'&&Object.keys(follow).length===1;
    const liveDown=follow?.op==='enemyBpDown'&&follow.optional===true&&
     integer(follow.bp,500)&&follow.bp<=5000&&follow.bp%500===0&&
     (follow.minBp===undefined||(integer(follow.minBp,0)&&follow.minBp<=50000))&&
     (follow.zone===undefined||follow.zone==='front')&&
     Object.keys(follow).every(k=>['op','bp','optional','minBp','zone'].includes(k));
    const liveDiscount=follow?.op==='nextEligibleHandPlayApDiscount'&&
     follow.filter&&Object.keys(follow).length===2;
    const liveFeast=follow?.op==='mayDiscardActiveFrontBuff'&&follow.count===2&&
     follow.bp===1000&&Object.keys(follow).length===3;
    const liveChoose=follow?.op==='chooseOne';
    const livePay=follow?.op==='optionalPayApThen';
    const liveBpSniper=follow?.op==='grantSelfBpSniper'&&integer(follow.bp,500)&&
     follow.bp<=5000&&follow.bp%500===0&&Object.keys(follow).length===2;
    const liveLook=follow?.op==='inspectTopAnyOutside'&&follow.count===2&&follow.rest==='top'&&
     follow.filter===undefined&&follow.maxOutside===undefined&&Object.keys(follow).length===3;
    const liveDeckTop=follow?.op==='outsideToDeckTop';
    const enteredImpact=follow?.op==='grantSelfImpactThisTurn'&&follow.amount===1&&
     Object.keys(follow).length===2&&
     Object.keys(follow).every(k=>k==='op'||k==='amount')&&
     e.when?.kind==='selfEnteredByOwnEffect';
    return ['buffOwnField','enemyFrontAllBpDown','recoverAp','lookFiltered'].includes(follow?.op)||
     enteredImpact||
     liveDraw||liveDiscard||liveActive||sniper||grant||reveal||raidDamage||topTake||liveRetire||
     liveRest||selfBuff||skipActive||liveDown||liveDiscount||liveFeast||
     liveRecover||wakeSelf||liveImpact||arrange||mayDraw||liveChoose||livePay||liveBpSniper||
     liveLook||liveDeckTop;
   };
   const follow=e.then?.[0];
   const elseStep=e.else?.[0];
   const elseOk=e.else===undefined||(Array.isArray(e.else)&&e.else.length===1&&
    (elseStep?.op==='ifLiveThen'||liveFollow(elseStep)));
   const attackKit=e.when?.kind==='ownNameExists'&&e.when.zone==='field'&&
    e.then?.length===2&&follow?.op==='grantSelfMustBlockThisTurn'&&
    e.then[1]?.op==='grantSelfImpactThisTurn'&&e.else===undefined;
   if(!e.when||!Array.isArray(e.then)||(!attackKit&&(e.then.length!==1||!liveFollow(follow)))||!elseOk||
    Object.keys(e).length!==(e.else===undefined?3:4)||
    Object.keys(e).some(k=>!['op','when','then',...(e.else===undefined?[]:['else'])].includes(k)))
    throw Error(path+'['+i+'] invalid live-condition follow-up');
   assertLiveCondition(e.when,path+'['+i+'].when');
   verifyProgram(e.then,path+'['+i+'].then');
   if(e.else!==undefined)verifyProgram(e.else,path+'['+i+'].else');
  }
  if(e.op==='discardToDraw'&&(
   !integer(e.count,1)||e.count>10||typeof e.optional!=='boolean'||
   Object.keys(e).some(k=>!['op','count','optional'].includes(k))
  ))throw Error(path+'['+i+'] invalid discard cost/draw');
  if(e.op==='retireOppFrontAllUnderBp'&&(
   !integer(e.bp,1)||e.bp>50000||Object.keys(e).some(k=>!['op','bp'].includes(k))
  ))throw Error(path+'['+i+'] invalid simultaneous retirement threshold');
  if(e.op==='buffSelfIfFirstAttack'&&(
   !integer(e.bp,1)||e.bp>5000||Object.keys(e).some(k=>!['op','bp'].includes(k))
  ))throw Error(path+'['+i+'] invalid first-attack buff');
  if(e.op==='recoverOutsideUnderEnergy'&&(
   !integer(e.energy)||e.energy>30||e.optional!==true||
   Object.keys(e).length!==3||
   Object.keys(e).some(k=>!['op','energy','optional'].includes(k))
  ))throw Error(path+'['+i+'] invalid printed-energy outside recovery');
  if(e.op==='bounceOwnOtherUnderEnergy'){
   // 「必要エナジーがN以下の自分の場のキャラを1枚手札に戻してもよい。
   // そうした場合」is one optional field character, including this source
   // when its own printed energy qualifies, then one optional recovery of
   // any card at that same printed energy. The older mandatory bounce still
   // excludes this source and returns the source when nothing else qualifies.
   const energyThen=e.optional===true&&integer(e.energy)&&e.energy<=30&&
    Array.isArray(e.then)&&e.then.length===1&&
    e.then[0]?.op==='recoverOutsideUnderEnergy'&&e.then[0].optional===true&&
    e.then[0].energy===e.energy&&Object.keys(e.then[0]).length===3&&
    Object.keys(e.then[0]).every(k=>['op','energy','optional'].includes(k))&&
    Object.keys(e).length===4&&
    Object.keys(e).every(k=>['op','optional','energy','then'].includes(k));
   // 「必要エナジーがN以下の指定特徴を戻してもよい。そうした場合」は手札から
   // 休息登場、或是休息登場かレイド。trait がない旧形は場外回収のまま。
   const traitThen=e.optional===true&&integer(e.energy)&&e.energy<=30&&
    typeof e.trait==='string'&&!!e.trait.trim()&&e.trait.length<=80&&
    Array.isArray(e.then)&&e.then.length===1&&
    (e.then[0]?.op==='deployOwnHandRestOrRaid'||e.then[0]?.op==='deployOwnHandRest')&&
    Object.keys(e).length===5&&
    Object.keys(e).every(k=>['op','optional','energy','trait','then'].includes(k));
   if(energyThen)verifyProgram(e.then,path+'['+i+'].then');
   else if(traitThen)verifyProgram(e.then,path+'['+i+'].then');
   else if(e.optional===true&&(e.then!==undefined||e.energy!==undefined))
    throw Error(path+'['+i+'] optional energy bounce follow-up must recover one card at that energy');
   else if(e.optional===true){
    if(Object.keys(e).length!==4||Object.keys(e).some(k=>!['op','optional','excludeName','after'].includes(k))||
     typeof e.excludeName!=='string'||!e.excludeName.trim()||e.excludeName.length>80||
     !Array.isArray(e.after)||e.after.length!==1||e.after[0]?.op!=='nextEligibleHandPlayApDiscount')
     throw Error('Invalid optional bounce prerequisite');
    verifyProgram(e.after,path+'['+i+'].after');
   }else if(!integer(e.energy)||e.energy>30||Object.keys(e).some(k=>!['op','energy'].includes(k)))
    throw Error(path+'['+i+'] invalid own bounce');
  }
  if(e.op==='recoverOutsideColorUnderEnergy'&&(
   typeof e.color!=='string'||!e.color.trim()||
   !integer(e.energy)||e.energy<0||e.energy>30||
   typeof e.optional!=='boolean'||
   Object.keys(e).some(k=>!['op','color','energy','optional'].includes(k))
  ))throw Error(path+'['+i+'] invalid color+energy recovery');
  if(e.op==='enemyFrontAllBpDown'&&(
   !integer(e.bp,1)||e.bp>5000||
   (e.minBp!==undefined&&(!integer(e.minBp,0)||e.minBp>50000))||
   (e.maxBp!==undefined&&(!integer(e.maxBp,0)||e.maxBp>50000))||
   (e.minBp!==undefined&&e.maxBp!==undefined&&e.minBp>e.maxBp)||
   Object.keys(e).some(k=>!['op','bp','minBp','maxBp'].includes(k))
  ))throw Error(path+'['+i+'] invalid simultaneous BP reduction');
  if(e.op==='buffOwnTraitAllTurn'&&(
   typeof e.trait!=='string'||!e.trait.trim()||
   !integer(e.bp,1)||e.bp>5000||
   (e.excludeSelf!==undefined&&e.excludeSelf!==true)||
   Object.keys(e).some(k=>!['op','trait','bp','excludeSelf'].includes(k))
  ))throw Error(path+'['+i+'] invalid all-trait temporary BP');
  if(e.op==='moveEnergyTraitToFront'){
   const named=typeof e.trait==='string'&&!!e.trait.trim()&&e.trait.length<=80&&
    Object.keys(e).length===2&&Object.keys(e).every(k=>k==='op'||k==='trait');
   const frontOne=e.trait===null&&e.max===1&&e.whenSelf==='front'&&e.optional===true&&
    Object.keys(e).length===5&&
    Object.keys(e).every(k=>['op','trait','max','whenSelf','optional'].includes(k));
   if(!(named||frontOne))throw Error(path+'['+i+'] invalid energy-line trait move');
  }
  if(e.op==='buffOwnField'){
   const headFilter=e.filter;
   const headPrintedBp=!!headFilter&&headFilter.field==='bp'&&integer(headFilter.value,0)&&headFilter.value<=50000&&headFilter.value%500===0;
   const headTextual=!!headFilter&&['name','trait','color','type','nameIncludes'].includes(headFilter.field)&&
    typeof headFilter.value==='string'&&!!headFilter.value.trim()&&
    (headFilter.field!=='type'||V2_CARD_TYPES.includes(headFilter.value));
   const headBad=!headFilter||typeof headFilter!=='object'||Array.isArray(headFilter)||Object.keys(headFilter).length!==2||
    !(headPrintedBp||headTextual)||
    !integer(e.bp,1)||e.bp>5000||
    typeof e.optional!=='boolean'||typeof e.excludeSelf!=='boolean'||
    (e.color!==undefined&&!['blue','yellow','green','purple','red'].includes(e.color))||
    (e.untilName!==undefined&&(typeof e.untilName!=='string'||!e.untilName.trim()||e.untilName.length>80))||
    (e.moveIfEnergy!==undefined&&e.moveIfEnergy!==true)||
    (e.fieldBonusName!==undefined||e.fieldBonusBp!==undefined||e.drawIfName!==undefined||
     e.damagePlusIfName!==undefined||e.impactPlus!==undefined)||
    Object.keys(e).some(k=>!['op','filter','bp','optional','excludeSelf','color','untilName','moveIfEnergy','fieldBonusName','fieldBonusBp','drawIfName','damagePlusIfName','impactPlus'].includes(k));
   const one=x=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===2&&
    ['name','trait','color','type','nameIncludes'].includes(x.field)&&
    typeof x.value==='string'&&!!x.value.trim()&&x.value.length<=80&&
    (x.field!=='type'||V2_CARD_TYPES.includes(x.value));
   const f=e.filter,also=e.also;
   const printedBp=!!f&&typeof f==='object'&&!Array.isArray(f)&&Object.keys(f).length===2&&
    f.field==='bp'&&integer(f.value,0)&&f.value<=50000&&f.value%500===0;
   const energyCap=!!f&&typeof f==='object'&&!Array.isArray(f)&&Object.keys(f).length===2&&
    f.field==='printedRequiredEnergyAtMost'&&integer(f.value)&&f.value<=30;
   const printedAtMost=!!f&&typeof f==='object'&&!Array.isArray(f)&&Object.keys(f).length===2&&
    f.field==='printedBpAtMost'&&integer(f.value,0)&&f.value<=50000&&f.value%500===0;
   const v2Bad=!(printedBp||one(f)||energyCap||printedAtMost)||(also!==undefined&&(!one(also)||also.field===f.field))||
    !integer(e.bp,1)||e.bp>5000||
    typeof e.optional!=='boolean'||typeof e.excludeSelf!=='boolean'||
    (e.zone!==undefined&&e.zone!=='front')||
    (e.attackEndRetire!==undefined&&e.attackEndRetire!==true)||
    ((e.bonusNames!==undefined||e.bonusBp!==undefined)&&!(
     Array.isArray(e.bonusNames)&&e.bonusNames.length>=1&&e.bonusNames.length<=4&&
     e.bonusNames.every(n=>typeof n==='string'&&!!n.trim()&&n.length<=80)&&
     new Set(e.bonusNames).size===e.bonusNames.length&&
     integer(e.bonusBp,e.bp+1)&&e.bonusBp<=5000))||
    (e.impactIfName!==undefined&&(typeof e.impactIfName!=='string'||!e.impactIfName.trim()||
     e.impactIfName.length>80||e.impactIf!==undefined||e.bonusNames!==undefined))||
    (e.impactIf!==undefined&&(e.bonusNames!==undefined||e.impactIfName!==undefined))||
    ((e.conditionalImpactName!==undefined||e.conditionalImpactMinBp!==undefined)&&!(
     typeof e.conditionalImpactName==='string'&&!!e.conditionalImpactName.trim()&&
     e.conditionalImpactName.length<=80&&
     integer(e.conditionalImpactMinBp,500)&&e.conditionalImpactMinBp<=50000&&
     e.conditionalImpactMinBp%500===0&&e.impactIfName===undefined&&e.impactIf===undefined))||
    (e.max!==undefined&&!((e.max===2||e.max===3)&&e.optional===true))||
    (e.all!==undefined&&e.all!==true)||
    ((e.fieldBonusName!==undefined||e.fieldBonusBp!==undefined)&&!(
     typeof e.fieldBonusName==='string'&&!!e.fieldBonusName.trim()&&e.fieldBonusName.length<=80&&
     integer(e.fieldBonusBp,e.bp+1)&&e.fieldBonusBp<=5000&&e.fieldBonusBp%500===0))||
    (e.drawIfName!==undefined&&(typeof e.drawIfName!=='string'||!e.drawIfName.trim()||e.drawIfName.length>80))||
    (e.damagePlusIfName!==undefined&&(typeof e.damagePlusIfName!=='string'||!e.damagePlusIfName.trim()||
     e.damagePlusIfName.length>80))||
    (e.impactPlus!==undefined&&e.impactPlus!==1)||
    (e.oppMustBlockIfName!==undefined&&(typeof e.oppMustBlockIfName!=='string'||
     !e.oppMustBlockIfName.trim()||e.oppMustBlockIfName.length>80))||
    (e.activeIfFrontHasAllNames!==undefined&&!(
     Array.isArray(e.activeIfFrontHasAllNames)&&e.activeIfFrontHasAllNames.length>=2&&
     e.activeIfFrontHasAllNames.length<=4&&
     new Set(e.activeIfFrontHasAllNames).size===e.activeIfFrontHasAllNames.length&&
     e.activeIfFrontHasAllNames.every(n=>typeof n==='string'&&!!n.trim()&&n.length<=80)))||
    (e.impactPlusIfNames!==undefined&&!(Array.isArray(e.impactPlusIfNames)&&
     e.impactPlusIfNames.length>=1&&e.impactPlusIfNames.length<=4&&
     new Set(e.impactPlusIfNames).size===e.impactPlusIfNames.length&&
     e.impactPlusIfNames.every(n=>typeof n==='string'&&!!n.trim()&&n.length<=80)&&
     e.impactPlus===undefined))||
    Object.keys(e).some(k=>!['op','filter','also','bp','optional','excludeSelf','zone','bonusNames','bonusBp','attackEndRetire','impactIfName','impactIf','conditionalImpactName','conditionalImpactMinBp','max','all','fieldBonusName','fieldBonusBp','drawIfName','damagePlusIfName','impactPlus','oppMustBlockIfName','impactPlusIfNames','activeIfFrontHasAllNames'].includes(k));
   const traitOr=Array.isArray(e.traitsAny)&&e.traitsAny.length===2&&
    new Set(e.traitsAny).size===2&&
    e.traitsAny.every(t=>typeof t==='string'&&!!t.trim()&&t.length<=80&&t===t.trim())&&
    e.filter===undefined&&e.also===undefined&&integer(e.bp,1)&&e.bp<=5000&&
    e.optional===false&&e.excludeSelf===false&&Object.keys(e).length===5&&
    Object.keys(e).every(k=>['op','traitsAny','bp','optional','excludeSelf'].includes(k));
   if(headBad&&v2Bad&&!traitOr)
    throw Error(path+'['+i+'] invalid own-field BP choice');
   if(!v2Bad&&e.impactIf)assertLiveCondition(e.impactIf,path+'['+i+'].impactIf');
  }
  if(e.op==='buffOwnCurrentBp'&&(
   !integer(e.minBp,500)||e.minBp>50000||e.minBp%500!==0||
   !integer(e.bp,1)||e.bp>5000||
   typeof e.optional!=='boolean'||typeof e.excludeSelf!=='boolean'||
   Object.keys(e).length!==5||
   Object.keys(e).some(k=>!['op','minBp','bp','optional','excludeSelf'].includes(k))))
   throw Error(path+'['+i+'] invalid current-BP own buff');
  if(e.op==='buffEitherOther'&&(
   !integer(e.bp,1)||e.bp>5000||e.optional!==true||
   Object.keys(e).length!==3||
   Object.keys(e).some(k=>!['op','bp','optional'].includes(k))
  ))throw Error(path+'['+i+'] invalid either-field BP choice');
  if(e.op==='removeNamedOutsideActive'&&(
   typeof e.name!=='string'||!e.name.trim()||e.name.length>80||
   Object.keys(e).length!==2||
   Object.keys(e).some(k=>!['op','name'].includes(k))
  ))throw Error(path+'['+i+'] invalid named outside removal');
  if(e.op==='payHandOrRestForNamed'&&(
   typeof e.name!=='string'||!e.name.trim()||e.name.length>80||
   Object.keys(e).length!==2||
   Object.keys(e).some(k=>!['op','name'].includes(k))
  ))throw Error(path+'['+i+'] invalid hand-or-rest named recovery');
  if(e.op==='returnPrintedActiveBuff'&&(
   typeof e.name!=='string'||!e.name.trim()||e.name.length>80||
   !['blue','yellow','green','purple','red'].includes(e.color)||
   !integer(e.energy)||e.energy>30||
   !integer(e.bp,1)||e.bp>5000||
   Object.keys(e).length!==5||
   Object.keys(e).some(k=>!['op','name','color','energy','bp'].includes(k))
  ))throw Error(path+'['+i+'] invalid printed return then active');
  if(e.op==='buffOwnTrait'&&(
   typeof e.trait!=='string'||!e.trait.trim()||
   !integer(e.bp,1)||e.bp>5000||e.optional!==true||
   Object.keys(e).some(k=>!['op','trait','bp','optional'].includes(k))
  ))throw Error(path+'['+i+'] invalid optional trait BP boost');
  if(e.op==='drawIfRaidUnderFacedown'&&Object.keys(e).some(k=>k!=='op'))
   throw Error(path+'['+i+'] unsupported conditional Raid draw options');
  if(e.op==='retireOppFrontIfFacedown'&&(
   !integer(e.bp,1)||e.bp>50000||e.optional!==true||
   Object.keys(e).some(k=>!['op','bp','optional'].includes(k))
  ))throw Error(path+'['+i+'] invalid facedown retirement effect');
  if(e.op==='conditionalBounceOrRetireByOwnOutsideNames'&&(
   !integer(e.bp,1)||e.bp>50000||!integer(e.min,1)||e.min>200||
   !Array.isArray(e.names)||e.names.length<1||e.names.length>8||
   e.names.some(n=>typeof n!=='string'||!n.trim()||n.length>80)||
   new Set(e.names).size!==e.names.length||
   Object.keys(e).length!==4||
   Object.keys(e).some(k=>!['op','bp','min','names'].includes(k))
  ))throw Error(path+'['+i+'] invalid conditional named OUTSIDE effect');
  if(e.op==='retireOppFrontOneUnderBp'){
   const ladder=e.nameLadder;
   const plain=!ladder&&e.optional===true&&Object.keys(e).length===3&&
    Object.keys(e).every(k=>['op','bp','optional'].includes(k));
   const mandatory=!ladder&&!e.fieldRaise&&e.optional===false&&e.must===true&&
    e.frontEnergyRaise===undefined&&
    Object.keys(e).length===4&&
    Object.keys(e).every(k=>['op','bp','optional','must'].includes(k));
   const stepsOk=!!ladder&&ladder.zone==='front'&&
    Array.isArray(ladder.names)&&ladder.names.length>=2&&ladder.names.length<=4&&
    new Set(ladder.names).size===ladder.names.length&&
    ladder.names.every(n=>typeof n==='string'&&!!n.trim()&&n.length<=80)&&
    Array.isArray(ladder.steps)&&ladder.steps.length>=1&&ladder.steps.length<=3&&
    ladder.steps.every((step,index)=>step&&step.present===index+1&&
     integer(step.bp,1)&&step.bp>e.bp&&step.bp<=50000&&
     (index===0||step.bp>ladder.steps[index-1].bp)&&
     Object.keys(step).length===2&&Object.keys(step).every(k=>['present','bp'].includes(k)))&&
    Object.keys(ladder).length===3&&
    Object.keys(ladder).every(k=>['zone','names','steps'].includes(k))&&
    Object.keys(e).length===4&&
    Object.keys(e).every(k=>['op','bp','optional','nameLadder'].includes(k));
   const raise=e.fieldRaise;
   const raised=!!raise&&e.optional===false&&raise.zone==='field'&&
    typeof raise.name==='string'&&!!raise.name.trim()&&raise.name.length<=80&&
    raise.name===raise.name.trim()&&integer(raise.bp,e.bp+1)&&raise.bp<=50000&&
    Object.keys(raise).length===3&&Object.keys(raise).every(k=>['zone','name','bp'].includes(k))&&
    Object.keys(e).length===4&&
    Object.keys(e).every(k=>['op','bp','optional','fieldRaise'].includes(k));
   const scaled=e.frontEnergyRaise===1000&&e.optional===true&&!ladder&&!raise&&
    Object.keys(e).length===4&&
    Object.keys(e).every(k=>['op','bp','optional','frontEnergyRaise'].includes(k));
   if(!integer(e.bp,1)||e.bp>50000||!(plain||stepsOk||raised||scaled||mandatory)||
    ((plain||stepsOk)&&e.optional!==true))
    throw Error(path+'['+i+'] invalid optional BP-limited opponent retirement');
  }
  if(e.op==='retireOppFrontOne'){
   const bare=Object.keys(e).length===1;
   const optional=e.optional===true&&(e.entry===undefined||e.entry==='ownEffect')&&
    Object.keys(e).length===2+Number(e.entry!==undefined)&&
    Object.keys(e).every(k=>['op','optional','entry'].includes(k));
   if(!(bare||optional))
    throw Error(path+'['+i+'] invalid optional opponent front retirement');
  }
  if(e.op==='grantOppBelowPrintedBlock'&&(
   e.optional!==true||e.zone!=='field'||e.until!=='endOfTurn'||
   Object.keys(e).length!==4||
   Object.keys(e).some(k=>!['op','optional','zone','until'].includes(k))))
   throw Error(path+'['+i+'] invalid below-printed block grant');
  if(e.op==='mayDrawDiscard'&&(
   e.discardCount!==1||Object.keys(e).length!==2||
   Object.keys(e).some(k=>!['op','discardCount'].includes(k))))
   throw Error(path+'['+i+'] invalid optional draw then discard');
  if(e.op==='recoverOutsideCharacterUnderEnergy'&&(
   !integer(e.energy)||e.energy>30||typeof e.optional!=='boolean'||
   Object.keys(e).length!==3||
   Object.keys(e).some(k=>!['op','energy','optional'].includes(k))))
   throw Error(path+'['+i+'] invalid character energy recovery');
  if(e.op==='payApDiscardOutsideRaid'&&(
   e.ap!==1||!['blue','yellow','green','purple','red'].includes(e.color)||
   !integer(e.energy,1)||e.energy>30||typeof e.name!=='string'||!e.name.trim()||
   e.name.length>80||Object.keys(e).length!==5||
   Object.keys(e).some(k=>!['op','ap','color','energy','name'].includes(k))))
   throw Error(path+'['+i+'] invalid AP discard outside Raid');
  if(e.op==='drawTuckHandUnder'&&(
   e.count!==1||Object.keys(e).length!==2||
   Object.keys(e).some(k=>!['op','count'].includes(k))))
   throw Error(path+'['+i+'] invalid attack draw and hand tuck');
  if(e.op==='chainRaidHand'&&(
   e.optional!==true||!integer(e.facedown,1)||e.facedown>4||
   !['blue','yellow','green','purple','red'].includes(e.color)||
   !integer(e.energy,1)||e.energy>30||typeof e.name!=='string'||!e.name.trim()||
   e.name.length>80||Object.keys(e).length!==6||
   Object.keys(e).some(k=>!['op','optional','facedown','color','energy','name'].includes(k))))
   throw Error(path+'['+i+'] invalid attack-end chain Raid');
  if(e.op==='retireOppFrontRest'&&(
   e.optional!==true||e.ownTurnOnly!==true||
   Object.keys(e).length!==3||
   Object.keys(e).some(k=>!['op','optional','ownTurnOnly'].includes(k))
  ))throw Error(path+'['+i+'] invalid rested front retirement');
  // Up to one opposing FRONT character at or below a live BP. Return uses
  // the shared Q62 bounce, so it is not a retirement profile.
  if(e.op==='bounceOppFrontOneUnderBp'){
   const fixed=integer(e.bp,1)&&e.bp<=50000&&e.optional===true&&
    e.perOutsideEvents===undefined&&e.orAtLeast===undefined&&Object.keys(e).length===3&&
    Object.keys(e).every(k=>['op','bp','optional'].includes(k));
   const band=integer(e.bp,1)&&e.bp<=50000&&e.optional===true&&
    integer(e.orAtLeast,500)&&e.orAtLeast<=50000&&e.orAtLeast%500===0&&e.orAtLeast>e.bp&&
    e.perOutsideEvents===undefined&&Object.keys(e).length===4&&
    Object.keys(e).every(k=>['op','bp','optional','orAtLeast'].includes(k));
   const scaled=e.bp===undefined&&e.orAtLeast===undefined&&e.perOutsideEvents===1000&&e.optional===true&&
    Object.keys(e).length===3&&
    Object.keys(e).every(k=>['op','optional','perOutsideEvents'].includes(k));
   const namedScale=e.scale;
   const distinct=e.bp===undefined&&e.orAtLeast===undefined&&e.perOutsideEvents===undefined&&
    e.optional===true&&namedScale&&typeof namedScale==='object'&&!Array.isArray(namedScale)&&
    ['yellow','blue','red','green','purple'].includes(namedScale.color)&&
    typeof namedScale.trait==='string'&&!!namedScale.trait.trim()&&namedScale.trait.length<=80&&
    namedScale.per===1000&&Object.keys(namedScale).length===3&&
    Object.keys(namedScale).every(k=>['color','trait','per'].includes(k))&&
    Object.keys(e).length===3&&
    Object.keys(e).every(k=>['op','optional','scale'].includes(k));
   if(!fixed&&!band&&!scaled&&!distinct)throw Error(path+'['+i+'] invalid optional BP-limited opponent return');
  }
  if(e.op==='stripOppRaidTop'&&(e.optional!==true||Object.keys(e).length!==2||Object.keys(e).some(k=>!['op','optional'].includes(k))))throw Error(path+'['+i+'] invalid optional opponent RAID-top strip');
  if(e.op==='ownLifeToOutside'&&Object.keys(e).length!==1)
   throw Error(path+'['+i+'] invalid own life to outside');
  if(e.op==='optionalRetireThenProgram'){
   const activeOnly=e.cardType==='field'&&e.after?.length===1&&
    e.after[0]?.op==='activeSelf'&&Object.keys(e.after[0]).length===1;
   const searchTail=e.after?.at(-1)?.op==='searchTopUpToTwoBottom';
   if(e.optional!==true||!['character','field'].includes(e.cardType)||
    !Array.isArray(e.after)||e.after.length<1||e.after.length>2||
    !(searchTail||activeOnly)||
    (e.after.length===2&&(e.cardType!=='field'||e.after[0]?.op!=='activeSelfIf'))||
    Object.keys(e).length!==4||
    Object.keys(e).some(k=>!['op','optional','cardType','after'].includes(k)))
    throw Error(path+'['+i+'] invalid optional retirement continuation');
   verifyProgram(e.after,path+'['+i+'].after');
  }
  if(e.op==='activeOwnTrait'&&(
   typeof e.trait!=='string'||!e.trait.trim()||e.trait.length>80||
   e.optional!==true||e.max!==1||Object.keys(e).length!==4||
   Object.keys(e).some(k=>!['op','trait','optional','max'].includes(k))))
   throw Error(path+'['+i+'] invalid own-trait ACTIVE');
  if(e.op==='retireSourceOnPhaseEnd'&&Object.keys(e).length!==1)throw Error(path+'['+i+'] invalid phase self retirement');
  if(e.op==='retireOwnCharacterOne'){
   const drawAfter=e.after?.length===1&&e.after[0]?.op==='draw'&&
    Number.isInteger(e.after[0].count)&&e.after[0].count>=1&&e.after[0].count<=5&&
    Object.keys(e.after[0]).every(k=>k==='op'||k==='count');
   // Printed 「他のキャラ」 excludes the source. A plain draw follow-up stays
   // the older profile that may select this character.
   const legacyDraw=drawAfter&&e.excludeSelf===undefined;
   const otherThenDraw=drawAfter&&e.excludeSelf===true;
   const otherThenField=e.excludeSelf===true&&e.after?.length===1&&
    e.after[0]?.op==='deployNamedFromZones'&&
    e.after[0].cardType==='field'&&e.after[0].line==='energy'&&
    e.after[0].ready===true;
   if(e.optional!==true||!Array.isArray(e.after)||
    !(legacyDraw||otherThenDraw||otherThenField)||
    Object.keys(e).length!==((otherThenField||otherThenDraw)?4:3)||
    Object.keys(e).some(k=>!['op','optional','after','excludeSelf'].includes(k)))
    throw Error(path+'['+i+'] invalid own character retirement and follow-up');
   verifyProgram(e.after,path+'['+i+'].after');
  }
  if(e.op==='retireOwnTraitFollow'){
   const follow=e.follow;
   const traitOk=typeof e.trait==='string'&&!!e.trait.trim()&&e.trait.length<=80;
   const under=!!follow&&follow.kind==='underBpDraw'&&follow.draw===1&&
    Object.keys(follow).length===2&&Object.keys(follow).every(k=>['kind','draw'].includes(k));
   const pair=!!follow&&follow.kind==='drawActivePair'&&follow.draw===1&&follow.max===2&&
    integer(follow.ap)&&follow.ap<=3&&
    ['red','blue','yellow','green','purple'].includes(follow.color)&&
    typeof follow.name==='string'&&!!follow.name.trim()&&follow.name.length<=80&&
    typeof follow.trait==='string'&&!!follow.trait.trim()&&follow.trait.length<=80&&
    Object.keys(follow).length===7&&
    Object.keys(follow).every(k=>['kind','draw','max','ap','color','name','trait'].includes(k));
   const search=!!follow&&follow.kind==='searchTop'&&
    integer(follow.count,1)&&follow.count<=5&&[1,2].includes(follow.max)&&
    follow.rest==='bottom'&&['any','all'].includes(follow.logic)&&
    Array.isArray(follow.filters)&&follow.filters.length>=1&&follow.filters.length<=3&&
    follow.filters.every(validPrintedLookFilter)&&
    new Set(follow.filters.map(f=>f.field+':'+f.value)).size===follow.filters.length&&
    Object.keys(follow).length===6&&
    Object.keys(follow).every(k=>['kind','count','max','rest','logic','filters'].includes(k));
   if(typeof e.optional!=='boolean'||!traitOk||!(under||pair||search)||
    Object.keys(e).length!==4||
    Object.keys(e).some(k=>!['op','optional','trait','follow'].includes(k)))
    throw Error(path+'['+i+'] invalid trait retirement follow-up');
  }
  if(e.op==='retireOwnFieldOne'&&(e.optional!==true||
    Object.keys(e).some(k=>!['op','optional'].includes(k))))
    throw Error(path+'['+i+'] invalid optional own field retirement');
   if(e.op==='restSilenceOppFrontIfOwnOutsideField'&&(
    e.optional!==true||Object.keys(e).some(k=>!['op','optional'].includes(k))
   ))throw Error(path+'['+i+'] invalid conditional printed silence');
   if(e.op==='restOrRetireOppFrontByLife'&&(
    !integer(e.bp,1)||e.bp>50000||!integer(e.lifeAtMost,0)||e.lifeAtMost>20||
    typeof e.optional!=='boolean'||
    Object.keys(e).some(k=>!['op','bp','lifeAtMost','optional'].includes(k))
   ))throw Error(path+'['+i+'] invalid LIFE-gated REST or retirement');
   if(e.op==='skipNextActiveOppRest'&&(
   typeof e.optional!=='boolean'||
   (e.frontOnly!==undefined&&e.frontOnly!==true)||
   Object.keys(e).some(k=>!['op','optional','frontOnly'].includes(k))
  ))throw Error(path+'['+i+'] invalid existing-REST ACTIVE skip');
  if(e.op==='nextEligibleHandPlayApDiscount'){
   const usedEvent=e.fromUsedEvent===true;
   if((e.fromUsedEvent!==undefined&&!usedEvent)||
    Object.keys(e).length!==(usedEvent?3:2)||!Object.hasOwn(e,'filter'))
    throw Error('Invalid hand discount operation');
   validatePrintedPlayFilter(e.filter);
  }
  if(e.op==='grantTraitActiveEntryThisTurn'&&(
   typeof e.trait!=='string'||!e.trait.trim()||e.trait.length>80||
   !['next','all'].includes(e.scope)||Object.keys(e).length!==3||
   Object.keys(e).some(k=>!['op','trait','scope'].includes(k))))
   throw Error(path+'['+i+'] invalid trait active-entry grant');
  if(e.op==='optionalRemoveOwnOtherThen'){
   if(Object.keys(e).length!==2||!Array.isArray(e.then)||e.then.length!==1||
    e.then[0]?.op!=='chooseOne')
    throw Error(path+'['+i+'] invalid optional own-character removal');
   verifyProgram(e.then,path+'['+i+'].then');
  }
  if(e.op==='buffOwnOtherTraitUpTo'&&(
   typeof e.trait!=='string'||!e.trait.trim()||e.trait.length>80||
   !integer(e.bp,1)||e.bp>5000||e.max!==2||
   Object.keys(e).length!==4||
   Object.keys(e).some(k=>!['op','trait','bp','max'].includes(k))
  ))throw Error(path+'['+i+'] invalid up-to-two other-trait BP');
  if(e.op==='activeApIfNameEntered'&&(
   typeof e.name!=='string'||!e.name.trim()||e.name.length>80||
   Object.keys(e).length!==2||Object.keys(e).some(k=>!['op','name'].includes(k))
  ))throw Error(path+'['+i+'] invalid named-entry AP recovery');
  if(e.op==='grantFrontEnergyOwnOtherFrontTrait'&&(
    e.optional!==true||e.until!=='thisTurn'||
    typeof e.trait!=='string'||!e.trait.trim()||e.trait.length>80||
    Object.keys(e).length!==4||
    Object.keys(e).some(k=>!['op','optional','until','trait'].includes(k))
   ))throw Error(path+'['+i+'] invalid temporary FRONT generation grant');
  // Same protection choice for EVENT and character sources, with optional
  // name-based follow-up AP activation. Source/UID checks live in reducer.
  if(e.op==='grantOwnFrontChoiceProtection'&&(
    !['any','character','trigger'].includes(e.scope)||
    e.until!=='nextOwnStart'||e.optional!==false||
    !(e.apRecoveryOnName===null||
      typeof e.apRecoveryOnName==='string'&&
      !!e.apRecoveryOnName.trim()&&e.apRecoveryOnName.length<=80)||
    Object.keys(e).length!==5||
    Object.keys(e).some(k=>!['op','scope','until','optional','apRecoveryOnName'].includes(k))
   ))throw Error(path+'['+i+'] invalid FRONT choice protection grant');
  if(e.op==='grantNamedFieldProtection'&&(
    e.scope!=='characterOrTrigger'||e.until!=='nextOwnStart'||e.optional!==true||
    typeof e.name!=='string'||!e.name.trim()||e.name.length>80||
    Object.keys(e).length!==5||
    Object.keys(e).some(k=>!['op','name','scope','optional','until'].includes(k))
   ))throw Error(path+'['+i+'] invalid named field protection');
  if(e.op==='grantSelectionApTaxOwnOtherTrait'&&(
    e.optional!==true||e.until!=='nextOpponentTurn'||
    typeof e.trait!=='string'||!e.trait.trim()||e.trait.length>80||
    Object.keys(e).length!==4||
    Object.keys(e).some(k=>!['op','optional','until','trait'].includes(k))
   ))throw Error(path+'['+i+'] invalid shared targeting AP tax grant');
   if(e.op==='forbidAttackOppFrontOne'){
   const classic=e.optional===true&&e.ownTurnOnly===true&&e.until==='nextOwnTurnStart'&&
    e.when===undefined&&Object.keys(e).length===4&&
    Object.keys(e).every(k=>['op','optional','ownTurnOnly','until'].includes(k));
   const named=!classic&&e.optional===true&&e.ownTurnOnly===undefined&&
    e.until==='nextOwnTurnStart'&&e.when?.kind==='ownNameExists'&&
    e.when.turn==='any'&&e.when.zone==='field'&&e.when.excludeSelf===false&&
    typeof e.when.name==='string'&&!!e.when.name.trim()&&e.when.name.length<=80&&
    Object.keys(e).length===4&&
    Object.keys(e).every(k=>['op','optional','until','when'].includes(k));
   if(!classic&&!named)throw Error(path+'['+i+'] invalid temporary attack prohibition');
   if(named)assertLiveCondition(e.when,path+'['+i+'].when');
  }
  if(e.op==='restOppFrontByOutsideEvents'&&(
   e.min!==4||e.skipMin!==8||e.optional!==true||Object.keys(e).length!==4||
   Object.keys(e).some(k=>!['op','min','skipMin','optional'].includes(k))))
   throw Error(path+'['+i+'] unsupported outside-event front rest');
  if(e.op==='grantPrintedLock'&&(
   e.optional!==true||e.until!=='nextOwnTurnStart'||
   Object.keys(e).length!==3||
   Object.keys(e).some(k=>!['op','optional','until'].includes(k))))
   throw Error(path+'['+i+'] invalid printed lock');
  if(e.op==='drawRemoveIfName'&&(
   e.draw!==2||typeof e.name!=='string'||!e.name.trim()||e.name.length>80||
   !Array.isArray(e.zones)||e.zones.length!==2||e.zones[0]!=='field'||
   e.zones[1]!=='removed'||Object.keys(e).length!==4||
   Object.keys(e).some(k=>!['op','name','draw','zones'].includes(k))))
   throw Error(path+'['+i+'] invalid named draw removal');
  if(e.op==='oppFrontRestBranch'){
   const keys=Object.keys(e);
   const nameOk=typeof e.name==='string'&&!!e.name.trim()&&e.name.length<=80;
   const restDraw=typeof e.optional==='boolean'&&e.base==='rest'&&e.instead==='restSkipDraw'&&
    e.bp===undefined&&nameOk&&keys.length===5&&
    keys.every(k=>['op','optional','name','base','instead'].includes(k));
   const capped=e.optional===false&&e.base==='restSkip'&&e.instead==='retire'&&
    integer(e.bp,1)&&e.bp<=50000&&nameOk&&keys.length===6&&
    keys.every(k=>['op','optional','bp','name','base','instead'].includes(k));
   if(!restDraw&&!capped)throw Error(path+'['+i+'] invalid front rest branch');
  }
  if(e.op==='restOppFrontOne'){
   const when=e.skipWhen;
   const namedSkip=when?.kind==='ownNameAndOutsideEvents'&&
    when.turn==='any'&&typeof when.name==='string'&&!!when.name.trim()&&when.name.length<=80&&
    integer(when.min,1)&&when.min<=20&&Object.keys(when).length===4;
   // Q2232: 「それ」 is the character chosen by this rest. The skip is
   // attached only when this entry was the controller's own effect raid.
   const raidSkip=when?.kind==='selfOwnEffectRaid'&&when.turn==='any'&&
    Object.keys(when).length===2;
   const whenOk=!when||(e.skipNextActive===undefined&&(namedSkip||raidSkip));
   if(typeof e.optional!=='boolean'||!whenOk||
    (e.skipNextActive!==undefined&&e.skipNextActive!==true)||
    (e.drawIfNoRaid!==undefined&&e.drawIfNoRaid!==true)||
    (e.entry!==undefined&&e.entry!=='ownCharacter')||
    Object.keys(e).some(k=>!['op','optional','skipNextActive','skipWhen','entry','drawIfNoRaid'].includes(k)))
    throw Error(path+'['+i+'] invalid uncapped opponent REST target');
   if(raidSkip)assertLiveCondition(when,path+'['+i+'].skipWhen');
  }
  if(e.op==='returnOtherActiveThenHandActive'&&(
   typeof e.excludeName!=='string'||!e.excludeName.trim()||e.excludeName.length>80||
   e.optional!==true||!['red','yellow','green','blue','purple'].includes(e.color)||
   !integer(e.maxEnergy)||e.maxEnergy>30||!integer(e.ap,1)||e.ap>3||
   Object.keys(e).length!==6||
   Object.keys(e).some(k=>!['op','excludeName','optional','color','maxEnergy','ap'].includes(k))))
   throw Error(path+'['+i+'] invalid active return then hand entry');
  if(e.op==='payHandOutsideIfFrontOpen'&&(
   !integer(e.bp,500)||e.bp>5000||e.bp%500!==0||Object.keys(e).length!==2||
   Object.keys(e).some(k=>!['op','bp'].includes(k))))
   throw Error(path+'['+i+'] invalid front-open hand payment');
  if(e.op==='restOppFrontUnderBp'&&(
   !integer(e.bp,1)||e.bp>50000||typeof e.optional!=='boolean'||
   (e.skipNextActive!==undefined&&e.skipNextActive!==true)||
   Object.keys(e).some(k=>!['op','bp','optional','skipNextActive'].includes(k))
  ))throw Error(path+'['+i+'] invalid opponent REST optionality/profile');
  // Current BP at least N. This is not restOppFrontUnderBp: that op is <=.
  // The audited print is optional and chooses at most one front character.
  if(e.op==='restOppFrontBpAtLeast'&&(
   !integer(e.bp,500)||e.bp>50000||e.bp%500!==0||e.optional!==true||
   Object.keys(e).length!==3||
   Object.keys(e).some(k=>!['op','bp','optional'].includes(k))
  ))throw Error(path+'['+i+'] invalid opponent BP-at-least REST');
  let headRetireOk=false;
  if(e.op==='retireOppFrontUnderBp'||e.op==='removeOppFrontUnderBp'){
   const namedRaid=Array.isArray(e.bonusNames)&&e.bonusRaidBase===true&&
    e.bonusName===undefined&&e.bonusOutsideName===undefined;
   const scaled=e.op==='retireOppFrontUnderBp'&&e.scaleTrait!==undefined;
   const handed=e.op==='retireOppFrontUnderBp'&&e.handAtMost!==undefined;
   const excepted=e.op==='retireOppFrontUnderBp'&&e.traitExceptName!==undefined;
   const triggerlessScale=e.op==='retireOppFrontUnderBp'&&e.triggerlessPer!==undefined;
   const nameOrIncludes=e.op==='retireOppFrontUnderBp'&&e.bonusNameOrIncludes!==undefined;
   const outsideRaid=e.op==='retireOppFrontUnderBp'&&e.bonusOutsideRaidName!==undefined;
   const distinctNames=e.op==='retireOppFrontUnderBp'&&e.bonusDistinctTrait!==undefined;
   const plain=e.bonusName===undefined&&e.bonusBp===undefined&&e.bonusOutsideName===undefined&&!namedRaid&&!scaled&&!handed&&!excepted&&!triggerlessScale&&!nameOrIncludes&&!outsideRaid&&!distinctNames&&e.perOwnFront===undefined;
   if(namedRaid){
    headRetireOk=integer(e.bp,1)&&e.bp<=50000&&integer(e.bonusBp,e.bp)&&e.bonusBp<=50000&&
     e.bonusNames.length>=1&&e.bonusNames.length<=3&&
     new Set(e.bonusNames).size===e.bonusNames.length&&
     e.bonusNames.every(n=>typeof n==='string'&&!!n.trim()&&n.length<=80)&&
     Object.keys(e).length===5&&
     Object.keys(e).every(k=>['op','bp','bonusNames','bonusBp','bonusRaidBase'].includes(k));
   }else if(e.op==='retireOppFrontUnderBp'&&
     (e.bonusOutsideEvents!==undefined||e.bonusOppLifeAtMost!==undefined)){
    const byEvents=e.bonusOutsideEvents!==undefined;
    const threshold=byEvents?'bonusOutsideEvents':'bonusOppLifeAtMost';
    const mode=e.optional===true?'optional':'mandatory';
    headRetireOk=integer(e.bp,500)&&e.bp<=20000&&e.bp%500===0&&
     integer(e.bonusBp,e.bp+1)&&e.bonusBp<=20000&&e.bonusBp%500===0&&
     integer(e[threshold],byEvents?1:0)&&e[threshold]<=(byEvents?50:7)&&
     e[mode]===true&&Object.keys(e).length===5&&
     Object.keys(e).every(k=>['op','bp','bonusBp',threshold,mode].includes(k));
    if(!headRetireOk)throw Error(path+'['+i+'] invalid event-count or opposing LIFE threshold');
   }else if(outsideRaid){
    const rule=e.bonusOutsideRaidName;
    headRetireOk=e.optional===true&&integer(e.bp,500)&&e.bp<=20000&&e.bp%500===0&&
     integer(e.bonusBp,e.bp+1)&&e.bonusBp<=20000&&e.bonusBp%500===0&&
     rule&&typeof rule==='object'&&!Array.isArray(rule)&&
     typeof rule.name==='string'&&!!rule.name.trim()&&rule.name.length<=80&&rule.name===rule.name.trim()&&
     integer(rule.min,1)&&rule.min<=20&&Object.keys(rule).length===2&&
     Object.keys(rule).every(k=>['name','min'].includes(k))&&
     Object.keys(e).length===5&&
     Object.keys(e).every(k=>['op','bp','bonusBp','optional','bonusOutsideRaidName'].includes(k));
   }else if(plain){
    headRetireOk=integer(e.bp,1)&&e.bp<=50000&&
     (Object.keys(e).every(k=>['op','bp'].includes(k))||
      (e.optional===true&&Object.keys(e).every(k=>['op','bp','optional'].includes(k)))||
      (e.mandatory===true&&Object.keys(e).every(k=>['op','bp','mandatory'].includes(k))));
   }else if(scaled){
    // Absent scaleExcludeSelf keeps the older count, which includes this
    // source. true drops the source. The choice stays mandatory.
    const exclude=e.scaleExcludeSelf;
    headRetireOk=integer(e.bp,1)&&e.bp<=50000&&typeof e.scaleTrait==='string'&&
     !!e.scaleTrait.trim()&&e.scaleTrait.length<=80&&
     integer(e.scaleMin,2)&&e.scaleMin<=8&&
     integer(e.scaleBp,e.bp+1)&&e.scaleBp<=50000&&
     (exclude===undefined||typeof exclude==='boolean')&&
     Object.keys(e).every(k=>['op','bp','scaleTrait','scaleMin','scaleBp',
      ...(exclude===undefined?[]:['scaleExcludeSelf'])].includes(k));
   }else if(excepted){
    const rule=e.traitExceptName;
    const ok=e.optional===true&&integer(e.bp,500)&&e.bp<=20000&&e.bp%500===0&&
     rule&&typeof rule==='object'&&!Array.isArray(rule)&&
     typeof rule.trait==='string'&&!!rule.trait.trim()&&rule.trait===rule.trait.trim()&&
     rule.trait.length<=80&&
     typeof rule.exceptName==='string'&&!!rule.exceptName.trim()&&
     rule.exceptName===rule.exceptName.trim()&&rule.exceptName.length<=80&&
     integer(rule.min,1)&&rule.min<=8&&
     integer(rule.bonusBp,e.bp+1)&&rule.bonusBp<=20000&&rule.bonusBp%500===0&&
     Object.keys(rule).length===4&&
     Object.keys(rule).every(k=>['trait','exceptName','min','bonusBp'].includes(k))&&
     Object.keys(e).length===4&&
     Object.keys(e).every(k=>['op','bp','optional','traitExceptName'].includes(k));
    if(!ok)throw Error(path+'['+i+'] unsupported trait-count retirement');
    headRetireOk=true;
   }else if(e.op==='retireOppFrontUnderBp'&&e.triggerlessPer!==undefined){
    const ok=integer(e.bp,500)&&e.bp<=20000&&e.bp%500===0&&
     integer(e.triggerlessPer,500)&&e.triggerlessPer<=5000&&e.triggerlessPer%500===0&&
     Object.keys(e).length===3&&
     Object.keys(e).every(k=>['op','bp','triggerlessPer'].includes(k));
    if(!ok)throw Error(path+'['+i+'] unsupported triggerless BP retirement');
    headRetireOk=true;
   }else if(e.op==='retireOppFrontUnderBp'&&e.bonusNameOrIncludes!==undefined){
    const rule=e.bonusNameOrIncludes;
    const ok=integer(e.bp,500)&&e.bp<=20000&&e.bp%500===0&&
     integer(e.bonusBp,e.bp+1)&&e.bonusBp<=20000&&e.bonusBp%500===0&&
     rule&&typeof rule==='object'&&!Array.isArray(rule)&&
     typeof rule.name==='string'&&!!rule.name.trim()&&rule.name.length<=80&&
     typeof rule.includes==='string'&&!!rule.includes.trim()&&rule.includes.length<=40&&
     Object.keys(rule).length===2&&
     Object.keys(rule).every(k=>['name','includes'].includes(k))&&
     (e.mandatory===undefined||e.mandatory===true)&&
     Object.keys(e).length===4+Number(e.mandatory===true)&&
     Object.keys(e).every(k=>['op','bp','bonusBp','bonusNameOrIncludes','mandatory'].includes(k));
    if(!ok)throw Error(path+'['+i+'] unsupported name-or-includes BP retirement');
    headRetireOk=true;
   }else if(distinctNames){
    const rule=e.bonusDistinctTrait;
    const ok=integer(e.bp,500)&&e.bp<=20000&&e.bp%500===0&&
     integer(e.bonusBp,e.bp+1)&&e.bonusBp<=20000&&e.bonusBp%500===0&&
     e.mandatory===true&&rule&&typeof rule==='object'&&!Array.isArray(rule)&&
     typeof rule.trait==='string'&&!!rule.trait.trim()&&rule.trait.length<=80&&
     integer(rule.min,2)&&rule.min<=8&&Object.keys(rule).length===2&&
     Object.keys(rule).every(k=>['trait','min'].includes(k))&&
     Object.keys(e).length===5&&
     Object.keys(e).every(k=>['op','bp','bonusBp','mandatory','bonusDistinctTrait'].includes(k));
    if(!ok)throw Error(path+'['+i+'] unsupported distinct-name BP retirement');
    headRetireOk=true;
   }else if(e.op==='retireOppFrontUnderBp'&&e.perOwnFront!==undefined){
    headRetireOk=integer(e.bp,500)&&e.bp<=20000&&e.bp%500===0&&
     integer(e.perOwnFront,500)&&e.perOwnFront<=5000&&e.perOwnFront%500===0&&
     e.mandatory===true&&Object.keys(e).length===4;
    if(!headRetireOk)throw Error(path+'['+i+'] invalid front count BP retirement');
   }else if(e.op==='retireOppFrontUnderBp'&&e.bonusNameIncludes!==undefined){
    const ok=integer(e.bp,500)&&e.bp<=20000&&e.bp%500===0&&
     integer(e.bonusBp,e.bp+1)&&e.bonusBp<=20000&&e.bonusBp%500===0&&
     typeof e.bonusNameIncludes==='string'&&!!e.bonusNameIncludes.trim()&&
     e.bonusNameIncludes.length<=80&&e.mandatory===true&&e.bonusName===undefined&&
     Object.keys(e).length===5&&
     Object.keys(e).every(k=>['op','bp','bonusBp','bonusNameIncludes','mandatory'].includes(k));
    if(!ok)throw Error(path+'['+i+'] unsupported includes-name BP retirement');
    headRetireOk=true;
   }else if(handed){
    const rule=e.handAtMost;
    const ok=rule&&typeof rule==='object'&&!Array.isArray(rule)&&
     integer(e.bp,500)&&e.bp<=20000&&e.bp%500===0&&
     integer(rule.atMost,0)&&rule.atMost<=10&&rule.other===true&&
     integer(rule.bp,e.bp+1)&&rule.bp<=20000&&rule.bp%500===0&&
     Object.keys(rule).length===3&&
     Object.keys(rule).every(k=>['atMost','bp','other'].includes(k))&&
     Object.keys(e).length===3&&
     Object.keys(e).every(k=>['op','bp','handAtMost'].includes(k));
    if(!ok)throw Error(path+'['+i+'] unsupported hand-count BP retirement');
    headRetireOk=true;
   }else if(e.op==='retireOppFrontUnderBp'&&Array.isArray(e.bonusNames)&&
    e.bonusRaidBase===undefined){
    const allNames=e.bonusAll===true;
    const ok=integer(e.bp,500)&&e.bp<=20000&&e.bp%500===0&&
     integer(e.bonusBp,e.bp+1)&&e.bonusBp<=20000&&e.bonusBp%500===0&&
     (allNames?e.bonusNames.length===4:e.bonusNames.length===2)&&
     new Set(e.bonusNames).size===e.bonusNames.length&&
     e.bonusNames.every(n=>typeof n==='string'&&!!n.trim()&&n.length<=80)&&
     Object.keys(e).length===(allNames?5:4)&&
     Object.keys(e).every(k=>['op','bp','bonusBp','bonusNames',...(allNames?['bonusAll']:[])].includes(k));
    if(!ok)throw Error(path+'['+i+'] unsupported field-name BP retirement');
    headRetireOk=true;
   }else{
    const mandatory=e.mandatory===true;
    const follow=e.thenRestAll;
    const followOk=follow===undefined||(follow&&typeof follow==='object'&&!Array.isArray(follow)&&
     integer(follow.bp,500)&&follow.bp<e.bp&&follow.bp<=20000&&follow.bp%500===0&&
     follow.skipNextActive===true&&Object.keys(follow).length===2&&
     Object.keys(follow).every(k=>['bp','skipNextActive'].includes(k)));
    headRetireOk=integer(e.bp,1)&&e.bp<=50000&&typeof e.bonusName==='string'&&
     !!e.bonusName.trim()&&integer(e.bonusBp,e.bp)&&e.bonusBp<=50000&&
     (e.bonusOutsideName===undefined||(typeof e.bonusOutsideName==='string'&&
      !!e.bonusOutsideName.trim()&&e.bonusOutsideName.length<=80))&&
     (e.mandatory===undefined||mandatory)&&followOk&&
     Object.keys(e).every(k=>['op','bp','bonusName','bonusBp','bonusOutsideName',
      ...(mandatory?['mandatory']:[]),...(follow?['thenRestAll']:[])].includes(k));
   }
   if(e.op==='removeOppFrontUnderBp'&&!headRetireOk)
    throw Error(path+'['+i+'] unsupported printed BP retirement profile');
  }
  if(e.op==='retireEqualFrontPair'&&(
   !integer(e.maxBp,1)||e.maxBp>50000||Object.keys(e).length!==2||
   Object.keys(e).some(k=>!['op','maxBp'].includes(k))
  ))throw Error(path+'['+i+'] invalid equal-BP pair');
  if(e.op==='restOppFrontMinBp'&&(
   !integer(e.minBp,1)||e.minBp>50000||typeof e.optional!=='boolean'||
   (e.thenActiveSelf!==undefined&&e.thenActiveSelf!==true)||
   Object.keys(e).some(k=>!['op','minBp','optional','thenActiveSelf'].includes(k))
  ))throw Error(path+'['+i+'] invalid minimum-BP opponent REST');
  if(e.op==='retireOppFrontUnderBp'&&!headRetireOk){
   if(e.traitPerBp!==undefined){
    const scale=e.traitPerBp;
    const base=scale?.base;
    const mandatory=e.mandatory===true;
    const scaleKeys=scale&&typeof scale==='object'&&!Array.isArray(scale)?Object.keys(scale):[];
    // Absent base keeps the older copy-count profile (count * per, no floor).
    // A printed 『BP N』 floor is added before the per-card step.
    if(e.bp!==undefined||e.bonusName!==undefined||e.bonusBp!==undefined||e.bonusOutsideName!==undefined||
     !scale||typeof scale!=='object'||Array.isArray(scale)||
     typeof scale.trait!=='string'||!scale.trait.trim()||scale.trait.length>80||scale.per!==1000||
     (base!==undefined&&(!integer(base,0)||base>50000||base%500!==0))||
     scaleKeys.length!==(base===undefined?2:3)||
     scaleKeys.some(k=>!(base===undefined?['trait','per']:['trait','per','base']).includes(k))||
     (e.mandatory!==undefined&&e.mandatory!==true)||
     Object.keys(e).length!==(mandatory?3:2)||
     Object.keys(e).some(k=>!['op','traitPerBp',...(mandatory?['mandatory']:[])].includes(k)))
     throw Error(path+'['+i+'] unsupported trait-scaled BP retirement');
   }else if(e.traitNamePerBp!==undefined){
    const scale=e.traitNamePerBp;
    // Distinct printed names of one trait, excluding this card, times 1000.
    // 「1枚まで」declines. This is not the copy-count traitPerBp profile.
    if(e.bp!==undefined||e.bonusName!==undefined||e.bonusBp!==undefined||
     e.bonusOutsideName!==undefined||e.traitPerBp!==undefined||e.optional!==true||
     !scale||typeof scale!=='object'||Array.isArray(scale)||
     typeof scale.trait!=='string'||!scale.trait.trim()||scale.trait.length>80||
     scale.per!==1000||scale.excludeSelf!==true||
     Object.keys(scale).length!==3||
     Object.keys(scale).some(k=>!['trait','per','excludeSelf'].includes(k))||
     Object.keys(e).length!==3||
     Object.keys(e).some(k=>!['op','optional','traitNamePerBp'].includes(k)))
     throw Error(path+'['+i+'] unsupported distinct-name BP retirement');
   }else if(e.raidOrName!==undefined){
    const bonus=e.raidOrName;
    if(e.bonusName!==undefined||e.bonusOutsideName!==undefined||
     !integer(e.bp,1)||e.bp>50000||!integer(e.bonusBp,e.bp+1)||e.bonusBp>50000||
     !bonus||typeof bonus!=='object'||Array.isArray(bonus)||
     typeof bonus.name!=='string'||!bonus.name.trim()||bonus.name.length>80||
     Object.keys(bonus).length!==1||Object.keys(bonus).some(k=>k!=='name')||
     Object.keys(e).some(k=>!['op','bp','bonusBp','raidOrName'].includes(k)))
     throw Error(path+'['+i+'] unsupported raid-or-name BP retirement');
   }else if(e.nameOrTraitPerBp!==undefined){
    const scale=e.nameOrTraitPerBp;
    if(e.bp!==undefined||e.bonusName!==undefined||e.bonusBp!==undefined||e.bonusOutsideName!==undefined||
     e.traitPerBp!==undefined||e.raidOrName!==undefined||e.optional!==false||
     !scale||typeof scale!=='object'||Array.isArray(scale)||
     typeof scale.trait!=='string'||!scale.trait.trim()||scale.trait.length>80||
     typeof scale.name!=='string'||!scale.name.trim()||scale.name.length>80||
     scale.per!==1000||
     Object.keys(scale).length!==3||Object.keys(scale).some(k=>!['trait','name','per'].includes(k))||
     Object.keys(e).length!==3||Object.keys(e).some(k=>!['op','optional','nameOrTraitPerBp'].includes(k)))
     throw Error(path+'['+i+'] unsupported name-or-trait BP retirement');
   }else if(e.printedBpTraitCount!==undefined){
    const scale=e.printedBpTraitCount;
    const optional=e.optional===true;
    const mandatory=e.mandatory===true;
    // The ceiling is the count of OTHER own characters whose printed BP
    // and trait match, times per. Opponent eligibility still uses live BP.
    if(e.bp!==undefined||e.bonusName!==undefined||e.bonusBp!==undefined||
     e.bonusOutsideName!==undefined||e.traitPerBp!==undefined||e.traitNamePerBp!==undefined||
     optional===mandatory||
     !scale||typeof scale!=='object'||Array.isArray(scale)||
     typeof scale.trait!=='string'||!scale.trait.trim()||scale.trait.length>80||
     !integer(scale.printedBp,0)||scale.printedBp>50000||scale.printedBp%500!==0||
     scale.per!==1000||scale.excludeSelf!==true||
     Object.keys(scale).length!==4||
     Object.keys(scale).some(k=>!['trait','printedBp','per','excludeSelf'].includes(k))||
     Object.keys(e).length!==3||
     Object.keys(e).some(k=>!['op',optional?'optional':'mandatory','printedBpTraitCount'].includes(k)))
     throw Error(path+'['+i+'] unsupported printed-BP trait retirement');
   }else if(e.traitCountBonus!==undefined){
    const bonus=e.traitCountBonus;
    if(e.bonusName!==undefined||e.bonusBp!==undefined||e.bonusOutsideName!==undefined||
     e.traitPerBp!==undefined||e.raidOrName!==undefined||e.nameOrTraitPerBp!==undefined||
     e.optional!==true||!integer(e.bp,1)||e.bp>50000||
     !bonus||typeof bonus!=='object'||Array.isArray(bonus)||
     typeof bonus.trait!=='string'||!bonus.trait.trim()||bonus.trait.length>80||
     !integer(bonus.min,1)||bonus.min>12||bonus.excludeSelf!==true||
     !integer(bonus.bonusBp,e.bp+1)||bonus.bonusBp>50000||
     Object.keys(bonus).length!==4||
     Object.keys(bonus).some(k=>!['trait','min','excludeSelf','bonusBp'].includes(k))||
     Object.keys(e).length!==4||
     Object.keys(e).some(k=>!['op','bp','optional','traitCountBonus'].includes(k)))
     throw Error(path+'['+i+'] unsupported trait-count BP retirement');
   }else{
   const plain=e.bonusName===undefined&&e.bonusBp===undefined&&e.bonusOutsideName===undefined;
   if(plain){
    const keys=Object.keys(e);
    const mandatory=e.optional===false;
    const decline=e.optional===true;
    if(!integer(e.bp,1)||e.bp>50000||
     (e.optional!==undefined&&!mandatory&&!decline)||
     !keys.every(k=>['op','bp','optional'].includes(k))||
     keys.length!==(e.optional===undefined?2:3))
     throw Error(path+'['+i+'] unsupported printed BP retirement profile');
   }else if(!integer(e.bp,1)||e.bp>50000||typeof e.bonusName!=='string'||
    !e.bonusName.trim()||!integer(e.bonusBp,e.bp)||e.bonusBp>50000||
    (e.bonusOutsideName!==undefined&&(typeof e.bonusOutsideName!=='string'||
     !e.bonusOutsideName.trim()||e.bonusOutsideName.length>80))||
    (e.bonusLifeAtMost!==undefined&&(!integer(e.bonusLifeAtMost,0)||e.bonusLifeAtMost>20))||
    (e.mandatory!==undefined&&e.mandatory!==true)||
    Object.keys(e).some(k=>!['op','bp','bonusName','bonusBp','bonusOutsideName','bonusLifeAtMost',
     ...(e.mandatory===true?['mandatory']:[])].includes(k)))
    throw Error(path+'['+i+'] unsupported printed BP retirement profile');
   }
  }
  if(e.op==='retireOppFrontTiered'){
   const tiers=e.tiers;
   const namesOk=list=>Array.isArray(list)&&list.every(n=>typeof n==='string'&&!!n.trim()&&n.length<=80);
   if(e.bp!==3000||!Array.isArray(tiers)||tiers.length!==2||
    !namesOk(tiers[0]?.names)||tiers[0].names.length!==1||tiers[0].names[0]!=='ベアトリス'||
    tiers[0].bp!==4000||Object.keys(tiers[0]).length!==2||
    !namesOk(tiers[1]?.names)||tiers[1].names.length!==2||
    tiers[1].names[0]!=='ベアトリス'||tiers[1].names[1]!=='ナツキ・スバル'||
    tiers[1].bp!==5000||Object.keys(tiers[1]).length!==2||
    Object.keys(e).length!==3||Object.keys(e).some(k=>!['op','bp','tiers'].includes(k)))
    throw Error(path+'['+i+'] unsupported tiered front retirement');
  }
  if(e.op==='peekTopOne'&&Object.keys(e).some(key=>key!=='op'))throw Error(path+'['+i+'] unsupported private peek options');
  if(e.op==='recoverAp'){
   const keys=Object.keys(e);
   const plain=!own(e,'require')&&!own(e,'whenName')&&!own(e,'mandatory')&&
    integer(e.count,1)&&e.count<=3&&
    keys.every(k=>k==='op'||k==='count');
   const forced=!own(e,'require')&&!own(e,'whenName')&&e.mandatory===true&&
    integer(e.count,1)&&e.count<=3&&
    keys.every(k=>k==='op'||k==='count'||k==='mandatory');
   const gated=e.require==='ownEventUsed'&&e.count===1&&!own(e,'whenName')&&
    keys.every(k=>k==='op'||k==='count'||k==='require');
   const named=!own(e,'require')&&typeof e.whenName==='string'&&!!e.whenName.trim()&&
    e.whenName===e.whenName.trim()&&e.whenName.length<=80&&
    integer(e.count,1)&&e.count<=3&&
    keys.every(k=>k==='op'||k==='count'||k==='whenName');
   if(!(plain||gated||named||forced))throw Error(path+'['+i+'] invalid AP recovery count');
  }
  if(e.op==='retireOppFrontHandTraitScale'&&(
   !integer(e.base,0)||e.base>20000||e.base%500!==0||
   !integer(e.step,500)||e.step>5000||e.step%500!==0||
   typeof e.trait!=='string'||!e.trait.trim()||e.trait.length>80||e.trait!==e.trait.trim()||
   Object.keys(e).length!==4||
   Object.keys(e).some(k=>!['op','base','step','trait'].includes(k))
  ))throw Error(path+'['+i+'] invalid hand and trait scaled retirement');
  if(e.op==='buffOwnFrontImpactIfName'&&(
   !integer(e.bp,500)||e.bp>5000||e.bp%500!==0||e.impactPlus!==1||
   typeof e.name!=='string'||!e.name.trim()||e.name.length>80||e.name!==e.name.trim()||
   Object.keys(e).length!==4||
   Object.keys(e).some(k=>!['op','bp','name','impactPlus'].includes(k))
  ))throw Error(path+'['+i+'] invalid front BP and impact plus');
  if(e.op==='grantFrontTraitImpactPlus'&&(
   (e.trait!==undefined&&(typeof e.trait!=='string'||!e.trait.trim()||e.trait.length>80||e.trait!==e.trait.trim()))||
   e.amount!==1||Object.keys(e).length!==(e.trait?3:2)||
   Object.keys(e).some(k=>!['op','trait','amount'].includes(k))
  ))throw Error(path+'['+i+'] invalid front trait impact plus');
  if(e.op==='drawDiscardIfOwnNames'&&(
   e.count!==1||e.discardCount!==1||!Array.isArray(e.names)||
   e.names.length<2||e.names.length>4||new Set(e.names).size!==e.names.length||
   e.names.some(n=>typeof n!=='string'||!n.trim()||n.length>80||n!==n.trim())||
   Object.keys(e).length!==4||
   Object.keys(e).some(k=>!['op','names','count','discardCount'].includes(k))
  ))throw Error(path+'['+i+'] invalid named attack draw/discard');
  if(e.op==='drawDiscardIfEveryOwnCharacterNamed'&&(
   e.count!==1||e.name!=='レム'||Object.keys(e).length!==3||
   Object.keys(e).some(k=>!['op','count','name'].includes(k))))
   throw Error(path+'['+i+'] unsupported all-Rem draw');
  if(e.op==='drawDiscardIfOwnName'&&(
   e.count!==2||e.extraDraw!==1||typeof e.name!=='string'||!e.name.trim()||
   e.name.length>80||Object.keys(e).length!==4||
   Object.keys(e).some(k=>!['op','count','extraDraw','name'].includes(k))))
   throw Error(path+'['+i+'] invalid named extra draw/discard');
  if(e.op==='recoverAp'&&(!integer(e.count,1)||e.count>3))throw Error(path+'['+i+'] invalid AP recovery count');
  if(e.op==='drawDiscard'){
   const headDraw=!(
    (e.discardCount===undefined&&e.count!==1)||
    (e.discardCount!==undefined&&(!integer(e.discardCount,1)||e.discardCount>10))||
    Object.keys(e).some(k=>!['op','count','discardCount'].includes(k)));
   const keys=Object.keys(e);
   const base=integer(e.count,1)&&e.count<=10&&
    (e.discardCount===undefined?e.count===1:integer(e.discardCount,1)&&e.discardCount<=10);
   const plain=e.instead===undefined&&base&&
    keys.every(k=>['op','count','discardCount'].includes(k));
   const alt=e.instead;
   // 『抽って場外』を『引く』に代えてもよい. The replacement is the same
   // draw count and only exists while its printed live condition holds.
   // An absent instead keeps every older mandatory draw/discard.
   const insteadDraw=n=>alt&&typeof alt==='object'&&!Array.isArray(alt)&&
    alt.op==='draw'&&alt.count===n&&alt.when&&typeof alt.when==='object'&&
    !Array.isArray(alt.when)&&keys.length===4&&
    keys.every(k=>['op','count','discardCount','instead'].includes(k))&&
    Object.keys(alt).length===3&&
    Object.keys(alt).every(k=>['op','count','when'].includes(k));
   const eventAp=e.activeApIfDiscardedEvent===true&&e.count===2&&
    e.discardCount===undefined&&e.instead===undefined&&keys.length===3&&
    keys.every(k=>['op','count','activeApIfDiscardedEvent'].includes(k));
   // The replacement draw matches the printed draw count. Count 1 stays the
   // older profile. Count 2 may replace a draw-2 discard-1.
   const replaced=base&&((e.count===1&&e.discardCount===1&&insteadDraw(1))||
    (e.count===2&&e.discardCount===1&&insteadDraw(2)));
   // A when is optional. Cards without it still draw and discard.
   const gated=e.instead===undefined&&e.activeApIfDiscardedEvent===undefined&&
    e.when&&base&&keys.length===4&&
    keys.every(k=>['op','count','discardCount','when'].includes(k));
   if(!headDraw&&!plain&&!replaced&&!eventAp&&!gated)throw Error(path+'['+i+'] invalid mandatory draw/discard profile');
   if(replaced)assertLiveCondition(alt.when,path+'['+i+'].instead.when');
   if(gated)assertLiveCondition(e.when,path+'['+i+'].when');
  }
  if(e.op==='frontOppTriggerDrawDiscard'&&(
   e.count!==2||e.discardCount!==1||
   Object.keys(e).some(k=>!['op','count','discardCount'].includes(k))
  ))throw Error(path+'['+i+'] invalid front trigger draw/discard');
  if(['buffSelf','enemyBpDown'].includes(e.op)&&(!integer(e.bp,1)||e.bp>5000))throw Error(path+'['+i+'] invalid temporary BP');
  if(e.op==='moveOtherAcrossOrRemove'){
   const keys=Object.keys(e);
   const named=typeof e.excludeName==='string'&&!!e.excludeName.trim()&&e.excludeName.length<=80;
   const self=e.includeSelf===true;
   const noTrait=e.traitless===true;
   // traitless is a third closed shape: another character whose printed
   // trait list is empty. It cannot combine with a name exclusion or self.
   const legacy=e.optional===true&&named&&!self&&!noTrait&&keys.length===3&&
    keys.every(k=>['op','optional','excludeName'].includes(k));
   const anyOwn=e.optional===true&&self&&!noTrait&&e.excludeName===undefined&&keys.length===3&&
    keys.every(k=>['op','optional','includeSelf'].includes(k));
   const traitlessOther=e.optional===true&&noTrait&&!self&&e.excludeName===undefined&&
    keys.length===3&&keys.every(k=>['op','optional','traitless'].includes(k));
   const namedLine=e.optional===true&&typeof e.name==='string'&&!!e.name.trim()&&
    e.name.length<=80&&!self&&!noTrait&&e.excludeName===undefined&&
    keys.length===3&&keys.every(k=>['op','optional','name'].includes(k));
   if(!legacy&&!anyOwn&&!traitlessOther&&!namedLine)throw Error(path+'['+i+'] invalid other-character line move');
  }
  if(e.op==='raidBaseEnergyThen'&&(
   !integer(e.minEnergy,1)||e.minEnergy>10||
   !Array.isArray(e.then)||e.then.length<1||e.then.length>4||
   Object.keys(e).length!==3||
   Object.keys(e).some(k=>!['op','minEnergy','then'].includes(k))||
   e.then.some(x=>!['buffSelf','grantSelfAttackDamageThisTurn'].includes(x?.op))))
   throw Error(path+'['+i+'] invalid raid-base energy gate');
  if(e.op==='raidBaseEnergyThen')verifyProgram(e.then,path+'['+i+'].then');
  if(e.op==='grantSelfAttackDamageThisTurn'&&(
   e.amount!==2||Object.keys(e).length!==2||
   Object.keys(e).some(k=>!['op','amount'].includes(k))))
   throw Error(path+'['+i+'] invalid this-turn earned attack damage');
  if(e.op==='restOppFrontLockActive'&&(
   e.optional!==true||!e.upgrade||typeof e.upgrade!=='object'||Array.isArray(e.upgrade)||
   typeof e.upgrade.trait!=='string'||!e.upgrade.trait.trim()||e.upgrade.trait.length>80||
   !integer(e.upgrade.minOthers,1)||e.upgrade.minOthers>8||e.upgrade.also!=='energy'||
   Object.keys(e.upgrade).length!==3||
   Object.keys(e).length!==3||
   Object.keys(e).some(k=>!['op','optional','upgrade'].includes(k))))
   throw Error(path+'['+i+'] invalid front rest lock');
  if(e.op==='restOppFrontApLock'&&(
   e.optional!==true||e.line!=='front'||e.lockWhile!=='sourceOnFront'||
   !integer(e.minPrintedAp,1)||e.minPrintedAp>3||
   Object.keys(e).length!==5||
   Object.keys(e).some(k=>!['op','optional','line','minPrintedAp','lockWhile'].includes(k))))
   throw Error(path+'['+i+'] invalid front AP rest lock');
  if(e.op==='grantOnAttack'&&(
   !['self','ownCharacter'].includes(e.target)||e.until!=='endOfTurn'||
   !Array.isArray(e.then)||e.then.length!==1||e.then[0]?.op!=='draw'||
   e.then[0]?.count!==1||Object.keys(e.then[0]).length!==2||
   (e.optional!==true&&!(e.traitless===true&&e.optional===false&&e.target==='ownCharacter'))||
   (e.name!==undefined&&(e.target!=='ownCharacter'||e.traitless===true||typeof e.name!=='string'||
    !e.name.trim()||e.name.length>80))||
   (e.traitless!==undefined&&(e.traitless!==true||e.target!=='ownCharacter'||e.name!==undefined))||
   Object.keys(e).length!==(5+(e.name!==undefined?1:0)+(e.traitless===true?1:0))||
   Object.keys(e).some(k=>!['op','target','optional','until','then','name','traitless'].includes(k))
  ))throw Error(path+'['+i+'] invalid granted attack program');
  if(e.op==='grantOnRetire'&&(
   !['self','ownCharacter'].includes(e.target)||e.optional!==true||e.until!=='endOfTurn'||
   !Array.isArray(e.then)||e.then.length!==1||e.then[0]?.op!=='draw'||
   e.then[0]?.count!==1||Object.keys(e.then[0]).length!==2||
   (e.name!==undefined&&(e.target!=='ownCharacter'||typeof e.name!=='string'||
    !e.name.trim()||e.name.length>80))||
   Object.keys(e).length!==(e.name===undefined?5:6)||
   Object.keys(e).some(k=>!['op','target','optional','until','then','name'].includes(k))
  ))throw Error(path+'['+i+'] invalid granted retire program');
  if(e.op==='enemyBpDown'&&(
   (e.maxTargets!==undefined&&(
    e.maxTargets!==2||e.optional!==true||e.zone==='field'))||
   (e.optional!==undefined&&typeof e.optional!=='boolean')||
   (e.minBp!==undefined&&(!integer(e.minBp,0)||e.minBp>50000))||
   (e.maxBp!==undefined&&(!integer(e.maxBp,0)||e.maxBp>50000))||
   (e.minBp!==undefined&&e.maxBp!==undefined&&e.minBp>e.maxBp)||
   (e.zone!==undefined&&e.zone!=='front'&&e.zone!=='field')||
   (e.ownTurnOnly!==undefined&&e.ownTurnOnly!==true)||
   (e.belowPrinted!==undefined&&e.belowPrinted!==true)||
   (e.when!==undefined&&!(e.when?.kind==='ownNameExists'&&e.when.zone==='energy'&&
    e.when.turn==='any'&&e.when.excludeSelf===false&&typeof e.when.name==='string'&&
    !!e.when.name.trim()&&e.when.name.length<=80&&Object.keys(e.when).length===5))||
   (e.perOwnMatching!==undefined&&!(traitOrTwoNames(e.perOwnMatching)&&e.zone==='front'&&
    e.bp===1000&&e.optional===false&&Object.keys(e).length===5))||
   Object.keys(e).some(k=>!['op','bp','optional','minBp','maxBp','zone','maxTargets','ownTurnOnly','when','belowPrinted','perOwnMatching'].includes(k))
  ))throw Error(path+'['+i+'] invalid optional targeting flag');
  if(e.op==='enemyBpDown'&&e.when!==undefined)
   assertLiveCondition(e.when,path+'['+i+'].when');
  if(e.op==='activeSelfIf'&&(
   (e.when===undefined&&e.entry===undefined&&e.line===undefined)||
   (e.entry!==undefined&&e.entry!=='ownEffect')||
   (e.line!==undefined&&!['front','energy'].includes(e.line))||
   (e.onceName!==undefined&&(typeof e.onceName!=='string'||!e.onceName.trim()||e.onceName.length>80))||
   Object.keys(e).some(k=>!['op','when','entry','line','onceName'].includes(k))
  ))throw Error(path+'['+i+'] invalid conditional ACTIVE entry');
  if(e.op==='activeSelfIf'&&e.when!==undefined)
   assertLiveCondition(e.when,path+'['+i+'].when');
  if(e.op==='grantCauseBlockAtMost'&&(
   !integer(e.bp,500)||e.bp>20000||e.bp%500!==0||e.optional!==true||
   Object.keys(e).length!==3||
   Object.keys(e).some(k=>!['op','bp','optional'].includes(k))))
   throw Error(path+'['+i+'] invalid caused blocker floor');
  if(e.op==='handBottomThenDraw'&&Object.keys(e).length!==1)
   throw Error(path+'['+i+'] invalid hand-bottom draw');
  if(e.op==='handBottomGrantDoubleAttack'&&(
   e.optional!==true||Object.keys(e).length!==2||
   Object.keys(e).some(k=>!['op','optional'].includes(k))))
   throw Error(path+'['+i+'] invalid hand-bottom double attack');
  if(e.op==='payApDeployMovedActive'&&(
   e.ap!==1||e.optional!==true||e.minEnergy!==4||e.energyColor!=='blue'||
   e.once!=='name'||typeof e.exclusiveTrait!=='string'||!e.exclusiveTrait.trim()||
   e.exclusiveTrait.length>40||Object.keys(e).length!==7||
   Object.keys(e).some(k=>!['op','ap','optional','minEnergy','energyColor','exclusiveTrait','once'].includes(k))))
   throw Error(path+'['+i+'] invalid moved-card active entry');
  if((e.op==='noteEntryTurn'||e.op==='grantSelfEnergyMoveOnAttackStart'||
    e.op==='grantSelfTriggerUnchosen')&&Object.keys(e).length!==1)
   throw Error(path+'['+i+'] invalid unmarked self grant');
  if(e.op==='buffOwnOtherScaled'&&(
   e.optional!==true||e.bp!==1000||e.scaledBp!==1500||e.raidBase!==true||
   typeof e.name!=='string'||!e.name.trim()||e.name.length>80||
   Object.keys(e).length!==6||
   Object.keys(e).some(k=>!['op','optional','bp','scaledBp','name','raidBase'].includes(k))))
   throw Error(path+'['+i+'] invalid scaled ally BP');
  if(e.op==='lookTakeOrdered'&&(
   e.count!==6||e.takeName!=='ニア'||e.takeEnergy!==8||e.discardMin!==1||
   e.retireEnergySum!==15||Object.keys(e).length!==6||
   Object.keys(e).some(k=>!['op','count','takeName','takeEnergy','discardMin','retireEnergySum'].includes(k))))
   throw Error(path+'['+i+'] invalid ordered look');
  if(e.op==='facedownEntryScale'&&(
   e.retireAt!==1||e.retireBp!==5000||e.activeApAt!==3||Object.keys(e).length!==4||
   Object.keys(e).some(k=>!['op','retireAt','retireBp','activeApAt'].includes(k))))
   throw Error(path+'['+i+'] invalid facedown entry scale');
  if(e.op==='maySpendFacedown'&&(
   e.count!==2||(e.damage!==2&&e.retire!==true)||Object.keys(e).length!==3||
   Object.keys(e).some(k=>!['op','count','damage','retire'].includes(k))))
   throw Error(path+'['+i+'] invalid facedown attack cost');
  if(e.op==='galaxyBurstEntry'&&(
   e.bp!==5000||e.apEnergy!==20||e.drawEnergy!==50||e.draw!==2||e.once!=='name'||
   Object.keys(e).length!==6||
   Object.keys(e).some(k=>!['op','bp','apEnergy','drawEnergy','draw','once'].includes(k))))
   throw Error(path+'['+i+'] invalid galaxy entry');
  if(e.op==='mayAbsorbFront'&&Object.keys(e).length!==1)
   throw Error(path+'['+i+'] invalid front absorb');
  if(e.op==='simonLowEntry'&&(
   e.name!=='シモン'||e.maxEnergy!==2||e.color!=='red'||e.deckAtMost!==20||
   Object.keys(e).length!==5||
   Object.keys(e).some(k=>!['op','name','maxEnergy','color','deckAtMost'].includes(k))))
   throw Error(path+'['+i+'] invalid low Simon entry');
  if(e.op==='replayNamedEntry'&&(
   e.name!=='シモン'||e.maxEnergy!==3||Object.keys(e).length!==3||
   Object.keys(e).some(k=>!['op','name','maxEnergy'].includes(k))))
   throw Error(path+'['+i+'] invalid entry replay');
  if(e.op==='mayRaidOntoSelf'&&(
   !Array.isArray(e.names)||e.names.length!==2||e.names[0]!=='ラガン'||
   e.names[1]!=='グレンラガン'||e.color!=='red'||e.bp!==1000||
   Object.keys(e).length!==4||
   Object.keys(e).some(k=>!['op','names','color','bp'].includes(k))))
   throw Error(path+'['+i+'] invalid attack-end raid');
  if(e.op==='lagannEntryLadder'&&Object.keys(e).length!==1)
   throw Error(path+'['+i+'] invalid Lagann entry ladder');
  if(e.op==='mayStepFrontFromEnergy'&&(
   e.optional!==true||e.bp!==1000||e.once!=='name'||
   e.nameContains!=='グレンラガン'||Object.keys(e).length!==5||
   Object.keys(e).some(k=>!['op','optional','bp','once','nameContains'].includes(k))))
   throw Error(path+'['+i+'] invalid facedown energy-to-front move');
  if(e.op==='drawIfAllOwnFieldNamed'&&(
   typeof e.name!=='string'||!e.name.trim()||e.name.length>80||
   e.count!==1||Object.keys(e).length!==3||
   Object.keys(e).some(k=>!['op','name','count'].includes(k))))
   throw Error(path+'['+i+'] invalid all-named field draw');
  if(e.op==='deployOutsidePrinted'&&(
   !['red','blue','yellow','green','purple'].includes(e.color)||
   !integer(e.printedBp,0)||e.printedBp>50000||e.printedBp%500!==0||
   !integer(e.ap,1)||e.ap>3||![1,2].includes(e.max)||e.ready!==false||
   Object.keys(e).length!==6||
   Object.keys(e).some(k=>!['op','color','printedBp','ap','max','ready'].includes(k))))
   throw Error(path+'['+i+'] invalid printed outside REST entry');
  if(e.op==='deployOutsidePrintedExcept'&&(
   !['red','blue','yellow','green','purple'].includes(e.color)||
   !integer(e.printedBp,500)||e.printedBp>50000||e.printedBp%500!==0||
   typeof e.excludeName!=='string'||!e.excludeName.trim()||e.excludeName.length>80||
   e.optional!==true||Object.keys(e).length!==5||
   Object.keys(e).some(k=>!['op','color','printedBp','excludeName','optional'].includes(k))))
   throw Error(path+'['+i+'] invalid excluded printed outside REST entry');
  if(e.op==='recoverOutsideNameColor'&&(
   typeof e.name!=='string'||!e.name.trim()||e.name.length>80||
   !['red','blue','yellow','green','purple'].includes(e.color)||
   e.optional!==true||Object.keys(e).length!==4||
   Object.keys(e).some(k=>!['op','name','color','optional'].includes(k))))
   throw Error(path+'['+i+'] invalid named-color outside recovery');
  if(e.op==='drawDiscardOrDrawIfBelowPrinted'&&(
   e.count!==1||Object.keys(e).length!==2||
   Object.keys(e).some(k=>!['op','count'].includes(k))))
   throw Error(path+'['+i+'] invalid replaceable draw-discard');
  if(e.op==='chooseOneIfBelowPrinted'){
   const ids=Array.isArray(e.options)?e.options.map(o=>o?.id):[];
   const draw=e.options?.find(o=>o?.then?.[0]?.op==='draw');
   const buff=e.options?.find(o=>o?.then?.[0]?.op==='buffSelf');
   if(!Array.isArray(e.options)||e.options.length!==2||new Set(ids).size!==2||
    !draw||!buff||draw.then.length!==1||buff.then.length!==1||
    draw.then[0].count!==1||Object.keys(draw.then[0]).length!==2||
    !integer(buff.then[0].bp,500)||buff.then[0].bp>5000||buff.then[0].bp%500!==0||
    Object.keys(buff.then[0]).length!==2||
    e.options.some(o=>!o||typeof o.id!=='string'||!/^[a-zA-Z][a-zA-Z0-9]{0,32}$/.test(o.id)||
     typeof o.label!=='string'||!o.label.trim()||o.label.length>64||o.turn!=='any'||
     !Array.isArray(o.then)||Object.keys(o).length!==4)||
    Object.keys(e).length!==2||Object.keys(e).some(k=>!['op','options'].includes(k)))
    throw Error(path+'['+i+'] invalid below-printed attack choice');
   verifyProgram(e.options.flatMap(o=>o.then),path+'['+i+'].belowPrinted');
  }
  if(e.op==='grantNamedReadyOnAttack'&&(
   typeof e.name!=='string'||!e.name.trim()||e.name.length>80||
   Object.keys(e).length!==2||Object.keys(e).some(k=>!['op','name'].includes(k))))
   throw Error(path+'['+i+'] invalid named double-attack grant');
  if(e.op==='grantNamedBuffSniper'&&(
   typeof e.name!=='string'||!e.name.trim()||e.name.length>80||
   !integer(e.bp,500)||e.bp>5000||e.bp%500!==0||
   Object.keys(e).length!==3||Object.keys(e).some(k=>!['op','name','bp'].includes(k))))
   throw Error(path+'['+i+'] invalid named sniper buff');
  if(e.op==='grantNamedBuffAttackDraw'&&(
   e.name!=='阿万音 鈴羽'||e.bp!==1000||e.optional!==true||
   Object.keys(e).length!==4||
   Object.keys(e).some(k=>!['op','name','bp','optional'].includes(k))))
   throw Error(path+'['+i+'] invalid named attack-draw grant');
  if(e.op==='sniperRaidedStripSelf'&&(
   typeof e.name!=='string'||!e.name.trim()||e.name.length>80||
   Object.keys(e).length!==2||Object.keys(e).some(k=>!['op','name'].includes(k))))
   throw Error(path+'['+i+'] invalid raided sniper strip');
  if(e.op==='grantSelfImpactIfNamedEvent'&&(
   typeof e.name!=='string'||!e.name.trim()||e.name.length>80||e.amount!==1||
   Object.keys(e).length!==3||Object.keys(e).some(k=>!['op','name','amount'].includes(k))))
   throw Error(path+'['+i+'] invalid named-event impact');
  if(e.op==='deployOutsideNameApRestOrRaid'&&(
   typeof e.name!=='string'||!e.name.trim()||e.name.length>80||
   !['blue','yellow','green','purple','red'].includes(e.color)||
   !integer(e.ap,1)||e.ap>3||e.optional!==true||
   typeof e.requiresName!=='string'||!e.requiresName.trim()||e.requiresName.length>80||
   Object.keys(e).length!==6||
   Object.keys(e).some(k=>!['op','name','color','ap','optional','requiresName'].includes(k))))
   throw Error(path+'['+i+'] invalid named outside rest or raid');
  if(e.op==='protectMinGenTrait'&&(
   typeof e.trait!=='string'||!e.trait.trim()||e.trait.length>80||
   e.minGen!==1||e.optional!==true||Object.keys(e).length!==4||
   Object.keys(e).some(k=>!['op','trait','minGen','optional'].includes(k))))
   throw Error(path+'['+i+'] invalid generated-energy protection');
  if(e.op==='activeOwnApIfName'&&(
   typeof e.name!=='string'||!e.name.trim()||e.name.length>80||e.count!==1||
   Object.keys(e).length!==3||Object.keys(e).some(k=>!['op','name','count'].includes(k))))
   throw Error(path+'['+i+'] invalid named AP activation');
  if(e.op==='raidBaseRestOrHand'&&(
   e.optional!==true||Object.keys(e).length!==2||
   Object.keys(e).some(k=>!['op','optional'].includes(k))))
   throw Error(path+'['+i+'] invalid raid-base rest or hand');
  if(e.op==='banSelfAttackThisTurn'&&(Object.keys(e).length!==1||e.op!=='banSelfAttackThisTurn'))
   throw Error(path+'['+i+'] invalid this-turn attack ban');
  if(e.op==='grantSelfDoubleAttackThisTurn'||e.op==='grantSelfUnchosenThisTurn'){
   const plain=Object.keys(e).length===1;
   const named=e.op==='grantSelfDoubleAttackThisTurn'&&typeof e.whenName==='string'&&
    !!e.whenName.trim()&&e.whenName===e.whenName.trim()&&e.whenName.length<=80&&
    Object.keys(e).length===2&&Object.keys(e).every(k=>['op','whenName'].includes(k));
   if(!(plain||named))throw Error(path+'['+i+'] invalid this-turn self attack grant');
  }
  if(e.op==='frontGrantKit'){
   const keys=Object.keys(e);
   const impact=e.bp===2000&&e.impactPlus===1&&e.attackTwice===undefined&&
    typeof e.drawIfName==='string'&&!!e.drawIfName.trim()&&e.drawIfName.length<=80&&
    keys.length===4&&keys.every(k=>['op','bp','impactPlus','drawIfName'].includes(k));
   const twice=e.bp===1000&&e.attackTwice===true&&e.impactPlus===undefined&&
    e.drawIfName===undefined&&keys.length===3&&
    keys.every(k=>['op','bp','attackTwice'].includes(k));
   if(!impact&&!twice)throw Error(path+'['+i+'] invalid front grant kit');
  }
  if(e.op==='ifEnteredFromRemoved'){
   const then=e.then,gate=then?.[0];
   const draw=then?.length===1&&gate?.op==='oncePerTurnGate'&&gate.scope==='name'&&
    gate.optional===false&&gate.when===undefined&&gate.ownTurnOnly===undefined&&
    Array.isArray(gate.then)&&gate.then.length===1&&gate.then[0]?.op==='draw'&&
    gate.then[0].count===1&&Object.keys(gate).length===4&&
    Object.keys(gate.then[0]).length===2;
   const look=then?.length===1&&gate?.op==='inspectTopArrange'&&gate.count===2&&
    gate.toOutside===true&&gate.rest==='top'&&Object.keys(gate).length===4;
   // 望む枚数 can send every looked card outside. inspectTopArrange stops
   // after one. The any-count look is the removed-entry form of that sentence.
   const lookAny=then?.length===1&&gate?.op==='inspectTopAnyOutside'&&gate.count===2&&
    gate.rest==='top'&&gate.maxOutside===undefined&&
    gate.drawIfOutsideEnergyAtLeast===undefined&&gate.whenEnteredByCharacter===undefined&&
    Object.keys(gate).length===3;
   const active=then?.length===1&&gate?.op==='activeOwnOther'&&gate.optional===true&&
    Object.keys(gate).length===2;
   if(Object.keys(e).length!==2||!Array.isArray(then)||!(draw||look||lookAny||active))
    throw Error(path+'['+i+'] invalid removed-entry gate');
   verifyProgram(then,path+'['+i+'].then');
  }
  if(e.op==='restEnterRemovedOne'&&(e.optional!==true||Object.keys(e).length!==2||
   Object.keys(e).some(k=>!['op','optional'].includes(k))))
   throw Error(path+'['+i+'] invalid removed-area entry');
  if(e.op==='activeOwnOther'){
   const front=e.line==='front';
   if(e.bpAtMost!==undefined){
    if(!integer(e.bpAtMost,500)||e.bpAtMost>20000||e.bpAtMost%500!==0||
       e.optional!==true||Object.keys(e).length!==3||!path.includes('.onAttack'))
     throw Error(path+'['+i+'] invalid current BP cap on other-character ACTIVE');
   }else{
   const printedCap=e.printedBpAtMost!==undefined;
   const trait=typeof e.trait==='string'&&!!e.trait.trim()&&e.trait.length<=80&&e.trait===e.trait.trim();
   const capOk=!printedCap||(integer(e.printedBpAtMost,0)&&e.printedBpAtMost<=50000&&
    e.printedBpAtMost%500===0);
   const allowed=front?['op','optional','line']:['op','optional'];
   if(printedCap)allowed.push('printedBpAtMost');
   if(trait)allowed.push('trait');
   if((e.trait!==undefined&&!trait)||e.optional!==true||!capOk||
    Object.keys(e).length!==(front?3:2)+(printedCap?1:0)+(trait?1:0)||
    Object.keys(e).some(k=>!allowed.includes(k)))
    throw Error(path+'['+i+'] invalid other-character ACTIVE');
   }
  }
  if(e.op==='grantSelfBlockAtLeastUntilNextOwnStart'&&(
   !integer(e.bp,1)||e.bp>50000||Object.keys(e).length!==2||
   Object.keys(e).some(k=>!['op','bp'].includes(k))))
   throw Error(path+'['+i+'] invalid lasting blocker ceiling');
  if(e.op==='grantOtherFieldFrontEnergyThisTurn'&&(e.optional!==false||
   Object.keys(e).length!==2||Object.keys(e).some(k=>!['op','optional'].includes(k))))
   throw Error(path+'['+i+'] invalid other-character front energy');
  if(e.op==='grantSelfAttackDrawThisTurn'&&Object.keys(e).length!==1)
   throw Error(path+'['+i+'] invalid this-turn attack draw');
  if(e.op==='deployOwnHandFreshName'&&(
   e.type!=='character'||!['red','blue','yellow','green','purple'].includes(e.color)||
   !integer(e.energy)||e.energy>30||!integer(e.ap,1)||e.ap>3||e.max!==1||
   Object.keys(e).length!==6||
   Object.keys(e).some(k=>!['op','type','color','energy','ap','max'].includes(k))))
   throw Error(path+'['+i+'] invalid fresh-name hand entry');
  if(e.op==='deployOutsideNameColorEnergy'&&(
   typeof e.name!=='string'||!e.name.trim()||e.name.length>80||
   !['red','blue','yellow','green','purple'].includes(e.color)||
   !integer(e.maxEnergy)||e.maxEnergy>30||e.line!=='energy'||e.optional!==true||
   Object.keys(e).length!==6||
   Object.keys(e).some(k=>!['op','name','color','maxEnergy','line','optional'].includes(k))))
   throw Error(path+'['+i+'] invalid colored energy-line entry');
  if(e.op==='searchTopDistinctBottomDiscard'&&(
   !['red','blue','yellow','green','purple'].includes(e.color)||
   !integer(e.maxEnergy,0)||e.maxEnergy>30||
   Object.keys(e).length!==3||
   Object.keys(e).some(k=>!['op','color','maxEnergy'].includes(k))))
   throw Error(path+'['+i+'] invalid distinct-name top search');
  if(e.op==='buffOwnOthersFixed'&&(
   !integer(e.bp,500)||e.bp>5000||e.bp%500!==0||
   !integer(e.count,1)||e.count>3||
   Object.keys(e).length!==3||
   Object.keys(e).some(k=>!['op','bp','count'].includes(k))))
   throw Error(path+'['+i+'] invalid fixed other-character BP');
  if(e.op==='buffOwnNames'&&(
   !Array.isArray(e.names)||e.names.length<2||e.names.length>4||
   e.names.some(n=>typeof n!=='string'||!n.trim()||n.length>80)||
   new Set(e.names).size!==e.names.length||
   !integer(e.bp,500)||e.bp>5000||e.bp%500!==0||e.optional!==true||
   Object.keys(e).length!==4||
   Object.keys(e).some(k=>!['op','names','bp','optional'].includes(k))))
   throw Error(path+'['+i+'] invalid named own-character BP');
  if(e.op==='restNamedActiveFrontThenDraw'){
   const named=typeof e.name==='string'&&!!e.name.trim()&&e.name.length<=80&&
    integer(e.draw,1)&&e.draw<=10&&Object.keys(e).length===3&&
    Object.keys(e).every(k=>['op','name','draw'].includes(k));
   // No printed name: any active own front character. Draw 3 is that sentence.
   const unnamed=e.name===undefined&&e.draw===3&&Object.keys(e).length===2&&
    Object.keys(e).every(k=>['op','draw'].includes(k));
   if(!(named||unnamed))throw Error(path+'['+i+'] invalid named active-front rest');
  }
  if(e.op==='mayDrawDiscardIfOwnEvent'&&Object.keys(e).some(k=>k!=='op'))
   throw Error(path+'['+i+'] invalid event-gated optional draw');
  if(e.op==='buffSelfIfFrontOpen'&&(
   !integer(e.bp,500)||e.bp>5000||e.bp%500!==0||
   Object.keys(e).length!==2||
   Object.keys(e).some(k=>!['op','bp'].includes(k))))
   throw Error(path+'['+i+'] invalid open-front self BP');
  if(e.op==='buffOwnOthersUpTo'&&(
   !integer(e.bp,1)||e.bp>5000||e.count!==1||e.upgradeCount!==2||
   typeof e.upgradeName!=='string'||!e.upgradeName.trim()||e.upgradeName.length>80||
   Object.keys(e).length!==5||
   Object.keys(e).some(k=>!['op','bp','count','upgradeName','upgradeCount'].includes(k))))
   throw Error(path+'['+i+'] invalid upgraded other-character BP');
  if(e.op==='restOwnFrontOne'&&(e.optional!==true||Object.keys(e).length!==2||
   Object.keys(e).some(k=>!['op','optional'].includes(k))))
   throw Error(path+'['+i+'] invalid own front REST');
  if(e.op==='buffEnergyNamedIfRaidedFront'&&(
   typeof e.name!=='string'||!e.name.trim()||e.name.length>80||
   typeof e.raidedName!=='string'||!e.raidedName.trim()||e.raidedName.length>80||
   !integer(e.energy)||e.energy>30||!integer(e.bp,500)||e.bp>5000||e.bp%500!==0||
   e.optional!==true||Object.keys(e).length!==6||
   Object.keys(e).some(k=>!['op','name','raidedName','energy','bp','optional'].includes(k))))
   throw Error(path+'['+i+'] invalid raided-name energy buff');
  if(e.op==='buffOwnIfAbovePrinted'&&(
   !integer(e.min,1)||e.min>8||!integer(e.bp,500)||e.bp>5000||e.bp%500!==0||
   e.optional!==true||Object.keys(e).length!==4||
   Object.keys(e).some(k=>!['op','min','bp','optional'].includes(k))))
   throw Error(path+'['+i+'] invalid above-printed buff');
  if(e.op==='nextScaledEventApDiscount'&&(
   e.once!=='name'||e.cardType!=='event'||
   !integer(e.baseEnergy,0)||e.baseEnergy>10||
   !integer(e.perOutsideEvents,1)||e.perOutsideEvents>8||
   Object.keys(e).length!==5||
   Object.keys(e).some(k=>!['op','once','cardType','baseEnergy','perOutsideEvents'].includes(k))))
   throw Error(path+'['+i+'] invalid scaled event AP discount');
  if(e.op==='allNamedEnergyBounce'&&(
   typeof e.name!=='string'||!e.name.trim()||e.name.length>80||
   typeof e.discountName!=='string'||!e.discountName.trim()||e.discountName.length>80||
   !integer(e.maxEnergy,0)||e.maxEnergy>30||
   e.once!=='name'||e.discountNoRaid!==true||
   Object.keys(e).length!==6||
   Object.keys(e).some(k=>!['op','name','maxEnergy','once','discountName','discountNoRaid'].includes(k))))
   throw Error(path+'['+i+'] invalid all-named energy bounce');
  if(e.op==='grantSubaruHandTaxThisTurn'&&Object.keys(e).some(k=>k!=='op'))
   throw Error(path+'['+i+'] invalid Subaru hand-tax grant');
  if(e.op==='scheduleAttackStartAp'&&(e.count!==1||Object.keys(e).length!==2||
   Object.keys(e).some(k=>!['op','count'].includes(k))))
   throw Error(path+'['+i+'] invalid attack-start AP ready');
  if(e.op==='banAttackMoveOtherLine'&&(e.optional!==true||Object.keys(e).length!==2||
   Object.keys(e).some(k=>!['op','optional'].includes(k))))
   throw Error(path+'['+i+'] invalid trait attack-ban line move');
  if(e.op==='optionalRetireExceptNamesTuckActive'&&(
   e.optional!==true||typeof e.requiresName!=='string'||!e.requiresName.trim()||
   e.requiresName.length>80||!Array.isArray(e.exceptNames)||e.exceptNames.length!==2||
   new Set(e.exceptNames).size!==2||!e.exceptNames.includes(e.requiresName)||
   e.exceptNames.some(n=>typeof n!=='string'||!n.trim()||n.length>80)||
   Object.keys(e).length!==4||
   Object.keys(e).some(k=>!['op','optional','requiresName','exceptNames'].includes(k))))
   throw Error(path+'['+i+'] invalid named retirement tuck');
  if((e.op==='deployOutsideNamedRestRetireEnd'||e.op==='grantNamedLoseBattleReady')&&(
   typeof e.name!=='string'||!e.name.trim()||e.name.length>80||
   !['red','blue','yellow','green','purple'].includes(e.color)||
   e.maxEnergy!==0||e.optional!==true||Object.keys(e).length!==5||
   Object.keys(e).some(k=>!['op','name','color','maxEnergy','optional'].includes(k))))
   throw Error(path+'['+i+'] invalid named zero-energy Subaru grant');
  if(e.op==='buffAnyCharacter'&&(
   !integer(e.bp,500)||e.bp>5000||e.bp%500!==0||typeof e.optional!=='boolean'||
   typeof e.excludeSelf!=='boolean'||Object.keys(e).length!==4||
   Object.keys(e).some(k=>!['op','bp','optional','excludeSelf'].includes(k))))
   throw Error(path+'['+i+'] invalid either-side character buff');
  if(e.op==='chooseFrontOrOwnTrait'){
   // One choice covers the opponent's front and this controller's trait.
   // excludeName removes only the controller's printed name, not the front.
   const named=e.excludeName!==undefined;
   if(!integer(e.bp,500)||e.bp>5000||e.bp%500!==0||typeof e.optional!=='boolean'||
    typeof e.trait!=='string'||!e.trait.trim()||e.trait.length>80||
    (named&&(typeof e.excludeName!=='string'||!e.excludeName.trim()||e.excludeName.length>80))||
    Object.keys(e).length!==(named?5:4)||
    Object.keys(e).some(k=>!['op','bp','optional','trait',...(named?['excludeName']:[])].includes(k)))
    throw Error(path+'['+i+'] invalid front-or-own-trait choice');
  }
  if(e.op==='recoverOutsideFiltered'){
   // Printed required energy only. Generated energy and printed AP are
   // different numbers and are not filters here.
   const colors=['red','blue','yellow','green','purple'];
   const keys=Object.keys(e);
   const atMost=Object.hasOwn(e,'energyAtMost');
   const exact=Object.hasOwn(e,'energyExact');
   const traitOk=typeof e.trait==='string'&&!!e.trait.trim()&&e.trait.length<=80;
   const colorOk=colors.includes(e.color);
   const raidOk=e.raidKeyword===true;
   const excludeRaid=e.excludeRaidKeyword===true;
   const raise=e.raiseMax;
   let raiseOk=raise===undefined;
   if(raise&&typeof raise==='object'&&!Array.isArray(raise)){
    const raiseKeys=Object.keys(raise);
    const drop=Object.hasOwn(raise,'excludeSelf');
    raiseOk=typeof raise.trait==='string'&&!!raise.trait.trim()&&raise.trait.length<=80&&
     integer(raise.energyExact)&&raise.energyExact<=30&&
     integer(raise.min,1)&&raise.min<=8&&
     integer(raise.max,2)&&raise.max<=4&&raise.max>e.max&&
     (!drop||raise.excludeSelf===true)&&
     raiseKeys.length===(drop?5:4)&&
     raiseKeys.every(k=>['trait','energyExact','min','max',...(drop?['excludeSelf']:[])].includes(k));
   }
   const namesAny=Array.isArray(e.namesAny)&&e.namesAny.length>=2&&e.namesAny.length<=4&&
    new Set(e.namesAny).size===e.namesAny.length&&
    e.namesAny.every(n=>typeof n==='string'&&!!n.trim()&&n.length<=80&&n===n.trim());
   const namesIncludeAny=Array.isArray(e.namesIncludeAny)&&e.namesIncludeAny.length>=2&&
    e.namesIncludeAny.length<=4&&new Set(e.namesIncludeAny).size===e.namesIncludeAny.length&&
    e.namesIncludeAny.every(n=>typeof n==='string'&&!!n.trim()&&n.length<=40&&n===n.trim());
   const expected=['op','optional','max',
    ...(e.trait!==undefined?['trait']:[]),...(e.color!==undefined?['color']:[]),
    ...(e.type!==undefined?['type']:[]),
    ...(atMost?['energyAtMost']:[]),...(exact?['energyExact']:[]),
    ...(e.raidKeyword!==undefined?['raidKeyword']:[]),
    ...(e.excludeRaidKeyword!==undefined?['excludeRaidKeyword']:[]),
    ...(raise!==undefined?['raiseMax']:[]),
    ...(namesAny?['namesAny']:[]),...(namesIncludeAny?['namesIncludeAny']:[])];
   const filters=(traitOk?1:0)+(colorOk?1:0)+(atMost?1:0)+(exact?1:0)+(raidOk?1:0)+
    (excludeRaid?1:0)+(namesAny?1:0)+(namesIncludeAny?1:0);
   if(typeof e.optional!=='boolean'||!integer(e.max,1)||e.max>2||filters<1||
    (atMost&&exact)||
    (atMost&&(!integer(e.energyAtMost)||e.energyAtMost>30))||
    (exact&&(!integer(e.energyExact)||e.energyExact>30))||
    (e.trait!==undefined&&!traitOk)||(e.color!==undefined&&!colorOk)||
    (e.type!==undefined&&e.type!=='character'&&e.type!=='event')||
    (e.raidKeyword!==undefined&&!raidOk)||
    (e.excludeRaidKeyword!==undefined&&!excludeRaid)||
    (raidOk&&excludeRaid)||!raiseOk||
    keys.length!==expected.length||keys.some(k=>!expected.includes(k)))
    throw Error(path+'['+i+'] invalid filtered outside recovery');
  }
  if(e.op==='revealHandBottom'){
   const plain=Object.keys(e).length===1;
   const follow=integer(e.thenBuffBp,500)&&e.thenBuffBp<=5000&&e.thenBuffBp%500===0&&
    e.thenBuffOptional===true&&typeof e.excludeSelf==='boolean'&&
    integer(e.drawIfPrintedBp,500)&&e.drawIfPrintedBp<=50000&&e.drawIfPrintedBp%500===0&&
    Object.keys(e).length===5&&
    Object.keys(e).every(k=>['op','thenBuffBp','thenBuffOptional','excludeSelf','drawIfPrintedBp'].includes(k));
   if(!plain&&!follow)throw Error(path+'['+i+'] invalid revealed hand-to-bottom');
  }
  if(e.op==='payApDeployMovedActive'&&(
   e.ap!==1||e.optional!==true||e.minEnergy!==4||e.energyColor!=='blue'||
   e.once!=='name'||typeof e.exclusiveTrait!=='string'||!e.exclusiveTrait.trim()||
   e.exclusiveTrait.length>40||Object.keys(e).length!==7||
   Object.keys(e).some(k=>!['op','ap','optional','minEnergy','energyColor','exclusiveTrait','once'].includes(k))))
   throw Error(path+'['+i+'] invalid moved-card active entry');
  if(e.op==='grantOtherRequiredEnergyThisTurn'&&(
   e.amount!==2||Object.keys(e).length!==2||
   Object.keys(e).some(k=>!['op','amount'].includes(k))))
   throw Error(path+'['+i+'] invalid required-energy');
  if(e.op==='activeOtherTrait'&&(
   typeof e.trait!=='string'||!e.trait.trim()||e.trait.length>80||
   Object.keys(e).length!==2||Object.keys(e).some(k=>!['op','trait'].includes(k))))
   throw Error(path+'['+i+'] invalid other-trait ACTIVE');
  if(e.op==='outsideColorEnergyHandOrRest'&&(
   !['blue','green','red','yellow','purple'].includes(e.color)||
   !integer(e.energy)||e.energy>30||e.optional!==true||
   Object.keys(e).length!==4||
   Object.keys(e).some(k=>!['op','color','energy','optional'].includes(k))))
   throw Error(path+'['+i+'] invalid outside hand-or-rest entry');
  if(e.op==='maySwapOwnFrontEnergy'&&(
   e.optional!==true||
   !((typeof e.excludeSelf==='boolean'&&e.withSelf===undefined)||
    (e.withSelf===true&&e.excludeSelf===undefined))||
   Object.keys(e).length!==3||
   Object.keys(e).some(k=>!['op','optional','excludeSelf','withSelf'].includes(k))))
   throw Error(path+'['+i+'] invalid own front and energy swap');
  if(e.op==='mayShiftOwnCharacter'){
   const named=Array.isArray(e.names)&&e.names.length>=2&&e.names.length<=4&&
    new Set(e.names).size===e.names.length&&
    e.names.every(n=>typeof n==='string'&&!!n.trim()&&n===n.trim()&&n.length<=80)&&
    e.optional===true&&Object.keys(e).length===3&&
    Object.keys(e).every(k=>k==='op'||k==='names'||k==='optional');
   if(!(Object.keys(e).length===1||named))
    throw Error(path+'['+i+'] invalid own character line shift');
  }
  if(e.op==='mayShiftOwnOnPlay'&&Object.keys(e).length!==1)
   throw Error(path+'['+i+'] invalid on-play line shift');
  if(e.op==='grantOwnFieldAttackKit'){
   const listed=Array.isArray(e.sniperNames);
   const single=typeof e.sniperName==='string';
   const namesOk=listed&&e.sniperNames.length>=1&&e.sniperNames.length<=4&&
    e.sniperNames.every(n=>typeof n==='string'&&!!n.trim()&&n.length<=80)&&
    new Set(e.sniperNames).size===e.sniperNames.length;
   if(e.bp!==2500||e.optional!==false||single===listed||
    (single&&(!e.sniperName.trim()||e.sniperName.length>80))||
    (listed&&!namesOk)||Object.keys(e).length!==4||
    Object.keys(e).some(k=>!['op','bp','optional',listed?'sniperNames':'sniperName'].includes(k)))
    throw Error(path+'['+i+'] invalid own-field attack kit');
  }
  if(e.op==='activeOwnTraitExceptName'&&(
   e.optional!==true||typeof e.trait!=='string'||!e.trait.trim()||e.trait.length>80||
   typeof e.excludeName!=='string'||!e.excludeName.trim()||e.excludeName.length>80||
   Object.keys(e).length!==4||
   Object.keys(e).some(k=>!['op','optional','trait','excludeName'].includes(k))))
   throw Error(path+'['+i+'] invalid below-printed trait activation');
  if(e.op==='buffNamedFrontsThisTurn'){
   const names=e.targets;
   const one=t=>t&&typeof t==='object'&&!Array.isArray(t)&&typeof t.name==='string'&&
    !!t.name.trim()&&t.name.length<=80&&t.bp===1000&&t.impactNull===true&&
    Object.keys(t).length===3&&Object.keys(t).every(k=>['name','bp','impactNull'].includes(k));
   if(!Array.isArray(names)||names.length!==2||!names.every(one)||
    names[0].name===names[1].name||Object.keys(e).length!==2||
    Object.keys(e).some(k=>!['op','targets'].includes(k)))
    throw Error(path+'['+i+'] invalid named front grants');
  }
  if(e.op==='mayRetireSelfDraw'&&((e.count!==1&&e.count!==2)||Object.keys(e).length!==2))
   throw Error(path+'['+i+'] invalid self-retire draw');
  if(e.op==='handOutsideIfEnergy'&&Object.keys(e).length!==1)
   throw Error(path+'['+i+'] invalid energy-line hand leave');
  if(e.op==='drawEndIfExclusiveTrait'&&(
   typeof e.trait!=='string'||!e.trait.trim()||e.trait.length>40||Object.keys(e).length!==2))
   throw Error(path+'['+i+'] invalid exclusive-trait deck end');
  if(e.op==='mayShiftStepOther'&&Object.keys(e).length!==1)
   throw Error(path+'['+i+'] invalid step line shift');
  if(e.op==='buffOwnByFrontDuration'&&(e.bp!==2000||e.optional!==true||Object.keys(e).length!==3))
   throw Error(path+'['+i+'] invalid front-duration buff');
  if(e.op==='frontBaseOrInstead'&&(
   !['restSkip','bounce'].includes(e.base)||e.instead!=='retire'||e.bp!==5000||
   e.optional!==false||typeof e.name!=='string'||!e.name.trim()||e.name.length>80||
   Object.keys(e).length!==6))
   throw Error(path+'['+i+'] invalid may-instead front choice');
  if(e.op==='drawThenMayPayDraw'&&(
   e.handAtMost!==3||e.first!==1||e.pay!==1||e.more!==2||Object.keys(e).length!==5))
   throw Error(path+'['+i+'] invalid optional AP draw');
  if(e.op==='grantImpactNullThisTurn'&&(e.optional!==true||Object.keys(e).length!==2))
   throw Error(path+'['+i+'] invalid this-turn impact null');
  if(e.op==='retireOppFrontByNameCap'&&(
   e.base!==3000||e.named!==5000||e.optional!==false||typeof e.name!=='string'||
   !e.name.trim()||e.name.length>80||Object.keys(e).length!==5))
   throw Error(path+'['+i+'] invalid named retirement cap');
  if(e.op==='recoverOutsideTrigger'&&(
   e.trigger!=='final'||e.max!==1||e.optional!==true||Object.keys(e).length!==4))
   throw Error(path+'['+i+'] invalid outside trigger recovery');
  if(e.op==='drawIfPreviousHandName'&&(
   typeof e.name!=='string'||!e.name.trim()||e.name.length>80||Object.keys(e).length!==2))
   throw Error(path+'['+i+'] invalid previous-card draw');
  if(e.op==='mayHandThenSelfDeckTop'&&Object.keys(e).length!==1)
   throw Error(path+'['+i+'] invalid hand payment deck top');
  if(e.op==='optionalLifeToHandUntilStart'&&(
   e.bp!==2000||e.untargetable!==true||Object.keys(e).length!==3||
   Object.keys(e).some(k=>!['op','bp','untargetable'].includes(k))))
   throw Error(path+'['+i+'] invalid optional life protection');
  if(e.op==='armNextNamedTraitEntry'&&(
   typeof e.name!=='string'||!e.name.trim()||e.name.length>80||
   typeof e.trait!=='string'||!e.trait.trim()||e.trait.length>80||
   typeof e.onceName!=='string'||!e.onceName.trim()||e.onceName.length>80||
   Object.keys(e).length!==4||
   Object.keys(e).some(k=>!['op','name','trait','onceName'].includes(k))))
   throw Error(path+'['+i+'] invalid next named-trait entry draw');
 }
}
// Explicit conditional benefits are pure board queries. No generic card-text
// inference, no effect queue, no cached energy or BP modifier.
function validatePassiveBonuses(card){
 const entries=card.passiveBonuses;
 if(entries===undefined)return null;
 if(card.type==='event'||!Array.isArray(entries)||!entries.length||entries.length>3)
  throw Error(card.id+' unsupported passive bonuses');
 for(const p of entries){
  if(!p||typeof p!=='object'||Array.isArray(p)||!p.condition||
   Object.keys(p).some(k=>!['condition','bp','extraEnergy','extraDamage','impact','bpEach','impactNull','attackDamage','doubleBlock','step','enterActive','doubleAttack'].includes(k))||
   (p.bp===undefined&&p.extraEnergy===undefined&&p.extraDamage===undefined&&p.impact===undefined&&p.bpEach===undefined&&p.impactNull===undefined&&p.attackDamage===undefined&&p.doubleBlock!==true&&p.step!==true&&p.enterActive!==true&&p.doubleAttack!==true)||
   (p.enterActive!==undefined&&(p.enterActive!==true||card.type!=='character'||
    p.condition?.kind!=='ownOutsideTraitCountAtLeast'||p.condition.turn!=='any'||Object.keys(p).length!==2))||
   (p.doubleAttack!==undefined&&(p.doubleAttack!==true||card.type!=='character'||
    p.condition?.kind!=='ownOutsideTraitCountAtLeast'||p.condition.turn!=='own'||
    Object.keys(p).some(k=>!['condition','bp','doubleAttack'].includes(k))))||
   (p.step!==undefined&&p.step!==true)||
   (p.doubleBlock!==undefined&&p.doubleBlock!==true)||
   (p.doubleBlock===true&&(p.bp!==undefined||p.extraEnergy!==undefined||p.extraDamage!==undefined||
    p.impact!==undefined||p.bpEach!==undefined||p.impactNull!==undefined||p.attackDamage!==undefined))||
   (p.bp!==undefined&&(
    p.condition?.kind==='ownNameAbsent'||p.condition?.kind==='ownHandCountAtMost'
     ?(!Number.isInteger(p.bp)||p.bp>=0||p.bp<-5000||p.bp%500!==0)
     :(!integer(p.bp,1)||p.bp>5000)))||
   (p.extraEnergy!==undefined&&(!integer(p.extraEnergy,1)||p.extraEnergy>3))||
   (p.extraDamage!==undefined&&(!integer(p.extraDamage,1)||
    (p.extraDamage!==1&&p.extraDamage!==2&&p.extraDamage!==6)))||
   (p.impact!==undefined&&p.impact!==1)||
   (p.impactNull!==undefined&&p.impactNull!==true)||
   (p.attackDamage!==undefined&&(p.attackDamage!==2||p.bp!==undefined||p.extraEnergy!==undefined||
    p.extraDamage!==undefined||p.impact!==undefined||p.bpEach!==undefined))||
   (p.bpEach!==undefined&&(!integer(p.bpEach,1)||p.bpEach>5000||p.bpEach%500!==0||
    p.bp!==undefined||p.extraEnergy!==undefined||p.extraDamage!==undefined||p.impact!==undefined||p.impactNull!==undefined)))
    throw Error(card.id+' invalid passive bonus');
  // 【インパクト（1）】 from a live condition is not added on top of a
  // printed impact keyword or a facedown-under impact. No FAQ stacks them.
  if(p.impact===1&&(card.printedImpact||card.raidImpact||card.conditionalUnderFaceDown?.impact))
   throw Error(card.id+' conditional impact does not stack with a printed impact profile');
  if(p.impactNull===true&&card.impactNull)
   throw Error(card.id+' passive impact null does not stack with printed impact null');
  const q=p.condition;
  if(p.extraDamage!==undefined&&(card.type!=='character'||
   (q.turn!=='own'&&q.turn!=='any')))
   throw Error(card.id+' extra damage must be printed own-turn character bonus');
  if(q.logic==='all'||q.logic==='any'){
   if(!['own','opponent','any'].includes(q.turn)||!Array.isArray(q.checks)||
    q.checks.length<2||q.checks.length>3||
    q.checks.some(c=>!c||typeof c!=='object'||Array.isArray(c))||
    Object.keys(q).some(k=>!['logic','turn','checks'].includes(k)))
    throw Error(card.id+' invalid or cyclic passive condition');
   for(const check of q.checks)assertLiveCondition(check,card.id);
   // Absence alone stays a penalty. A positive bonus needs another clause.
   if(q.checks.every(c=>c.kind==='ownNameAbsent')&&
    (p.bp===undefined||p.bp>=0||p.extraEnergy!==undefined||
     p.extraDamage!==undefined||p.impact!==undefined||p.bpEach!==undefined||p.doubleBlock!==undefined))
    throw Error(card.id+' name-absence penalty is BP only');
  }else assertLiveCondition(q,card.id);
  if(q.kind==='ownNameAbsent'&&(p.bp===undefined||p.extraEnergy!==undefined||
   p.extraDamage!==undefined||p.impact!==undefined||p.bpEach!==undefined||p.impactNull!==undefined||
   p.doubleBlock!==undefined))
   throw Error(card.id+' name-absence penalty is BP only');
  if(q.kind==='ownHandCountAtMost'&&p.bp!==undefined&&(p.bp!==-2000||q.max!==5||q.turn!=='any'||
   p.extraEnergy!==undefined||p.extraDamage!==undefined||p.impact!==undefined||
   p.bpEach!==undefined||p.impactNull!==undefined||p.doubleBlock!==undefined||
   p.attackDamage!==undefined||p.step!==undefined))
   throw Error(card.id+' hand-count penalty is BP-2000 only');
  if((q.kind==='ownRestPrintedBpAtMost'||q.kind==='oppRestCharacterCount')&&p.bpEach===undefined)
   throw Error(card.id+' per-card printed BP bonus needs bpEach');
  if(p.bpEach!==undefined&&!['ownRestPrintedBpAtMost','oppRestCharacterCount','ownPrintedApAtLeast','ownDistinctTraitNames'].includes(q.kind))
   throw Error(card.id+' per-card printed BP bonus needs bpEach');
  if(q.kind==='ownDistinctTraitNames'&&p.bpEach!==undefined&&q.min!==1)
   throw Error(card.id+' distinct-name BP scales by each printed name');
  if(p.extraEnergy!==undefined&&q.kind==='ownEnergyAtLeast')
   throw Error(card.id+' invalid or cyclic passive condition');
 }
 return Object.freeze(entries.map(p=>Object.freeze({...p,
  condition:Object.freeze({...p.condition,
   ...(p.condition.kind==='ownFieldHasAllNames'||p.condition.kind==='ownAnyNameExists'||p.condition.kind==='ownNamedCardsUsedThisTurn'?{names:Object.freeze([...p.condition.names])}:{}),
   ...(p.condition.logic==='all'||p.condition.logic==='any'?{checks:Object.freeze(p.condition.checks.map(c=>Object.freeze({...c,
    ...(Array.isArray(c.names)?{names:Object.freeze([...c.names])}:{})})))}:{})})})));
}
function normalize(card,packId){
 if(!card||typeof card!=='object'||Array.isArray(card)||typeof card.id!=='string'||!card.id.trim())
  throw Error('Invalid card identifier');
 if(!V2_CARD_TYPES.includes(card.type))throw Error(card.id+' unsupported type');
 if(!integer(card.energy)||card.energy>100||!integer(card.ap,1)||card.ap>3||
   !integer(card.bp)||!integer(card.gen)||card.gen>10||
   typeof card.color!=='string'||!card.color.trim()||typeof card.name!=='string'||!card.name.trim())
  throw Error(card.id+' invalid printed characteristics');
 // Extra official names. They never replace card.name or card.id.
 const nameAliases=card.nameAliases;
 if(nameAliases!==undefined&&(!Array.isArray(nameAliases)||!nameAliases.length||
  nameAliases.length>3||nameAliases.some(n=>typeof n!=='string'||!n.trim()||
   n.length>80||n===card.name)||new Set(nameAliases).size!==nameAliases.length))
  throw Error(card.id+' invalid printed name aliases');
 if(card.trigger!=null&&!V2_TRIGGERS.includes(card.trigger))
  throw Error(card.id+' trigger not yet supported by universal v2 (fail closed)');
 if(card.raidBaseNames!==undefined&&(
  !Array.isArray(card.raidBaseNames)||
  !(card.raidTrait?card.raidBaseNames.length===1:
   card.raidName&&card.raidBaseNames.length>=2&&card.raidBaseNames.includes(card.raidName))||
  card.raidBaseNames.some(x=>typeof x!=='string'||!x.trim())||
  new Set(card.raidBaseNames).size!==card.raidBaseNames.length
 ))throw Error(card.id+' invalid alternative Raid bases');
 if(card.raidRequiresNames!==undefined&&(
  !card.raidName||!Array.isArray(card.raidRequiresNames)||!card.raidRequiresNames.length||
  card.raidRequiresNames.some(x=>typeof x!=='string'||!x.trim())||
  new Set(card.raidRequiresNames).size!==card.raidRequiresNames.length
 ))throw Error(card.id+' invalid named Raid prerequisite');
 const underProfile=card.conditionalUnderFaceDown??null;
 if(underProfile!==null&&(
  card.type!=='character'||!card.raidName||
  !integer(underProfile.bp,1)||underProfile.bp>5000||
  underProfile.impact!==1||
  !integer(underProfile.leaveReplacementMinBp,1)||underProfile.leaveReplacementMinBp>5000||
  Object.keys(underProfile).some(k=>!['bp','impact','leaveReplacementMinBp'].includes(k))
 ))throw Error(card.id+' unsupported facedown under-card profile');
 const standing=card.facedownUnderStanding??null;
 if(standing!==null&&(
  card.type!=='character'||!!card.raidName||underProfile||
  card.impactNull===true||card.printedImpact!==undefined||
  !integer(standing.bp,500)||standing.bp>5000||standing.bp%500!==0||
  standing.impactNull!==true||
  !integer(standing.leaveReplacementMinBp,1)||standing.leaveReplacementMinBp>5000||
  Object.keys(standing).length!==3||
  Object.keys(standing).some(k=>!['bp','impactNull','leaveReplacementMinBp'].includes(k))
 ))throw Error(card.id+' unsupported facedown standing');
 if(card.raidFromRaid!==undefined&&(
  !card.raidName||card.type!=='character'||
  !Array.isArray(card.raidFromRaid)||!card.raidFromRaid.length||
  card.raidFromRaid.some(n=>typeof n!=='string'||!n.trim())||
  new Set(card.raidFromRaid).size!==card.raidFromRaid.length
 ))throw Error(card.id+' invalid explicitly permitted re-Raid names');
 if(card.raidName!=null&&(card.type!=='character'||typeof card.raidName!=='string'||!card.raidName.trim()))
  throw Error(card.id+' invalid Raid target');
 if(card.raidTrait!==undefined&&(card.type!=='character'||card.raidName||
  typeof card.raidTrait!=='string'||!card.raidTrait.trim()||card.raidTrait.length>40))
  throw Error(card.id+' invalid trait Raid');
 if((card.attackEnergyMin!==undefined||card.blockEnergyMin!==undefined)&&(
  card.type!=='character'||
  (card.attackEnergyMin!==undefined&&(!integer(card.attackEnergyMin,1)||card.attackEnergyMin>30))||
  (card.blockEnergyMin!==undefined&&(!integer(card.blockEnergyMin,1)||card.blockEnergyMin>30))))
  throw Error(card.id+' invalid energy attack or block gate');
 // A trigger is not inferred from its icon alone when printed handling varies.
 // Only these explicit profiles have full runtime handlers in this milestone.
 const triggerEffect=card.triggerEffect??null;
 if(card.traits!==undefined&&(!Array.isArray(card.traits)||
  card.traits.some(v=>typeof v!=='string'||!v.trim())))
  throw Error(card.id+' invalid printed traits');
 const traitComponents=card.traitComponents;
 // Source-verified composite meaning, not guessed from arbitrary slash strings.
 // Preserve printed traits as written; explicitly typed components count as
 // separate affinities only where the title adapter pins the official proof.
 if(traitComponents!==undefined&&(
  !Array.isArray(traitComponents)||traitComponents.length<2||traitComponents.length>3||
  traitComponents.some(x=>typeof x!=='string'||!x.trim()||x!==x.trim())||
  new Set(traitComponents).size!==traitComponents.length||
  !Array.isArray(card.traits)||card.traits.length!==1||
  card.traits[0].split(/[／/]/).map(x=>x.trim()).join('／')!==traitComponents.join('／')
 ))throw Error(card.id+' invalid audited compound traits');
 if(card.trigger==='special'){
  const plain=triggerEffect?.op==='retireOppFront'&&Object.keys(triggerEffect).every(k=>k==='op');
  const kmr=triggerEffect?.op==='kmr'&&/^KMR-1-\d\d\d$/.test(triggerEffect.id)&&
   triggerEffect.slot==='trigger'&&triggerEffect.id===card.id&&
   Object.keys(triggerEffect).every(k=>['op','id','slot'].includes(k));
  if(!triggerEffect||!(plain||kmr))
   throw Error(card.id+' SPECIAL requires explicit supported target profile');
 }else if(card.trigger==='color'){
  const retired=triggerEffect?.op==='retireOppFrontUnderBp'&&
   integer(triggerEffect.bp,1)&&triggerEffect.bp<=50000&&
   Object.keys(triggerEffect).every(k=>['op','bp'].includes(k));
  const restSkip=triggerEffect?.op==='restOppFrontSkipNextActive'&&
   Object.keys(triggerEffect).length===1;
  // Official COLOR return-to-hand effects share physical Raid/Q62 handling.
  // Never treat this as retirement or extend eligibility past printed BP.
  const bounced=triggerEffect?.op==='bounceOppFrontUnderBp'&&
   integer(triggerEffect.bp,1)&&triggerEffect.bp<=50000&&
   Object.keys(triggerEffect).length===2;
  const alternate=triggerEffect?.alternatePrintedBp;
  const deploy=(from)=>triggerEffect?.op===from&&
   typeof triggerEffect.color==='string'&&!!triggerEffect.color.trim()&&
   integer(triggerEffect.maxEnergy)&&triggerEffect.maxEnergy<=30&&
   integer(triggerEffect.ap,1)&&triggerEffect.ap<=3&&
   (from==='deployOutsideCharacter'?triggerEffect.frontOnly===true:
    (alternate===undefined||integer(alternate,500)&&alternate<=50000&&alternate%500===0))&&
   Object.keys(triggerEffect).every(k=>['op','color','maxEnergy','ap',
    ...(from==='deployOutsideCharacter'?['frontOnly']:[]),
    ...(from==='deployHandCharacter'&&alternate!==undefined?['alternatePrintedBp']:[])].includes(k));
  if(!retired&&!restSkip&&!bounced&&!deploy('deployHandCharacter')&&!deploy('deployOutsideCharacter'))
   throw Error(card.id+' COLOR requires supported printed deployment/retirement/return profile');
 }else if(card.trigger==='raid'){
  if(!card.raidName||card.type!=='character'||triggerEffect!=null)
   throw Error(card.id+' RAID trigger requires explicitly registered Raid character');
 }else if(triggerEffect!=null)throw Error(card.id+' unexpected trigger effect definition');
 // Main-action selectors must be fully explicit: unknown card text is not
 // assumed to behave like the Kamina choose-up-to-two ability.
 // Printed follow-up applies only to the card recovered by its own controller.
 const ownOutsideRecovery=card.ownOutsideRecovery??null;
 const recoveryRest=ownOutsideRecovery?.op==='restSelfToEnergy'&&
  ownOutsideRecovery.optional===true&&ownOutsideRecovery.rest===true&&
  Object.keys(ownOutsideRecovery).length===3&&
  Object.keys(ownOutsideRecovery).every(k=>['op','optional','rest'].includes(k));
 const recoveryMeet=ownOutsideRecovery?.op==='playSelfMeetEnergy'&&
  ownOutsideRecovery.optional===true&&
  typeof ownOutsideRecovery.activeSourceName==='string'&&
  !!ownOutsideRecovery.activeSourceName.trim()&&
  ownOutsideRecovery.activeSourceName.length<=80&&
  Object.keys(ownOutsideRecovery).length===3&&
  Object.keys(ownOutsideRecovery).every(k=>['op','optional','activeSourceName'].includes(k));
 if(ownOutsideRecovery!==null&&(card.type!=='character'||!(recoveryRest||recoveryMeet)))
  throw Error(card.id+' unsupported own-outside recovery entry');
 if(card.enterActiveIfOpponentRest!==undefined&&
    (card.type!=='character'||card.enterActiveIfOpponentRest!==true))
   throw Error(card.id+' invalid conditional ACTIVE entry');
  if(card.enterAlwaysActive!==undefined&&
    (!['character','field'].includes(card.type)||card.enterAlwaysActive!==true||
     card.enterActiveIfOpponentRest===true))
   throw Error(card.id+' invalid unconditional ACTIVE entry');
  if(card.enterActiveIfName!==undefined&&(
   !['character','field'].includes(card.type)||
   typeof card.enterActiveIfName!=='string'||!card.enterActiveIfName.trim()||
   card.enterActiveIfName.length>80||card.enterAlwaysActive===true))
   throw Error(card.id+' invalid named ACTIVE entry');
 const doubleAttackIfFrontNames=card.doubleAttackIfFrontNames;
 if(doubleAttackIfFrontNames!==undefined&&(
  card.type!=='character'||!Array.isArray(doubleAttackIfFrontNames)||
  doubleAttackIfFrontNames.length!==2||
  new Set(doubleAttackIfFrontNames).size!==2||
  doubleAttackIfFrontNames.some(n=>typeof n!=='string'||!n.trim()||n.length>80||n!==n.trim())
 ))throw Error(card.id+' invalid front-name double attack');
  if(card.frontForbidden!==undefined&&(card.type!=='character'||card.frontForbidden!==true))
  throw Error(card.id+' invalid front-line restriction');
 if(card.energyForbidden!==undefined&&(card.type!=='character'||card.energyForbidden!==true||card.frontForbidden===true))
  throw Error(card.id+' invalid energy-line restriction');
 const colorTriggerFieldSubstitution=card.colorTriggerFieldSubstitution??null;
 if(colorTriggerFieldSubstitution!==null&&
  (card.type!=='character'||card.color!==colorTriggerFieldSubstitution||
   typeof colorTriggerFieldSubstitution!=='string'||!colorTriggerFieldSubstitution.trim()))
  throw Error(card.id+' invalid live COLOR field-substitution profile');
 if(card.colorTriggerMayField!==undefined&&(card.colorTriggerMayField!==true||
  card.type!=='event'||card.trigger!=='color'||triggerEffect?.op!=='deployHandCharacter'))
  throw Error(card.id+' invalid color-trigger field alternative');
 const mainAbility=card.mainAbility??null;
 // Generic printed FIELD cost: REST itself, truly retire it, then either one
 // optional named CHARACTER from OWN OUTSIDE enters ACTIVE ENERGY for no AP,
 // or the printed draw-two then discard-one. The two continuations do not mix.
 const fieldThen=mainAbility?.then;
 const fieldDeploy=fieldThen?.[0]?.op==='deployNamedFromZones'&&
  fieldThen[0].zones?.length===1&&fieldThen[0].zones[0]==='outside'&&
  fieldThen[0].line==='energy'&&fieldThen[0].ready===true&&
  fieldThen[0].optional===true&&
  fieldThen[0].color!==undefined&&
  fieldThen[0].ap===1;
 const fieldDraw=fieldThen?.[0]?.op==='drawDiscard'&&
  fieldThen[0].count===2&&fieldThen[0].discardCount===1&&
  Object.keys(fieldThen[0]).length===3&&
  Object.keys(fieldThen[0]).every(k=>['op','count','discardCount'].includes(k));
 const fieldHand=fieldThen?.[0]?.op==='deployOwnHandRestOrRaid'&&
  fieldThen[0].optional===false&&fieldThen[0].names===null&&
  fieldThen[0].type==='character'&&fieldThen[0].max===1;
 const fieldBuff=fieldThen?.[0]?.op==='buffOwnField'&&
  fieldThen[0].optional===false&&fieldThen[0].excludeSelf===false&&
  fieldThen[0].all===true&&fieldThen[0].bp===500&&
  fieldThen[0].filter?.field==='type'&&fieldThen[0].filter?.value==='character'&&
  Object.keys(fieldThen[0]).length===6&&
  Object.keys(fieldThen[0]).every(k=>['op','filter','bp','optional','excludeSelf','all'].includes(k));
 const fieldRestRetireThen=mainAbility?.op==='fieldRestRetireThen'&&
  card.type==='field'&&Object.keys(mainAbility).length===2&&
  Array.isArray(fieldThen)&&fieldThen.length===1&&(fieldDeploy||fieldDraw||fieldHand||fieldBuff);
 const fieldRestRetire=mainAbility?.op==='fieldRestRetire'&&
  card.type==='field'&&Object.keys(mainAbility).length===1;
 if(fieldRestRetireThen)verifyProgram(mainAbility.then,card.id+'.mainAbility.then');
 const sequenceStep=mainAbility?.then?.[0];
 const sequenceEntry=sequenceStep?.op==='deployOutsideColorTraitRest'||
  sequenceStep?.op==='deployOwnHandRest'||sequenceStep?.op==='recoverOutsideAny';
 const sequenceGate=mainAbility?.gate===undefined||(
  mainAbility.gate?.kind==='oppCharacterBpAtLeast'&&integer(mainAbility.gate.bp,500)&&
  mainAbility.gate.bp<=50000&&mainAbility.gate.bp%500===0&&
  Object.keys(mainAbility.gate).length===2&&
  Object.keys(mainAbility.gate).every(k=>['kind','bp'].includes(k)));
 const sequenceDraw=mainAbility?.draw===undefined||mainAbility.draw===1;
 const restRetireSequence=mainAbility?.op==='restRetireSequence'&&
  ['character','field'].includes(card.type)&&sequenceGate&&sequenceDraw&&
  Array.isArray(mainAbility.then)&&mainAbility.then.length===1&&sequenceEntry&&
  Object.keys(mainAbility).length===(2+(mainAbility.gate===undefined?0:1)+(mainAbility.draw===undefined?0:1))&&
  Object.keys(mainAbility).every(k=>['op','then','gate','draw'].includes(k));
 if(mainAbility?.op==='restRetireSequence'&&!restRetireSequence)
  throw Error(card.id+' invalid rest and retire sequence');
 if(restRetireSequence)verifyProgram(mainAbility.then,card.id+'.mainAbility.then');
 const discardExactFrontMove=mainAbility?.op==='discardExactFrontMove'&&
  card.type==='character'&&mainAbility.line==='energy'&&mainAbility.dest==='front'&&
  mainAbility.attackEnd==='energy'&&integer(mainAbility.count,1)&&mainAbility.count<=4&&
  typeof mainAbility.trait==='string'&&!!mainAbility.trait.trim()&&
  mainAbility.trait===mainAbility.trait.trim()&&mainAbility.trait.length<=80&&
  Object.keys(mainAbility).length===6&&
  Object.keys(mainAbility).every(k=>['op','line','dest','attackEnd','trait','count'].includes(k));
 if(mainAbility?.op==='discardExactFrontMove'&&!discardExactFrontMove)
  throw Error(card.id+' invalid discard then front move');
 const mainNamedBpDraw=mainAbility?.op==='fieldRestRetireDrawIfNamedBp'&&
  card.type==='field'&&typeof mainAbility.name==='string'&&!!mainAbility.name.trim()&&
  mainAbility.name.length<=80&&mainAbility.name===mainAbility.name.trim()&&
  integer(mainAbility.minBp,500)&&mainAbility.minBp<=50000&&mainAbility.minBp%500===0&&
  integer(mainAbility.draw,1)&&mainAbility.draw<=3&&
  Object.keys(mainAbility).length===4&&
  Object.keys(mainAbility).every(k=>['op','name','minBp','draw'].includes(k));
 const fieldPeek=mainAbility?.op==='restSelfThen'&&
  card.type==='field'&&mainAbility.frontOnly===false&&mainAbility.oncePerTurn===true&&
  Array.isArray(mainAbility.then)&&mainAbility.then.length===1&&
  mainAbility.then[0]?.op==='peekTopOrBottom'&&Object.keys(mainAbility.then[0]).length===1&&
  Object.keys(mainAbility).length===4&&
  Object.keys(mainAbility).every(k=>['op','frontOnly','oncePerTurn','then'].includes(k));
 if(fieldPeek)verifyProgram(mainAbility.then,card.id+'.mainAbility.then');
 const fieldRestDrawTop=mainAbility?.op==='restSelfThen'&&
  card.type==='field'&&mainAbility.frontOnly===false&&mainAbility.oncePerTurn===true&&
  Array.isArray(mainAbility.then)&&mainAbility.then.length===1&&
  mainAbility.then[0]?.op==='drawHandTop'&&Object.keys(mainAbility.then[0]).length===1&&
  Object.keys(mainAbility).length===4&&
  Object.keys(mainAbility).every(k=>['op','frontOnly','oncePerTurn','then'].includes(k));
 if(fieldRestDrawTop)verifyProgram(mainAbility.then,card.id+'.mainAbility.then');
 const mainFieldReplay=mainAbility?.op==='fieldRestSacrificeReplay'&&
  card.type==='field'&&Object.keys(mainAbility).length===1;
 // Two independently printed MAIN 「ターン1」 on the same FIELD source.
 // Name-shared once accounting lives in the engine, not title-specific cases.
 const fieldDualMain=mainAbility?.op==='fieldDualMain'&&
  card.type==='field'&&
  ['retireTrait','buffTrait','buffName'].every(k=>
   typeof mainAbility[k]==='string'&&!!mainAbility[k].trim()&&mainAbility[k].length<=80)&&
  Number.isInteger(mainAbility.bp)&&mainAbility.bp>=1&&mainAbility.bp<=5000&&
  Object.keys(mainAbility).length===5&&
  Object.keys(mainAbility).every(k=>['op','retireTrait','buffTrait','buffName','bp'].includes(k));
 const mainRaid=mainAbility?.op==='chooseTwoAfterOwnRaid'&&
  mainAbility.frontOnly===true&&mainAbility.readyOncePerName===true&&
  typeof mainAbility.trait==='string'&&!!mainAbility.trait.trim()&&
  integer(mainAbility.bp,1)&&mainAbility.bp<=5000&&
  Object.keys(mainAbility).every(k=>['op','frontOnly','readyOncePerName','trait','bp'].includes(k));
 const mainRetireField=mainAbility?.op==='retireOwnFieldThen'&&
  mainAbility.frontOnly===true&&mainAbility.oncePerTurn===true&&
  Array.isArray(mainAbility.after)&&mainAbility.after.length===1&&
  ['buffSelf','draw'].includes(mainAbility.after[0]?.op)&&
  (mainAbility.optional===undefined||mainAbility.optional===true)&&
  Object.keys(mainAbility).length===(mainAbility.optional===undefined?4:5)&&
  Object.keys(mainAbility).every(k=>['op','frontOnly','oncePerTurn','after','optional'].includes(k));
 if(mainRetireField)verifyProgram(mainAbility.after,card.id+'.mainAbility.after');
 const mainRetireReady=mainAbility?.op==='readySelfIfOwnRetiredThisTurn'&&
  mainAbility.readyOncePerName===true&&['field','character'].includes(mainAbility.cardType)&&
  Object.keys(mainAbility).length===3&&
  Object.keys(mainAbility).every(k=>['op','cardType','readyOncePerName'].includes(k));
 const mainSelfRest=mainAbility?.op==='restSelfThenRestOppFrontOne'&&
  mainAbility.frontOnly===true&&
  Object.keys(mainAbility).length===2&&
  Object.keys(mainAbility).every(k=>['op','frontOnly'].includes(k));
 const mainEnergyRetire=mainAbility?.op==='restSelfGainEnergyRetireEndMain'&&
  mainAbility.energyOnly===true&&mainAbility.oncePerTurn===true&&
  integer(mainAbility.extraEnergy,1)&&mainAbility.extraEnergy<=3&&
  Object.keys(mainAbility).length===4&&
  Object.keys(mainAbility).every(k=>['op','energyOnly','oncePerTurn','extraEnergy'].includes(k));
 const mainEnergyRetireLines=mainAbility?.op==='restSelfGainEnergyRetireEndMain'&&
  mainAbility.energyOnly===undefined&&
  ['front','energy','field'].includes(mainAbility.lines)&&
  mainAbility.oncePerTurn===true&&
  integer(mainAbility.extraEnergy,1)&&mainAbility.extraEnergy<=3&&
  Object.keys(mainAbility).length===4&&
  Object.keys(mainAbility).every(k=>['op','lines','oncePerTurn','extraEnergy'].includes(k));
 const mainPrintedEnergyRetire=mainAbility?.op==='restSelfGeneratedEnergyRetireEndMain'&&
  mainAbility.lines==='field'&&mainAbility.oncePerTurn===true&&mainAbility.extraEnergy===1&&
  Object.keys(mainAbility).length===4&&
  Object.keys(mainAbility).every(k=>['op','lines','oncePerTurn','extraEnergy'].includes(k));
 const mainRestDiscardTraitAp=mainAbility?.op==='restDiscardNextTraitAp'&&
  typeof mainAbility.trait==='string'&&!!mainAbility.trait.trim()&&mainAbility.trait.length<=80&&
  mainAbility.amount===1&&mainAbility.once==='name'&&Object.keys(mainAbility).length===4&&
  Object.keys(mainAbility).every(k=>['op','trait','amount','once'].includes(k));
 const mainRestDiscardAttackDraw=mainAbility?.op==='restDiscardGrantAttackDraw'&&
  typeof mainAbility.trait==='string'&&!!mainAbility.trait.trim()&&mainAbility.trait.length<=80&&
  Object.keys(mainAbility).length===2&&
  Object.keys(mainAbility).every(k=>['op','trait'].includes(k));
 const mainRestIfTraitDraw=mainAbility?.op==='restIfTraitUsedDrawDiscard'&&
  typeof mainAbility.trait==='string'&&!!mainAbility.trait.trim()&&mainAbility.trait.length<=80&&
  Object.keys(mainAbility).length===2&&
  Object.keys(mainAbility).every(k=>['op','trait'].includes(k));
 const mainEnergyMoveLines=mainAbility?.op==='restSelfGainEnergyRetireEndMain'&&
  mainAbility.energyOnly===undefined&&
  ['front','energy','field'].includes(mainAbility.lines)&&
  mainAbility.oncePerTurn===true&&mainAbility.end==='hand'&&
  integer(mainAbility.extraEnergy,1)&&mainAbility.extraEnergy<=3&&
  Object.keys(mainAbility).length===5&&
  Object.keys(mainAbility).every(k=>['op','lines','oncePerTurn','extraEnergy','end'].includes(k));
 const mainRestDiscardRetire=mainAbility?.op==='restDiscardRetireThen'&&
  mainAbility.lines==='field'&&mainAbility.discardCount===1&&
  Array.isArray(mainAbility.then)&&mainAbility.then.length===1&&
  mainAbility.then[0]?.op==='deployNamedFromZones'&&
  mainAbility.then[0]?.zones?.length===1&&mainAbility.then[0].zones[0]==='hand'&&
  Object.keys(mainAbility).length===4&&
  Object.keys(mainAbility).every(k=>['op','lines','discardCount','then'].includes(k));
 if(mainRestDiscardRetire)verifyProgram(mainAbility.then,card.id+'.mainAbility.then');
 // Exactly one printed gain: BP, or this card's own generated energy.
 // Absent energy keeps every older BP profile. Both keys together are illegal.
 const discardBuffBp=Number.isInteger(mainAbility?.bp)&&mainAbility.bp>=1&&mainAbility.bp<=5000;
 const discardBuffEnergy=Number.isInteger(mainAbility?.energy)&&mainAbility.energy>=1&&mainAbility.energy<=3;
 const mainDiscardBuff=mainAbility?.op==='discardHandBuffSelf'&&
  mainAbility.oncePerTurn===true&&mainAbility.discardCount===1&&
  discardBuffBp!==discardBuffEnergy&&
  Object.keys(mainAbility).length===4&&
  Object.keys(mainAbility).every(k=>['op','oncePerTurn','discardCount',discardBuffBp?'bp':'energy'].includes(k));
 // 公開して山札の下. The check is the revealed card's printed BP, and the
 // bonus lands on this character. No front-line icon and no REST cost.
 const mainRevealBottom=mainAbility?.op==='revealHandBottomBuff'&&
  card.type==='character'&&mainAbility.oncePerTurn===true&&
  integer(mainAbility.minPrintedBp,1)&&mainAbility.minPrintedBp<=50000&&
  integer(mainAbility.bp,1)&&mainAbility.bp<=5000&&
  Object.keys(mainAbility).length===4&&
  Object.keys(mainAbility).every(k=>['op','oncePerTurn','minPrintedBp','bp'].includes(k));
 const handThen=mainAbility?.then;
 const handDraw=Array.isArray(handThen)&&handThen.length===2&&
  handThen[0]?.op==='drawDiscard'&&handThen[0].count===1&&
  Object.keys(handThen[0]).length===2&&
  handThen[1]?.op==='recoverAp'&&handThen[1].count===1&&
  Object.keys(handThen[1]).length===2;
 const handSearch=Array.isArray(handThen)&&handThen.length===1&&
  handThen[0]?.op==='searchTopExceptNameBottom';
 const handRetire=Array.isArray(handThen)&&handThen.length===1&&
  handThen[0]?.op==='retireOppFrontUnderBp'&&handThen[0].traitExceptName!==undefined;
 const mainHandPayOutside=mainAbility?.op==='handPayApOutsideThen'&&
  card.type==='character'&&mainAbility.payAp===1&&
  (handDraw||handSearch||handRetire)&&
  Object.keys(mainAbility).length===3&&
  Object.keys(mainAbility).every(k=>['op','payAp','then'].includes(k));
 if(mainAbility?.op==='handPayApOutsideThen'&&!mainHandPayOutside)
  throw Error(card.id+' invalid hand AP outside activation');
 if(mainHandPayOutside)verifyProgram(mainAbility.then,card.id+'.mainAbility.then');
 const mainHandPayReveal=mainAbility?.op==='handPayRevealDeploy'&&
  card.type==='character'&&mainAbility.payAp===1&&mainAbility.minReferencedBp===4000&&
  Object.keys(mainAbility).length===3&&
  Object.keys(mainAbility).every(k=>['op','payAp','minReferencedBp'].includes(k));
 const mainRestActiveFrontDraw=mainAbility?.op==='frontOnceProgram'&&
  card.type==='character'&&mainAbility.frontOnly===true&&mainAbility.oncePerTurn===true&&
  Array.isArray(mainAbility.then)&&mainAbility.then.length===1&&
  mainAbility.then[0]?.op==='restOwnActiveFrontDraw'&&
  Object.keys(mainAbility).length===4&&
  Object.keys(mainAbility).every(k=>['op','frontOnly','oncePerTurn','then'].includes(k));
 if(mainRestActiveFrontDraw)verifyProgram(mainAbility.then,card.id+'.mainAbility.then');
 const mainRevealImpact=mainAbility?.op==='revealHandBottomImpact'&&
  card.type==='character'&&mainAbility.oncePerTurn===true&&
  mainAbility.minPrintedBp===4000&&mainAbility.impact===1&&
  Object.keys(mainAbility).length===4&&
  Object.keys(mainAbility).every(k=>['op','oncePerTurn','minPrintedBp','impact'].includes(k));
 const frontProgram=mainAbility?.then;
 const frontGate=frontProgram?.[0]?.op==='discardGate'?frontProgram[0]:null;
 // A front once-per-turn ability may be a source-complete DSL program,
 // not just a single debuff. Named payment is a strict cost, not a shortcut.
 const frontEffects=frontGate?.then||frontProgram;
 // Keep the prior debuff/payment program intact. A two-step no-cost
 // draw/discard then optional FRONT grant is another printed, bounded
 // existing front-once program; it does not introduce a second MAIN engine.
 const mainFrontProgram=mainAbility?.op==='frontOnceProgram'&&
  typeof mainAbility.frontOnly==='boolean'&&mainAbility.oncePerTurn===true&&
  Array.isArray(frontProgram)&&(
   (frontProgram.length===1&&(frontProgram[0]?.op==='enemyBpDown'||
    frontProgram[0]?.op==='buffOwnTraitAllTurn'&&mainAbility.frontOnly===true&&
     frontProgram[0].bp===500&&Object.keys(frontProgram[0]).length===3||
    frontProgram[0]?.op==='grantSelfAttackWinDrawThisTurn'&&
     mainAbility.frontOnly===false&&Object.keys(frontProgram[0]).length===1||
    frontProgram[0]?.op==='restOppFrontUnderBp'||
    frontProgram[0]?.op==='activeSelf'&&mainAbility.frontOnly===true&&
     Object.keys(frontProgram[0]).length===1||
    frontProgram[0]?.op==='handTopBuffSelf'&&mainAbility.frontOnly===true&&
     Object.keys(frontProgram[0]).length===2||
    frontProgram[0]?.op==='buffEitherField'&&mainAbility.frontOnly===true&&
     Object.keys(frontProgram[0]).length===3||
    frontGate&&Array.isArray(frontGate.then)&&frontGate.then.length>=1&&
    frontGate.then.length<=6&&frontEffects.every(e=>
     ['enemyBpDown','draw','buffSelf','grantOnAttack',
      'grantSelfEnergyMoveOnAttackStart','grantSelfTriggerUnchosen','grantOtherImpactThisTurn'].includes(e?.op))))||
   (frontProgram.length===1&&frontProgram[0]?.op==='buffOwnField'&&
    frontProgram[0].optional===false&&frontProgram[0].excludeSelf===false&&
    frontProgram[0].filter?.field==='name'&&frontProgram[0].zone===undefined)||
   (frontProgram.length===1&&mainAbility.frontOnly===true&&
    frontProgram[0]?.op==='buffOwnField'&&frontProgram[0].all===true&&
    frontProgram[0].optional===false&&frontProgram[0].excludeSelf===true&&
    frontProgram[0].bp===1000&&frontProgram[0].zone===undefined&&
    frontProgram[0].filter?.field==='type'&&frontProgram[0].filter?.value==='character'&&
    Object.keys(frontProgram[0]).length===6&&
    Object.keys(frontProgram[0]).every(k=>['op','all','optional','excludeSelf','bp','filter'].includes(k)))||
   (frontProgram.length===2&&frontProgram[0]?.op==='drawDiscard'&&
    frontProgram[0].count===1&&Object.keys(frontProgram[0]).length===2&&
    frontProgram[1]?.op==='grantFrontEnergyOwnOtherFrontTrait'&&
    frontProgram[1].optional===true&&frontProgram[1].until==='thisTurn'&&
    typeof frontProgram[1].trait==='string'&&!!frontProgram[1].trait.trim()&&
    frontProgram[1].trait.length<=80&&Object.keys(frontProgram[1]).length===4)||
   (frontProgram.length===1&&frontProgram[0]?.op==='drawDiscard'&&
    frontProgram[0].count===1&&frontProgram[0].discardCount===1&&
    Object.keys(frontProgram[0]).length===3)||
   (frontProgram.length===1&&frontProgram[0]?.op==='restOppFrontUnderBp'&&
    frontProgram[0].optional===true&&integer(frontProgram[0].bp,1)&&
    frontProgram[0].bp<=50000&&Object.keys(frontProgram[0]).length===3&&
    Object.keys(frontProgram[0]).every(k=>['op','bp','optional'].includes(k)))||
   (frontProgram.length===1&&frontProgram[0]?.op==='millTop'&&
    frontProgram[0].count===1&&frontProgram[0].optional===undefined&&
    Array.isArray(frontProgram[0].then)&&frontProgram[0].then.length===1&&
    Object.keys(frontProgram[0]).length===3&&
    Object.keys(frontProgram[0]).every(k=>['op','count','then'].includes(k)))||
   (frontProgram.length===1&&frontProgram[0]?.op==='chooseFrontOrOwnTrait'&&
    mainAbility.frontOnly===true)||
   (frontProgram.length===1&&frontProgram[0]?.op==='removeOppFrontUnderBp'&&
    mainAbility.frontOnly===true&&integer(frontProgram[0].bp,500)&&
    frontProgram[0].bp<=50000&&frontProgram[0].bp%500===0&&
    Object.keys(frontProgram[0]).length===2&&
    Object.keys(frontProgram[0]).every(k=>k==='op'||k==='bp'))||
   (frontProgram.length===1&&frontProgram[0]?.op==='grantNextBpWindow'&&
    mainAbility.frontOnly===true&&frontProgram[0].amount===1000&&
    Object.keys(frontProgram[0]).length===2)||
   (frontProgram.length===1&&frontProgram[0]?.op==='grantSelfAttackDamageThisTurn'&&
    mainAbility.frontOnly===false&&frontProgram[0].amount===2&&
    Object.keys(frontProgram[0]).length===2)||
   (frontProgram.length===1&&frontProgram[0]?.op==='grantSelfMustBlockThisTurn'&&
    mainAbility.frontOnly===false&&Object.keys(frontProgram[0]).length===1)||
   (frontProgram.length===1&&frontProgram[0]?.op==='stripNamedFacedownPairBuff'&&
    mainAbility.frontOnly===false&&frontProgram[0].bp===1000&&
    typeof frontProgram[0].name==='string'&&Object.keys(frontProgram[0]).length===3)||
   (frontProgram.length===1&&frontProgram[0]?.op==='peekTopOrOutside'&&
    mainAbility.frontOnly===true&&Object.keys(frontProgram[0]).length===1)||
   (frontProgram.length===1&&frontProgram[0]?.op==='handBottomThenDraw'&&
    mainAbility.frontOnly===true&&Object.keys(frontProgram[0]).length===1)||
   (frontProgram.length===1&&frontProgram[0]?.op==='frontMillScaleBp'&&
    mainAbility.frontOnly===true&&frontProgram[0].step===500&&
    Object.keys(frontProgram[0]).length===2)||
   (frontProgram.length===1&&frontProgram[0]?.op==='chooseOne'&&
    mainAbility.frontOnly===true&&frontProgram[0].optional===false&&
    typeof frontProgram[0].nameLock==='string'&&
    Array.isArray(frontProgram[0].options)&&frontProgram[0].options.length===2&&
    frontProgram[0].options.some(o=>(o.then||[]).some(e=>e.op==='grantNextBpWindow'&&e.amount===500)&&
     (o.then||[]).some(e=>e.op==='buffOwnField'&&e.bp===500))&&
    frontProgram[0].options.some(o=>(o.then||[]).length===1&&
     o.then[0].op==='grantSelfFirstAttackBlockAtLeast'&&o.then[0].bp===4000))
  )&&Object.keys(mainAbility).length===4&&
  Object.keys(mainAbility).every(k=>['op','frontOnly','oncePerTurn','then'].includes(k));
 if(mainFrontProgram)verifyProgram(mainAbility.then,card.id+'.mainAbility.then');
 const frontEnergyStep=mainAbility?.then?.[0];
 const mainFrontEnergyActive=mainAbility?.op==='frontOnceProgram'&&
  card.type==='character'&&mainAbility.frontOnly===true&&mainAbility.oncePerTurn===true&&
  mainAbility.when?.kind==='ownHandToOutsideThisTurn'&&
  ['any','own'].includes(mainAbility.when.turn)&&
  Object.keys(mainAbility.when).length===2&&
  Array.isArray(mainAbility.then)&&mainAbility.then.length===1&&
  frontEnergyStep?.op==='activeOwnRequiredEnergyBuff'&&
  Object.keys(mainAbility).length===5&&
  Object.keys(mainAbility).every(k=>['op','frontOnly','oncePerTurn','when','then'].includes(k));
 if(mainFrontEnergyActive){
  assertLiveCondition(mainAbility.when,card.id+'.mainAbility.when');
  verifyProgram(mainAbility.then,card.id+'.mainAbility.then');
 }
 const mainFrontBpChoice=mainAbility?.op==='frontOnceProgram'&&
  card.type==='character'&&mainAbility.frontOnly===true&&mainAbility.oncePerTurn===true&&
  integer(mainAbility.minSelfBp,500)&&mainAbility.minSelfBp<=20000&&mainAbility.minSelfBp%500===0&&
  Array.isArray(mainAbility.then)&&mainAbility.then.length===1&&
  mainAbility.then[0]?.op==='chooseOne'&&mainAbility.then[0].optional===false&&
  Array.isArray(mainAbility.then[0].options)&&mainAbility.then[0].options.length===2&&
  Object.keys(mainAbility).length===5&&
  Object.keys(mainAbility).every(k=>['op','frontOnly','oncePerTurn','minSelfBp','then'].includes(k));
 if(mainFrontBpChoice)verifyProgram(mainAbility.then,card.id+'.mainAbility.then');
 const mainNameDrawDiscard=mainAbility?.op==='frontOnceProgram'&&
  mainAbility.frontOnly===true&&mainAbility.oncePerTurn===true&&
  Array.isArray(mainAbility.requireAllNames)&&mainAbility.requireAllNames.length===2&&
  mainAbility.requireAllNames.every(n=>typeof n==='string'&&!!n.trim()&&n.length<=80)&&
  new Set(mainAbility.requireAllNames).size===2&&
  Array.isArray(frontProgram)&&frontProgram.length===1&&
  frontProgram[0]?.op==='drawDiscard'&&frontProgram[0].count===1&&
  Object.keys(frontProgram[0]).length===2&&
  Object.keys(mainAbility).length===5&&
  Object.keys(mainAbility).every(k=>['op','frontOnly','oncePerTurn','then','requireAllNames'].includes(k));
 if(mainNameDrawDiscard)verifyProgram(mainAbility.then,card.id+'.mainAbility.then');
 const mainNamedDouble=mainAbility?.op==='nameOnceRestRetireDouble'&&
  card.type==='character'&&mainAbility.scope==='name'&&mainAbility.trait==='殭屍'&&
  Object.keys(mainAbility).length===3&&
  Object.keys(mainAbility).every(k=>['op','scope','trait'].includes(k));
 const mainEntrySacrifice=mainAbility?.op==='entryTurnSacrificeChoice'&&
  card.type==='character'&&card.color==='yellow'&&
  mainAbility.oncePerTurn===true&&mainAbility.energy===1&&
  mainAbility.color==='yellow'&&mainAbility.minBp===1500&&mainAbility.down===1000&&
  Object.keys(mainAbility).length===6&&
  Object.keys(mainAbility).every(k=>['op','oncePerTurn','energy','color','minBp','down'].includes(k));
 const mainEntryProtect=mainAbility?.op==='entryTurnProtect'&&
  mainAbility.oncePerTurn===true&&mainAbility.selectionScope==='any'&&
  Object.keys(mainAbility).length===3&&
  Object.keys(mainAbility).every(k=>['op','oncePerTurn','selectionScope'].includes(k));
 const mainRestRetireUnder=mainAbility?.op==='restRetireRecoverUnder'&&
  Object.keys(mainAbility).length===1;
 const mainRestTwoMove=mainAbility?.op==='restTwoActiveFrontMoveSelf'&&
  mainAbility.line==='energy'&&Object.keys(mainAbility).length===2&&
  Object.keys(mainAbility).every(k=>['op','line'].includes(k));
 const mainRepeatDiscard=mainAbility?.op==='repeatDiscardBattleKit'&&
  card.type==='character'&&Object.keys(mainAbility).length===1;
 const mainOncePay=mainAbility?.op==='oncePayProgram'&&
  mainAbility.oncePerTurn===true&&typeof mainAbility.frontOnly==='boolean'&&
  typeof mainAbility.raidOnly==='boolean'&&(mainAbility.payAp===0||mainAbility.payAp===1)&&
  (mainAbility.requiresOwnName===null||typeof mainAbility.requiresOwnName==='string'&&
   !!mainAbility.requiresOwnName.trim()&&mainAbility.requiresOwnName.length<=80)&&
  Array.isArray(mainAbility.then)&&mainAbility.then.length>=1&&mainAbility.then.length<=2&&
  mainAbility.then.every(x=>['grantSelfAttackDamageThisTurn','chooseOne','discardGate','grantSelfImpactThisTurn','enemyBpDown','removeOutsideThen','markOppFrontRetireNextStart','retireOwnMissingTraitThen','retireOwnTraitFollow','deployOutsideColorApNameOrTraitRest','grantOtherRequiredEnergyThisTurn','activeOtherTrait'].includes(x?.op))&&
  (mainAbility.entryTurnOnly===undefined||mainAbility.entryTurnOnly===true)&&
  (mainAbility.requiresOwnCharacterRetired===undefined||mainAbility.requiresOwnCharacterRetired===true)&&
  Object.keys(mainAbility).length===7+Number(mainAbility.entryTurnOnly!==undefined)+Number(mainAbility.requiresOwnCharacterRetired===true)&&
  Object.keys(mainAbility).every(k=>['op','oncePerTurn','frontOnly','raidOnly','payAp','requiresOwnName','then','entryTurnOnly','requiresOwnCharacterRetired'].includes(k));
 if(mainOncePay)verifyProgram(mainAbility.then,card.id+'.mainAbility.then');
 // 【起動メイン】このキャラをアクティブにする。Name scope is the printed
 // 「〈名前〉のこの効果は1ターンに1回」. when:null has no extra gate.
 // A single live check is the printed 「場合のみ」.
 // 「かつ」 is own outside missing one printed name, and this character's
 // live required energy at or above a printed number.
 const absentEnergy=mainAbility?.when?.logic==='all'&&mainAbility.when.turn==='any'&&
  Array.isArray(mainAbility.when.checks)&&mainAbility.when.checks.length===2&&
  Object.keys(mainAbility.when).length===3&&
  Object.keys(mainAbility.when).every(k=>['logic','turn','checks'].includes(k))&&
  mainAbility.when.checks[0]?.kind==='ownNameAbsent'&&
  mainAbility.when.checks[0].turn==='any'&&
  mainAbility.when.checks[0].zone==='outside'&&
  mainAbility.when.checks[0].excludeSelf===false&&
  typeof mainAbility.when.checks[0].name==='string'&&
  !!mainAbility.when.checks[0].name.trim()&&
  mainAbility.when.checks[0].name.length<=80&&
  mainAbility.when.checks[1]?.kind==='selfRequiredEnergyAtLeast'&&
  mainAbility.when.checks[1].turn==='any'&&
  integer(mainAbility.when.checks[1].min,1)&&
  mainAbility.when.checks[1].min<=30;
 const oppFieldBp=mainAbility?.when?.kind==='oppCharacterBpAtLeast'&&
  mainAbility.when.turn==='any'&&mainAbility.when.zone==='field'&&
  integer(mainAbility.when.minBp,500)&&mainAbility.when.minBp<=50000&&
  mainAbility.when.minBp%500===0&&Object.keys(mainAbility.when).length===4&&
  Object.keys(mainAbility.when).every(k=>['kind','turn','zone','minBp'].includes(k));
 const selfBpWhen=mainAbility?.when?.kind==='selfCurrentBpAtLeast'&&
  mainAbility.when.turn==='any'&&integer(mainAbility.when.minBp,500)&&
  mainAbility.when.minBp<=50000&&mainAbility.when.minBp%500===0&&
  Object.keys(mainAbility.when).length===3&&
  Object.keys(mainAbility.when).every(k=>['kind','turn','minBp'].includes(k));
 const drawnWhen=mainAbility?.when?.kind==='drawnThisTurnAtLeast'&&
  mainAbility.when.turn==='any'&&integer(mainAbility.when.min,1)&&
  mainAbility.when.min<=50&&Object.keys(mainAbility.when).length===3&&
  Object.keys(mainAbility.when).every(k=>['kind','turn','min'].includes(k));
 const lifeWhen=mainAbility?.when?.kind==='ownLifeToHandThisTurn'&&
  mainAbility.when.turn==='own'&&Object.keys(mainAbility.when).length===2&&
  Object.keys(mainAbility.when).every(k=>['kind','turn'].includes(k));
 const lastingBp=mainAbility?.bpUntilNext===500;
 const nameOnceActive=mainAbility?.op==='nameOnceActive'&&
  mainAbility.scope==='name'&&
  (mainAbility.when===null||(
   mainAbility.when?.kind==='oppFrontLiveBpBelowPrinted'&&
   mainAbility.when.turn==='any'&&Object.keys(mainAbility.when).length===2)||
   absentEnergy||oppFieldBp||selfBpWhen||drawnWhen||lifeWhen)&&
  (!lastingBp||lifeWhen)&&
  Object.keys(mainAbility).length===(lastingBp?4:3)&&
  Object.keys(mainAbility).every(k=>['op','scope','when','bpUntilNext'].includes(k))&&
  (lastingBp||mainAbility.bpUntilNext===undefined);
 if(nameOnceActive&&mainAbility.when?.kind)
  assertLiveCondition(mainAbility.when,card.id+' name once');
 if(nameOnceActive&&absentEnergy)
  for(const check of mainAbility.when.checks)
   assertLiveCondition(check,card.id+' name once',true);
 // A second printed activate. Q2240 counts only this sentence. Q2241 shares
 // it across copies of the printed name. It does not replace mainAbility.
 const nameActive=card.nameActive??null;
 const nameActiveWhen=nameActive?.when;
 const nameActiveOpp=nameActiveWhen?.kind==='oppCharacterBpAtLeast'&&
  nameActiveWhen.turn==='any'&&nameActiveWhen.zone==='field'&&
  integer(nameActiveWhen.minBp,500)&&nameActiveWhen.minBp<=50000&&
  nameActiveWhen.minBp%500===0&&Object.keys(nameActiveWhen).length===4&&
  Object.keys(nameActiveWhen).every(k=>['kind','turn','zone','minBp'].includes(k));
 const nameActiveOk=nameActive!==null&&card.type==='character'&&
  nameActive.op==='nameOnceActive'&&nameActive.scope==='name'&&
  (nameActive.when===null||nameActiveOpp)&&
  Object.keys(nameActive).length===3&&
  Object.keys(nameActive).every(k=>['op','scope','when'].includes(k))&&
  mainAbility?.op!=='nameOnceActive';
 if(nameActive!==null&&!nameActiveOk)
  throw Error(card.id+' invalid named active');
 if(nameActiveOk&&nameActive.when)
  assertLiveCondition(nameActive.when,card.id+' name active');
 // 〈名前〉のこの効果は1ターンに1回, and only after that named event was used.
 const nameOnceEvent=mainAbility?.op==='nameOnceActiveIfEvent'&&
  mainAbility.scope==='name'&&
  typeof mainAbility.eventName==='string'&&!!mainAbility.eventName.trim()&&
  mainAbility.eventName.length<=80&&
  Object.keys(mainAbility).length===3&&
  Object.keys(mainAbility).every(k=>['op','scope','eventName'].includes(k));
 // [ターン1] on this physical card, not every copy of the name.
 // 元々の消費AP is the printed AP. Q1036.
 const mainCardOnce=mainAbility?.op==='cardOnceActive'&&
  mainAbility.scope==='card'&&
  mainAbility.when?.kind==='ownPrintedApAtLeast'&&
  mainAbility.when.turn==='any'&&mainAbility.when.zone==='front'&&
  mainAbility.when.excludeSelf===true&&mainAbility.when.minAp===2&&
  Object.keys(mainAbility.when).length===5&&
  Object.keys(mainAbility.when).every(k=>['kind','turn','zone','excludeSelf','minAp'].includes(k))&&
  Object.keys(mainAbility).length===3&&
  Object.keys(mainAbility).every(k=>['op','scope','when'].includes(k));
 if(mainCardOnce)assertLiveCondition(mainAbility.when,card.id+' card once');
 // [フロントLにある場合][APを1支払う] and only while this character is REST.
 // The printed name sentence is shared by every copy. Q2336.
 // 【起動メイン】[APを1支払う] only while this card is in hand. The name
 // sentence is this effect. 4枚以上 is the printed minimum, not an exact count.
 const handNameOnce=mainAbility?.op==='handNameOnceRemoveNamedEnter'&&
  card.type==='character'&&mainAbility.scope==='name'&&mainAbility.payAp===1&&
  mainAbility.zone==='hand'&&mainAbility.min===4&&mainAbility.line==='front'&&
  mainAbility.ready===true&&typeof mainAbility.name==='string'&&
  !!mainAbility.name.trim()&&mainAbility.name.length<=80&&
  Object.keys(mainAbility).length===8&&
  Object.keys(mainAbility).every(k=>['op','scope','payAp','zone','min','name','line','ready'].includes(k));
 const mainRestFrontName=mainAbility?.op==='restFrontNameOnce'&&
  mainAbility.scope==='name'&&mainAbility.payAp===1&&
  Object.keys(mainAbility).length===3&&
  Object.keys(mainAbility).every(k=>['op','scope','payAp'].includes(k));
 const mainFieldOnceBuff=mainAbility?.op==='fieldOnceBuffOther'&&
  mainAbility.lines==='field'&&mainAbility.oncePerTurn===true&&
  integer(mainAbility.bp,1)&&mainAbility.bp<=5000&&
  Object.keys(mainAbility).length===4&&
  Object.keys(mainAbility).every(k=>['op','lines','oncePerTurn','bp'].includes(k));
 const mainOnceBuffField=mainAbility?.op==='onceBuffFieldCharacter'&&
  mainAbility.oncePerTurn===true&&mainAbility.bp===1000&&
  Object.keys(mainAbility).length===3&&
  Object.keys(mainAbility).every(k=>['op','oncePerTurn','bp'].includes(k));
 const mainDiscardDeploy=mainAbility?.op==='discardDeployOutsideRest'&&
  mainAbility.oncePerTurn===true&&mainAbility.max===1&&
  typeof mainAbility.trait==='string'&&!!mainAbility.trait.trim()&&
  mainAbility.trait.length<=80&&Object.keys(mainAbility).length===4&&
  Object.keys(mainAbility).every(k=>['op','oncePerTurn','max','trait'].includes(k));
 const mainHandUnderOnce=mainAbility?.op==='onceTuckHandUnder'&&
  mainAbility.oncePerTurn===true&&Object.keys(mainAbility).length===2&&
  Object.keys(mainAbility).every(k=>['op','oncePerTurn'].includes(k));
 const restOtherImpact=mainAbility?.op==='restBuffOtherImpact'&&card.type==='character'&&
  mainAbility.bpAtMost===3000&&mainAbility.bp===1000&&mainAbility.impactPlus===1&&
  Object.keys(mainAbility).length===4;
 const restEntryTrait=mainAbility?.op==='restActiveEntryTrait'&&card.type==='field'&&
  mainAbility.bpAtMost===3000&&typeof mainAbility.trait==='string'&&
  !!mainAbility.trait.trim()&&mainAbility.trait.length<=80&&Object.keys(mainAbility).length===3;
 const mainRestBuff=mainAbility?.op==='restSelfBuffOther'&&
  integer(mainAbility.bp,1)&&mainAbility.bp<=5000&&
  (mainAbility.name===undefined&&mainAbility.trait===undefined&&mainAbility.oncePerTurn===undefined
   ?(Object.keys(mainAbility).length===2&&
    Object.keys(mainAbility).every(k=>['op','bp'].includes(k)))
   :(mainAbility.oncePerTurn===true&&mainAbility.name===undefined&&mainAbility.trait===undefined&&
    Object.keys(mainAbility).length===3&&
    Object.keys(mainAbility).every(k=>['op','bp','oncePerTurn'].includes(k)))||
   (mainAbility.trait===undefined&&typeof mainAbility.name==='string'&&!!mainAbility.name.trim()&&
    mainAbility.name.length<=80&&mainAbility.raidBase===true&&
    Object.keys(mainAbility).length===4&&
    Object.keys(mainAbility).every(k=>['op','bp','name','raidBase'].includes(k)))||
   (mainAbility.name===undefined&&typeof mainAbility.trait==='string'&&!!mainAbility.trait.trim()&&
    mainAbility.trait.length<=80&&
    Object.keys(mainAbility).length===3&&
    Object.keys(mainAbility).every(k=>['op','bp','trait'].includes(k))));
 const mainRestRetireTrait=mainAbility?.op==='restRetireRecoverTrait'&&
  typeof mainAbility.trait==='string'&&!!mainAbility.trait.trim()&&
  mainAbility.trait.length<=80&&
  (mainAbility.allowEmpty===true||!Object.hasOwn(mainAbility,'allowEmpty'))&&
  Object.keys(mainAbility).every(k=>['op','trait','allowEmpty'].includes(k));
 const mainDoubleEnergy=mainAbility?.op==='doubleEnergyIfNotEntry'&&
  mainAbility.minEnergy===8&&mainAbility.once==='name'&&
  Object.keys(mainAbility).length===3&&
  Object.keys(mainAbility).every(k=>['op','minEnergy','once'].includes(k));
 const mainRestDiscard=mainAbility?.op==='restBuffMayDiscardActive'&&
  mainAbility.deckAtMost===20&&mainAbility.bp===1000&&mainAbility.name==='シモン'&&
  mainAbility.raidBase===true&&Object.keys(mainAbility).length===5&&
  Object.keys(mainAbility).every(k=>['op','deckAtMost','bp','name','raidBase'].includes(k));
 const mainGunmenModes=mainAbility?.op==='gunmenModeSubset'&&
  typeof mainAbility.requiresName==='string'&&!!mainAbility.requiresName.trim()&&
  mainAbility.requiresName.length<=80&&
  typeof mainAbility.trait==='string'&&!!mainAbility.trait.trim()&&
  mainAbility.max===3&&mainAbility.bp===1000&&
  Array.isArray(mainAbility.modes)&&mainAbility.modes.length===3&&
  mainAbility.modes[0]==='bp'&&mainAbility.modes[1]==='impactNull'&&
  mainAbility.modes[2]==='doubleBlock'&&Object.keys(mainAbility).length===6&&
  Object.keys(mainAbility).every(k=>['op','requiresName','trait','max','bp','modes'].includes(k));
 const mainRestBuffHand=mainAbility?.op==='restSelfBuffOtherThenHand'&&
  mainAbility.oncePerTurn===true&&
  integer(mainAbility.bp,1)&&mainAbility.bp<=5000&&
  Object.keys(mainAbility).length===3&&
  Object.keys(mainAbility).every(k=>['op','oncePerTurn','bp'].includes(k));
 // Same REST, other-character BP, then return this card. No ターン1.
 const mainRestReturn=mainAbility?.op==='restBuffOtherReturnHand'&&
  integer(mainAbility.bp,500)&&mainAbility.bp<=5000&&mainAbility.bp%500===0&&
  (mainAbility.optional===undefined||mainAbility.optional===true)&&
  Object.keys(mainAbility).length===(mainAbility.optional===true?3:2)&&
  Object.keys(mainAbility).every(k=>['op','bp',...(mainAbility.optional===true?['optional']:[])].includes(k));
 // 【手札を1枚場外に置く】自分の BP. No ターン1, so it can be paid again.
 const mainRepeatHand=mainAbility?.op==='repeatHandOutsideBuff'&&
  mainAbility.discard===1&&integer(mainAbility.bp,500)&&mainAbility.bp<=5000&&
  mainAbility.bp%500===0&&Object.keys(mainAbility).length===3&&
  Object.keys(mainAbility).every(k=>['op','discard','bp'].includes(k));
 // フロントにある場合、ターン1、必要エナジーが N 以上の他のキャラに
 // BP かインパクトのどちらか一方.
 const mainFrontEnergyChoice=mainAbility?.op==='frontOnceEnergyChoice'&&
  mainAbility.frontOnly===true&&mainAbility.oncePerTurn===true&&
  integer(mainAbility.minEnergy,1)&&mainAbility.minEnergy<=30&&
  integer(mainAbility.bp,500)&&mainAbility.bp<=5000&&mainAbility.bp%500===0&&
  mainAbility.impact===1&&Object.keys(mainAbility).length===6&&
  Object.keys(mainAbility).every(k=>['op','frontOnly','oncePerTurn','minEnergy','bp','impact'].includes(k));
 const mainRestRetireNamed=(mainAbility?.op==='restRetireRecoverNamed'||mainAbility?.op==='restRetireNamedGrant')&&
  typeof mainAbility.name==='string'&&!!mainAbility.name.trim()&&
  mainAbility.name.length<=80&&
  Object.keys(mainAbility).length===2&&
  Object.keys(mainAbility).every(k=>['op','name'].includes(k));
 const mainOutsideTrait=mainAbility?.op==='outsideDiscardTraitToHand'&&
  card.type==='character'&&
  typeof mainAbility.trait==='string'&&!!mainAbility.trait.trim()&&
  mainAbility.trait.length<=80&&
  mainAbility.oncePerTurn===true&&mainAbility.scope==='name'&&
  Object.keys(mainAbility).length===4&&
  Object.keys(mainAbility).every(k=>['op','trait','oncePerTurn','scope'].includes(k));
 const mainRestTrait=mainAbility?.op==='restBuffOwnTraitScaled'&&
  card.type==='field'&&
  typeof mainAbility.trait==='string'&&!!mainAbility.trait.trim()&&
  mainAbility.trait.length<=80&&
  integer(mainAbility.bp,1)&&mainAbility.bp<=5000&&
  integer(mainAbility.scaledMin,2)&&mainAbility.scaledMin<=8&&
  integer(mainAbility.scaledBp)&&mainAbility.scaledBp>mainAbility.bp&&
  mainAbility.scaledBp<=5000&&
  Object.keys(mainAbility).length===5&&
  Object.keys(mainAbility).every(k=>['op','trait','bp','scaledMin','scaledBp'].includes(k));
 // 【レストにする】then BP+1000. Printed AP at least minAp may discard one
 // hand card to ACTIVE that same character. No ターン1.
 const mainRestBuffAp=mainAbility?.op==='restBuffThenApActive'&&
  integer(mainAbility.bp,1)&&mainAbility.bp<=5000&&
  integer(mainAbility.minAp,1)&&mainAbility.minAp<=3&&
  Object.keys(mainAbility).length===3&&
  Object.keys(mainAbility).every(k=>['op','bp','minAp'].includes(k));
 // Printed 【レストにする】【このカードを退場させる】 then one own-outside
 // recovery. A name or trait filter is the older shape. Color plus character
 // is the other closed shape. optional false still cannot be skipped.
 const outsideOne=f=>f&&typeof f==='object'&&!Array.isArray(f)&&
  Object.keys(f).length===2&&typeof f.field==='string'&&typeof f.value==='string';
 const singleOutside=outsideOne(mainAbility?.filter)&&
  ['name','trait'].includes(mainAbility.filter.field)&&
  !!mainAbility.filter.value.trim()&&mainAbility.filter.value.length<=80;
 const colorCharacterOutside=Array.isArray(mainAbility?.filters)&&
  mainAbility.filters.length===2&&mainAbility.filters.every(outsideOne)&&
  mainAbility.filters.some(f=>f.field==='color'&&
   ['yellow','green','blue','purple'].includes(f.value))&&
  mainAbility.filters.some(f=>f.field==='type'&&f.value==='character')&&
  mainAbility.logic==='all';
 const mainRestRetireRecover=mainAbility?.op==='restRetireRecoverOutside'&&
  typeof mainAbility.optional==='boolean'&&
  (singleOutside&&mainAbility.filters===undefined&&mainAbility.logic===undefined&&
   Object.keys(mainAbility).length===3&&
   Object.keys(mainAbility).every(k=>['op','optional','filter'].includes(k))||
   colorCharacterOutside&&mainAbility.filter===undefined&&
   Object.keys(mainAbility).length===4&&
   Object.keys(mainAbility).every(k=>['op','optional','filters','logic'].includes(k)));
 // 【レストにする】【このカードを退場させる】, then up to one outside character
 // of an exact printed energy and color. AP is not printed. Raid cards enter
 // REST as ordinary characters; this is not a Raid action.
 // [フロントLにある場合][ターン1]. Retire one other own character. Doing so
 // ACTIVES this character, looks at the top 3, adds one to hand, and puts the
 // rest on the bottom. Required energy 4 or more also grants BP until the next
 // own turn start. The once is this physical card.
 const mainFrontRetireLook=mainAbility?.op==='frontOnceRetireActiveLook'&&
  card.type==='character'&&mainAbility.oncePerTurn===true&&
  mainAbility.frontOnly===true&&mainAbility.look===3&&
  mainAbility.minEnergy===4&&mainAbility.bp===1000&&
  Object.keys(mainAbility).length===6&&
  Object.keys(mainAbility).every(k=>['op','oncePerTurn','frontOnly','look','minEnergy','bp'].includes(k));
 const mainRestRetireExact=mainAbility?.op==='restRetireExactOutside'&&
  typeof mainAbility.name==='string'&&!!mainAbility.name.trim()&&
  mainAbility.name.length<=80&&
  ['yellow','green','blue','purple','red'].includes(mainAbility.color)&&
  integer(mainAbility.energy)&&mainAbility.energy<=30&&
  mainAbility.optional===true&&Object.keys(mainAbility).length===5&&
  Object.keys(mainAbility).every(k=>['op','name','color','energy','optional'].includes(k));
 // 【ターン1】【レストにする】, buff one other character, then return this card.
 const mainRestOnceBuffReturn=mainAbility?.op==='restOnceBuffReturnSelf'&&
  mainAbility.oncePerTurn===true&&
  integer(mainAbility.bp,1)&&mainAbility.bp<=5000&&
  Object.keys(mainAbility).length===3&&
  Object.keys(mainAbility).every(k=>['op','oncePerTurn','bp'].includes(k));
 const mainPayAp=mainAbility?.op==='payApDrawGainEnergy'&&
  mainAbility.oncePerTurn===true&&mainAbility.draw===1&&
  integer(mainAbility.extraEnergy,1)&&mainAbility.extraEnergy<=3&&
  Object.keys(mainAbility).length===4&&
  Object.keys(mainAbility).every(k=>['op','oncePerTurn','draw','extraEnergy'].includes(k));
 // 【APを1支払う】【ターン1】カードを1枚引く. No energy bonus and no REST.
 const mainPayApDraw=mainAbility?.op==='payApDraw'&&
  mainAbility.oncePerTurn===true&&mainAbility.draw===1&&
  Object.keys(mainAbility).length===3&&
  Object.keys(mainAbility).every(k=>['op','oncePerTurn','draw'].includes(k));
 // 【APを1支払う】【ターン1】引き、このキャラのBP+N. Both gains are this turn.
 const mainPayApDrawBuff=mainAbility?.op==='payApDrawBuff'&&
  mainAbility.oncePerTurn===true&&mainAbility.draw===1&&mainAbility.ap===1&&
  integer(mainAbility.bp,500)&&mainAbility.bp<=5000&&mainAbility.bp%500===0&&
  Object.keys(mainAbility).length===5&&
  Object.keys(mainAbility).every(k=>['op','oncePerTurn','draw','bp','ap'].includes(k));
 // 【レストにする】手札の［特徴］を1枚場外に置く。そうした場合、カードを1枚引く.
 const mainRestTraitOutside=mainAbility?.op==='restTraitHandOutsideDraw'&&
  typeof mainAbility.trait==='string'&&!!mainAbility.trait.trim()&&
  mainAbility.trait.length<=80&&mainAbility.draw===1&&
  Object.keys(mainAbility).length===3&&
  Object.keys(mainAbility).every(k=>['op','trait','draw'].includes(k));
 // 【レストにする】【このカードを退場させる】カードを1枚引き、手札を1枚場外に置く.
 const retireDraw=mainAbility?.then?.[0];
 const retireDrawDiscard=retireDraw?.op==='drawDiscard'&&retireDraw.count===1&&
  retireDraw.discardCount===undefined&&Object.keys(retireDraw).length===2;
 const retireDrawOne=retireDraw?.op==='draw'&&retireDraw.count===1&&
  Object.keys(retireDraw).length===2&&
  Object.keys(retireDraw).every(k=>k==='op'||k==='count');
 const retireActiveColor=retireDraw?.op==='activeOwnColor'&&
  ['yellow','red','blue','green','purple'].includes(retireDraw.color)&&
  Object.keys(retireDraw).length===2;
 const retireRecoverAny=retireDraw?.op==='recoverOutsideOne'&&
  retireDraw.optional===false&&retireDraw.logic==='any';
 const retireGrant=retireDraw?.op==='grantImpactOrDamage'&&retireDraw.optional===true&&
  ['yellow','red','blue','green','purple'].includes(retireDraw.color)&&
  integer(retireDraw.minEnergy,1)&&retireDraw.minEnergy<=30&&
  retireDraw.impact===1&&retireDraw.damage===2&&
  Object.keys(retireDraw).length===6;
 const retireBuff=retireDraw?.op==='buffOwnField'&&retireDraw.all!==true&&
  retireDraw.optional===false&&retireDraw.excludeSelf===true&&retireDraw.bp===500&&
  retireDraw.zone===undefined&&retireDraw.filter?.field==='type'&&
  retireDraw.filter?.value==='character'&&Object.keys(retireDraw).length===5&&
  Object.keys(retireDraw).every(k=>['op','filter','bp','optional','excludeSelf'].includes(k));
 const retireDrawDeploy=Array.isArray(mainAbility?.then)&&mainAbility.then.length===2&&
  mainAbility.then[0]?.op==='draw'&&mainAbility.then[0].count===1&&
  Object.keys(mainAbility.then[0]).length===2&&
  mainAbility.then[1]?.op==='deployOwnHandRest'&&
  mainAbility.then[1].type==='character'&&
  ['purple','red','blue','yellow','green'].includes(mainAbility.then[1].color)&&
  integer(mainAbility.then[1].energy)&&mainAbility.then[1].energy<=30&&
  integer(mainAbility.then[1].ap,1)&&mainAbility.then[1].ap<=3&&
  mainAbility.then[1].max===1&&Object.keys(mainAbility.then[1]).length===6&&
  Object.keys(mainAbility).length===2&&
  Object.keys(mainAbility).every(k=>['op','then'].includes(k));
 const retireNamedDraw=mainAbility?.frontOnly===true&&
  mainAbility?.when?.kind==='ownNameExists'&&mainAbility.when.turn==='any'&&
  mainAbility.when.zone==='field'&&mainAbility.when.excludeSelf===false&&
  typeof mainAbility.when.name==='string'&&!!mainAbility.when.name.trim()&&
  mainAbility.when.name.length<=80&&Object.keys(mainAbility.when).length===5&&
  Array.isArray(mainAbility.then)&&mainAbility.then.length===2&&
  mainAbility.then[0]?.op==='retireOppFrontUnderBp'&&mainAbility.then[0].optional===true&&
  mainAbility.then[0].bp===3000&&Object.keys(mainAbility.then[0]).length===3&&
  mainAbility.then[1]?.op==='ifLiveThen'&&
  Object.keys(mainAbility).length===4&&
  Object.keys(mainAbility).every(k=>['op','frontOnly','when','then'].includes(k));
 const retireRecoverEnergy=retireDraw?.op==='recoverOutsideCharacterUnderEnergy'&&
  retireDraw.energy===3&&retireDraw.optional===false&&Object.keys(retireDraw).length===3&&
  Object.keys(retireDraw).every(k=>['op','energy','optional'].includes(k));
 const mainRestRetireThen=mainAbility?.op==='restRetireThen'&&(
  (Array.isArray(mainAbility.then)&&mainAbility.then.length===1&&
   (retireDrawDiscard||retireDrawOne||retireActiveColor||retireRecoverAny||retireGrant||retireBuff||retireRecoverEnergy)&&
   Object.keys(mainAbility).length===2&&
   Object.keys(mainAbility).every(k=>['op','then'].includes(k)))||
  retireDrawDeploy||retireNamedDraw);
 if(mainRestRetireThen)verifyProgram(mainAbility.then,card.id+'.mainAbility.then');
 const mainOnceBuffWhen=mainAbility?.op==='onceBuffSelfWhen'&&
  mainAbility.oncePerTurn===true&&mainAbility.bp===1000&&
  mainAbility.when?.logic==='any'&&
  Array.isArray(mainAbility.when.checks)&&mainAbility.when.checks.length===2&&
  mainAbility.when.checks[0]?.kind==='oppFrontLiveBpBelowPrinted'&&
  mainAbility.when.checks[0].turn==='any'&&
  Object.keys(mainAbility.when.checks[0]).length===2&&
  mainAbility.when.checks[1]?.kind==='oppRestCharacter'&&
  mainAbility.when.checks[1].turn==='any'&&
  mainAbility.when.checks[1].zone==='front'&&
  Object.keys(mainAbility.when.checks[1]).length===3&&
  Object.keys(mainAbility.when).length===2&&
  Object.keys(mainAbility.when).every(k=>['logic','checks'].includes(k))&&
  Object.keys(mainAbility).length===4&&
  Object.keys(mainAbility).every(k=>['op','oncePerTurn','bp','when'].includes(k));
 if(mainOnceBuffWhen)for(const q of mainAbility.when.checks)
  assertLiveCondition(q,card.id+' once buff');
 const currentWhen=mainAbility?.when;
 const currentWhenOk=(currentWhen?.kind==='oppCharacterBpAtLeast'&&
  currentWhen.turn==='any'&&['field','front','energy'].includes(currentWhen.zone)&&
  integer(currentWhen.minBp,500)&&currentWhen.minBp<=50000&&currentWhen.minBp%500===0&&
  Object.keys(currentWhen).length===4&&
  Object.keys(currentWhen).every(k=>['kind','turn','zone','minBp'].includes(k)))||
  (currentWhen?.kind==='otherOwnCharacterBpAtLeast'&&
  currentWhen.turn==='any'&&currentWhen.excludeSelf===true&&
  ['field','front','energy'].includes(currentWhen.zone)&&
  integer(currentWhen.minBp,500)&&currentWhen.minBp<=50000&&currentWhen.minBp%500===0&&
  Object.keys(currentWhen).length===5&&
  Object.keys(currentWhen).every(k=>['kind','turn','zone','excludeSelf','minBp'].includes(k)))||
  (currentWhen?.kind==='selfLiveBpAbovePrinted'&&currentWhen.turn==='any'&&
  Object.keys(currentWhen).length===2&&
  Object.keys(currentWhen).every(k=>['kind','turn'].includes(k)));
 const mainCurrentBpOnce=mainAbility?.op==='onceBuffSelfWhen'&&
  mainAbility.oncePerTurn===true&&integer(mainAbility.bp,500)&&mainAbility.bp<=5000&&
  mainAbility.bp%500===0&&currentWhenOk&&
  Object.keys(mainAbility).length===4&&
  Object.keys(mainAbility).every(k=>['op','oncePerTurn','bp','when'].includes(k));
 if(mainCurrentBpOnce)assertLiveCondition(mainAbility.when,card.id+' once buff');
 const mainRestOnceSelf=mainAbility?.op==='restOnceBuffSelfUntilNextOwnStart'&&
  mainAbility.oncePerTurn===true&&
  integer(mainAbility.bp,1)&&mainAbility.bp<=5000&&
  Object.keys(mainAbility).length===3&&
  Object.keys(mainAbility).every(k=>['op','oncePerTurn','bp'].includes(k));
 const mainRestFrontEnergy=mainAbility?.op==='restSelfRestFrontGainEnergy'&&
  mainAbility.oncePerTurn===true&&
  integer(mainAbility.extraEnergy,1)&&mainAbility.extraEnergy<=3&&
  Object.keys(mainAbility).length===3&&
  Object.keys(mainAbility).every(k=>['op','oncePerTurn','extraEnergy'].includes(k));
 const restFollow=mainAbility?.then?.[0]?.op;
 const restChoice=restFollow==='chooseFrontOrOwnTrait'||restFollow==='raidOwnHandNamed';
 const mainRestProgram=mainAbility?.op==='restSelfThen'&&
  Array.isArray(mainAbility.then)&&mainAbility.then.length===1&&
 ((mainAbility.frontOnly===true&&mainAbility.oncePerTurn===undefined&&
  Object.keys(mainAbility).length===3&&(
   (mainAbility.then[0]?.op==='millTop'&&
    Object.keys(mainAbility.then[0]).every(k=>['op','count'].includes(k)))||
   (mainAbility.then[0]?.op==='draw'&&mainAbility.then[0].count===1&&
    Object.keys(mainAbility.then[0]).length===2)||
   (mainAbility.then[0]?.op==='buffSelf'&&mainAbility.then[0].bp===1000&&
    Object.keys(mainAbility.then[0]).length===2)||
   (mainAbility.then[0]?.op==='skipNextActiveOppRest'&&
    mainAbility.then[0].optional===false&&mainAbility.then[0].frontOnly===true&&
    Object.keys(mainAbility.then[0]).length===3)))||
  (mainAbility.frontOnly===true&&mainAbility.oncePerTurn===true&&
   Object.keys(mainAbility).length===4&&
   mainAbility.then[0]?.op==='grantHandEnergyNameIncludes'&&
   mainAbility.then[0].color==='red'&&mainAbility.then[0].includes==='バサラ'&&
   mainAbility.then[0].amount===2&&Object.keys(mainAbility.then[0]).length===4)||
  // No フロント and no ターン1: REST from either line, then mill 1,
  // look at the top card and place it, or draw 1 discard 1.
  (mainAbility.frontOnly===false&&mainAbility.oncePerTurn===undefined&&
   Object.keys(mainAbility).length===3&&
   ((card.type==='field'&&restFollow==='buffOwnTraitAllTurn'&&
     mainAbility.then[0].bp===500&&Object.keys(mainAbility.then[0]).length===3)||
    (mainAbility.then[0]?.op==='millTop'&&mainAbility.then[0].count===1&&
     Object.keys(mainAbility.then[0]).length===2)||
    (mainAbility.then[0]?.op==='peekTopOrBottom'&&
     Object.keys(mainAbility.then[0]).length===1)||
    (mainAbility.then[0]?.op==='drawDiscard'&&mainAbility.then[0].count===1&&
     Object.keys(mainAbility.then[0]).length===2)||
    (mainAbility.then[0]?.op==='buffOwnField'&&mainAbility.then[0].optional===false&&
     mainAbility.then[0].bp===1000&&
     (mainAbility.then[0].excludeSelf===false||mainAbility.then[0].excludeSelf===true)&&
     mainAbility.then[0].filter?.field==='type'&&
     mainAbility.then[0].filter?.value==='character'&&
     Object.keys(mainAbility.then[0]).every(k=>
      ['op','optional','bp','excludeSelf','filter'].includes(k)))||
    (mainAbility.then[0]?.op==='enemyBpDown'&&mainAbility.then[0].bp===500&&
     mainAbility.then[0].zone==='front'&&mainAbility.then[0].optional===false&&
     Object.keys(mainAbility.then[0]).length===4)||
    (mainAbility.then[0]?.op==='enemyBpDown'&&mainAbility.then[0].bp===1000&&
     mainAbility.then[0].minBp===5000&&mainAbility.then[0].zone==='front'&&
     mainAbility.then[0].optional===false&&Object.keys(mainAbility.then[0]).length===5)))||
  (mainAbility.frontOnly===false&&mainAbility.oncePerTurn===undefined&&
   mainAbility.when?.kind==='ownHandCountAtLeast'&&mainAbility.when.turn==='any'&&
   mainAbility.when.min===5&&Object.keys(mainAbility.when).length===3&&
   Object.keys(mainAbility).length===4&&
   mainAbility.then[0]?.op==='peekTopOrBottom'&&
   Object.keys(mainAbility.then[0]).length===1)||
  (mainAbility.frontOnly===false&&mainAbility.oncePerTurn===undefined&&
   mainAbility.when?.kind==='ownNamedCardsUsedThisTurn'&&mainAbility.when.turn==='own'&&
   Array.isArray(mainAbility.when.names)&&mainAbility.when.names.length===1&&
   typeof mainAbility.when.names[0]==='string'&&!!mainAbility.when.names[0].trim()&&
   mainAbility.when.names[0].length<=80&&Object.keys(mainAbility.when).length===3&&
   Object.keys(mainAbility).length===4&&
   ((mainAbility.then[0]?.op==='peekTopOrBottom'&&Object.keys(mainAbility.then[0]).length===1)||
    (mainAbility.then[0]?.op==='inspectTopArrange'&&mainAbility.then[0].count===3&&
     mainAbility.then[0].toOutside===false&&mainAbility.then[0].rest==='top'&&
     Object.keys(mainAbility.then[0]).length===4)))||
   (mainAbility.frontOnly===false&&mainAbility.oncePerTurn===true&&
    Object.keys(mainAbility).length===4&&
    mainAbility.then[0]?.op==='buffSelfUntilNextOwnStart')||
   (restChoice&&typeof mainAbility.frontOnly==='boolean'&&
    (mainAbility.oncePerTurn===undefined||mainAbility.oncePerTurn===true)&&
    Object.keys(mainAbility).length===(mainAbility.oncePerTurn===true?4:3)))&&
  Object.keys(mainAbility).every(k=>['op','frontOnly','oncePerTurn','then','when'].includes(k));
 if(mainRestProgram){
  if(mainAbility.when)assertLiveCondition(mainAbility.when,card.id+'.mainAbility.when');
  verifyProgram(mainAbility.then,card.id+'.mainAbility.then');
 }
 const mainTuck=mainAbility?.op==='restTuckTopDamage'&&
  card.type==='character'&&mainAbility.frontOnly===true&&
  typeof mainAbility.name==='string'&&!!mainAbility.name.trim()&&
  mainAbility.name.length<=80&&Object.keys(mainAbility).length===3&&
  Object.keys(mainAbility).every(k=>['op','frontOnly','name'].includes(k));
 // Two REST activations on one FIELD. The mill is once per physical card.
 // The outside-event activation checks its printed count before the hand cost.
 const fieldMillEvent=mainAbility?.op==='fieldRestMillOrOutsideEvent'&&
  card.type==='field'&&
  integer(mainAbility.outsideMin,1)&&mainAbility.outsideMin<=50&&
  typeof mainAbility.eventName==='string'&&!!mainAbility.eventName.trim()&&
  mainAbility.eventName.length<=80&&
  Object.keys(mainAbility).length===3&&
  Object.keys(mainAbility).every(k=>['op','outsideMin','eventName'].includes(k));
 // REST tuck of the deck top, or REST plus a hand cost that may release one
 // facedown under-card and then recover a printed-energy name.
 const fieldTuckRelease=mainAbility?.op==='fieldRestTuckOrRelease'&&
  card.type==='field'&&
  typeof mainAbility.requiresName==='string'&&!!mainAbility.requiresName.trim()&&
  mainAbility.requiresName.length<=80&&
  typeof mainAbility.recoverName==='string'&&!!mainAbility.recoverName.trim()&&
  mainAbility.recoverName.length<=80&&
  integer(mainAbility.recoverEnergy,0)&&mainAbility.recoverEnergy<=30&&
  Object.keys(mainAbility).length===4&&
  Object.keys(mainAbility).every(k=>['op','requiresName','recoverName','recoverEnergy'].includes(k));
 const mainEnergyDraw=mainAbility?.op==='restSelfDrawIfEnergy'&&
  mainAbility.oncePerName===true&&mainAbility.minEnergy===20&&mainAbility.draw===1&&
  Object.keys(mainAbility).length===4&&
  Object.keys(mainAbility).every(k=>['op','oncePerName','minEnergy','draw'].includes(k));
 const mainEnergyMode=mainAbility?.op==='chooseEnergyModeUntilNextOwnStart'&&
  mainAbility.oncePerTurn===true&&mainAbility.energy===1&&
  Object.keys(mainAbility).length===3&&
  Object.keys(mainAbility).every(k=>['op','oncePerTurn','energy'].includes(k));
 const mainNamedEnergy=mainAbility?.op==='buffNamedEnergyActiveAp'&&
  mainAbility.minEnergy===6&&typeof mainAbility.name==='string'&&!!mainAbility.name.trim()&&
  mainAbility.name.length<=80&&integer(mainAbility.extraEnergy,1)&&mainAbility.extraEnergy<=3&&
  mainAbility.activeAp===1&&mainAbility.frontOnly===true&&
  mainAbility.restSelf===true&&mainAbility.retireSelf===true&&
  Object.keys(mainAbility).length===8&&
  Object.keys(mainAbility).every(k=>['op','minEnergy','name','extraEnergy','activeAp','frontOnly','restSelf','retireSelf'].includes(k));
 const printedMains=card.printedMains??null;
 if(printedMains!==null){
  if(card.type!=='character'||mainAbility||!Array.isArray(printedMains)||
   printedMains.length<1||printedMains.length>3||
   new Set(printedMains.map(m=>m?.id)).size!==printedMains.length)
   throw Error(card.id+' invalid once-per-card printed mains');
  for(const m of printedMains){
   const paidDraw=m?.op==='payApDraw'&&m.draw===1&&m.oncePerTurn===true&&
    Object.keys(m).length===4&&['op','id','draw','oncePerTurn'].every(k=>k in m);
   const targeted=(m?.op==='payApBuffOther'||m?.op==='grantBlockAtLeast')&&
    integer(m.bp,500)&&m.bp<=5000&&m.bp%500===0&&m.oncePerTurn===true&&
    Object.keys(m).length===4&&['op','id','bp','oncePerTurn'].every(k=>k in m);
   const discard=m?.op==='discardHandThenActive'&&m.discard===1&&
    Object.keys(m).length===3&&['op','id','discard'].every(k=>k in m);
   const rest=m?.op==='restSelfEnergy'&&m.energy===1&&
    Object.keys(m).length===3&&['op','id','energy'].every(k=>k in m);
   const buff=m?.op==='discardHandBuff'&&m.discard===1&&m.bp===1000&&
    Object.keys(m).length===4&&['op','id','discard','bp'].every(k=>k in m);
   const frontEnergy=m?.op==='frontEnergyEscalation'&&m.minEnergy===6&&m.highEnergy===8&&
    Object.keys(m).length===4&&['op','id','minEnergy','highEnergy'].every(k=>k in m);
   const activeEnergy=m?.op==='activeOneIfEnergy'&&m.minEnergy===20&&m.once==='name'&&
    Object.keys(m).length===4&&['op','id','minEnergy','once'].every(k=>k in m);
   const lineAttack=m?.op==='energyLineAttackCap'&&m.discard===1&&m.attackCap===4&&
    m.once==='name'&&Object.keys(m).length===5&&
    ['op','id','discard','attackCap','once'].every(k=>k in m);
   const frontEvent=m?.op==='frontActiveIfEvent'&&m.maxEnergy===3&&
    m.oncePerTurn===true&&m.frontOnly===true&&Object.keys(m).length===5&&
    ['op','id','maxEnergy','oncePerTurn','frontOnly'].every(k=>k in m);
   const frontMove=m?.op==='frontMoveNamed'&&typeof m.name==='string'&&
    !!m.name.trim()&&m.name.length<=80&&m.oncePerTurn===true&&m.frontOnly===true&&
    Object.keys(m).length===5&&
    ['op','id','name','oncePerTurn','frontOnly'].every(k=>k in m);
   const plusEnergy=m?.op==='gainSelfEnergyIfAtLeast'&&m.min===8&&m.amount===2&&
    Object.keys(m).length===4&&['op','id','min','amount'].every(k=>k in m);
   // 【レストにする】【ターン1】BP とインパクトを同時に得る.
   const restImpact=m?.op==='restSelfBpImpact'&&m.bp===1000&&m.impact===1&&
    m.oncePerTurn===true&&Object.keys(m).length===5&&
    ['op','id','bp','impact','oncePerTurn'].every(k=>k in m);
   // 【レストにする】【ターン1】このターンのアタック時に1枚引く.
   const restDraw=m?.op==='restSelfAttackDraw'&&m.count===1&&m.oncePerTurn===true&&
    Object.keys(m).length===4&&['op','id','count','oncePerTurn'].every(k=>k in m);
   // 【手札を1枚場外に置く】自分をアクティブ. No ターン1 is printed.
   const handActive=m?.op==='handOutsideActive'&&m.discard===1&&m.repeat===true&&
    Object.keys(m).length===4&&['op','id','discard','repeat'].every(k=>k in m);
   const restFrontEnergy=m?.op==='restFrontEnergyOnce'&&m.oncePerTurn===true&&
    m.frontOnly===true&&Object.keys(m).length===4&&
    ['op','id','oncePerTurn','frontOnly'].every(k=>k in m);
   const handOnce=m?.op==='handOnceActive'&&m.discard===1&&m.oncePerTurn===true&&
    Object.keys(m).length===4&&['op','id','discard','oncePerTurn'].every(k=>k in m);
   if((!discard&&!rest&&!buff&&!frontEnergy&&!activeEnergy&&!lineAttack&&
    !frontEvent&&!frontMove&&!plusEnergy&&!restImpact&&!restDraw&&!handActive&&
    !restFrontEnergy&&!handOnce&&!paidDraw&&!targeted)||
    typeof m.id!=='string'||!m.id.trim()||m.id.length>20)
    throw Error(card.id+' invalid printed main mode');
  }
 }
 const unblockedAttack=card.unblockedAttack??null;
 if(unblockedAttack!==null){
  const once=unblockedAttack.oncePerTurn===true&&unblockedAttack.optional===false&&
   Array.isArray(unblockedAttack.then)&&unblockedAttack.then.length===1&&
   unblockedAttack.then[0]?.op==='draw'&&unblockedAttack.then[0]?.count===1&&
   Object.keys(unblockedAttack.then[0]).length===2&&
   Object.keys(unblockedAttack).length===3&&
   ['oncePerTurn','optional','then'].every(k=>k in unblockedAttack);
  const optional=unblockedAttack.optional===true&&unblockedAttack.oncePerTurn===undefined&&
   Array.isArray(unblockedAttack.then)&&unblockedAttack.then.length===1&&
   Object.keys(unblockedAttack).length===2;
  // Mandatory, every unblocked attack. No once-per-turn key and no まで.
  const mandatory=unblockedAttack.optional===false&&unblockedAttack.oncePerTurn===undefined&&
   Array.isArray(unblockedAttack.then)&&unblockedAttack.then.length===1&&
   unblockedAttack.then[0]?.op==='draw'&&unblockedAttack.then[0]?.count===1&&
   Object.keys(unblockedAttack.then[0]).length===2&&
   ((unblockedAttack.when===undefined&&Object.keys(unblockedAttack).length===2)||
    (unblockedAttack.when?.kind==='ownNameIncludes'&&Object.keys(unblockedAttack).length===3))&&
   ['optional','then'].every(k=>k in unblockedAttack);
  if(unblockedAttack.when?.kind==='ownNameIncludes')
   assertLiveCondition(unblockedAttack.when,card.id+'.unblockedAttack');
  // 〈名前〉のこの効果は1ターンに1回. The ready is the printed follow-up,
  // and it stays closed until the printed outside-name count is met.
  const onceActive=unblockedAttack.oncePerTurn===true&&unblockedAttack.optional===false&&
   unblockedAttack.once==='name'&&unblockedAttack.when?.kind==='ownOutsideDistinctColorTraitNames'&&
   Array.isArray(unblockedAttack.then)&&unblockedAttack.then.length===1&&
   unblockedAttack.then[0]?.op==='activeSelf'&&Object.keys(unblockedAttack.then[0]).length===1&&
   Object.keys(unblockedAttack).length===5&&
   ['oncePerTurn','optional','once','when','then'].every(k=>k in unblockedAttack);
  if(onceActive)assertLiveCondition(unblockedAttack.when,card.id+'.unblockedAttack');
  if(card.type!=='character'||!(once||optional||mandatory||onceActive))
   throw Error(card.id+' invalid optional unblocked-attack program');
  verifyProgram(unblockedAttack.then,card.id+'.unblockedAttack');
 }
  // 自分の効果でレストになった後、アクティブにし、次の自分のターン開始時まで BP.
 const mainOwnEffectRest=mainAbility?.op==='frontOnceProgram'&&
  card.type==='character'&&mainAbility.frontOnly===true&&mainAbility.oncePerTurn===true&&
  mainAbility.requireOwnEffectRest===true&&
  Array.isArray(mainAbility.then)&&mainAbility.then.length===2&&
  mainAbility.then[0]?.op==='activeSelf'&&Object.keys(mainAbility.then[0]).length===1&&
  mainAbility.then[1]?.op==='buffSelfUntilNextOwnStart'&&mainAbility.then[1].bp===1000&&
  Object.keys(mainAbility.then[1]).length===2&&
  Object.keys(mainAbility).length===5&&
  Object.keys(mainAbility).every(k=>['op','frontOnly','oncePerTurn','requireOwnEffectRest','then'].includes(k));
 if(mainOwnEffectRest)verifyProgram(mainAbility.then,card.id+'.mainAbility.then');
 const mainEmiliaHandDiscount=mainAbility?.op==='frontOnceProgram'&&
  card.type==='character'&&mainAbility.frontOnly===true&&mainAbility.oncePerTurn===true&&
  mainAbility.requireOwnEffectRest===true&&
  Array.isArray(mainAbility.then)&&mainAbility.then.length===1&&
  mainAbility.then[0]?.op==='discountNextNamedHandEnergy'&&
  mainAbility.then[0].name==='エミリア'&&mainAbility.then[0].color==='purple'&&
  mainAbility.then[0].amount===1&&Object.keys(mainAbility.then[0]).length===4&&
  Object.keys(mainAbility).length===5&&
  Object.keys(mainAbility).every(k=>['op','frontOnly','oncePerTurn','requireOwnEffectRest','then'].includes(k));
 if(mainEmiliaHandDiscount)verifyProgram(mainAbility.then,card.id+'.mainAbility.then');
 const mainRestedRetireImpact=mainAbility?.op==='restedFrontRetireReadyImpact'&&
  card.type==='character'&&mainAbility.frontOnly===true&&mainAbility.oncePerTurn===true&&
  mainAbility.bp===1500&&Object.keys(mainAbility).length===4&&
  Object.keys(mainAbility).every(k=>['op','frontOnly','oncePerTurn','bp'].includes(k));
 if(mainAbility?.op==='restedFrontRetireReadyImpact'&&!mainRestedRetireImpact)
  throw Error(card.id+' unsupported rested front retirement');
 const mainNamedImpact=mainAbility?.op==='frontOnceGrantImpactNamed'&&
  card.type==='character'&&mainAbility.frontOnly===true&&mainAbility.oncePerTurn===true&&
  mainAbility.excludeSelf===true&&Array.isArray(mainAbility.names)&&
  mainAbility.names.length===2&&mainAbility.names[0]==='ラム'&&mainAbility.names[1]==='レム'&&
  Object.keys(mainAbility).length===5&&
  Object.keys(mainAbility).every(k=>['op','frontOnly','oncePerTurn','names','excludeSelf'].includes(k));
 if(mainAbility?.op==='frontOnceGrantImpactNamed'&&!mainNamedImpact)
  throw Error(card.id+' unsupported named impact grant');
 const mainEnergySwap=mainAbility?.op==='energySwapOwnFront'&&
  card.type==='character'&&mainAbility.line==='energy'&&mainAbility.oncePerTurn===true&&
  (mainAbility.name===undefined||(typeof mainAbility.name==='string'&&
   !!mainAbility.name.trim()&&mainAbility.name.length<=80))&&
  Object.keys(mainAbility).length===(mainAbility.name===undefined?3:4)&&
  Object.keys(mainAbility).every(k=>['op','line','oncePerTurn','name'].includes(k));
 const mainFrontActiveBuff=mainAbility?.op==='frontActiveOnceNameOrTrait'&&
  card.type==='character'&&mainAbility.frontOnly===true&&mainAbility.oncePerTurn===true&&
  mainAbility.requiresActive===true&&mainAbility.bp===1000&&
  typeof mainAbility.name==='string'&&!!mainAbility.name.trim()&&mainAbility.name.length<=80&&
  typeof mainAbility.trait==='string'&&!!mainAbility.trait.trim()&&mainAbility.trait.length<=80&&
  Object.keys(mainAbility).length===7&&
  Object.keys(mainAbility).every(k=>['op','frontOnly','oncePerTurn','requiresActive','name','trait','bp'].includes(k));
 if(mainAbility?.op==='energySwapOwnFront'&&!mainEnergySwap)
  throw Error(card.id+' unsupported energy-line swap');
 const mainRestLeaveReveal=mainAbility?.op==='restLeaveRevealRetire'&&
  card.type==='field'&&mainAbility.oncePerName===true&&
  Object.keys(mainAbility).length===2&&
  Object.keys(mainAbility).every(k=>['op','oncePerName'].includes(k));
 const mainHandBlock=mainAbility?.op==='handOutsideBlockAtLeast'&&
  card.type==='character'&&mainAbility.oncePerTurn===true&&mainAbility.bp===4000&&
  Object.keys(mainAbility).length===3&&
  Object.keys(mainAbility).every(k=>['op','oncePerTurn','bp'].includes(k));
 const mainSniperBase=mainAbility?.op==='sniperThenRaidBaseOutside'&&
  card.type==='character'&&mainAbility.oncePerTurn===true&&mainAbility.maxBp===4000&&
  Object.keys(mainAbility).length===3&&
  Object.keys(mainAbility).every(k=>['op','oncePerTurn','maxBp'].includes(k));
 const mainDiscardEnergy=mainAbility?.op==='discardHandGainEnergy'&&
  mainAbility.oncePerTurn===true&&mainAbility.discardCount===1&&
  integer(mainAbility.extraEnergy,1)&&mainAbility.extraEnergy<=3&&
  Object.keys(mainAbility).length===4&&
  Object.keys(mainAbility).every(k=>['op','oncePerTurn','discardCount','extraEnergy'].includes(k));
 const mainActiveNamed=mainAbility?.op==='frontOnceActiveNamed'&&
  mainAbility.frontOnly===true&&mainAbility.oncePerTurn===true&&
  typeof mainAbility.name==='string'&&!!mainAbility.name.trim()&&mainAbility.name.length<=80&&
  Object.keys(mainAbility).length===4&&
  Object.keys(mainAbility).every(k=>['op','frontOnly','oncePerTurn','name'].includes(k));
 const mainOnceActive=mainAbility?.op==='onceActiveSelfGate'&&
  mainAbility.oncePerTurn===true&&
  typeof mainAbility.requiresName==='string'&&!!mainAbility.requiresName.trim()&&
  mainAbility.requiresName.length<=80&&
  integer(mainAbility.selfBp,500)&&mainAbility.selfBp<=50000&&mainAbility.selfBp%500===0&&
  integer(mainAbility.oppFrontBp,500)&&mainAbility.oppFrontBp<=50000&&
  mainAbility.oppFrontBp%500===0&&
  Object.keys(mainAbility).length===5&&
  Object.keys(mainAbility).every(k=>['op','oncePerTurn','requiresName','selfBp','oppFrontBp'].includes(k));
 const mainRestRetireEvent=mainAbility?.op==='restRetireRecoverPlainEvent'&&
  Array.isArray(mainAbility.names)&&mainAbility.names.length>=1&&mainAbility.names.length<=4&&
  new Set(mainAbility.names).size===mainAbility.names.length&&
  mainAbility.names.every(n=>typeof n==='string'&&!!n.trim()&&n.length<=80)&&
  ['red','blue','yellow','green','purple'].includes(mainAbility.color)&&
  integer(mainAbility.maxEnergy)&&mainAbility.maxEnergy<=30&&
  Object.keys(mainAbility).length===4&&
  Object.keys(mainAbility).every(k=>['op','names','color','maxEnergy'].includes(k));
 const mainOnceChoose=mainAbility?.op==='onceChooseProgram'&&
  mainAbility.oncePerTurn===true&&mainAbility.when&&typeof mainAbility.when==='object'&&
  !Array.isArray(mainAbility.when)&&
  Array.isArray(mainAbility.then)&&mainAbility.then.length===1&&
  mainAbility.then[0]?.op==='chooseOne'&&mainAbility.then[0]?.optional===false&&
  Object.keys(mainAbility).length===4&&
  Object.keys(mainAbility).every(k=>['op','oncePerTurn','when','then'].includes(k));
 if(mainOnceChoose){
  assertLiveCondition(mainAbility.when,card.id+'.mainAbility.when');
  verifyProgram(mainAbility.then,card.id+'.mainAbility.then');
 }
 const mainEnergyRestRetire=mainAbility?.op==='energyRestRetireThen'&&
  card.type==='character'&&Array.isArray(mainAbility.then)&&mainAbility.then.length===1&&
  mainAbility.then[0]?.op==='deployOutsideNameColorEnergy'&&
  mainAbility.then[0].line==='energy'&&mainAbility.then[0].optional===true&&
  Object.keys(mainAbility).length===2&&
  Object.keys(mainAbility).every(k=>['op','then'].includes(k));
 if(mainEnergyRestRetire)verifyProgram(mainAbility.then,card.id+'.mainAbility.then');
 const restChooseOnce=mainAbility?.op==='restSelfChoose'&&mainAbility.oncePerTurn===true;
 const mainRestChoose=mainAbility?.op==='restSelfChoose'&&
  Array.isArray(mainAbility.then)&&mainAbility.then.length===1&&
  mainAbility.then[0]?.op==='chooseOne'&&mainAbility.then[0]?.optional===false&&
  Object.keys(mainAbility).length===(restChooseOnce?3:2)&&
  Object.keys(mainAbility).every(k=>['op','then',...(restChooseOnce?['oncePerTurn']:[])].includes(k));
 if(mainRestChoose)verifyProgram(mainAbility.then,card.id+'.mainAbility.then');
 const mainGrantBlock=mainAbility?.op==='onceGrantBlockImpact'&&
  mainAbility.oncePerTurn===true&&mainAbility.minBp===5000&&
  Object.keys(mainAbility).length===3&&
  Object.keys(mainAbility).every(k=>['op','oncePerTurn','minBp'].includes(k));
 const mainOwnRestActive=mainAbility?.op==='onceActiveIfOwnEffectRested'&&
  mainAbility.oncePerTurn===true&&mainAbility.frontOnly===true&&
  Object.keys(mainAbility).length===3&&
  Object.keys(mainAbility).every(k=>['op','oncePerTurn','frontOnly'].includes(k));
 const mainEnteredDiscard=mainAbility?.op==='onceDiscardDrawIfEntered'&&
  mainAbility.oncePerTurn===true&&
  typeof mainAbility.name==='string'&&!!mainAbility.name.trim()&&mainAbility.name.length<=80&&
  mainAbility.discard===1&&mainAbility.draw===1&&
  Object.keys(mainAbility).length===5&&
  Object.keys(mainAbility).every(k=>['op','oncePerTurn','name','discard','draw'].includes(k));
 const dualRest=mainAbility?.rest;
 const dualActive=mainAbility?.active;
 const mainAbovePrinted=mainAbility?.op==='onceAbovePrintedKeywords'&&
  mainAbility.oncePerTurn===true&&
  mainAbility.damageAt===3&&mainAbility.damage===2&&
  mainAbility.impactAt===5&&mainAbility.impact===1&&
  Object.keys(mainAbility).length===6&&
  Object.keys(mainAbility).every(k=>['op','oncePerTurn','damageAt','damage','impactAt','impact'].includes(k));
 const mainEntryRest=mainAbility?.op==='entryTurnRestFrontChoose'&&
  mainAbility.oncePerTurn===true&&
  Array.isArray(mainAbility.then)&&mainAbility.then.length===1&&
  mainAbility.then[0]?.op==='chooseOne'&&mainAbility.then[0].optional===false&&
  Object.keys(mainAbility).length===3&&
  Object.keys(mainAbility).every(k=>['op','oncePerTurn','then'].includes(k));
 if(mainEntryRest)verifyProgram(mainAbility.then,card.id+'.mainAbility.then');
 const mainHandTop=mainAbility?.op==='payApHandTopBuffAttackAp'&&
  mainAbility.oncePerTurn===true&&mainAbility.payAp===1&&
  mainAbility.bp===2000&&mainAbility.recoverAp===1&&
  Object.keys(mainAbility).length===5&&
  Object.keys(mainAbility).every(k=>['op','oncePerTurn','payAp','bp','recoverAp'].includes(k));
 const mainDrawTrigger=mainAbility?.op==='frontDrawOrHandTrigger'&&
  mainAbility.frontOnly===true&&mainAbility.drawOnce==='card'&&
  mainAbility.triggerOnce==='name'&&
  ['red','blue','yellow','green','purple'].includes(mainAbility.handColor)&&
  Object.keys(mainAbility).length===5&&
  Object.keys(mainAbility).every(k=>['op','frontOnly','drawOnce','triggerOnce','handColor'].includes(k));
 const mainFrontChoose=mainAbility?.op==='onceFrontChoose'&&
  mainAbility.oncePerTurn===true&&mainAbility.frontOnly===true&&
  (mainAbility.raidBox===undefined||mainAbility.raidBox===true)&&
  Array.isArray(mainAbility.then)&&mainAbility.then.length===1&&
  mainAbility.then[0]?.op==='chooseOne'&&mainAbility.then[0].optional===false&&
  Object.keys(mainAbility).length===4+Number(mainAbility.raidBox===true)&&
  Object.keys(mainAbility).every(k=>['op','oncePerTurn','frontOnly','then','raidBox'].includes(k));
 if(mainFrontChoose)verifyProgram(mainAbility.then,card.id+'.mainAbility.then');
 const mainDualCharacter=mainAbility?.op==='characterDualMain'&&
  dualActive?.op==='energyOnceActiveIfKinds'&&dualActive.oncePerTurn===true&&
  dualActive.energyOnly===true&&dualActive.color==='green'&&
  integer(dualActive.min,2)&&dualActive.min<=8&&
  Object.keys(dualActive).length===5&&
  Object.keys(dualActive).every(k=>['op','oncePerTurn','energyOnly','color','min'].includes(k))&&
  dualRest?.op==='restSelfBuffOther'&&integer(dualRest.bp,1)&&dualRest.bp<=5000&&
  Object.keys(dualRest).length===2&&
  Object.keys(dualRest).every(k=>['op','bp'].includes(k))&&
  Object.keys(mainAbility).length===3&&
  Object.keys(mainAbility).every(k=>['op','active','rest'].includes(k));
 const mainRestRetireActive=mainAbility?.op==='fieldRestRetireActiveBuff'&&
  card.type==='field'&&integer(mainAbility.bp,1)&&mainAbility.bp<=5000&&
  Object.keys(mainAbility).length===2&&
  Object.keys(mainAbility).every(k=>['op','bp'].includes(k));
 const mainFacedownEnergy=mainAbility?.op==='restSelfOutsideFacedownEnergy'&&
  card.type==='character'&&mainAbility.extraEnergy===2&&
  Object.keys(mainAbility).length===2&&
  Object.keys(mainAbility).every(k=>['op','extraEnergy'].includes(k));
 const mainRestTopTrait=mainAbility?.op==='restSelfTopTraitHand'&&
  card.type==='field'&&
  typeof mainAbility.trait==='string'&&!!mainAbility.trait.trim()&&mainAbility.trait.length<=80&&
  Object.keys(mainAbility).length===2&&
  Object.keys(mainAbility).every(k=>['op','trait'].includes(k));
 const mainEventUntil=mainAbility?.op==='frontOnceProgram'&&
  card.type==='character'&&mainAbility.frontOnly===false&&mainAbility.oncePerTurn===true&&
  mainAbility.requireOwnEventUsed===true&&
  Array.isArray(mainAbility.then)&&mainAbility.then.length===1&&
  mainAbility.then[0]?.op==='buffSelfUntilNextOwnStart'&&
  integer(mainAbility.then[0].bp,500)&&mainAbility.then[0].bp<=5000&&
  mainAbility.then[0].bp%500===0&&Object.keys(mainAbility.then[0]).length===2&&
  Object.keys(mainAbility).length===5&&
  Object.keys(mainAbility).every(k=>['op','frontOnly','oncePerTurn','requireOwnEventUsed','then'].includes(k));
 if(mainEventUntil)verifyProgram(mainAbility.then,card.id+'.mainAbility.then');
 const mainEventFrontEnergy=mainAbility?.op==='frontOnceProgram'&&
  card.type==='character'&&mainAbility.frontOnly===false&&mainAbility.oncePerTurn===true&&
  mainAbility.requireOwnEventUsed===true&&
  Array.isArray(mainAbility.then)&&mainAbility.then.length===1&&
  mainAbility.then[0]?.op==='grantSelfFrontEnergyUntilNextOwnStart'&&
  Object.keys(mainAbility.then[0]).length===1&&
  Object.keys(mainAbility).length===5&&
  Object.keys(mainAbility).every(k=>['op','frontOnly','oncePerTurn','requireOwnEventUsed','then'].includes(k));
 if(mainEventFrontEnergy)verifyProgram(mainAbility.then,card.id+'.mainAbility.then');
 const mainReadyRested=mainAbility?.op==='readyOtherRestedOnce'&&
  card.type==='character'&&mainAbility.oncePerTurn===true&&
  Object.keys(mainAbility).length===2&&
  Object.keys(mainAbility).every(k=>['op','oncePerTurn'].includes(k));
 const mainRestNamedChoose=mainAbility?.op==='restNamedFrontThenChoose'&&
  card.type==='character'&&mainAbility.oncePerTurn===true&&
  mainAbility.name==='牧瀬 紅莉栖'&&mainAbility.impact===1&&
  mainAbility.downBp===1000&&mainAbility.minBp===1500&&
  Object.keys(mainAbility).length===6&&
  Object.keys(mainAbility).every(k=>['op','oncePerTurn','name','impact','downBp','minBp'].includes(k));
 const mainActiveOnceKey=mainAbility?.op==='activeSelfOnceByKey'&&
  card.type==='character'&&mainAbility.onceKey==='椎名 まゆり|STG-1-018'&&
  Object.keys(mainAbility).length===2&&
  Object.keys(mainAbility).every(k=>['op','onceKey'].includes(k));
 const mainKurisuDual=mainAbility?.op==='kurisuFrontDual'&&
  card.type==='character'&&mainAbility.discountOnceKey==='牧瀬 紅莉栖|STG-1-028-discount'&&
  mainAbility.buffBp===2000&&mainAbility.filter?.cardType==='event'&&
  mainAbility.filter.printedRequiredEnergyAtMost===3&&mainAbility.filter.triggerNot==='final'&&
  Object.keys(mainAbility.filter).length===3&&
  Object.keys(mainAbility).length===4&&
  Object.keys(mainAbility).every(k=>['op','discountOnceKey','buffBp','filter'].includes(k));
 const mainOkabeRemoveRaid=mainAbility?.op==='restDiscardRaidRemovedOkabe'&&
  card.type==='character'&&mainAbility.oncePerTurn===true&&mainAbility.lines==='field'&&
  Object.keys(mainAbility).length===3&&
  Object.keys(mainAbility).every(k=>['op','oncePerTurn','lines'].includes(k));
 const mainRukaGrant=mainAbility?.op==='rukaFrontGrant'&&
  card.type==='character'&&mainAbility.oncePerTurn===true&&mainAbility.frontOnly===true&&
  mainAbility.nameLock==='漆原 るか'&&
  Object.keys(mainAbility).length===4&&
  Object.keys(mainAbility).every(k=>['op','oncePerTurn','frontOnly','nameLock'].includes(k));
 const mainNamesActive=mainAbility?.op==='onceActiveIfAllNames'&&
  card.type==='character'&&mainAbility.oncePerTurn===true&&
  Array.isArray(mainAbility.names)&&mainAbility.names.length>=2&&
  mainAbility.names.length<=4&&
  new Set(mainAbility.names).size===mainAbility.names.length&&
  mainAbility.names.every(n=>typeof n==='string'&&!!n.trim()&&n.length<=80)&&
  Object.keys(mainAbility).length===3&&
  Object.keys(mainAbility).every(k=>['op','oncePerTurn','names'].includes(k));
 const mainEnergySuite=mainAbility?.op==='energyNamedSuite'&&
  card.type==='character'&&mainAbility.once==='name'&&mainAbility.minEnergy===7&&
  mainAbility.bp===2000&&Object.keys(mainAbility).length===4&&
  Object.keys(mainAbility).every(k=>['op','once','minEnergy','bp'].includes(k));
 const mainEventRestChoice=mainAbility?.op==='restChooseIfEventUsed'&&
  card.type==='character'&&mainAbility.bp===1000&&
  Object.keys(mainAbility).length===2&&
  Object.keys(mainAbility).every(k=>['op','bp'].includes(k));
 const mainTraitBuff=mainAbility?.op==='onceBuffUntilNextIfEnergyAllTrait'&&
  card.type==='character'&&mainAbility.oncePerTurn===true&&
  integer(mainAbility.minEnergy,1)&&mainAbility.minEnergy<=30&&
  typeof mainAbility.trait==='string'&&!!mainAbility.trait.trim()&&
  mainAbility.trait.length<=80&&
  integer(mainAbility.bp,1)&&mainAbility.bp<=5000&&mainAbility.bp%500===0&&
  Object.keys(mainAbility).length===5&&
  Object.keys(mainAbility).every(k=>['op','oncePerTurn','minEnergy','trait','bp'].includes(k));
 const mainEntryOtherImpact=mainAbility?.op==='entryTurnOtherImpact'&&
  card.type==='character'&&mainAbility.oncePerTurn===true&&mainAbility.amount===1&&
  Object.keys(mainAbility).length===3&&
  Object.keys(mainAbility).every(k=>['op','oncePerTurn','amount'].includes(k));
 const mainBpActive=mainAbility?.op==='cardOnceActiveIfBp'&&
  card.type==='character'&&mainAbility.scope==='card'&&mainAbility.minBp===5000&&
  Object.keys(mainAbility).length===3&&
  Object.keys(mainAbility).every(k=>['op','scope','minBp'].includes(k));
 const mainFieldDiscardDraw=mainAbility?.op==='fieldRestDiscardDraw'&&
  card.type==='field'&&Object.keys(mainAbility).length===1&&
  Object.keys(mainAbility).every(k=>k==='op');
 const mainLifeActive=mainAbility?.op==='lifeToHandThenActive'&&
  card.type==='character'&&mainAbility.oncePerTurn===true&&
  Object.keys(mainAbility).length===2&&
  Object.keys(mainAbility).every(k=>['op','oncePerTurn'].includes(k));
 const mainRestPeek=mainAbility?.op==='restPeekTop'&&
  card.type==='character'&&Object.keys(mainAbility).length===1;
 const mainDiscardEventEnergy=mainAbility?.op==='discardEventNamedEnergy'&&
  card.type==='field'&&mainAbility.oncePerTurn===true&&
  mainAbility.name==='巴 マミ'&&mainAbility.color==='yellow'&&mainAbility.amount===1&&
  Object.keys(mainAbility).length===5&&
  Object.keys(mainAbility).every(k=>['op','oncePerTurn','name','color','amount'].includes(k));
 const mainLifeReenter=mainAbility?.op==='lifeHandReenterGrant'&&
  card.type==='character'&&mainAbility.oncePerTurn===true&&
  Object.keys(mainAbility).length===2&&
  Object.keys(mainAbility).every(k=>['op','oncePerTurn'].includes(k));
 const mainOutsideActive=mainAbility?.op==='outsideEventDiscardActive'&&
  card.type==='character'&&mainAbility.oncePerTurn===true&&mainAbility.min===6&&
  Object.keys(mainAbility).length===3&&
  Object.keys(mainAbility).every(k=>['op','oncePerTurn','min'].includes(k));
 const mainFrontDiscardBuff=mainAbility?.op==='frontDiscardNameTraitBuff'&&
  card.type==='character'&&mainAbility.frontOnly===true&&mainAbility.oncePerTurn===true&&
  mainAbility.bp===1000&&typeof mainAbility.name==='string'&&!!mainAbility.name.trim()&&
  mainAbility.name.length<=80&&typeof mainAbility.trait==='string'&&!!mainAbility.trait.trim()&&
  mainAbility.trait.length<=80&&Object.keys(mainAbility).length===6&&
  Object.keys(mainAbility).every(k=>['op','frontOnly','oncePerTurn','name','trait','bp'].includes(k));
 const mainFieldRestBuff=mainAbility?.op==='fieldRestBuffTrait'&&
  card.type==='field'&&mainAbility.bp===500&&
  typeof mainAbility.trait==='string'&&!!mainAbility.trait.trim()&&
  mainAbility.trait.length<=80&&
  Object.keys(mainAbility).length===3&&
  Object.keys(mainAbility).every(k=>['op','trait','bp'].includes(k));
 const mainMmm2=mainAbility?.op==='mmm2Main'&&
  ['character','field'].includes(card.type)&&mainAbility.id===card.id&&
  /^MMM-2-0\d\d$/.test(mainAbility.id)&&
  Object.keys(mainAbility).length===2&&
  Object.keys(mainAbility).every(k=>['op','id'].includes(k));
 const mainIys=mainAbility?.op==='iysMain'&&
  ['character','field'].includes(card.type)&&mainAbility.id===card.id&&
  /^IYS-1-0\d\d$/.test(mainAbility.id)&&
  Object.keys(mainAbility).length===2&&
  Object.keys(mainAbility).every(k=>['op','id'].includes(k));
 const mainKjn=mainAbility?.op==='kjnMain'&&
  ['character','field'].includes(card.type)&&mainAbility.id===card.id&&
  /^KJN-1-0\d\d$/.test(mainAbility.id)&&
  Object.keys(mainAbility).length===2&&
  Object.keys(mainAbility).every(k=>['op','id'].includes(k));
 const mainCsm=mainAbility?.op==='csmMain'&&
  ['character','field'].includes(card.type)&&mainAbility.id===card.id&&
  /^CSM-1-0\d\d$/.test(mainAbility.id)&&
  Object.keys(mainAbility).length===2&&
  Object.keys(mainAbility).every(k=>['op','id'].includes(k));
 const mainAot=mainAbility?.op==='aotMain'&&
  ['character','field'].includes(card.type)&&mainAbility.id===card.id&&
  /^AOT-1-\d\d\d$/.test(mainAbility.id)&&
  Object.keys(mainAbility).length===2&&
  Object.keys(mainAbility).every(k=>['op','id'].includes(k));
 const mainAot2=mainAbility?.op==='aot2Main'&&
  ['character','field'].includes(card.type)&&mainAbility.id===card.id&&
  /^AOT-2-\d\d\d$/.test(mainAbility.id)&&
  Object.keys(mainAbility).length===2&&
  Object.keys(mainAbility).every(k=>['op','id'].includes(k));
 const mainKmr=mainAbility?.op==='kmrMain'&&
  ['character','field'].includes(card.type)&&mainAbility.id===card.id&&
  /^KMR-1-\d\d\d$/.test(mainAbility.id)&&
  Object.keys(mainAbility).length===2&&
  Object.keys(mainAbility).every(k=>['op','id'].includes(k));
 const mainKmr2=mainAbility?.op==='kmr2Main'&&
  ['character','field'].includes(card.type)&&mainAbility.id===card.id&&
  /^KMR-(?:2|P)-\d\d\d$/.test(mainAbility.id)&&
  Object.keys(mainAbility).length===2&&
  Object.keys(mainAbility).every(k=>['op','id'].includes(k));
  const mainSongRestBuff=mainAbility?.op==='restIfTraitUsedBuffUnion'&&
  card.type==='character'&&mainAbility.trait==='歌'&&mainAbility.bp===1000&&
  Array.isArray(mainAbility.names)&&mainAbility.names.length===1&&
  mainAbility.names[0]==='ユナ'&&mainAbility.alsoTrait==='SAOサバイバー'&&
  Object.keys(mainAbility).length===5&&
  Object.keys(mainAbility).every(k=>['op','trait','bp','names','alsoTrait'].includes(k));
 const mainFrontReturn=mainAbility?.op==='frontOnceMayReturnActiveTrait'&&
  card.type==='character'&&mainAbility.oncePerTurn===true&&mainAbility.frontOnly===true&&
  mainAbility.trait==='ALO'&&mainAbility.bp===1000&&
  Object.keys(mainAbility).length===5&&
  Object.keys(mainAbility).every(k=>['op','oncePerTurn','frontOnly','trait','bp'].includes(k));
 const mainRestReturnEither=mainAbility?.op==='restReturnTraitBuffEither'&&
  card.type==='field'&&mainAbility.trait==='ALO'&&mainAbility.bp===1000&&
  Object.keys(mainAbility).length===3&&
  Object.keys(mainAbility).every(k=>['op','trait','bp'].includes(k));
 const mainOnceSwap=mainAbility?.op==='onceMandatorySwapLines'&&
  card.type==='character'&&mainAbility.oncePerTurn===true&&
  Object.keys(mainAbility).length===2&&
  Object.keys(mainAbility).every(k=>['op','oncePerTurn'].includes(k));
 const mainOutsideDamage=mainAbility?.op==='onceOutsideBottomDamage'&&
  card.type==='character'&&mainAbility.oncePerTurn===true&&mainAbility.count===4&&
  mainAbility.trait==='SAOサバイバー'&&mainAbility.damage===2&&
  Object.keys(mainAbility).length===5&&
  Object.keys(mainAbility).every(k=>['op','oncePerTurn','count','trait','damage'].includes(k));
 const mainNameLifeTrait=mainAbility?.op==='nameOnceLifeThenTrait'&&
  card.type==='character'&&mainAbility.scope==='name'&&mainAbility.frontOnly===true&&
  typeof mainAbility.trait==='string'&&!!mainAbility.trait.trim()&&
  mainAbility.trait===mainAbility.trait.trim()&&mainAbility.trait.length<=80&&
  mainAbility.bp===2000&&mainAbility.impact===1&&
  Object.keys(mainAbility).length===6&&
  Object.keys(mainAbility).every(k=>['op','scope','frontOnly','trait','bp','impact'].includes(k));
 const mainPeekBuff=mainAbility?.op==='frontPeekThenBuffOthers'&&
  card.type==='character'&&mainAbility.frontOnly===true&&mainAbility.oncePerTurn===true&&
  integer(mainAbility.minSelfBp,500)&&mainAbility.minSelfBp<=50000&&mainAbility.minSelfBp%500===0&&
  integer(mainAbility.highBp,500)&&mainAbility.highBp<=50000&&mainAbility.highBp%500===0&&
  mainAbility.highBp>mainAbility.minSelfBp&&
  integer(mainAbility.bp,500)&&mainAbility.bp<=5000&&mainAbility.bp%500===0&&
  Object.keys(mainAbility).length===6&&
  Object.keys(mainAbility).every(k=>['op','frontOnly','oncePerTurn','minSelfBp','highBp','bp'].includes(k));
 const mainPayHandMove=mainAbility?.op==='payHandMoveOrSwap'&&
  card.type==='character'&&mainAbility.oncePerTurn===true&&mainAbility.pay===1&&
  Object.keys(mainAbility).length===3&&
  Object.keys(mainAbility).every(k=>['op','oncePerTurn','pay'].includes(k));
 const mainPayHandMoveSelf=mainAbility?.op==='payHandMoveSelf'&&
  card.type==='character'&&mainAbility.oncePerTurn===true&&mainAbility.pay===1&&
  Object.keys(mainAbility).length===3&&
  Object.keys(mainAbility).every(k=>['op','oncePerTurn','pay'].includes(k));
 const mainPayHandImpact=mainAbility?.op==='payHandGrantImpact'&&
  card.type==='character'&&mainAbility.oncePerTurn===true&&mainAbility.pay===1&&
  mainAbility.amount===1&&Object.keys(mainAbility).length===4&&
  Object.keys(mainAbility).every(k=>['op','oncePerTurn','pay','amount'].includes(k));
 const mainOnceTuck=mainAbility?.op==='onceTuckFacedown'&&
  card.type==='character'&&mainAbility.oncePerTurn===true&&
  mainAbility.from==='deckTop'&&mainAbility.host==='self'&&mainAbility.count===1&&
  Object.keys(mainAbility).length===5&&
  Object.keys(mainAbility).every(k=>['op','oncePerTurn','from','host','count'].includes(k));
 const gainNames=mainAbility?.excludeNames;
 const sharedThen=mainAbility?.then?.[0];
 const mainPrintedChoice=mainAbility?.op==='cardOnceChoose'&&
  card.type==='character'&&Array.isArray(mainAbility.then)&&mainAbility.then.length===1&&
  mainAbility.then[0]?.op==='chooseOne'&&mainAbility.then[0]?.optional===false&&
  Object.keys(mainAbility).length===2&&
  Object.keys(mainAbility).every(k=>['op','then'].includes(k));
 if(mainPrintedChoice)verifyProgram(mainAbility.then,card.id+'.mainAbility.then');
 const mainNameShared=mainAbility?.op==='nameSharedProgram'&&
  card.type==='character'&&
  (mainAbility.scope==='name'||mainAbility.scope==='nameIncludingGained')&&
  typeof mainAbility.rest==='boolean'&&
  Array.isArray(mainAbility.then)&&mainAbility.then.length===1&&
  ['enemyBpDown','grantOnAttack','buffOwnField'].includes(sharedThen?.op)&&
  (mainAbility.when===undefined||(mainAbility.when&&typeof mainAbility.when==='object'&&
   !Array.isArray(mainAbility.when)))&&
  Object.keys(mainAbility).length===(mainAbility.when===undefined?4:5)&&
  Object.keys(mainAbility).every(k=>['op','scope','rest','when','then'].includes(k));
 if(mainNameShared){
  if(mainAbility.when)assertLiveCondition(mainAbility.when,card.id+' name-shared main');
  verifyProgram(mainAbility.then,card.id+'.mainAbility.then');
 }
 const mainNameBuff=mainAbility?.op==='frontOnceNameBuff'&&
  card.type==='character'&&mainAbility.frontOnly===true&&
  mainAbility.oncePerTurn===true&&mainAbility.sniper===true&&
  mainAbility.bp===1000&&mainAbility.namedBp===2000&&
  typeof mainAbility.name==='string'&&!!mainAbility.name.trim()&&
  mainAbility.name.length<=80&&Object.keys(mainAbility).length===7&&
  Object.keys(mainAbility).every(k=>['op','frontOnly','oncePerTurn','name','bp','namedBp','sniper'].includes(k));
 const mainGainLine=mainAbility?.op==='gainSameLineMains'&&
  card.type==='character'&&mainAbility.oncePerTurn===true&&
  Array.isArray(gainNames)&&gainNames.length<=4&&
  gainNames.every(n=>typeof n==='string'&&!!n.trim()&&n.length<=80&&n===n.trim())&&
  new Set(gainNames).size===gainNames.length&&
  Object.keys(mainAbility).length===3&&
  Object.keys(mainAbility).every(k=>['op','oncePerTurn','excludeNames'].includes(k));
 const mainFieldDiscard=mainAbility?.op==='fieldDiscardOrRestImpact'&&
  card.type==='field'&&mainAbility.trigger==='special'&&mainAbility.impact===1&&
  integer(mainAbility.bp,500)&&mainAbility.bp<=5000&&mainAbility.bp%500===0&&
  integer(mainAbility.triggerBp,500)&&mainAbility.triggerBp<=5000&&mainAbility.triggerBp%500===0&&
  integer(mainAbility.minBp,500)&&mainAbility.minBp<=50000&&mainAbility.minBp%500===0&&
  typeof mainAbility.trait==='string'&&!!mainAbility.trait.trim()&&
  mainAbility.trait===mainAbility.trait.trim()&&mainAbility.trait.length<=80&&
  Object.keys(mainAbility).length===7&&
  Object.keys(mainAbility).every(k=>['op','bp','triggerBp','trigger','trait','minBp','impact'].includes(k));
 const gatedThen=mainAbility?.then;
 const gatedDraw=gatedThen?.[1]?.op==='draw'&&gatedThen[1].count===1&&
  Object.keys(gatedThen[1]).length===2&&
  Object.keys(gatedThen[1]).every(k=>k==='op'||k==='count');
 const gatedFirst=gatedThen?.[0];
 const gatedName=typeof gatedFirst?.name==='string'&&!!gatedFirst.name.trim()&&
  gatedFirst.name===gatedFirst.name.trim()&&gatedFirst.name.length<=80;
 const gatedActive=gatedFirst?.op==='activeOwnNamed'&&gatedName&&
  gatedFirst.max===1&&gatedFirst.optional===false&&Object.keys(gatedFirst).length===4;
 const gatedBuff=gatedFirst?.op==='buffNamedThisTurn'&&gatedName&&
  integer(gatedFirst.bp,500)&&gatedFirst.bp<=5000&&gatedFirst.bp%500===0&&
  Object.keys(gatedFirst).length===3;
 const gatedSniper=gatedFirst?.op==='grantNamedSniperThisTurn'&&gatedName&&
  Object.keys(gatedFirst).length===2;
 const gatedShield=gatedFirst?.op==='grantNamedCharacterSniperShield'&&gatedName&&
  Object.keys(gatedFirst).length===2;
 const gatedRestRetireThen=mainAbility?.op==='gatedRestRetireThen'&&
  card.type==='field'&&mainAbility.when?.kind==='ownDistinctTraitNames'&&
  (mainAbility.payHand===undefined||mainAbility.payHand===1)&&
  Array.isArray(gatedThen)&&(gatedThen.length===1||(gatedThen.length===2&&gatedDraw))&&
  (gatedActive||gatedBuff||gatedSniper||gatedShield)&&
  Object.keys(mainAbility).length===3+Number(mainAbility.payHand===1)&&
  Object.keys(mainAbility).every(k=>['op','when','then','payHand'].includes(k));
 const mainNamedKit=mainAbility?.op==='frontOnceNamedKit'&&
  card.type==='character'&&mainAbility.frontOnly===true&&
  mainAbility.oncePerTurn===true&&typeof mainAbility.name==='string'&&
  !!mainAbility.name.trim()&&mainAbility.name.length<=80&&mainAbility.name===mainAbility.name.trim()&&
  integer(mainAbility.bp,500)&&mainAbility.bp<=5000&&mainAbility.bp%500===0&&
  mainAbility.impact===1&&mainAbility.thenActive==='selfOrAp'&&
  Object.keys(mainAbility).length===7&&
  Object.keys(mainAbility).every(k=>['op','frontOnly','oncePerTurn','name','bp','impact','thenActive'].includes(k));
 const mainBpRules=mainAbility?.op==='frontOnceGrantBpRules'&&
  card.type==='character'&&mainAbility.frontOnly===true&&
  mainAbility.oncePerTurn===true&&mainAbility.echoBp===500&&
  mainAbility.zeroToRemoved===true&&Object.keys(mainAbility).length===5&&
  Object.keys(mainAbility).every(k=>['op','frontOnly','oncePerTurn','echoBp','zeroToRemoved'].includes(k));
 const mainOppDown=mainAbility?.op==='frontOnceOppDownSelfUp'&&
  card.type==='character'&&mainAbility.frontOnly===true&&
  mainAbility.oncePerTurn===true&&
  integer(mainAbility.bp,500)&&mainAbility.bp<=5000&&mainAbility.bp%500===0&&
  integer(mainAbility.selfBp,500)&&mainAbility.selfBp<=5000&&mainAbility.selfBp%500===0&&
  Object.keys(mainAbility).length===5&&
  Object.keys(mainAbility).every(k=>['op','frontOnly','oncePerTurn','bp','selfBp'].includes(k));
 if(mainAbility?.op==='frontOnceNamedKit'&&!mainNamedKit)
  throw Error(card.id+' invalid named kit main');
 if(mainAbility?.op==='frontOnceGrantBpRules'&&!mainBpRules)
  throw Error(card.id+' invalid BP-rule grant main');
 if(mainAbility?.op==='frontOnceOppDownSelfUp'&&!mainOppDown)
  throw Error(card.id+' invalid front down-and-up main');
 if(mainAbility?.op==='gatedRestRetireThen'&&!gatedRestRetireThen)
  throw Error(card.id+' invalid gated rest and retire');
 if(gatedRestRetireThen){
  assertLiveCondition(mainAbility.when,card.id+'.mainAbility.when');
  verifyProgram(mainAbility.then,card.id+'.mainAbility.then');
 }
 const restName=v=>typeof v==='string'&&!!v.trim()&&v===v.trim()&&v.length<=80;
 const mainBottomNamed=mainAbility?.op==='energyBottomNamedFront'&&card.type==='character'&&
  mainAbility.oncePerTurn===true&&mainAbility.energyOnly===true&&restName(mainAbility.name)&&
  mainAbility.bp===1000&&Object.keys(mainAbility).length===5;
 const mainUseBuff=mainAbility?.op==='namedUseBuffSelf'&&card.type==='character'&&
  mainAbility.oncePerTurn===true&&mainAbility.bp===1000&&mainAbility.when&&
  typeof mainAbility.when==='object'&&Object.keys(mainAbility).length===4;
 const mainRaidLocked=mainAbility?.op==='deployRaidSourceLocked'&&card.type==='character'&&
  Object.keys(mainAbility).length===1;
 const mainRaidTop=mainAbility?.op==='raidTopToOwnDeck'&&card.type==='character'&&
  mainAbility.frontOnly===true&&mainAbility.scope==='name'&&Object.keys(mainAbility).length===3;
 const mainPayMove=mainAbility?.op==='discardMoveOtherLine'&&card.type==='character'&&
  mainAbility.oncePerTurn===true&&mainAbility.pay===2&&restName(mainAbility.name)&&
  Object.keys(mainAbility).length===4;
 const mainRemoveAura=mainAbility?.op==='removeOutsideNamedAura'&&card.type==='character'&&
  mainAbility.frontOnly===true&&mainAbility.oncePerTurn===true&&
  restName(mainAbility.name)&&restName(mainAbility.loseName)&&Object.keys(mainAbility).length===5;
 const mainSelectTax=mainAbility?.op==='entryTurnSelectTax'&&card.type==='character'&&
  mainAbility.oncePerTurn===true&&mainAbility.entryTurnOnly===true&&
  restName(mainAbility.name)&&mainAbility.count===1&&Object.keys(mainAbility).length===5;
 const mainRestBatch=mainBottomNamed||mainUseBuff||mainRaidLocked||mainRaidTop||mainPayMove||mainRemoveAura||mainSelectTax;
 if(mainUseBuff)assertLiveCondition(mainAbility.when,card.id+'.mainAbility.when');
 const mainDistinctEnergy=mainAbility?.op==='distinctNameEnergyPlus'&&card.type==='character'&&
  mainAbility.oncePerTurn===true&&restName(mainAbility.name)&&
  ['yellow','red','blue','green','purple'].includes(mainAbility.color)&&
  mainAbility.minKinds===2&&mainAbility.amount===1&&
  Object.keys(mainAbility).length===6&&
  Object.keys(mainAbility).every(k=>['op','oncePerTurn','name','color','minKinds','amount'].includes(k));
 const mainRestTuck=mainAbility?.op==='restTuckUnderName'&&card.type==='character'&&
  restName(mainAbility.name)&&Array.isArray(mainAbility.then)&&mainAbility.then.length===1&&
  mainAbility.then[0]?.op==='drawDiscard'&&mainAbility.then[0].count===2&&
  mainAbility.then[0].discardCount===1&&Object.keys(mainAbility.then[0]).length===3&&
  Object.keys(mainAbility).length===3&&
  Object.keys(mainAbility).every(k=>['op','name','then'].includes(k));
 if(mainRestTuck)verifyProgram(mainAbility.then,card.id+'.mainAbility.then');
 const mainMoveFront=mainAbility?.op==='moveSelfEnergyToFront'&&card.type==='character'&&
  Object.keys(mainAbility).length===1;
 const mainEntryDraw=mainAbility?.op==='entryTurnGrantUnblockedDraw'&&card.type==='character'&&
  mainAbility.oncePerTurn===true&&typeof mainAbility.trait==='string'&&
  !!mainAbility.trait.trim()&&mainAbility.trait.length<=80&&
  Object.keys(mainAbility).length===3&&
  Object.keys(mainAbility).every(k=>['op','oncePerTurn','trait'].includes(k));
 const mainFrontDown=mainAbility?.op==='frontBpDownThenTuck'&&card.type==='character'&&
  mainAbility.oncePerTurn===true&&mainAbility.frontOnly===true&&mainAbility.bp===1000&&
  Object.keys(mainAbility).length===4&&
  Object.keys(mainAbility).every(k=>['op','oncePerTurn','frontOnly','bp'].includes(k));
 const mainStripDraw=mainAbility?.op==='stripFacedownThenDraw'&&card.type==='character'&&
  mainAbility.oncePerTurn===true&&mainAbility.frontOnly===true&&
  Object.keys(mainAbility).length===3&&
  Object.keys(mainAbility).every(k=>['op','oncePerTurn','frontOnly'].includes(k));
 const mainClearUnder=mainAbility?.op==='restRetireIfClearUnder'&&card.type==='field'&&
  Object.keys(mainAbility).length===1;
 const mainRetireGrant=mainAbility?.op==='retireSelfGrantNextPlay'&&card.type==='character'&&
  mainAbility.frontOnly===true&&typeof mainAbility.name==='string'&&!!mainAbility.name.trim()&&
  typeof mainAbility.includes==='string'&&!!mainAbility.includes.trim()&&
  mainAbility.color==='red'&&mainAbility.energy===1&&mainAbility.ap===1&&
  Object.keys(mainAbility).length===7&&
  Object.keys(mainAbility).every(k=>['op','frontOnly','name','includes','color','energy','ap'].includes(k));
 const mainPayKit=mainAbility?.op==='payHandSelfKit'&&card.type==='character'&&
  mainAbility.hand===2&&mainAbility.oncePerTurn===true&&mainAbility.bp===1000&&mainAbility.impact===1&&
  Object.keys(mainAbility).length===5&&
  Object.keys(mainAbility).every(k=>['op','hand','oncePerTurn','bp','impact'].includes(k));
 const mainEnergyPair=mainAbility?.op==='energyPairMoveFront'&&card.type==='character'&&
  mainAbility.oncePerTurn===true&&Array.isArray(mainAbility.energies)&&
  mainAbility.energies.length===2&&mainAbility.energies[0]===1&&mainAbility.energies[1]===3&&
  mainAbility.bp===1000&&Object.keys(mainAbility).length===4&&
  Object.keys(mainAbility).every(k=>['op','oncePerTurn','energies','bp'].includes(k));
 const mainEnergyDeck=mainAbility?.op==='energyRestDeckDeploy'&&card.type==='character'&&
  mainAbility.name==='羽川翼'&&mainAbility.color==='purple'&&mainAbility.energy===0&&
  Object.keys(mainAbility).length===4&&
  Object.keys(mainAbility).every(k=>['op','name','color','energy'].includes(k));
 const mainFieldDeploy=mainAbility?.op==='fieldRestRetireDeploy'&&card.type==='field'&&
  mainAbility.name==='斧乃木余接'&&mainAbility.color==='green'&&mainAbility.energy===2&&
  mainAbility.line==='energy'&&mainAbility.ready===true&&Object.keys(mainAbility).length===6&&
  Object.keys(mainAbility).every(k=>['op','name','color','energy','line','ready'].includes(k));
 const mainFrontDiscount=mainAbility?.op==='frontNameOnceApDiscount'&&
  card.type==='character'&&mainAbility.frontOnly===true&&mainAbility.once==='name'&&
  mainAbility.amount===1&&mainAbility.name===card.name&&
  mainAbility.filter?.color==='yellow'&&mainAbility.filter?.trait==='歌（ランカ）'&&
  Object.keys(mainAbility.filter).length===2&&
  Object.keys(mainAbility).length===6&&
  Object.keys(mainAbility).every(k=>['op','frontOnly','once','name','amount','filter'].includes(k));
 const mainFinalPeek=mainAbility?.op==='restFinalPeek'&&card.type==='character'&&
  (mainAbility.drawIfEntry===undefined||mainAbility.drawIfEntry===true)&&
  Object.keys(mainAbility).length===(mainAbility.drawIfEntry===true?2:1)&&
  Object.keys(mainAbility).every(k=>['op','drawIfEntry'].includes(k));
 const mainRetireReplay=mainAbility?.op==='retireOtherFrontReplay'&&card.type==='character'&&
  mainAbility.oncePerTurn===true&&mainAbility.frontOnly===true&&
  Object.keys(mainAbility).length===3&&
  Object.keys(mainAbility).every(k=>['op','oncePerTurn','frontOnly'].includes(k));
 const mainActiveEnergy=mainAbility?.op==='activeEnergyOnce'&&
  card.type==='field'&&mainAbility.oncePerTurn===true&&
  Object.keys(mainAbility).length===2&&
  Object.keys(mainAbility).every(k=>['op','oncePerTurn'].includes(k));
 const mainMcr=mainAbility?.op==='restPayReplayOnPlay'&&card.type==='character'&&
  mainAbility.ap===1&&mainAbility.oncePerTurn===true&&Object.keys(mainAbility).length===3||
  mainAbility?.op==='restNameLockChoose'&&['character'].includes(card.type)&&
  mainAbility.oncePerTurn===true&&mainAbility.choice?.op==='chooseOne'&&
  typeof mainAbility.choice.nameLock==='string'||
  mainAbility?.op==='discardGrantBlockFloor'&&card.type==='character'&&
  mainAbility.count===2&&mainAbility.oncePerTurn===true&&mainAbility.bp===2000&&
  mainAbility.relation==='atMost'||
  mainAbility?.op==='fieldPairMains'&&card.type==='field'&&
  mainAbility.first?.then?.op==='drawDiscard'&&mainAbility.first.then.count===1&&
  mainAbility.second?.ap===1&&mainAbility.second?.then?.op==='retireOppFrontOne'&&
  mainAbility.second.then.optional===false||
  mainAbility?.op==='restRetireGrantImpact'&&card.type==='field'&&
  mainAbility.trait==='S.M.S'&&mainAbility.amount===1&&mainAbility.optional===true;
 if(mainMcr&&mainAbility.op==='restNameLockChoose')
  verifyProgram([mainAbility.choice],card.id+'.mainAbility.choice');
 const readyThen=mainAbility?.then;
 const mainReadyFront=mainAbility?.op==='readyFrontProgram'&&card.type==='character'&&
  mainAbility.oncePerTurn===true&&mainAbility.frontOnly===true&&mainAbility.requireReady===true&&
  Array.isArray(readyThen)&&readyThen.length===2&&
  readyThen[0]?.op==='drawOpponent'&&readyThen[0].count===1&&Object.keys(readyThen[0]).length===2&&
  readyThen[1]?.op==='activeOwnOther'&&readyThen[1].optional===true&&
  typeof readyThen[1].trait==='string'&&!!readyThen[1].trait.trim()&&readyThen[1].trait.length<=80&&
  Object.keys(readyThen[1]).length===3&&
  Object.keys(mainAbility).length===5&&
  Object.keys(mainAbility).every(k=>['op','oncePerTurn','frontOnly','requireReady','then'].includes(k));
 if(mainReadyFront)verifyProgram(mainAbility.then,card.id+'.mainAbility.then');
 const lifeThen=mainAbility?.then;
 const mainFrontLife=mainAbility?.op==='frontOnceLifeThen'&&card.type==='character'&&
  mainAbility.oncePerTurn===true&&mainAbility.frontOnly===true&&
  typeof mainAbility.requiresName==='string'&&!!mainAbility.requiresName.trim()&&
  mainAbility.requiresName.length<=80&&
  Array.isArray(lifeThen)&&lifeThen.length===1&&
  lifeThen[0]?.op==='optionalOwnLifeToHandThenDraw'&&lifeThen[0].optional===false&&
  Object.keys(mainAbility).length===5&&
  Object.keys(mainAbility).every(k=>['op','oncePerTurn','frontOnly','requiresName','then'].includes(k));
 if(mainFrontLife)verifyProgram(mainAbility.then,card.id+'.mainAbility.then');
 const downThen=mainAbility?.then;
 const mainRestDown=mainAbility?.op==='restDiscardNameDown'&&card.type==='character'&&
  mainAbility.once==='name'&&mainAbility.payHand===1&&mainAbility.zone==='front'&&
  typeof mainAbility.trait==='string'&&!!mainAbility.trait.trim()&&mainAbility.trait.length<=80&&
  Array.isArray(downThen)&&downThen.length===1&&
  downThen[0]?.op==='enemyFrontAllBpDown'&&downThen[0].bp===1000&&
  Object.keys(downThen[0]).length===2&&
  Object.keys(mainAbility).length===6&&
  Object.keys(mainAbility).every(k=>['op','once','payHand','zone','trait','then'].includes(k));
 if(mainRestDown)verifyProgram(mainAbility.then,card.id+'.mainAbility.then');
 const entryChoice=mainAbility?.then?.[0];
 const mainEntryLife=mainAbility?.op==='entryTurnLifeChoice'&&card.type==='character'&&
  mainAbility.oncePerTurn===true&&mainAbility.entryTurnOnly===true&&
  Array.isArray(mainAbility.then)&&mainAbility.then.length===1&&
  entryChoice?.op==='chooseOne'&&entryChoice.optional===false&&
  Array.isArray(entryChoice.options)&&entryChoice.options.length===2&&
  Object.keys(mainAbility).length===4&&
  Object.keys(mainAbility).every(k=>['op','oncePerTurn','entryTurnOnly','then'].includes(k));
 if(mainEntryLife)verifyProgram(mainAbility.then,card.id+'.mainAbility.then');
 const mainRestNameOnce=mainAbility?.op==='restNameOnceChoose'&&card.type==='character'&&
  mainAbility.once==='name'&&mainAbility.zone==='front'&&
  typeof mainAbility.requiresIncludes==='string'&&!!mainAbility.requiresIncludes.trim()&&
  mainAbility.requiresIncludes.length<=80&&
  mainAbility.choice?.op==='chooseOne'&&mainAbility.choice.optional===false&&
  Object.keys(mainAbility).length===5&&
  Object.keys(mainAbility).every(k=>['op','once','zone','requiresIncludes','choice'].includes(k));
 if(mainRestNameOnce)verifyProgram([mainAbility.choice],card.id+'.mainAbility.choice');
 const mainLifeToHand=mainAbility?.op==='lifeToHandOnce'&&card.type==='character'&&
  mainAbility.oncePerTurn===true&&Object.keys(mainAbility).length===2&&
  Object.keys(mainAbility).every(k=>['op','oncePerTurn'].includes(k));
 function updFinishMain(card,main){
  if(!main||typeof main!=='object'||Array.isArray(main))return false;
  if(umaMain(card,main))return true;
  const keys=Object.keys(main);
  if(main.op==='moveSelfFromEnergyOnce')
   return card.type==='character'&&main.oncePerTurn===true&&keys.length===2&&
    keys.every(k=>k==='op'||k==='oncePerTurn');
  if(main.op==='restBuffIfHand')
   return card.type==='character'&&main.oncePerTurn===true&&main.rest===true&&
    main.maxHand===3&&main.bp===1000&&main.optional===true&&main.excludeSelf===true&&
    keys.length===7&&keys.every(k=>['op','oncePerTurn','rest','maxHand','bp','optional','excludeSelf'].includes(k));
  if(main.op==='energyGateBuff')
   return card.type==='character'&&main.oncePerTurn===true&&main.minEnergy===7&&
    main.bp===1500&&main.optional===false&&keys.length===5&&
    keys.every(k=>['op','oncePerTurn','minEnergy','bp','optional'].includes(k));
  if(main.op==='restBottomDrawEnergy')
   return card.type==='character'&&main.rest===true&&main.maxEnergy===3&&main.draw===1&&
    main.extraEnergy===1&&main.color===card.color&&keys.length===6&&
    keys.every(k=>['op','rest','maxEnergy','draw','extraEnergy','color'].includes(k));
  if(main.op==='fieldRestHandBuff')
   return card.type==='field'&&main.rest===true&&main.hand===1&&main.bp===1500&&
    main.optional===false&&keys.length===5&&
    keys.every(k=>['op','rest','hand','bp','optional'].includes(k));
  return false;
 }
 if(mainAbility!==null&&
  (!['character','field'].includes(card.type)||!(sharedPrintMain(card,mainAbility)||sharedPrintMoreMain(card,mainAbility)||sharedPrintNextMain(card,mainAbility)||sharedPrintLastMain(card,mainAbility)||sharedPrintVol2Main(card,mainAbility)||mcrFinishMain(card,mainAbility)||gimFinishMain(card,mainAbility)||gim2Main(card,mainAbility)||restOtherImpact||restEntryTrait||mainRestBatch||fieldDualMain||fieldRestRetireThen||fieldRestRetire||mainRestRetireRecover||mainRaid||mainRetireField||mainRetireReady||mainSelfRest||mainRestProgram||mainRestBuff||mainPayAp||mainPayApDraw||mainPayApDrawBuff||mainRestTraitOutside||mainRestRetireThen||mainActiveEnergy||mainRestFrontEnergy||mainEnergyRetire||mainEnergyRetireLines||mainPrintedEnergyRetire||mainRestDiscardTraitAp||mainRestDiscardAttackDraw||mainRestIfTraitDraw||mainEnergyMoveLines||mainDiscardBuff||mainRestDiscardRetire||mainFrontProgram||mainFrontBpChoice||mainFieldOnceBuff||mainOnceBuffField||mainDiscardDeploy||mainHandUnderOnce||mainEntryProtect||mainRestRetireUnder||mainRestTwoMove||mainOncePay||mainEnergyDraw||mainEnergyMode||mainNamedEnergy||mainRestRetireTrait||mainGunmenModes||mainDoubleEnergy||mainRestDiscard||fieldPeek||fieldRestDrawTop||mainRestLeaveReveal||mainHandBlock||mainSniperBase||mainNameDrawDiscard||mainOwnEffectRest||mainRevealBottom||mainRevealImpact||mainHandPayReveal||mainHandPayOutside||mainRestActiveFrontDraw||mainRestedRetireImpact||mainNamedImpact||mainEnergySwap||mainFrontActiveBuff||mainEmiliaHandDiscount||mainRestBuffHand||mainRestReturn||mainRepeatHand||mainFrontEnergyChoice||mainDiscardEnergy||mainActiveNamed||mainOnceActive||mainRestRetireEvent||mainOnceChoose||mainEnergyRestRetire||mainRestChoose||mainGrantBlock||mainOwnRestActive||mainEnteredDiscard||mainAbovePrinted||mainEntryRest||mainHandTop||mainDrawTrigger||mainFrontChoose||mainDualCharacter||mainRestRetireNamed||mainOutsideTrait||mainRestTrait||fieldMillEvent||fieldTuckRelease||mainTuck||fieldDualMain||fieldRestRetireThen||mainFieldReplay||mainRestTopTrait||mainRestRetireActive||card.type==='character'&&(mainRaid||mainRetireField||mainRetireReady||mainSelfRest||mainRestProgram||mainRestBuff||mainRestBuffAp||mainRestRetireRecover||mainRestOnceBuffReturn||mainRestOnceSelf||mainOnceBuffWhen||mainCurrentBpOnce||mainLifeToHand||mainEntryLife||mainFrontLife||mainRestDown||mainRestNameOnce||mainReadyFront||mainPayAp||mainPayApDraw||mainPayApDrawBuff||mainRestTraitOutside||mainRestRetireThen||mainActiveEnergy||mainRestFrontEnergy||mainEnergyRetire||mainEnergyRetireLines||mainPrintedEnergyRetire||mainRestDiscardTraitAp||mainRestDiscardAttackDraw||mainRestIfTraitDraw||mainEnergyMoveLines||mainDiscardBuff||mainRestDiscardRetire||mainFrontProgram||mainFrontBpChoice||mainFieldOnceBuff||mainOnceBuffField||mainDiscardDeploy||mainHandUnderOnce||mainEntryProtect||mainEntrySacrifice||mainNamedDouble||mainRestRetireUnder||mainRestTwoMove||mainOncePay||mainRepeatDiscard||nameOnceActive||nameOnceEvent||mainCardOnce||handNameOnce||mainRestFrontName||mainRestRetireExact||mainRestRetireNamed||mainFrontRetireLook||mainFacedownEnergy)||mainEventUntil||mainEventFrontEnergy||mainReadyRested||mainRestNamedChoose||mainActiveOnceKey||mainKurisuDual||mainRukaGrant||mainOkabeRemoveRaid||mainNamesActive||mainTraitBuff||mainEventRestChoice||mainEnergySuite||mainEntryOtherImpact||mainBpActive||mainFieldDiscardDraw||mainFieldRestBuff||mainLifeActive||mainRestPeek||mainDiscardEventEnergy||mainLifeReenter||mainOutsideActive||mainFrontDiscardBuff||mainSongRestBuff||mainFrontReturn||mainRestReturnEither||mainOnceSwap||mainOutsideDamage||mainNameLifeTrait||mainPeekBuff||mainFieldDiscard||mainNamedBpDraw||mainMmm2||mainIys||mainKjn||mainCsm||mainAot||mainAot2||mainKmr||mainKmr2||restRetireSequence||discardExactFrontMove||mainPayHandMove||mainPayHandMoveSelf||mainPayHandImpact||mainOnceTuck||mainGainLine||mainNameBuff||gatedRestRetireThen||mainNamedKit||mainBpRules||mainOppDown||mainFrontEnergyActive||mainPrintedChoice||mainNameShared||mainDistinctEnergy||mainRestTuck||mainMoveFront||mainEntryDraw||mainFrontDown||mainStripDraw||mainClearUnder||mainRetireGrant||mainPayKit||mainRetireReplay||mainEnergyPair||mainEnergyDeck||mainFieldDeploy||mainFinalPeek||mainFrontDiscount||mainMcr||updFinishMain(card,mainAbility))))
  throw Error(card.id+' unsupported main action ability');
 const passiveBonuses=validatePassiveBonuses(card);
 const implemented=card.implementation;
 if(!['vanilla','dsl'].includes(implemented))
  throw Error(card.id+' must explicitly declare vanilla or dsl (unported effects are not playable)');
 if(card.ownTurnBp!==undefined&&
  (card.type!=='character'||!Number.isInteger(card.ownTurnBp)||
   card.ownTurnBp===0||card.ownTurnBp%500!==0||Math.abs(card.ownTurnBp)>5000))
  throw Error(card.id+' invalid own-turn BP modifier');
 if(card.cannotAttack!==undefined&&(
  card.cannotAttack!==true||card.type!=='character'||implemented!=='dsl'))
  throw Error(card.id+' invalid printed attack ban');
 if(card.battleRequiresAnyName!==undefined&&(
  card.type!=='character'||!Array.isArray(card.battleRequiresAnyName)||
  card.battleRequiresAnyName.length<1||card.battleRequiresAnyName.length>3||
  new Set(card.battleRequiresAnyName).size!==card.battleRequiresAnyName.length||
  card.battleRequiresAnyName.some(n=>typeof n!=='string'||!n.trim()||n.length>80)))
  throw Error(card.id+' invalid battle name gate');
 if(card.blockSkipsNextActive!==undefined&&(
  card.blockSkipsNextActive!==true||card.type!=='character'))
  throw Error(card.id+' invalid blocker skip');
 if(card.handEnergyWhileActivateMain!==undefined&&(
  card.type!=='character'||card.handEnergyWhileActivateMain?.min!==3||
  !integer(card.handEnergyWhileActivateMain?.amount,1)||
  card.handEnergyWhileActivateMain.amount>10||
  Object.keys(card.handEnergyWhileActivateMain).length!==2))
  throw Error(card.id+' invalid activate-main hand discount');
 if(card.bpGainFollow!==undefined&&(card.type!=='character'||!card.bpGainFollow||
  Object.keys(card.bpGainFollow).length!==1||!integer(card.bpGainFollow.bp,500)||
  card.bpGainFollow.bp>5000||card.bpGainFollow.bp%500!==0))
  throw Error(card.id+' invalid BP-gain follow');
 if(card.ownEffectPresenceBp!==undefined&&(card.type!=='character'||
  !integer(card.ownEffectPresenceBp,500)||card.ownEffectPresenceBp>5000||
  card.ownEffectPresenceBp%500!==0))
  throw Error(card.id+' invalid own-effect presence BP');
 if(card.raidOwnTurnBp!==undefined&&
  (card.type!=='character'||!card.raidName||card.ownTurnBp||
   !integer(card.raidOwnTurnBp,1)||card.raidOwnTurnBp>5000))
  throw Error(card.id+' invalid Raid-box own-turn BP');
 if(card.raidBp!==undefined&&(
  card.type!=='character'||!card.raidName||
  !integer(card.raidBp,1)||card.raidBp>5000||card.raidBp%500!==0))
  throw Error(card.id+' invalid Raid-box BP');
 if(card.opponentTurnBp!==undefined&&(
  card.type!=='character'||!Number.isInteger(card.opponentTurnBp)||
  card.opponentTurnBp===0||card.opponentTurnBp%500!==0||
  Math.abs(card.opponentTurnBp)>5000))
  throw Error(card.id+' invalid opponent-turn BP modifier');
 // The profile author must explicitly mark vanilla; we do not read text and
 // guess that unknown passive/Raid/keywords can safely be ignored.
 const authored=card.effects??{};
 if(!authored||typeof authored!=='object'||Array.isArray(authored))
  throw Error(card.id+' effects must be a timing-to-program map');
 const compiled=expandAbilityTemplates(card.templateEffects,card.id+'.templateEffects');
 for(const timing of Object.keys(compiled))
  if(Object.prototype.hasOwnProperty.call(authored,timing))
   throw Error(card.id+' cannot mix raw and templated effects at '+timing);
 const effects={...authored,...compiled};
 // A moved physical card may print a source-qualified outside trigger.
 // This profile never infers text, never broadens a payment to all discards,
 // and resolves only after the originating source program ends.
 const moveObserver=card.moveObserver??null;
 if(moveObserver!==null){
  if(implemented!=='dsl'||!moveObserver||typeof moveObserver!=='object'||Array.isArray(moveObserver))
   throw Error(card.id+' invalid moved-card field watcher');
  const watcherKeys=Object.keys(moveObserver);
  const characterWatch=card.type==='character'&&moveObserver.op==='restSelfTuckMovedFaceDown'&&
   watcherKeys.length===2&&watcherKeys.every(x=>['when','op'].includes(x));
  const fieldWatch=card.type==='field'&&moveObserver.op==='restActiveFieldDraw'&&
   moveObserver.once==='name'&&moveObserver.draw===1&&
   watcherKeys.length===4&&watcherKeys.every(x=>['when','op','once','draw'].includes(x));
  if(!characterWatch&&!fieldWatch)throw Error(card.id+' invalid moved-card field watcher');
  const q=validateCompletedMoveCondition(moveObserver.when);
  const reasonsOk=Array.isArray(q.reasons)&&q.reasons.length&&
   q.reasons.every(x=>['payment','own-effect'].includes(x));
  if(characterWatch&&(q.from!=='hand'||q.to!=='outside'||q.sourceOnField!==true||
   typeof q.sourceName!=='string'||!q.sourceName.trim()||
   (q.sourceColor!==undefined&&(typeof q.sourceColor!=='string'||!q.sourceColor.trim()))||
   !reasonsOk||
   Object.keys(q).some(x=>!['from','to','reasons','sourceOnField','sourceName','sourceColor'].includes(x))))
   throw Error(card.id+' invalid moved-card watcher provenance');
  if(fieldWatch&&(q.from!=='hand'||q.to!=='outside'||q.sourceOnField!==undefined||
   q.sourceName!==undefined||q.sourceColor!==undefined||!reasonsOk||
   Object.keys(q).some(x=>!['from','to','reasons'].includes(x))))
   throw Error(card.id+' invalid field rest-draw watcher');
 }
 const moveTriggers=card.moveTriggers??[];
 if(!Array.isArray(moveTriggers)||moveTriggers.length>2||
  (moveTriggers.length&&implemented!=='dsl')||
  moveTriggers.some(x=>!x||typeof x!=='object'||Array.isArray(x)||
   Object.keys(x).length!==2||
   Object.keys(x).some(k=>!['when','then'].includes(k))||
   !x.when||typeof x.when!=='object'||Array.isArray(x.when)||
   !Array.isArray(x.then)||!x.then.length||x.then.length>3||
   x.then.some(job=>!['draw','grantCauseBlockAtMost','handBottomGrantDoubleAttack','payApDeployMovedActive','activeOwnNamed','buffAnyCharacter','grantNamedFieldProtection','buffOwnField','optionalHandThenRestSelf','optionalEnergyRaidSelf'].includes(job?.op))))
  throw Error(card.id+' invalid source-qualified moved-card trigger');
 for(const [i,entry] of moveTriggers.entries()){
  const when=validateCompletedMoveCondition(entry.when);
  // Current audited subset covers only an OWN source's card effect/payment
  // sending this exact hand card to outside. Color is required only when
  // the print names one. Further causes require proof.
  const revealedBottom=when.from==='hand'&&when.to==='deck'&&
   when.deckPosition==='bottom'&&when.revealed===true&&
   Array.isArray(when.reasons)&&when.reasons.length===1&&when.reasons[0]==='own-effect'&&
   Object.keys(when).every(k=>['from','to','reasons','deckPosition','revealed'].includes(k));
  const namedOutside=when.from==='hand'&&when.to==='outside'&&
   when.sourceOnField===true&&
   typeof when.sourceName==='string'&&!!when.sourceName.trim()&&
   (when.sourceColor===undefined||typeof when.sourceColor==='string'&&!!when.sourceColor.trim())&&
   Array.isArray(when.reasons)&&when.reasons.length>=1&&
   when.reasons.every(r=>['payment','own-effect'].includes(r))&&
   Object.keys(when).every(k=>['from','to','reasons','sourceName','sourceColor','sourceOnField'].includes(k));
  const traitOutside=when.from==='hand'&&when.to==='outside'&&
   typeof when.sourceTrait==='string'&&!!when.sourceTrait.trim()&&
   when.sourceName===undefined&&when.sourceOnField===undefined&&
   when.sourceColor===undefined&&
   Array.isArray(when.reasons)&&when.reasons.length>=1&&when.reasons.length<=2&&
   when.reasons.every((reason,index)=>['payment','own-effect'].includes(reason)&&
    when.reasons.indexOf(reason)===index)&&
   Object.keys(when).every(k=>['from','to','reasons','sourceTrait'].includes(k));
  const deckOutside=when.from==='deck'&&when.to==='outside'&&
   Array.isArray(when.reasons)&&when.reasons.length===1&&when.reasons[0]==='own-effect'&&
   Object.keys(when).every(k=>['from','to','reasons'].includes(k));
  if(!revealedBottom&&!namedOutside&&!traitOutside&&!deckOutside)
   throw Error(card.id+' unsupported moved-card source condition');
  if(revealedBottom&&(entry.then.length!==1||entry.then[0]?.op!=='buffAnyCharacter'))
   throw Error(card.id+' revealed bottom trigger may only buff one character');
  verifyProgram(entry.then,card.id+'.moveTriggers['+i+'].then');
 }
  // Exact, printed phase-boundary programs. Events cannot own them.
  const phaseEffects=card.phaseEffects??[];
  if(!Array.isArray(phaseEffects)||phaseEffects.length>4||
   (phaseEffects.length>0&&card.type==='event')||
   phaseEffects.some(x=>!x||typeof x!=='object'||Array.isArray(x)||
    !['start','move','main','attack'].includes(x.phase)||
    !['start','end'].includes(x.edge)||!['own','opponent'].includes(x.turn)||
    Object.keys(x).some(k=>!['phase','edge','turn','then'].includes(k))||
    !Array.isArray(x.then)||x.then.length<1||x.then.length>6)||
   new Set(phaseEffects.map(x=>x.turn+':'+x.phase+':'+x.edge)).size!==phaseEffects.length)
   throw Error(card.id+' invalid phase-boundary effect profile');
  for(const [i,x] of phaseEffects.entries()){
   verifyProgram(x.then,card.id+'.phaseEffects['+i+']');
   if(x.then.some(op=>op.op==='mayStepFrontFromEnergy')&&(
    card.type!=='character'||card.step!==true||x.phase!=='attack'||
    x.edge!=='start'||x.turn!=='own'||x.then.length!==1))
    throw Error(card.id+' facedown front move is an own attack-start STEP effect');
   if(x.then.some(op=>op.op==='mayRaidOntoSelf')&&(
    card.type!=='character'||x.phase!=='attack'||x.edge!=='end'||
    x.turn!=='own'||x.then.length!==1))
    throw Error(card.id+' attack-end raid is an own attack-end effect');
   if(x.then.some(op=>op.op==='retireSourceOnPhaseEnd')&&(
    card.type!=='character'||x.phase!=='attack'||x.edge!=='end'||
    x.then.length!==1||x.then[0].op!=='retireSourceOnPhaseEnd'))
    throw Error(card.id+' invalid attack-end true self retirement');
   if(x.then.some(op=>op.op==='swapEnergyWithFrontSkip')&&(
    card.type!=='character'||x.phase!=='attack'||x.edge!=='end'||x.turn!=='own'||
    x.then.length!==1||x.then[0].op!=='swapEnergyWithFrontSkip'))
    throw Error(card.id+' invalid attack-end energy skip swap');
   if(x.then.some(op=>op.op==='chainRaidHand')&&(
    card.type!=='character'||!card.raidName||x.phase!=='attack'||x.edge!=='end'||
    x.turn!=='own'||x.then.length!==1||x.then[0].op!=='chainRaidHand'))
    throw Error(card.id+' invalid attack-end chain Raid');
   if(x.then.some(op=>op.op==='retireSelfAtOwnStart')&&(
    card.type!=='character'||x.phase!=='start'||x.edge!=='start'||x.turn!=='own'||
    x.then.length!==1||x.then[0].op!=='retireSelfAtOwnStart'))
    throw Error(card.id+' invalid own-start true self retirement');
   if(x.then.some(op=>op.op==='stripSelfRaidTopAtOwnStart')&&(
    card.type!=='character'||x.phase!=='start'||x.edge!=='start'||x.turn!=='own'||
    x.then.length!==1||x.then[0].op!=='stripSelfRaidTopAtOwnStart'))
    throw Error(card.id+' invalid own-start raid-top strip');
   if(x.then.some(op=>op.op==='frontOppTriggerDrawDiscard')&&(
    card.type!=='character'||x.phase!=='attack'||x.edge!=='end'||x.turn!=='own'||
    x.then.length!==1))
    throw Error(card.id+' invalid front trigger draw window');
   if(x.then.some(op=>op.op==='discardOppHandIfFewer'))
    throw Error(card.id+' fewer-hand opponent discard is only an onPlay effect');
   if(x.then.some(op=>op.op==='buffSelfIfFrontOpen')&&(
    card.type!=='character'||x.phase!=='attack'||x.edge!=='start'||x.turn!=='own'||
    x.then.length!==1||x.then[0].op!=='buffSelfIfFrontOpen'))
    throw Error(card.id+' open-front self buff is an own attack-start effect');
   if(x.then.some(op=>op.op==='optionalPayApThen'&&
    op.then?.some(step=>step.op==='silencePrintedSelf'))&&(
    card.type!=='character'||x.phase!=='attack'||x.edge!=='start'||x.turn!=='own'||
    x.then.length!==1||x.then[0].op!=='optionalPayApThen'||
    x.then[0].then?.length!==1||x.then[0].then[0].op!=='silencePrintedSelf'))
    throw Error(card.id+' printed silence is an own attack-start AP payment');
   if(x.then.some(op=>op.op==='mayMoveSelfToFront')&&(
    card.type!=='character'||x.phase!=='attack'||x.edge!=='end'||x.turn!=='own'||
    x.then.length!==1||x.then[0].op!=='mayMoveSelfToFront'))
    throw Error(card.id+' optional front move is an own attack-end effect');
   if(x.then.some(op=>op.op==='retireSelfIfFacedownAtLeast')&&(
    card.type!=='character'||x.phase!=='start'||x.edge!=='start'||x.turn!=='own'||
    x.then.length!==1||x.then[0].op!=='retireSelfIfFacedownAtLeast'))
    throw Error(card.id+' facedown retirement is an own-start effect');
   if(x.then.some(op=>op.op==='optionalTriggerlessHandActive')&&(
    card.type!=='character'||x.phase!=='attack'||x.edge!=='end'||x.turn!=='own'||
    x.then.length!==1||x.then[0].op!=='optionalTriggerlessHandActive'))
    throw Error(card.id+' triggerless payment is an own attack-end effect');
   if(x.then.some(op=>op.op==='optionalRemoveTraitKit'||op.op==='revealFacedownUpTo')&&(
    card.type!=='character'||x.phase!=='attack'||x.edge!=='end'||x.turn!=='own'||
    x.then.length!==1))
    throw Error(card.id+' facedown reveal and trait payment are own attack-end effects');
  }
 // Only an actual character entering play can use the automatic bounce.
 // This is not a generic removal action for events/attack effects.
 for(const [timing,ops] of Object.entries(effects))
  for(const op of ops)if(op.op==='bounceOwnOtherUnderEnergy'&&
   (card.type!=='character'||timing!=='onPlay'))
   throw Error(card.id+' self-bounce is only valid on character onPlay');
 if(card.readyOnAttackCount!==undefined&&(
  card.type!=='character'||card.readyOnAttackCount!==1))
  throw Error(card.id+' invalid ready-on-attack count');
 if(card.readyOnBlockCount!==undefined&&(
  card.type!=='character'||card.readyOnBlockCount!==1))
  throw Error(card.id+' invalid ready-on-block count');
 const attackWinRecover=card.attackWinRecover??null;
 if(attackWinRecover!==null&&(
  card.type!=='character'||card.implementation!=='dsl'||
  !attackWinRecover||typeof attackWinRecover!=='object'||Array.isArray(attackWinRecover)||
  !integer(attackWinRecover.basePrintedBp,0)||attackWinRecover.basePrintedBp>50000||
  !integer(attackWinRecover.unit,1)||attackWinRecover.unit>200||
  !integer(attackWinRecover.bpPerGroup,1)||attackWinRecover.bpPerGroup>5000||
  attackWinRecover.bpPerGroup%500!==0||
  typeof attackWinRecover.excludeName!=='string'||!attackWinRecover.excludeName.trim()||
  attackWinRecover.excludeName.length>80||
  Object.keys(attackWinRecover).length!==4||
  Object.keys(attackWinRecover).some(k=>!['basePrintedBp','unit','bpPerGroup','excludeName'].includes(k))
 ))throw Error(card.id+' invalid generic printed attacking-victory recovery');
 const attackWinDraw=card.attackWinDraw??null;
 if(attackWinDraw!==null){
  const named=attackWinDraw.count===1&&
   attackWinDraw.condition?.kind==='ownDistinctPrintedColorNames'&&
   attackWinDraw.sides===undefined&&
   Object.keys(attackWinDraw).length===2&&
   Object.keys(attackWinDraw).every(k=>['count','condition'].includes(k));
  const moved=attackWinDraw.count===1&&attackWinDraw.sides==='either'&&
   attackWinDraw.condition?.kind==='selfMovedThisTurn'&&
   Object.keys(attackWinDraw).length===3&&
   Object.keys(attackWinDraw).every(k=>['count','sides','condition'].includes(k));
  // Optional draw uses the field-and-outside trait-name count. The older
  // two shapes stay mandatory and do not gain optional.
  const kinds=attackWinDraw.count===1&&attackWinDraw.optional===true&&
   attackWinDraw.sides===undefined&&
   attackWinDraw.condition?.kind==='ownDistinctTraitNames'&&
   Object.keys(attackWinDraw).length===3&&
   Object.keys(attackWinDraw).every(k=>['count','optional','condition'].includes(k));
  const gated=attackWinDraw.count===1&&attackWinDraw.optional===true&&
   attackWinDraw.sides===undefined&&
   (attackWinDraw.condition?.logic==='all'||attackWinDraw.condition?.logic==='any'||
    attackWinDraw.condition?.kind==='ownFieldHasAllNames')&&
   Object.keys(attackWinDraw).length===3&&
   Object.keys(attackWinDraw).every(k=>['count','optional','condition'].includes(k));
  const plain=attackWinDraw.count===1&&Object.keys(attackWinDraw).length===1&&
   Object.keys(attackWinDraw).every(k=>k==='count');
  if(card.type!=='character'||card.implementation!=='dsl'||
   !attackWinDraw||typeof attackWinDraw!=='object'||Array.isArray(attackWinDraw)||
   !(named||moved||kinds||gated||plain))
   throw Error(card.id+' invalid attacking-victory distinct-name draw');
 }
 if(attackWinDraw?.condition)assertLiveCondition(attackWinDraw.condition,card.id+'.attackWinDraw');
 const attackWinHandRest=card.attackWinHandRest??null;
 if(attackWinHandRest!==null&&(
  card.type!=='character'||card.implementation!=='dsl'||
  attackWinHandRest.minBp!==5000||attackWinHandRest.restBp!==3000||
  Object.keys(attackWinHandRest).length!==2||
  Object.keys(attackWinHandRest).some(k=>!['minBp','restBp'].includes(k))))
  throw Error(card.id+' invalid attack-win hand rest');
 const frontMustAttackIfName=card.frontMustAttackIfName??null;
 if(frontMustAttackIfName!==null&&(
  card.type!=='character'||card.implementation!=='dsl'||
  typeof frontMustAttackIfName.name!=='string'||!frontMustAttackIfName.name.trim()||
  frontMustAttackIfName.name.length>80||Object.keys(frontMustAttackIfName).length!==1))
  throw Error(card.id+' invalid front must-attack');
 const oppEffectRetireInstead=card.oppEffectRetireInstead??null;
 if(oppEffectRetireInstead!==null&&(
  card.type!=='character'||card.implementation!=='dsl'||
  oppEffectRetireInstead.trait!=='寄生昆虫'||oppEffectRetireInstead.line!=='front'||
  oppEffectRetireInstead.turn!=='opponent'||oppEffectRetireInstead.oncePerTurn!==true||
  Object.keys(oppEffectRetireInstead).length!==4||
  Object.keys(oppEffectRetireInstead).some(k=>!['trait','line','turn','oncePerTurn'].includes(k))))
  throw Error(card.id+' invalid opponent-effect retire replacement');
 const attackEndRestPrintedBp=card.attackEndRestPrintedBp??null;
 if(attackEndRestPrintedBp!==null&&(
  card.type!=='character'||!integer(attackEndRestPrintedBp,500)||
  attackEndRestPrintedBp>50000||attackEndRestPrintedBp%500!==0))
  throw Error(card.id+' invalid attack-end printed-BP rest');
 if(card.attackWinActiveOnce!==undefined&&(
  card.type!=='character'||implemented!=='dsl'||card.attackWinActiveOnce!=='name'))
  throw Error(card.id+' invalid attack-win active once');
 if(card.conditionalImpactBpAtLeast!==undefined&&(
  card.type!=='character'||card.implementation!=='dsl'||
  !integer(card.conditionalImpactBpAtLeast,1)||card.conditionalImpactBpAtLeast>50000||
  card.printedImpact!==undefined||card.raidImpact!==undefined||card.conditionalUnderFaceDown
 ))throw Error(card.id+' invalid live-current-BP IMPACT threshold');
 const fieldTraitEnergyDiscount=card.fieldTraitEnergyDiscount??null;
 if(fieldTraitEnergyDiscount!==null&&(
  card.type!=='character'||card.implementation!=='dsl'||
  typeof fieldTraitEnergyDiscount.trait!=='string'||!fieldTraitEnergyDiscount.trait.trim()||
  fieldTraitEnergyDiscount.trait.length>80||fieldTraitEnergyDiscount.per!==1||
  Object.keys(fieldTraitEnergyDiscount).length!==2||
  Object.keys(fieldTraitEnergyDiscount).some(k=>!['trait','per'].includes(k))))
  throw Error(card.id+' invalid off-field trait energy discount');
 const energyAttackSwap=card.energyAttackSwap??null;
 if(energyAttackSwap!==null&&(
  card.type!=='character'||card.implementation!=='dsl'||
  typeof energyAttackSwap.trait!=='string'||!energyAttackSwap.trait.trim()||
  energyAttackSwap.trait.length>80||Object.keys(energyAttackSwap).length!==1))
  throw Error(card.id+' invalid energy-line attack-end trait swap');
 const frontRetireHandGrant=card.frontRetireHandGrant??null;
 if(frontRetireHandGrant!==null&&(
  card.type!=='character'||card.implementation!=='dsl'||
  frontRetireHandGrant.line!=='front'||
  typeof frontRetireHandGrant.retiredTrait!=='string'||!frontRetireHandGrant.retiredTrait.trim()||
  frontRetireHandGrant.retiredTrait.length>80||
  typeof frontRetireHandGrant.retiredLacks!=='string'||!frontRetireHandGrant.retiredLacks.trim()||
  frontRetireHandGrant.retiredLacks.length>80||
  typeof frontRetireHandGrant.grantTrait!=='string'||!frontRetireHandGrant.grantTrait.trim()||
  frontRetireHandGrant.grantTrait.length>80||
  Object.keys(frontRetireHandGrant).length!==4||
  Object.keys(frontRetireHandGrant).some(k=>!['line','retiredTrait','retiredLacks','grantTrait'].includes(k))))
  throw Error(card.id+' invalid front retirement hand grant');
 const attackEndSwap=card.attackEndSwap??null;
 if(attackEndSwap!==null&&(
  card.type!=='character'||typeof attackEndSwap!=='object'||Array.isArray(attackEndSwap)||
  attackEndSwap.color!=='green'||
  JSON.stringify(attackEndSwap.types)!==JSON.stringify(['event','field'])||
  attackEndSwap.minDistinctNames!==4||Object.keys(attackEndSwap).length!==3))
  throw Error(card.id+' invalid source-pinned Q2337 attack-end swap');
 if(card.energyLineAttackEndSwap!==undefined&&
  (card.type!=='character'||card.energyLineAttackEndSwap!==true||implemented!=='dsl'||attackEndSwap))
  throw Error(card.id+' invalid energy-line attack-end swap');
 if(card.frontAttackEndNamedSwap!==undefined&&
  (card.type!=='character'||typeof card.frontAttackEndNamedSwap!=='string'||
   !card.frontAttackEndNamedSwap.trim()||card.frontAttackEndNamedSwap.length>80||
   implemented!=='dsl'))
  throw Error(card.id+' invalid front attack-end named swap');
 if(card.attackWinLookBuff!==undefined&&(
  card.type!=='character'||implemented!=='dsl'||
  card.attackWinLookBuff?.count!==2||card.attackWinLookBuff?.bp!==1000||
  Object.keys(card.attackWinLookBuff).length!==2||
  Object.keys(card.attackWinLookBuff).some(k=>!['count','bp'].includes(k))))
  throw Error(card.id+' invalid battle-win look and buff');
 const blockBpRestriction=card.blockBpRestriction??null;
 if(blockBpRestriction!==null){
  if(card.type!=='character'||card.implementation!=='dsl'||
   !blockBpRestriction||typeof blockBpRestriction!=='object'||
   Array.isArray(blockBpRestriction)||
   !['atLeast','atMost'].includes(blockBpRestriction.relation)||
   !integer(blockBpRestriction.bp,1)||blockBpRestriction.bp>50000||
   Object.keys(blockBpRestriction).length!==3||
   Object.keys(blockBpRestriction).some(k=>!['relation','bp','condition'].includes(k))||
   !(blockBpRestriction.condition===null||
    ['ownOutsideNamedCountAtLeast','outsideCount','ownHandCountAtLeast','ownDistinctTraitNames','ownFrontPrintedEnergies','nonMovePhaseLineMove'].includes(blockBpRestriction.condition?.kind)))
   throw Error(card.id+' invalid printed blocker BP restriction');
  if(blockBpRestriction.condition)
   assertLiveCondition(blockBpRestriction.condition,card.id+'.blockBpRestriction');
 }
 if(card.unblockedRestFront!==undefined&&(
  card.unblockedRestFront!==true||card.type!=='character'||card.implementation!=='dsl'))
  throw Error(card.id+' invalid unblocked front rest');
 const attackAid=card.attackAid??null;
 if(attackAid!==null){
  if(card.type!=='character'||card.implementation!=='dsl'||
   typeof attackAid.trait!=='string'||!attackAid.trait.trim()||attackAid.trait.length>80||
   !integer(attackAid.maxPrintedBp,0)||attackAid.maxPrintedBp>50000||
   !Array.isArray(attackAid.options)||attackAid.options.length!==2||
   Object.keys(attackAid).length!==3||
   Object.keys(attackAid).some(k=>!['trait','maxPrintedBp','options'].includes(k)))
   throw Error(card.id+' invalid attack aid');
  const ids=new Set();
  for(const o of attackAid.options){
   const needsBp=o?.grant==='blockAtLeast'||o?.grant==='bp';
   if(!o||typeof o!=='object'||Array.isArray(o)||
    typeof o.id!=='string'||!(/^[a-zA-Z][a-zA-Z0-9]{0,32}$/).test(o.id)||ids.has(o.id)||
    typeof o.label!=='string'||!o.label.trim()||o.label.length>64||
    !['blockAtLeast','oppChoiceImmune','bp','drawDiscard'].includes(o.grant)||
    (needsBp&&(!integer(o.bp,1)||o.bp>5000))||
    (!needsBp&&o.bp!==undefined)||
    Object.keys(o).length!==(needsBp?4:3)||
    Object.keys(o).some(k=>!['id','label','grant','bp'].includes(k)))
    throw Error(card.id+' invalid attack aid option');
   ids.add(o.id);
  }
 }
 // Printed hand-only required energy discount, never a free cost bypass
 // when any owned FRONT/ENERGY field object exists.
 const outsideEventHandEnergyDiscount=card.outsideEventHandEnergyDiscount??null;
 if(outsideEventHandEnergyDiscount!==null&&(
  !['event','character'].includes(card.type)||card.implementation!=='dsl'||
  !integer(outsideEventHandEnergyDiscount.min,1)||outsideEventHandEnergyDiscount.min>20||
  !integer(outsideEventHandEnergyDiscount.amount,1)||
  outsideEventHandEnergyDiscount.amount>card.energy||
  outsideEventHandEnergyDiscount.amount>5||
  Object.keys(outsideEventHandEnergyDiscount).length!==2||
  Object.keys(outsideEventHandEnergyDiscount).some(k=>!['min','amount'].includes(k))))
  throw Error(card.id+' invalid outside-event hand energy discount');
 validateSharedPrintMoreCard(card);
 validateSharedPrintNextCard(card);
 validateSharedPrintLastCard(card);
 validateSharedPrintVol2Card(card);
 validateMcrFinishCard(card);
 validateGimFinishCard(card);
 validateGim2Card(card);
 validateUmaCard(card);
 const emptyOwnFieldHandEnergyDiscount=card.emptyOwnFieldHandEnergyDiscount??0;
 if(emptyOwnFieldHandEnergyDiscount!==0&&(
  card.type!=='character'||card.implementation!=='dsl'||card.raidName||
  !integer(emptyOwnFieldHandEnergyDiscount,1)||
  emptyOwnFieldHandEnergyDiscount>card.energy||
  emptyOwnFieldHandEnergyDiscount>5))
  throw Error(card.id+' invalid hand-only own-empty-field energy discount');
 const fieldReturnHandApDiscount=card.fieldReturnHandApDiscount??null;
 if(fieldReturnHandApDiscount!==null&&(
  card.type!=='character'||card.implementation!=='dsl'||
  fieldReturnHandApDiscount.amount!==1||
  fieldReturnHandApDiscount.voidIfZeroApSameName!==true||
  Object.keys(fieldReturnHandApDiscount).length!==2||
  Object.keys(fieldReturnHandApDiscount).some(k=>!['amount','voidIfZeroApSameName'].includes(k))))
  throw Error(card.id+' invalid field-return hand AP discount');
 const lifeLeave=card.lifeLeave??null;
 if(lifeLeave!==null){
  const lasting=lifeLeave.mayBp===2000&&lifeLeave.minTriggerless===undefined&&
   lifeLeave.restSelf===undefined&&lifeLeave.recoverLeft===undefined;
  const recover=lifeLeave.mayBp===undefined&&lifeLeave.minTriggerless===4&&
   lifeLeave.restSelf===true&&lifeLeave.recoverLeft===true;
  if(card.type!=='character'||card.implementation!=='dsl'||
   lifeLeave.turn!=='opponent'||lifeLeave.noTrigger!==true||lifeLeave.once!=='name'||
   !(lasting||recover)||Object.keys(lifeLeave).length!==(lasting?4:6)||
   Object.keys(lifeLeave).some(k=>!['turn','noTrigger','once','mayBp','minTriggerless','restSelf','recoverLeft'].includes(k)))
   throw Error(card.id+' invalid life-leave ability');
 }
 const outsideActivate=card.outsideActivate??null;
 if(outsideActivate!==null&&(
  card.type!=='character'||card.implementation!=='dsl'||
  outsideActivate.hand!==2||outsideActivate.ap!==1||outsideActivate.ready!==false||
  Object.keys(outsideActivate).length!==3||
  Object.keys(outsideActivate).some(k=>!['hand','ap','ready'].includes(k))))
  throw Error(card.id+' invalid outside activation');
 const oppTurnWard=card.oppTurnWard===true;
 if(card.oppTurnWard!==undefined&&(
  card.type!=='character'||card.implementation!=='dsl'||card.oppTurnWard!==true))
  throw Error(card.id+' invalid opponent-turn ward');
 const fieldLeaveThenDeploy=card.fieldLeaveThenDeploy??null;
 if(fieldLeaveThenDeploy!==null&&(
  card.type!=='character'||card.implementation!=='dsl'||
  !['yellow','red','blue','green','purple'].includes(fieldLeaveThenDeploy.color)||
  typeof fieldLeaveThenDeploy.name!=='string'||!fieldLeaveThenDeploy.name.trim()||
  !integer(fieldLeaveThenDeploy.maxEnergy,0)||fieldLeaveThenDeploy.maxEnergy>30||
  fieldLeaveThenDeploy.ready!==true||Object.keys(fieldLeaveThenDeploy).length!==4))
  throw Error(card.id+' invalid field-leave deploy');
 const getInsteadRestDeploy=card.getInsteadRestDeploy??null;
 if(getInsteadRestDeploy!==null&&(
  card.type!=='character'||card.implementation!=='dsl'||
  getInsteadRestDeploy.once!=='name'||Object.keys(getInsteadRestDeploy).length!==1))
  throw Error(card.id+' invalid GET replacement deploy');
 const triggerSwapToGet=card.triggerSwapToGet??null;
 if(triggerSwapToGet!==null&&(
  card.type!=='character'||card.implementation!=='dsl'||
  triggerSwapToGet.turn!=='opp'||triggerSwapToGet.line!=='front'||
  !Array.isArray(triggerSwapToGet.from)||triggerSwapToGet.from.length!==2||
  triggerSwapToGet.from[0]!=='draw'||triggerSwapToGet.from[1]!=='active'||
  Object.keys(triggerSwapToGet).length!==3))
  throw Error(card.id+' invalid trigger swap');
 const raidTopRetireInstead=card.raidTopRetireInstead===true;
 if(card.raidTopRetireInstead!==undefined&&(
  card.type!=='character'||card.implementation!=='dsl'||!card.raidName||
  card.raidTopRetireInstead!==true))
  throw Error(card.id+' invalid raid-top retirement replacement');
 const facedownCountGrants=card.facedownCountGrants??null;
 if(facedownCountGrants!==null){
  const grantOk=g=>g&&typeof g==='object'&&!Array.isArray(g)&&g.count===0&&g.turn==='own'&&
   integer(g.bp,500)&&g.bp<=5000&&g.bp%500===0&&integer(g.impact,1)&&g.impact<=6&&
   Object.keys(g).every(k=>['count','turn','bp','impact'].includes(k));
  if(card.type!=='character'||card.implementation!=='dsl'||
   !Array.isArray(facedownCountGrants)||facedownCountGrants.length!==1||!facedownCountGrants.every(grantOk))
   throw Error(card.id+' invalid facedown-count grants');
 }
 const facedownTriggerImmuneAt=card.facedownTriggerImmuneAt??null;
 if(facedownTriggerImmuneAt!==null&&(
  card.type!=='character'||card.implementation!=='dsl'||facedownTriggerImmuneAt!==4))
  throw Error(card.id+' invalid facedown trigger immunity');
 const outsideCountGrants=card.outsideCountGrants??null;
 if(outsideCountGrants!==null){
  const grantOk=g=>g&&typeof g==='object'&&!Array.isArray(g)&&
   integer(g.min,1)&&g.min<=50&&g.turn==='own'&&
   integer(g.bp,500)&&g.bp<=5000&&g.bp%500===0&&
   (g.attackDamage===undefined||g.attackDamage===2)&&
   (g.impact===undefined||(integer(g.impact,1)&&g.impact<=6))&&
   !(g.attackDamage&&g.impact)&&
   Object.keys(g).every(k=>['min','turn','bp','attackDamage','impact'].includes(k));
  if(card.type!=='character'||card.implementation!=='dsl'||
   !Array.isArray(outsideCountGrants)||outsideCountGrants.length<1||
   outsideCountGrants.length>3||!outsideCountGrants.every(grantOk))
   throw Error(card.id+' invalid outside-count grants');
 }
 const energyWakeNamed=card.energyWakeNamed??null;
 if(energyWakeNamed!==null&&(
  card.type!=='character'||card.implementation!=='dsl'||
  typeof energyWakeNamed.name!=='string'||!energyWakeNamed.name.trim()||
  energyWakeNamed.once!=='name'||Object.keys(energyWakeNamed).length!==2))
  throw Error(card.id+' invalid named energy wake');
 const playRequiresNameOrIncludes=card.playRequiresNameOrIncludes??null;
 if(playRequiresNameOrIncludes!==null&&(
  card.type!=='event'||card.implementation!=='dsl'||
  typeof playRequiresNameOrIncludes.name!=='string'||!playRequiresNameOrIncludes.name.trim()||
  typeof playRequiresNameOrIncludes.includes!=='string'||!playRequiresNameOrIncludes.includes.trim()||
  Object.keys(playRequiresNameOrIncludes).length!==2))
  throw Error(card.id+' invalid name-or-includes play gate');
 const handOutsideEnergyDiscount=card.handOutsideEnergyDiscount??0;
 if(handOutsideEnergyDiscount!==0&&(
  card.type!=='character'||card.implementation!=='dsl'||card.raidName||
  !integer(handOutsideEnergyDiscount,1)||
  handOutsideEnergyDiscount>card.energy||
  handOutsideEnergyDiscount>5))
  throw Error(card.id+' invalid hand or outside energy discount');
 // 「N枚につき、全ての場所で必要エナジーを減らす」. Each complete group of
 // own OUTSIDE events reduces required energy in every zone the payer asks
 // about. Printed energy, AP and generated energy stay unchanged.
 const outsideEventPairEnergyDiscount=card.outsideEventPairEnergyDiscount??null;
 if(outsideEventPairEnergyDiscount!==null&&(
  !['character','event','field'].includes(card.type)||implemented!=='dsl'||
  !integer(outsideEventPairEnergyDiscount.per,2)||
  outsideEventPairEnergyDiscount.per>20||
  !integer(outsideEventPairEnergyDiscount.amount,1)||
  outsideEventPairEnergyDiscount.amount>card.energy||
  outsideEventPairEnergyDiscount.amount>5||
  Object.keys(outsideEventPairEnergyDiscount).length!==2||
  Object.keys(outsideEventPairEnergyDiscount).some(k=>!['per','amount'].includes(k))))
  throw Error(card.id+' invalid outside-event pair energy discount');
 // Source-pinned, HAND-only required-energy modifier. The opponent's
 // publicly visible FRONT or ENERGY card color is checked at legal play time.
 // Never adjust printed energy, AP, or generated energy in the source record.
 const opponentFieldColorsHandEnergyDiscount=card.opponentFieldColorsHandEnergyDiscount??null;
 if(opponentFieldColorsHandEnergyDiscount!==null&&(
  card.type!=='character'||card.implementation!=='dsl'||card.raidName||
  emptyOwnFieldHandEnergyDiscount!==0||
  !Array.isArray(opponentFieldColorsHandEnergyDiscount.colors)||
  opponentFieldColorsHandEnergyDiscount.colors.length!==2||
  new Set(opponentFieldColorsHandEnergyDiscount.colors).size!==2||
  opponentFieldColorsHandEnergyDiscount.colors.some(c=>
   !['red','blue','yellow','green','purple'].includes(c)||c===card.color)||
  opponentFieldColorsHandEnergyDiscount.amount!==1||
  card.energy<1||
  Object.keys(opponentFieldColorsHandEnergyDiscount).length!==2||
  Object.keys(opponentFieldColorsHandEnergyDiscount).some(k=>!['colors','amount'].includes(k))))
  throw Error(card.id+' invalid hand-only opponent-field-color required-energy discount');
 const selectionHandDiscardTax=card.selectionHandDiscardTax??null;
 if(selectionHandDiscardTax!==null){
  if(card.type!=='character')throw Error(card.id+' tax needs CHARACTER source');
  validateSelectionHandTaxProfile(selectionHandDiscardTax);
 }
 if(card.alsoEvent!==undefined&&(card.alsoEvent!==true||card.type!=='character'))
  throw Error(card.id+' also-event identity stays on a character');
 const playLifeAtMost=card.playLifeAtMost??null;
 if(playLifeAtMost!==null&&(
  card.type!=='character'||implemented!=='dsl'||
  !integer(playLifeAtMost,0)||playLifeAtMost>20))
  throw Error(card.id+' invalid life total use limit');
 const frontStrips=card.frontStripsOppAbilities;
 if(frontStrips!==undefined&&(
  card.type!=='character'||implemented!=='dsl'||!Array.isArray(frontStrips)||
  frontStrips.length<1||frontStrips.length>7||new Set(frontStrips).size!==frontStrips.length||
  frontStrips.some(x=>!['step','sniper','doubleAttack','doubleBlock','impact','damage','impactNull'].includes(x))))
  throw Error(card.id+' invalid opposing ability strip');
 const gatedHandDiscount=card.gatedHandDiscount??null;
 if(gatedHandDiscount!==null&&(
  card.type!=='character'||implemented!=='dsl'||
  !integer(gatedHandDiscount.ownFrontAtMost,0)||gatedHandDiscount.ownFrontAtMost>4||
  !integer(gatedHandDiscount.oppFrontAtLeast,1)||gatedHandDiscount.oppFrontAtLeast>4||
  !integer(gatedHandDiscount.energy,1)||gatedHandDiscount.energy>card.energy||
  !integer(gatedHandDiscount.ap,1)||gatedHandDiscount.ap>card.ap||
  Object.keys(gatedHandDiscount).length!==4||
  Object.keys(gatedHandDiscount).some(k=>!['ownFrontAtMost','oppFrontAtLeast','energy','ap'].includes(k))))
  throw Error(card.id+' invalid front-count hand discount');
 // 手札にあるこのカードの必要エナジーだけを減らす. AP and a life-area
 // play stay at the printed number. The count is the opponent's front.
 const oppFrontHandEnergy=card.oppFrontHandEnergy??null;
 if(oppFrontHandEnergy!==null&&(
  card.type!=='character'||implemented!=='dsl'||
  !integer(oppFrontHandEnergy.min,1)||oppFrontHandEnergy.min>4||
  !integer(oppFrontHandEnergy.amount,1)||oppFrontHandEnergy.amount>card.energy||
  Object.keys(oppFrontHandEnergy).length!==2||
  Object.keys(oppFrontHandEnergy).some(k=>!['min','amount'].includes(k))))
  throw Error(card.id+' invalid opponent-front hand energy discount');
 if(card.oppAttackReadyBp!==undefined&&(
  card.type!=='character'||implemented!=='dsl'||
  !integer(card.oppAttackReadyBp,-5000)||card.oppAttackReadyBp>-500||
  card.oppAttackReadyBp%500!==0))
  throw Error(card.id+' invalid opponent-attack ready BP');
 if(card.doubleAttackIfMovedThisTurn!==undefined&&(
  card.type!=='character'||implemented!=='dsl'||card.doubleAttackIfMovedThisTurn!==true))
  throw Error(card.id+' invalid moved double attack');
 const handPlayBannedWhileOtherTrait=card.handPlayBannedWhileOtherTrait??null;
 if(handPlayBannedWhileOtherTrait!==null&&(
  card.type!=='character'||implemented!=='dsl'||
  typeof handPlayBannedWhileOtherTrait.trait!=='string'||
  !handPlayBannedWhileOtherTrait.trait.trim()||handPlayBannedWhileOtherTrait.trait.length>80||
  typeof handPlayBannedWhileOtherTrait.excludeName!=='string'||
  !handPlayBannedWhileOtherTrait.excludeName.trim()||
  handPlayBannedWhileOtherTrait.excludeName.length>80||
  Object.keys(handPlayBannedWhileOtherTrait).length!==2||
  Object.keys(handPlayBannedWhileOtherTrait).some(k=>!['trait','excludeName'].includes(k))))
  throw Error(card.id+' invalid other-trait hand entry ban');
 const distinctNameBp=card.distinctNameBp??null;
 if(distinctNameBp!==null&&(
  card.type!=='character'||implemented!=='dsl'||
  typeof distinctNameBp.trait!=='string'||!distinctNameBp.trait.trim()||
  distinctNameBp.trait.length>80||!Array.isArray(distinctNameBp.zones)||
  distinctNameBp.zones.length<1||distinctNameBp.zones.length>2||
  new Set(distinctNameBp.zones).size!==distinctNameBp.zones.length||
  distinctNameBp.zones.some(zone=>zone!=='field'&&zone!=='outside')||
  !integer(distinctNameBp.per,500)||distinctNameBp.per>5000||distinctNameBp.per%500!==0||
  !['own','opponent','any'].includes(distinctNameBp.turn)||
  Object.keys(distinctNameBp).length!==4||
  Object.keys(distinctNameBp).some(k=>!['trait','zones','per','turn'].includes(k))))
  throw Error(card.id+' invalid distinct-name BP');
 const frontOwnTurnAura=card.frontOwnTurnAura??null;
 if(frontOwnTurnAura!==null&&(
  card.type!=='character'||implemented!=='dsl'||
  !integer(frontOwnTurnAura.bp,500)||frontOwnTurnAura.bp>5000||frontOwnTurnAura.bp%500!==0||
  !integer(frontOwnTurnAura.bpWindow,500)||frontOwnTurnAura.bpWindow>5000||
  frontOwnTurnAura.bpWindow%500!==0||
  Object.keys(frontOwnTurnAura).length!==2||
  Object.keys(frontOwnTurnAura).some(k=>!['bp','bpWindow'].includes(k))))
  throw Error(card.id+' invalid own-turn front aura');
 const colorTriggerBpWindow=card.colorTriggerBpWindow??null;
 if(colorTriggerBpWindow!==null&&(
  card.type!=='character'||implemented!=='dsl'||
  !['blue','yellow','green','purple','red'].includes(colorTriggerBpWindow.color)||
  !['own','opponent','any'].includes(colorTriggerBpWindow.turn)||
  colorTriggerBpWindow.line!=='front'||
  !integer(colorTriggerBpWindow.amount,500)||colorTriggerBpWindow.amount>5000||
  colorTriggerBpWindow.amount%500!==0||
  Object.keys(colorTriggerBpWindow).length!==4||
  Object.keys(colorTriggerBpWindow).some(k=>!['color','turn','line','amount'].includes(k))))
  throw Error(card.id+' invalid color-trigger BP window');
 if(card.battleLossRestBuff!==undefined&&(card.type!=='character'||implemented!=='dsl'||
  card.battleLossRestBuff?.trait!=='ファイヤーシスターズ'||card.battleLossRestBuff?.bp!==1000||
  Object.keys(card.battleLossRestBuff).length!==2))
  throw Error(card.id+' invalid battle-loss rest');
 if(card.cannotMove!==undefined&&(card.cannotMove!==true||card.type!=='character'||implemented!=='dsl'))
  throw Error(card.id+' invalid printed move ban');
 if(card.playOnNamedLine!==undefined&&(card.type!=='character'||implemented!=='dsl'||
  typeof card.playOnNamedLine?.name!=='string'||!card.playOnNamedLine.name.trim()||
  card.playOnNamedLine.name.length>80||Object.keys(card.playOnNamedLine).length!==1))
  throw Error(card.id+' invalid named-line entry');
 if(card.attackSilencesBlockTrigger!==undefined&&(
  card.type!=='character'||implemented!=='dsl'||card.attackSilencesBlockTrigger!==true))
  throw Error(card.id+' invalid attack block-trigger silence');
 if(card.battleRetireSkipsOnRetire!==undefined&&(
  card.type!=='character'||implemented!=='dsl'||card.battleRetireSkipsOnRetire!==true))
  throw Error(card.id+' invalid battle retirement silence');
 // Standalone character abilities. Restrict the serialized fields and keep
 // them out of all vanilla, field, and event definitions.
 const frontRules={};
 for(const key of ['moveFrontOnNamedRetirement','frontHandEventWardExceptName','bpPerOtherFront','ownTurnFrontNotOutnumberedBp']){
  const v=card[key];
  if(v===undefined)continue;
  const named=key==='moveFrontOnNamedRetirement'||key==='frontHandEventWardExceptName';
  if(card.type!=='character'||implemented!=='dsl'||(named?
   (typeof v!=='string'||v.trim()!==v||!v.length||v.length>80):
   (!integer(v,500)||v%500!==0||v>5000)))throw Error(card.id+' invalid '+key);
  frontRules[key]=v;
 }
 if(implemented==='vanilla'&&(Object.keys(effects).length||card.effectText||
  mainAbility||nameActive||phaseEffects.length||moveTriggers.length||moveObserver||card.enterActiveIfOpponentRest||card.enterAlwaysActive||card.forceHigherBpBlock||card.attackLoseReadyTurn||card.altMainAbility||card.attackLoseActiveOnce||card.cannotAttack||card.battleRequiresAnyName||card.blockSkipsNextActive||card.handEnergyWhileActivateMain||card.enterActiveIfName||card.facedownDoubleAttack||card.bpPerDirectFacedown||card.facedownKeywordThresholds||card.facedownMoveBanned||card.mayOutsideToDeckTop||card.outsideGroupEnergy||card.frontEnergyWhen||card.handEnergyWhileName||card.doubleAttackIfFrontNames||card.activeExtraEnergy||card.selfLineMoveGrant||card.energyEndMayFront||card.lineDirectionGrant||card.unblockedByRaidedName||card.sameLineBlockPair||card.previousHandApCut||card.handOutsideByColorDraw||card.unionEnergy||card.conditionalTraitEnergy||passiveBonuses||card.impactNull||card.oppCharacterChooseImmune||card.mayReduceDamageToOne||card.raidLeaveWatch||card.attackEndMayRetire||card.battleLoseToOppDeckBottom||card.rewriteBasaraHandLoss||card.raidImpactNull||card.playMinLiveBp||card.alsoEvent||card.handBpMayWhileFront||
  card.printedImpact||card.raidImpact||card.raidImpactNull||card.printedAttackDamage||card.raidAttackDamage||card.raidBp||card.raidOwnTurnImpact||card.raidExtraDamage||card.raidOppEffectUntargetable||card.readyOnAttackCount||card.readyOnBlockCount||
card.frontGeneratesEnergy||ownOutsideRecovery||colorTriggerFieldSubstitution||card.frontForbidden||card.ownTurnBp||card.outsideAtMost||card.removedByOwnEffect||card.handEnergyPerFrontName||card.pairedMain||card.blockFloorIfNameLeft||card.energyLossSwap||card.attackEndRestStrip||card.allyBattleWin||card.handApWhileName||card.lineChangeBuff||card.frontProtectsLowBp||card.energyLineAttack||card.allZoneHandCountEnergyCut||card.previousRaidHandApCut||card.removedPayRetire||card.attackWinDiscardIfEnergy||card.raidOwnTurnBp||card.opponentTurnBp||nameAliases||selectionHandDiscardTax||card.otherOwnBattleWonDamageTwo||attackEndSwap||blockBpRestriction||attackWinRecover||card.conditionalImpactBpAtLeast||card.playRequiresAllNames||card.attackEndRestPrintedBp||card.facedownUnderStanding||outsideEventHandEnergyDiscount||emptyOwnFieldHandEnergyDiscount||fieldReturnHandApDiscount||lifeLeave||outsideActivate||oppTurnWard||fieldLeaveThenDeploy||getInsteadRestDeploy||triggerSwapToGet||raidTopRetireInstead||facedownCountGrants||facedownTriggerImmuneAt||outsideCountGrants||energyWakeNamed||playRequiresNameOrIncludes||handOutsideEnergyDiscount||opponentFieldColorsHandEnergyDiscount||card.mustBlock||card.bpDownImmune||card.printedHandEnergyDiscount||card.raidHandLeaveReplace||card.raidTrait||card.attackEnergyMin||card.blockEnergyMin||unblockedAttack||printedMains||card.playRequiresNameOrRaidBase||card.handUseOncePerName||card.playApCutOnChosenName||card.removeUnlessUsed||card.removedMain||card.bpPerOwnRaid||card.extraRaidHost||card.mutualPlayBan||playLifeAtMost!==null||card.handFieldEnergyAura||card.chainRaidOnly||card.chainRaidNoSameTurn||card.chainRaidUnique||card.oppEffectUntargetable||card.energyLineForbidden||card.aotHook||card.attackDeckAtMost||card.attackRequiresName||card.ownTurnImpact||card.noOwnFieldTypeHandDiscount||card.facedownUnderEnergy||card.retireCapture||card.raidAttach||card.raidWitness||card.unblockedRestFront||card.substituteOppRetire||card.allyRaidAttackEnd||card.attackEndRetireSelfThen||card.handApDiscountWhileNameIncludes||card.handApDiscountWhileFrontNameIncludes||card.outsideNameLeaveToHand||attackAid||fieldTraitEnergyDiscount||energyAttackSwap||frontRetireHandGrant||card.battleRemoveInstead||card.battleEnergyInstead||card.energyForbidden||card.raidHostAny||card.blockRaidBp||card.frontLowBpShield||card.eventTurnBlockAtMost||card.handApDiscountWhileName||card.handApDiscountWhileFrontName||card.handApDiscountWhileAllNames||card.eventHandApWhileAllNames||card.handApDiscountWhileAnyNames||card.energyLineAttackEndSwap||card.attackWinActiveOnce||card.opponentRestImmune||card.opponentBounceImmune||card.battleLoseToHand||card.oppEffectLeave||card.grantStepToOtherOwn||card.step||card.battleLossRestBuff||card.cannotMove||card.playOnNamedLine||card.ownEffectMoveOnly||card.ownEffectActiveOnly||card.attackLoseStay||card.outsideRaidReturn||outsideEventPairEnergyDiscount||card.frontRemovedUse||card.playRequiresAnyNames||card.frontNameRemoveShield||card.lifeToHandDoubleAttack||card.girlNameUnblockedDraw||card.lineShiftOutsideMove||card.frontPrintedEnergyAura||card.frontAttackEndNamedSwap||card.attackWinLookBuff||card.otherHandEnergyDiscount||card.anyLineShiftOutsideMove||card.kmrHook||card.kmr2Hook||card.csmHook||card.raidNameAlsoIncludes||card.raidOnlyEntry||card.raidNameIncludes||card.raidHostNameIncludes||card.bpGainFollow||card.ownEffectPresenceBp||card.frontStripsOppAbilities||card.gatedHandDiscount||card.oppAttackReadyBp!==undefined||card.doubleAttackIfMovedThisTurn||card.doubleAttackBpAtLeast||card.energyAttackEndDiscardSwap||card.effectRestWake||card.allColors||card.doubleAttackBpAtLeast||card.energyAttackEndDiscardSwap||card.effectRestWake||card.allColors||card.playBanOtherTrait||card.playRequiresOtherTrait||card.triggerLeaveRest||card.distinctNameHandEnergy||
  handPlayBannedWhileOtherTrait||distinctNameBp||card.whileFrontNameUnchosen||card.attackSilencesBlockTrigger||card.battleRetireSkipsOnRetire||frontOwnTurnAura||colorTriggerBpWindow))
  throw Error(card.id+' claims vanilla despite printed/declared effects');
 if(implemented==='dsl'&&!Object.keys(frontRules).length&&!Object.keys(effects).length&&!phaseEffects.length&&!moveTriggers.length&&!mainAbility&&!nameActiveOk&&!moveObserver&&!card.enterActiveIfOpponentRest&&!card.enterAlwaysActive&&!card.forceHigherBpBlock&&!card.attackLoseReadyTurn&&!card.altMainAbility&&!card.attackLoseActiveOnce&&!card.cannotAttack&&!card.battleRequiresAnyName&&!card.blockSkipsNextActive&&!card.handEnergyWhileActivateMain&&!card.enterActiveIfName&&!card.facedownDoubleAttack&&!card.bpPerDirectFacedown&&!card.facedownKeywordThresholds&&!card.facedownMoveBanned&&!card.mayOutsideToDeckTop&&!card.outsideGroupEnergy&&!card.frontEnergyWhen&&!card.handEnergyWhileName&&!card.doubleAttackIfFrontNames&&
  !card.activeExtraEnergy&&!card.selfLineMoveGrant&&!card.energyEndMayFront&&!card.lineDirectionGrant&&!card.unblockedByRaidedName&&!card.sameLineBlockPair&&!card.previousHandApCut&&!card.handOutsideByColorDraw&&!card.unionEnergy&&!card.conditionalTraitEnergy&&!passiveBonuses&&!card.impactNull&&!card.oppCharacterChooseImmune&&!card.mayReduceDamageToOne&&!card.raidLeaveWatch&&!card.attackEndMayRetire&&!card.battleLoseToOppDeckBottom&&!card.rewriteBasaraHandLoss&&!card.raidImpactNull&&!card.playMinLiveBp&&!card.alsoEvent&&!card.handBpMayWhileFront&&
  !card.printedImpact&&!card.raidImpact&&!card.raidImpactNull&&!card.printedAttackDamage&&!card.raidAttackDamage&&!card.raidBp&&!card.raidOwnTurnImpact&&!card.raidExtraDamage&&!card.raidOppEffectUntargetable&&!card.readyOnAttackCount&&!card.readyOnBlockCount&&
!card.frontGeneratesEnergy&&!ownOutsideRecovery&&!colorTriggerFieldSubstitution&&!card.frontForbidden&&!card.ownTurnBp&&!card.outsideAtMost&&!card.removedByOwnEffect&&!card.handEnergyPerFrontName&&!card.pairedMain&&!card.fieldLeaveRestNamed&&!card.blockWinRetireRecover&&!card.outsideMain&&!card.unraidedMain&&!card.blockFloorIfNameLeft&&!card.energyLossSwap&&!card.attackEndRestStrip&&!card.allyBattleWin&&!card.handApWhileName&&!card.lineChangeBuff&&!card.frontProtectsLowBp&&!card.energyLineAttack&&!card.allZoneHandCountEnergyCut&&!card.previousRaidHandApCut&&!card.removedPayRetire&&!card.attackWinDiscardIfEnergy&&!card.raidOwnTurnBp&&!card.opponentTurnBp&&!nameAliases&&!selectionHandDiscardTax&&!card.otherOwnBattleWonDamageTwo&&!attackEndSwap&&!blockBpRestriction&&!attackWinRecover&&!card.conditionalImpactBpAtLeast&&!attackWinDraw&&!emptyOwnFieldHandEnergyDiscount&&!fieldReturnHandApDiscount&&!lifeLeave&&!outsideActivate&&!oppTurnWard&&!fieldLeaveThenDeploy&&!getInsteadRestDeploy&&!triggerSwapToGet&&!raidTopRetireInstead&&!facedownCountGrants&&!facedownTriggerImmuneAt&&!outsideCountGrants&&!energyWakeNamed&&!playRequiresNameOrIncludes&&!handOutsideEnergyDiscount&&!outsideEventHandEnergyDiscount&&!card.facedownUnderStanding&&!card.attackEndRestPrintedBp&&!card.playRequiresAllNames&&!opponentFieldColorsHandEnergyDiscount&&!card.mustBlock&&!card.bpDownImmune&&!card.printedHandEnergyDiscount&&!card.raidHandLeaveReplace&&!card.raidTrait&&!card.attackEnergyMin&&!card.blockEnergyMin&&!unblockedAttack&&!printedMains&&!card.playRequiresNameOrRaidBase&&!card.handUseOncePerName&&!card.playApCutOnChosenName&&!card.removeUnlessUsed&&!card.removedMain&&!card.bpPerOwnRaid&&!card.extraRaidHost&&!card.mutualPlayBan&&playLifeAtMost===null&&!card.handFieldEnergyAura&&!card.chainRaidOnly&&!card.oppEffectUntargetable&&!card.energyLineForbidden&&!card.aotHook&&!card.attackDeckAtMost&&!card.attackRequiresName&&!card.ownTurnImpact&&!card.noOwnFieldTypeHandDiscount&&!card.facedownUnderEnergy&&!card.retireCapture&&!card.raidAttach&&!card.raidWitness&&!card.unblockedRestFront&&!card.substituteOppRetire&&!card.allyRaidAttackEnd&&!card.attackEndRetireSelfThen&&!card.handApDiscountWhileNameIncludes&&!card.handApDiscountWhileFrontNameIncludes&&!card.outsideNameLeaveToHand&&!attackAid&&!fieldTraitEnergyDiscount&&!energyAttackSwap&&!frontRetireHandGrant&&!card.battleRemoveInstead&&!card.battleEnergyInstead&&!card.energyForbidden&&!card.raidHostAny&&!card.blockRaidBp&&!card.frontLowBpShield&&!card.eventTurnBlockAtMost&&!card.handApDiscountWhileName&&!card.handApDiscountWhileFrontName&&!card.handApDiscountWhileAllNames&&!card.eventHandApWhileAllNames&&!card.handApDiscountWhileAnyNames&&!card.energyLineAttackEndSwap&&!card.attackWinActiveOnce&&!card.opponentRestImmune&&!card.opponentBounceImmune&&!card.battleLoseToHand&&!card.oppEffectLeave&&!card.grantStepToOtherOwn&&!card.step&&!card.battleLossRestBuff&&!card.cannotMove&&!card.playOnNamedLine&&!card.ownEffectMoveOnly&&!card.ownEffectActiveOnly&&!card.attackLoseStay&&!card.outsideRaidReturn&&!outsideEventPairEnergyDiscount&&!card.frontRemovedUse&&!card.playRequiresAnyNames&&!card.frontNameRemoveShield&&!card.lifeToHandDoubleAttack&&!card.girlNameUnblockedDraw&&!card.lineShiftOutsideMove&&!card.frontPrintedEnergyAura&&!card.frontAttackEndNamedSwap&&!card.attackWinLookBuff&&!card.otherHandEnergyDiscount&&!card.anyLineShiftOutsideMove&&!card.kmrHook&&!card.kmr2Hook&&!card.csmHook&&!card.raidNameAlsoIncludes&&!card.raidOnlyEntry&&!card.raidNameIncludes&&!card.raidHostNameIncludes&&!card.bpGainFollow&&!card.ownEffectPresenceBp&&!frontStrips&&!gatedHandDiscount&&card.oppAttackReadyBp===undefined&&!card.doubleAttackIfMovedThisTurn&&!card.doubleAttackBpAtLeast&&!card.energyAttackEndDiscardSwap&&!card.effectRestWake&&!card.allColors&&!card.doubleAttackBpAtLeast&&!card.energyAttackEndDiscardSwap&&!card.effectRestWake&&!card.allColors&&!card.playBanOtherTrait&&!card.playRequiresOtherTrait&&!card.triggerLeaveRest&&!card.distinctNameHandEnergy&&
  !handPlayBannedWhileOtherTrait&&!distinctNameBp&&!card.whileFrontNameUnchosen&&!card.attackSilencesBlockTrigger&&!card.battleRetireSkipsOnRetire&&!frontOwnTurnAura&&!colorTriggerBpWindow&&!card.namedLineEnterShift&&!card.effectLeaveRestDeploy&&!card.attackEndBottom&&!card.battleLeaveRecover&&!card.bounceImmuneWhen&&!card.watchUnblocked&&!card.watchWinDraw&&!card.effectWakeChoose)
  throw Error(card.id+' declares dsl without effects');
 for(const [name,program] of Object.entries(effects)){
  if(program.some(x=>x.op==='retireSourceOnPhaseEnd'||x.op==='retireSelfAtOwnStart'||x.op==='stripSelfRaidTopAtOwnStart'))throw Error(card.id+' invalid phase-only self retirement');
  if(!V2_EFFECT_TIMINGS.includes(name))throw Error(card.id+' timing '+name+' unsupported');
  verifyProgram(program,card.id+'.'+name);
  assertSharedPrintPlacement(card,name,program);
  assertSharedPrintNextPlacement(card,name,program);
  assertSharedPrintLastPlacement(card,name,program);
  if(name==='onRaid'&&!card.raidName)throw Error(card.id+' has Raid-only effects but no Raid target');
  if(name==='onBlock'&&card.type!=='character')throw Error(card.id+' block trigger is a character effect');
  if(name==='onAttackBlocked'&&card.type!=='character')throw Error(card.id+' blocked-attack trigger is a character effect');
  if(program.some(e=>e.op==='payHandOutsideIfFrontOpen')&&name!=='onAttack'&&name!=='onBlock')
   throw Error(card.id+' front-open hand payment is an attack or block effect');
  if(program.some(e=>e.op==='returnOtherActiveThenHandActive')&&
   (name!=='onPlay'||card.type!=='character'))
   throw Error(card.id+' active return then hand entry requires character onPlay');
  if(name==='onRaided'&&card.type!=='character')throw Error(card.id+' Raid-base trigger must be a character');
  if(program.some(e=>e.op==='grantFrontEnergyOwnOtherFrontTrait'||
   (e.op==='chooseOne'&&e.options.some(o=>o.then.some(x=>x.op==='grantFrontEnergyOwnOtherFrontTrait'))))&&
   name!=='onPlay')
   throw Error(card.id+' FRONT energy grant requires a printed onPlay effect');
  // Events resolve from outside after normal AP payment. Their own physical
  // UID is not a FRONT target; share the same independent target permission.
  // No grant from unrelated timings, Raid bases, or nonprinted programs.
  if(program.some(e=>e.op==='grantOwnFrontChoiceProtection')&&name!=='onPlay')
   throw Error(card.id+' protected FRONT selection must resolve onPlay');
  if(program.some(e=>e.op==='grantNamedFieldProtection'))
   throw Error(card.id+' named field protection resolves from a moved-card trigger');
  if(program.some(e=>e.op==='grantSelectionApTaxOwnOtherTrait')&&
   (name!=='onPlay'||card.type!=='character'))
   throw Error(card.id+' targeting AP tax grant requires character onPlay');
  if(name!=='onPlay'&&program.some(e=>e.op==='forbidAttackOppFrontOne'))
   throw Error(card.id+' attack prohibition may be granted only onPlay');
  if(name!=='onRaided'&&program.some(e=>e.op==='drawIfRaidUnderFacedown'))
  if(program.some(e=>e.op==='grantOtherImpactThisTurn')&&
   (name!=='onPlay'||card.type!=='character'))
   throw Error(card.id+' other-character impact grant requires character onPlay');
  if(program.some(e=>e.op==='optionalOwnLifeToHandThenDraw')&&
   (name!=='onPlay'||!['character','event'].includes(card.type)))
   throw Error(card.id+' optional life-to-hand draw requires character or event onPlay');
  if(name!=='onPlay'&&program.some(e=>e.op==='forbidAttackOppFrontOne'||
   e.op==='grantPrintedLock'||e.op==='drawRemoveIfName'))
   throw Error(card.id+' printed lock may be granted only onPlay');
  if(program.some(e=>e.op==='grantOtherRequiredEnergyThisTurn'))
   throw Error(card.id+' required-energy grant is only a main ability');
  if(program.some(e=>e.op==='activeOtherTrait'))
   throw Error(card.id+' other-trait ACTIVE is only a main ability');
  if(name!=='onRaided'&&program.some(e=>['buffOwnTrait','drawIfRaidUnderFacedown'].includes(e.op)))
   throw Error(card.id+' Raid-base effects require onRaided timing');
  // BLC-1-078 attacks and chooses one own field card with the printed trait.
  // The same optional trait choice remains legal on a Raid base.
  if(program.some(e=>e.op==='buffOwnTrait')&&name!=='onRaided'&&name!=='onAttack')
   throw Error(card.id+' trait BP choice must require onRaided timing or onAttack');
  if(name==='onAttack'&&program.some(e=>e.op==='buffOwnTrait')&&
   (card.type!=='character'||program.length!==1))
   throw Error(card.id+' onAttack trait BP is one character choice');
  if(name==='onRaided'&&program.some(e=>!['buffOwnTrait','drawIfRaidUnderFacedown','raidedOptionalBpDown','chooseOne','drawIfAllOwnFieldNamed','draw','drawIfOutsideEventTriggers','replayOnPlay','raidedEnergyReveal','raidedFacedownDraw','mayShiftOwnOnRaided','mmm2','kjn','csm'].includes(e.op)))
   throw Error(card.id+' unsupported Raid-base timing effect');
  if(name==='onRaided'&&program.some(e=>e.op==='draw'&&(e.count!==1||e.entry!==undefined)))
   throw Error(card.id+' Raid-base draw is exactly one card');
  if(program.some(e=>e.op==='drawIfOutsideEventTriggers')&&name!=='onPlay'&&name!=='onRaided')
   throw Error(card.id+' outside-trigger draw is an onPlay or onRaided effect');
  if(program.some(e=>e.op==='drawIfOutsideEventTriggers'&&e.excludeSource===true)&&
   (name!=='onPlay'||card.type!=='event'))
   throw Error(card.id+' other-event trigger draw excludes the resolving event');
  if(program.some(e=>e.op==='outsideTriggerDrawBranch')&&
   (name!=='onPlay'||card.type!=='character'))
   throw Error(card.id+' outside-trigger branch is a character onPlay effect');
  if(program.some(e=>e.op==='retireOppFrontByOutsideTriggers'||e.op==='grantSelfImpactIfOutsideTriggers')&&
   (name!=='onPlay'||card.type!=='character'))
   throw Error(card.id+' trigger-kind retirement is a character onPlay effect');
  if(program.some(e=>e.op==='mayRemoveNamedZones')&&(name!=='onPlay'||card.type!=='event'))
   throw Error(card.id+' named zone removal is an event onPlay effect');
  if(program.some(e=>e.op==='retireOwnOtherCardThen')&&(name!=='onPlay'||card.type!=='character'))
   throw Error(card.id+' other-card retirement is a character onPlay effect');
  if(program.some(e=>e.op==='moveOppFrontIfEvent'))
   throw Error(card.id+' opponent energy move is only the follow-up of retiring another own card');
  if(name!=='onRaided'&&program.some(e=>e.op==='drawIfAllOwnFieldNamed'))
   throw Error(card.id+' all-named field draw is an onRaided effect');
  if(name!=='onPlay'&&program.some(e=>e.op==='discardOppHand'))
   throw Error(card.id+' opponent hand discard is only an onPlay effect');
  if(name!=='onPlay'&&program.some(e=>e.op==='discardOppHandIfFewer'))
   throw Error(card.id+' fewer-hand opponent discard is only an onPlay effect');
  if(program.some(e=>e.op==='frontOppTriggerDrawDiscard'))
   throw Error(card.id+' front trigger draw is only an attack-end effect');
  if(program.some(e=>e.op==='drawIfOwnTraitCount')&&
   (name!=='onPlay'||!['character','event'].includes(card.type)))
   throw Error(card.id+' trait-count draw is a character or event onPlay effect');
  if(program.some(e=>e.op==='retireOppFrontHandTraitScale'||e.op==='buffOwnFrontImpactIfName'||
   e.op==='grantFrontTraitImpactPlus')&&(name!=='onPlay'||card.type!=='event'))
   throw Error(card.id+' scaled retirement and front impact are event onPlay effects');
  if(program.some(e=>e.op==='drawDiscardIfOwnNames')&&
   (name!=='onAttack'||card.type!=='character'))
   throw Error(card.id+' named attack draw is a character onAttack effect');
  if(program.some(e=>e.op==='recoverAp'&&e.whenName!==undefined)&&
   (name!=='onPlay'||card.type!=='event'))
   throw Error(card.id+' named AP recovery is an event onPlay effect');
  if(program.some(e=>['drawIfOppRestCharacter','drawIfOppCharacterBpAtLeast','drawIfOwnNameAndHandFewer'].includes(e.op))&&
   (card.type!=='character'||name!=='onPlay'))
   throw Error(card.id+' opponent-board draw and named ACTIVE are character onPlay effects');
  if(program.some(e=>e.op==='activeOwnNamed'&&!(
   (card.type==='character'&&name==='onPlay')||
   (card.type==='event'&&name==='onPlay'&&e.line==='front'))))
   throw Error(card.id+' named ACTIVE is a character onPlay or a front event onPlay');
  if(program.some(e=>e.op==='drawIfOppFrontBelowPrinted')&&
   (card.type!=='character'||name!=='onAttack'))
   throw Error(card.id+' printed-BP front draw is a character onAttack effect');
  if(program.some(e=>e.op==='drawDiscardIfEveryOwnCharacterNamed')&&
   (card.type!=='character'||name!=='onAttack'))
   throw Error(card.id+' all-Rem draw is a character onAttack effect');
  if(program.some(e=>e.op==='activeSelfIf')&&
   (card.type!=='character'||name!=='onPlay'))
   throw Error(card.id+' conditional ACTIVE is only a character onPlay effect');
  if(program.some(e=>e.op==='draw'&&e.entry!==undefined)&&
   (card.type!=='character'||name!=='onPlay'))
   throw Error(card.id+' own-effect draw gate is only a character onPlay effect');
  if(program.some(e=>e.op==='drawIfOwnName'&&e.names)&&
   (card.type!=='character'||name!=='onPlay'))
   throw Error(card.id+' named-union draw is a character onPlay effect');
  if(program.some(e=>e.op==='drawIfOwnEventUsed')&&
   (card.type!=='character'||!['onPlay','onAttack'].includes(name)))
   throw Error(card.id+' event-used draw is a character onPlay or onAttack effect');
  if(program.some(e=>e.op==='drawIfOwnTraitUsed')&&
   (card.type!=='character'||name!=='onPlay'))
   throw Error(card.id+' trait-used draw is a character onPlay effect');
  if(program.some(e=>e.op==='grantOwnBlockAtMost'&&!(
   card.type==='event'&&name==='onPlay'&&e.optional===false||
   card.type==='character'&&e.optional===true&&(name==='onPlay'||
    (name==='onAttack'&&typeof e.nameIncludes==='string')))))
   throw Error(card.id+' own blocker floor is a character onPlay effect');
  if(program.some(e=>e.op==='grantOwnTraitBlockAtLeast')&&
   (card.type!=='character'||name!=='onPlay'))
   throw Error(card.id+' trait blocker ceiling is a character onPlay effect');
  if(program.some(e=>e.op==='drawDiscardIfOwnName')&&
   (card.type!=='event'||name!=='onPlay'))
   throw Error(card.id+' named extra draw/discard is an event onPlay effect');
  if(program.some(e=>e.op==='recoverAp'&&e.require!==undefined)&&
   (card.type!=='character'||name!=='onPlay'))
   throw Error(card.id+' event-used AP recovery is a character onPlay effect');
  if(program.some(e=>e.op==='buffEitherOther')&&
   (card.type!=='character'||name!=='onPlay'))
   throw Error(card.id+' either-field BP choice is a character onPlay effect');
  if(program.some(e=>['optionalHandOutsideActiveIf','takeTopHandRestOutside','revealHandBottomOutsideCharacter'].includes(e.op))&&
   (card.type!=='character'||name!=='onPlay'))
   throw Error(card.id+' hand active, top take and bottom reveal are character onPlay effects');
  if(program.some(e=>e.op==='buffNamedImpactDuration')&&
   (card.type!=='event'||name!=='onPlay'))
   throw Error(card.id+' named impact duration is an event onPlay effect');
  if(program.some(e=>['impactIfEveryOwnTraitless','deployOutsidePrintedActive','bounceThenAffordableSubaru','grantBounceInstead'].includes(e.op))&&
   (card.type!=='character'||name!=='onPlay'))
   throw Error(card.id+' traitless impact, Subaru entry and bounce-instead are character onPlay effects');
  if(program.some(e=>e.op==='removeOppFieldOne')&&
   (card.type!=='event'||name!=='onPlay'||program.length!==1))
   throw Error(card.id+' opponent field removal is a lone event onPlay effect');
  if(program.some(e=>e.op==='handOutsideReenterFaceDown')&&
   (name!=='onRetire'||card.type!=='character'||program.length!==1))
   throw Error(card.id+' facedown reenter is a character onRetire effect');
  if(program.some(e=>e.op==='buffEitherField'))
   throw Error(card.id+' either-field buff including self is a front main ability');
  if(program.some(e=>e.op==='returnPrintedActiveBuff')&&
   (card.type!=='character'||name!=='onPlay'))
   throw Error(card.id+' printed return then active is a character onPlay effect');
  if(program.some(e=>e.op==='removeNamedOutsideActive')&&
   (card.type!=='character'||name!=='onPlay'))
   throw Error(card.id+' named outside removal is a character onPlay effect');
  if(program.some(e=>e.op==='payHandOrRestForNamed')&&
   (card.type!=='character'||name!=='onPlay'))
   throw Error(card.id+' hand-or-rest named recovery is a character onPlay effect');
  if(program.some(e=>e.op==='handTopBuffSelf'))
   throw Error(card.id+' hand-to-top buff is a front main ability');
  if(program.some(e=>e.op==='optionalRestFrontRecoverAp')&&
   (card.type!=='event'||name!=='onPlay'))
   throw Error(card.id+' optional front rest is an event onPlay effect');
  if(program.some(e=>e.op==='drawHandTop'))
   throw Error(card.id+' draw then hand-to-top is a field main ability');
  if(program.some(e=>e.op==='optionalDiscardActiveSelf')&&
   (card.type!=='field'||name!=='onPlay'))
   throw Error(card.id+' optional discard active is a field onPlay effect');
  if(program.some(e=>e.op==='mayDiscardActiveIfOutsideFields')&&
   (card.type!=='character'||name!=='onAttack'))
   throw Error(card.id+' outside-field discard active is a character onAttack effect');
  if(program.some(e=>e.op==='retireOppFrontTiered')&&
   (card.type!=='event'||name!=='onPlay'))
   throw Error(card.id+' tiered front retirement is an event onPlay effect');
  if(program.some(e=>e.op==='buffNamedImpactDraw')&&
   (card.type!=='event'||name!=='onPlay'))
   throw Error(card.id+' named impact draw is an event onPlay effect');
  if(program.some(e=>e.op==='searchTopTraitOrEventAp')&&
   (card.type!=='event'||name!=='onPlay'))
   throw Error(card.id+' trait or event search is an event onPlay effect');
  if(program.some(e=>e.op==='discountNextNamedHandEnergy'))
   throw Error(card.id+' next named hand energy is a front main ability');
  if(program.some(e=>e.op==='restOwnActiveFrontDraw'))
   throw Error(card.id+' active front rest draw is a front main ability');
  if(program.some(e=>e.op==='deployOwnRaidBaseRest')&&name!=='onRetire')
   throw Error(card.id+' raid-base rest entry is a character onRetire effect');
  if(program.some(e=>e.op==='bounceOrRetireOppByFieldTrait')&&
   (card.type!=='event'||name!=='onPlay'||program.length!==1))
   throw Error(card.id+' field-trait bounce is a lone event onPlay effect');
  if(program.some(e=>e.op==='optionalHandTraitOutsideThenActive')&&
   (card.type!=='character'||name!=='onPlay'||program.length!==1))
   throw Error(card.id+' hand-trait outside active is a lone character onPlay effect');
  if(program.some(e=>e.op==='optionalHandOutsideThenRaidBase')&&
   (card.type!=='character'||name!=='onAttack'||program.length!==1))
   throw Error(card.id+' raid-base hand payment is a lone character onAttack effect');
  if(program.some(e=>e.op==='lookTopScript'&&e.afterEntered==='discardActive'))
   throw Error(card.id+' discard after entry belongs on the bottom-then look');
  if(program.some(e=>e.op==='bottomOwnCharacterThen'&&
   e.then?.[0]?.afterEntered==='discardActive')&&
   (card.type!=='character'||name!=='onAttack'||program.length!==1))
   throw Error(card.id+' discard after entry is a lone character onAttack look');
  if(program.some(e=>e.op==='restOrRetireFrontAtMost'||e.op==='peekTopOneIfFieldNames')&&
   (card.type!=='event'||name!=='onPlay'))
   throw Error(card.id+' rest-or-retire and named top peek are event onPlay effects');
  if(program.some(e=>e.op==='restSkipOrMayRetire'||e.op==='retireNamedThenDraw')&&
   (card.type!=='event'||name!=='onPlay'))
   throw Error(card.id+' rest-skip and named retirement are event onPlay effects');
  if(program.some(e=>e.op==='retireOppFrontAtLeastBp'&&e.optional===true))
   throw Error(card.id+' optional minimum front retirement is only a paid follow-up');
  if(program.some(e=>e.op==='retireOppFrontAtLeastBp')&&
   (card.type!=='event'||name!=='onPlay'))
   throw Error(card.id+' minimum front retirement is an event onPlay effect');
  if(program.some(e=>e.op==='retireOppFrontAtMostBp'||e.op==='grantHandCharacterBpMay')&&
   (card.type!=='event'||name!=='onPlay'))
   throw Error(card.id+' maximum front retirement is an event onPlay effect');
  if(program.some(e=>e.op==='retireOppFrontScaledBp')&&
   (card.type!=='character'||name!=='onPlay'))
   throw Error(card.id+' scaled front retirement is a character onPlay effect');
  if(program.some(e=>e.op==='restOppFrontByOutsideEvents')&&
   (card.type!=='character'||name!=='onPlay'))
   throw Error(card.id+' outside-event front rest is a character onPlay effect');
  if(program.some(e=>e.op==='deployOwnHandNamedRest')&&
   (card.type!=='character'||name!=='onPlay'))
   throw Error(card.id+' named hand REST is a character onPlay effect');
  if(program.some(e=>e.op==='deployOutsidePrintedRest')&&
   (card.type!=='character'||name!=='onPlay'))
   throw Error(card.id+' exact outside REST is a character onPlay effect');
  if(program.some(e=>e.op==='grantPrintedBlockAtLeast')&&
   (card.type!=='character'||name!=='onAttack'))
   throw Error(card.id+' printed block ceiling is a character onAttack effect');
  if(program.some(e=>e.op==='moveOppFrontToEnergy')&&
   (card.type!=='character'||name!=='onPlay'))
   throw Error(card.id+' opponent front move is a character onPlay effect');
  if(program.some(e=>e.op==='drawTuckHandUnder')&&
   (card.type!=='character'||name!=='onAttack'))
   throw Error(card.id+' facedown hand tuck is only a character onAttack effect');
  if(program.some(e=>e.op==='chainRaidHand'))
   throw Error(card.id+' chain Raid belongs on the attack-end phase boundary');
  if(program.some(e=>e.op==='retireOppFrontOne')&&
   (name!=='onPlay'||!['character','event'].includes(card.type)))
   throw Error(card.id+' optional front retirement is only a character or event onPlay effect');
  if(program.some(e=>e.op==='buffSelfIfFrontOpen'))
   throw Error(card.id+' open-front self buff is an own attack-start phase effect');
  if(program.some(e=>e.op==='restNamedActiveFrontThenDraw')&&
   (card.type!=='event'||name!=='onPlay'))
   throw Error(card.id+' named front rest draw is an event onPlay effect');
  if(program.some(e=>e.op==='mayDrawDiscardIfOwnEvent')&&
   (card.type!=='character'||name!=='onAttack'))
   throw Error(card.id+' optional event draw-discard is a character onAttack effect');
  if(program.some(e=>e.op==='payApDiscardOutsideRaid'))
   throw Error(card.id+' outside Raid payment must be a choose-one branch');
  if(program.some(e=>e.op==='chooseOne'&&e.options.some(o=>
   o.then.some(t=>t.op==='payApDiscardOutsideRaid')))&&
   (name!=='onPlay'||card.type!=='character'))
   throw Error(card.id+' paid outside Raid is only a character onPlay choice');
  if(program.some(e=>e.op==='moveOtherAcrossOrRemove')&&
   (name!=='onPlay'||!['character','event'].includes(card.type)))
   throw Error(card.id+' line move is a character or event onPlay effect');
  if(program.some(e=>['raidBaseEnergyThen','restOppFrontLockActive','restOppFrontApLock'].includes(e.op))&&
   (card.type!=='character'||name!=='onPlay'))
   throw Error(card.id+' raid-base gate and rest lock are character onPlay effects');
  if(program.some(e=>e.op==='bounceOppFrontOneUnderBp')&&
   (!['character','event'].includes(card.type)||name!=='onPlay'))
   throw Error(card.id+' BP-limited return is only a character or event onPlay effect');
  if(program.some(e=>e.op==='grantSelfAttackDamageThisTurn')&&name!=='onPlay')
   throw Error(card.id+' earned attack damage is only an onPlay effect');
  if(program.some(e=>e.op==='retireLifeHandOrReturn')&&
   (name!=='onRetire'||card.type!=='character'||program.length!==1))
   throw Error(card.id+' retirement life or hand return is only a lone character onRetire effect');
  if(program.some(e=>e.op==='retireToRemovedHandRest')&&
   (name!=='onRetire'||card.type!=='character'||program.length!==1))
   throw Error(card.id+' removed-area hand REST is only a lone character onRetire effect');
  if(program.some(e=>e.op==='retireSelfToRemoved')&&
   (name!=='onRetire'||card.type!=='character'||program.length!==1))
   throw Error(card.id+' retirement into the removed area is only a lone character onRetire effect');
  if(program.some(e=>e.op==='removeOutsideUpTo')&&
   (name!=='onPlay'||card.type!=='character'))
   throw Error(card.id+' outside removal of up to two is a character onPlay effect');
  if(program.some(e=>e.op==='retireSelfRemovedRestPair')&&
   (name!=='onRetire'||card.type!=='character'||program.length!==1))
   throw Error(card.id+' removed rested pair is only a lone character onRetire effect');
  if(program.some(e=>e.op==='noteNextRemovedApCut')&&
   (name!=='onPlay'||card.type!=='character'))
   throw Error(card.id+' next removed-area AP cut is a character onPlay effect');
  if(program.some(e=>e.op==='inspectTopCharacterOutside')&&
   (name!=='onPlay'||card.type!=='character'||program.length!==1))
   throw Error(card.id+' character top look is only a lone character onPlay effect');
  if(program.some(e=>e.op==='grantTraitLeaveDraw')&&
   (name!=='onPlay'||card.type!=='character'||program.length!==1))
   throw Error(card.id+' trait-leave draw is only a lone character onPlay effect');
  if(program.some(e=>e.op==='optionalRemoveHandGrantMains')&&
   (name!=='onPlay'||card.type!=='character'||program.length!==1))
   throw Error(card.id+' hand main copy is only a lone character onPlay effect');
  if(program.some(e=>e.op==='removeFrontWithSelf')&&
   (name!=='onPlay'||card.type!=='event'||program.length!==1))
   throw Error(card.id+' front removal with this card is only a lone event onPlay effect');
  if(program.some(e=>e.op==='bounceNamedFrontCut')&&
   (name!=='onPlay'||card.type!=='character'||program.length!==1))
   throw Error(card.id+' named bounce and front cut is only a lone character onPlay effect');
  if(program.some(e=>e.op==='revealTopNameOrTrait')&&
   (name!=='onAttack'||card.type!=='character'||program.length!==1))
   throw Error(card.id+' revealed top name or trait is only a lone character onAttack effect');
  const containsOp=(list,op)=>Array.isArray(list)&&list.some(e=>e?.op===op||
   containsOp(e?.then,op)||containsOp(e?.else,op)||
   (Array.isArray(e?.options)&&e.options.some(o=>containsOp(o?.then,op))));
  if(containsOp(program,'optionalRetireOwnOtherThen')&&
   !program.some(e=>e.op==='choosePrintedOptions')&&
   !(name==='onPlay'&&card.type==='character'&&program.length===1&&
    program[0]?.op==='optionalRetireOwnOtherThen'))
   throw Error(card.id+' optional other retirement belongs to one printed option');
  if(containsOp(program,'revealTopTraitOptionalHand')&&
   (card.type!=='character'||(name!=='onPlay'&&name!=='onAttack')))
   throw Error(card.id+' public trait reveal is a character play or attack effect');
  if(program.some(e=>e.op==='tuckNamedDrawDeploy')&&
   (name!=='onPlay'||card.type!=='character'||program.length!==1))
   throw Error(card.id+' named tuck draw deploy is only a lone character onPlay effect');
  if(program.some(e=>e.op==='noteNextHandEventApCut')&&
   (name!=='onPlay'||card.type!=='character'||program.length!==1))
   throw Error(card.id+' next hand-event AP cut is only a lone character onPlay effect');
  if(program.some(e=>e.op==='activeTraitlessOther')&&
   (name!=='onPlay'||card.type!=='character'||program.length!==1))
   throw Error(card.id+' traitless ACTIVE is only a lone character onPlay effect');
  if(program.some(e=>e.op==='raidBaseRestIfName')&&
   (name!=='onRetire'||card.type!=='character'||program.length!==1))
   throw Error(card.id+' raid-base REST is only a lone character onRetire effect');
  if(program.some(e=>e.op==='optionalRetireOtherIfFrontName')&&
   (name!=='onPlay'||card.type!=='character'||program.length!==1))
  throw Error(card.id+' front-name retirement reward is only a lone character onPlay effect');
 if(program.some(e=>e.op==='tuckFacedownUnder')){
  const deckSelf=program.every(e=>e.op!=='tuckFacedownUnder'||
   (e.from==='deckTop'&&e.host==='self'));
  const onPlayOk=name==='onPlay'&&(card.type==='character'||
   (card.type==='field'&&deckSelf));
  const onAttackOk=name==='onAttack'&&card.type==='character'&&deckSelf;
  if(!onPlayOk&&!onAttackOk)
   throw Error(card.id+' facedown tuck is a character or field placement effect');
 }
 if(program.some(e=>e.op==='stripFacedownToOutside')&&
  (name!=='onAttack'||card.type!=='character'))
  throw Error(card.id+' facedown strip is a character onAttack effect');
 if(program.some(e=>e.op==='stripAnyOwnFacedown')&&
  (name!=='onPlay'||card.type!=='character'||program.length!==1))
  throw Error(card.id+' field facedown strip is a lone character onPlay effect');
 if(program.some(e=>e.op==='stripNamedFacedownPairBuff'))
  throw Error(card.id+' named facedown strip is only a main ability');
 if(program.some(e=>e.op==='ownTurnHandOutsideActiveAp')&&
  (name!=='onRetire'||!['character','field'].includes(card.type)))
  throw Error(card.id+' own-turn hand AP payment is an onRetire effect');
 if(program.some(e=>e.op==='tuckOutsideUnderNamedHost')&&
  (name!=='onPlay'||card.type!=='event'))
  throw Error(card.id+' outside facedown host is an event onPlay effect');
 if(program.some(e=>e.op==='lookUnderToHandThenActive')&&
  (name!=='onAttack'||card.type!=='character'))
  throw Error(card.id+' facedown look is a character onAttack effect');
 if(program.some(e=>e.op==='lookUnderReorderThenOutside')&&
  (name!=='onAttack'||card.type!=='character'||program.length!==1))
  throw Error(card.id+' facedown reorder is a lone character onAttack effect');
 if(program.some(e=>e.op==='revealTopHandOutsideUnlessRaid')&&
  (name!=='onPlay'||card.type!=='character'||program.length!==1))
  throw Error(card.id+' raid-gated top reveal is a lone character onPlay effect');
 if(program.some(e=>e.op==='searchTopConditionalDiscard')&&
  (name!=='onPlay'||card.type!=='field'||program.length!==1))
  throw Error(card.id+' conditional top discard is a lone field onPlay effect');
 if(program.some(e=>e.op==='peekTopOrOutside')&&
  (name!=='onPlay'||card.type!=='character'||program.length!==1))
  throw Error(card.id+' top or outside look is a lone character onPlay or a front once-per-turn main');
 if(program.some(e=>e.op==='peekTopTriggerlessMayHand')&&
  (name!=='onPlay'||card.type!=='character'||program.length!==1))
  throw Error(card.id+' triggerless top look is a lone character onPlay effect');
 if(program.some(e=>e.op==='drawThenIfTriggerless')&&
  (name!=='onPlay'||card.type!=='event'||program.length!==1))
  throw Error(card.id+' triggerless extra draw is a lone event onPlay effect');
 if(program.some(e=>e.op==='drawIfOwnTriggerlessAtLeast')&&
  (name!=='onPlay'||card.type!=='character'||program.length!==1))
  throw Error(card.id+' triggerless draw is a lone character onPlay effect');
 if(program.some(e=>e.op==='stripAllUnder')&&
  (name!=='onPlay'||card.type!=='character'||program.length!==2||
   program[0]?.op!=='draw'||program[0]?.count!==1))
  throw Error(card.id+' under-card strip follows one draw');
 if(program.some(e=>e.op==='optionalDiscardReenterRest')&&
  (name!=='onRetire'||card.type!=='character'||program.length!==1))
  throw Error(card.id+' discard reenter is a lone character onRetire effect');
 if(program.some(e=>e.op==='restEnergySumGrant')&&
  (name!=='onAttack'||card.type!=='character'||program.length!==1))
  throw Error(card.id+' energy-sum grant is a lone character onAttack effect');
 if(program.some(e=>e.op==='deployHandRestScaled')&&
  (name!=='onPlay'||card.type!=='character'))
  throw Error(card.id+' scaled hand REST is a character onPlay effect');
 if(program.some(e=>e.op==='activeUnraidedRaidGrant')&&
  (name!=='onPlay'||card.type!=='event'||program.length!==1))
  throw Error(card.id+' unraided raid grant is a lone event');
 if(program.some(e=>e.op==='activeOwnThenFollow')&&
  (name!=='onPlay'||card.type!=='event'||program.length!==1))
  throw Error(card.id+' active follow-up is a lone event');
 if(program.some(e=>e.op==='deployOrFilterRest')&&
  (name!=='onPlay'||card.type!=='character'||program.length!==1))
  throw Error(card.id+' hand or outside REST is a lone character onPlay effect');
 if(program.some(e=>e.op==='buffNameOrIncludesUntilNext')&&
  (name!=='onPlay'||card.type!=='event'||program.length!==2||
   program[1]?.op!=='optionalRestNamedActiveDraw'))
  throw Error(card.id+' lasting name buff is an event pair');
 if(program.some(e=>e.op==='optionalRestNamedActiveDraw')&&
  (name!=='onPlay'||card.type!=='event'||program.length!==2||
   program[0]?.op!=='buffNameOrIncludesUntilNext'))
  throw Error(card.id+' named active rest follows a lasting buff');
 if(program.some(e=>['optionalRetireOwnTraitThen','activeNamedRestingFront','retireOppFieldUpTo'].includes(e.op)))
  throw Error(card.id+' branch effect is only nested under its printed choice');
 if(program.some(e=>e.op==='optionalRestNamedFrontThen')&&
  !(name==='onPlay'&&card.type==='event'&&program.length===2&&
   program[0]?.op==='recoverOutsideFiltered'&&program[1]?.op==='optionalRestNamedFrontThen'))
  throw Error(card.id+' branch effect is only nested under its printed choice');
 if(program.some(e=>['retireOppFrontPerName','retireOppFrontCategoryScale','moveOppFrontBpOrBottom','outsideUnionToDeckTopThenActiveAp'].includes(e.op))&&
  (name!=='onPlay'||card.type!=='event'||program.length!==1))
  throw Error(card.id+' scaled event is a lone event onPlay effect');
 if(program.some(e=>e.op==='buffOwnUnion'||e.op==='loseOwnTurnText'||e.op==='optionalRestOtherFrontTraitThenActive')&&
  (name!=='onPlay'||card.type!=='character'||program.length!==1))
  throw Error(card.id+' union or own-turn choice is a lone character onPlay effect');
 if(program.some(e=>e.op==='grantNamedUnblockedOptionalDraw')&&
  (name!=='onPlay'||!['character','field'].includes(card.type)||program.length!==1))
  throw Error(card.id+' named unblocked draw is a lone play effect');
 if(program.some(e=>e.op==='optionalRestOppFrontIfFrontName')&&
  (name!=='onRetire'||card.type!=='character'||program.length!==1))
  throw Error(card.id+' named front rest is a lone character onRetire effect');
 if(program.some(e=>e.op==='restOppFrontStripLock')&&
  (name!=='onPlay'||!['character','field'].includes(card.type)||program.length!==1))
  throw Error(card.id+' front rest lock is a lone play effect');
 if(program.some(e=>e.op==='drawUntilHand')&&
  (card.type!=='character'||(name!=='onPlay'&&name!=='onRetire')))
  throw Error(card.id+' draw until a hand size is a character play or retirement effect');
 if(program.some(e=>e.op==='deployOwnHandActiveOrRaid')&&
  (name!=='onPlay'||card.type!=='character'))
  throw Error(card.id+' active or raid entry is a character onPlay effect');
 if(name==='onRetire'&&
   (!['character','field'].includes(card.type)||program.some(e=>!['optionalHandOutsideThenRestDeploy','draw','lookFiltered','mayDiscardSelfBottom','optionalRestOppFrontIfFrontName','millThenDeployNamed','millSelfTop','mayShiftOwnCharacter','mayShiftOwnOnPlay','drawDiscard','deployOwnHandRest','handIncludesRestOrRaid','millTop','drawIfOwnFieldExists','chooseOne','deployOutsideTraitlessRestOrRaid','retireOppFrontOneUnderBp','restOppFrontUnderBp','restOppFrontBpAtLeast','buffOwnField','deployNamedFromZones','oncePerTurnGate','drawIfNameOrDistinctColorNames','replayRaidBase','returnOwnRaidBase','inspectTopNamesOutside','drawIfOwnName','raidBaseNameThen','drawIfOwnNameOrRaidBase','outsideRecoverOrRestPlay','buffMaxOwnBpImpact','gainSelfEnergyIfAtLeast','outsideToDeckTop','grantAllFrontEnergyThisTurn','recoverNamesThenHandRaidDiscount','grantUnblockedDrawThisTurn','deployOwnRaidBaseRest','reenterFrontPay','deployRaidBottomActive','handOutsideReenterFaceDown','grantOppBlockAtLeast','discardGate','returnRetiredToHand','recoverOutsideNamedEnergy','enemyBpDown','readyNameOrTrait','protectNameOrTrait','enemyFrontAllBpDown','retireLifeHandOrReturn','ownLifeToOutside','retireToRemovedHandRest','retireSelfToRemoved','retireSelfRemovedRestPair','raidBaseRestIfName','buffEnergyMoveFront','raidBaseRestOrHand','restOppFrontOne','ifLiveThen','mayShiftStepOther','grantImpactNullThisTurn','recoverOutsideTrigger','mayHandThenSelfDeckTop','searchTopUpToTwoBottom','optionalDiscardReenterRest','deployHandNamesRestSkip','drawIfOwnTriggerlessAtLeast','buffNamedFrontsThisTurn','lookTopNameOrLowEnergy','drawUntilHand','recoverOutsideAny','searchTopOneBottomDiscard','recoverOutsideClause','ownTurnHandOutsideActiveAp','deployOutsideActiveFront','returnRaidBottomToHand','drawUpToFacedownUnder','discardHandPerFacedown','deployRaidOrigin','removedToOutsideEnter','reenterSelfRest','gim2Reenter','gim2RaidBaseHand','gim2BattleRecover','retireHighNadekoChoice','deployBuriedBaseActive','searchNotNameIncludesTrait','mmm2','iys','kjn','aot','aot2','kmr','kmr2','csm'].includes(e.op))))
   throw Error(card.id+' unsupported onRetire ability program');
  if(name==='onRetire'&&program.some(e=>e.op==='ifLiveThen')&&
   !(program.length===1&&program[0].when?.kind==='ownFieldNoOtherTrait'&&
    program[0].then?.length===1&&program[0].then[0]?.op==='draw'&&program[0].then[0]?.count===1))
   throw Error(card.id+' exclusive-trait draw is the only retirement live gate');
  if(program.some(e=>e.op==='mayShiftStepOther')&&
   !(card.type==='character'&&(name==='onPlay'||name==='onRetire')&&program.length===1))
   throw Error(card.id+' step shift is a lone character entry or leave');
  if(program.some(e=>e.op==='grantImpactNullThisTurn')&&
   !(card.type==='character'&&name==='onRetire'&&program.length===1))
   throw Error(card.id+' this-turn impact null is a lone character leave');
  if(program.some(e=>e.op==='recoverOutsideTrigger')&&
   !(card.type==='character'&&name==='onRetire'&&program.length===1))
   throw Error(card.id+' trigger recovery is a lone character leave');
  if(program.some(e=>e.op==='mayHandThenSelfDeckTop')&&
   !(card.type==='character'&&name==='onRetire'&&program.length===2&&
    program[0]?.op==='restOppFrontOne'&&program[0]?.optional===true))
   throw Error(card.id+' deck-top payment follows an optional front rest');
  if(program.some(e=>e.op==='mayRetireSelfDraw'||e.op==='handOutsideIfEnergy'||
   e.op==='drawEndIfExclusiveTrait'||e.op==='buffOwnByFrontDuration'||
   e.op==='drawThenMayPayDraw'||e.op==='drawIfPreviousHandName')&&
   !(card.type==='character'&&name==='onPlay'&&program.length===1))
   throw Error(card.id+' entry choice is a lone character onPlay effect');
  if(program.some(e=>e.op==='frontBaseOrInstead'||e.op==='retireOppFrontByNameCap')&&
   !(card.type==='event'&&name==='onPlay'&&program.length===1))
   throw Error(card.id+' front choice is a lone event');
  if(program.some(e=>e.op==='lookTopNameOrLowEnergy')&&
   (name!=='onRetire'||card.type!=='character'||program.length!==1))
   throw Error(card.id+' ingot or low-energy look is a lone character onRetire effect');
  if(program.some(e=>e.op==='ownLifeToOutside')&&
   (card.id!=='GNT-1-054'||name!=='onRetire'||card.type!=='character'||program.length!==1))
   throw Error(card.id+' own life outside is only GNT-1-054\'s lone onRetire');
  if(name==='onRetire'&&program.some(e=>e.op==='discardGate')){
   const gate=program.find(e=>e.op==='discardGate');
   const colorOnly=program.length===1&&gate.optional===true&&gate.payment===undefined&&
    gate.count===undefined&&gate.when===undefined&&gate.then?.length===1&&
    gate.then[0]?.op==='deployOutsideNameColorEnergy';
   const afterDraw=program.length===2&&program[0]?.op==='draw'&&program[0]?.count===2&&
    program[1]===gate&&gate.optional===true&&gate.payment===undefined&&
    gate.count===undefined&&gate.when===undefined&&gate.then?.length===1&&
    gate.then[0]?.op==='deployOutsideNameRest';
   if(!colorOnly&&!afterDraw)
    throw Error(card.id+' retirement discard may only deploy one colored energy-line character');
  }
  if(name!=='onRetire'&&program.some(e=>e.op==='restOppFrontBpAtLeast'))
   throw Error(card.id+' BP-at-least REST is an onRetire effect');
  if(name!=='onRetire'&&program.some(e=>e.op==='drawIfNameOrDistinctColorNames'))
   throw Error(card.id+' name-or-kinds draw is an onRetire effect');
  if(name!=='onPlay'&&program.some(e=>e.op==='inspectTopNamesOutside'))
   throw Error(card.id+' named top outside is an onPlay effect');
  if(program.some(e=>e.op==='drawIfOwnName'&&e.minSelfBp!==undefined)&&
   (name!=='onAttack'||card.type!=='character'))
   throw Error(card.id+' self-BP named draw is an onAttack character effect');
  if(program.some(e=>e.op==='replayRaidBase')&&
   (name!=='onRetire'||program.length!==1||card.type!=='character'||!card.raidName))
   throw Error(card.id+' raid-base replay is a character onRetire effect');
  if(program.some(e=>e.op==='returnOwnRaidBase')&&
   (name!=='onRetire'||program.length!==1||card.type!=='character'||!card.raidName))
   throw Error(card.id+' raid-base hand return is a character onRetire effect');
  if(program.some(e=>e.op==='lookTopDeployRest')&&
   (name!=='onPlay'||program.length!==1||card.type!=='character'))
   throw Error(card.id+' looked REST deploy is only a character onPlay effect');
  if(program.some(e=>e.op==='optionalRemovedNameSelfGrant')&&
   (name!=='onAttack'||program.length!==1||card.type!=='character'))
   throw Error(card.id+' removed-name self grant is only a character onAttack effect');
  if(program.some(e=>e.op==='enemyBpDown'&&e.when!==undefined)&&
   (name!=='onAttack'||card.type!=='character'))
   throw Error(card.id+' energy-name BP reduction is a character onAttack effect');
  if(program.some(e=>e.op==='raidBaseNameThen'||e.op==='drawIfOwnNameOrRaidBase'||e.op==='outsideRecoverOrRestPlay')&&
   (card.type!=='character'||name!=='onPlay'))
   throw Error(card.id+' raid-base and outside recovery effects are character onPlay');
  if(program.some(e=>e.op==='buffMaxOwnBpImpact')&&(card.type!=='event'||name!=='onPlay'))
   throw Error(card.id+' max-BP impact choice is an event onPlay effect');
  if(program.some(e=>e.op==='gainSelfEnergyIfAtLeast'||e.op==='outsideToDeckTop')&&
   (card.type!=='character'||name!=='onPlay'))
   throw Error(card.id+' conditional energy and deck-top recovery are character onPlay effects');
  if(program.some(e=>e.op==='grantAllFrontEnergyThisTurn'||e.op==='recoverNamesThenHandRaidDiscount')&&
   (card.type!=='event'||name!=='onPlay'))
   throw Error(card.id+' front-energy grant and raid discount are event onPlay effects');
  if(program.some(e=>e.op==='grantUnblockedDrawThisTurn')&&name!=='onPlay')
   throw Error(card.id+' unblocked draw grant resolves from onPlay');
  if(name==='onRetire'&&program.some(e=>e.op==='deployOwnRaidBaseRest')&&
   (card.type!=='character'||!card.raidName||program.length!==1||program[0].optional!==true))
   throw Error(card.id+' raid-base rest entry is only a raid character onRetire');
  if(name==='onRetire'&&program.some(e=>e.op==='drawDiscard'&&
   (e.count!==1||Object.keys(e).length!==2)))
   throw Error(card.id+' retirement draw-discard is one draw and one hand card');
  if(program.some(e=>e.op==='deployRaidBottomActive'&&e.when)&&
   (name!=='onRetire'||card.type!=='character'||!card.raidName))
   throw Error(card.id+' raid-bottom active entry is a raid character onRetire effect');
  if(program.some(e=>e.op==='deployRaidBottomActive'&&!e.when)&&
   (name!=='onPlay'||card.type!=='character'||!card.raidName))
   throw Error(card.id+' raid-bottom active entry without a gate is a raid character onPlay effect');
  if(program.some(e=>e.op==='placeHandOutside'||e.op==='optionalHandOutsideThen')&&
   (name!=='onPlay'||card.type!=='character'))
   throw Error(card.id+' hand outside placement is a character onPlay effect');
  if(program.some(e=>e.op==='optionalExceptHandOutsideRest')&&
   (name!=='onPlay'||card.type!=='character'))
   throw Error(card.id+' outside REST payment is a character onPlay effect');
  if(program.some(e=>e.op==='reorderOwnLife')&&
   (name!=='onPlay'||card.type!=='character'))
   throw Error(card.id+' life reorder is a character onPlay effect');
  if(program.some(e=>e.op==='moveEnergyTraitToFront'&&e.trait===null)&&
   (name!=='onPlay'||card.type!=='character'))
   throw Error(card.id+' front-gated energy move is a character onPlay effect');
  if(name!=='onRetire'&&program.some(e=>e.op==='grantOppBlockAtLeast'))
   throw Error(card.id+' opponent blocker ceiling is only an onRetire effect');
  if(name==='onRetire'&&program.some(e=>e.op==='deployNamedFromZones')&&
   (card.type!=='character'||program.length!==1||
    program[0].zones.length!==1||program[0].zones[0]!=='hand'||
    program[0].color===undefined||program[0].grantBp!==undefined||
    program[0].ready!==false))
   throw Error(card.id+' invalid printed onRetire optional hand REST entry');
  if(name==='onRetire'&&program.some(e=>e.op==='buffOwnField'&&e.optional!==true))
   throw Error(card.id+' retirement BP choice must be optional');
  if(name==='onRetire'&&program.some(e=>e.op==='deployOutsideTraitlessRestOrRaid')&&
   (program.length!==1||card.type!=='field'))
   throw Error(card.id+' outside traitless Raid only valid on FIELD retirement');
  if(name==='onRetire'&&program.some(e=>e.op==='chooseOne')&&
   (program.length!==1||(card.type!=='field'&&
    !(card.type==='character'&&program[0].ownTurnOnly===true))))
   throw Error(card.id+' only FIELD may use retirement two-mode choice');
  if(name!=='onRetire'&&program.some(e=>e.op==='drawIfOwnFieldExists'))
   throw Error(card.id+' FIELD-gated draw requires onRetire');
  // Card-self triggered ability for a physical card recovered from OWN
  // outside to OWN hand via an OWN effect. Explicitly limited to one
  // printed mandatory draw-one/discard-one, not generic hand-enter effects.
  // The separate SLG-014 free REST entry cannot be combined without an
  // audited priority ruling, so reject that ambiguous mixed profile.
  const outsideRecoverDraw=program.length===1&&program[0]?.op==='drawDiscard'&&
   program[0]?.count===1&&Object.keys(program[0]).length===2&&
   Object.keys(program[0]).every(k=>['op','count'].includes(k));
  const outsideRecoverBuff=program.length===1&&program[0]?.op==='buffOwnField'&&
   program[0].optional===true&&program[0].excludeSelf===false&&program[0].bp===1000&&
   program[0].filter?.field==='type'&&program[0].filter?.value==='character';
  if(name==='onOutsideRecover'&&(
   card.type!=='character'||ownOutsideRecovery!==null||
   !(outsideRecoverDraw||outsideRecoverBuff)
  ))throw Error(card.id+' unsupported onOutsideRecover ability program');
  if(program.some(e=>e.op==='drawIfOwnOutsideNamedCountAtLeast'&&e.optional===true)&&
   (name!=='onAttack'||card.type!=='character'))
   throw Error(card.id+' optional named OUTSIDE draw requires onAttack CHARACTER');
  if(program.some(e=>e.op==='buffSelfPerOwnOutsideGroups')&&
   (name!=='onAttack'||card.type!=='character'))
   throw Error(card.id+' outside group BP is onAttack CHARACTER only');
  if(program.some(e=>e.op==='grantImpactNullUntilNextOwnStart')&&
   (name!=='onPlay'||card.type!=='character'))
   throw Error(card.id+' temporary impact null is character onPlay only');
  if(program.some(e=>e.op==='grantConditionalSniperThisTurn'||e.op==='optionalReadyApThen')&&
   (name!=='onPlay'||card.type!=='character'))
   throw Error(card.id+' conditional sniper and optional AP ready are character onPlay only');
  if(program.some(e=>e.op==='buffOwnOtherScaled')&&
   (name!=='onPlay'||card.type!=='character'))
   throw Error(card.id+' scaled ally BP is character onPlay only');
  if(program.some(e=>e.op==='mayStepFrontFromEnergy'))
   throw Error(card.id+' facedown front move belongs on the attack-start boundary');
  if(program.some(e=>e.op==='buffOtherIfFirstAttack')&&
   (name!=='onAttack'||card.type!=='character'))
   throw Error(card.id+' first-attack ally BP is character onAttack only');
  if(program.some(e=>e.op==='millUpToThenRecover')&&
   (name!=='onPlay'||card.type!=='character'))
   throw Error(card.id+' mill-then-recover is character onPlay only');
  if(program.some(e=>e.op==='discardUpToThenDraw')&&
   (name!=='onPlay'||card.type!=='character'))
   throw Error(card.id+' discard-up-to draw is character onPlay only');
  if(program.some(e=>e.op==='searchTopAddOneMillRest')&&
   (name!=='onPlay'||card.type!=='character'))
   throw Error(card.id+' top-add mill-rest is character onPlay only');
  if(program.some(e=>e.op==='buffDistinctTraitNames')&&
   (name!=='onPlay'||card.type!=='event'))
   throw Error(card.id+' distinct-name BP scale is event onPlay only');
  if(program.some(e=>e.op==='grantFirstAttackUntilNextOwnStart')&&
   (name!=='onAttack'||card.type!=='character'))
   throw Error(card.id+' first-attack package is character onAttack only');
  if(program.some(e=>e.op==='removeOppFrontUnderBp')&&
   (name!=='onPlay'||card.type!=='event'))
   throw Error(card.id+' BP removal is event onPlay only');
  if(program.some(e=>e.op==='drawIfSelfBpAtLeast')&&
   (name!=='onAttack'||card.type!=='character'||program.length!==1))
   throw Error(card.id+' self-BP draw is only a lone character onAttack effect');
  if(program.some(e=>e.op==='drawBottomSkipNextActive')&&
   (name!=='onAttack'||card.type!=='character'||program.length!==1))
   throw Error(card.id+' draw, bottom, and skip is only a lone character onAttack effect');
  if(program.some(e=>e.op==='drawBpIfOwnFieldReturned')&&
   (name!=='onAttack'||card.type!=='character'||program.length!==1))
   throw Error(card.id+' field-return draw is only a lone character onAttack effect');
  if(program.some(e=>e.op==='grantOwnFrontAuraThisTurn'||e.op==='grantSelfStayWardUntilNextOwnStart')&&
   (name!=='onPlay'||card.type!=='character'))
   throw Error(card.id+' front aura and stay ward are character onPlay effects');
  if(program.some(e=>e.op==='returnRetiredToHand')&&
   (name!=='onRetire'||card.type!=='character'||program.length!==1))
   throw Error(card.id+' returning the retired card is only a lone character onRetire effect');
  const sniperHosts=program.flatMap(e=>e.op==='ifLiveThen'&&Array.isArray(e.then)?e.then:[e]);
  if(sniperHosts.some(e=>['grantSelfSniperThisTurn','grantSelfEnergyAttackThisTurn','grantSelfBpSniper','grantSelfAttackWinDrawThisTurn','grantSelfMustBlockThisTurn'].includes(e.op))&&
   (name!=='onPlay'||card.type!=='character'||card.implementation!=='dsl'))
   throw Error(card.id+' timed sniper/win ability requires onPlay CHARACTER');
  if(program.some(e=>e.op==='activeOwnTraitLines')&&
   (name!=='onPlay'||card.type!=='character'))
   throw Error(card.id+' dual-line ACTIVE is a character onPlay effect');
  if(name==='onPlay'&&program.some(e=>e.op==='replayOnPlay'||e.op==='replayOnPlayIf'||
   e.op==='chooseOne'&&e.options.some(o=>o.then.some(t=>t.op==='replayOnPlay'||t.op==='replayOnPlayIf'))))
   throw Error(card.id+' replaying onPlay cannot live inside onPlay');
  if(program.some(e=>e.op==='mayDrawOne'||e.op==='grantOtherUntargetable'||
   e.op==='gainRetireUnlessCharacterEntry')&&(card.type!=='character'||name!=='onPlay'))
   throw Error(card.id+' optional draw, protection and delayed retirement are character onPlay');
  if(program.some(e=>e.op==='optionalDrawSkipNextActive')&&
   (card.type!=='character'||name!=='onAttack'||program.length!==1))
   throw Error(card.id+' optional attack draw then next-active skip is a lone character onAttack effect');
  if(program.some(e=>e.op==='placeHandOnDeckTop')&&
   (card.type!=='character'||name!=='onPlay'||program.length!==1))
   throw Error(card.id+' hand-to-deck-top is a lone character onPlay effect');
  if(program.some(e=>e.op==='replayOnPlayIf')&&(card.type!=='character'||name!=='onAttack'))
   throw Error(card.id+' gated onPlay replay is a character onAttack effect');
  if(program.some(e=>e.op==='buffEnergyMoveFront')&&(card.type!=='character'||name!=='onRetire'))
   throw Error(card.id+' energy-line move buff is a character onRetire effect');
  if(program.some(e=>e.op==='drawDiscardIfFrontOpen'||e.op==='recoverOutsideEventNoFinal'||
   (e.op==='recoverOutsideNamedEnergy'&&!(
    (name==='onRetire'&&card.type==='character'&&program.length===1&&e.optional===true)||
    (name==='onPlay'&&card.type==='character'&&program.length===1&&e.optional===true&&
     typeof e.name==='string'&&integer(e.maxEnergy)&&e.maxEnergy<=30)))))
   throw Error(card.id+' open-front draw and event recovery must be nested');
  if(program.some(e=>e.op==='okabeMayuriRestOrRaid'||e.op==='mayuriEntryFork')&&
   (card.type!=='character'||name!=='onPlay'))
   throw Error(card.id+' printed outside rest-or-raid is character onPlay');
  if(program.some(e=>e.op==='skuldFollow'||e.op==='okabeZoneEntry')&&
   (card.type!=='event'||name!=='onPlay'))
   throw Error(card.id+' printed zone rest-or-raid is event onPlay');
  if(program.some(e=>['chooseUpToDistinctOrdered','readyApIfOutsideTriggerKinds',
   'restActiveFieldThenDrawDiscard'].includes(e.op))&&
   (card.type!=='event'||name!=='onPlay'))
   throw Error(card.id+' ordered subset, field rest and active entry are event onPlay');
  if(program.some(e=>e.op==='deployOwnHandActiveNoRaid')&&
   (!['character','event'].includes(card.type)||name!=='onPlay'))
   throw Error(card.id+' active no-raid hand entry is an onPlay effect');
  if(program.some(e=>e.op==='buffOwnField'&&e.moveIfEnergy===true)&&(card.type!=='character'||name!=='onAttack'))
   throw Error(card.id+' energy-to-front buff is a character onAttack effect');
  if(program.some(e=>e.op==='buffSelfUntilNextOwnStart'&&e.line==='front')&&
   (name!=='onPlay'||card.type!=='character'))
   throw Error(card.id+' front lasting BP is a character onPlay effect');
  if(program.some(e=>(e.op==='buffSelfUntilNextOwnStart'&&e.line!=='front'&&
    !(name==='onPlay'&&card.type==='character'&&card.raidName&&program.length===1))||
   e.op==='grantSelfAttackEndSwapThisTurn'))
   throw Error(card.id+' timed self gains must be nested inside gated onPlay chooseOne');
  if(program.some(e=>e.op==='chooseOne'&&e.entry==='ownEffect'&&
   e.options.some(o=>o.then.some(t=>['buffSelfUntilNextOwnStart','grantSelfAttackEndSwapThisTurn'].includes(t.op))))&&
   (name!=='onPlay'||card.type!=='character'||card.implementation!=='dsl'))
   throw Error(card.id+' self-timed onPlay branch requires character own-effect entry');
  if(program.some(e=>e.op==='chooseOne'&&e.options.some(o=>
   o.then.some(t=>['buffSelfUntilNextOwnStart','grantSelfAttackEndSwapThisTurn'].includes(t.op))))&&
   !program.some(e=>e.op==='chooseOne'&&e.entry==='ownEffect'))
   throw Error(card.id+' timed self grants require own-effect-entry gated mode');
  if(program.some(e=>e.op==='buffOwnOthersUpTo')&&
   (card.type!=='character'||name!=='onPlay'))
   throw Error(card.id+' upgraded other-character BP is a character onPlay effect');
  const nestedThen=program.flatMap(e=>e.op==='chooseOne'?e.options.flatMap(o=>o.then):[e]);
  if(nestedThen.some(e=>e.op==='searchTopDistinctBottomDiscard'||e.op==='buffOwnOthersFixed')&&
   (card.type!=='character'||name!=='onPlay'))
   throw Error(card.id+' distinct-name search and fixed other BP are character onPlay effects');
  if(nestedThen.some(e=>e.op==='grantSubaruHandTaxThisTurn'||e.op==='scheduleAttackStartAp')&&
   (card.type!=='character'||name!=='onPlay'))
   throw Error(card.id+' Subaru hand tax and attack-start AP are character onPlay effects');
  if(nestedThen.some(e=>e.op==='deployOutsideNamedRestRetireEnd'||e.op==='grantNamedLoseBattleReady')&&
   (card.type!=='character'||name!=='onPlay'||
    !program.some(e=>e.op==='chooseOne'&&typeof e.nameLock==='string')))
   throw Error(card.id+' named Subaru entry and loss ready belong to a name-locked onPlay choice');
  if(program.some(e=>e.op==='grantSelfDoubleAttackThisTurn'||e.op==='grantSelfUnchosenThisTurn')&&
   (card.type!=='character'||name!=='onPlay'))
   throw Error(card.id+' this-turn double attack and selection immunity are character onPlay effects');
  if(nestedThen.some(e=>e.op==='grantOppFrontCannotBlockThisTurn')&&
   (card.type!=='character'||name!=='onAttack'))
   throw Error(card.id+' this-turn block ban is a character onAttack effect');
  if(program.some(e=>e.op==='mayHandRestThenOppFrontRest')&&
   (card.type!=='character'||name!=='onPlay'))
   throw Error(card.id+' optional REST then opponent front REST is a character onPlay effect');
  if(program.some(e=>e.op==='frontGrantKit')&&(card.type!=='event'||name!=='onPlay'))
   throw Error(card.id+' front grant kit is an event onPlay effect');
  if(program.some(e=>e.op==='ifEnteredFromRemoved')&&(card.type!=='character'||name!=='onPlay'))
   throw Error(card.id+' removed-entry gate is a character onPlay effect');
  if(program.some(e=>e.op==='restEnterRemovedOne')&&(card.type!=='event'||name!=='onPlay'))
   throw Error(card.id+' removed-area entry is an event onPlay effect');
  if(nestedThen.some(e=>e.op==='maySwapOwnFrontEnergy')&&
   !(name==='onPlay'&&(card.type==='character'||card.type==='event')))
   throw Error(card.id+' front and energy swap is an onPlay effect');
  const topShift=program.some(e=>e.op==='mayShiftOwnCharacter'&&!Array.isArray(e.names));
  const namedShift=program.some(e=>e.op==='mayShiftOwnCharacter'&&Array.isArray(e.names));
  const nestedShift=program.some(e=>e.op==='chooseOne'&&
   e.options?.some(o=>o.then?.some(t=>t.op==='mayShiftOwnCharacter')));
  if(topShift&&!(card.type==='character'&&name==='onRetire'))
   throw Error(card.id+' own line shift must be nested in an event choice or hang on a character leave');
  if(namedShift&&!(card.type==='character'&&name==='onPlay'&&program.length===1))
   throw Error(card.id+' named line shift is a lone character onPlay effect');
  if(nestedShift&&!(name==='onPlay'&&(card.type==='event'||card.type==='character')))
   throw Error(card.id+' own line shift is an onPlay choice');
  const onPlayShift=program.some(e=>e.op==='mayShiftOwnOnPlay');
  if(onPlayShift&&!(card.type==='character'&&name==='onPlay'&&program.length===1&&
   Object.keys(program[0]).length===1))
   throw Error(card.id+' on-play line shift is a lone character entry effect');
  if(program.some(e=>e.op==='mayShiftOwnOnRaided')&&
   !(card.type==='character'&&name==='onRaided'&&program.length===1))
   throw Error(card.id+' raid-base line shift is a lone character onRaided effect');
  if(program.some(e=>e.op==='grantOwnFieldAttackKit')&&
   (card.type!=='event'||name!=='onPlay'))
   throw Error(card.id+' attack kit is an event onPlay effect');
  if(program.some(e=>e.op==='activeOwnTraitExceptName')&&
   (card.type!=='character'||name!=='onAttack'))
   throw Error(card.id+' below-printed activation is a character onAttack effect');
  if(program.some(e=>e.op==='buffNamedFrontsThisTurn')&&
   (card.type!=='character'||name!=='onRetire'))
   throw Error(card.id+' named front grants are a character onRetire effect');
  if(program.some(e=>e.op==='optionalLifeToHandUntilStart'||e.op==='armNextNamedTraitEntry')&&
   (card.type!=='character'||name!=='onPlay'))
   throw Error(card.id+' life protection and armed entry are character onPlay effects');
  const authored=program.flatMap(e=>e.op==='chooseOne'?e.options.flatMap(o=>o.then||[]):[e]);
  const eventRestDeploy=card.type==='event'&&name==='onPlay'&&program.length===2&&
   program[0]?.op==='drawDiscard'&&program[0].count===1&&
   program[1]?.op==='deployOutsideColorTraitRest';
  if(authored.some(e=>e.op==='lookTopDeployAffordable')&&
   (card.type!=='character'||name!=='onPlay'))
   throw Error(card.id+' affordable deployment is a character onPlay effect');
  if(authored.some(e=>e.op==='deployOutsideColorTraitRest')&&
   !((card.type==='character'&&name==='onPlay')||eventRestDeploy))
   throw Error(card.id+' affordable deployment is a character onPlay effect');
  if(authored.some(e=>e.op==='mayRemoveOutsideDiscardGrantDouble')&&
   (card.type!=='character'||name!=='onPlay'))
   throw Error(card.id+' outside removal double attack is a character onPlay choice');
  if(authored.some(e=>e.op==='lookTopTakeOneReadyIf')&&
   (card.type!=='event'||name!=='onPlay'))
   throw Error(card.id+' mandatory take and ready is an event onPlay effect');
  if(program.some(e=>['attackWinLookBuff','resolveFrontNamedAttackEndSwap','grantNamedTraitDouble'].includes(e.op)))
   throw Error(card.id+' battle-win look and attack-end swap are engine queued');
  if(program.some(e=>['activeOwnOther','grantSelfBlockAtLeastUntilNextOwnStart','grantOtherFieldFrontEnergyThisTurn'].includes(e.op)))
   throw Error(card.id+' other ACTIVE, lasting block ceiling and field energy must be nested choices');
  if(program.some(e=>e.op==='chooseOne'&&e.options.some(o=>o.then.some(t=>t.op==='activeOwnOther')))&&
   (card.type!=='character'||!['onPlay','onRaid'].includes(name)))
   throw Error(card.id+' other-character ACTIVE is a character onPlay or Raid-box choice');
  if(program.some(e=>e.op==='chooseOne'&&e.options.some(o=>o.then.some(t=>
   t.op==='grantSelfBlockAtLeastUntilNextOwnStart'||t.op==='grantOtherFieldFrontEnergyThisTurn'))))
   throw Error(card.id+' lasting front choice belongs on the front main');
  if(program.some(e=>['grantNamedReadyOnAttack','grantNamedBuffSniper','grantNamedBuffAttackDraw'].includes(e.op))&&
   (card.type!=='event'||name!=='onPlay'))
   throw Error(card.id+' named battle grant is an event onPlay effect');
  if(program.some(e=>e.op==='mayMoveSelfToFront'))
   throw Error(card.id+' attack-end front move is a phase effect');
  if(program.some(e=>e.op==='grantSelfFrontEnergyUntilNextOwnStart'))
   throw Error(card.id+' front energy grant belongs on the event-used main');
  if(program.some(e=>e.op==='retireOwnFieldThenDifferent')&&
   (card.type!=='character'||name!=='onPlay'))
   throw Error(card.id+' different-name field entry is a character onPlay effect');
  if(program.some(e=>['buffOwnCharactersAll','grantPrintedApImpact','searchTopAnyReadyAp'].includes(e.op))&&
   (card.type!=='event'||name!=='onPlay'))
   throw Error(card.id+' this printed package is an event onPlay effect');
  if(program.some(e=>e.op==='banSelfAttackThisTurn'||e.op==='banAttackMoveOtherLine')&&
   (card.type!=='character'||name!=='onPlay'))
   throw Error(card.id+' this-turn attack ban is a character onPlay effect');
  if(program.some(e=>e.op==='optionalRetireExceptNamesTuckActive')&&
   (card.type!=='character'||name!=='onPlay'))
   throw Error(card.id+' named retirement tuck is a character onPlay effect');
  if(program.some(e=>e.op==='revealHandBottom')&&name!=='onPlay')
   throw Error(card.id+' revealed deck-bottom is an onPlay effect');
  if(program.some(e=>e.op==='deployOutsidePrintedExcept')&&
   (card.type!=='character'||name!=='onPlay'))
   throw Error(card.id+' excluded printed outside entry is a character onPlay effect');
  if(program.some(e=>e.op==='drawDiscardOrDrawIfBelowPrinted')&&
   (card.type!=='character'||name!=='onPlay'))
   throw Error(card.id+' replaceable draw-discard is a character onPlay effect');
  if(program.some(e=>e.op==='chooseOneIfBelowPrinted')&&
   (card.type!=='character'||name!=='onAttack'))
   throw Error(card.id+' below-printed choice is a character onAttack effect');
  if(program.some(e=>e.op==='deployOwnHandFreshName')&&
   (card.type!=='character'||name!=='onPlay'))
   throw Error(card.id+' fresh-name hand entry is a character onPlay effect');
  if(program.some(e=>e.op==='recoverOutsideNameColor')&&name!=='onPlay')
   throw Error(card.id+' named-color recovery is an onPlay effect');
  if(program.some(e=>e.op==='grantSelfAttackDrawThisTurn'))
   throw Error(card.id+' attack-draw grant belongs inside a main choice');
  if(program.some(e=>e.op==='deployOutsideNameColorEnergy')&&name!=='onPlay')
   throw Error(card.id+' colored energy-line entry is nested or an onPlay effect');
  if(name==='onAttack'&&card.type!=='character')throw Error(card.id+' noncharacter cannot attack');
  if(program.some(e=>e.op==='optionalRemoveHandThen')){
   const steps=program.filter(e=>e.op==='optionalRemoveHandThen');
   const follow=steps[0]?.then?.[0]?.op;
   const draws=program.filter(e=>e.op==='draw');
   if(follow==='buffSelf'){
    if(card.type!=='character'||name!=='onAttack'||program.length!==1)
     throw Error(card.id+' optional hand removal is only a lone character onAttack effect');
   }else if(follow==='activeSelf'){
    if(card.type!=='character'||name!=='onPlay'||steps.length!==1||
     program.length!==steps.length+draws.length||draws.length>1)
     throw Error(card.id+' optional hand removal to active is only a character onPlay effect');
   }else throw Error(card.id+' optional hand removal follow-up is not printed');
  }
  if(program.some(e=>e.op==='nameEnergyRevealHandRemove')&&
   (card.type!=='character'||name!=='onAttack'||program.length!==1))
   throw Error(card.id+' named-energy reveal is only a lone character onAttack effect');
  if(program.some(e=>e.op==='removeHandTraitCapScale')&&
   (card.type!=='event'||name!=='onPlay'||program.length!==1))
   throw Error(card.id+' capped hand-trait retirement is only a lone event onPlay effect');
  if(card.type==='event'&&program.some(e=>e.op==='buffSelf'))
   throw Error(card.id+' event cannot buff itself on field');
 }
 if(card.raidName&&card.type!=='character')throw Error('Raid must be a character');
 // Dedicated passive energy profile; calculation area and own-card inclusion
 // must be explicit. The predicate is intentionally separated from the bonus.
 const conditionalTraitEnergy=card.conditionalTraitEnergy??null;
 if(conditionalTraitEnergy!==null&&(
   card.type==='event'||typeof conditionalTraitEnergy!=='object'||
   Array.isArray(conditionalTraitEnergy)||
   !['field','front','energy'].includes(conditionalTraitEnergy.zone)||
   !['character','card'].includes(conditionalTraitEnergy.subject)||
   !integer(conditionalTraitEnergy.minimumDistinctTraits,1)||
   conditionalTraitEnergy.minimumDistinctTraits>8||
   !integer(conditionalTraitEnergy.extraEnergy,1)||
   conditionalTraitEnergy.extraEnergy>3||
   typeof conditionalTraitEnergy.excludeSelf!=='boolean'||
   typeof conditionalTraitEnergy.requiresActive!=='boolean'||
   Object.keys(conditionalTraitEnergy).length!==6||
   Object.keys(conditionalTraitEnergy).some(k=>![
    'zone','subject','minimumDistinctTraits','extraEnergy',
    'excludeSelf','requiresActive'].includes(k))
 ))throw Error(card.id+' invalid conditional trait energy profile');
 // Explicit audited passive profiles, not inferred from translated text.
 if(card.activeExtraEnergy!==undefined&&(
  !['character','field'].includes(card.type)||!integer(card.activeExtraEnergy,1)||
  card.activeExtraEnergy>3))
  throw Error(card.id+' invalid ACTIVE extra energy profile');
 const selfLineMoveGrant=card.selfLineMoveGrant??null;
 if(selfLineMoveGrant!==null&&(
  card.type!=='character'||implemented!=='dsl'||
  selfLineMoveGrant.bp!==1000||selfLineMoveGrant.blockAtLeast!==4000||
  Object.keys(selfLineMoveGrant).length!==2||
  Object.keys(selfLineMoveGrant).some(k=>!['bp','blockAtLeast'].includes(k))))
  throw Error(card.id+' invalid self line-move grant');
 const lineDirectionGrant=card.lineDirectionGrant??null;
 if(lineDirectionGrant!==null&&(
  card.type!=='character'||implemented!=='dsl'||
  !integer(lineDirectionGrant.toFrontBp,500)||lineDirectionGrant.toFrontBp>5000||
  lineDirectionGrant.toFrontBp%500!==0||lineDirectionGrant.toEnergyDraw!==1||
  Object.keys(lineDirectionGrant).length!==2))
  throw Error(card.id+' invalid line-direction grant');
 if(card.energyEndMayFront!==undefined&&(
  card.energyEndMayFront!==true||card.type!=='character'||implemented!=='dsl'))
  throw Error(card.id+' invalid energy-end front move');
 if(card.unblockedByRaidedName!==undefined&&(
  card.type!=='character'||implemented!=='dsl'||typeof card.unblockedByRaidedName!=='string'||
  !card.unblockedByRaidedName.trim()||card.unblockedByRaidedName.length>80))
  throw Error(card.id+' invalid raided-blocker name');
 const sameLineBlockPair=card.sameLineBlockPair??null;
 if(sameLineBlockPair!==null&&(
  card.type!=='character'||implemented!=='dsl'||
  !Array.isArray(sameLineBlockPair.names)||sameLineBlockPair.names.length!==2||
  new Set(sameLineBlockPair.names).size!==2||
  sameLineBlockPair.names.some(n=>typeof n!=='string'||!n.trim()||n.length>80)||
  sameLineBlockPair.atMost!==3000||sameLineBlockPair.atLeast!==4000||
  Object.keys(sameLineBlockPair).length!==3))
  throw Error(card.id+' invalid same-line block pair');
 const previousHandApCut=card.previousHandApCut??null;
 if(previousHandApCut!==null&&(
  card.type!=='character'||implemented!=='dsl'||previousHandApCut.amount!==1||
  previousHandApCut.minEnergy!==3||typeof previousHandApCut.name!=='string'||
  !previousHandApCut.name.trim()||previousHandApCut.name.length>80||
  Object.keys(previousHandApCut).length!==3))
  throw Error(card.id+' invalid previous-card AP cut');
 const handOutsideByColorDraw=card.handOutsideByColorDraw??null;
 if(handOutsideByColorDraw!==null&&(
  card.type!=='character'||implemented!=='dsl'||handOutsideByColorDraw.draw!==1||
  !['yellow','blue','green','red','purple'].includes(handOutsideByColorDraw.color)||
  handOutsideByColorDraw.color!==card.color||Object.keys(handOutsideByColorDraw).length!==2))
  throw Error(card.id+' invalid colored hand-leave draw');
 if(card.unionEnergy!==undefined){
  const u=card.unionEnergy;
  if(card.type!=='character'||!u||typeof u!=='object'||Array.isArray(u)||
   !Array.isArray(u.names)||u.names.length!==2||new Set(u.names).size!==2||
   u.names.some(n=>typeof n!=='string'||!n.trim()||n.length>80)||
   typeof u.trait!=='string'||!u.trait.trim()||u.trait.length>80||
   u.other!==true||u.min!==3||u.extra!==1||Object.keys(u).length!==5||
   Object.keys(u).some(k=>!['names','trait','other','min','extra'].includes(k)))
   throw Error(card.id+' invalid union energy profile');
 }
 if(card.frontGeneratesEnergy!==undefined&&
  (card.type!=='character'||card.frontGeneratesEnergy!==true))
  throw Error(card.id+' invalid front-line energy profile');
 if(card.battleRemoveInstead!==undefined&&
  (card.type!=='character'||card.battleRemoveInstead!==true||implemented!=='dsl'))
  throw Error(card.id+' invalid battle removal replacement');
 if(card.battleEnergyInstead!==undefined&&
  (card.type!=='character'||card.battleEnergyInstead!==true||implemented!=='dsl'))
  throw Error(card.id+' invalid battle energy replacement');
 if(card.impactNull!==undefined&&(
  card.type!=='character'||card.impactNull!==true))
  throw Error(card.id+' invalid IMPACT nullification profile');
 if(card.opponentRestImmune!==undefined&&(
  card.type!=='character'||implemented!=='dsl'||card.opponentRestImmune!==true))
  throw Error(card.id+' invalid opponent REST immunity');
 if(card.opponentBounceImmune!==undefined&&(
  card.type!=='character'||implemented!=='dsl'||card.opponentBounceImmune!==true))
  throw Error(card.id+' invalid opponent bounce immunity');
 if(card.battleLoseToHand!==undefined&&(
  card.type!=='character'||implemented!=='dsl'||
  (card.battleLoseToHand!==true&&card.battleLoseToHand!=='ownTurn')))
  throw Error(card.id+' invalid battle-loss hand replacement');
 const oppEffectLeave=card.oppEffectLeave??null;
 if(oppEffectLeave!==null){
  const keys=Object.keys(oppEffectLeave);
  const stay=oppEffectLeave.instead==='stay'&&oppEffectLeave.subject==='self'&&
   oppEffectLeave.line==='any'&&oppEffectLeave.excludeNames===undefined;
  const names=oppEffectLeave.excludeNames;
  const namesOk=Array.isArray(names)&&names.length>=1&&names.length<=4&&
   names.every(n=>typeof n==='string'&&!!n.trim()&&n.length<=80&&n===n.trim())&&
   new Set(names).size===names.length;
  const life=oppEffectLeave.instead==='life'&&oppEffectLeave.subject==='other'&&
   oppEffectLeave.line==='front'&&namesOk;
  const causeOk=['effect','character','characterOrEvent'].includes(oppEffectLeave.cause);
  const turnOk=['own','opponent','any'].includes(oppEffectLeave.turn);
  const allowed=life?['turn','oncePerTurn','instead','cause','subject','line','excludeNames']:
   ['turn','oncePerTurn','instead','cause','subject','line'];
  if(card.type!=='character'||implemented!=='dsl'||oppEffectLeave.oncePerTurn!==true||
   !causeOk||!turnOk||!(stay||life)||keys.length!==allowed.length||
   keys.some(k=>!allowed.includes(k)))
   throw Error(card.id+' invalid opponent-effect leave replacement');
 }
 if(card.raidHostAny!==undefined&&(
  card.type!=='character'||card.raidHostAny!==true||implemented!=='dsl'||!!card.raidName))
  throw Error(card.id+' invalid Raid host');
 const blockRaidBp=card.blockRaidBp??null;
 if(blockRaidBp!==null&&(
  card.type!=='character'||implemented!=='dsl'||
  !blockRaidBp||typeof blockRaidBp!=='object'||Array.isArray(blockRaidBp)||
  !Number.isInteger(blockRaidBp.plain)||blockRaidBp.plain===0||Math.abs(blockRaidBp.plain)>5000||
  !Number.isInteger(blockRaidBp.raid)||blockRaidBp.raid===0||Math.abs(blockRaidBp.raid)>5000||
  blockRaidBp.plain===blockRaidBp.raid||
  Object.keys(blockRaidBp).length!==2||
  Object.keys(blockRaidBp).some(k=>!['plain','raid'].includes(k))))
  throw Error(card.id+' invalid block Raid BP shift');
 const frontLowBpShield=card.frontLowBpShield??null;
 if(frontLowBpShield!==null&&(card.type!=='character'||implemented!=='dsl'||
  !frontLowBpShield||typeof frontLowBpShield!=='object'||Array.isArray(frontLowBpShield)||
  !integer(frontLowBpShield.maxPrintedBp,500)||frontLowBpShield.maxPrintedBp>10000||
  frontLowBpShield.maxPrintedBp%500!==0||Object.keys(frontLowBpShield).length!==1||
  !Object.hasOwn(frontLowBpShield,'maxPrintedBp')))
  throw Error(card.id+' invalid front printed-BP shield');
 if(card.eventTurnBlockAtMost!==undefined&&(card.type!=='character'||implemented!=='dsl'||
  !integer(card.eventTurnBlockAtMost,500)||card.eventTurnBlockAtMost>10000||
  card.eventTurnBlockAtMost%500!==0))
  throw Error(card.id+' invalid event-turn block ceiling');
 if(card.mustBlock!==undefined&&(
  card.type!=='character'||card.mustBlock!==true))
  throw Error(card.id+' invalid printed mandatory block');
 if(card.bpDownImmune!==undefined&&(
  card.type!=='character'||card.bpDownImmune!==true))
  throw Error(card.id+' invalid printed BP-reduction immunity');
 const raidHandApDiscount=card.raidHandApDiscount??null;
 if(raidHandApDiscount!==null){
  const colorShape=card.type==='character'&&!!card.raidName&&implemented==='dsl'&&
   raidHandApDiscount.amount===1&&
   ['blue','yellow','green','purple','red'].includes(raidHandApDiscount.requiresEffectApColor)&&
   raidHandApDiscount.voidIfOtherZeroApHandName===true&&
   Object.keys(raidHandApDiscount).length===3&&
   Object.keys(raidHandApDiscount).every(k=>['amount','requiresEffectApColor','voidIfOtherZeroApHandName'].includes(k));
  const namesShape=card.type==='character'&&!!card.raidName&&implemented==='dsl'&&
   raidHandApDiscount.amount===1&&
   integer(raidHandApDiscount.minDistinctTraitNames,1)&&raidHandApDiscount.minDistinctTraitNames<=10&&
   typeof raidHandApDiscount.trait==='string'&&!!raidHandApDiscount.trait.trim()&&
   raidHandApDiscount.trait.length<=80&&raidHandApDiscount.voidIfOtherZeroApHandName===true&&
   raidHandApDiscount.voidRaidOnly===true&&Object.keys(raidHandApDiscount).length===5&&
   Object.keys(raidHandApDiscount).every(k=>['amount','minDistinctTraitNames','trait','voidIfOtherZeroApHandName','voidRaidOnly'].includes(k));
  if(!colorShape&&!namesShape)throw Error(card.id+' invalid raid hand AP discount');
 }
 const handApDiscountWhileFrontName=card.handApDiscountWhileFrontName??null;
 if(handApDiscountWhileFrontName!==null&&(
  card.type!=='character'||implemented!=='dsl'||
  handApDiscountWhileFrontName.amount!==1||
  typeof handApDiscountWhileFrontName.name!=='string'||!handApDiscountWhileFrontName.name.trim()||
  handApDiscountWhileFrontName.name.length>80||
  Object.keys(handApDiscountWhileFrontName).length!==2||
  Object.keys(handApDiscountWhileFrontName).some(k=>!['name','amount'].includes(k))))
  throw Error(card.id+' invalid front-name hand AP discount');
 const handApDiscountWhileName=card.handApDiscountWhileName??null;
 if(handApDiscountWhileName!==null&&(
  card.type!=='event'||implemented!=='dsl'||
  handApDiscountWhileName.amount!==1||
  typeof handApDiscountWhileName.name!=='string'||!handApDiscountWhileName.name.trim()||
  handApDiscountWhileName.name.length>80||
  Object.keys(handApDiscountWhileName).length!==2||
  Object.keys(handApDiscountWhileName).some(k=>!['name','amount'].includes(k))))
  throw Error(card.id+' invalid named hand AP discount');
 const handApDiscountWhileAnyNames=card.handApDiscountWhileAnyNames??null;
 if(handApDiscountWhileAnyNames!==null&&(
  !['character','event'].includes(card.type)||implemented!=='dsl'||
  handApDiscountWhileAnyNames.amount!==1||
  !Array.isArray(handApDiscountWhileAnyNames.names)||
  handApDiscountWhileAnyNames.names.length!==2||
  new Set(handApDiscountWhileAnyNames.names).size!==2||
  handApDiscountWhileAnyNames.names.some(n=>typeof n!=='string'||!n.trim()||n.length>80)||
  Object.keys(handApDiscountWhileAnyNames).length!==2||
  Object.keys(handApDiscountWhileAnyNames).some(k=>!['names','amount'].includes(k))))
  throw Error(card.id+' invalid either-name hand AP discount');
 const handApDiscountWhileAllNames=card.handApDiscountWhileAllNames??null;
 if(handApDiscountWhileAllNames!==null&&(
  card.type!=='character'||implemented!=='dsl'||
  handApDiscountWhileAllNames.amount!==1||
  !Array.isArray(handApDiscountWhileAllNames.names)||
  handApDiscountWhileAllNames.names.length!==2||
  new Set(handApDiscountWhileAllNames.names).size!==2||
  handApDiscountWhileAllNames.names.some(n=>typeof n!=='string'||!n.trim()||n.length>80)||
  Object.keys(handApDiscountWhileAllNames).length!==2||
  Object.keys(handApDiscountWhileAllNames).some(k=>!['names','amount'].includes(k))))
  throw Error(card.id+' invalid two-name hand AP discount');
 const eventHandApWhileAllNames=card.eventHandApWhileAllNames??null;
 if(eventHandApWhileAllNames!==null&&(
  card.type!=='event'||implemented!=='dsl'||
  eventHandApWhileAllNames.amount!==2||
  !Array.isArray(eventHandApWhileAllNames.names)||
  eventHandApWhileAllNames.names.length!==2||
  new Set(eventHandApWhileAllNames.names).size!==2||
  eventHandApWhileAllNames.names.some(n=>typeof n!=='string'||!n.trim()||n.length>80)||
  Object.keys(eventHandApWhileAllNames).length!==2||
  Object.keys(eventHandApWhileAllNames).some(k=>!['names','amount'].includes(k))))
  throw Error(card.id+' invalid event two-name hand AP discount');
 const playRequiresOwnName=card.playRequiresOwnName??null;
 if(playRequiresOwnName!==null&&(
  !['event','field'].includes(card.type)||implemented!=='dsl'||
  typeof playRequiresOwnName!=='string'||!playRequiresOwnName.trim()||
  playRequiresOwnName.length>80))
  throw Error(card.id+' invalid own-name play requirement');
 const playRequiresNameIncludes=card.playRequiresNameIncludes??null;
 if(playRequiresNameIncludes!==null&&(
  card.type!=='event'||implemented!=='dsl'||!playRequiresNameIncludes||
  typeof playRequiresNameIncludes!=='object'||Array.isArray(playRequiresNameIncludes)||
  playRequiresNameIncludes.zone!=='field'||
  !Array.isArray(playRequiresNameIncludes.names)||playRequiresNameIncludes.names.length!==2||
  new Set(playRequiresNameIncludes.names).size!==2||
  playRequiresNameIncludes.names.some(n=>typeof n!=='string'||!n.trim()||n.length>40)||
  Object.keys(playRequiresNameIncludes).length!==2||
  Object.keys(playRequiresNameIncludes).some(k=>!['zone','names'].includes(k))))
  throw Error(card.id+' invalid name-includes play requirement');
 const playRequiresFrontName=card.playRequiresFrontName??null;
 if(playRequiresFrontName!==null&&(
  card.type!=='event'||implemented!=='dsl'||playRequiresOwnName||
  typeof playRequiresFrontName!=='string'||!playRequiresFrontName.trim()||
  playRequiresFrontName.length>80))
  throw Error(card.id+' invalid front-name play requirement');
 const playRequiresNameOrRaidBase=card.playRequiresNameOrRaidBase??null;
 if(playRequiresNameOrRaidBase!==null&&(
  card.type!=='event'||implemented!=='dsl'||playRequiresOwnName||
  typeof playRequiresNameOrRaidBase!=='string'||!playRequiresNameOrRaidBase.trim()||
  playRequiresNameOrRaidBase.length>80))
  throw Error(card.id+' invalid name-or-raid-base play requirement');
 const playRequiresAnyNames=card.playRequiresAnyNames??null;
 if(playRequiresAnyNames!==null&&(
  card.type!=='event'||implemented!=='dsl'||
  !Array.isArray(playRequiresAnyNames)||playRequiresAnyNames.length!==2||
  new Set(playRequiresAnyNames).size!==2||
  playRequiresAnyNames.some(n=>typeof n!=='string'||!n.trim()||n.length>80)))
  throw Error(card.id+' invalid either-name play requirement');
 const frontRemovedUse=card.frontRemovedUse??null;
 if(frontRemovedUse!==null&&(
  card.type!=='character'||implemented!=='dsl'||!card.raidName||
  frontRemovedUse.excludeRaid!==true||typeof frontRemovedUse.trait!=='string'||
  !frontRemovedUse.trait.trim()||frontRemovedUse.trait.length>80||
  typeof frontRemovedUse.excludeName!=='string'||!frontRemovedUse.excludeName.trim()||
  frontRemovedUse.excludeName.length>80||typeof frontRemovedUse.orName!=='string'||
  !frontRemovedUse.orName.trim()||frontRemovedUse.orName.length>80||
  Object.keys(frontRemovedUse).length!==4||
  Object.keys(frontRemovedUse).some(k=>!['trait','excludeName','excludeRaid','orName'].includes(k))))
  throw Error(card.id+' invalid front removed-area use');
 if(card.frontNameRemoveShield!==undefined&&(
  card.type!=='character'||implemented!=='dsl'||card.frontNameRemoveShield!=='悪魔ほむら'))
  throw Error(card.id+' invalid front removal shield');
 if(card.lifeToHandDoubleAttack!==undefined&&(
  card.type!=='character'||implemented!=='dsl'||card.lifeToHandDoubleAttack!==true))
  throw Error(card.id+' invalid life-to-hand double attack');
 if(card.girlNameUnblockedDraw!==undefined&&(
  card.type!=='character'||implemented!=='dsl'||card.girlNameUnblockedDraw!==2))
  throw Error(card.id+' invalid unblocked name-kind draw');
 const playRequiresAllNames=card.playRequiresAllNames??null;
 if(playRequiresAllNames!==null&&(
  card.type!=='event'||implemented!=='dsl'||playRequiresOwnName!==null||
  playRequiresNameOrRaidBase!==null||
  !Array.isArray(playRequiresAllNames)||playRequiresAllNames.length<2||
  playRequiresAllNames.length>4||
  new Set(playRequiresAllNames).size!==playRequiresAllNames.length||
  playRequiresAllNames.some(n=>typeof n!=='string'||!n.trim()||n.length>80)))
  throw Error(card.id+' invalid multi-name play requirement');
 const handUseOncePerName=card.handUseOncePerName===true;
 if(card.handUseOncePerName!==undefined&&(card.type!=='event'||!handUseOncePerName))
  throw Error(card.id+' invalid once-per-name hand use');
 const playApCutOnChosenName=card.playApCutOnChosenName??null;
 if(playApCutOnChosenName!==null&&(
  card.type!=='event'||implemented!=='dsl'||
  playApCutOnChosenName.amount!==1||
  typeof playApCutOnChosenName.name!=='string'||!playApCutOnChosenName.name.trim()||
  playApCutOnChosenName.name.length>80||
  Object.keys(playApCutOnChosenName).length!==2||
  Object.keys(playApCutOnChosenName).some(k=>!['name','amount'].includes(k))))
  throw Error(card.id+' invalid chosen-name play AP cut');
 const removeUnlessUsed=card.removeUnlessUsed===true;
 const useToRemoved=card.useToRemoved===true;
 if((card.removeUnlessUsed!==undefined||card.useToRemoved!==undefined)&&(
  card.type!=='event'||removeUnlessUsed!==useToRemoved||!removeUnlessUsed))
  throw Error(card.id+' invalid used-only removal');
 const removedMain=card.removedMain??null;
 if(removedMain!==null&&(
  card.type!=='event'||removedMain.op!=='doubleGeneratedEnergy'||
  removedMain.minEnergy!==8||removedMain.id!=='double'||
  Object.keys(removedMain).length!==3))
  throw Error(card.id+' invalid removed-zone main');
 const bpPerOwnRaid=card.bpPerOwnRaid??0;
 if(card.bpPerOwnRaid!==undefined&&(card.type!=='character'||bpPerOwnRaid!==1000))
  throw Error(card.id+' invalid raid-count BP');
 const whileFrontNameUnchosen=card.whileFrontNameUnchosen??null;
 if(whileFrontNameUnchosen!==null&&(
  card.type!=='character'||implemented!=='dsl'||
  typeof whileFrontNameUnchosen.name!=='string'||!whileFrontNameUnchosen.name.trim()||
  whileFrontNameUnchosen.name.length>80||whileFrontNameUnchosen.name!==whileFrontNameUnchosen.name.trim()||
  Object.keys(whileFrontNameUnchosen).length!==1||
  Object.keys(whileFrontNameUnchosen).some(k=>k!=='name')))
  throw Error(card.id+' invalid front name protection');
 const playBanOtherTrait=card.playBanOtherTrait??null;
 if(playBanOtherTrait!==null&&(
  card.type!=='character'||implemented!=='dsl'||
  typeof playBanOtherTrait.trait!=='string'||!playBanOtherTrait.trait.trim()||
  playBanOtherTrait.trait.length>80||
  typeof playBanOtherTrait.exceptName!=='string'||!playBanOtherTrait.exceptName.trim()||
  playBanOtherTrait.exceptName.length>80||
  Object.keys(playBanOtherTrait).length!==2||
  Object.keys(playBanOtherTrait).some(k=>!['trait','exceptName'].includes(k))))
  throw Error(card.id+' invalid other-trait hand entry ban');
 const playRequiresOtherTrait=card.playRequiresOtherTrait??null;
 if(playRequiresOtherTrait!==null&&(
  card.type!=='event'||implemented!=='dsl'||
  typeof playRequiresOtherTrait.trait!=='string'||!playRequiresOtherTrait.trait.trim()||
  playRequiresOtherTrait.trait.length>80||playRequiresOtherTrait.trait!==playRequiresOtherTrait.trait.trim()||
  typeof playRequiresOtherTrait.excludeName!=='string'||!playRequiresOtherTrait.excludeName.trim()||
  playRequiresOtherTrait.excludeName.length>80||
  playRequiresOtherTrait.excludeName!==playRequiresOtherTrait.excludeName.trim()||
  !integer(playRequiresOtherTrait.min,1)||playRequiresOtherTrait.min>8||
  Object.keys(playRequiresOtherTrait).length!==3||
  Object.keys(playRequiresOtherTrait).some(k=>!['trait','excludeName','min'].includes(k))))
  throw Error(card.id+' invalid other-trait play requirement');
 const triggerLeaveRest=card.triggerLeaveRest??null;
 if(triggerLeaveRest!==null){
  const when=triggerLeaveRest.when;
  const whenOk=when?.kind==='ownDistinctTraitNames'&&when.turn==='any'&&
   when.zone==='fieldOutside'&&when.excludeSelf===false&&
   typeof when.trait==='string'&&!!when.trait.trim()&&when.trait.length<=80&&
   integer(when.min,1)&&when.min<=12&&Object.keys(when).length===6;
  if(card.type!=='field'||implemented!=='dsl'||triggerLeaveRest.turn!=='own'||
   triggerLeaveRest.cause!=='trigger'||triggerLeaveRest.rest!==true||
   typeof triggerLeaveRest.name!=='string'||!triggerLeaveRest.name.trim()||
   triggerLeaveRest.name.length>80||triggerLeaveRest.name!==triggerLeaveRest.name.trim()||
   !whenOk||Object.keys(triggerLeaveRest).length!==5||
   Object.keys(triggerLeaveRest).some(k=>!['turn','cause','name','rest','when'].includes(k)))
   throw Error(card.id+' invalid trigger-leave rest');
  assertLiveCondition(when,card.id+'.triggerLeaveRest.when');
 }
 const mutualPlayBan=card.mutualPlayBan??null;
 if(mutualPlayBan!==null&&(
  card.type!=='character'||implemented!=='dsl'||
  typeof mutualPlayBan!=='string'||!mutualPlayBan.trim()||
  mutualPlayBan.length>80||mutualPlayBan===card.name))
  throw Error(card.id+' invalid mutual entry ban');
 const lineShiftOutsideMove=card.lineShiftOutsideMove??null;
 if(lineShiftOutsideMove!==null){
  const shift=lineShiftOutsideMove;
  const bp=shift.grant==='bp'||shift.grant==='bpImpact';
  const impact=shift.grant==='bpImpact';
  const attack=shift.grant==='attackDraw';
  if(card.type!=='character'||implemented!=='dsl'||shift.oncePerTurn!==true||
   !['own','any'].includes(shift.turn)||
   !(bp&&shift.bp===1000||attack&&shift.bp===null)||
   shift.impact!==(impact?1:null)||shift.attackDraw!==attack||
   Object.keys(shift).length!==6||
   Object.keys(shift).some(k=>!['oncePerTurn','turn','grant','bp','impact','attackDraw'].includes(k)))
   throw Error(card.id+' invalid line-shift outside the move phase');
 }
 const frontPrintedEnergyAura=card.frontPrintedEnergyAura??null;
 if(frontPrintedEnergyAura!==null){
  const aura=frontPrintedEnergyAura;
  if(card.type!=='character'||implemented!=='dsl'||aura.line!=='front'||
   !integer(aura.minPrintedEnergy,1)||aura.minPrintedEnergy>30||
   typeof aura.trait!=='string'||!aura.trait.trim()||aura.trait.length>40||
   !['blue','yellow','green','purple','red'].includes(aura.color)||aura.amount!==1||
   Object.keys(aura).length!==5||
   Object.keys(aura).some(k=>!['line','minPrintedEnergy','trait','color','amount'].includes(k)))
   throw Error(card.id+' invalid front printed-energy aura');
 }
 const handFieldEnergyAura=card.handFieldEnergyAura??null;
 if(handFieldEnergyAura!==null&&(
  card.type!=='character'||implemented!=='dsl'||
  !['blue','yellow','green','purple','red'].includes(handFieldEnergyAura.color)||
  handFieldEnergyAura.type!=='field'||handFieldEnergyAura.amount!==1||
  Object.keys(handFieldEnergyAura).length!==3||
  Object.keys(handFieldEnergyAura).some(k=>!['color','type','amount'].includes(k))))
  throw Error(card.id+' invalid field-card hand energy aura');
 const extraRaidHost=card.extraRaidHost??null;
 if(extraRaidHost!==null&&(
  card.type!=='character'||card.raidName||!Array.isArray(extraRaidHost.names)||
  extraRaidHost.names.length!==2||extraRaidHost.names.some(n=>typeof n!=='string'||!n.trim())||
  new Set(extraRaidHost.names).size!==2||typeof extraRaidHost.blockedByName!=='string'||
  !extraRaidHost.blockedByName.trim()||Object.keys(extraRaidHost).length!==2))
  throw Error(card.id+' invalid extra raid host');
 const raidHandLeaveReplace=card.raidHandLeaveReplace??null;
 if(raidHandLeaveReplace!==null&&(
  card.type!=='character'||!card.raidName||implemented!=='dsl'||
  !integer(raidHandLeaveReplace.minBaseEnergy,1)||raidHandLeaveReplace.minBaseEnergy>10||
  Object.keys(raidHandLeaveReplace).length!==1||
  Object.keys(raidHandLeaveReplace).some(k=>k!=='minBaseEnergy')))
  throw Error(card.id+' invalid raid hand leave replacement');
 const distinctNameHandEnergy=card.distinctNameHandEnergy??null;
 if(distinctNameHandEnergy!==null&&(
  !['character','event'].includes(card.type)||card.implementation!=='dsl'||
  typeof distinctNameHandEnergy.trait!=='string'||!distinctNameHandEnergy.trait.trim()||
  distinctNameHandEnergy.trait.length>80||distinctNameHandEnergy.per!==1||
  Object.keys(distinctNameHandEnergy).length!==2||
  Object.keys(distinctNameHandEnergy).some(k=>!['trait','per'].includes(k))))
  throw Error(card.id+' invalid distinct-name hand energy');
 const printedHandEnergyDiscount=card.printedHandEnergyDiscount??0;
 if(printedHandEnergyDiscount!==0&&(
  !['character','event'].includes(card.type)||card.implementation!=='dsl'||
  !integer(printedHandEnergyDiscount,1)||
  printedHandEnergyDiscount>card.energy||
  printedHandEnergyDiscount>5))
  throw Error(card.id+' invalid printed hand energy discount');
 const otherHandEnergyDiscount=card.otherHandEnergyDiscount??null;
 if(otherHandEnergyDiscount!==null&&(
  card.type!=='character'||card.implementation!=='dsl'||
  !integer(otherHandEnergyDiscount.min,1)||otherHandEnergyDiscount.min>10||
  !integer(otherHandEnergyDiscount.amount,1)||
  otherHandEnergyDiscount.amount>card.energy||
  otherHandEnergyDiscount.amount>5||
  Object.keys(otherHandEnergyDiscount).length!==2||
  Object.keys(otherHandEnergyDiscount).some(k=>!['min','amount'].includes(k))))
  throw Error(card.id+' invalid other-hand energy discount');
 const anyLineShiftOutsideMove=card.anyLineShiftOutsideMove??null;
 if(anyLineShiftOutsideMove!==null&&(
  card.type!=='character'||card.implementation!=='dsl'||
  anyLineShiftOutsideMove.oncePerTurn!==true||anyLineShiftOutsideMove.turn!=='own'||
  anyLineShiftOutsideMove.then!=='mayDrawDiscard'||
  Object.keys(anyLineShiftOutsideMove).length!==3||
  Object.keys(anyLineShiftOutsideMove).some(k=>!['oncePerTurn','turn','then'].includes(k))))
  throw Error(card.id+' invalid any-character line-shift draw');
 // True live Q763 battle victories can grant this turn's DAMAGE(2) to
 // OTHER own characters; never infer a grant from an unblocked direct hit.
 if(card.otherOwnBattleWonDamageTwo!==undefined&&
   (card.type!=='character'||card.otherOwnBattleWonDamageTwo!==true||
    card.printedAttackDamage===2||
    (card.passiveBonuses||[]).some(x=>x.extraDamage)))
  throw Error(card.id+' unsupported other-own battle-win DAMAGE2 profile');
 // Printed 【インパクト（1）】 and 【ダメージ（2）】 are unconditional keywords.
 // Stacking either with the facedown-under impact profile needs its own ruling.
 if(card.printedImpact!==undefined&&(
  card.type!=='character'||card.printedImpact!==1||card.conditionalUnderFaceDown||
  card.raidImpact!==undefined))
  throw Error(card.id+' invalid printed impact');
 // Q51 / Q552: IMPACT printed inside the Raid box is live only in raid state.
 if(card.raidImpactIfOthers!==undefined&&!(card.raidTrait&&card.raidImpact===1&&
   card.raidImpactIfOthers?.min===3&&traitOrTwoNames(card.raidImpactIfOthers.anyOf)&&
   Object.keys(card.raidImpactIfOthers).length===2))throw Error(card.id+' invalid Raid impact condition');
 if(card.raidImpact!==undefined&&(
  card.type!=='character'||card.raidImpact!==1||!(card.raidName||card.raidImpactIfOthers)||
  card.conditionalUnderFaceDown))
  throw Error(card.id+' invalid Raid-box impact');
 if(card.raidImpactNull!==undefined&&(
  card.type!=='character'||card.raidImpactNull!==true||!card.raidName||
  card.impactNull===true))
  throw Error(card.id+' invalid Raid-box impact null');
 if(card.raidAttackDamage!==undefined&&(
  card.type!=='character'||!card.raidName||(card.raidAttackDamage!==2&&card.raidAttackDamage!==3)||
  card.printedAttackDamage!==undefined))
  throw Error(card.id+' invalid Raid-box attack damage');
 if(card.raidOwnTurnImpact!==undefined&&(
  card.type!=='character'||!card.raidName||card.raidOwnTurnImpact!==4||
  card.ownTurnImpact!==undefined))
  throw Error(card.id+' invalid Raid-box own-turn impact');
 if(card.raidExtraDamage!==undefined&&(
  card.type!=='character'||!card.raidName||card.raidExtraDamage!==6))
  throw Error(card.id+' invalid Raid-box extra damage');
 if(card.raidOppEffectUntargetable!==undefined&&(
  card.type!=='character'||!card.raidName||card.raidOppEffectUntargetable!==true||
  card.oppEffectUntargetable===true))
  throw Error(card.id+' invalid Raid-box untargetable');
 const handRevealCharacterBp=card.handRevealCharacterBp??0;
 if(handRevealCharacterBp!==0&&(
  card.type!=='event'||implemented!=='dsl'||handRevealCharacterBp!==4000))
  throw Error(card.id+' invalid hand-reveal character BP');
 const handBpMayWhileFront=card.handBpMayWhileFront??0;
 if(handBpMayWhileFront!==0&&(
  card.type!=='character'||implemented!=='dsl'||handBpMayWhileFront!==1000))
  throw Error(card.id+' invalid front hand BP reference');
 const substituteOppRetire=card.substituteOppRetire??null;
 if(substituteOppRetire!==null){
  const keys=Object.keys(substituteOppRetire);
  const own=substituteOppRetire.turn==='own'&&substituteOppRetire.line==='front'&&
   substituteOppRetire.active===true;
  const anyTurn=substituteOppRetire.turn==='any'&&substituteOppRetire.line==='front'&&
   keys.length===3&&keys.every(k=>['name','turn','line'].includes(k));
  const classic=keys.length===1&&keys[0]==='name';
  const extended=own&&keys.length===4&&
   keys.every(k=>['name','turn','line','active'].includes(k));
  if(card.type!=='character'||implemented!=='dsl'||
   typeof substituteOppRetire.name!=='string'||!substituteOppRetire.name.trim()||
   substituteOppRetire.name.length>80||!(classic||extended||anyTurn))
   throw Error(card.id+' invalid substitute retirement');
 }
 if(card.alsoRequiredEnergy!==undefined&&(
  card.type!=='character'||card.alsoRequiredEnergy!==5))
  throw Error(card.id+' also-treated required energy must be 5 on a character');
 if(card.printedAttackDamage!==undefined&&(
  card.type!=='character'||card.printedAttackDamage!==2||
  card.raidAttackDamage!==undefined))
  throw Error(card.id+' invalid printed attack damage');
 const chainRaid=card.chainRaidOnly===true&&card.chainRaidNoSameTurn===true&&
  card.chainRaidUnique===true;
 if((card.chainRaidOnly!==undefined||card.chainRaidNoSameTurn!==undefined||
  card.chainRaidUnique!==undefined)&&(
  card.type!=='character'||!card.raidName||!card.raidFromRaid?.length||!chainRaid))
  throw Error(card.id+' invalid chain-raid restriction');
 if(card.oppEffectUntargetable!==undefined&&(
  card.type!=='character'||card.oppEffectUntargetable!==true))
  throw Error(card.id+' invalid opponent-effect untargetable print');
 if(card.energyLineForbidden!==undefined&&(
  card.type!=='character'||card.energyLineForbidden!==true))
  throw Error(card.id+' invalid energy-line restriction');
 if(card.aotHook!==undefined&&card.aotHook!==true)
  throw Error(card.id+' invalid Attack on Titan hook');
 if(card.kmrHook!==undefined&&card.kmrHook!==true)
  throw Error(card.id+' invalid Kamen Rider hook');
 if(card.kmr2Hook!==undefined&&card.kmr2Hook!==true)
  throw Error(card.id+' invalid Kamen Rider vol.2 hook');
 if(card.csmHook!==undefined&&card.csmHook!==true)
  throw Error(card.id+' invalid Chainsaw Man hook');
 if(card.raidNameIncludes!==undefined&&(
  card.raidNameIncludes!==true||card.type!=='character'||!card.raidName))
  throw Error(card.id+' invalid Raid name token');
 if(card.raidNameAlsoIncludes!==undefined&&(
  card.raidNameIncludes!==true||typeof card.raidNameAlsoIncludes!=='string'||
  !card.raidNameAlsoIncludes.trim()||card.raidNameAlsoIncludes.length>40))
  throw Error(card.id+' invalid second Raid name token');
 if(card.raidHostNameIncludes!==undefined&&(
  card.type!=='character'||card.raidName||typeof card.raidHostNameIncludes!=='string'||
  !card.raidHostNameIncludes.trim()||card.raidHostNameIncludes.length>40))
  throw Error(card.id+' invalid Raid host name token');
 if(card.raidOnlyEntry!==undefined&&(
  card.raidOnlyEntry!==true||card.type!=='character'||!card.raidName))
  throw Error(card.id+' invalid Raid-only entry');
 const allyEnd=card.allyRaidAttackEnd??null;
 if(allyEnd&&!(allyEnd.once==='uid'&&allyEnd.requireActive===true&&allyEnd.different==='energy'&&
  allyEnd.draw===1&&allyEnd.restSelf===true&&Array.isArray(allyEnd.includes)&&
  allyEnd.includes.length===2))
  throw Error(card.id+' invalid ally raid attack end');
 const selfEnd=card.attackEndRetireSelfThen??null;
 if(selfEnd&&!(selfEnd.optional===true&&selfEnd.then?.op==='retireOppFrontOne'&&
  selfEnd.then.optional===true))
  throw Error(card.id+' invalid attack-end self retirement');
 for(const key of ['handApDiscountWhileNameIncludes','handApDiscountWhileFrontNameIncludes']){
  const cut=card[key];
  if(cut&&!(cut.amount===1&&typeof cut.includes==='string'&&cut.includes.length<=80))
   throw Error(card.id+' invalid name-includes AP discount');
 }
 const outsideHand=card.outsideNameLeaveToHand??null;
 if(outsideHand&&!(outsideHand.once==='name'&&outsideHand.optional===true&&
  typeof outsideHand.name==='string'&&typeof outsideHand.includes==='string'))
  throw Error(card.id+' invalid outside leave recovery');
 if(card.ownEffectMoveOnly!==undefined&&(
  card.type!=='character'||card.ownEffectMoveOnly!==true||card.frontForbidden!==true))
  throw Error(card.id+' invalid own-effect movement lock');
 if(card.doubleAttackBpAtLeast!==undefined&&(
  card.type!=='character'||!integer(card.doubleAttackBpAtLeast,500)||
  card.doubleAttackBpAtLeast>20000||card.doubleAttackBpAtLeast%500!==0))
  throw Error(card.id+' invalid BP double attack');
 if(card.energyAttackEndDiscardSwap!==undefined&&(
  card.type!=='character'||card.energyAttackEndDiscardSwap!==true))
  throw Error(card.id+' invalid energy-line attack-end swap');
 if(card.effectRestWake!==undefined&&(
  card.type!=='character'||card.effectRestWake?.line!=='front'||
  card.effectRestWake?.oncePerTurn!==true||Object.keys(card.effectRestWake).length!==2))
  throw Error(card.id+' invalid effect-rest wake');
 const effectDrawActive=card.effectDrawActive??null;
 if(effectDrawActive!==null&&(
  card.type!=='character'||effectDrawActive.line!=='front'||effectDrawActive.phase!=='main'||
  (effectDrawActive.notEntryTurn!==undefined&&effectDrawActive.notEntryTurn!==true)||
  Object.keys(effectDrawActive).length!==2+Number(effectDrawActive.notEntryTurn===true)||
  Object.keys(effectDrawActive).some(k=>!['line','phase','notEntryTurn'].includes(k))))
  throw Error(card.id+' invalid effect-draw activation');
 if(card.allColors!==undefined&&(
  card.allColors!==true||card.type!=='event'||card.color!=='multicolor'))
  throw Error(card.id+' invalid all-color card');
 if(card.color==='multicolor'&&card.allColors!==true)
  throw Error(card.id+' multicolor requires the all-color rule');
 if(card.ownEffectActiveOnly!==undefined&&(
  card.type!=='character'||card.ownEffectActiveOnly!==true))
  throw Error(card.id+' invalid own-effect ACTIVE lock');
 if(card.forceHigherBpBlock!==undefined&&(
  card.type!=='character'||card.forceHigherBpBlock!==true))
  throw Error(card.id+' invalid higher-BP block requirement');
 if(card.attackLoseReadyTurn!==undefined&&(
  card.type!=='character'||card.attackLoseReadyTurn?.bp!==1000||
  Object.keys(card.attackLoseReadyTurn).length!==1))
  throw Error(card.id+' invalid attack-loss ready turn');
 if(card.attackLoseActiveOnce!==undefined&&(
  card.type!=='character'||implemented!=='dsl'||
  card.attackLoseActiveOnce?.once!=='card'||
  Object.keys(card.attackLoseActiveOnce).length!==1||
  card.attackLoseReadyTurn!==undefined))
  throw Error(card.id+' invalid attack-loss active once');
 if(card.altMainAbility!==undefined){
  const alt=card.altMainAbility;
  if(card.type!=='character'||implemented!=='dsl'||
   alt?.op!=='frontOnceActiveSelf'||alt.frontOnly!==true||alt.oncePerTurn!==true||
   !integer(alt.minSelfBp,500)||alt.minSelfBp>50000||alt.minSelfBp%500!==0||
   Object.keys(alt).length!==4)
   throw Error(card.id+' invalid second front activate');
 }
 if(card.facedownDoubleAttack!==undefined&&(
  card.type!=='character'||card.facedownDoubleAttack!==true))
  throw Error(card.id+' invalid facedown double attack');
 if(card.bpPerDirectFacedown!==undefined){
  const rule=card.bpPerDirectFacedown;
  if(card.type!=='character'||!rule||typeof rule!=='object'||Array.isArray(rule)||
   !(integer(rule.amount,500)||rule.amount===-1000)||rule.amount>5000||rule.amount%500!==0||
   !['own','opponent','any'].includes(rule.turn)||
   Object.keys(rule).length!==2||
   Object.keys(rule).some(k=>!['amount','turn'].includes(k)))
   throw Error(card.id+' invalid facedown BP');
 }
 if(card.facedownKeywordThresholds!==undefined){
  const rules=card.facedownKeywordThresholds;
  const words=['doubleBlock','doubleAttack'];
  if(card.type!=='character'||!Array.isArray(rules)||rules.length<1||rules.length>2||
   rules.some(r=>!r||typeof r!=='object'||Array.isArray(r)||
    !integer(r.atLeast,1)||r.atLeast>8||!words.includes(r.keyword)||
    Object.keys(r).length!==2)||
   new Set(rules.map(r=>r.keyword)).size!==rules.length)
   throw Error(card.id+' invalid facedown keyword threshold');
 }
 if(card.facedownMoveBanned!==undefined&&(
  card.type!=='character'||card.facedownMoveBanned!==true))
  throw Error(card.id+' invalid facedown move ban');
 if(card.mayOutsideToDeckTop!==undefined&&card.mayOutsideToDeckTop!==true)
  throw Error(card.id+' invalid optional outside-to-deck-top');
 if(card.outsideGroupEnergy!==undefined&&(
  card.type!=='character'||card.outsideGroupEnergy?.unit!==10||
  card.outsideGroupEnergy?.per!==1||Object.keys(card.outsideGroupEnergy).length!==2))
  throw Error(card.id+' invalid outside group energy');
 if(card.frontEnergyWhen!==undefined){
  const when=card.frontEnergyWhen;
  if(card.type!=='character'||when?.logic!=='all'||!Array.isArray(when.checks)||
   when.checks.length<1||when.checks.length>3||Object.keys(when).length!==2||
   Object.keys(when).some(k=>!['logic','checks'].includes(k)))
   throw Error(card.id+' invalid conditional front energy');
  for(const check of when.checks)assertLiveCondition(check,card.id+'.frontEnergyWhen');
 }
 if(card.handEnergyWhileName!==undefined&&(
  card.type!=='event'||card.handEnergyWhileName?.amount!==2||
  typeof card.handEnergyWhileName?.name!=='string'||!card.handEnergyWhileName.name.trim()||
  card.handEnergyWhileName.name.length>80||Object.keys(card.handEnergyWhileName).length!==2))
  throw Error(card.id+' invalid named hand energy discount');
 if(card.attackLoseStay!==undefined&&(
  card.type!=='character'||card.attackLoseStay?.bp!==2000||
  Object.keys(card.attackLoseStay).length!==1))
  throw Error(card.id+' invalid attack-loss stay');
 const outsideRaidReturn=card.outsideRaidReturn??null;
 if(outsideRaidReturn!==null&&(
  card.type!=='event'||outsideRaidReturn.once!=='name'||
  !Array.isArray(outsideRaidReturn.names)||outsideRaidReturn.names.length!==2||
  outsideRaidReturn.names.some(n=>typeof n!=='string'||!n.trim()||n.length>80)||
  new Set(outsideRaidReturn.names).size!==2||
  Object.keys(outsideRaidReturn).length!==2))
  throw Error(card.id+' invalid outside raid return');
 if(card.attackDeckAtMost!==undefined&&(
  card.type!=='character'||card.attackDeckAtMost!==20))
  throw Error(card.id+' invalid attack deck gate');
 if(card.attackRequiresName!==undefined&&(
  card.type!=='character'||typeof card.attackRequiresName!=='string'||
  !card.attackRequiresName.trim()||card.attackRequiresName.length>80))
  throw Error(card.id+' invalid attack name gate');
 if(card.ownTurnImpact!==undefined&&(
  card.type!=='character'||card.ownTurnImpact!==4))
  throw Error(card.id+' invalid own-turn impact');
 const noOwnFieldTypeHandDiscount=card.noOwnFieldTypeHandDiscount??0;
 if(noOwnFieldTypeHandDiscount!==0&&(
  card.type!=='field'||implemented!=='dsl'||noOwnFieldTypeHandDiscount!==3||
  noOwnFieldTypeHandDiscount>card.energy))
  throw Error(card.id+' invalid missing-field hand energy discount');
 if(card.facedownUnderEnergy!==undefined&&(
  card.type!=='field'||card.facedownUnderEnergy!==1))
  throw Error(card.id+' invalid facedown-under energy');
 if(card.retireCapture!==undefined&&(
  card.type!=='field'||card.retireCapture!==true))
  throw Error(card.id+' invalid retirement capture');
 const raidAttach=card.raidAttach??null;
 if(raidAttach!==null&&(
  card.type!=='character'||implemented!=='dsl'||raidAttach.line!=='front'||
  raidAttach.nameContains!=='グレンラガン'||raidAttach.once!=='name'||
  raidAttach.drawIfHand!==1||!Array.isArray(raidAttach.baseNames)||
  raidAttach.baseNames.length!==2||raidAttach.baseNames[0]!=='シモン'||
  raidAttach.baseNames[1]!=='ヴィラル'||Object.keys(raidAttach).length!==5||
  Object.keys(raidAttach).some(k=>!['line','nameContains','baseNames','once','drawIfHand'].includes(k))))
  throw Error(card.id+' invalid raid attach');
 const raidWitness=card.raidWitness??null;
 if(raidWitness!==null){
  const drawForm=raidWitness.once==='name'&&raidWitness.draw===2&&
   Object.keys(raidWitness).length===3;
  const returnForm=raidWitness.returnUnderToHand===true&&
   Object.keys(raidWitness).length===2;
  if(!['character','field'].includes(card.type)||implemented!=='dsl'||
   typeof raidWitness.name!=='string'||!raidWitness.name.trim()||
   raidWitness.name.length>80||(!drawForm&&!returnForm)||
   Object.keys(raidWitness).some(k=>!['name','once','draw','returnUnderToHand'].includes(k)))
   throw Error(card.id+' invalid raid witness');
 }
 if(card.raidFrontRequiredEnergy!==undefined&&(
  card.type!=='character'||implemented!=='dsl'||!card.raidName||
  card.raidFrontRequiredEnergy!==2))
  throw Error(card.id+' invalid raid-front required energy');
 if(card.raidFrontOtherRetireDraw!==undefined&&(
  card.type!=='character'||implemented!=='dsl'||!card.raidName||
  card.raidFrontOtherRetireDraw!==1))
  throw Error(card.id+' invalid raid-front retire draw');
 if(card.outsideToDeckBottom!==undefined&&(
  card.type!=='character'||implemented!=='dsl'||card.outsideToDeckBottom!==true||
  card.mainAbility?.op!=='frontOnceRetireActiveLook'))
  throw Error(card.id+' invalid outside-to-deck-bottom replacement');
 if(card.printedExtraEnergy!==undefined&&(
  card.type!=='character'||card.implementation!=='dsl'||card.printedExtraEnergy!==1))
  throw Error(card.id+' invalid printed extra energy');
 // 「下に裏向きのカードがある場合、発生エナジー+1」. Not a resting pip.
 if(card.facedownUnderExtraEnergy!==undefined&&(
  card.type!=='character'||card.implementation!=='dsl'||
  card.facedownUnderExtraEnergy!==1||
  card.mainAbility?.op!=='restSelfOutsideFacedownEnergy'))
  throw Error(card.id+' invalid facedown under-card energy');
 if(card.staticBp!==undefined&&(
  card.type!=='character'||implemented!=='dsl'||card.staticBp!==500))
  throw Error(card.id+' invalid printed static BP');
 if(card.handEnergyWhileRequiredSum!==undefined){
  const rule=card.handEnergyWhileRequiredSum;
  if(card.type!=='character'||implemented!=='dsl'||!rule||rule.min!==25||rule.amount!==7||
   Object.keys(rule).length!==2)
   throw Error(card.id+' invalid required-energy sum discount');
 }
 if(card.handEnergyWhileAnyNames!==undefined){
  const rule=card.handEnergyWhileAnyNames;
  if(card.type!=='character'||implemented!=='dsl'||!rule||!Array.isArray(rule.names)||
   rule.names.length!==2||new Set(rule.names).size!==2||
   rule.names.some(n=>typeof n!=='string'||!n.trim())||rule.amount!==1||
   Object.keys(rule).length!==2)
   throw Error(card.id+' invalid named required-energy discount');
 }
 if(card.handEnergyWhileSoleCard!==undefined){
  const rule=card.handEnergyWhileSoleCard;
  if(card.type!=='character'||implemented!=='dsl'||!rule||rule.amount!==7||
   Object.keys(rule).length!==1)
   throw Error(card.id+' invalid sole-hand required-energy discount');
 }
 if(card.retireToRemoved!==undefined&&(
  card.type!=='character'||implemented!=='dsl'||card.retireToRemoved!==true))
  throw Error(card.id+' invalid retire-to-removed replacement');
 if(card.selectionApTax!==undefined){
  const rule=card.selectionApTax;
  if(card.type!=='character'||implemented!=='dsl'||!rule||rule.amount!==1||
   rule.turn!=='opponent'||Object.keys(rule).length!==2)
   throw Error(card.id+' invalid printed selection AP tax');
 }
 if(card.fewerReadyFrontWake!==undefined&&(
  card.type!=='character'||implemented!=='dsl'||card.fewerReadyFrontWake!==true))
  throw Error(card.id+' invalid fewer-ready wake');
 if(card.energyWakeIfTrait!==undefined){
  const rule=card.energyWakeIfTrait;
  if(card.type!=='character'||implemented!=='dsl'||!rule||
   typeof rule.trait!=='string'||!rule.trait.trim()||rule.line!=='energy'||
   rule.oncePerTurn!==true||Object.keys(rule).length!==3)
   throw Error(card.id+' invalid energy-line trait wake');
 }
 const absentFieldName=card.absentFieldName??null;
 // A printed name longer than the alias cap. It replaces the card name in
 // every zone while the named character is absent from the controller field.
 if(absentFieldName!==null&&(
  card.type!=='event'||card.implementation!=='dsl'||
  typeof absentFieldName.absent!=='string'||!absentFieldName.absent.trim()||
  absentFieldName.absent.length>80||
  typeof absentFieldName.name!=='string'||absentFieldName.name.length<81||
  absentFieldName.name.length>120||absentFieldName.name===card.name||
  Object.keys(absentFieldName).length!==2||
  Object.keys(absentFieldName).some(k=>!['absent','name'].includes(k))))
  throw Error(card.id+' invalid absent-field name replacement');
 const maxCopies=card.maxCopies===undefined?4:card.maxCopies;
 // Officially printed exceptions, including SLG-1-030, may have up to 12 copies.
 // The title contribution contract verifies the exact source deckLimit.
 // KMR-2-013 prints a deck limit of 10. SLG-1-030 remains the 12-copy exception.
 if(!integer(maxCopies,1)||(maxCopies>4&&maxCopies!==12&&
  !(maxCopies===10&&card.id==='KMR-2-013')))
  throw Error(card.id+' invalid deck copy cap');
 if(card.grantStepToOtherOwn!==undefined&&(card.grantStepToOtherOwn!==true||
  card.type!=='character'||card.step!==true||implemented!=='dsl'))
  throw Error(card.id+' granted STEP needs a printed STEP character');
 if(card.overflowToOutside!==undefined&&(card.overflowToOutside!==true||
  card.type!=='character'||implemented!=='dsl'))
  throw Error(card.id+' overflow replacement is a dsl character');
 const fieldLeaveMayRemove=card.fieldLeaveMayRemove??null;
 if(fieldLeaveMayRemove!==null&&(card.overflowToOutside!==true||
  typeof fieldLeaveMayRemove.name!=='string'||!fieldLeaveMayRemove.name.trim()||
  fieldLeaveMayRemove.name.length>80||
  !['blue','green','red','yellow','purple'].includes(fieldLeaveMayRemove.color)||
  !integer(fieldLeaveMayRemove.min,1)||fieldLeaveMayRemove.min>30||
  Object.keys(fieldLeaveMayRemove).length!==3||
  Object.keys(fieldLeaveMayRemove).some(k=>!['name','color','min'].includes(k))))
  throw Error(card.id+' invalid field-leave remove offer');
 const ownAttackEndOpen=card.ownAttackEndOpen??null;
 if(ownAttackEndOpen!==null&&(card.type!=='character'||implemented!=='dsl'||
  !integer(ownAttackEndOpen.bp,500)||ownAttackEndOpen.bp>5000||ownAttackEndOpen.bp%500!==0||
  Object.keys(ownAttackEndOpen).length!==1))
  throw Error(card.id+' invalid own attack-end offer');
 if(card.energyAttackEndMove!==undefined&&(card.energyAttackEndMove!==true||
  card.type!=='character'||implemented!=='dsl'||!ownAttackEndOpen))
  throw Error(card.id+' energy attack-end move needs the printed character');
 const printed=Object.freeze({
  maxCopies,
  id:card.id,title:packId,name:card.name,
  ...(nameAliases?{nameAliases:Object.freeze([...nameAliases])}:{}),
  color:card.color,
  type:card.type,energy:card.energy,ap:card.ap,bp:card.bp,gen:card.gen,
  traits:Object.freeze([...(card.traits||[])]),
  ...(traitComponents?{traitComponents:Object.freeze([...traitComponents])}:{}),
  trigger:card.trigger||null,raidName:card.raidName||null,
  raidTrait:card.raidTrait||null,
  attackEnergyMin:card.attackEnergyMin||0,
  blockEnergyMin:card.blockEnergyMin||0,
  ...(card.raidFrontRequiredEnergy===2?{raidFrontRequiredEnergy:2}:{}),
  ...(card.raidFrontOtherRetireDraw===1?{raidFrontOtherRetireDraw:1}:{}),
  ...(card.outsideToDeckBottom===true?{outsideToDeckBottom:true}:{}),
  raidFromRaid:Object.freeze([...(card.raidFromRaid||[])]),
  raidBaseNames:Object.freeze([...(card.raidBaseNames||[card.raidName].filter(Boolean))]),
  raidRequiresNames:Object.freeze([...(card.raidRequiresNames||[])]),
  conditionalUnderFaceDown:underProfile?Object.freeze({...underProfile}):null,
  facedownUnderStanding:standing?Object.freeze({...standing}):null,
  triggerEffect:triggerEffect?Object.freeze({...triggerEffect}):null,
  mainAbility:mainAbility?Object.freeze({...mainAbility}):null,
  ...(nameActiveOk?{nameActive:Object.freeze({
   ...nameActive,when:nameActive.when?Object.freeze({...nameActive.when}):null})}:{}),
  printedMains:Object.freeze((printedMains||[]).map(m=>Object.freeze({...m}))),
  unblockedAttack:unblockedAttack?Object.freeze(unblockedAttack.oncePerTurn===true?{
   oncePerTurn:true, optional:false,
   ...(unblockedAttack.once==='name'?{once:'name'}:{}),
   ...(unblockedAttack.when?{when:Object.freeze({...unblockedAttack.when})}:{}),
   then:Object.freeze(unblockedAttack.then.map(op=>Object.freeze({...op})))
  }:{optional:unblockedAttack.optional===false?false:true,
   ...(unblockedAttack.when?{when:Object.freeze({...unblockedAttack.when,
    ...(unblockedAttack.when.names?{names:Object.freeze([...unblockedAttack.when.names])}:{})})}:{}),
   then:Object.freeze(unblockedAttack.then.map(op=>Object.freeze({
    ...op,...(op.filter?{filter:Object.freeze({...op.filter})}:{})})))}):null,
  ownOutsideRecovery:ownOutsideRecovery?Object.freeze({...ownOutsideRecovery}):null,
   phaseEffects:Object.freeze(phaseEffects.map(x=>Object.freeze({...x,
    then:Object.freeze(x.then.map(op=>Object.freeze({...op})))}))),
  enterActiveIfOpponentRest:card.enterActiveIfOpponentRest===true,
   enterAlwaysActive:card.enterAlwaysActive===true,
   ...(typeof card.enterActiveIfName==='string'?{enterActiveIfName:card.enterActiveIfName}:{}),
   forceHigherBpBlock:card.forceHigherBpBlock===true,
   attackLoseReadyTurn:card.attackLoseReadyTurn?Object.freeze({bp:1000}):null,
   ...(card.attackLoseActiveOnce?{attackLoseActiveOnce:Object.freeze({once:'card'})}:{}),
   ...(card.altMainAbility?{altMainAbility:Object.freeze({...card.altMainAbility})}:{}),
   facedownDoubleAttack:card.facedownDoubleAttack===true,
   ...(card.bpPerDirectFacedown?{bpPerDirectFacedown:Object.freeze({...card.bpPerDirectFacedown})}:{}),
   ...(card.facedownKeywordThresholds?{facedownKeywordThresholds:Object.freeze(
    card.facedownKeywordThresholds.map(rule=>Object.freeze({...rule})))}:{}),
   facedownMoveBanned:card.facedownMoveBanned===true,
   mayOutsideToDeckTop:card.mayOutsideToDeckTop===true,
   outsideGroupEnergy:card.outsideGroupEnergy?Object.freeze({unit:10,per:1}):null,
   frontEnergyWhen:card.frontEnergyWhen?Object.freeze({logic:'all',checks:Object.freeze(
    card.frontEnergyWhen.checks.map(check=>Object.freeze({...check})))}):null,
   handEnergyWhileName:card.handEnergyWhileName?Object.freeze({...card.handEnergyWhileName}):null,
  ...(card.staticBp===500?{staticBp:500}:{}),
  ...(card.handEnergyWhileRequiredSum?{handEnergyWhileRequiredSum:Object.freeze({...card.handEnergyWhileRequiredSum})}:{}),
  ...(card.handEnergyWhileAnyNames?{handEnergyWhileAnyNames:Object.freeze({
   names:Object.freeze([...card.handEnergyWhileAnyNames.names]),amount:1})}:{}),
  ...(card.handEnergyWhileSoleCard?{handEnergyWhileSoleCard:Object.freeze({amount:7})}:{}),
  ...(card.retireToRemoved===true?{retireToRemoved:true}:{}),
  ...(card.selectionApTax?{selectionApTax:Object.freeze({...card.selectionApTax})}:{}),
  ...(card.fewerReadyFrontWake===true?{fewerReadyFrontWake:true}:{}),
  ...(card.energyWakeIfTrait?{energyWakeIfTrait:Object.freeze({...card.energyWakeIfTrait})}:{}),
   ...(doubleAttackIfFrontNames?{doubleAttackIfFrontNames:Object.freeze([...doubleAttackIfFrontNames])}:{}),
   colorTriggerMayField:card.colorTriggerMayField===true,
   frontForbidden:card.frontForbidden===true,
   energyForbidden:card.energyForbidden===true,
  step:card.step===true,
  ...(card.doubleAttackIfMovedThisTurn===true?{doubleAttackIfMovedThisTurn:true}:{}),
  ...(frontStrips?{frontStripsOppAbilities:Object.freeze([...frontStrips])}:{}),
  ...(gatedHandDiscount?{gatedHandDiscount:Object.freeze({...gatedHandDiscount})}:{}),
  ...(oppFrontHandEnergy?{oppFrontHandEnergy:Object.freeze({...oppFrontHandEnergy})}:{}),
  ...(card.oppAttackReadyBp!==undefined?{oppAttackReadyBp:card.oppAttackReadyBp}:{}),
  ownTurnBp:card.ownTurnBp||0,
  ...(card.outsideAtMost?{outsideAtMost:Object.freeze({...card.outsideAtMost})}:{}),
  ...(card.removedByOwnEffect?{removedByOwnEffect:Object.freeze(card.removedByOwnEffect.map(effect=>Object.freeze({...effect})))}:{}),
  ...(card.handEnergyPerFrontName?{handEnergyPerFrontName:Object.freeze({...card.handEnergyPerFrontName})}:{}),
  ...(card.pairedMain?{pairedMain:Object.freeze({...card.pairedMain})}:{}),
  ...(card.fieldLeaveRestNamed?{fieldLeaveRestNamed:Object.freeze({...card.fieldLeaveRestNamed})}:{}),
  ...(card.blockWinRetireRecover?{blockWinRetireRecover:Object.freeze({...card.blockWinRetireRecover})}:{}),
  ...(card.outsideMain?{outsideMain:Object.freeze({...card.outsideMain})}:{}),
  ...(card.unraidedMain?{unraidedMain:Object.freeze({...card.unraidedMain})}:{}),
  ...(card.blockFloorIfNameLeft?{blockFloorIfNameLeft:Object.freeze({...card.blockFloorIfNameLeft})}:{}),
  ...(card.energyLossSwap?{energyLossSwap:Object.freeze({...card.energyLossSwap})}:{}),
  ...(card.battleLossRestBuff?{battleLossRestBuff:Object.freeze({...card.battleLossRestBuff})}:{}),
  ...(card.cannotMove===true?{cannotMove:true}:{}),
  ...(card.playOnNamedLine?{playOnNamedLine:Object.freeze({...card.playOnNamedLine})}:{}),
  ...(card.attackEndRestStrip?{attackEndRestStrip:Object.freeze({...card.attackEndRestStrip})}:{}),
  ...(card.allyBattleWin?{allyBattleWin:Object.freeze({...card.allyBattleWin})}:{}),
  ...(card.handApWhileName?{handApWhileName:Object.freeze({...card.handApWhileName})}:{}),
  ...(card.removedPayRetire?{removedPayRetire:Object.freeze({...card.removedPayRetire})}:{}),
  ...(card.attackWinDiscardIfEnergy?{attackWinDiscardIfEnergy:Object.freeze({...card.attackWinDiscardIfEnergy})}:{}),
  ...(card.bpGainFollow?{bpGainFollow:Object.freeze({bp:card.bpGainFollow.bp})}:{}),
  ...(Number.isInteger(card.ownEffectPresenceBp)?{ownEffectPresenceBp:card.ownEffectPresenceBp}:{}),
  raidOwnTurnBp:card.raidOwnTurnBp||0,
  raidBp:card.raidBp||0,
  grantStepToOtherOwn:card.grantStepToOtherOwn===true,
  ...(card.overflowToOutside===true?{overflowToOutside:true}:{}),
  ...(fieldLeaveMayRemove?{fieldLeaveMayRemove:Object.freeze({
   name:fieldLeaveMayRemove.name,color:fieldLeaveMayRemove.color,min:fieldLeaveMayRemove.min})}:{}),
  ...(ownAttackEndOpen?{ownAttackEndOpen:Object.freeze({bp:ownAttackEndOpen.bp})}:{}),
  ...(card.energyAttackEndMove===true?{energyAttackEndMove:true}:{}),
  opponentTurnBp:card.opponentTurnBp||0,
  emptyOwnFieldHandEnergyDiscount,
  ...(fieldReturnHandApDiscount?{fieldReturnHandApDiscount:Object.freeze({...fieldReturnHandApDiscount})}:{}),
  ...(lifeLeave?{lifeLeave:Object.freeze({...lifeLeave})}:{}),
  ...(outsideActivate?{outsideActivate:Object.freeze({...outsideActivate})}:{}),
  handOutsideEnergyDiscount,
  ...(handPlayBannedWhileOtherTrait?{handPlayBannedWhileOtherTrait:Object.freeze({
   trait:handPlayBannedWhileOtherTrait.trait,
   excludeName:handPlayBannedWhileOtherTrait.excludeName})}:{}),
  ...(distinctNameBp?{distinctNameBp:Object.freeze({
   trait:distinctNameBp.trait,per:distinctNameBp.per,turn:distinctNameBp.turn,
   zones:Object.freeze([...distinctNameBp.zones])})}:{}),
  outsideEventHandEnergyDiscount:outsideEventHandEnergyDiscount?Object.freeze({...outsideEventHandEnergyDiscount}):null,
  outsideEventPairEnergyDiscount:outsideEventPairEnergyDiscount?Object.freeze({...outsideEventPairEnergyDiscount}):null,
  printedHandEnergyDiscount,
  ...(distinctNameHandEnergy?{distinctNameHandEnergy:Object.freeze({...distinctNameHandEnergy})}:{}),
  ...(playBanOtherTrait?{playBanOtherTrait:Object.freeze({...playBanOtherTrait})}:{}),
  ...(playRequiresOtherTrait?{playRequiresOtherTrait:Object.freeze({...playRequiresOtherTrait})}:{}),
  ...(triggerLeaveRest?{triggerLeaveRest:Object.freeze({
   turn:triggerLeaveRest.turn,cause:triggerLeaveRest.cause,name:triggerLeaveRest.name,
   rest:triggerLeaveRest.rest,when:Object.freeze({...triggerLeaveRest.when})})}:{}),
  ...(whileFrontNameUnchosen?{whileFrontNameUnchosen:Object.freeze({name:whileFrontNameUnchosen.name})}:{}),
  ...(card.attackSilencesBlockTrigger===true?{attackSilencesBlockTrigger:true}:{}),
  ...(card.battleRetireSkipsOnRetire===true?{battleRetireSkipsOnRetire:true}:{}),
  ...(frontOwnTurnAura?{frontOwnTurnAura:Object.freeze({
   bp:frontOwnTurnAura.bp,bpWindow:frontOwnTurnAura.bpWindow})}:{}),
  ...(colorTriggerBpWindow?{colorTriggerBpWindow:Object.freeze({
   color:colorTriggerBpWindow.color,turn:colorTriggerBpWindow.turn,
   line:colorTriggerBpWindow.line,amount:colorTriggerBpWindow.amount})}:{}),
  ...(otherHandEnergyDiscount?{otherHandEnergyDiscount:Object.freeze({...otherHandEnergyDiscount})}:{}),
  ...(anyLineShiftOutsideMove?{anyLineShiftOutsideMove:Object.freeze({...anyLineShiftOutsideMove})}:{}),
  opponentFieldColorsHandEnergyDiscount:opponentFieldColorsHandEnergyDiscount?Object.freeze({
   amount:opponentFieldColorsHandEnergyDiscount.amount,
   colors:Object.freeze([...opponentFieldColorsHandEnergyDiscount.colors])}):null,
  activeExtraEnergy:card.activeExtraEnergy||0,
  ...(selfLineMoveGrant?{selfLineMoveGrant:Object.freeze({...selfLineMoveGrant})}:{}),
  ...(lineDirectionGrant?{lineDirectionGrant:Object.freeze({...lineDirectionGrant})}:{}),
  ...frontRules,
  ...(card.energyEndMayFront===true?{energyEndMayFront:true}:{}),
  ...(card.energyLineAttack===true?{energyLineAttack:true}:{}),
  ...(card.frontProtectsLowBp===3000?{frontProtectsLowBp:3000}:{}),
  ...(card.lineChangeBuff?{lineChangeBuff:Object.freeze({...card.lineChangeBuff})}:{}),
  ...(card.allZoneHandCountEnergyCut?{allZoneHandCountEnergyCut:Object.freeze({...card.allZoneHandCountEnergyCut})}:{}),
  ...(card.previousRaidHandApCut?{previousRaidHandApCut:Object.freeze({...card.previousRaidHandApCut})}:{}),
  ...(card.handBattleLock?{handBattleLock:Object.freeze({...card.handBattleLock})}:{}),
  ...(card.zeroGenFrontAura?{zeroGenFrontAura:Object.freeze({...card.zeroGenFrontAura})}:{}),
  ...(card.raidTurnImpact===1?{raidTurnImpact:1}:{}),
  ...(card.attackEndMassShift?{attackEndMassShift:Object.freeze({...card.attackEndMassShift})}:{}),
  ...(card.lineShiftRestOrDraw===true?{lineShiftRestOrDraw:true}:{}),
  ...(card.handOutsideFiresRetire===true?{handOutsideFiresRetire:true}:{}),
  ...(typeof card.unblockedByRaidedName==='string'?{unblockedByRaidedName:card.unblockedByRaidedName}:{}),
  ...(sameLineBlockPair?{sameLineBlockPair:Object.freeze({
   names:Object.freeze([...sameLineBlockPair.names]),atMost:sameLineBlockPair.atMost,
   atLeast:sameLineBlockPair.atLeast})}:{}),
  ...(previousHandApCut?{previousHandApCut:Object.freeze({...previousHandApCut})}:{}),
  ...(handOutsideByColorDraw?{handOutsideByColorDraw:Object.freeze({...handOutsideByColorDraw})}:{}),
  ...(card.unionEnergy?{unionEnergy:Object.freeze({
   names:Object.freeze([...card.unionEnergy.names]),trait:card.unionEnergy.trait,
   other:true,min:card.unionEnergy.min,extra:card.unionEnergy.extra})}:{}),
  ...(card.printedExtraEnergy===1?{printedExtraEnergy:1}:{}),
  ...(card.facedownUnderExtraEnergy===1?{facedownUnderExtraEnergy:1}:{}),
  frontGeneratesEnergy:card.frontGeneratesEnergy===true,
  battleRemoveInstead:card.battleRemoveInstead===true,
  battleEnergyInstead:card.battleEnergyInstead===true,
  ...(Number.isInteger(card.doubleAttackBpAtLeast)?{doubleAttackBpAtLeast:card.doubleAttackBpAtLeast}:{}),
  ...(card.energyAttackEndDiscardSwap===true?{energyAttackEndDiscardSwap:true}:{}),
  ...(card.effectRestWake?{effectRestWake:Object.freeze({line:'front',oncePerTurn:true})}:{}),
  ...(effectDrawActive?{effectDrawActive:Object.freeze({...effectDrawActive})}:{}),
  ...(card.attackEndMayRetire===true?{attackEndMayRetire:true}:{}),
  ...(card.namedLineEnterShift?{namedLineEnterShift:Object.freeze({...card.namedLineEnterShift})}:{}),
  ...(card.effectLeaveRestDeploy?{effectLeaveRestDeploy:Object.freeze({...card.effectLeaveRestDeploy})}:{}),
  ...(card.attackEndBottom?{attackEndBottom:Object.freeze({...card.attackEndBottom})}:{}),
  ...(card.battleLeaveRecover?{battleLeaveRecover:Object.freeze({...card.battleLeaveRecover})}:{}),
  ...(card.bounceImmuneWhen?{bounceImmuneWhen:Object.freeze({when:card.bounceImmuneWhen.when})}:{}),
  ...(card.watchUnblocked?{watchUnblocked:Object.freeze({...card.watchUnblocked})}:{}),
  ...(card.watchWinDraw?{watchWinDraw:Object.freeze({...card.watchWinDraw})}:{}),
  ...(card.effectWakeChoose?{effectWakeChoose:Object.freeze({...card.effectWakeChoose})}:{}),
  ...(card.oppCharacterChooseImmune===true?{oppCharacterChooseImmune:true}:{}),
  ...(card.mayReduceDamageToOne===true?{mayReduceDamageToOne:true}:{}),
  ...(card.raidImpactNull===true?{raidImpactNull:true}:{}),
  ...(card.battleLoseToOppDeckBottom===true?{battleLoseToOppDeckBottom:true}:{}),
  ...(card.rewriteBasaraHandLoss===true?{rewriteBasaraHandLoss:true}:{}),
  ...(card.playMinLiveBp?{playMinLiveBp:Object.freeze({...card.playMinLiveBp})}:{}),
  ...(card.raidLeaveWatch?{raidLeaveWatch:Object.freeze({...card.raidLeaveWatch})}:{}),
  ...(card.allColors===true?{allColors:true}:{}),
  energyLineAttackEndSwap:card.energyLineAttackEndSwap===true,
  ...(typeof card.frontAttackEndNamedSwap==='string'?{frontAttackEndNamedSwap:card.frontAttackEndNamedSwap}:{}),
  ...(card.attackWinLookBuff?{attackWinLookBuff:Object.freeze({count:2,bp:1000})}:{}),
  colorTriggerFieldSubstitution,
  conditionalTraitEnergy:conditionalTraitEnergy?Object.freeze({...conditionalTraitEnergy}):null,
  passiveBonuses:passiveBonuses||Object.freeze([]),
  blockBpRestriction:blockBpRestriction?Object.freeze({
   relation:blockBpRestriction.relation,bp:blockBpRestriction.bp,
   condition:blockBpRestriction.condition?Object.freeze({
    ...blockBpRestriction.condition,
    ...(Array.isArray(blockBpRestriction.condition.names)?
     {names:Object.freeze([...blockBpRestriction.condition.names])}:{}),
    ...(Array.isArray(blockBpRestriction.condition.energies)?
     {energies:Object.freeze([...blockBpRestriction.condition.energies])}:{})}):null}):null,
  attackAid:attackAid?Object.freeze({
   trait:attackAid.trait,maxPrintedBp:attackAid.maxPrintedBp,
   options:Object.freeze(attackAid.options.map(o=>Object.freeze({...o})))}):null,
  attackWinRecover:attackWinRecover?Object.freeze({...attackWinRecover}):null,
  attackWinDraw:attackWinDraw?Object.freeze({count:attackWinDraw.count,
   ...(attackWinDraw.optional===true?{optional:true}:{}),
   ...(attackWinDraw.sides?{sides:attackWinDraw.sides}:{}),
   ...(attackWinDraw.condition?{condition:Object.freeze({...attackWinDraw.condition})}:{})}):null,
  ...(card.cannotAttack===true?{cannotAttack:true}:{}),
  ...(Array.isArray(card.battleRequiresAnyName)?{battleRequiresAnyName:Object.freeze([...card.battleRequiresAnyName])}:{}),
  ...(card.blockSkipsNextActive===true?{blockSkipsNextActive:true}:{}),
  ...(card.handEnergyWhileActivateMain?{handEnergyWhileActivateMain:Object.freeze({...card.handEnergyWhileActivateMain})}:{}),
  attackEndRestPrintedBp:Number.isInteger(attackEndRestPrintedBp)?attackEndRestPrintedBp:null,
  conditionalImpactBpAtLeast:card.conditionalImpactBpAtLeast??null,
  attackEndSwap:attackEndSwap?Object.freeze({
   color:attackEndSwap.color,types:Object.freeze([...attackEndSwap.types]),
   minDistinctNames:attackEndSwap.minDistinctNames}):null,
  fieldTraitEnergyDiscount:fieldTraitEnergyDiscount?Object.freeze({...fieldTraitEnergyDiscount}):null,
  energyAttackSwap:energyAttackSwap?Object.freeze({...energyAttackSwap}):null,
  frontRetireHandGrant:frontRetireHandGrant?Object.freeze({...frontRetireHandGrant}):null,
  otherOwnBattleWonDamageTwo:card.otherOwnBattleWonDamageTwo===true,
  attackWinActiveOnce:card.attackWinActiveOnce==='name'?'name':null,
  selectionHandDiscardTax:selectionHandDiscardTax?
   Object.freeze({...selectionHandDiscardTax,
    sourceTypes:Object.freeze([...selectionHandDiscardTax.sourceTypes])}):null,
  impactNull:card.impactNull===true,
  oppTurnWard:oppTurnWard,
  ...(fieldLeaveThenDeploy?{fieldLeaveThenDeploy:Object.freeze({...fieldLeaveThenDeploy})}:{}),
  ...(getInsteadRestDeploy?{getInsteadRestDeploy:Object.freeze({...getInsteadRestDeploy})}:{}),
  ...(triggerSwapToGet?{triggerSwapToGet:Object.freeze({...triggerSwapToGet,from:Object.freeze([...triggerSwapToGet.from])})}:{}),
  raidTopRetireInstead:raidTopRetireInstead,
  ...(facedownCountGrants?{facedownCountGrants:Object.freeze(facedownCountGrants.map(g=>Object.freeze({...g})))}:{}),
  ...(facedownTriggerImmuneAt?{facedownTriggerImmuneAt}:{}),
  ...(outsideCountGrants?{outsideCountGrants:Object.freeze(outsideCountGrants.map(g=>Object.freeze({...g})))}:{}),
  ...(energyWakeNamed?{energyWakeNamed:Object.freeze({...energyWakeNamed})}:{}),
  ...(playRequiresNameOrIncludes?{playRequiresNameOrIncludes:Object.freeze({...playRequiresNameOrIncludes})}:{}),
  raidImpactNull:card.raidImpactNull===true,
  ...(card.alsoEvent===true?{alsoEvent:true}:{}),
  unblockedRestFront:card.unblockedRestFront===true,
  opponentRestImmune:card.opponentRestImmune===true,
  opponentBounceImmune:card.opponentBounceImmune===true,
  battleLoseToHand:card.battleLoseToHand==='ownTurn'?'ownTurn':card.battleLoseToHand===true,
  ...(oppEffectLeave?{oppEffectLeave:Object.freeze({...oppEffectLeave,
   ...(oppEffectLeave.excludeNames?{excludeNames:Object.freeze([...oppEffectLeave.excludeNames])}:{})})}:{}),
  raidHostAny:card.raidHostAny===true,
  blockRaidBp:blockRaidBp?Object.freeze({plain:blockRaidBp.plain,raid:blockRaidBp.raid}):null,
  ...(frontLowBpShield?{frontLowBpShield:Object.freeze({maxPrintedBp:frontLowBpShield.maxPrintedBp})}:{}),
  ...(Number.isInteger(card.eventTurnBlockAtMost)?{eventTurnBlockAtMost:card.eventTurnBlockAtMost}:{}),
  mustBlock:card.mustBlock===true,
  bpDownImmune:card.bpDownImmune===true,
  raidHandLeaveReplace:raidHandLeaveReplace?Object.freeze({...raidHandLeaveReplace}):null,
  raidHandApDiscount:raidHandApDiscount?Object.freeze({...raidHandApDiscount}):null,
  playRequiresOwnName,
  playRequiresFrontName,
  ...(playRequiresNameIncludes?{playRequiresNameIncludes:Object.freeze({
   zone:playRequiresNameIncludes.zone,
   names:Object.freeze([...playRequiresNameIncludes.names])})}:{}),
  ...(playLifeAtMost!==null?{playLifeAtMost}:{}),
  playRequiresNameOrRaidBase,
  playRequiresAllNames,
  ...(playRequiresAnyNames?{playRequiresAnyNames:Object.freeze([...playRequiresAnyNames])}:{}),
  ...(frontRemovedUse?{frontRemovedUse:Object.freeze({...frontRemovedUse})}:{}),
  ...(card.frontNameRemoveShield==='悪魔ほむら'?{frontNameRemoveShield:'悪魔ほむら'}:{}),
  ...(card.lifeToHandDoubleAttack===true?{lifeToHandDoubleAttack:true}:{}),
  ...(card.girlNameUnblockedDraw===2?{girlNameUnblockedDraw:2}:{}),
  handUseOncePerName,
  ...(playApCutOnChosenName?{playApCutOnChosenName:Object.freeze({...playApCutOnChosenName})}:{}),
  removeUnlessUsed,
  useToRemoved,
  removedMain:removedMain?Object.freeze({...removedMain}):null,
  bpPerOwnRaid,
  extraRaidHost:extraRaidHost?Object.freeze({
   names:Object.freeze([...extraRaidHost.names]),blockedByName:extraRaidHost.blockedByName}):null,
  mutualPlayBan,
  handFieldEnergyAura:handFieldEnergyAura?Object.freeze({...handFieldEnergyAura}):null,
  lineShiftOutsideMove:lineShiftOutsideMove?Object.freeze({...lineShiftOutsideMove}):null,
  frontPrintedEnergyAura:frontPrintedEnergyAura?Object.freeze({...frontPrintedEnergyAura}):null,
  chainRaidOnly:chainRaid,
  chainRaidNoSameTurn:chainRaid,
  chainRaidUnique:chainRaid,
  oppEffectUntargetable:card.oppEffectUntargetable===true,
  energyLineForbidden:card.energyLineForbidden===true,
  ...(card.aotHook===true?{aotHook:true}:{}),
  ...(card.kmrHook===true?{kmrHook:true}:{}),
  ...(card.kmr2Hook===true?{kmr2Hook:true}:{}),
  ...(card.csmHook===true?{csmHook:true}:{}),
  ...(card.raidNameIncludes===true?{raidNameIncludes:true}:{}),
  ...(typeof card.raidNameAlsoIncludes==='string'?{raidNameAlsoIncludes:card.raidNameAlsoIncludes}:{}),
  ...(typeof card.raidHostNameIncludes==='string'?{raidHostNameIncludes:card.raidHostNameIncludes}:{}),
  ...(card.raidOnlyEntry===true?{raidOnlyEntry:true}:{}),
  ...(card.allyRaidAttackEnd?{allyRaidAttackEnd:Object.freeze({...card.allyRaidAttackEnd,includes:Object.freeze([...card.allyRaidAttackEnd.includes])})}:{}),
  ...(card.attackEndRetireSelfThen?{attackEndRetireSelfThen:Object.freeze({...card.attackEndRetireSelfThen,then:Object.freeze({...card.attackEndRetireSelfThen.then})})}:{}),
  ...(card.handApDiscountWhileNameIncludes?{handApDiscountWhileNameIncludes:Object.freeze({...card.handApDiscountWhileNameIncludes})}:{}),
  ...(card.handApDiscountWhileFrontNameIncludes?{handApDiscountWhileFrontNameIncludes:Object.freeze({...card.handApDiscountWhileFrontNameIncludes})}:{}),
  ...(card.outsideNameLeaveToHand?{outsideNameLeaveToHand:Object.freeze({...card.outsideNameLeaveToHand})}:{}),
  ...(card.frontPrintedWard?{frontPrintedWard:Object.freeze({...card.frontPrintedWard})}:{}),
  ...(card.frontNamedLeaveInstead?{frontNamedLeaveInstead:Object.freeze({...card.frontNamedLeaveInstead})}:{}),
  ...(card.outsideUnionPlay?{outsideUnionPlay:Object.freeze({...card.outsideUnionPlay})}:{}),
  ...(card.unraidedReadyOnBlock?{unraidedReadyOnBlock:card.unraidedReadyOnBlock}:{}),
  ...(card.unraidedAttackDamage?{unraidedAttackDamage:card.unraidedAttackDamage}:{}),
  ...(card.raidBanOtherTrait?{raidBanOtherTrait:Object.freeze({...card.raidBanOtherTrait})}:{}),
  ...(card.attackEndProgram?{attackEndProgram:Object.freeze(card.attackEndProgram.map(op=>Object.freeze({...op})))}:{}),
  ...(card.outsideChainRaid?{outsideChainRaid:Object.freeze({...card.outsideChainRaid})}:{}),
  ...(typeof card.unblockedIfName==='string'?{unblockedIfName:card.unblockedIfName}:{}),
  ownEffectMoveOnly:card.ownEffectMoveOnly===true,
  ownEffectActiveOnly:card.ownEffectActiveOnly===true,
  attackLoseStay:card.attackLoseStay?Object.freeze({bp:2000}):null,
  outsideRaidReturn:outsideRaidReturn?Object.freeze({
   once:'name',names:Object.freeze([...outsideRaidReturn.names])}):null,
  attackDeckAtMost:card.attackDeckAtMost||0,
  attackRequiresName:card.attackRequiresName||null,
  ownTurnImpact:card.ownTurnImpact||0,
  raidOwnTurnImpact:card.raidOwnTurnImpact||0,
  raidExtraDamage:card.raidExtraDamage||0,
  raidOppEffectUntargetable:card.raidOppEffectUntargetable===true,
  noOwnFieldTypeHandDiscount,
  facedownUnderEnergy:card.facedownUnderEnergy||0,
  retireCapture:card.retireCapture===true,
  raidAttach:raidAttach?Object.freeze({
   ...raidAttach,baseNames:Object.freeze([...raidAttach.baseNames])}):null,
  raidWitness:raidWitness?Object.freeze({...raidWitness}):null,
  handApDiscountWhileName:handApDiscountWhileName?Object.freeze({...handApDiscountWhileName}):null,
  handApDiscountWhileFrontName:handApDiscountWhileFrontName?Object.freeze({...handApDiscountWhileFrontName}):null,
  handApDiscountWhileAllNames:handApDiscountWhileAllNames?Object.freeze({
   names:Object.freeze([...handApDiscountWhileAllNames.names]),amount:1}):null,
  eventHandApWhileAllNames:eventHandApWhileAllNames?Object.freeze({
   names:Object.freeze([...eventHandApWhileAllNames.names]),amount:2}):null,
  handApDiscountWhileAnyNames:handApDiscountWhileAnyNames?Object.freeze({
   names:Object.freeze([...handApDiscountWhileAnyNames.names]),amount:1}):null,
  printedImpact:card.printedImpact===1?1:0,
  ...(card.alsoRequiredEnergy===5?{alsoRequiredEnergy:5}:{}),
  raidImpact:card.raidImpact===1?1:0,
  ...(card.raidImpactIfOthers?{raidImpactIfOthers:Object.freeze({min:card.raidImpactIfOthers.min,
    anyOf:Object.freeze(card.raidImpactIfOthers.anyOf.map(f=>Object.freeze({...f})))})}:{}),
  handRevealCharacterBp:handRevealCharacterBp===4000?4000:0,
  ...(handBpMayWhileFront===1000?{handBpMayWhileFront:1000}:{}),
  ...(substituteOppRetire?{substituteOppRetire:Object.freeze(substituteOppRetire.turn==='own'
   ?{name:substituteOppRetire.name,turn:'own',line:'front',active:true}
   :substituteOppRetire.turn==='any'
   ?{name:substituteOppRetire.name,turn:'any',line:'front'}
   :{name:substituteOppRetire.name})}:{}),
  printedAttackDamage:card.printedAttackDamage===2?2:1,
  raidAttackDamage:card.raidAttackDamage===3?3:card.raidAttackDamage===2?2:0,
  readyOnAttackCount:card.readyOnAttackCount===1?1:0,
  readyOnBlockCount:card.readyOnBlockCount===1?1:0,
  frontMustAttackIfName:frontMustAttackIfName?Object.freeze({name:frontMustAttackIfName.name}):null,
  attackWinHandRest:attackWinHandRest?Object.freeze({minBp:attackWinHandRest.minBp,restBp:attackWinHandRest.restBp}):null,
  oppEffectRetireInstead:oppEffectRetireInstead?Object.freeze({...oppEffectRetireInstead}):null,
  implementation:implemented,
  moveObserver:moveObserver?Object.freeze({op:moveObserver.op,
   when:validateCompletedMoveCondition(moveObserver.when),
   ...(moveObserver.once==='name'?{once:'name',draw:moveObserver.draw}:{})}):null,
  moveTriggers:Object.freeze(moveTriggers.map(x=>Object.freeze({
   when:validateCompletedMoveCondition(x.when),
   then:Object.freeze(x.then.map(op=>Object.freeze({...op})))
  }))),
  effects:Object.freeze(Object.fromEntries(Object.entries(effects)
   .map(([k,v])=>[k,Object.freeze(v.map(e=>Object.freeze({
    ...e,...(e.filter?{filter:Object.freeze({...e.filter})}:{}),
    ...(e.filters?{filters:Object.freeze(e.filters.map(f=>Object.freeze({...f})))}:{}),
    ...(e.names?{names:Object.freeze([...e.names])}:{}),
    ...(e.options?{options:Object.freeze(e.options.map(o=>Object.freeze({
     ...o,...(Array.isArray(o.then)?{then:Object.freeze(o.then.map(child=>Object.freeze({
      ...child,...(child.filter?{filter:Object.freeze({...child.filter})}:{})
     })))}:{})
    })))}:{}) ,
    ...(e.then?{then:Object.freeze(e.then.map(child=>Object.freeze({
      ...child,...(child.filter?{filter:Object.freeze({...child.filter})}:{}),
      ...(child.filters?{filters:Object.freeze(child.filters.map(f=>Object.freeze({...f})))}:{})
    })))}:{}),
    ...(e.branches?{branches:Object.freeze(e.branches.map(b=>Object.freeze({
     name:b.name,then:Object.freeze(b.then.map(child=>Object.freeze({...child})))
    })))}:{}),
    ...(e.upgrade?{upgrade:Object.freeze({...e.upgrade})}:{}),
    ...(e.whenDistinct?{whenDistinct:Object.freeze({...e.whenDistinct})}:{}),
    ...(e.when&&typeof e.when==='object'?{when:Object.freeze({...e.when,
     ...(e.when.names?{names:Object.freeze([...e.when.names])}:{})})}:{}),
    ...(e.instead&&typeof e.instead==='object'?{instead:Object.freeze({...e.instead,
     when:e.instead.when&&typeof e.instead.when==='object'?Object.freeze({...e.instead.when,
      ...(e.instead.when.names?{names:Object.freeze([...e.instead.when.names])}:{})}):e.instead.when})}:{}),
    ...(e.nameLadder?{nameLadder:Object.freeze({
     zone:e.nameLadder.zone,names:Object.freeze([...e.nameLadder.names]),
     steps:Object.freeze(e.nameLadder.steps.map(step=>Object.freeze({...step})))})}:{}),
    ...(e.energyIfHand?{energyIfHand:Object.freeze({...e.energyIfHand})}:{})
   })))]))) ,
  ...(absentFieldName?{absentFieldName:Object.freeze({
   absent:absentFieldName.absent,name:absentFieldName.name})}:{})
 });
 if(!absentFieldName)return printed;
 const chantIdentity=Object.freeze({...printed,name:absentFieldName.name,
  absentFieldName:null,chantIdentity:null});
 return Object.freeze({...printed,chantIdentity});
}
export function createUniversalPack({id,cards,version='0.1.0',restrictColors=false}={}){
 if(typeof id!=='string'||!id.trim()||!Array.isArray(cards)||!cards.length)
  throw Error('A title ID and explicit cards are required');
 if(typeof version!=='string'||!version.trim())throw Error('Pack version required');
 const normalized=cards.map(c=>normalize(c,id));
 const identifiers=normalized.map(c=>c.id);
 if(new Set(identifiers).size!==identifiers.length)throw Error('Duplicate card ID in '+id);
 return Object.freeze({kind:'ua-v2-pack',id,version,restrictColors:!!restrictColors,
  cards:Object.freeze(Object.fromEntries(normalized.map(c=>[c.id,c])))});
}
export function validateUniversalDeck(pack,counts){
 if(pack?.kind!=='ua-v2-pack')return ['Universal v2 pack required'];
 if(!counts||typeof counts!=='object'||Array.isArray(counts))return ['Invalid deck format'];
 const errors=[];let total=0;const colors=new Set();
 const triggerLimits={final:0,color:0,special:0};
 for(const [id,num] of Object.entries(counts)){
  if(!own(pack.cards,id)){errors.push('Unregistered/unsupported card: '+id);continue;}
  const limit=Math.max(4,pack.cards[id].maxCopies);
  if(!integer(num)||num>limit){errors.push(id+' exceeds 0–'+limit+' copies');continue;}
  total+=num;
  if(num>pack.cards[id].maxCopies){errors.push(id+' exceeds 0–'+pack.cards[id].maxCopies+' copies');continue;}
  if(num){const c=pack.cards[id];colors.add(c.color);if(Object.prototype.hasOwnProperty.call(triggerLimits,c.trigger))triggerLimits[c.trigger]+=num;}
 }
 if(total!==50)errors.push('Deck must have exactly 50 cards (found '+total+')');
 if(pack.restrictColors&&colors.size>1)errors.push('Deck colors must match');
 for(const [type,n] of Object.entries(triggerLimits))if(n>4)errors.push(type.toUpperCase()+' Trigger limit exceeded');
 return errors;
}
