// JP UA01BT 001–033 and UA01ST 101–109.
const lelouch='ルルーシュ・ランペルージ';
const knights='黒の騎士団';
const character={field:'type',value:'character'};
const vanilla={implementation:'vanilla'};
const onPlay=(...steps)=>({effects:{onPlay:steps}});
const rest=step=>({op:'restSelfThen',frontOnly:false,then:[step]});
const down=bp=>onPlay({op:'enemyBpDown',bp,optional:true,zone:'front'});
const draw=count=>({op:'draw',count});

const swords='四聖剣',tohdoh='藤堂 鏡志朗';
const squad=[{field:'trait',value:swords},{field:'name',value:tohdoh},{field:'name',value:'月下（藤堂機）'}];
const searchSquad=count=>({op:'searchTopOneBottomDiscard',count,filters:squad,logic:'any',discard:false});
const rally={op:'frontOnceProgram',frontOnly:true,oncePerTurn:true,
 then:[{op:'buffOwnTraitAllTurn',trait:swords,bp:500}]};
const lelouchPresent={kind:'ownNameExists',name:lelouch,zone:'field',excludeSelf:false,turn:'any'};

export const purple={
 1:{activeExtraEnergy:1},
 2:vanilla,
 3:{triggerEffect:{op:'deployOutsideCharacter',color:'purple',maxEnergy:2,ap:1,frontOnly:true},
    passiveBonuses:[{bp:1000,condition:{kind:'ownNameExists',name:lelouch,zone:'field',excludeSelf:false,turn:'own'}}]},
 4:onPlay({op:'searchTopOneBottomDiscard',count:5,filter:{field:'nameIncludes',value:'紅蓮'},discard:false}),
 5:{mainAbility:{op:'restSelfGainEnergyRetireEndMain',lines:'field',oncePerTurn:true,extraEnergy:1}},
 6:{impactNull:true,effects:{onRetire:[draw(1)]}},
 7:onPlay(draw(1),{op:'draw',count:1,ifUsedAp:2}),
 8:onPlay({op:'bounceOwnOtherUnderEnergy',energy:1}),
 9:{nameAliases:[lelouch]},
 10:{opponentFieldColorsHandEnergyDiscount:{colors:['green','red'],amount:1}},
 11:onPlay({op:'peekTopOrBottom'}),
 12:vanilla,
 13:{mainAbility:rally,triggerEffect:{op:'deployOutsideCharacter',color:'purple',maxEnergy:2,ap:1,frontOnly:true}},
 14:{mainAbility:{op:'restRetireRecoverTrait',trait:'KMF',allowEmpty:true}},
 15:onPlay({op:'grantOwnBlockAtMost',bp:2000,optional:true}),
 16:down(1000),
 17:{blockBpRestriction:{relation:'atLeast',bp:3500,condition:null},
     effects:{onPlay:[{op:'discardOppHand',count:1}],onRetire:[draw(2)]}},
 18:{effects:{onAttack:[{op:'discardGate',optional:true,
     then:[{op:'recoverOutsideOne',filters:squad,logic:'any',optional:true}]}]}},
 19:onPlay({op:'buffOwnField',filter:character,bp:1000,optional:true,excludeSelf:true}),
 20:{effects:{onRetire:[searchSquad(3)]}},
 21:{mainAbility:rest({op:'enemyBpDown',bp:500,zone:'front',optional:false})},
 22:{raidName:lelouch,raidBaseNames:[lelouch,'C.C.'],
     blockBpRestriction:{relation:'atMost',bp:2000,condition:null},
     ...onPlay({op:'enemyFrontAllBpDown',bp:1000})},
 23:{raidName:'紅月 カレン',...onPlay({op:'ifLiveThen',when:lelouchPresent,
      then:[{op:'grantSelfMustBlockThisTurn'},{op:'grantSelfImpactThisTurn',amount:1}]})},
 24:{raidName:tohdoh,mainAbility:rally,effects:{onAttack:[
     {op:'oncePerTurnGate',scope:'card',optional:false,
      then:[{op:'activeOwnTrait',trait:swords,max:1,optional:true}]}]}},
 25:{raidTrait:swords,blockBpRestriction:{relation:'atMost',bp:2000,condition:null},
     raidImpact:1,raidImpactIfOthers:{min:3,anyOf:squad}},
 26:{raidTrait:swords,raidBaseNames:[tohdoh],...onPlay(searchSquad(4))},
 27:{enterAlwaysActive:true,mainAbility:rest({op:'drawDiscard',count:1})},
 28:onPlay({op:'deployOutsideRest',color:'purple',energy:3,ap:1,optional:false}),
 29:onPlay({op:'recoverAp',count:2}),
 30:{triggerEffect:{op:'retireOppFront'},...onPlay(
     {op:'retireOppFrontUnderBp',bp:5000,optional:false},
     {op:'recoverAp',count:1,whenName:lelouch})},
 31:{triggerEffect:{op:'retireOppFront'},...onPlay(
     {op:'enemyBpDown',zone:'front',bp:1000,perOwnMatching:squad,optional:false})},
 32:onPlay({op:'grantOwnBlockAtMost',color:'purple',bp:2000,optional:false},draw(1)),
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
