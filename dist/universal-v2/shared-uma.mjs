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
 'lineChangeBuff','energyToFront','raidReward'
]);
const OPS=new Set(UMA_OPS);
const MAINS=new Set([
 'restBuffIfHandAtLeast','frontPairBuff','restDiscardActiveBuff','moveSelfIfActive',
 'doubleAttackCost','energyManyToFront','perHandBuffMove','entryTurnBottomLook',
 'restRetirePrintedGrant','restDiscardShift'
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
 const allowed=['max','publish','type','trait','trigger','color','energyAtMost','energyAtLeast'];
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
 return true;
}

export function umaMain(card,main){
 if(!main||!MAINS.has(main.op))return false;
 const k=Object.keys(main);
 const has=(...allowed)=>k.length===allowed.length&&k.every(key=>allowed.includes(key));
 if(main.op==='restBuffIfHandAtLeast'){
  if(!(card.type==='character'&&main.oncePerTurn===true&&main.rest===true&&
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
  if(card.type!=='event'||!text(cut?.name)||cut.amount!==1||cut.raidedAmount!==2||
   Object.keys(cut).length!==3)
   throw Error(card.id+' invalid previous raid AP cut');
 }
}

function live(api,pack,s,c){
 if(!c||c.faceDown||api.originalEffectsDisabled(s,c))return false;
 return api.raidBoxTextLive(pack,c,'main');
}
function ask(s,pending){s.pending={kind:'effect-uma',...pending};}
function clear(api,pack,s){s.pending=null;api.continueQueue(pack,s);}
function matches(api,pack,card,take){
 const d=api.card(pack,card);
 if(take.type&&d.type!==take.type)return false;
 if(take.trait&&!(d.traits||[]).includes(take.trait))return false;
 if(take.trigger&&d.trigger!==take.trigger)return false;
 if(take.color&&d.color!==take.color)return false;
 if(Number.isInteger(take.energyAtMost)&&!(d.type==='character'&&d.energy<=take.energyAtMost))return false;
 if(Number.isInteger(take.energyAtLeast)&&!(d.type==='character'&&d.energy>=take.energyAtLeast))return false;
 return true;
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
 let uids;
 if(job.from==='bottom'){
  const window=pl.deck.splice(pl.deck.length-n,n);
  pl.deck.unshift(...window);
  uids=window.map(c=>c.uid);
 }else uids=pl.deck.slice(0,n).map(c=>c.uid);
 ask(s,{player:job.owner,sourceUid:job.sourceUid,op:'lookFiltered',mode:'take',
  uids,takes:job.takes.map(t=>({...t})),takeIndex:0,taken:[],ordered:[],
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
 const physical=api.moveOwnedLinear(pack,s,{owner:q.player,from:'deck',to:'hand',index,
  reason:'own-effect',sourceUid:q.sourceUid});
 if(take.publish)api.publishAdded(pack,s,q.player,physical);
 q.taken.push(uid);
 q.takeIndex++;
 if(q.takeIndex>=q.takes.length)afterLook(api,pack,s,q);
}

export function umaEventReady(api,pack,s,owner,job){
 if(!job||job.op!=='retireOppFrontOneUnderBp'||job.optional!==false||job.must!==true)return null;
 return s.players[1-owner].front.some(c=>c&&api.bp(pack,s,c)<=job.bp);
}

export function runUmaJob(api,pack,s,job){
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
  s.umaRaidWatch??={};s.umaRaidWatch[owner]={turn:s.turn,bp:job.bp,draw:job.draw};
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
 return false;
}

function lookActions(api,pack,s,q){
 const pl=s.players[q.player];
 if(q.mode==='take'){
  const take=q.takes[q.takeIndex];
  const picks=remaining(q).filter(uid=>{
   const card=pl.deck.find(c=>c.uid===uid);
   return card&&matches(api,pack,card,take);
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
  const acts=[];
  for(const line of ['front','energy']){
   pl[line].forEach((c,slot)=>{
    if(!c)acts.push({type:'uma',mode:'slot',line,slot});
    else acts.push({type:'uma',mode:'slot',line,slot,replaceUid:c.uid});
   });
  }
  return acts;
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
  if(action.mode!=='pick'||!card||!remaining(q).includes(action.uid)||!matches(api,pack,card,take))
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
  const loc=api.location(s,q.player,action.uid);
  if(action.mode!=='bottom'||!loc)throw Error('Illegal deck-bottom character');
  api.fieldToDeckBottom(pack,s,q.player,action.uid,q.sourceUid);
  openLook(api,pack,s,{owner:q.player,sourceUid:q.sourceUid,count:q.look,from:'top',
   rest:'outside',takes:[{max:1,publish:true,type:'character'},{max:1,publish:true,type:'character'}]});
  if(s.pending)s.pending.take=q.take;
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
  if(index<0||!['front','energy'].includes(action.line))throw Error('Rest entry lost its card');
  const occupied=pl[action.line][action.slot];
  if(occupied&&action.replaceUid!==occupied.uid)throw Error('Full line needs the removed card');
  api.effectEnter(pack,s,{owner:q.player,from:'deck',uid:q.uid,line:action.line,slot:action.slot,
   replaceUid:occupied?occupied.uid:undefined,ready:false,sourceUid:q.sourceUid});
  const entered=api.location(s,q.player,q.uid)?.c;
  if(entered)buff(entered,q.bp,{untilTurn:s.turn});
  clear(api,pack,s);return true;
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
 return false;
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
 if(!pl.apCards.some(c=>c.ready))return [];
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
   api.field(pl).some(x=>x.faceDown!==true&&api.card(pack,x).type==='character'&&
    api.card(pack,x).energy<=ability.maxEnergy))
   out.push({type:'activate',uid:c.uid,mode:'main'});
  if(ability.op==='restRetirePrintedGrant'&&c.ready&&
   api.field(pl).some(x=>api.card(pack,x).energy===ability.energy&&api.card(pack,x).type==='character'))
   out.push({type:'activate',uid:c.uid,mode:'main'});
  if(ability.op==='restDiscardShift'&&c.ready&&pl.hand.length>=1&&
   api.field(pl).some(x=>canShift(api,pack,pl,x)))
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
 if(!live(api,pack,s,selected)||!pl.apCards.some(c=>c.ready))
  throw Error('Main is not legal');
 if(ability.oncePerTurn===true&&s.mainAbilityUsedUids.includes(selected.uid))
  throw Error('Main was already used');
 pay(api,pack,s,p,pl,selected);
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
  const choices=api.field(pl).filter(c=>c.faceDown!==true&&api.card(pack,c).type==='character'&&
   api.card(pack,c).energy<=ability.maxEnergy).map(c=>c.uid);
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
 if(q?.kind==='effect-uma'&&q.op==='lookFiltered'&&Array.isArray(q.uids))return q.uids;
 if(q?.kind==='effect-uma'&&q.op==='bottomRevealEntry')return [q.uid];
 return null;
}

export function assertUmaPending(api,pack,s){
 const q=s.pending;
 if(q?.kind!=='effect-uma')return;
 if(typeof q.player!=='number'||typeof q.sourceUid!=='string'||!q.sourceUid.startsWith(q.player+'-'))
  throw Error('Forged Uma choice');
 const pl=s.players[q.player];
 const piles=[...api.field(pl),...pl.hand,...pl.deck,...pl.outside,...(pl.removed||[]),
  ...(pl.resolvingEvents||[])];
 const source=piles.find(c=>c?.uid===q.sourceUid);
 const printed=source&&api.card(pack,source);
 const known=printed&&(OPS.has(q.op)||MAINS.has(q.op))&&(
  (printed.effects?.onPlay||[]).some(e=>e.op===q.op)||
  (printed.effects?.onAttack||[]).some(e=>e.op===q.op)||
  (printed.effects?.onRetire||[]).some(e=>e.op===q.op)||
  (printed.effects?.onRaided||[]).some(e=>e.op===q.op)||
  printed.mainAbility?.op===q.op||
  (q.op==='lookFiltered'&&(printed.effects?.onPlay||[]).concat(printed.effects?.onRetire||[])
   .some(e=>e.op==='ifLiveThen'&&(e.then||[]).some(t=>t.op==='lookFiltered'))));
 if(!known&&q.op!=='energyToFront')throw Error('Forged Uma choice');
}
