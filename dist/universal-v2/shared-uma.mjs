// Shared printed sentences used by ウマ娘 プリティーダービー.
// No card-id opcode. A look keeps every inspected card, including cards
// that cannot be chosen. A full line is removal. Energy 0 stays 0.
const COLORS=['blue','yellow','green','purple','red'];
const text=v=>typeof v==='string'&&!!v.trim()&&v.length<=80&&v===v.trim();
const keys=(e,...allowed)=>{
 const found=Object.keys(e);
 return found.length===allowed.length&&found.every(k=>allowed.includes(k));
};
const bpStep=v=>Number.isInteger(v)&&v>=500&&v<=50000&&v%500===0;

export const UMA_OPS=Object.freeze([
 'lookFiltered','mayPayDrawIfHand','placeOppFrontBottom','grantChosenBlock',
 'discardExactRecover','drawPlaceBuff','lifeTopIf','selfImpactNullUntilNext',
 'activeIfEnergyLine','swapOrMoveFront','bottomRevealEntry','payActiveDrawPlace',
 'raidWatch','mayDiscardSelfBottom','buffThenMaybeDraw','discardThenActive','mayShiftOwnOnRaided',
 'lineChangeBuff','energyToFront','raidReward',
 'handGapBattleKit','revealEnergyGrant','restDeployDistinct','opponentShiftOrSwap',
 'restDeployHand','reenterFrontPay','grantLowBlock','drawThenMayPayDump','buffOwnAll',
 'drawIfFrontAtLeast','suzukaMoveGrant'
]);
const OPS=new Set(UMA_OPS);
const MAINS=new Set([
 'restBuffIfHandAtLeast','frontPairBuff','restDiscardActiveBuff','moveSelfIfActive',
 'doubleAttackCost','energyManyToFront','perHandBuffMove','entryTurnBottomLook',
 'restRetirePrintedGrant','restDiscardShift','entryHandOutsideSniper'
]);

function takeOk(take){
 if(!take||typeof take!=='object'||Array.isArray(take))return false;
 if(take.max!==1||typeof take.publish!=='boolean')return false;
 if(take.type!==undefined&&take.type!=='character')return false;
 if(take.trait!==undefined&&!text(take.trait))return false;
 if(take.trigger!==undefined&&take.trigger!=='raid')return false;
 if(take.color!==undefined&&!COLORS.includes(take.color))return false;
 if(take.energyAtMost!==undefined&&(!Number.isInteger(take.energyAtMost)||
  take.energyAtMost<0||take.energyAtMost>30))return false;
 if(take.energyAtLeast!==undefined&&(!Number.isInteger(take.energyAtLeast)||
  take.energyAtLeast<0||take.energyAtLeast>30))return false;
 if(take.ap!==undefined&&take.ap!==1)return false;
 if(take.place!==undefined&&take.place!=='rest')return false;
 if(take.noRaid!==undefined&&take.noRaid!==true)return false;
 const allowed=['max','publish','type','trait','trigger','color','energyAtMost','energyAtLeast','ap','place','noRaid'];
 return Object.keys(take).every(k=>allowed.includes(k));
}

export function verifyUmaOp(e){
 if(!e||!OPS.has(e.op)||['lineChangeBuff','energyToFront','raidReward'].includes(e.op))return false;
 if(e.op==='lookFiltered'){
  const takes=e.takes;
  if(!Number.isInteger(e.count)||e.count<1||e.count>10||
   !['top','bottom'].includes(e.from)||
   !['bottom','bottomOrOutside','outside'].includes(e.rest)||
   !Array.isArray(takes)||takes.length<1||takes.length>2||!takes.every(takeOk)||
   (e.after!==undefined&&e.after!=='one'&&e.after!=='each'))
   throw Error('Invalid filtered look');
  const allowed=['op','count','from','rest','takes',...(e.after?['after']:[])];
  if(!keys(e,...allowed))throw Error('Invalid filtered look');
  return true;
 }
 if(e.op==='mayPayDrawIfHand'&&!(e.handAtMost===3&&e.pay===1&&e.draw===2&&
  keys(e,'op','handAtMost','pay','draw')))throw Error('Invalid paid draw');
 if(e.op==='placeOppFrontBottom'&&!(e.optional===true&&keys(e,'op','optional')))
  throw Error('Invalid opponent deck-bottom placement');
 if(e.op==='grantChosenBlock'&&!(e.bp===4000&&e.optional===true&&
  ((e.max===1||e.max===2)&&e.scale===undefined&&keys(e,'op','bp','max','optional')||
   e.scale==='energy7'&&e.max===undefined&&keys(e,'op','bp','scale','optional'))))
  throw Error('Invalid chosen blocker ceiling');
 if(e.op==='discardExactRecover'&&!(e.count===2&&e.optional===true&&text(e.name)&&
  keys(e,'op','count','optional','name')))throw Error('Invalid discard recover');
 if(e.op==='drawPlaceBuff'&&!(e.draw===2&&e.place==='bottom'&&e.bp===1000&&e.max===2&&
  keys(e,'op','draw','place','bp','max')))throw Error('Invalid draw, place, and buff');
 if(e.op==='lifeTopIf'&&!(e.lifeAtMost===6&&keys(e,'op','lifeAtMost')))
  throw Error('Invalid life placement');
 if(e.op==='selfImpactNullUntilNext'&&!keys(e,'op'))
  throw Error('Invalid impact-null duration');
 if(e.op==='activeIfEnergyLine'&&!(e.min===7&&e.line==='energy'&&
  keys(e,'op','min','line')))throw Error('Invalid energy-line active');
 if(e.op==='swapOrMoveFront'&&!(e.line==='energy'&&e.maxEnergy===3&&
  keys(e,'op','line','maxEnergy')))throw Error('Invalid energy-line swap');
 if(e.op==='bottomRevealEntry'&&!(e.color==='blue'&&e.ap===1&&text(e.name)&&e.bp===1000&&
  keys(e,'op','color','ap','name','bp')))throw Error('Invalid bottom reveal entry');
 if(e.op==='payActiveDrawPlace'&&!(e.pay===1&&e.draw===2&&keys(e,'op','pay','draw')))
  throw Error('Invalid paid active draw');
 if(e.op==='raidWatch'&&!(e.bp===1000&&e.draw===1&&keys(e,'op','bp','draw')))
  throw Error('Invalid raid watch');
 if(e.op==='mayDiscardSelfBottom'&&!keys(e,'op'))
  throw Error('Invalid optional deck-bottom return');
 if(e.op==='buffThenMaybeDraw'){
  const draw=e.draw===1&&e.handAtMost===3;
  const plain=e.draw===undefined&&e.handAtMost===undefined;
  if(!(e.bp===1000&&e.optional===true&&e.minOutside===2&&(draw||plain)&&
   keys(e,'op','bp','optional','minOutside',...(draw?['handAtMost','draw']:[]))))
   throw Error('Invalid buff and conditional draw');
  return true;
 }
 if(e.op==='discardThenActive'&&!(e.count===2&&e.optional===true&&keys(e,'op','count','optional')))
  throw Error('Invalid discard then active');
 if(e.op==='mayShiftOwnOnRaided'&&!keys(e,'op'))
  throw Error('Invalid raid-base line shift');
 if(e.op==='handGapBattleKit'&&!keys(e,'op'))
  throw Error('Invalid hand-gap battle kit');
 if(e.op==='revealEnergyGrant'&&!(e.count===2&&keys(e,'op','count')))
  throw Error('Invalid revealed-energy grant');
 if(e.op==='restDeployDistinct'&&!(e.color==='blue'&&e.ap===1&&e.noRaid===true&&
  e.maxField===7&&e.optional===true&&keys(e,'op','color','ap','noRaid','maxField','optional')))
  throw Error('Invalid distinct rest entry');
 if(e.op==='opponentShiftOrSwap'&&!(e.bp===3000&&e.optional===true&&text(e.onceName)&&
  keys(e,'op','bp','optional','onceName')))
  throw Error('Invalid opponent shift');
 if(e.op==='restDeployHand'&&!(COLORS.includes(e.color)&&Number.isInteger(e.energyAtMost)&&
  e.energyAtMost>=0&&e.energyAtMost<=30&&e.ap===1&&e.optional===true&&
  keys(e,'op','color','energyAtMost','ap','optional')))
  throw Error('Invalid rested hand entry');
 if(e.op==='reenterFrontPay'&&!(e.color==='yellow'&&e.energy===3&&e.min===1&&e.max===2&&
  e.cap===113&&text(e.onceName)&&keys(e,'op','color','energy','min','max','cap','onceName')))
  throw Error('Invalid paid reentry');
 if(e.op==='grantLowBlock'&&!(e.bp===3000&&e.optional===true&&keys(e,'op','bp','optional')))
  throw Error('Invalid low-BP block grant');
 if(e.op==='drawThenMayPayDump'&&!(e.draw===1&&e.discard===1&&e.pay===1&&e.laterDraw===4&&
  keys(e,'op','draw','discard','pay','laterDraw')))
  throw Error('Invalid paid hand dump');
 if(e.op==='buffOwnAll'&&!(e.bp===1000&&keys(e,'op','bp')))
  throw Error('Invalid field buff');
 if(e.op==='drawIfFrontAtLeast'&&!(e.min===4&&e.count===1&&keys(e,'op','min','count')))
  throw Error('Invalid front-count draw');
 if(e.op==='suzukaMoveGrant'&&!(text(e.name)&&e.color==='green'&&e.energyAtMost===3&&
  e.ap===1&&e.blockBp===4000&&keys(e,'op','name','color','energyAtMost','ap','blockBp')))
  throw Error('Invalid active-or-raid entry');
 return true;
}

export function umaMain(card,main){
 if(!main||!MAINS.has(main.op))return false;
 const k=Object.keys(main);
 const has=(...allowed)=>k.length===allowed.length&&k.every(key=>allowed.includes(key));
 if(main.op==='restBuffIfHandAtLeast'){
  if(!(card.type==='character'&&main.oncePerTurn===false&&main.rest===true&&
   main.minHand===6&&main.bp===1000&&main.optional===false&&main.excludeSelf===true&&
   has('op','oncePerTurn','rest','minHand','bp','optional','excludeSelf')))
   throw Error(card.id+' invalid hand-gated rest');
  return true;
 }
 if(main.op==='frontPairBuff'){
  if(!(card.type==='character'&&main.oncePerTurn===true&&main.frontOnly===true&&
   main.bp===3000&&main.optional===true&&
   has('op','oncePerTurn','frontOnly','bp','optional')))
   throw Error(card.id+' invalid front pair buff');
  return true;
 }
 if(main.op==='restDiscardActiveBuff'){
  if(!(card.type==='character'&&main.rest===true&&main.discard===2&&main.bp===1000&&
   has('op','rest','discard','bp')))
   throw Error(card.id+' invalid rest discard pair');
  return true;
 }
 if(main.op==='moveSelfIfActive'){
  if(!(card.type==='character'&&main.oncePerTurn===true&&main.discard===1&&
   main.requireActive===true&&has('op','oncePerTurn','discard','requireActive')))
   throw Error(card.id+' invalid active line move');
  return true;
 }
 if(main.op==='doubleAttackCost'){
  if(!(card.type==='character'&&main.oncePerTurn===true&&main.discard===2&&
   has('op','oncePerTurn','discard')))
   throw Error(card.id+' invalid double-attack cost');
  return true;
 }
 if(main.op==='energyManyToFront'){
  if(!(card.type==='character'&&main.oncePerTurn===true&&main.rest===true&&
   main.discard===1&&main.energyOnly===true&&
   has('op','oncePerTurn','rest','discard','energyOnly')))
   throw Error(card.id+' invalid energy-line move');
  return true;
 }
 if(main.op==='perHandBuffMove'){
  if(!(card.type==='character'&&main.oncePerTurn===true&&main.discard===1&&
   main.per===500&&has('op','oncePerTurn','discard','per')))
   throw Error(card.id+' invalid per-hand buff');
  return true;
 }
 if(main.op==='entryTurnBottomLook'){
  if(!(card.type==='character'&&main.oncePerTurn===true&&main.entryTurnOnly===true&&
   main.maxEnergy===3&&main.look===4&&main.take===2&&
   has('op','oncePerTurn','entryTurnOnly','maxEnergy','look','take')))
   throw Error(card.id+' invalid entry look');
  return true;
 }
 if(main.op==='restRetirePrintedGrant'){
  if(!(card.type==='character'&&main.rest===true&&main.retireSelf===true&&
   main.energy===7&&main.bp===1000&&main.impact===1&&main.damage===2&&
   has('op','rest','retireSelf','energy','bp','impact','damage')))
   throw Error(card.id+' invalid rest retire grant');
  return true;
 }
 if(main.op==='restDiscardShift'){
  if(!(card.type==='character'&&main.rest===true&&main.discard===1&&
   has('op','rest','discard')))
   throw Error(card.id+' invalid rest discard shift');
  return true;
 }
 if(main.op==='entryHandOutsideSniper'){
  if(!(card.type==='character'&&main.oncePerTurn===true&&has('op','oncePerTurn')))
   throw Error(card.id+' invalid entry sniper');
  return true;
 }
 return false;
}

