// UA01BT/CGH-1. Japanese printed names are rule keys. Only complete profiles
// go here. The catalog keeps the remaining prints out of the playable pack.
const greenTrigger = {op:'deployHandCharacter', color:'green', maxEnergy:2, ap:1};
const character = {field:'type', value:'character'};
const onPlay = (...steps) => ({effects:{onPlay:steps}});

export const green = {
  34: {implementation:'vanilla'},
  35: {triggerEffect:greenTrigger, ...onPlay({op:'draw', count:1})},
  37: {mainAbility:{op:'restSelfBuffOther', bp:1000}},
  38: {implementation:'vanilla'},
  39: {triggerEffect:greenTrigger, ...onPlay({
    op:'deployOwnHandRest', type:'character', color:'green', energy:2, ap:1, max:1
  })},
  41: onPlay({op:'buffOwnField', filter:character, bp:1000, optional:true, excludeSelf:true}),
  42: {activeExtraEnergy:1},
  43: onPlay({op:'bounceOwnOtherUnderEnergy', energy:1}),
  44: {implementation:'vanilla'},
  45: {mainAbility:{
    op:'restSelfGeneratedEnergyRetireEndMain', lines:'field', oncePerTurn:true, extraEnergy:1
  }},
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
  // These four cards are gated by their individual features in raid-box.mjs.
  55: {raidName:'コーネリア・リ・ブリタニア', ...onPlay({
    op:'lookFiltered', count:5, from:'top', rest:'bottom',
    takes:[{max:1, publish:false, type:'character', color:'green', energyAtMost:2, ap:1, place:'rest'}]
  })},
  57: {raidTrait:'純血派', readyOnBlockCount:1,
    passiveBonuses:[{condition:{kind:'selfOnField', turn:'any'}, bp:1000}]},
  58: {raidName:'ジェレミア・ゴットバルト', step:true, ...onPlay({
    op:'recoverOutsideAny', zone:'outside', max:1, optional:true,
    anyOf:[character], excludeName:'ジークフリート'
  })},
  60: {raidName:'枢木 スザク', printedAttackDamage:2, raidImpact:1,
    ...onPlay({op:'retireOppFrontOneUnderBp', bp:5000, optional:true})},
  61: {mainAbility:{op:'discardHandGainEnergy', oncePerTurn:true, discardCount:1, extraEnergy:2}},
  62: onPlay({op:'recoverAp', count:2}),
  // JP erratum, Q385. Only the second name permits a substring match.
  63: {triggerEffect:{op:'retireOppFront'}, ...onPlay({
    op:'retireOppFrontUnderBp', bp:3000, mandatory:true, bonusBp:5000,
    bonusNameOrIncludes:{name:'枢木 スザク', includes:'ランスロット'}
  })},
  65: onPlay({op:'buffOwnField', zone:'front', filter:character,
    optional:false, excludeSelf:false, bp:3000})
};
