// JP UA01BT 001–033 and UA01ST 101–109. Unmatched prints stay catalog-only.
const lelouch='ルルーシュ・ランペルージ';
const knights='黒の騎士団';
const character={field:'type',value:'character'};
const vanilla={implementation:'vanilla'};
const onPlay=(...steps)=>({effects:{onPlay:steps}});
const rest=step=>({op:'restSelfThen',frontOnly:false,then:[step]});
const down=bp=>onPlay({op:'enemyBpDown',bp,optional:true,zone:'front'});
const draw=count=>({op:'draw',count});

export const purple={
 1:{activeExtraEnergy:1},
 2:vanilla,
 3:{triggerEffect:{op:'deployOutsideCharacter',color:'purple',maxEnergy:2,ap:1,frontOnly:true},
    passiveBonuses:[{bp:1000,condition:{kind:'ownNameExists',name:lelouch,zone:'field',excludeSelf:false,turn:'own'}}]},
 4:onPlay({op:'searchTopOneBottomDiscard',count:5,filter:{field:'nameIncludes',value:'紅蓮'},discard:false}),
 5:{mainAbility:{op:'restSelfGainEnergyRetireEndMain',lines:'field',oncePerTurn:true,extraEnergy:1}},
 6:{impactNull:true,effects:{onRetire:[draw(1)]}},
 8:onPlay({op:'bounceOwnOtherUnderEnergy',energy:1}),
 9:{nameAliases:[lelouch]},
 10:{opponentFieldColorsHandEnergyDiscount:{colors:['green','red'],amount:1}},
 11:onPlay({op:'peekTopOrBottom'}),
 12:vanilla,
 14:{mainAbility:{op:'restRetireRecoverTrait',trait:'KMF'}},
 15:onPlay({op:'grantOwnBlockAtMost',bp:2000,optional:true}),
 16:down(1000),
 17:{blockBpRestriction:{relation:'atLeast',bp:3500,condition:null},
     effects:{onPlay:[{op:'discardOppHand',count:1}],onRetire:[draw(2)]}},
 19:onPlay({op:'buffOwnField',filter:character,bp:1000,optional:true,excludeSelf:true}),
 22:{raidName:lelouch,raidBaseNames:[lelouch,'C.C.'],
     blockBpRestriction:{relation:'atMost',bp:2000,condition:null},
     ...onPlay({op:'enemyFrontAllBpDown',bp:1000})},
 27:{enterAlwaysActive:true,mainAbility:rest({op:'drawDiscard',count:1})},
 29:onPlay({op:'recoverAp',count:2}),
 30:{triggerEffect:{op:'retireOppFront'},...onPlay(
     {op:'retireOppFrontUnderBp',bp:5000,optional:false},
     {op:'recoverAp',count:1,whenName:lelouch})},
 33:onPlay({op:'buffOwnFrontImpactIfName',name:lelouch,bp:2000,impactPlus:1}),
 101:vanilla,
 102:onPlay({op:'recoverOutsideOne',logic:'all',
     filters:[{field:'color',value:'purple'},character],optional:true}),
 103:down(3000),
 104:vanilla,
 105:onPlay({op:'searchTopOneBottomDiscard',count:4,filter:{field:'trait',value:'KMF'}}),
 106:{raidTrait:knights,...onPlay(draw(1))},
 107:{raidName:'紅月 カレン',...onPlay(
     {op:'retireOppFrontUnderBp',bp:3000,optional:true},
     {op:'grantSelfImpactThisTurn',amount:1})},
 // Q147: a snapshot of the units already on the field.
 108:{enterAlwaysActive:true,mainAbility:rest({op:'buffOwnTraitAllTurn',trait:knights,bp:500})},
 109:onPlay({op:'searchTopUpToTwoBottom',count:3,max:2,logic:'all',rest:'bottom',
     filters:[{field:'trait',value:knights}]})
};
