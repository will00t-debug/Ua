// Exact Japanese print → shared V2 DSL for ウマ娘 プリティーダービー.
// A sentence stays out until it matches a shared program. A Rugia raid frame
// stays out until raid-box.mjs lists every keyword inside that frame.
// Text outside the frame is not listed and stays live on an ordinary play.
// Nothing here is a title opcode.
import {raidBoxListed} from '../raid-box.mjs';
const norm=text=>String(text??'').replace(/\s+/g,'');
const INK={yellow:'黄',blue:'青',green:'緑'};
const STANDARD=Object.freeze({
 '':null,'-':null,
 '【ドロー】カードを1枚引く。':'draw',
 '【ゲット】このカードを手札に加える。':'get',
 '【アクティブ】自分の場のキャラを1枚選び、アクティブにし、このターン中、BP+3000。':'active',
 '【ファイナル】自分のライフが無い場合、自分の山札の上から1枚を自分のライフエリアに置く。':'final'
});
const COLOR_BOUNCE=norm('【カラー】BP3500以下の相手のフロントLのキャラを1枚選び、手札に戻す。');
const COLOR_REST=norm('【カラー】相手のフロントLのキャラを1枚選び、レストにする。それは次の1回アクティブにならない。');
const COLOR_GREEN=norm('【カラー】自分の手札から必要エナジーが2以下で消費APが1の緑のキャラカードを1枚自分の場にアクティブで登場させる。');
const SPECIAL=norm('【スペシャル】相手のフロントLのキャラを1枚選び、退場させる。');
const RAID=norm('【レイド】このカードを手札に加えるか、必要エナジーを満たしている場合、レイドさせる。');
const IMPACT_A=norm('【インパクト無効】（このキャラとバトルをしたキャラはこのバトル中、インパクトを失う）');
const IMPACT_B=norm('【インパクト無効】（このキャラとバトルをしたキャラはこのバトル中、【インパクト】を失う）');
const STEP=norm('【ステップ】（自分の移動フェイズにフロントLからエナジーLへ移動できる）');
const DOUBLE_BLOCK=norm('【2回ブロック】（このキャラがこのターン初めてブロックした時、アクティブにする）');
const DOUBLE_ATTACK=norm('【2回アタック】（このキャラがこのターン初めてアタックした時、アクティブにする）');
const IMPACT_ONE=norm('【インパクト（1）】（アタックしてバトルに勝利した時、相手に1ダメージ）');
const ENERGY_END=norm('【エナジーLにある場合】自分のアタックフェイズ終了時、このキャラをフロントLに移動させてもよい。');
const ENERGY_FRONT={op:'moveSelfFromEnergyOnce',oncePerTurn:true};

function pending(reason='pending-shared-program'){return {ready:false,reason};}
function dsl(extra){return {ready:true,implementation:'dsl',effects:{},...extra};}
function onPlay(op){return dsl({effects:{onPlay:[op]}});}
function triggerAllowed(card){
 const text=norm(card.triggerTextJa);
 if(card.trigger==='color'){
  return (card.color==='blue'&&text===COLOR_BOUNCE)||
   (card.color==='yellow'&&text===COLOR_REST)||
   (card.color==='green'&&text===COLOR_GREEN);
 }
 if(card.trigger==='special')return text===SPECIAL;
 if(card.trigger==='raid')return text===RAID&&card.type==='character';
 return Object.prototype.hasOwnProperty.call(STANDARD,text)&&STANDARD[text]===card.trigger;
}
function withTrigger(card,program){
 if(!program?.ready)return program;
 if(card.trigger==='color'&&card.color==='blue')
  return {...program,triggerEffect:{op:'bounceOppFrontUnderBp',bp:3500}};
 if(card.trigger==='color'&&card.color==='yellow')
  return {...program,triggerEffect:{op:'restOppFrontSkipNextActive'}};
 if(card.trigger==='color'&&card.color==='green')
  return {...program,triggerEffect:{op:'deployHandCharacter',color:'green',maxEnergy:2,ap:1}};
 if(card.trigger==='special')return {...program,triggerEffect:{op:'retireOppFront'}};
 if(card.trigger==='raid')return {...program,raidName:card.nameJa};
 return program;
}
const FRAMED={
 'UPD-1-006':['onPlay','attackEnd'],
 'UPD-1-014':['step','lineShiftRestOrDraw'],
 'UPD-1-027':['onAttack','onBlock','main'],
 'UPD-1-048':['onPlay'],
 'UPD-1-060':['onPlay'],
 'UPD-1-071':['onPlay'],
 'UPD-1-073':['ownTurnBp','raidTurnImpact','onPlay'],
 'UPD-1-081':['zeroGenFrontAura','onRetire'],
 'UPD-1-090':['impactNull','onPlay','onAttack'],
 'UPD-1-092':['onPlay'],
 'UPD-1-106':['impactNull','onPlay']
};
function closed(card){
 if(card.raidFrame){
  const need=FRAMED[card.id];
  if(!need||need.some(feature=>!raidBoxListed(card.id,feature)))return true;
 }
 const effect=norm(card.effectJa);
 if(!card.rugiaKnown&&(effect.includes('【レイド】')||card.trigger==='raid'))return true;
 return false;
}
function nameOn(name,zone,turn){
 return {kind:'ownNameExists',turn,zone,excludeSelf:false,name};
}