export function validateUmaCard(card){
 if(card.lineChangeBuff!==undefined&&(card.type!=='character'||
  card.lineChangeBuff?.bp!==1500||Object.keys(card.lineChangeBuff).length!==1))
  throw Error(card.id+' invalid line-change buff');
 if(card.frontProtectsLowBp!==undefined&&(card.type!=='character'||
  card.frontProtectsLowBp!==3000))
  throw Error(card.id+' invalid front protection');
 if(card.energyLineAttack!==undefined&&(card.type!=='character'||
  card.energyLineAttack!==true))
  throw Error(card.id+' invalid energy-line attack');
 if(card.allZoneHandCountEnergyCut!==undefined){
  const cut=card.allZoneHandCountEnergyCut;
  if(card.type!=='character'||cut?.minOther!==6||cut?.amount!==3||
   cut.color!==card.color||cut.amount>card.energy||
   Object.keys(cut).length!==3)
   throw Error(card.id+' invalid all-zone hand discount');
 }
 if(card.previousRaidHandApCut!==undefined){
  const cut=card.previousRaidHandApCut;
  if(!['event','character'].includes(card.type)||!text(cut?.name)||cut.amount!==1||
   cut.raidedAmount!==2||Object.keys(cut).length!==3)
   throw Error(card.id+' invalid previous raid AP cut');
 }
 if(card.handBattleLock!==undefined&&(card.type!=='character'||card.handBattleLock?.max!==5||
  Object.keys(card.handBattleLock).length!==1))
  throw Error(card.id+' invalid hand battle lock');
 if(card.zeroGenFrontAura!==undefined){
  const aura=card.zeroGenFrontAura;
  if(card.type!=='character'||aura?.color!=='green'||aura?.amount!==1||
   Object.keys(aura).length!==2)
   throw Error(card.id+' invalid zero-generation aura');
 }
 if(card.raidTurnImpact!==undefined&&(card.type!=='character'||card.raidTurnImpact!==1))
  throw Error(card.id+' invalid raid-turn impact');
 if(card.attackEndMassShift!==undefined&&(card.type!=='character'||
  !text(card.attackEndMassShift?.onceName)||Object.keys(card.attackEndMassShift).length!==1))
  throw Error(card.id+' invalid attack-end shift');
 if(card.lineShiftRestOrDraw!==undefined&&(card.type!=='character'||
  card.lineShiftRestOrDraw!==true))
  throw Error(card.id+' invalid line-shift follow-up');
 if(card.handOutsideFiresRetire!==undefined&&(card.type!=='character'||
  card.handOutsideFiresRetire!==true))
  throw Error(card.id+' invalid hand-outside retirement');
}

function live(api,pack,s,c){
 if(!c||c.faceDown||api.originalEffectsDisabled(s,c))return false;
 return api.raidBoxTextLive(pack,c,'main');
}
function ask(s,pending){s.pending={kind:'effect-uma',...pending};}
function clear(api,pack,s){s.pending=null;api.continueQueue(pack,s);}
function matches(api,pack,s,card,take){
 const d=api.card(pack,card);
 const energy=api.effectiveRequiredEnergy(pack,s,card);
 if(take.type&&d.type!==take.type)return false;
 if(take.trait&&!(d.traits||[]).includes(take.trait))return false;
 if(take.trigger&&d.trigger!==take.trigger)return false;
 if(take.color&&d.color!==take.color)return false;
 if(Number.isInteger(take.energyAtMost)&&!(d.type==='character'&&energy<=take.energyAtMost))return false;
 if(Number.isInteger(take.energyAtLeast)&&!(d.type==='character'&&energy>=take.energyAtLeast))return false;
 if(take.ap===1&&d.ap!==1)return false;
 if(take.noRaid===true&&d.raidName)return false;
 return true;
}
function handOutsideCount(s,owner){
 return (s.zoneMoveEvents||[]).filter(e=>e.turn===s.turn&&e.owner===owner&&
  e.controller===owner&&e.from==='hand'&&e.to==='outside'&&e.reason==='own-effect').length;
}
function handGap(s,owner){
 const mine=s.players[owner].hand.length,theirs=s.players[1-owner].hand.length;
 return mine<=theirs-2||handOutsideCount(s,owner)>=2;
}
function fieldCharacters(api,pack,pl){
 return api.field(pl).filter(c=>c.faceDown!==true&&api.card(pack,c).type==='character');
}
function currentEnergyAtMost(api,pack,s,c,max){
 return !!c&&c.faceDown!==true&&api.card(pack,c).type==='character'&&
  api.effectiveRequiredEnergy(pack,s,c)<=max;
}
function emptySlots(pl){
 const acts=[];
 for(const line of ['front','energy'])pl[line].forEach((c,slot)=>{
  if(!c)acts.push({type:'uma',mode:'emptySlot',line,slot});
 });
 return acts;
}
function fieldSlots(api,pl){
 const acts=[];
 for(const line of ['front','energy'])for(const dest of api.legalDestinations(pl,line))
  acts.push({type:'uma',mode:'fieldSlot',line,slot:dest.slot,
   ...(dest.replaceUid?{replaceUid:dest.replaceUid}:{})});
 return acts;
}
function onceUsed(s,owner,key){return (s.mainReadyOnceByName?.[owner]||[]).includes(key);}
function markOnce(s,owner,key){
 if(!s.mainReadyOnceByName[owner].includes(key))s.mainReadyOnceByName[owner].push(key);
}
function resumeLater(s,pending){
 s.effectQueue.unshift({op:'resumeUma',owner:pending.player,sourceUid:pending.sourceUid,pending});
 s.pending=null;
}
function remaining(q){return q.uids.filter(uid=>!q.taken.includes(uid)&&!q.ordered.includes(uid));}
function characters(api,pack,pl,except=null){
 return api.field(pl).filter(c=>c.uid!==except&&c.faceDown!==true&&
  api.card(pack,c).type==='character');
}
function buff(c,bp,extra){c.buffs??=[];c.buffs.push({bp,...extra});}
function pay(api,pack,s,p,pl,source){
 api.spendAp(pl,1);
 api.noteEffectApPaid(pack,s,p,source.uid);
}
function rest(api,s,p,c){api.noteOwnEffectRest(s,p,c);c.ready=false;}

function openLook(api,pack,s,job){
 const pl=s.players[job.owner];
 const n=Math.min(job.count,pl.deck.length);
 if(!n)return;
 // Looking does not move cards. Keep the inspected bottom cards at the
 // actual bottom until the controller chooses their final order.
 const uids=(job.from==='bottom'?pl.deck.slice(-n):pl.deck.slice(0,n)).map(c=>c.uid);
 ask(s,{player:job.owner,sourceUid:job.sourceUid,op:'lookFiltered',mode:'take',
  from:job.from,uids,takes:job.takes.map(t=>({...t})),takeIndex:0,taken:[],ordered:[],
  rest:job.rest,after:job.after||null});
}
function afterLook(api,pack,s,q){
 const left=remaining(q);
 if(left.length&&q.mode!=='discard'){
  if(q.rest==='outside'){dump(api,pack,s,q,left);return;}
  if(q.rest==='bottomOrOutside'){q.mode='restChoice';return;}
  q.mode='order';
  return;
 }
 const need=q.after==='each'?q.taken.length:q.after==='one'&&q.taken.length?1:0;
 if(need&&s.players[q.player].hand.length){q.mode='discard';q.need=need;q.paid=[];return;}
 clear(api,pack,s);
}
function dump(api,pack,s,q,uids){
 const pl=s.players[q.player];
 for(const uid of uids){
  const index=pl.deck.findIndex(c=>c.uid===uid);
  if(index<0)throw Error('Looked card left the deck');
  api.moveOwnedLinear(pack,s,{owner:q.player,from:'deck',to:'outside',index,
   reason:'own-effect',sourceUid:q.sourceUid});
  q.ordered.push(uid);
 }
 afterLook(api,pack,s,q);
}
function takeCard(api,pack,s,q,uid){
 const pl=s.players[q.player];
 const index=pl.deck.findIndex(c=>c.uid===uid);
 if(index<0)throw Error('Looked card left the deck');
 const take=q.takes[q.takeIndex];
 if(take.place==='rest'){
  q.mode='restSlot';q.deployUid=uid;return;
 }
 const physical=api.moveOwnedLinear(pack,s,{owner:q.player,from:'deck',to:'hand',index,
  reason:'own-effect',sourceUid:q.sourceUid});
 if(take.publish)api.publishAdded(pack,s,q.player,physical);
 q.taken.push(uid);
 q.takeIndex++;
 if(q.takeIndex>=q.takes.length)afterLook(api,pack,s,q);
}
function finishRestTake(api,pack,s,q){
 q.taken.push(q.deployUid);
 q.takeIndex++;
 delete q.deployUid;
 q.mode='take';
 if(q.takeIndex>=q.takes.length)afterLook(api,pack,s,q);
}

export function umaEventReady(api,pack,s,owner,job){
 if(!job)return null;
 if(job.op==='revealEnergyGrant')
  return fieldCharacters(api,pack,s.players[owner]).length>0;
 if(job.op!=='retireOppFrontOneUnderBp'||job.optional!==false||job.must!==true)return null;
 return s.players[1-owner].front.some(c=>c&&api.bp(pack,s,c)<=job.bp);
}

function applyHandGap(api,pack,s,job){
 const owner=job.owner;
 const self=api.location(s,owner,job.sourceUid)?.c;
 if(!self||self.faceDown||!handGap(s,owner)||!Number.isInteger(self.fieldEntryStamp))return;
 buff(self,1000,{untilTurn:s.turn});
 self.impactGranted={turn:s.turn,stamp:self.fieldEntryStamp,amount:1};
}
function distinctCandidates(api,pack,pl,job,used){
 return pl.hand.filter(c=>{
  const d=api.card(pack,c);
  return d.type==='character'&&d.color===job.color&&d.ap===job.ap&&
   (job.noRaid!==true||!d.raidName)&&!used.includes(d.energy);
 });
}
function openDistinct(api,pack,s,owner,sourceUid,job,used){
 const pl=s.players[owner];
 const room=fieldCharacters(api,pack,pl).length<job.maxField&&emptySlots(pl).length;
 const choices=room?distinctCandidates(api,pack,pl,job,used).map(c=>c.uid):[];
 if(!choices.length){
  const wake=fieldCharacters(api,pack,pl).map(c=>c.uid);
  if(wake.length)ask(s,{player:owner,sourceUid,op:'restDeployDistinct',mode:'wake',choices:wake});
  return;
 }
 ask(s,{player:owner,sourceUid,op:'restDeployDistinct',mode:'distinct',choices,used:[...used],
  color:job.color,ap:job.ap,noRaid:job.noRaid,maxField:job.maxField});
}
function suzukaCandidates(api,pack,pl,job){
 return pl.outside.filter(c=>{
  const d=api.card(pack,c);
  return d.type==='character'&&d.color===job.color&&d.ap===job.ap&&d.energy<=job.energyAtMost&&
   api.cardHasName(d,job.name,false);
 });
}
function frontOnlyNamed(api,pack,pl,name){
 return pl.front.filter(c=>c&&c.faceDown!==true&&api.card(pack,c).type==='character')
  .every(c=>api.cardHasName(api.card(pack,c),name,false));
}
function openSuzukaGrant(api,pack,s,q){
 const pl=s.players[q.player];
 if(!frontOnlyNamed(api,pack,pl,q.name)){clear(api,pack,s);return;}
 const choices=fieldCharacters(api,pack,pl).map(c=>c.uid);
 if(!choices.length){clear(api,pack,s);return;}
 ask(s,{player:q.player,sourceUid:q.sourceUid,op:q.op,mode:'block',choices,bp:q.blockBp,
  max:1,picked:[]});
}
function attackShiftChoices(api,pack,s,owner){
 const pl=s.players[owner];
 return fieldCharacters(api,pack,pl).filter(c=>{
  if(pl.energy.some(x=>x?.uid===c.uid))return api.canEffectLineMove(pack,s,owner,c,'front');
  return pl.front.some(x=>x?.uid===c.uid)&&api.card(pack,c).step===true&&
   api.raidBoxTextLive(pack,c,'step')&&api.canEffectLineMove(pack,s,owner,c,'energy');
 }).map(c=>c.uid);
}
function openAttackShift(api,pack,s,owner,sourceUid){
 const choices=attackShiftChoices(api,pack,s,owner);
 if(!choices.length)return false;
 ask(s,{player:owner,sourceUid,op:'offerAttackEndShift',mode:'mass',choices,selected:[],plans:[]});
 return true;
}
// Reserve every departure before arranging destinations. No physical card
// moves while the controller selects: official Q2510/Q2511 is simultaneous.
function massShiftBoard(s,q){
 const pl=s.players[q.player],selected=new Set(q.selected);
 const board={...pl,front:pl.front.map(c=>selected.has(c?.uid)?null:c),
  energy:pl.energy.map(c=>selected.has(c?.uid)?null:c)};
 for(const plan of q.plans)board[plan.line][plan.slot]={uid:plan.uid};
 return board;
}
function massShiftSlots(api,s,q){
 const pl=s.players[q.player],uid=q.selected[q.plans.length];
 const line=pl.front.some(c=>c?.uid===uid)?'energy':'front';
 return api.legalDestinations(massShiftBoard(s,q),line)
  .filter(dest=>!q.selected.includes(dest.replaceUid))
  .map(dest=>({type:'uma',mode:'fieldSlot',line,slot:dest.slot,
   ...(dest.replaceUid?{replaceUid:dest.replaceUid}:{})}));
}

