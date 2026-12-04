// Exact Japanese print → shared V2 DSL for ウマ娘 プリティーダービー.
// A sentence stays out until it matches a shared program. A Rugia raid frame,
// and a raid print Rugia has not split yet, stays out of the battle pack.
// Nothing here is a title opcode.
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
function closed(card){
 if(card.raidFrame)return true;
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
 return pending();
}