export function updSharedProgram(card){
 if(!card||card.title!=='upd'||card.deckLegal!==true||card.type==='action-point')return pending();
 if(!triggerAllowed(card))return pending();
 if(closed(card))return pending('pending-raid-frame');
 const effect=norm(card.effectJa);
 const ink=INK[card.color];
 if(!ink)return pending();
 if(effect===''||effect==='-'){
  if(card.type!=='character'||card.trigger==='color'||card.trigger==='special'||card.trigger==='raid')
   return pending();
  return {ready:true,implementation:'vanilla',effects:{}};
 }
 const finish=body=>withTrigger(card,body);
 if(card.type==='character'&&effect===norm('【登場時】カードを1枚引き、自分の手札を1枚場外に置く。'))
  return finish(onPlay({op:'drawDiscard',count:1}));
 if(card.type==='character'&&effect===norm('【登場時】カードを1枚引く。'))
  return finish(onPlay({op:'draw',count:1}));
 if(card.type==='field'&&effect===norm('【登場時】カードを1枚引く。'))
  return finish(onPlay({op:'draw',count:1}));
 if(card.type==='character'&&effect===norm('【登場時】カードを2枚引く。'))
  return finish(onPlay({op:'draw',count:2}));
 if(card.type==='character'&&effect===norm(
  '【登場時】必要エナジーが1以下の自分の場の他のキャラを1枚手札に戻す。戻せない場合、このキャラを手札に戻す。'))
  return finish(onPlay({op:'bounceOwnOtherUnderEnergy',energy:1}));
 if(card.type==='character'&&effect===norm(
  `【起動メイン】【レストにする】【ターン1】このキャラはこのターン中、発生エナジー+【${ink}】と「メインフェイズ終了時、このキャラを退場させる。」を得る。`))
  return finish(dsl({mainAbility:{op:'restSelfGainEnergyRetireEndMain',lines:'field',oncePerTurn:true,extraEnergy:1}}));
 if(card.type==='character'&&effect===norm(`このキャラがアクティブの場合、このキャラの発生エナジー+【${ink}】。`))
  return finish(dsl({activeExtraEnergy:1}));
 if(card.type==='event'&&effect===norm('自分のAPカードを2枚まで選び、アクティブにする。'))
  return finish(onPlay({op:'recoverAp',count:2}));
 const empty=effect.match(/^自分の場にカードが1枚もない場合、手札にあるこのカードの必要エナジーを【(黄|青|緑)×(\d)】減らす。$/);
 if(card.type==='character'&&empty&&empty[1]===ink){
  const amount=Number(empty[2]);
  if(amount<1||amount>card.energy)return pending();
  return finish(dsl({emptyOwnFieldHandEnergyDiscount:amount}));
 }
 if(card.type==='character'&&effect===norm('【退場時】カードを1枚引く。'))
  return finish(dsl({effects:{onRetire:[{op:'draw',count:1}]}}));
 if(card.type==='character'&&(effect===IMPACT_A||effect===IMPACT_B))
  return finish(dsl({impactNull:true}));
 if(card.type==='character'&&effect===STEP)
  return finish(dsl({step:true}));
 if(card.type==='character'&&effect===DOUBLE_BLOCK)
  return finish(dsl({readyOnBlockCount:1}));
 if(card.type==='character'&&effect===norm(STEP+'このキャラはBP4000以上のキャラにブロックされない。'))
  return finish(dsl({step:true,blockBpRestriction:{relation:'atLeast',bp:4000,condition:null}}));
 if(card.type==='character'&&effect===norm(STEP+'【登場時】自分の場のキャラを1枚まで選び、別のラインに移動させる。'))
  return finish(dsl({step:true,effects:{onPlay:[{op:'mayShiftOwnOnPlay'}]}}));
 if(card.type==='character'&&effect===norm(
  'このキャラが移動した時、このキャラはこのターン中、BP+1000と「このキャラはBP4000以上のキャラにブロックされない。」を得る。'))
  return finish(dsl({selfLineMoveGrant:{bp:1000,blockAtLeast:4000}}));
 const frontImpact=effect.match(/^自分のフロントLにキャラが(\d)枚以上ある場合、このキャラは【インパクト（1）】を得る。$/);
 if(card.type==='character'&&frontImpact){
  const min=Number(frontImpact[1]);
  if(min<1||min>4)return pending();
  return finish(dsl({passiveBonuses:[{impact:1,condition:{kind:'ownFrontCountAtLeast',turn:'any',min}}]}));
 }
 const frontBp=effect.match(/^【自分のターン中】自分のフロントLにキャラが(\d)枚以上ある場合、このキャラはBP\+(\d+)。?$/);
 if(card.type==='character'&&frontBp){
  const min=Number(frontBp[1]);
  const bp=Number(frontBp[2]);
  if(min<1||min>4||bp%500!==0)return pending();
  return finish(dsl({passiveBonuses:[{bp,condition:{kind:'ownFrontCountAtLeast',turn:'own',min}}]}));
 }
 const namedBp=effect.match(/^【自分のターン中】自分の場に〈([^〉]+)〉がある場合、このキャラはBP\+(\d+)。?$/);
 if(card.type==='character'&&namedBp){
  const bp=Number(namedBp[2]);
  if(!namedBp[1].trim()||bp%500!==0)return pending();
  return finish(dsl({passiveBonuses:[{bp,condition:nameOn(namedBp[1],'field','own')}]}));
 }
 const namedDraw=effect.match(/^【登場時】自分の場に〈([^〉]+)〉がある場合、カードを1枚引く。$/);
 if(card.type==='character'&&namedDraw&&namedDraw[1].trim())
  return finish(onPlay({op:'ifLiveThen',when:nameOn(namedDraw[1],'field','any'),then:[{op:'draw',count:1}]}));
 const frontDraw=effect.match(/^【登場時】自分のフロントLにキャラが(\d)枚以上ある場合、カードを1枚引く。$/);
 if(card.type==='character'&&frontDraw){
  const min=Number(frontDraw[1]);
  if(min<1||min>4)return pending();
  return finish(onPlay({op:'ifLiveThen',when:{kind:'ownFrontCountAtLeast',turn:'any',min},
   then:[{op:'draw',count:1}]}));
 }
 if(card.type==='character'&&effect===norm('【登場時】自分の場の他のキャラを1枚まで選び、このターン中、BP+1000。'))
  return finish(onPlay({op:'buffOwnField',optional:true,bp:1000,excludeSelf:true,
   filter:{field:'type',value:'character'}}));
 const wake=effect.match(/^【登場時】このキャラをアクティブにする。〈([^〉]+)〉のこの効果は1ターンに1回のみ発動する。$/);
 if(card.type==='character'&&wake&&wake[1]===card.nameJa)
  return finish(onPlay({op:'oncePerTurnGate',scope:'name',optional:false,then:[{op:'activeSelf'}]}));
 const stepNamedImpact=effect.match(new RegExp('^'+STEP+'【自分のターン中】自分の場に〈([^〉]+)〉がある場合、このキャラは【インパクト（1）】を得る。$'));
 if(card.type==='character'&&stepNamedImpact&&stepNamedImpact[1].trim())
  return finish(dsl({step:true,passiveBonuses:[{impact:1,condition:nameOn(stepNamedImpact[1],'field','own')}]}));
 const oppTurnDown=effect.match(/^【相手のターン中】このキャラはBP\+(\d+)。【登場時】BP(\d+)以上の相手の場のキャラを1枚まで選び、このターン中、BP-(\d+)。$/);
 if(card.type==='character'&&oppTurnDown){
  const up=Number(oppTurnDown[1]),floor=Number(oppTurnDown[2]),down=Number(oppTurnDown[3]);
  if(up%500||floor%500||down%500||!up||!down)return pending();
  return finish(dsl({opponentTurnBp:up,effects:{onPlay:[{op:'enemyBpDown',bp:down,optional:true,minBp:floor,zone:'field'}]}}));
 }
 const direction=effect.match(new RegExp('^'+STEP+'このキャラがエナジーLからフロントLに移動した時、このキャラはこのターン中、BP\\+(\\d+)。このキャラがフロントLからエナジーLに移動した時、カードを(\\d+)枚引く。$'));
 if(card.type==='character'&&direction){
  const bp=Number(direction[1]),draw=Number(direction[2]);
  if(bp%500||!bp||draw!==1)return pending();
  return finish(dsl({step:true,lineDirectionGrant:{toFrontBp:bp,toEnergyDraw:draw}}));
 }
 if(card.type==='character'&&effect===ENERGY_END+norm('【退場時】相手のフロントLのキャラを1枚まで選び、レストにする。'))
  return finish(dsl({energyEndMayFront:true,effects:{onRetire:[{op:'restOppFrontOne',optional:true}]}}));
 const selfRetire=effect.match(/^【登場時】このキャラを退場させてもよい。そうした場合、カードを(\d+)枚引く。$/);
 if(card.type==='character'&&selfRetire&&Number(selfRetire[1])===2)
  return finish(onPlay({op:'mayRetireSelfDraw',count:2}));
 const energyMove=effect.match(/^このキャラはBP(\d+)以上のキャラにブロックされない。【起動メイン】【エナジーLにある場合】【ターン1】このキャラをフロントLに移動させる。$/);
 if(card.type==='character'&&energyMove&&Number(energyMove[1])===4000)
  return finish(dsl({blockBpRestriction:{relation:'atLeast',bp:4000,condition:null},mainAbility:ENERGY_FRONT}));
 const exclusiveLeave=effect.match(/^【退場時】自分の場のカードに「([^」]+)」以外の特徴がない場合、カードを1枚引く。$/);
 if(card.type==='character'&&exclusiveLeave&&exclusiveLeave[1].trim())
  return finish(dsl({effects:{onRetire:[{op:'ifLiveThen',when:{kind:'ownFieldNoOtherTrait',turn:'any',zone:'field',trait:exclusiveLeave[1]},then:[{op:'draw',count:1}]}]}}));
 if(card.type==='character'&&effect===norm('【登場時】【エナジーLにある場合】自分の手札を1枚場外に置く。'))
  return finish(onPlay({op:'handOutsideIfEnergy'}));
 const outsideBp=effect.match(/^【自分のターン中】このターン中に自分の効果で自分の手札を(\d+)枚以上場外に置いている場合、このキャラはBP\+(\d+)。$/);
 if(card.type==='character'&&outsideBp){
  const min=Number(outsideBp[1]),bp=Number(outsideBp[2]);
  if(min!==2||bp%500||!bp)return pending();
  return finish(dsl({passiveBonuses:[{bp,condition:{kind:'ownEffectHandOutsideAtLeast',turn:'own',min}}]}));
 }
 const raidBlock=effect.match(/^自分の場に〈([^〉]+)〉がある場合、このキャラはレイド状態のキャラにブロックされない。$/);
 if(card.type==='character'&&raidBlock&&raidBlock[1].trim())
  return finish(dsl({unblockedByRaidedName:raidBlock[1]}));
 const frontEnergyBp=effect.match(new RegExp('^'+IMPACT_A+'【自分のターン中】自分のフロントLに必要エナジーが(\\d+)以下の他のキャラが(\\d+)枚以上ある場合、このキャラはBP\\+(\\d+)。$'));
 if(card.type==='character'&&frontEnergyBp){
  const maxEnergy=Number(frontEnergyBp[1]),min=Number(frontEnergyBp[2]),bp=Number(frontEnergyBp[3]);
  if(maxEnergy!==3||min!==2||bp%500||!bp)return pending();
  return finish(dsl({impactNull:true,passiveBonuses:[{bp,condition:{kind:'ownOtherFrontEnergyAtMost',turn:'own',maxEnergy,min}}]}));
 }
 const pairBlock=effect.match(/^このキャラと同じラインに〈([^〉]+)〉と〈([^〉]+)〉がある場合、このキャラは「このキャラはBP(\d+)以下のキャラにブロックされない。」と「このキャラはBP(\d+)以上のキャラにブロックされない。」を得る。【起動メイン】【エナジーLにある場合】【ターン1】このキャラをフロントLに移動させる。$/);
 if(card.type==='character'&&pairBlock){
  const atMost=Number(pairBlock[3]),atLeast=Number(pairBlock[4]);
  if(!pairBlock[1].trim()||!pairBlock[2].trim()||pairBlock[1]===pairBlock[2]||atMost!==3000||atLeast!==4000)
   return pending();
  return finish(dsl({sameLineBlockPair:{names:[pairBlock[1],pairBlock[2]],atMost,atLeast},mainAbility:ENERGY_FRONT}));
 }
 const movedBlock=effect.match(/^【自分のターン中】このターン中に移動フェイズ以外で自分か相手の場のキャラが移動している場合、このキャラは「このキャラはBP(\d+)以下のキャラにブロックされない。」を得る。$/);
 if(card.type==='character'&&movedBlock&&Number(movedBlock[1])===3000)
  return finish(dsl({blockBpRestriction:{relation:'atMost',bp:3000,condition:{kind:'nonMovePhaseLineMove',turn:'own'}}}));
 const deckEnd=effect.match(/^【登場時】自分の場のカードに「([^」]+)」以外の特徴がない場合、自分の山札の上か下からカードを1枚引く。$/);
 if(card.type==='character'&&deckEnd&&deckEnd[1].trim())
  return finish(onPlay({op:'drawEndIfExclusiveTrait',trait:deckEnd[1]}));
 if(card.type==='character'&&effect===STEP+norm('【登場時】【退場時】自分の場の【ステップ】を持つ他のキャラを1枚まで選び、別のラインに移動させる。'))
  return finish(dsl({step:true,effects:{onPlay:[{op:'mayShiftStepOther'}],onRetire:[{op:'mayShiftStepOther'}]}}));
 const duration=effect.match(new RegExp('^'+STEP+'【登場時】自分の場のキャラを1枚まで選び、『このターン中』、BP\\+(\\d+)。このキャラがフロントLにある場合、『次の自分のターン開始時まで』に代わる。$'));
 if(card.type==='character'&&duration&&Number(duration[1])===2000)
  return finish(dsl({step:true,effects:{onPlay:[{op:'buffOwnByFrontDuration',bp:2000,optional:true}]}}));
 const mayInstead=effect.match(/^BP(\d+)以下の相手のフロントLのキャラを1枚選び、『([^』]+)』。自分の場に〈([^〉]+)〉がある場合、『退場させる』に代えてもよい。$/);
 if(card.type==='event'&&mayInstead&&Number(mayInstead[1])===5000&&mayInstead[3].trim()){
  const base=mayInstead[2]==='レストにする。それは次の1回アクティブにならない'?'restSkip':
   mayInstead[2]==='手札に戻す'?'bounce':null;
  if(!base)return pending();
  return finish(onPlay({op:'frontBaseOrInstead',base,instead:'retire',bp:5000,name:mayInstead[3],optional:false}));
 }
 const payDraw=effect.match(/^【登場時】自分の手札が(\d+)枚以下の場合、「カードを(\d+)枚引く。その後、APを(\d+)支払ってもよい。そうした場合、さらにカードを(\d+)枚引く。」をする。$/);
 if(card.type==='character'&&payDraw){
  const handAtMost=Number(payDraw[1]),first=Number(payDraw[2]),pay=Number(payDraw[3]),more=Number(payDraw[4]);
  if(handAtMost!==3||first!==1||pay!==1||more!==2)return pending();
  return finish(onPlay({op:'drawThenMayPayDraw',handAtMost,first,pay,more}));
 }
 if(card.type==='character'&&effect===IMPACT_A+ENERGY_END+norm('【退場時】自分の場のキャラを1枚まで選び、このターン中、【インパクト無効】を与える。'))
  return finish(dsl({impactNull:true,energyEndMayFront:true,effects:{onRetire:[{op:'grantImpactNullThisTurn',optional:true}]}}));
 const handRest=effect.match(/^【登場時】自分の手札が(\d+)枚以下の場合、カードを1枚引く。【起動メイン】【レストにする】【ターン1】自分の手札が\1枚以下の場合のみ発動できる。自分の場の他のキャラを1枚まで選び、このターン中、BP\+(\d+)。$/);
 if(card.type==='character'&&handRest){
  const maxHand=Number(handRest[1]),bp=Number(handRest[2]);
  if(maxHand!==3||bp!==1000)return pending();
  return finish(dsl({effects:{onPlay:[{op:'ifLiveThen',when:{kind:'ownHandCountAtMost',turn:'any',max:maxHand},then:[{op:'draw',count:1}]}]},
   mainAbility:{op:'restBuffIfHand',oncePerTurn:true,rest:true,maxHand,bp,optional:true,excludeSelf:true}}));
 }
 const namedCap=effect.match(/^『BP(\d+)以下』の相手のフロントLのキャラを1枚選び、退場させる。自分の場に〈([^〉]+)〉がある場合、『BP(\d+)以下』に代わる。$/);
 if(card.type==='event'&&namedCap&&namedCap[2].trim()){
  const base=Number(namedCap[1]),named=Number(namedCap[3]);
  if(base!==3000||named!==5000)return pending();
  return finish(onPlay({op:'retireOppFrontByNameCap',base,named,name:namedCap[2],optional:false}));
 }
 const energyBuff=effect.match(new RegExp('^'+IMPACT_A+'【起動メイン】【ターン1】自分のエナジーが(\\d+)以上ある場合のみ発動できる。自分の場のキャラを1枚選び、このターン中、BP\\+(\\d+)。$'));
 if(card.type==='character'&&energyBuff){
  const minEnergy=Number(energyBuff[1]),bp=Number(energyBuff[2]);
  if(minEnergy!==7||bp!==1500)return pending();
  return finish(dsl({impactNull:true,mainAbility:{op:'energyGateBuff',oncePerTurn:true,minEnergy,bp,optional:false}}));
 }
 const bottomEnergy=effect.match(/^【起動メイン】【レストにする】必要エナジーが(\d+)以下の自分の場のキャラを1枚自分の山札の下に置く。そうした場合、カードを1枚引き、このキャラはこのターン中、発生エナジー\+【(黄|青|緑)】。$/);
 if(card.type==='character'&&bottomEnergy&&bottomEnergy[2]===ink&&Number(bottomEnergy[1])===3)
  return finish(dsl({mainAbility:{op:'restBottomDrawEnergy',rest:true,maxEnergy:3,draw:1,extraEnergy:1,color:card.color}}));
 if(card.type==='field'&&effect===norm('【起動メイン】【レストにする】【手札を1枚場外に置く】自分の場のキャラを1枚選び、このターン中、BP+1500。'))
  return finish(dsl({mainAbility:{op:'fieldRestHandBuff',rest:true,hand:1,bp:1500,optional:false}}));
 if(card.type==='character'&&effect===ENERGY_END+norm('【退場時】自分の場外から【ファイナルトリガー】を持つカードを1枚まで手札に加える。'))
  return finish(dsl({energyEndMayFront:true,effects:{onRetire:[{op:'recoverOutsideTrigger',trigger:'final',max:1,optional:true}]}}));
 const colorOutside=effect.match(new RegExp('^このカードが自分の(黄|青|緑)のカードの効果で手札から場外に置かれた時、カードを1枚引く。'+IMPACT_ONE+'$'));
 if(card.type==='character'&&colorOutside&&colorOutside[1]===ink)
  return finish(dsl({printedImpact:1,handOutsideByColorDraw:{color:card.color,draw:1}}));
 if(card.type==='character'&&effect===DOUBLE_ATTACK+norm('【退場時】相手のフロントLのキャラを1枚まで選び、レストにする。自分の手札を1枚場外に置いてもよい。そうした場合、このカードを自分の山札の上に置く。'))
  return finish(dsl({readyOnAttackCount:1,effects:{onRetire:[{op:'restOppFrontOne',optional:true},{op:'mayHandThenSelfDeckTop'}]}}));
 const previousDraw=effect.match(/^【登場時】このターン中に自分がこのカードの直前に手札から使用したカードが〈([^〉]+)〉の場合、カードを1枚引く。$/);
 if(card.type==='character'&&previousDraw&&previousDraw[1].trim())
  return finish(onPlay({op:'drawIfPreviousHandName',name:previousDraw[1]}));
 const previousAp=effect.match(/^このターン中に自分が直前に手札から使用したカードが必要エナジーが(\d+)以上の〈([^〉]+)〉の場合、手札にあるこのカードの消費APを-1する。$/);
 if(card.type==='character'&&previousAp&&previousAp[2].trim()&&Number(previousAp[1])===3)
  return finish(dsl({previousHandApCut:{name:previousAp[2],minEnergy:3,amount:1}}));
 const handPenalty={bp:-2000,condition:{kind:'ownHandCountAtMost',turn:'any',max:5}};
 const look=(count,from,rest,takes,after)=>({op:'lookFiltered',count,from,rest,takes,
  ...(after?{after}:{})});
 if(card.type==='character'&&effect===norm('【登場時】自分の山札の上から3枚見て、山札の上と下に望む枚数ずつ望む順で置く。その後、自分のエナジーが7以上ある場合、カードを1枚引く。'))
  return finish(dsl({effects:{onPlay:[
   {op:'inspectTopArrange',count:3,split:true},
   {op:'ifLiveThen',when:{kind:'ownEnergyAtLeast',turn:'any',min:7},then:[{op:'draw',count:1}]}
  ]}}));
 if(card.type==='character'&&effect===norm('自分の手札が5枚以下の場合、このキャラはBP-2000。【起動メイン】【レストにする】自分の手札が6枚以上ある場合のみ発動できる。自分の場の他のキャラを1枚選び、このターン中、BP+1000。'))
  return finish(dsl({passiveBonuses:[handPenalty],mainAbility:{op:'restBuffIfHandAtLeast',oncePerTurn:false,rest:true,minHand:6,bp:1000,optional:false,excludeSelf:true}}));
 if(card.type==='character'&&effect===norm('自分の手札が5枚以下の場合、このキャラはBP-2000。【登場時】自分の場のカードに「メジロ家」以外の特徴がない場合、自分の山札の下から3枚見て、1枚まで手札に加える。残りを望む順で山札の下に置く。'))
  return finish(dsl({passiveBonuses:[handPenalty],effects:{onPlay:[{op:'ifLiveThen',when:{kind:'ownFieldNoOtherTrait',turn:'any',zone:'field',trait:'メジロ家'},then:[look(3,'bottom','bottom',[{max:1,publish:false}])]}]}}));
 if(card.type==='character'&&effect===norm('【登場時】このキャラを退場させてもよい。そうした場合、カードを1枚引く。【退場時】自分の山札の上から4枚見て、【レイド】を持つ緑のカードを1枚まで公開し手札に加える。残りを望む順で山札の下に置く。'))
  return finish(dsl({effects:{onPlay:[{op:'mayRetireSelfDraw',count:1}],onRetire:[look(4,'top','bottom',[{max:1,publish:true,color:'green',trigger:'raid'}])]}}));
 if(card.type==='character'&&effect===norm('【登場時】自分の山札の上から3枚見て、［特徴：メジロ家］を1枚まで公開し手札に加える。残りを場外に置くか、望む順で山札の下に置く。手札に加えた場合、自分の手札を1枚場外に置く。'))
  return finish(onPlay(look(3,'top','bottomOrOutside',[{max:1,publish:true,trait:'メジロ家'}],'one')));
 if(card.type==='character'&&effect===norm('【登場時】自分の山札の上から2枚見て、必要エナジーが3以下のキャラカードと必要エナジーが4以上のキャラカードをそれぞれ1枚まで公開し手札に加える。残りを望む順で山札の下に置く。手札に加えた場合、その枚数分自分の手札を場外に置く。'))
  return finish(onPlay(look(2,'top','bottom',[{max:1,publish:true,type:'character',energyAtMost:3},{max:1,publish:true,type:'character',energyAtLeast:4}],'each')));
 if(card.type==='character'&&effect===norm('自分のフロントLに〈サイレンススズカ〉以外のカードがない場合、このキャラは発生エナジー+【緑】と「このキャラはフロントLでもエナジーを発生させる。」を得る。'))
  return finish(dsl({frontEnergyWhen:{logic:'all',checks:[{kind:'ownFrontOnlyName',turn:'any',name:'サイレンススズカ'}]},passiveBonuses:[{extraEnergy:1,condition:{kind:'ownFrontOnlyName',turn:'any',name:'サイレンススズカ'}}]}));
 if(card.type==='character'&&effect===IMPACT_A+norm('【起動メイン】【フロントLにある場合】 【ターン1】自分の場の他のキャラを1枚まで選び、そのキャラとこのキャラは、このターン中、BP+3000。'))
  return finish(dsl({impactNull:true,mainAbility:{op:'frontPairBuff',oncePerTurn:true,frontOnly:true,bp:3000,optional:true}}));
 if(card.type==='character'&&effect===norm('【登場時】自分の手札を2枚場外に置いてもよい。そうした場合、自分の場外から〈ライスシャワー〉を1枚まで手札に加える。'))
  return finish(onPlay({op:'discardExactRecover',count:2,optional:true,name:'ライスシャワー'}));
 if(card.type==='character'&&effect===norm('【起動メイン】【レストにする】 【手札を2枚場外に置く】自分の場の他のキャラを1枚まで選び、アクティブにする。自分の場の他のキャラを1枚まで選び、このターン中、BP+1000。'))
  return finish(dsl({mainAbility:{op:'restDiscardActiveBuff',rest:true,discard:2,bp:1000}}));
 if(card.type==='event'&&effect===norm('このカードは自分の場に〈ライスシャワー〉がある場合のみ使用できる。BP5000以下の相手のフロントLのキャラを1枚まで選び、退場させる。自分の他の手札が3枚以下の場合、APを1支払ってもよい。そうした場合、カードを2枚引く。'))
  return finish(dsl({playRequiresOwnName:'ライスシャワー',effects:{onPlay:[
   {op:'retireOppFrontOneUnderBp',bp:5000,optional:true},
   {op:'mayPayDrawIfHand',handAtMost:3,pay:1,draw:2}]}}));
 if(card.type==='event'&&effect===norm('自分の場のキャラを1枚まで選び、このターン中、BP+2000。自分のライフが6以下の場合、自分の山札の上から1枚を表向きで自分のライフエリアに置く。'))
  return finish(dsl({effects:{onPlay:[
   {op:'buffOwnField',filter:{field:'type',value:'character'},bp:2000,optional:true,excludeSelf:false},
   {op:'lifeTopIf',lifeAtMost:6}]}}));
 if(card.type==='event'&&effect===norm('カードを2枚引き、自分の手札を1枚自分の山札の下に置く。自分の場のキャラを2枚まで選び、このターン中、BP+1000。'))
  return finish(onPlay({op:'drawPlaceBuff',draw:2,place:'bottom',bp:1000,max:2}));
 if(card.type==='event'&&effect===norm('自分の場に〈シンボリルドルフ〉がある場合、手札にあるこのカードの消費APを-1する。相手のフロントLのキャラを1枚まで選び、相手の山札の下に置く。'))
  return finish(dsl({handApWhileName:{name:'シンボリルドルフ',amount:1},effects:{onPlay:[{op:'placeOppFrontBottom',optional:true}]}}));
 if(card.type==='event'&&effect===norm('『カードを1枚引く。自分の場のキャラを1枚まで選び』、このターン中、「このキャラはBP4000以上のキャラにブロックされない。」を与える。自分のエナジーが7以上の場合、『カードを2枚引く。自分の場のキャラを2枚まで選び』に代わる。'))
  return finish(dsl({effects:{onPlay:[
   {op:'ifLiveThen',when:{kind:'ownEnergyAtLeast',turn:'any',min:7},then:[{op:'draw',count:2}],else:[{op:'draw',count:1}]},
   {op:'grantChosenBlock',bp:4000,optional:true,scale:'energy7'}]}}));
 if(card.type==='character'&&effect===norm('このキャラが移動した時、自分の場のキャラを1枚まで選び、このターン中、BP+1500。【起動メイン】【手札を1枚場外に置く】 【ターン1】このキャラがアクティブの場合のみ発動できる。このキャラを別のラインに移動させる。'))
  return finish(dsl({lineChangeBuff:{bp:1500},mainAbility:{op:'moveSelfIfActive',oncePerTurn:true,discard:1,requireActive:true}}));
 if(card.type==='character'&&effect===norm('このキャラがレイドされた時、自分の場のキャラを1枚まで選び、別のラインに移動させる。（レイドしたキャラの【登場時】とこの効果は望む順で処理する）【起動メイン】【レストにする】 【手札を1枚場外に置く】自分の場のキャラを1枚選び、別のラインに移動させる。'))
  return finish(dsl({effects:{onRaided:[{op:'mayShiftOwnOnRaided'}]},mainAbility:{op:'restDiscardShift',rest:true,discard:1}}));
 if(card.type==='character'&&effect===norm('【登場時】カードを1枚引き、自分の手札を1枚場外に置く。【起動メイン】【エナジーLにある場合】 【レストにする】 【手札を1枚場外に置く】 【ターン1】自分のエナジーLの他のキャラを望む枚数フロントLに移動させる。'))
  return finish(dsl({effects:{onPlay:[{op:'drawDiscard',count:1}]},mainAbility:{op:'energyManyToFront',oncePerTurn:true,rest:true,discard:1,energyOnly:true}}));
 if(card.type==='character'&&effect===norm('自分の手札が5枚以下の場合、このキャラはBP-2000。【登場時】APを1支払ってもよい。そうした場合、このキャラをアクティブにし、カードを2枚引き、自分の手札を1枚場外か、自分の山札の下に置く。【アタック時】このキャラは次の自分のターン開始時まで、【インパクト無効】を得る。自分の場のキャラを1枚まで選び、このターン中、BP+1000。'))
  return finish(dsl({passiveBonuses:[handPenalty],effects:{
   onPlay:[{op:'payActiveDrawPlace',pay:1,draw:2}],
   onAttack:[{op:'selfImpactNullUntilNext'},{op:'buffOwnField',filter:{field:'type',value:'character'},bp:1000,optional:true,excludeSelf:false}]}}));
 if(card.type==='character'&&effect===norm('【起動メイン】【ターン1】自分の手札を2枚場外に置くか、自分のフロントLのアクティブの他のキャラを1枚レストにする。そうした場合、このキャラはこのターン中、【2回アタック】（このキャラがこのターン初めてアタックした時、アクティブにする）を得る。【アタック時】このターン中に自分の効果で自分の手札を2枚以上場外に置いている場合、自分の場のキャラを1枚まで選び、このターン中、BP+1000。'))
  return finish(dsl({mainAbility:{op:'doubleAttackCost',oncePerTurn:true,discard:2},effects:{onAttack:[{op:'buffThenMaybeDraw',bp:1000,optional:true,minOutside:2}]}}));
 if(card.type==='character'&&effect===IMPACT_A+norm('【登場時】自分の手札を2枚場外に置いてもよい。そうした場合、このキャラをアクティブにする。【アタック時】このターン中に自分の効果で自分の手札を2枚以上場外に置いている場合、自分の場のキャラを1枚まで選び、このターン中、BP+1000し、自分の手札が3枚以下なら、カードを1枚引く。'))
  return finish(dsl({impactNull:true,effects:{onPlay:[{op:'discardThenActive',count:2,optional:true}],onAttack:[{op:'buffThenMaybeDraw',bp:1000,optional:true,minOutside:2,handAtMost:3,draw:1}]}}));
 if(card.type==='character'&&effect===norm('【登場時】カードを1枚引き、自分の手札を1枚場外に置く。【起動メイン】【レストにする】 【このカードを退場させる】元々の必要エナジーが7の自分の場のキャラを1枚選び、このターン中、BP+1000と〔【インパクト（1）】か【ダメージ（2）】〕を与える。'))
  return finish(dsl({effects:{onPlay:[{op:'drawDiscard',count:1}]},mainAbility:{op:'restRetirePrintedGrant',rest:true,retireSelf:true,energy:7,bp:1000,impact:1,damage:2}}));
 if(card.type==='character'&&effect===STEP+norm('自分の他の手札が6枚以上ある場合、全ての場所でこのカードの必要エナジーを【青×3】減らす。【登場時】このキャラをアクティブにする。このキャラが自分の効果で登場していた場合、このキャラはこのターン中、【インパクト（1）】を得る。【退場時】カードを1枚引く。その後、自分の手札を1枚場外に置いてもよい。そうした場合、このカードを自分の山札の下に置く。'))
  return finish(dsl({step:true,allZoneHandCountEnergyCut:{minOther:6,amount:3,color:'blue'},effects:{
   onPlay:[{op:'activeSelf'},{op:'ifLiveThen',when:{kind:'selfEnteredByOwnEffect',turn:'any'},then:[{op:'grantSelfImpactThisTurn',amount:1}]}],
   onRetire:[{op:'draw',count:1},{op:'mayDiscardSelfBottom'}]}}));
 if(card.type==='character'&&effect===IMPACT_A+norm('【起動メイン】【ターン1】このキャラが登場したターン中のみ発動できる。必要エナジーが3以下の自分の場のキャラを1枚自分の山札の下に置く。そうした場合、自分の山札の上から4枚見て、キャラカードを2枚まで公開し手札に加える。残りを場外に置く。'))
  return finish(dsl({impactNull:true,mainAbility:{op:'entryTurnBottomLook',oncePerTurn:true,entryTurnOnly:true,maxEnergy:3,look:4,take:2}}));
 if(card.type==='event'&&effect===norm('自分の山札の下から1枚を公開し『手札に加える』。公開したカードが消費APが1の青の〈トウカイテイオー〉の場合、『自分の場にレストで登場させ、そのキャラはこのターン中、BP+1000』に代えてもよい。'))
  return finish(onPlay({op:'bottomRevealEntry',color:'blue',ap:1,name:'トウカイテイオー',bp:1000}));
 if(card.type==='character'&&effect===norm('このキャラはエナジーLからアタックできる。【登場時】【エナジーLにある場合】自分のエナジーが7以上ある場合、このキャラをアクティブにする。【アタック時】【エナジーLにある場合】必要エナジーが3以下の自分のフロントLのキャラを1枚選び、このキャラと位置を入れ替えてもよい。入れ替えない場合、このキャラをフロントLに移動させる。'))
  return finish(dsl({energyLineAttack:true,effects:{onPlay:[{op:'activeIfEnergyLine',min:7,line:'energy'}],onAttack:[{op:'swapOrMoveFront',line:'energy',maxEnergy:3}]}}));
 if(card.type==='character'&&effect===norm('このキャラのBPが6000以上の場合、このキャラは【インパクト（1）】を得る。【起動メイン】【手札を1枚場外に置く】 【ターン1】自分の手札1枚につき、このキャラは『このターン中』、BP+500。このキャラがエナジーLにある場合、『次の自分のターン開始時まで』に代わり、このキャラをフロントLに移動させる。'))
  return finish(dsl({passiveBonuses:[{impact:1,condition:{kind:'selfCurrentBpAtLeast',turn:'any',minBp:6000}}],mainAbility:{op:'perHandBuffMove',oncePerTurn:true,discard:1,per:500}}));
 if(card.type==='event'&&effect===norm('自分はこのターン中、「自分のキャラがレイドした時、カードを1枚引き、レイドしたそのキャラはこのターン中、BP+1000。」を得る。自分の場に〈ウオッカ〉がある場合、カードを1枚引く。'))
  return finish(dsl({effects:{onPlay:[{op:'raidWatch',bp:1000,draw:1},{op:'ifLiveThen',when:{kind:'ownNameExists',turn:'any',zone:'field',excludeSelf:false,name:'ウオッカ'},then:[{op:'draw',count:1}]}]}}));
 if(card.type==='event'&&effect===norm('このカードは自分の場に〈ダイワスカーレット〉がある場合のみ使用できる。このターン中に自分が直前に手札から使用したカードが〈ウオッカ〉の場合、手札にあるこのカードの消費APを『-1』する。その〈ウオッカ〉がレイドしていた場合、『-2』に代わる。BP5000以下の相手のフロントLのキャラを1枚選び、退場させる。'))
  return finish(dsl({playRequiresOwnName:'ダイワスカーレット',previousRaidHandApCut:{name:'ウオッカ',amount:1,raidedAmount:2},effects:{onPlay:[{op:'retireOppFrontOneUnderBp',bp:5000,optional:false,must:true}]}}));
 if(card.type==='character'&&effect===IMPACT_A+norm('【フロントLにある場合】BP3000以下の自分のフロントLのキャラは、相手のキャラの効果で選ばれない。【登場時】自分の山札の上から7枚見て、【レイド】を持つキャラカードを1枚まで公開し手札に加える。残りを望む順で山札の下に置く。手札に加えた場合、自分の手札を1枚場外に置く。'))
  return finish(dsl({impactNull:true,frontProtectsLowBp:3000,effects:{onPlay:[look(7,'top','bottom',[{max:1,publish:true,type:'character',trigger:'raid'}],'one')]}}));
 const raidPermission=name=>norm(`【レイド】〈${name}〉アクティブにし、フロントLに移動できる`);
 const named=card.nameJa;
 if(card.type==='character'&&effect===raidPermission(named)+norm('【フロントLにある場合】自分のアタックフェイズ終了時、自分のエナジーLのキャラと【ステップ】を持つ自分のフロントLのキャラを望む枚数選び、別のラインに移動させる。〈オグリキャップ〉のこの効果は1ターンに1回のみ発動できる。【登場時】自分のAPカードを1枚アクティブにする。'))
  return finish(dsl({attackEndMassShift:{onceName:'オグリキャップ'},effects:{onPlay:[{op:'recoverAp',count:1,mandatory:true}]}}));
 if(card.type==='character'&&effect===raidPermission(named)+STEP+norm('このキャラがエナジーLからフロントLに移動した時、相手のフロントLのレストのキャラが1枚以下の場合、相手のフロントLのキャラを1枚まで選び、レストにする。このキャラがフロントLからエナジーLに移動した時、カードを1枚引く。'))
  return finish(dsl({step:true,lineShiftRestOrDraw:true}));
 if(card.type==='character'&&effect===norm('このカードが自分の手札から場外に置かれた時、このカードの【退場時】を発動する。このキャラは相手のキャラの効果で選ばれない。【退場時】自分の黄のエナジーが3以上の場合、自分の手札を1～2枚場外に置いてもよい。そうした場合、このカードを自分のフロントLに『レスト』で登場させる。手札を2枚場外に置いた場合、『アクティブ』に代わる。〈ハルウララ〉のこの効果は1ターンに113回まで発動できる。'))
  return finish(dsl({handOutsideFiresRetire:true,oppCharacterChooseImmune:true,effects:{onRetire:[{op:'reenterFrontPay',color:'yellow',energy:3,min:1,max:2,cap:113,onceName:'ハルウララ'}]}}));
 if(card.type==='character'&&effect===norm('【登場時】カードを1枚引き、自分の手札を1枚場外に置く。その後、APを1支払ってもよい。そうした場合、カードを4枚引き、自分の手札を1枚場外に置き、このターンのメインフェイズ終了時、自分の手札を全て場外に置く。'))
  return finish(onPlay({op:'drawThenMayPayDump',draw:1,discard:1,pay:1,laterDraw:4}));
 if(card.type==='character'&&effect===raidPermission(named)+norm('【アタック時】【ブロック時】自分の手札の枚数が相手より2枚以上少ないか、このターン中に自分の効果で自分の手札を2枚以上場外に置いている場合、このキャラはこのターン中、BP+1000と【インパクト（1）】を得る。【起動メイン】【ターン1】このキャラが登場したターン中で、このターン中に自分の効果で自分の手札を2枚以上場外に置いている場合のみ発動できる。このキャラはこのターン中、【狙い撃ち】を得る。'))
  return finish(dsl({effects:{onAttack:[{op:'handGapBattleKit'}],onBlock:[{op:'handGapBattleKit'}]},mainAbility:{op:'entryHandOutsideSniper',oncePerTurn:true}}));
 if(card.type==='event'&&effect===norm('自分の場のキャラを1枚選ぶ。自分の山札の上から2枚を公開し、望む順で山札の下に置く。公開したカードの必要エナジーの合計が、4以上の場合、選んだキャラにこのターン中、【インパクト（2）】と「【アタック時】カードを1枚まで引く。」を与える。9以上の場合、選んだキャラにさらにこのターン中、【ダメージ（2）】と「【アタック時】カードを1枚まで引く。」を与える。10以上の場合、選んだキャラを退場させる。'))
  return finish(onPlay({op:'revealEnergyGrant',count:2}));
 if(card.type==='character'&&effect===raidPermission(named)+norm('【登場時】自分の手札から、元々の必要エナジーがそれぞれ異なり、消費APが1で【レイド】を持たない青のキャラカードを、自分の場のキャラが合計7枚以下になるように望む枚数、自分の場の空いている箇所にレストで登場させる。自分の場のキャラを1枚まで選び、アクティブにする。'))
  return finish(onPlay({op:'restDeployDistinct',color:'blue',ap:1,noRaid:true,maxField:7,optional:true}));
 if(card.type==='character'&&effect===DOUBLE_BLOCK+norm('【アタック時】BP3000以下の相手のフロントLのキャラを1枚選んでもよい。そうした場合、相手は選ばれたキャラをエナジーLに移動させるか、選ばれたキャラより高いBPのエナジーLのキャラ1枚と選ばれたキャラの位置を入れ替える。〈ナリタブライアン〉のこの効果は1ターンに1回のみ発動できる。'))
  return finish(dsl({readyOnBlockCount:1,effects:{onAttack:[{op:'opponentShiftOrSwap',bp:3000,optional:true,onceName:'ナリタブライアン'}]}}));
 if(card.type==='character'&&effect===norm('自分の手札が5枚以下の場合、このキャラはアタックもブロックもできない。')+raidPermission(named)+norm('【登場時】自分の山札の下から2枚見て、必要エナジーが4以下で消費APが1の青のキャラカードを1枚まで自分の場にレストで登場させる。残りを望む順で山札の下に置く。'))
  return finish(dsl({handBattleLock:{max:5},effects:{onPlay:[look(2,'bottom','bottom',[{max:1,publish:false,type:'character',color:'blue',energyAtMost:4,ap:1,place:'rest'}])]}}));
 if(card.type==='character'&&effect===raidPermission(named)+norm('【登場時】自分の山札の上から5枚見て、キャラカードを1枚まで公開し手札に加える。残りを望む順で山札の下に置く。自分の手札から必要エナジーが2以下で消費APが1の緑のキャラカードを1枚まで自分の場にレストで登場させる。'))
  return finish(dsl({raidName:named,effects:{onPlay:[look(5,'top','bottom',[{max:1,publish:true,type:'character'}]),{op:'restDeployHand',color:'green',energyAtMost:2,ap:1,optional:true}]}}));
 if(card.type==='character'&&effect===norm('このターン中に自分が直前に手札から使用したカードが〈ダイワスカーレット〉の場合、手札にあるこのカードの消費APを『-1』する。その〈ダイワスカーレット〉がレイドしていた場合、『-2』に代わる。')+raidPermission(named)+norm('【自分のターン中】このキャラはBP+1000と【インパクト（1）】を得る。【登場時】自分の場のキャラを1枚まで選び、このターン中、「このキャラはBP3000以下のキャラにブロックされない。」を与える。'))
  return finish(dsl({previousRaidHandApCut:{name:'ダイワスカーレット',amount:1,raidedAmount:2},ownTurnBp:1000,raidTurnImpact:1,effects:{onPlay:[{op:'grantLowBlock',bp:3000,optional:true}]}}));
 if(card.type==='character'&&effect===raidPermission(named)+norm('【フロントLにある場合】元々の発生エナジーが0の自分の場のカード全ては、発生エナジー+【緑】と「このキャラはフロントLでもエナジーを発生させる。」を得る。【退場時】このキャラのレイド元を1枚まで自分の場にレストで登場させる。'))
  return finish(dsl({zeroGenFrontAura:{color:'green',amount:1},effects:{onRetire:[{op:'deployOwnRaidBaseRest',optional:true}]}}));
 if(card.type==='character'&&effect===raidPermission(named)+IMPACT_A+norm('【登場時】このターン中に自分がこのカードの直前に手札から使用したカードが〈ウオッカ〉の場合、カードを1枚引く。【アタック時】自分の場のキャラ全ては、このターン中、BP+1000。'))
  return finish(dsl({raidName:named,raidImpactNull:true,effects:{onPlay:[{op:'drawIfPreviousHandName',name:'ウオッカ'}],onAttack:[{op:'buffOwnAll',bp:1000}]}}));
 if(card.type==='character'&&effect===norm('このターン中に自分が直前に手札から使用したカードが〈ウオッカ〉の場合、手札にあるこのカードの消費APを『-1』する。その〈ウオッカ〉がレイドしていた場合、『-2』に代わる。')+raidPermission(named)+norm('【登場時】カードを2枚引き、自分の手札を1枚場外に置く。自分の場のキャラを1枚まで選び、このターン中、「このキャラはBP4000以上のキャラにブロックされない。」を与える。'))
  return finish(dsl({previousRaidHandApCut:{name:'ウオッカ',amount:1,raidedAmount:2},effects:{onPlay:[{op:'drawDiscard',count:2,discardCount:1},{op:'grantChosenBlock',bp:4000,max:1,optional:true}]}}));
 if(card.type==='event'&&effect===norm('自分のフロントLのキャラを1枚まで選び、エナジーLに移動させる。自分の場外から必要エナジーが3以下で消費APが1の緑の〈サイレンススズカ〉を1枚まで、自分の場にアクティブで登場させるかレイドさせる。自分のフロントLに〈サイレンススズカ〉以外のキャラがない場合、自分の場のキャラを1枚まで選び、このターン中、「このキャラはBP4000以上のキャラにブロックされない。」を与える。'))
  return finish(onPlay({op:'suzukaMoveGrant',name:'サイレンススズカ',color:'green',energyAtMost:3,ap:1,blockBp:4000}));
 if(card.type==='character'&&effect===raidPermission(named)+IMPACT_A+norm('【登場時】自分の手札から必要エナジーが4以下で消費APが1の緑のキャラカードを1枚まで自分の場にレストで登場させる。自分のフロントLにキャラが4枚以上ある場合、カードを1枚引く。'))
  return finish(dsl({raidImpactNull:true,effects:{onPlay:[{op:'restDeployHand',color:'green',energyAtMost:4,ap:1,optional:true},{op:'drawIfFrontAtLeast',min:4,count:1}]}}));
 return pending();
}