export function runUmaJob(api,pack,s,job){
 if(job?.op==='resumeUma'){
  if(job.pending?.mode==='reopenDistinct')
   openDistinct(api,pack,s,job.owner,job.sourceUid,job.pending,job.pending.used||[]);
  else if(job.pending?.mode==='afterSuzuka')openSuzukaGrant(api,pack,s,job.pending);
  else if(job.pending?.mode==='done')s.pending=null;
  else s.pending=job.pending;
  return true;
 }
 if(job?.op==='dumpOwnHand'){
  const pl=s.players[job.owner];
  // "All" is the hand when this effect resolves. Earned hand-leave draws
  // resolve after these cards leave, and are not part of the discarded hand.
  const uids=pl.hand.map(c=>c.uid);
  for(const uid of uids){
   const index=pl.hand.findIndex(c=>c.uid===uid);
   if(index>=0)api.moveOwnedLinear(pack,s,{owner:job.owner,from:'hand',to:'outside',
    index,reason:'own-effect',sourceUid:job.sourceUid});
  }
  return true;
 }
 if(job?.op==='offerAttackEndShift'){
  const key=job.onceName+'|attackEnd';
  const self=api.location(s,job.owner,job.sourceUid)?.c;
  const onFront=s.players[job.owner].front.some(c=>c?.uid===job.sourceUid);
  if(!self||!onFront||onceUsed(s,job.owner,key))return true;
  markOnce(s,job.owner,key);
  openAttackShift(api,pack,s,job.owner,job.sourceUid);
  return true;
 }
 if(!OPS.has(job?.op))return false;
 const owner=job.owner,pl=s.players[owner];
 if(job.op==='lookFiltered'){openLook(api,pack,s,job);return true;}
 if(job.op==='mayPayDrawIfHand'){
  if(pl.hand.length<=job.handAtMost&&pl.apCards.some(c=>c.ready))
   ask(s,{player:owner,sourceUid:job.sourceUid,op:job.op,mode:'payAp',pay:job.pay,draw:job.draw});
  return true;
 }
 if(job.op==='placeOppFrontBottom'){
  const choices=s.players[1-owner].front.filter(c=>c&&api.card(pack,c).type==='character')
   .map(c=>c.uid);
  if(choices.length)ask(s,{player:owner,sourceUid:job.sourceUid,op:job.op,mode:'oppBottom',
   choices,optional:true});
  return true;
 }
 if(job.op==='grantChosenBlock'){
  const choices=characters(api,pack,pl).map(c=>c.uid);
  const max=job.scale==='energy7'?(api.energyTotal(pack,s,owner)>=7?2:1):job.max;
  if(choices.length)ask(s,{player:owner,sourceUid:job.sourceUid,op:job.op,mode:'block',
   choices,bp:job.bp,max,picked:[]});
  return true;
 }
 if(job.op==='discardExactRecover'){
  if(pl.hand.length>=job.count)ask(s,{player:owner,sourceUid:job.sourceUid,op:job.op,
   mode:'discardRecover',need:job.count,paid:[],name:job.name,optional:true});
  return true;
 }
 if(job.op==='drawPlaceBuff'){
  api.draw(pack,s,owner,job.draw);
  if(pl.hand.length)ask(s,{player:owner,sourceUid:job.sourceUid,op:job.op,mode:'placeBottom',
   bp:job.bp,max:job.max});
  return true;
 }
 if(job.op==='lifeTopIf'){
  if(pl.life.length<=job.lifeAtMost&&pl.deck.length){
   const physical=api.moveOwnedLinear(pack,s,{owner,from:'deck',to:'life',index:0,
    reason:'own-effect',sourceUid:job.sourceUid});
   api.publishWindow(pack,s,owner,[physical]);
  }
  return true;
 }
 if(job.op==='selfImpactNullUntilNext'){
  const loc=api.location(s,owner,job.sourceUid);
  if(loc&&Number.isInteger(loc.c.fieldEntryStamp))
   loc.c.impactNullGranted={untilOwnTurnStart:pl.ownTurns+1,stamp:loc.c.fieldEntryStamp,
    sourceUid:loc.c.uid};
  return true;
 }
 if(job.op==='activeIfEnergyLine'){
  const loc=api.location(s,owner,job.sourceUid);
  if(loc?.line==='energy'&&api.energyTotal(pack,s,owner)>=job.min)
   api.attemptFieldActive(s,owner,loc.c);
  return true;
 }
 if(job.op==='swapOrMoveFront'){
  const loc=api.location(s,owner,job.sourceUid);
  if(loc?.line!=='energy')return true;
  const choices=pl.front.filter(c=>c&&api.card(pack,c).type==='character'&&
   api.card(pack,c).energy<=job.maxEnergy).map(c=>c.uid);
  ask(s,{player:owner,sourceUid:job.sourceUid,op:job.op,mode:'swapOrFront',choices});
  return true;
 }
 if(job.op==='bottomRevealEntry'){
  if(!pl.deck.length)return true;
  const physical=pl.deck[pl.deck.length-1];
  const d=api.card(pack,physical);
  api.publishWindow(pack,s,owner,[physical]);
  const named=d.color===job.color&&d.ap===job.ap&&api.cardHasName(d,job.name,false);
  ask(s,{player:owner,sourceUid:job.sourceUid,op:job.op,mode:'bottomReveal',
   uid:physical.uid,named,bp:job.bp});
  return true;
 }
 if(job.op==='payActiveDrawPlace'){
  if(pl.apCards.some(c=>c.ready))
   ask(s,{player:owner,sourceUid:job.sourceUid,op:job.op,mode:'payActive',pay:job.pay,draw:job.draw});
  return true;
 }
 if(job.op==='raidWatch'){
  s.umaRaidWatch??={};
  const previous=s.umaRaidWatch[owner];
  const count=previous?.turn===s.turn?(previous.count??1)+1:1;
  s.umaRaidWatch[owner]={turn:s.turn,bp:job.bp,draw:job.draw,count};
  return true;
 }
 if(job.op==='mayDiscardSelfBottom'){
  const locOutside=pl.outside.some(c=>c.uid===job.sourceUid)||
   (pl.removed||[]).some(c=>c.uid===job.sourceUid);
  if(locOutside&&pl.hand.length)ask(s,{player:owner,sourceUid:job.sourceUid,op:job.op,
   mode:'selfBottom',optional:true});
  return true;
 }
 if(job.op==='discardThenActive'){
  if(pl.hand.length>=job.count)ask(s,{player:owner,sourceUid:job.sourceUid,op:job.op,
   mode:'discardActive',need:job.count,paid:[],optional:true});
  return true;
 }
 if(job.op==='buffThenMaybeDraw'){
  const moved=(s.zoneMoveEvents||[]).filter(e=>e.turn===s.turn&&e.owner===owner&&
   e.controller===owner&&e.from==='hand'&&e.to==='outside'&&e.reason==='own-effect').length;
  if(moved<(job.minOutside||0))return true;
  const choices=characters(api,pack,pl).map(c=>c.uid);
  ask(s,{player:owner,sourceUid:job.sourceUid,op:job.op,mode:'buffDraw',choices,
   bp:job.bp,handAtMost:job.handAtMost,draw:job.draw,optional:true});
  return true;
 }
 if(job.op==='mayShiftOwnOnRaided'){
  const choices=api.field(pl).filter(c=>api.card(pack,c).type==='character').map(c=>c.uid);
  if(choices.length)s.pending={kind:'effect-line-move',player:owner,sourceUid:job.sourceUid,
   choices,optional:true,excludeName:null,includeSelf:true,traitless:false,eventSource:true};
  return true;
 }
 if(job.op==='lineChangeBuff'){
  const choices=characters(api,pack,pl).map(c=>c.uid);
  if(choices.length)s.pending={kind:'effect-buff-own',player:owner,sourceUid:job.sourceUid,
   choices,filter:{field:'type',value:'character'},bp:job.bp,optional:true,excludeSelf:false};
  return true;
 }
 if(job.op==='energyToFront'){
  const choices=pl.energy.filter(c=>c&&c.uid!==job.sourceUid&&api.card(pack,c).type==='character')
   .map(c=>c.uid);
  if(choices.length)ask(s,{player:owner,sourceUid:job.sourceUid,op:job.op,mode:'energyFront',
   choices,optional:true});
  return true;
 }
 if(job.op==='raidReward'){
  api.draw(pack,s,owner,1);
  const target=api.field(pl).find(c=>c.uid===job.raidUid);
  if(target)buff(target,job.bp,{untilTurn:s.turn});
  return true;
 }
 if(job.op==='handGapBattleKit'){applyHandGap(api,pack,s,job);return true;}
 if(job.op==='buffOwnAll'){
  for(const c of fieldCharacters(api,pack,pl))buff(c,job.bp,{untilTurn:s.turn});
  return true;
 }
 if(job.op==='drawIfFrontAtLeast'){
  const fronts=pl.front.filter(c=>c&&c.faceDown!==true&&api.card(pack,c).type==='character').length;
  if(fronts>=job.min)api.draw(pack,s,owner,job.count);
  return true;
 }
 if(job.op==='grantLowBlock'){
  const choices=fieldCharacters(api,pack,pl).map(c=>c.uid);
  if(choices.length)ask(s,{player:owner,sourceUid:job.sourceUid,op:job.op,mode:'low',choices,bp:job.bp});
  return true;
 }
 if(job.op==='restDeployHand'){
  const choices=pl.hand.filter(c=>{
   const d=api.card(pack,c);
   return d.type==='character'&&d.color===job.color&&d.ap===job.ap&&d.energy<=job.energyAtMost;
  }).map(c=>c.uid);
  if(choices.length)ask(s,{player:owner,sourceUid:job.sourceUid,op:job.op,mode:'deployHand',choices});
  return true;
 }
 if(job.op==='restDeployDistinct'){openDistinct(api,pack,s,owner,job.sourceUid,job,[]);return true;}
 if(job.op==='drawThenMayPayDump'){
  api.draw(pack,s,owner,job.draw);
  if(pl.hand.length)ask(s,{player:owner,sourceUid:job.sourceUid,op:job.op,mode:'discard',
   need:job.discard,then:'payDump',pay:job.pay,laterDraw:job.laterDraw});
  else if(pl.apCards.some(c=>c.ready))ask(s,{player:owner,sourceUid:job.sourceUid,op:job.op,
   mode:'payDump',pay:job.pay,laterDraw:job.laterDraw});
  return true;
 }
 if(job.op==='reenterFrontPay'){
  const source=pl.outside.find(c=>c.uid===job.sourceUid)||pl.removed.find(c=>c.uid===job.sourceUid);
  if(!s.umaHandRetire)s.umaHandRetire=[{},{}];
  const used=s.umaHandRetire[owner][job.onceName]||0;
  if(!source||used>=job.cap||api.generatedColor(pack,s,owner,job.color)<job.energy||
   pl.hand.length<job.min)return true;
  s.umaHandRetire[owner][job.onceName]=used+1;
  ask(s,{player:owner,sourceUid:job.sourceUid,op:job.op,mode:'reenterPay',min:job.min,max:job.max});
  return true;
 }
 if(job.op==='revealEnergyGrant'){
  const choices=fieldCharacters(api,pack,pl).map(c=>c.uid);
  if(!choices.length)return true;
  ask(s,{player:owner,sourceUid:job.sourceUid,op:job.op,mode:'revealPick',choices,count:job.count});
  return true;
 }
 if(job.op==='opponentShiftOrSwap'){
  const key=job.onceName+'|shift';
  if(onceUsed(s,owner,key))return true;
  const choices=s.players[1-owner].front.filter(c=>c&&c.faceDown!==true&&
   api.card(pack,c).type==='character'&&api.bp(pack,s,c)<=job.bp).map(c=>c.uid);
  if(!choices.length)return true;
  markOnce(s,owner,key);
  ask(s,{player:owner,sourceUid:job.sourceUid,op:job.op,mode:'shiftPick',choices,bp:job.bp});
  return true;
 }
 if(job.op==='suzukaMoveGrant'){
  const choices=pl.front.filter(c=>c&&c.faceDown!==true&&api.card(pack,c).type==='character')
   .map(c=>c.uid);
  ask(s,{player:owner,sourceUid:job.sourceUid,op:job.op,mode:'shiftFront',choices,
   name:job.name,color:job.color,energyAtMost:job.energyAtMost,ap:job.ap,blockBp:job.blockBp});
  return true;
 }
 return false;
}

