// UA01BT/CGH-1. Japanese printed names are rule keys.
const euphemia='ユーフェミア・リ・ブリタニア';
const greenTrigger = {op:'deployHandCharacter', color:'green', maxEnergy:2, ap:1};
const character = {field:'type', value:'character'};
const onPlay = (...steps) => ({effects:{onPlay:steps}});

export const green = {
  34: {implementation:'vanilla'},
  35: {triggerEffect:greenTrigger, ...onPlay({op:'draw', count:1})},
  36: {step:true, moveFrontOnNamedRetirement:euphemia},
  37: {mainAbility:{op:'restSelfBuffOther', bp:1000}},
  38: {implementation:'vanilla'},
  39: {triggerEffect:greenTrigger, ...onPlay({
    op:'deployOwnHandRest', type:'character', color:'green', energy:2, ap:1, max:1
  })},
  40: onPlay(
    {op:'lookTopScript', count:3, rest:'bottom', takes:[{to:'hand', max:1, publish:false, mandatory:true}]},
    {op:'nextEligibleHandPlayApDiscount', filter:{cardType:'event'}}
  ),
  41: onPlay({op:'buffOwnField', filter:character, bp:1000, optional:true, excludeSelf:true}),
  42: {activeExtraEnergy:1},
  43: onPlay({op:'bounceOwnOtherUnderEnergy', energy:1}),
  44: {implementation:'vanilla'},
  45: {mainAbility:{
    op:'restSelfGeneratedEnergyRetireEndMain', lines:'field', oncePerTurn:true, extraEnergy:1
  }},
  46: {frontHandEventWardExceptName:euphemia},
  47: {step:true},
  48: onPlay({
    op:'searchTopOneBottomDiscard', count:5, logic:'any',
    filters:[{field:'trait', value:'KMF'}, {field:'trait', value:'KGF'},
      {field:'name', value:'特派ヘッドトレーラー'}]
  }),
  49: {opponentFieldColorsHandEnergyDiscount:{colors:['purple','red'], amount:1}},
  50: {impactNull:true},
  51: {step:true},
  52: {step:true, readyOnBlockCount:1},
  53: {bpPerOtherFront:500},
  54: {ownTurnFrontNotOutnumberedBp:1000},
  // Raid frames are gated by their individual features in raid-box.mjs.
  55: {raidName:'コーネリア・リ・ブリタニア', ...onPlay({
    op:'lookFiltered', count:5, from:'top', rest:'bottom',
    takes:[{max:1, publish:false, type:'character', color:'green', energyAtMost:2, ap:1, place:'rest'}]
  })},
  56: {raidTrait:'親衛隊', bpPerOtherFront:500, conditionalImpactBpAtLeast:4000},
  57: {raidTrait:'純血派', readyOnBlockCount:1,
    passiveBonuses:[{condition:{kind:'selfOnField', turn:'any'}, bp:1000}]},
  58: {raidName:'ジェレミア・ゴットバルト', step:true, ...onPlay({
    op:'recoverOutsideAny', zone:'outside', max:1, optional:true,
    anyOf:[character], excludeName:'ジークフリート'
  })},
  59: {raidName:'枢木 スザク', printedAttackDamage:2, effects:{
    onPlay:[{op:'buffSelfUntilNextOwnStart', bp:1000}], onRetire:[{op:'returnRaidBottomToHand'}]
  }},
  60: {raidName:'枢木 スザク', printedAttackDamage:2, raidImpact:1,
    ...onPlay({op:'retireOppFrontOneUnderBp', bp:5000, optional:true})},
  61: {mainAbility:{op:'discardHandGainEnergy', oncePerTurn:true, discardCount:1, extraEnergy:2}},
  62: onPlay({op:'recoverAp', count:2}),
  // JP erratum, Q385. Only the second name permits a substring match.
  63: {triggerEffect:{op:'retireOppFront'}, ...onPlay({
    op:'retireOppFrontUnderBp', bp:3000, mandatory:true, bonusBp:5000,
    bonusNameOrIncludes:{name:'枢木 スザク', includes:'ランスロット'}
  })},
  64: onPlay(
    {op:'buffOwnTraitAllTurn', trait:'神聖ブリタニア帝国', bp:1000},
    {op:'grantFrontTraitImpactPlus', amount:1},
    {op:'drawIfOwnName', name:'シャルル・ジ・ブリタニア', count:1}
  ),
  65: onPlay({op:'buffOwnField', zone:'front', filter:character,
    optional:false, excludeSelf:false, bp:3000}),
  66: onPlay({op:'searchTopTraitOrEventAp', count:5, characterOrName:'特派ヘッドトレーラー',
    trait:'KMF', alsoTrait:'KGF'}),
  67: {triggerEffect:{op:'retireOppFront'}, ...onPlay({
    op:'retireOppFrontUnderBp', bp:1000, perOwnFront:1000, mandatory:true
  })}
};
