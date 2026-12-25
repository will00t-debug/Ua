// UA01BT/CGH-1-068 through 100, only fully matched shared V2 effects.
// The Japanese names and traits are keys in the printed card definitions.
const school='アッシュフォード学園';
const drawDiscard=()=>({op:'drawDiscard',count:1});
const restForDraw=()=>({op:'restSelfThen',frontOnly:false,then:[drawDiscard()]});
const redColorTrigger=()=>({op:'retireOppFrontUnderBp',bp:2500});
const findPizza=()=>({op:'searchTopOneBottomDiscard',count:7,
 filter:{field:'trait',value:'ピザ'},discard:false});
const pizzaBonus=name=>({condition:{kind:'ownOutsideNamedCountAtLeast',
 turn:'any',min:1,names:[name]},bp:500});

const pizzaCount=(min,turn='any')=>({kind:'ownOutsideTraitCountAtLeast',turn,trait:'ピザ',min});
const removeFront=spec=>({triggerEffect:{op:'retireOppFront'},
 effects:{onPlay:[{op:'retireOppFrontUnderBp',bp:3000,bonusBp:5000,mandatory:true,...spec}]}});

export const red={
 68:{impactNull:true},
 69:{implementation:'vanilla'},
 // Q134: the two activations spend AP and track their per-card limits independently.
 70:{printedMains:[
  {id:'apDraw',op:'payApDraw',draw:1,oncePerTurn:true},
  {id:'apBuff',op:'payApBuffOther',bp:1000,oncePerTurn:true}
 ]},
 71:{effects:{onAttack:[{op:'buffSelf',bp:1000}]}},
 72:{implementation:'vanilla'},
 73:{triggerEffect:redColorTrigger(),effects:{onPlay:[{
  op:'deployOwnHandRest',type:'character',color:'red',energy:2,ap:1,max:1
 }]}},
 // Q135: the attack checks current BP, independent of printed BP.
 74:{raidName:'枢木 スザク',raidImpact:1,effects:{onAttack:[{
  op:'oncePerTurnGate',scope:'card',optional:false,
  then:[{op:'activeOwnOther',optional:true,bpAtMost:3000}]
 }]}},
 75:{effects:{onPlay:[drawDiscard()]}},
 // Q136–137: the two names grant separate, non-stacking bonuses.
 76:{passiveBonuses:[pizzaBonus('宅配ピザ'),pizzaBonus('巨大ピザ')]},
 // Q138: cumulative, live thresholds, with entry readiness checked at entry only.
 77:{passiveBonuses:[
  {condition:pizzaCount(2),enterActive:true},
  {condition:pizzaCount(4),impact:1},
  {condition:pizzaCount(6,'own'),doubleAttack:true,bp:1000}
 ]},
 78:{step:true},
 79:{mainAbility:{op:'restSelfGainEnergyRetireEndMain',lines:'field',
  oncePerTurn:true,extraEnergy:1}},
 80:{mainAbility:restForDraw()},
 // 081's main is outside the Raid box, its entry is inside.
 81:{raidName:'シャーリー・フェネット',mainAbility:restForDraw(),
  effects:{onPlay:[{op:'recoverOutsideFiltered',color:'red',type:'event',max:1,optional:true}]}},
 82:{activeExtraEnergy:1},
 83:{printedMains:[{id:'blockCeiling',op:'grantBlockAtLeast',bp:4000,oncePerTurn:true}]},
 84:{mainAbility:{op:'restBuffOtherImpact',bpAtMost:3000,bp:1000,impactPlus:1}},
 85:{opponentFieldColorsHandEnergyDiscount:{colors:['purple','green'],amount:1}},
 86:{effects:{onPlay:[{op:'buffOwnField',filter:{field:'type',value:'character'},
  bp:1000,optional:true,excludeSelf:true}]}},
 87:{effects:{onAttack:[drawDiscard()]}},
 88:{effects:{onPlay:[{op:'searchTopOneBottomDiscard',count:5,
  filter:{field:'colorAndType',value:'red:event'}}]}},
 89:{effects:{onPlay:[{op:'bounceOwnOtherUnderEnergy',energy:1}]}},
 90:{implementation:'vanilla'},
 91:{triggerEffect:redColorTrigger(),effects:{onPlay:[findPizza()]}},
 92:{raidName:'ルルーシュ・ランペルージ',effects:{onPlay:[{
  op:'retireOppFrontUnderBp',bp:2000,bonusBp:4000,bonusOutsideEvents:4,optional:true
 }]}},
 93:{raidTrait:school,step:true,effects:{onPlay:[findPizza()]}},
 94:{enterAlwaysActive:true,mainAbility:{op:'restActiveEntryTrait',trait:school,bpAtMost:3000}},
 95:{effects:{onPlay:[{op:'recoverAp',count:2}]}},
 96:{effects:{onPlay:[{op:'searchTopUpToTwoBottom',count:4,max:2,rest:'bottom',
  logic:'all',filters:[{field:'trait',value:school},{field:'type',value:'character'}]}]}},
 97:removeFront({bonusOutsideEvents:3}),
 98:removeFront({bonusOppLifeAtMost:4}),
 99:{effects:{onPlay:[{op:'buffOwnField',filter:{field:'type',value:'character'},
  bp:1000,optional:false,excludeSelf:false},{op:'recoverAp',count:1}]}},
 100:{effects:{onPlay:[drawDiscard(),{op:'recoverAp',count:1}]}}
};