function lookActions(api,pack,s,q){
 const pl=s.players[q.player];
 if(q.mode==='take'){
  const take=q.takes[q.takeIndex];
  const picks=remaining(q).filter(uid=>{
   const card=pl.deck.find(c=>c.uid===uid);
   return card&&matches(api,pack,s,card,take);
  }).map(uid=>({type:'uma',mode:'pick',uid}));
  return [{type:'uma',mode:'skipTake'},...picks];
 }
 if(q.mode==='restChoice')return [{type:'uma',mode:'allOutside'},{type:'uma',mode:'orderBottom'}];
 if(q.mode==='order')return remaining(q).map(uid=>({type:'uma',mode:'toBottom',uid}));
 if(q.mode==='discard'||q.mode==='discardRecover'||q.mode==='discardActive'||q.mode==='selfBottom')
  return pl.hand.map(c=>({type:'uma',mode:'discard',uid:c.uid}));
 if(q.mode==='placeBottom')
  return pl.hand.map(c=>({type:'uma',mode:'discard',uid:c.uid}));
 if(q.mode==='placeOne')
  return pl.hand.flatMap(c=>[
   {type:'uma',mode:'discard',uid:c.uid},
   {type:'uma',mode:'bottomHand',uid:c.uid}]);
 return null;
}

export function legalUmaPending(api,pack,s){
 const q=s.pending;
 if(q?.kind!=='effect-uma')return null;
 const look=lookActions(api,pack,s,q);
 if(look){
  if(q.mode==='discardRecover'||q.mode==='selfBottom'||(q.mode==='discardActive'&&!q.paid?.length))
  return [{type:'uma',mode:'skip'},...look];
  return look;
 }
 if(q.mode==='payAp'||q.mode==='payActive')return [{type:'uma',mode:'skip'},{type:'uma',mode:'pay'}];
 if(q.mode==='oppBottom')return [{type:'uma',mode:'skip'},...q.choices.map(uid=>({type:'uma',mode:'bottom',uid}))];
 if(q.mode==='block'){
  const left=q.choices.filter(uid=>!q.picked.includes(uid));
  return [{type:'uma',mode:'skip'},...left.map(uid=>({type:'uma',mode:'grant',uid}))];
 }
 if(q.mode==='swapOrFront')
  return [{type:'uma',mode:'moveFront'},...q.choices.map(uid=>({type:'uma',mode:'swap',uid}))];
 if(q.mode==='bottomReveal'){
  const acts=[{type:'uma',mode:'toHand'}];
  if(q.named)acts.push({type:'uma',mode:'restEnter'});
  return acts;
 }
 if(q.mode==='enterSlot'){
  const pl=s.players[q.player];
  // A partially occupied line has only its empty cells available. Full-line
  // squeezing must carry the shared reducer's exact replacement UID.
  return fieldSlots(api,pl).map(action=>({...action,mode:'slot'}));
 }
 if(q.mode==='buffDraw')
  return [{type:'uma',mode:'skip'},...q.choices.map(uid=>({type:'uma',mode:'buff',uid}))];
 if(q.mode==='energyFront')
  return [{type:'uma',mode:'skip'},...q.choices.map(uid=>({type:'uma',mode:'move',uid}))];
 if(q.mode==='pair')
  return [{type:'uma',mode:'selfOnly'},...q.choices.map(uid=>({type:'uma',mode:'pair',uid}))];
 if(q.mode==='activeThenBuff')
  return [{type:'uma',mode:'skipActive'},...q.choices.map(uid=>({type:'uma',mode:'active',uid}))];
 if(q.mode==='buffOnly')
  return [{type:'uma',mode:'skipBuff'},...q.choices.map(uid=>({type:'uma',mode:'buff',uid}))];
 if(q.mode==='doubleCost')
  return [{type:'uma',mode:'discardTwo'},...(q.restChoices||[]).map(uid=>({type:'uma',mode:'restOther',uid}))];
 if(q.mode==='grantBattle')
  return q.choices.flatMap(uid=>[{type:'uma',mode:'impact',uid},{type:'uma',mode:'damage',uid}]);
 if(q.mode==='buffMany')
  return [{type:'uma',mode:'skip'},...q.choices.filter(uid=>!q.picked.includes(uid))
   .map(uid=>({type:'uma',mode:'buff',uid}))];
 if(q.mode==='recover')
  return [{type:'uma',mode:'skip'},...q.choices.map(uid=>({type:'uma',mode:'recover',uid}))];
 if(q.mode==='bottomOne')
  return q.choices.map(uid=>({type:'uma',mode:'bottom',uid}));
 if(q.mode==='restSlot')return fieldSlots(api,s.players[q.player]);
 if(q.mode==='massSlot')return massShiftSlots(api,s,q);
 if(q.mode==='distinct')
  return [{type:'uma',mode:'skip'},...q.choices.map(uid=>({type:'uma',mode:'deployPick',uid}))];
 if(q.mode==='distinctSlot')return emptySlots(s.players[q.player]);
 if(q.mode==='deploySlot'||q.mode==='activeSlot')return fieldSlots(api,s.players[q.player]);
 if(q.mode==='wake')return [{type:'uma',mode:'skip'},...q.choices.map(uid=>({type:'uma',mode:'wake',uid}))];
 if(q.mode==='low')return [{type:'uma',mode:'skip'},...q.choices.map(uid=>({type:'uma',mode:'low',uid}))];
 if(q.mode==='shiftPick')return [{type:'uma',mode:'skip'},...q.choices.map(uid=>({type:'uma',mode:'shiftPick',uid}))];
 if(q.mode==='revealPick')return q.choices.map(uid=>({type:'uma',mode:'revealPick',uid}));
 if(q.mode==='revealOrder')return q.uids.filter(uid=>!q.ordered.includes(uid))
  .map(uid=>({type:'uma',mode:'toBottom',uid}));
 if(q.mode==='deployHand')return [{type:'uma',mode:'skip'},...q.choices.map(uid=>({type:'uma',mode:'deployPick',uid}))];
 if(q.mode==='payDump')return [{type:'uma',mode:'skip'},{type:'uma',mode:'payDump'}];
 if(q.mode==='reenterPay')return [{type:'uma',mode:'skip'},{type:'uma',mode:'payOne'},
  ...(s.players[q.player].hand.length>=q.max?[{type:'uma',mode:'payTwo'}]:[])];
 if(q.mode==='reenterDiscard')return s.players[q.player].hand.map(c=>({type:'uma',mode:'discard',uid:c.uid}));
 if(q.mode==='reenterSlot')return api.legalDestinations(s.players[q.player],'front').map(dest=>
  ({type:'uma',mode:'fieldSlot',line:'front',slot:dest.slot,
   ...(dest.replaceUid?{replaceUid:dest.replaceUid}:{})}));
 if(q.mode==='shiftSlot')return api.legalDestinations(s.players[q.player],'energy').map(dest=>
  ({type:'uma',mode:'fieldSlot',line:'energy',slot:dest.slot,
   ...(dest.replaceUid?{replaceUid:dest.replaceUid}:{})}));
 if(q.mode==='opponent'){
  const foe=s.players[q.player];
  const target=foe.front.find(c=>c?.uid===q.targetUid);
  const targetBp=target?api.bp(pack,s,target):-1;
  const swaps=foe.energy.filter(c=>c&&c.faceDown!==true&&api.card(pack,c).type==='character'&&
   api.bp(pack,s,c)>targetBp).map(c=>({type:'uma',mode:'oppSwap',uid:c.uid}));
  const moves=api.legalDestinations(foe,'energy').map(dest=>({type:'uma',mode:'oppMove',
   line:'energy',slot:dest.slot,...(dest.replaceUid?{replaceUid:dest.replaceUid}:{})}));
  return [...moves,...swaps];
 }
 if(q.mode==='mass')
  return [...(q.selected.length?[{type:'uma',mode:'massConfirm'}]:[{type:'uma',mode:'skip'}]),
   ...q.choices.map(uid=>({type:'uma',mode:q.selected.includes(uid)?'massUnpick':'massPick',uid}))];
 if(q.mode==='shiftFront')
  return [{type:'uma',mode:'skip'},...q.choices.map(uid=>({type:'uma',mode:'shiftPick',uid}))];
 if(q.mode==='suzuka')
  return [{type:'uma',mode:'skip'},...q.choices.map(uid=>({type:'uma',mode:'suzukaPick',uid}))];
 if(q.mode==='suzukaWay'){
  const acts=[];
  if(q.canActive)acts.push({type:'uma',mode:'plainEnter'});
  if(q.canRaid)acts.push({type:'uma',mode:'raidEnter'});
  return acts.length?acts:[{type:'uma',mode:'skip'}];
 }
 if(q.mode==='raidBase')return q.bases.map(base=>({type:'uma',mode:'raidBase',uid:base.uid,
  line:base.line,slot:base.slot}));
 if(q.mode==='perHandSlot'){
  const pl=s.players[q.player];
  const acts=[];
  pl.front.forEach((c,slot)=>{
   if(!c)acts.push({type:'uma',mode:'frontSlot',slot});
   else acts.push({type:'uma',mode:'frontSlot',slot,replaceUid:c.uid});
  });
  return acts;
 }
 return [{type:'uma',mode:'skip'}];
}

function discardOne(api,pack,s,q,uid){
 const pl=s.players[q.player];
 const index=pl.hand.findIndex(c=>c.uid===uid);
 if(index<0)throw Error('Hand card left');
 api.moveOwnedLinear(pack,s,{owner:q.player,from:'hand',to:'outside',index,
  reason:'own-effect',sourceUid:q.sourceUid});
}

