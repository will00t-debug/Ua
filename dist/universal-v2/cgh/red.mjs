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

export const red={
 68:{impactNull:true},
 69:{implementation:'vanilla'},
 71:{effects:{onAttack:[{op:'buffSelf',bp:1000}]}},
 72:{implementation:'vanilla'},
 73:{triggerEffect:redColorTrigger(),effects:{onPlay:[{
  op:'deployOwnHandRest',type:'character',color:'red',energy:2,ap:1,max:1
 }]}},
 75:{effects:{onPlay:[drawDiscard()]}},
 // Q136–137: the two names grant separate, non-stacking bonuses.
 76:{passiveBonuses:[pizzaBonus('宅配ピザ'),pizzaBonus('巨大ピザ')]},
 78:{step:true},
 79:{mainAbility:{op:'restSelfGainEnergyRetireEndMain',lines:'field',
  oncePerTurn:true,extraEnergy:1}},
 80:{mainAbility:restForDraw()},
 // 081's main is outside the Raid box, its entry is inside.
 81:{raidName:'シャーリー・フェネット',mainAbility:restForDraw(),
  effects:{onPlay:[{op:'recoverOutsideFiltered',color:'red',type:'event',max:1,optional:true}]}},
 82:{activeExtraEnergy:1},
 85:{opponentFieldColorsHandEnergyDiscount:{colors:['purple','green'],amount:1}},
 86:{effects:{onPlay:[{op:'buffOwnField',filter:{field:'type',value:'character'},
  bp:1000,optional:true,excludeSelf:true}]}},
 87:{effects:{onAttack:[drawDiscard()]}},
 88:{effects:{onPlay:[{op:'searchTopOneBottomDiscard',count:5,
  filter:{field:'colorAndType',value:'red:event'}}]}},
 89:{effects:{onPlay:[{op:'bounceOwnOtherUnderEnergy',energy:1}]}},
 90:{implementation:'vanilla'},
 91:{triggerEffect:redColorTrigger(),effects:{onPlay:[findPizza()]}},
 93:{raidTrait:school,step:true,effects:{onPlay:[findPizza()]}},
 95:{effects:{onPlay:[{op:'recoverAp',count:2}]}},
 96:{effects:{onPlay:[{op:'searchTopUpToTwoBottom',count:4,max:2,rest:'bottom',
  logic:'all',filters:[{field:'trait',value:school},{field:'type',value:'character'}]}]}},
 99:{effects:{onPlay:[{op:'buffOwnField',filter:{field:'type',value:'character'},
  bp:1000,optional:false,excludeSelf:false},{op:'recoverAp',count:1}]}},
 100:{effects:{onPlay:[drawDiscard(),{op:'recoverAp',count:1}]}}
};