export function resolveUmaPending(api,pack,s,action){
 const q=s.pending;
 if(q?.kind!=='effect-uma')return false;
 if(action?.type!=='uma')throw Error('Illegal shared choice');
 const pl=s.players[q.player];
 if(q.mode==='take'){
  if(action.mode==='skipTake'){q.takeIndex++;if(q.takeIndex>=q.takes.length)afterLook(api,pack,s,q);return true;}
  const take=q.takes[q.takeIndex];
  const card=pl.deck.find(c=>c.uid===action.uid);
  if(action.mode!=='pick'||!card||!remaining(q).includes(action.uid)||!matches(api,pack,s,card,take))
   throw Error('Illegal look choice');
  takeCard(api,pack,s,q,action.uid);
  return true;
 }
 if(q.mode==='restChoice'){
  if(action.mode==='allOutside'){dump(api,pack,s,q,remaining(q));return true;}
  if(action.mode==='orderBottom'){q.mode='order';q.rest='bottom';return true;}
  throw Error('Illegal remainder choice');
 }
 if(q.mode==='order'){
  const index=pl.deck.findIndex(c=>c.uid===action.uid);
  if(action.mode!=='toBottom'||index<0||!remaining(q).includes(action.uid))
   throw Error('Illegal deck order');
  const [physical]=pl.deck.splice(index,1);
  pl.deck.push(physical);
  q.ordered.push(action.uid);
  if(!remaining(q).length)afterLook(api,pack,s,q);
  return true;
 }
 if(q.mode==='discard'){
  if(action.mode!=='discard')throw Error('Illegal discard');
  discardOne(api,pack,s,q,action.uid);
  q.need--;
  if(q.need<=0||!pl.hand.length){
   if(q.then==='payDump'){q.mode='payDump';return true;}
   if(q.then==='armDump'){
    s.umaDumpHand={owner:q.player,turn:s.turn,sourceUid:q.sourceUid};
    clear(api,pack,s);return true;
   }
   if(q.then)finishPaid(api,pack,s,q);
   else clear(api,pack,s);
  }
  return true;
 }
 if(q.mode==='payAp'||q.mode==='payActive'){
  if(action.mode==='skip'){clear(api,pack,s);return true;}
  if(action.mode!=='pay'||!pl.apCards.some(c=>c.ready))throw Error('AP payment is not legal');
  pay(api,pack,s,q.player,pl,{uid:q.sourceUid});
  const source=api.location(s,q.player,q.sourceUid)?.c;
  if(q.mode==='payActive'&&source)api.attemptFieldActive(s,q.player,source);
  api.draw(pack,s,q.player,q.draw);
  if(q.mode==='payActive'&&pl.hand.length){q.mode='placeOne';return true;}
  clear(api,pack,s);
  return true;
 }
 if(q.mode==='bottomOne'){
  const target=api.field(pl).find(c=>c.uid===action.uid);
  if(action.mode!=='bottom'||!q.choices.includes(action.uid)||
   !currentEnergyAtMost(api,pack,s,target,3))
   throw Error('Illegal deck-bottom character');
  api.fieldToDeckBottom(pack,s,q.player,action.uid,q.sourceUid);
  const placed=pl.deck[pl.deck.length-1];
  if(placed?.uid!==action.uid){clear(api,pack,s);return true;}
  openLook(api,pack,s,{owner:q.player,sourceUid:q.sourceUid,count:q.look,from:'top',
   rest:'outside',takes:[{max:1,publish:true,type:'character'},{max:1,publish:true,type:'character'}]});
  if(s.pending?.op!=='lookFiltered')clear(api,pack,s);
  return true;
 }
 if(q.mode==='placeOne'){
  if(action.mode!=='discard'&&action.mode!=='bottomHand')throw Error('Illegal hand placement');
  const index=pl.hand.findIndex(c=>c.uid===action.uid);
  if(index<0)throw Error('Hand card left');
  api.moveOwnedLinear(pack,s,{owner:q.player,from:'hand',
   to:action.mode==='bottomHand'?'deck':'outside',index,reason:'own-effect',
   sourceUid:q.sourceUid,deckPosition:action.mode==='bottomHand'?'bottom':null});
  clear(api,pack,s);
  return true;
 }
 if(q.mode==='oppBottom'){
  if(action.mode==='skip'){clear(api,pack,s);return true;}
  if(action.mode!=='bottom'||!q.choices.includes(action.uid))throw Error('Illegal deck-bottom target');
  api.fieldToDeckBottom(pack,s,1-q.player,action.uid,q.sourceUid);
  clear(api,pack,s);
  return true;
 }
 if(q.mode==='block'){
  if(action.mode==='skip'||q.picked.length>=q.max){
   clear(api,pack,s);return true;
  }
  const target=api.field(pl).find(c=>c.uid===action.uid);
  if(action.mode!=='grant'||!target||q.picked.includes(action.uid))throw Error('Illegal ceiling target');
  if(Number.isInteger(target.fieldEntryStamp)){
   target.blockAtLeastGranted={turn:s.turn,stamp:target.fieldEntryStamp,bp:q.bp};
   s.mainAbilityUsedUids.push(q.sourceUid+'|umaBlock|'+target.uid);
  }
  q.picked.push(action.uid);
  if(q.picked.length>=q.max)clear(api,pack,s);
  return true;
 }
 if(q.mode==='discardActive'){
  if(action.mode==='skip'&&!q.paid.length){clear(api,pack,s);return true;}
  if(action.mode!=='discard')throw Error('Illegal active discard');
  discardOne(api,pack,s,q,action.uid);
  q.paid.push(action.uid);
  if(q.paid.length<q.need)return true;
  const source=api.location(s,q.player,q.sourceUid)?.c;
  if(source)api.attemptFieldActive(s,q.player,source);
  clear(api,pack,s);
  return true;
 }
 if(q.mode==='discardRecover'){
  if(action.mode==='skip'&&!q.paid.length){clear(api,pack,s);return true;}
  if(action.mode!=='discard')throw Error('Illegal recover discard');
  discardOne(api,pack,s,q,action.uid);
  q.paid.push(action.uid);
  if(q.paid.length<q.need)return true;
  const found=pl.outside.filter(c=>api.cardHasName(api.card(pack,c),q.name,false));
  if(found.length)ask(s,{player:q.player,sourceUid:q.sourceUid,op:q.op,mode:'recover',
   choices:found.map(c=>c.uid),optional:true});
  else clear(api,pack,s);
  return true;
 }
 if(q.mode==='recover'){
  if(action.mode==='skip'){clear(api,pack,s);return true;}
  const index=pl.outside.findIndex(c=>c.uid===action.uid);
  if(action.mode!=='recover'||index<0)throw Error('Illegal recover');
  const physical=api.moveOwnedLinear(pack,s,{owner:q.player,from:'outside',to:'hand',index,
   reason:'own-effect',sourceUid:q.sourceUid});
  api.publishAdded(pack,s,q.player,physical);
  clear(api,pack,s);
  return true;
 }
 if(q.mode==='placeBottom'){
  const index=pl.hand.findIndex(c=>c.uid===action.uid);
  if(index<0)throw Error('Hand card left');
  api.moveOwnedLinear(pack,s,{owner:q.player,from:'hand',to:'deck',index,
   reason:'own-effect',sourceUid:q.sourceUid,deckPosition:'bottom'});
  const choices=characters(api,pack,pl).map(c=>c.uid);
  if(choices.length){q.mode='buffMany';q.choices=choices;q.picked=[];return true;}
  clear(api,pack,s);
  return true;
 }
 if(q.mode==='buffMany'){
  if(action.mode==='skip'||q.picked.length>=q.max){clear(api,pack,s);return true;}
  const target=api.field(pl).find(c=>c.uid===action.uid);
  if(!target||q.picked.includes(action.uid))throw Error('Illegal buff target');
  buff(target,q.bp,{untilTurn:s.turn});
  q.picked.push(action.uid);
  if(q.picked.length>=q.max)clear(api,pack,s);
  return true;
 }
 if(q.mode==='swapOrFront'){
  const self=api.location(s,q.player,q.sourceUid);
  if(!self||self.line!=='energy')throw Error('Energy attacker left');
  if(action.mode==='moveFront'){
   const open=pl.front.findIndex(c=>!c);
   if(open>=0)api.moveBetweenLines(pack,s,q.player,'energy',self.slot,'front',open,q.sourceUid);
   else{
    q.mode='perHandSlot';q.fromLine='energy';q.fromSlot=self.slot;return true;
   }
   clear(api,pack,s);return true;
  }
  const other=pl.front.findIndex(c=>c?.uid===action.uid);
  if(action.mode!=='swap'||other<0||api.card(pack,pl.front[other]).energy>3)
   throw Error('Illegal swap');
  const a=pl.energy[self.slot],b=pl.front[other];
  pl.energy[self.slot]=b;pl.front[other]=a;
  api.recordMove(pack,s,{physical:a,owner:q.player,from:'energy',to:'front',reason:'own-effect',sourceUid:q.sourceUid});
  api.recordMove(pack,s,{physical:b,owner:q.player,from:'front',to:'energy',reason:'own-effect',sourceUid:q.sourceUid});
  clear(api,pack,s);return true;
 }
 if(q.mode==='perHandSlot'){
  const occupied=pl.front[action.slot];
  if(action.mode!=='frontSlot'||!Number.isInteger(action.slot))throw Error('Illegal front slot');
  if(occupied){
   if(action.replaceUid!==occupied.uid)throw Error('Full line needs the removed card');
   api.removeOwnToRemoved(pack,s,q.player,'front',action.slot,q.sourceUid);
  }
  api.moveBetweenLines(pack,s,q.player,q.fromLine,q.fromSlot,'front',action.slot,q.sourceUid);
  clear(api,pack,s);return true;
 }
 if(q.mode==='bottomReveal'){
  const index=pl.deck.findIndex(c=>c.uid===q.uid);
  if(index<0)throw Error('Revealed card left');
  if(action.mode==='toHand'){
   const physical=api.moveOwnedLinear(pack,s,{owner:q.player,from:'deck',to:'hand',index,
    reason:'own-effect',sourceUid:q.sourceUid});
   api.publishAdded(pack,s,q.player,physical);
   clear(api,pack,s);return true;
  }
  if(action.mode!=='restEnter'||!q.named)throw Error('Rest entry is not printed for this card');
  q.mode='enterSlot';return true;
 }
 if(q.mode==='enterSlot'){
  const index=pl.deck.findIndex(c=>c.uid===q.uid);
  if(index<0||action.mode!=='slot'||!['front','energy'].includes(action.line))throw Error('Rest entry lost its card');
  const occupied=pl[action.line][action.slot];
  if(occupied&&action.replaceUid!==occupied.uid)throw Error('Full line needs the removed card');
  if(!occupied&&action.replaceUid)throw Error('Empty cell has no replacement');
  // UPD-1-067: release the completed placement choice before invoking the
  // shared entry primitive. Grant the event's BP first and do not clear any
  // new pending effect opened by the character's own onPlay.
  s.pending=null;
  api.effectEnter(pack,s,{owner:q.player,from:'deck',uid:q.uid,line:action.line,slot:action.slot,
   replaceUid:occupied?occupied.uid:undefined,ready:false,sourceUid:q.sourceUid,skipOnPlay:true});
  const entered=pl[action.line][action.slot];
  buff(entered,q.bp,{untilTurn:s.turn});
  api.applyEffects(pack,s,entered,'onPlay',q.player,'deckEffect',q.sourceUid);
  return true;
 }
 if(q.mode==='selfBottom'){
  if(action.mode==='skip'){clear(api,pack,s);return true;}
  discardOne(api,pack,s,q,action.uid);
  const zone=pl.outside.some(c=>c.uid===q.sourceUid)?'outside':'removed';
  const index=(pl[zone]||[]).findIndex(c=>c.uid===q.sourceUid);
  if(index<0)throw Error('Retired card left');
  api.moveOwnedLinear(pack,s,{owner:q.player,from:zone,to:'deck',index,
   reason:'own-effect',sourceUid:q.sourceUid,deckPosition:'bottom'});
  clear(api,pack,s);return true;
 }
 if(q.mode==='buffDraw'){
  if(action.mode!=='skip'){
   const target=api.field(pl).find(c=>c.uid===action.uid);
   if(!target)throw Error('Buff target left');
   buff(target,q.bp,{untilTurn:s.turn});
  }
  if(pl.hand.length<=q.handAtMost)api.draw(pack,s,q.player,q.draw);
  clear(api,pack,s);return true;
 }
 if(q.mode==='energyFront'){
  if(action.mode==='skip'){clear(api,pack,s);return true;}
  const loc=api.location(s,q.player,action.uid);
  if(action.mode!=='move'||!loc||loc.line!=='energy'||action.uid===q.sourceUid)
   throw Error('Illegal energy move');
  s.effectQueue.unshift({op:'energyToFront',owner:q.player,sourceUid:q.sourceUid});
  s.pending={kind:'effect-line-move',player:q.player,sourceUid:q.sourceUid,
   choices:[action.uid],optional:false,excludeName:null,includeSelf:true,
   traitless:false,eventSource:true};
  return true;
 }
 if(q.mode==='pair'){
  const self=api.location(s,q.player,q.sourceUid)?.c;
  if(!self)throw Error('Pair source left');
  buff(self,q.bp,{untilTurn:s.turn});
  if(action.mode==='pair'){
   const other=api.field(pl).find(c=>c.uid===action.uid);
   if(!other||other.uid===self.uid)throw Error('Pair target left');
   buff(other,q.bp,{untilTurn:s.turn});
  }else if(action.mode!=='selfOnly')throw Error('Illegal pair');
  clear(api,pack,s);return true;
 }
 if(q.mode==='activeThenBuff'){
  if(action.mode==='active'){
   const target=api.field(pl).find(c=>c.uid===action.uid);
   if(!target)throw Error('Active target left');
   api.attemptFieldActive(s,q.player,target);
  }else if(action.mode!=='skipActive')throw Error('Illegal active choice');
  const choices=characters(api,pack,pl,q.sourceUid).map(c=>c.uid);
  if(choices.length){q.mode='buffOnly';q.choices=choices;return true;}
  clear(api,pack,s);return true;
 }
 if(q.mode==='buffOnly'){
  if(action.mode==='buff'){
   const target=api.field(pl).find(c=>c.uid===action.uid);
   if(!target)throw Error('Buff target left');
   buff(target,q.bp,{untilTurn:s.turn});
  }else if(action.mode!=='skipBuff')throw Error('Illegal buff');
  clear(api,pack,s);return true;
 }
 if(q.mode==='doubleCost'){
  if(action.mode==='discardTwo'){
   if(pl.hand.length<2)throw Error('Two discards are required');
   q.mode='discard';q.need=2;q.then='double';return true;
  }
  const target=api.field(pl).find(c=>c.uid===action.uid);
  if(action.mode!=='restOther'||!target||!target.ready||!pl.front.includes(target))
   throw Error('Illegal rest cost');
  rest(api,s,q.player,target);
  grantDouble(s,q);
  clear(api,pack,s);return true;
 }
 if(q.mode==='grantBattle'){
  const target=api.field(pl).find(c=>c.uid===action.uid);
  if(!target||!Number.isInteger(target.fieldEntryStamp))throw Error('Grant target left');
  buff(target,q.bp,{untilTurn:s.turn});
  if(action.mode==='impact')target.impactGranted={turn:s.turn,stamp:target.fieldEntryStamp,amount:1};
  else if(action.mode==='damage')target.attackDamageGranted={turn:s.turn,stamp:target.fieldEntryStamp,amount:2};
  else throw Error('Illegal battle grant');
  clear(api,pack,s);return true;
 }
 if(q.mode==='restSlot')return resolveRestSlot(api,pack,s,q,action);
 if(q.mode==='distinct'||q.mode==='distinctSlot')return resolveDistinct(api,pack,s,q,action);
 if(q.mode==='wake')return resolveWake(api,pack,s,q,action);
 if(q.mode==='low')return resolveLow(api,pack,s,q,action);
 if(q.mode==='deployHand'||q.mode==='deploySlot')return resolveDeployHand(api,pack,s,q,action);
 if(q.mode==='payDump')return resolvePayDump(api,pack,s,q,action);
 if(q.mode==='reenterPay'||q.mode==='reenterDiscard'||q.mode==='reenterSlot')
  return resolveReenter(api,pack,s,q,action);
 if(q.mode==='revealPick'||q.mode==='revealOrder')
  return resolveReveal(api,pack,s,q,action);
 if(q.mode==='shiftPick')return resolveShiftPick(api,pack,s,q,action);
 if(q.mode==='opponent')return resolveOpponent(api,pack,s,q,action);
 if(q.mode==='mass'||q.mode==='massSlot')return resolveMass(api,pack,s,q,action);
 if(q.mode==='shiftFront'||q.mode==='shiftSlot')return resolveShiftFront(api,pack,s,q,action);
 if(q.mode==='suzuka'||q.mode==='suzukaWay'||q.mode==='raidBase'||q.mode==='activeSlot')
  return resolveSuzuka(api,pack,s,q,action);
 return false;
}

function placeOnLine(api,pack,s,owner,fromLine,fromSlot,line,slot,replaceUid,sourceUid){
 const pl=s.players[owner];
 if(replaceUid){
  const occupied=pl[line][slot];
  if(!occupied||occupied.uid!==replaceUid)throw Error('Full line needs the removed card');
  api.removeOwnToRemoved(pack,s,owner,line,slot,sourceUid);
 }
 api.moveBetweenLines(pack,s,owner,fromLine,fromSlot,line,slot,sourceUid);
}
function enterRested(api,pack,s,q,{from,uid,line,slot,replaceUid,next}){
 resumeLater(s,next);
 api.effectEnter(pack,s,{owner:q.player,from,uid,line,slot,
  replaceUid,ready:false,sourceUid:q.sourceUid});
}
function resolveRestSlot(api,pack,s,q,action){
 const pl=s.players[q.player];
 const index=pl.deck.findIndex(c=>c.uid===q.deployUid);
 if(index<0||action.mode!=='fieldSlot'||!['front','energy'].includes(action.line))
  throw Error('Rest entry lost its card');
 const occupied=pl[action.line][action.slot];
 if(occupied&&action.replaceUid!==occupied.uid)throw Error('Full line needs the removed card');
 if(!occupied&&action.replaceUid)throw Error('Empty cell has no replacement');
 const next={...q,mode:'take'};
 next.taken=[...q.taken,q.deployUid];
 next.takeIndex=q.takeIndex+1;
 delete next.deployUid;
 if(next.takeIndex>=next.takes.length){
  const left=next.uids.filter(uid=>!next.taken.includes(uid)&&!next.ordered.includes(uid));
  next.mode=left.length?'order':'done';
 }
 // UPD-1-060: the source's whole look/entry/remainder effect must
 // finish before the newly entered character's own onPlay resolves.
 // Otherwise Palmer draws (or another McQueen looks at) an unreturned
 // inspected card, leaving an impossible toBottom choice behind.
 s.pending=null;
 api.effectEnter(pack,s,{owner:q.player,from:'deck',uid:q.deployUid,line:action.line,slot:action.slot,
  replaceUid:occupied?occupied.uid:undefined,ready:false,sourceUid:q.sourceUid,skipOnPlay:true});
 if(next.mode!=='done')ask(s,next);
 // Capture the earned entry program immediately, but continueEffectQueue
 // stops at the source's remaining pending choice. With no remainder the
 // normal entry program starts right away.
 const entered=pl[action.line][action.slot];
 api.applyEffects(pack,s,entered,'onPlay',q.player,'deckEffect',q.sourceUid);
 return true;
}
function resolveDistinct(api,pack,s,q,action){
 const pl=s.players[q.player];
 if(q.mode==='distinctSlot'){
  if(action.mode!=='emptySlot'||pl[action.line]?.[action.slot])
   throw Error('Distinct entry needs an empty cell');
  const next={player:q.player,sourceUid:q.sourceUid,op:q.op,mode:'reopenDistinct',
   color:q.color,ap:q.ap,noRaid:q.noRaid,maxField:q.maxField,used:[...q.used,q.energy]};
  enterRested(api,pack,s,q,{from:'hand',uid:q.deployUid,line:action.line,slot:action.slot,next});
  return true;
 }
 if(action.mode==='skip'){
  openDistinct(api,pack,s,q.player,q.sourceUid,{...q,maxField:0},q.used);
  return true;
 }
 const card=pl.hand.find(c=>c.uid===action.uid);
 const printed=card&&api.card(pack,card);
 if(action.mode!=='deployPick'||!card||!q.choices.includes(action.uid)||q.used.includes(printed.energy))
  throw Error('Illegal distinct entry');
 q.mode='distinctSlot';q.deployUid=action.uid;q.energy=printed.energy;
 return true;
}
function resolveWake(api,pack,s,q,action){
 if(action.mode==='skip'){clear(api,pack,s);return true;}
 const target=api.field(s.players[q.player]).find(c=>c.uid===action.uid);
 if(action.mode!=='wake'||!target||!q.choices.includes(action.uid))throw Error('Illegal active');
 api.attemptFieldActive(s,q.player,target);
 clear(api,pack,s);return true;
}
function resolveLow(api,pack,s,q,action){
 if(action.mode==='skip'){clear(api,pack,s);return true;}
 const target=api.field(s.players[q.player]).find(c=>c.uid===action.uid);
 if(action.mode!=='low'||!target||!Number.isInteger(target.fieldEntryStamp))
  throw Error('Illegal low-BP grant');
 target.lowBpUnblockable={turn:s.turn,stamp:target.fieldEntryStamp,bp:q.bp};
 s.mainAbilityUsedUids.push(q.sourceUid+'|umaLow|'+target.uid);
 clear(api,pack,s);return true;
}
function resolveDeployHand(api,pack,s,q,action){
 const pl=s.players[q.player];
 if(q.mode==='deploySlot'){
  if(action.mode!=='fieldSlot'||!['front','energy'].includes(action.line))
   throw Error('Illegal rested hand entry');
  const occupied=pl[action.line][action.slot];
  if(occupied&&action.replaceUid!==occupied.uid)throw Error('Full line needs the removed card');
  s.pending=null;
  api.effectEnter(pack,s,{owner:q.player,from:'hand',uid:q.deployUid,line:action.line,
   slot:action.slot,replaceUid:occupied?occupied.uid:undefined,ready:false,sourceUid:q.sourceUid});
  if(!s.pending)clear(api,pack,s);
  return true;
 }
 if(action.mode==='skip'){clear(api,pack,s);return true;}
 if(action.mode!=='deployPick'||!pl.hand.some(c=>c.uid===action.uid)||!q.choices.includes(action.uid))
  throw Error('Illegal rested hand entry');
 q.mode='deploySlot';q.deployUid=action.uid;return true;
}
function resolvePayDump(api,pack,s,q,action){
 if(action.mode==='skip'){clear(api,pack,s);return true;}
 const pl=s.players[q.player];
 if(action.mode!=='payDump'||!pl.apCards.some(c=>c.ready))throw Error('AP payment is not legal');
 pay(api,pack,s,q.player,pl,{uid:q.sourceUid});
 api.draw(pack,s,q.player,q.laterDraw);
 if(pl.hand.length){q.mode='discard';q.need=1;q.then='armDump';return true;}
 s.umaDumpHand={owner:q.player,turn:s.turn,sourceUid:q.sourceUid};
 clear(api,pack,s);return true;
}
function resolveReenter(api,pack,s,q,action){
 const pl=s.players[q.player];
 if(q.mode==='reenterPay'){
  if(action.mode==='skip'){clear(api,pack,s);return true;}
  const count=action.mode==='payOne'?1:action.mode==='payTwo'?2:0;
  if(!count||pl.hand.length<count)throw Error('Illegal reentry payment');
  q.mode='reenterDiscard';q.need=count;q.paid=[];q.ready=count===2;return true;
 }
 if(q.mode==='reenterDiscard'){
  if(action.mode!=='discard')throw Error('Illegal reentry discard');
  discardOne(api,pack,s,q,action.uid);
  q.paid.push(action.uid);q.need--;
  if(q.need>0&&pl.hand.length)return true;
  q.mode='reenterSlot';return true;
 }
 if(action.mode!=='fieldSlot'||action.line!=='front')throw Error('Reentry is the front line');
 const occupied=pl.front[action.slot];
 if(occupied&&action.replaceUid!==occupied.uid)throw Error('Full line needs the removed card');
 resumeLater(s,{...q,mode:'done'});
 api.effectEnter(pack,s,{owner:q.player,from:pl.outside.some(c=>c.uid===q.sourceUid)?'outside':'removed',
  uid:q.sourceUid,line:'front',slot:action.slot,replaceUid:occupied?occupied.uid:undefined,
  ready:q.ready===true,sourceUid:q.sourceUid});
 if(s.pending?.mode==='done')clear(api,pack,s);
 return true;
}
function resolveReveal(api,pack,s,q,action){
 const pl=s.players[q.player];
 if(q.mode==='revealPick'){
  if(action.mode!=='revealPick'||!q.choices.includes(action.uid))throw Error('Illegal energy grant');
  const n=Math.min(q.count,pl.deck.length);
  const uids=pl.deck.slice(0,n).map(c=>c.uid);
  if(uids.length)api.publishWindow(pack,s,q.player,pl.deck.slice(0,n));
  q.targetUid=action.uid;q.uids=uids;q.ordered=[];
  if(!uids.length){applyReveal(api,pack,s,q);return true;}
  q.mode='revealOrder';return true;
 }
 const index=pl.deck.findIndex(c=>c.uid===action.uid);
 if(action.mode!=='toBottom'||index<0||q.ordered.includes(action.uid)||!q.uids.includes(action.uid))
  throw Error('Illegal revealed order');
 const [physical]=pl.deck.splice(index,1);
 pl.deck.push(physical);
 q.ordered.push(action.uid);
 if(q.ordered.length>=q.uids.length)applyReveal(api,pack,s,q);
 return true;
}
function applyReveal(api,pack,s,q){
 const pl=s.players[q.player];
 const target=api.location(s,q.player,q.targetUid)?.c;
 const revealed=q.uids.map(uid=>pl.deck.find(c=>c.uid===uid)).filter(Boolean);
 const sum=revealed.reduce((n,c)=>n+api.effectiveRequiredEnergy(pack,s,c),0);
 if(target&&Number.isInteger(target.fieldEntryStamp)&&sum>=4){
  target.impactGranted={amount:2,sourceUid:q.sourceUid,stamp:target.fieldEntryStamp,turn:s.turn};
  target.attackDrawUpTo={turn:s.turn,stamp:target.fieldEntryStamp,count:sum>=9?2:1,
   used:false,oncePerTurn:false};
  if(sum>=9)target.attackDamageGranted={turn:s.turn,stamp:target.fieldEntryStamp,amount:2};
 }
 if(target&&sum>=10){
  const loc=api.location(s,q.player,target.uid);
  s.pending=null;
  if(loc)api.retire(pack,s,q.player,loc.line,loc.slot,{by:'effect',controller:q.player,sourceUid:q.sourceUid});
  if(!s.pending)clear(api,pack,s);
  return;
 }
 clear(api,pack,s);
}
function resolveShiftPick(api,pack,s,q,action){
 if(action.mode==='skip'){clear(api,pack,s);return true;}
 const foe=s.players[1-q.player];
 if(action.mode!=='shiftPick'||!foe.front.some(c=>c?.uid===action.uid)||!q.choices.includes(action.uid))
  throw Error('Illegal shift target');
 s.pending={kind:'effect-uma',player:1-q.player,sourceUid:q.sourceUid,op:q.op,mode:'opponent',
  targetUid:action.uid,forOpponent:true};
 return true;
}
function resolveOpponent(api,pack,s,q,action){
 const foe=s.players[q.player];
 const from=foe.front.findIndex(c=>c?.uid===q.targetUid);
 if(from<0)throw Error('Chosen character left the front');
 if(action.mode==='oppSwap'){
  const slot=foe.energy.findIndex(c=>c?.uid===action.uid);
  const energy=slot>=0?foe.energy[slot]:null;
  const front=foe.front[from];
  if(!energy||api.bp(pack,s,energy)<=api.bp(pack,s,front))throw Error('Swap needs higher BP');
  foe.front[from]=energy;foe.energy[slot]=front;
  const sourceOwner=Number(String(q.sourceUid).split('-')[0]);
  api.recordMove(pack,s,{physical:energy,owner:q.player,controller:sourceOwner,from:'energy',
   to:'front',reason:'opponent-effect',sourceUid:q.sourceUid});
  api.recordMove(pack,s,{physical:front,owner:q.player,controller:sourceOwner,from:'front',
   to:'energy',reason:'opponent-effect',sourceUid:q.sourceUid});
  clear(api,pack,s);return true;
 }
 if(action.mode!=='oppMove'||action.line!=='energy')throw Error('Illegal opponent move');
 placeOnLine(api,pack,s,q.player,'front',from,'energy',action.slot,action.replaceUid,q.sourceUid);
 clear(api,pack,s);return true;
}
function resolveMass(api,pack,s,q,action){
 if(q.mode==='mass'){
  if(action.mode==='skip'&&!q.selected.length){clear(api,pack,s);return true;}
  if(action.mode==='massConfirm'&&q.selected.length){
   q.mode='massSlot';q.moveUid=q.selected[0];return true;
  }
  if(!['massPick','massUnpick'].includes(action.mode)||!q.choices.includes(action.uid))
   throw Error('Illegal line shift');
  if(action.mode==='massUnpick')q.selected=q.selected.filter(uid=>uid!==action.uid);
  else if(!q.selected.includes(action.uid))q.selected.push(action.uid);
  return true;
 }
 if(!massShiftSlots(api,s,q).some(a=>a.mode===action.mode&&a.line===action.line&&
  a.slot===action.slot&&a.replaceUid===action.replaceUid))throw Error('Illegal line shift');
 q.plans.push({uid:q.selected[q.plans.length],line:action.line,slot:action.slot,
  ...(action.replaceUid?{replaceUid:action.replaceUid}:{})});
 if(q.plans.length===q.selected.length){
  api.effectMoveMany(pack,s,q.player,q.plans,q.sourceUid);
  clear(api,pack,s);
 }else q.moveUid=q.selected[q.plans.length];
 return true;
}
function resolveShiftFront(api,pack,s,q,action){
 const pl=s.players[q.player];
 if(q.mode==='shiftFront'){
  if(action.mode==='skip'){openSuzukaPick(api,pack,s,q);return true;}
  if(action.mode!=='shiftPick'||!pl.front.some(c=>c?.uid===action.uid))throw Error('Illegal front shift');
  q.mode='shiftSlot';q.moveUid=action.uid;return true;
 }
 const from=pl.front.findIndex(c=>c?.uid===q.moveUid);
 if(from<0||action.mode!=='fieldSlot'||action.line!=='energy')throw Error('Illegal energy shift');
 placeOnLine(api,pack,s,q.player,'front',from,'energy',action.slot,action.replaceUid,q.sourceUid);
 openSuzukaPick(api,pack,s,q);return true;
}
function openSuzukaPick(api,pack,s,q){
 const choices=suzukaCandidates(api,pack,s.players[q.player],q).map(c=>c.uid);
 if(!choices.length){openSuzukaGrant(api,pack,s,q);return;}
 ask(s,{...q,mode:'suzuka',choices});
}
function resolveSuzuka(api,pack,s,q,action){
 const pl=s.players[q.player];
 if(q.mode==='suzuka'){
  if(action.mode==='skip'){openSuzukaGrant(api,pack,s,q);return true;}
  const card=pl.outside.find(c=>c.uid===action.uid);
  const printed=card&&api.card(pack,card);
  if(action.mode!=='suzukaPick'||!card||!q.choices.includes(action.uid))throw Error('Illegal outside entry');
  const bases=[...pl.front,...pl.energy].filter(c=>c&&api.validRaidBase(pack,s,q.player,c,printed))
   .map(c=>{
    const line=pl.front.some(x=>x?.uid===c.uid)?'front':'energy';
    return {uid:c.uid,line,slot:pl[line].findIndex(x=>x?.uid===c.uid)};
   });
  q.mode='suzukaWay';q.deployUid=action.uid;q.canActive=fieldSlots(api,pl).length>0;
  q.canRaid=!!printed.raidName&&bases.length>0;q.bases=bases;
  if(!q.canActive&&!q.canRaid){openSuzukaGrant(api,pack,s,q);return true;}
  return true;
 }
 if(q.mode==='suzukaWay'){
  if(action.mode==='plainEnter'&&q.canActive){q.mode='activeSlot';return true;}
  if(action.mode==='raidEnter'&&q.canRaid){q.mode='raidBase';return true;}
  throw Error('Illegal entry mode');
 }
 if(q.mode==='activeSlot'){
  if(action.mode!=='fieldSlot'||!['front','energy'].includes(action.line))
   throw Error('Illegal active entry');
  const occupied=pl[action.line][action.slot];
  if(occupied&&action.replaceUid!==occupied.uid)throw Error('Full line needs the removed card');
  resumeLater(s,{...q,mode:'afterSuzuka'});
  api.effectEnter(pack,s,{owner:q.player,from:'outside',uid:q.deployUid,line:action.line,
   slot:action.slot,replaceUid:occupied?occupied.uid:undefined,ready:true,sourceUid:q.sourceUid});
  if(s.pending?.mode==='afterSuzuka')openSuzukaGrant(api,pack,s,q);
  return true;
 }
 if(action.mode!=='raidBase')throw Error('Illegal raid base');
 const base=q.bases.find(item=>item.uid===action.uid&&item.line===action.line&&item.slot===action.slot);
 const index=pl.outside.findIndex(c=>c.uid===q.deployUid);
 if(!base||index<0)throw Error('Raid base left');
 const physical=pl.outside[index];
 resumeLater(s,{...q,mode:'afterSuzuka'});
 pl.outside.splice(index,1);
 api.performRaid(pack,s,q.player,physical,base.uid,base.line,base.slot,null,
  {entryReady:true,entryCause:'outsideEffectRaid',entryFrom:'outside',effectSourceUid:q.sourceUid});
 if(s.pending?.mode==='afterSuzuka')openSuzukaGrant(api,pack,s,q);
 return true;
}
function grantDouble(s,q){
 const pl=s.players[q.player];
 const self=[...pl.front,...pl.energy].find(c=>c?.uid===q.sourceUid);
 if(!self||!Number.isInteger(self.fieldEntryStamp))return;
 self.readyOnAttackGranted={turn:s.turn,stamp:self.fieldEntryStamp};
 s.mainAbilityUsedUids.push(self.uid+'|umaDouble');
}

function canShift(api,pack,pl,c){
 const d=api.card(pack,c);
 if(d.type!=='character')return false;
 if(pl.front.includes(c)&&d.energyForbidden)return false;
 if(pl.energy.includes(c)&&d.frontForbidden)return false;
 return true;
}

export function legalUmaActivations(api,pack,s,player){
 if(s.phase!=='main'||s.pending)return [];
 const pl=s.players[player];
 const out=[];
 for(const c of api.field(pl)){
  if(!live(api,pack,s,c))continue;
  const ability=api.card(pack,c).mainAbility;
  if(!ability||!MAINS.has(ability.op))continue;
  const used=s.mainAbilityUsedUids.includes(c.uid);
  if(ability.oncePerTurn===true&&used)continue;
  if(ability.op==='restBuffIfHandAtLeast'&&c.ready&&pl.hand.length>=ability.minHand&&
   characters(api,pack,pl,c.uid).length)
   out.push({type:'activate',uid:c.uid,mode:'main'});
  if(ability.op==='frontPairBuff'&&pl.front.some(x=>x?.uid===c.uid))
   out.push({type:'activate',uid:c.uid,mode:'main'});
  if(ability.op==='restDiscardActiveBuff'&&c.ready&&pl.hand.length>=ability.discard)
   out.push({type:'activate',uid:c.uid,mode:'main'});
  if(ability.op==='moveSelfIfActive'&&c.ready&&pl.hand.length>=1&&canShift(api,pack,pl,c))
   out.push({type:'activate',uid:c.uid,mode:'main'});
  if(ability.op==='doubleAttackCost'&&(pl.hand.length>=2||
   pl.front.some(x=>x&&x.uid!==c.uid&&x.ready&&api.card(pack,x).type==='character')))
   out.push({type:'activate',uid:c.uid,mode:'main'});
  if(ability.op==='energyManyToFront'&&c.ready&&pl.energy.some(x=>x?.uid===c.uid)&&
   pl.hand.length>=1)
   out.push({type:'activate',uid:c.uid,mode:'main'});
  if(ability.op==='perHandBuffMove'&&pl.hand.length>=1)
   out.push({type:'activate',uid:c.uid,mode:'main'});
  if(ability.op==='entryTurnBottomLook'&&c.entryTurn===s.turn&&
   api.field(pl).some(x=>currentEnergyAtMost(api,pack,s,x,ability.maxEnergy)))
   out.push({type:'activate',uid:c.uid,mode:'main'});
  if(ability.op==='restRetirePrintedGrant'&&c.ready&&
   api.field(pl).some(x=>api.card(pack,x).energy===ability.energy&&api.card(pack,x).type==='character'))
   out.push({type:'activate',uid:c.uid,mode:'main'});
  if(ability.op==='restDiscardShift'&&c.ready&&pl.hand.length>=1&&
   api.field(pl).some(x=>canShift(api,pack,pl,x)))
   out.push({type:'activate',uid:c.uid,mode:'main'});
  if(ability.op==='entryHandOutsideSniper'&&c.entryTurn===s.turn&&handOutsideCount(s,player)>=2)
   out.push({type:'activate',uid:c.uid,mode:'main'});
 }
 return out;
}

export function activateUma(api,pack,s,action){
 if(action?.type!=='activate'||action.mode!=='main')return false;
 const p=s.active,pl=s.players[p];
 const selected=api.field(pl).find(c=>c.uid===action.uid);
 const ability=selected&&api.card(pack,selected).mainAbility;
 if(!selected||!ability||!MAINS.has(ability.op))return false;
 if(!live(api,pack,s,selected))
  throw Error('Main is not legal');
 if(ability.oncePerTurn===true&&s.mainAbilityUsedUids.includes(selected.uid))
  throw Error('Main was already used');
 // These printed mains pay REST / hand / retirement costs only. Card AP
 // is paid on play; the separately printed optional AP effects still use pay().
 if(ability.oncePerTurn===true)s.mainAbilityUsedUids.push(selected.uid);
 if(ability.rest===true){
  if(!selected.ready)throw Error('Already rested');
  rest(api,s,p,selected);
 }
 if(ability.op==='restBuffIfHandAtLeast'){
  const choices=characters(api,pack,pl,selected.uid).map(c=>c.uid);
  if(pl.hand.length<ability.minHand||!choices.length)throw Error('Hand-gated buff has no target');
  s.pending={kind:'effect-buff-own',player:p,sourceUid:selected.uid,choices,
   filter:{field:'type',value:'character'},bp:ability.bp,optional:false,excludeSelf:true};
  return true;
 }
 if(ability.op==='frontPairBuff'){
  if(!pl.front.some(c=>c?.uid===selected.uid))throw Error('Front pair is front only');
  const choices=characters(api,pack,pl,selected.uid).map(c=>c.uid);
  ask(s,{player:p,sourceUid:selected.uid,op:ability.op,mode:'pair',choices,bp:ability.bp});
  return true;
 }
 if(ability.op==='restDiscardActiveBuff'){
  ask(s,{player:p,sourceUid:selected.uid,op:ability.op,mode:'discard',need:ability.discard,
   then:'activeBuff',bp:ability.bp});
  return true;
 }
 if(ability.op==='moveSelfIfActive'){
  if(!selected.ready&&ability.requireActive){
   // REST is not part of this cost. requireActive was checked before payment,
   // and this main does not rest the source.
  }
  if(pl.hand.length<1)throw Error('Active move needs a hand card');
  ask(s,{player:p,sourceUid:selected.uid,op:ability.op,mode:'discard',need:1,then:'shiftSelf'});
  return true;
 }
 if(ability.op==='doubleAttackCost'){
  const restChoices=pl.front.filter(c=>c&&c.uid!==selected.uid&&c.ready&&
   api.card(pack,c).type==='character').map(c=>c.uid);
  if(pl.hand.length<2&&!restChoices.length)throw Error('Double attack has no cost');
  ask(s,{player:p,sourceUid:selected.uid,op:ability.op,mode:'doubleCost',restChoices});
  return true;
 }
 if(ability.op==='energyManyToFront'){
  if(!pl.energy.some(c=>c?.uid===selected.uid)||pl.hand.length<1)
   throw Error('Energy move is not legal');
  ask(s,{player:p,sourceUid:selected.uid,op:ability.op,mode:'discard',need:1,then:'energyFront'});
  return true;
 }
 if(ability.op==='perHandBuffMove'){
  if(pl.hand.length<1)throw Error('Per-hand buff needs a hand card');
  ask(s,{player:p,sourceUid:selected.uid,op:ability.op,mode:'discard',need:1,then:'perHand',per:ability.per});
  return true;
 }
 if(ability.op==='entryTurnBottomLook'){
  const choices=api.field(pl).filter(c=>currentEnergyAtMost(api,pack,s,c,ability.maxEnergy))
   .map(c=>c.uid);
  if(selected.entryTurn!==s.turn||!choices.length)throw Error('Entry look is not legal');
  ask(s,{player:p,sourceUid:selected.uid,op:ability.op,mode:'bottomOne',choices,
   look:ability.look,take:ability.take});
  return true;
 }
 if(ability.op==='restRetirePrintedGrant'){
  const choices=api.field(pl).filter(c=>api.card(pack,c).type==='character'&&
   api.card(pack,c).energy===ability.energy).map(c=>c.uid);
  if(!choices.length)throw Error('Printed-energy grant has no target');
  const loc=api.location(s,p,selected.uid);
  if(loc)api.retire(pack,s,p,loc.line,loc.slot,{by:'self',controller:p,sourceUid:selected.uid});
  ask(s,{player:p,sourceUid:selected.uid,op:ability.op,mode:'grantBattle',choices,bp:ability.bp});
  return true;
 }
 if(ability.op==='restDiscardShift'){
  if(pl.hand.length<1)throw Error('Shift needs a hand card');
  ask(s,{player:p,sourceUid:selected.uid,op:ability.op,mode:'discard',need:1,then:'shiftAny'});
  return true;
 }
 if(ability.op==='entryHandOutsideSniper'){
  if(selected.entryTurn!==s.turn||handOutsideCount(s,p)<2||!Number.isInteger(selected.fieldEntryStamp))
   throw Error('Entry sniper is not legal');
  selected.sniperGranted={turn:s.turn,stamp:selected.fieldEntryStamp};
  return true;
 }
 return true;
}

function finishPaid(api,pack,s,q){
 const pl=s.players[q.player];
 if(q.then==='double'){grantDouble(s,q);clear(api,pack,s);return;}
 if(q.then==='shiftSelf'){
  s.pending={kind:'effect-line-move',player:q.player,sourceUid:q.sourceUid,
   choices:[q.sourceUid],optional:false,excludeName:null,includeSelf:true,
   traitless:false,eventSource:true};
  return;
 }
 if(q.then==='shiftAny'){
  const choices=api.field(pl).filter(c=>canShift(api,pack,pl,c)).map(c=>c.uid);
  if(!choices.length){clear(api,pack,s);return;}
  s.pending={kind:'effect-line-move',player:q.player,sourceUid:q.sourceUid,choices,
   optional:false,excludeName:null,includeSelf:true,traitless:false,eventSource:true};
  return;
 }
 if(q.then==='energyFront'){
  s.effectQueue.unshift({op:'energyToFront',owner:q.player,sourceUid:q.sourceUid});
  clear(api,pack,s);return;
 }
 if(q.then==='activeBuff'){
  const choices=characters(api,pack,pl,q.sourceUid).map(c=>c.uid);
  ask(s,{player:q.player,sourceUid:q.sourceUid,op:q.op,mode:'activeThenBuff',choices,bp:q.bp});
  return;
 }
 if(q.then==='perHand'){
  const self=api.location(s,q.player,q.sourceUid)?.c;
  const onEnergy=pl.energy.some(c=>c?.uid===q.sourceUid);
  const amount=pl.hand.length*q.per;
  if(self&&amount){
   if(onEnergy)buff(self,amount,{untilOwnTurnStart:pl.ownTurns+1});
   else buff(self,amount,{untilTurn:s.turn});
  }
  if(onEnergy&&self){
   const slot=pl.energy.findIndex(c=>c?.uid===q.sourceUid);
   q.mode='perHandSlot';q.fromLine='energy';q.fromSlot=slot;return;
  }
  clear(api,pack,s);return;
 }
 clear(api,pack,s);
}

export function umaLook(q){
 if(q?.kind==='effect-uma'&&q.op==='lookFiltered'&&Array.isArray(q.uids))
  return ['take','order','restChoice','restSlot'].includes(q.mode)?remaining(q):null;
 if(q?.kind==='effect-uma'&&q.op==='revealEnergyGrant'&&Array.isArray(q.uids))return q.uids;
 if(q?.kind==='effect-uma'&&q.op==='bottomRevealEntry')return [q.uid];
 return null;
}
function uniqueUids(list){
 return Array.isArray(list)&&list.every(uid=>typeof uid==='string'&&uid)&&
  new Set(list).size===list.length;
}
function characterTake(take){
 return !!take&&keys(take,'max','publish','type')&&take.max===1&&take.publish===true&&
  take.type==='character';
}
function entryBottomSource(api,pack,s,q,source){
 const printed=source&&api.card(pack,source);
 return !!printed&&printed.mainAbility?.op==='entryTurnBottomLook'&&
  q.sourceUid.startsWith(q.player+'-')&&source.entryTurn===s.turn&&
  source.faceDown!==true&&(s.mainAbilityUsedUids||[]).includes(q.sourceUid);
}
// UPD-1-043 puts one current-energy character on the deck bottom, then looks.
// The look uses the shared window, so a saved choice must still name this main.
function assertEntryBottom(api,pack,s,q,source){
 const pl=s.players[q.player];
 const legal=api.field(pl).filter(c=>currentEnergyAtMost(api,pack,s,c,3)).map(c=>c.uid);
 if(!entryBottomSource(api,pack,s,q,source)||!api.field(pl).some(c=>c.uid===q.sourceUid)||
  !keys(q,'kind','player','sourceUid','op','mode','choices','look','take')||
  q.mode!=='bottomOne'||q.look!==4||q.take!==2||!uniqueUids(q.choices)||!q.choices.length||
  q.choices.some(uid=>!legal.includes(uid)))
  throw Error('Forged Uma choice');
}
function assertEntryLook(api,pack,s,q,source){
 const printed=api.card(pack,source);
 const pl=s.players[q.player];
 const taken=q.taken;
 const left=Array.isArray(q.uids)&&Array.isArray(taken)?q.uids.filter(uid=>!taken.includes(uid)):[];
 const paid=(s.zoneMoveEvents||[]).some(e=>e.turn===s.turn&&e.owner===q.player&&
  e.sourceUid===q.sourceUid&&e.reason==='own-effect'&&e.to==='deck'&&
  e.deckPosition==='bottom'&&(e.from==='front'||e.from==='energy'));
 const top=pl.deck.slice(0,left.length);
 if(!entryBottomSource(api,pack,s,q,source)||!paid||
  !keys(q,'kind','player','sourceUid','op','mode','from','uids','takes','takeIndex','taken','ordered','rest','after')||
  q.mode!=='take'||q.from!=='top'||q.rest!=='outside'||q.after!==null||
  !uniqueUids(q.uids)||!q.uids.length||q.uids.length>printed.mainAbility.look||
  q.uids.length!==Math.min(printed.mainAbility.look,pl.deck.length+(taken?.length||0))||
  !Array.isArray(q.takes)||q.takes.length!==2||q.takes.some(take=>!characterTake(take))||
  !Number.isInteger(q.takeIndex)||q.takeIndex<0||q.takeIndex>=q.takes.length||
  !uniqueUids(taken)||taken.length>q.takeIndex||taken.some(uid=>!q.uids.includes(uid))||
  !Array.isArray(q.ordered)||q.ordered.length||
  taken.some(uid=>!pl.hand.some(c=>c.uid===uid)||pl.deck.some(c=>c.uid===uid))||
  top.length!==left.length||top.some((c,i)=>c?.uid!==left[i]))
  throw Error('Forged Uma choice');
}

export function assertUmaPending(api,pack,s){
 const q=s.pending;
 if(q?.kind!=='effect-uma')return;
 if(q.op==='opponentShiftOrSwap'&&q.forOpponent===true){
  const sourceOwner=Number(String(q.sourceUid).split('-')[0]);
  if(q.player!==1-sourceOwner)throw Error('Forged Uma choice');
  const source=api.field(s.players[sourceOwner]).find(c=>c?.uid===q.sourceUid);
  if(!(source&&(api.card(pack,source).effects?.onAttack||[]).some(e=>e.op==='opponentShiftOrSwap')))
   throw Error('Forged Uma choice');
  return;
 }
 if(q.op==='offerAttackEndShift'){
  if(typeof q.sourceUid!=='string'||!q.sourceUid.startsWith(q.player+'-'))
   throw Error('Forged Uma choice');
  const source=api.field(s.players[q.player]).find(c=>c?.uid===q.sourceUid);
  if(!source||!api.card(pack,source).attackEndMassShift||source.faceDown===true||
   !s.players[q.player].front.includes(source)||s.phase!=='attack'||s.active!==q.player||
   api.originalEffectsDisabled(s,source)||!api.raidBoxTextLive(pack,source,'attackEnd')||
   !['mass','massSlot'].includes(q.mode)||!Array.isArray(q.choices)||
   !Array.isArray(q.selected)||!Array.isArray(q.plans)||
   new Set(q.choices).size!==q.choices.length||new Set(q.selected).size!==q.selected.length||
   q.choices.some(uid=>!attackShiftChoices(api,pack,s,q.player).includes(uid))||
   q.selected.some(uid=>!q.choices.includes(uid))||
   q.plans.length>q.selected.length||q.mode==='mass'&&q.plans.length||
   q.mode==='massSlot'&&(!q.selected.length||q.plans.length>=q.selected.length))
   throw Error('Forged Uma choice');
  // Rebuild the reservation in order so a forged saved choice cannot
  // overwrite a mover, skip an overflow choice, or duplicate a destination.
  const prefix={...q,plans:[]};
  for(const plan of q.plans){
   if(plan.uid!==q.selected[prefix.plans.length]||
    !massShiftSlots(api,s,prefix).some(a=>a.line===plan.line&&a.slot===plan.slot&&
     a.replaceUid===plan.replaceUid))throw Error('Forged Uma choice');
   prefix.plans.push(plan);
  }
  return;
 }
 if(typeof q.player!=='number'||typeof q.sourceUid!=='string'||!q.sourceUid.startsWith(q.player+'-'))
  throw Error('Forged Uma choice');
 const pl=s.players[q.player];
 const piles=[...api.field(pl),...pl.hand,...pl.deck,...pl.outside,...(pl.removed||[]),
  ...(pl.resolvingEvents||[])];
 const source=piles.find(c=>c?.uid===q.sourceUid);
 const printed=source&&api.card(pack,source);
 if(q.op==='entryTurnBottomLook'){assertEntryBottom(api,pack,s,q,source);return;}
 if(q.op==='lookFiltered'&&printed?.mainAbility?.op==='entryTurnBottomLook'){
  assertEntryLook(api,pack,s,q,source);return;
 }
 const known=printed&&(OPS.has(q.op)||MAINS.has(q.op))&&(
  (printed.effects?.onPlay||[]).some(e=>e.op===q.op)||
  (printed.effects?.onAttack||[]).some(e=>e.op===q.op)||
  (printed.effects?.onRetire||[]).some(e=>e.op===q.op)||
  (printed.effects?.onRaided||[]).some(e=>e.op===q.op)||
  (printed.effects?.onBlock||[]).some(e=>e.op===q.op)||
  printed.mainAbility?.op===q.op||
  (q.op==='lookFiltered'&&(printed.effects?.onPlay||[]).concat(printed.effects?.onRetire||[])
   .some(e=>e.op==='ifLiveThen'&&(e.then||[]).some(t=>t.op==='lookFiltered'))));
 if(!known&&q.op!=='energyToFront')throw Error('Forged Uma choice');
}
