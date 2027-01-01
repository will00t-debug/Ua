// Shared Vol.2 sentences. No card-id opcode. A raid-frame feature stays
// closed until that physical card is a face-up Raid. Look windows keep
// every inspected card on the deck until the player places it.
const COLORS=['blue','yellow','green','purple','red'];
const text=v=>typeof v==='string'&&!!v.trim()&&v.length<=80&&v===v.trim();
const keys=(e,...allowed)=>{
 const found=Object.keys(e);
 return found.length===allowed.length&&found.every(k=>allowed.includes(k));
};
const bpStep=v=>Number.isInteger(v)&&v>=500&&v<=50000&&v%500===0;
const namesOk=(v,min,max)=>Array.isArray(v)&&v.length>=min&&v.length<=max&&
 new Set(v).size===v.length&&v.every(text);

export const GIM2_OPS=Object.freeze([
 'gim2Arrange','gim2TraitRetire','gim2KindsRetire','gim2ActiveAp','gim2BuffAp',
 'gim2DrawOther','gim2NamesBuff','gim2BattleRecover','gim2Reenter','gim2RaidBaseHand',
 'gim2ChooseEntry','gim2DiscardChoose','gim2ShiftWhen','gim2RetireUpTo','gim2BuffUpTo',
 'gim2DeployIf','gim2DrawFront','gim2LineShift','gim2LeaveDeploy','gim2AttackBottom',
 'gim2EffectWake','gim2Recover','gim2FieldWake','gim2FieldFresh','gim2OrderedModes'
]);
const OPS=new Set(GIM2_OPS);

function whenOk(v){
 return !!v&&typeof v==='object'&&!Array.isArray(v);
}

export function verifyGim2Op(e){
 if(!e||!OPS.has(e.op))return false;
 if(e.op==='gim2Arrange'&&!(Number.isInteger(e.count)&&e.count>=2&&e.count<=6&&
  ['top','bottom','outside'].includes(e.rest)&&(e.take===0||e.take===1)&&
  (e.trait===undefined||text(e.trait))&&
  (e.color===undefined||COLORS.includes(e.color))&&
  (e.names===undefined||namesOk(e.names,1,2))&&
  (e.discardIf===undefined||e.discardIf==='trigger'||e.discardIf==='triggerless')&&
  (e.thenDraw===undefined||e.thenDraw===1)&&
  (e.recoverName===undefined||text(e.recoverName))))
  throw Error('Invalid arranged look');
 if(e.op==='gim2TraitRetire'&&!(e.optional===false&&e.per===1000&&text(e.trait)&&
  keys(e,'op','optional','per','trait')))
  throw Error('Invalid trait-count retirement');
 if(e.op==='gim2KindsRetire'&&!(e.optional===false&&e.min===4&&e.base===3000&&
  e.raised===5000&&text(e.trait)&&keys(e,'op','optional','min','base','raised','trait')))
  throw Error('Invalid kind-count retirement');
 if(e.op==='gim2ActiveAp'&&!(text(e.trait)&&keys(e,'op','trait')))
  throw Error('Invalid activate-then-AP');
 if(e.op==='gim2BuffAp'&&!(e.maxPrintedBp===2500&&e.bp===1500&&
  keys(e,'op','maxPrintedBp','bp')))
  throw Error('Invalid printed buff and AP');
 if(e.op==='gim2DrawOther'&&!(e.count===2&&keys(e,'op','count')))
  throw Error('Invalid other-event draw');
 if(e.op==='gim2NamesBuff'&&!(e.bp===1000&&namesOk(e.names,2,3)&&text(e.otherName)&&
  e.names.includes(e.otherName)&&keys(e,'op','bp','names','otherName')))
  throw Error('Invalid other-name buff');
 if(e.op==='gim2BattleRecover'&&!(e.maxPrintedBp===2500&&text(e.name)&&
  keys(e,'op','maxPrintedBp','name')))
  throw Error('Invalid battle recovery');
 if(e.op==='gim2Reenter'&&!keys(e,'op'))throw Error('Invalid front re-entry');
 if(e.op==='gim2RaidBaseHand'&&!keys(e,'op'))throw Error('Invalid raid-base return');
 if(e.op==='gim2ChooseEntry'&&!(e.color==='yellow'&&e.trait==='3年生'&&e.energy===3&&
  e.ap===1&&e.triggerless===true&&keys(e,'op','color','trait','energy','ap','triggerless')))
  throw Error('Invalid entry-or-rest choice');
 if(e.op==='gim2DiscardChoose'&&!(e.bp===1500&&e.maxPrintedBp===2500&&
  keys(e,'op','bp','maxPrintedBp')))
  throw Error('Invalid discard choice');
 if(e.op==='gim2ShiftWhen'&&!(e.optional===true&&(e.line==='other'||e.line==='front')&&
  whenOk(e.when)&&keys(e,'op','optional','line','when')))
  throw Error('Invalid conditional line shift');
 if(e.op==='gim2RetireUpTo'&&!(e.bp===5000&&e.optional===true&&keys(e,'op','bp','optional')))
  throw Error('Invalid optional retirement');
 if(e.op==='gim2BuffUpTo'&&!(e.bp===1000&&e.optional===true&&keys(e,'op','bp','optional')))
  throw Error('Invalid optional buff');
 if(e.op==='gim2DeployIf'&&!(whenOk(e.when)&&COLORS.includes(e.color)&&e.energy===3&&
  namesOk(e.names,2,2)&&keys(e,'op','when','color','energy','names')))
  throw Error('Invalid gated hand REST');
 if(e.op==='gim2DrawFront'&&!(e.count===3&&e.line==='front'&&text(e.name)&&
  keys(e,'op','count','line','name')))
  throw Error('Invalid front draw');
 if(e.op==='gim2FieldWake'&&!keys(e,'op'))throw Error('Invalid field wake');
 if(e.op==='gim2LineShift'||e.op==='gim2LeaveDeploy'||e.op==='gim2AttackBottom'||
  e.op==='gim2EffectWake'||e.op==='gim2Recover'||e.op==='gim2FieldFresh'||
  e.op==='gim2OrderedModes')
  throw Error('Runtime sentence is not a printed effect op');
 return true;
}

const MAINS=new Set([
 'gim2PeekNone','gim2ActivePeek','gim2RestDeploy','gim2GrantReturn',
 'gim2RestEnergy','gim2RestSelf','gim2EntryActive','gim2Recover',
 'gim2FieldFresh','gim2OrderedModes'
]);
export function gim2Main(card,ability){
 if(!ability||!MAINS.has(ability.op))return false;
 if(ability.op==='gim2FieldFresh'){
  if(card?.type!=='field')throw Error(card?.id+' field entry is a field ability');
  if(!(ability.ap===1&&ability.trait==='1年生'&&ability.cardAp===1&&
   keys(ability,'op','ap','trait','cardAp')))
   throw Error(card.id+' invalid freshman field entry');
  return true;
 }
 if(ability.op==='gim2OrderedModes'){
  if(card?.type!=='character')throw Error(card?.id+' ordered modes are a character ability');
  if(!(ability.oncePerTurn===true&&ability.frontOnly===true&&ability.max===2&&
   ability.trait==='3年生'&&ability.raidMin===3&&
   keys(ability,'op','oncePerTurn','frontOnly','max','trait','raidMin')))
   throw Error(card.id+' invalid ordered modes');
  return true;
 }
 if(card?.type!=='character')throw Error(card?.id+' main is a character ability');
 if(ability.op==='gim2PeekNone'&&!(ability.oncePerTurn===true&&ability.frontOnly===true&&
  keys(ability,'op','oncePerTurn','frontOnly')))
  throw Error(card.id+' invalid triggerless peek');
 if(ability.op==='gim2ActivePeek'&&!(ability.oncePerTurn===true&&ability.frontOnly===true&&
  keys(ability,'op','oncePerTurn','frontOnly')))
  throw Error(card.id+' invalid active peek');
 if(ability.op==='gim2RestDeploy'&&!(ability.color==='yellow'&&ability.trait==='3年生'&&
  ability.energy===1&&text(ability.excludeName)&&
  keys(ability,'op','color','trait','energy','excludeName')))
  throw Error(card.id+' invalid rest-retire deploy');
 if(ability.op==='gim2GrantReturn'&&!(ability.oncePerTurn===true&&ability.frontOnly===true&&
  whenOk(ability.when)&&ability.trait==='1年生'&&text(ability.excludeName)&&
  ability.bp===1000&&ability.impact===1&&ability.minBp===4000&&
  keys(ability,'op','oncePerTurn','frontOnly','when','trait','excludeName','bp','impact','minBp')))
  throw Error(card.id+' invalid freshman grant');
 if(ability.op==='gim2RestEnergy'&&!(ability.oncePerTurn===true&&
  keys(ability,'op','oncePerTurn')))
  throw Error(card.id+' invalid rest energy');
 if(ability.op==='gim2RestSelf'&&!(ability.oncePerTurn===true&&
  keys(ability,'op','oncePerTurn')))
  throw Error(card.id+' invalid self rest');
 if(ability.op==='gim2EntryActive'&&!(ability.oncePerTurn===true&&namesOk(ability.names,2,2)&&
  keys(ability,'op','oncePerTurn','names')))
  throw Error(card.id+' invalid entry activate');
 if(ability.op==='gim2Recover'&&!(ability.oncePerTurn===true&&ability.frontOnly===true&&
  ability.color==='yellow'&&ability.trait==='3年生'&&ability.energy===3&&ability.noTrigger===true&&
  keys(ability,'op','oncePerTurn','frontOnly','color','trait','energy','noTrigger')))
  throw Error(card.id+' invalid outside recovery');
 return true;
}

function fieldCards(pl){return [...pl.front,...pl.energy].filter(Boolean);}
function live(api,pack,s,c){return c&&!c.faceDown&&!api.originalEffectsDisabled(s,c);}
function ask(s,data){s.pending={kind:'effect-gim-finish',...data};}
function buff(card,bp){card.buffs??=[];card.buffs.push({bp,untilTurn:card.untilTurn});}
function addBp(s,card,bp){card.buffs??=[];card.buffs.push({bp,untilTurn:s.turn});}
function used(s,uid,op){return s.mainAbilityUsedUids.includes(uid+'|'+op);}
function spend(s,uid,op){const key=uid+'|'+op;if(!s.mainAbilityUsedUids.includes(key))s.mainAbilityUsedUids.push(key);}
function traitCount(api,pack,s,pl,trait){
 return fieldCards(pl).filter(c=>live(api,pack,s,c)&&api.cardHasTrait(api.card(pack,c),trait)).length;
}
function distinctTraitNames(api,pack,s,pl,trait){
 const names=new Set();
 for(const c of fieldCards(pl)){
  if(!live(api,pack,s,c))continue;
  const d=api.card(pack,c);
  if(!api.cardHasTrait(d,trait)||!d.name)continue;
  names.add(d.name);
 }
 return names.size;
}
function otherEventUsed(s,owner,sourceUid,printed){
 return (s.zoneMoveEvents||[]).some(e=>{
  if(e.uid===sourceUid||e.turn!==s.turn||e.owner!==owner||e.controller!==owner)return false;
  if(e.from!=='hand'||e.reason!=='rule'||e.to!=='outside')return false;
  return printed({uid:e.uid,cardId:e.cardId})?.type==='event';
 });
}
function matches(api,pack,s,owner,uid,when){
 return api.matches(s,owner,uid,when,c=>api.card(pack,c),()=>0,c=>api.bp(pack,s,c));
}
function handRest(s,owner,sourceUid,choices,filter){
 if(!choices.length)return;
 s.pending={kind:'effect-hand-rest',player:owner,sourceUid,choices,max:1,
  type:'character',color:filter.color,energy:filter.energy,
  ap:filter.ap??null,trait:filter.trait??null,
  ...(filter.names?{names:filter.names}:{})};
}
function frontTargets(api,pack,s,owner,limit){
 return s.players[1-owner].front.filter(c=>c&&api.card(pack,c).type==='character'&&
  api.bp(pack,s,c)<=limit).map(c=>c.uid);
}
function restedAp(pl){return pl.apCards.filter(c=>c.inPlay&&!c.ready);}

export function gim2EventReady(api,pack,s,owner,job){
 if(!OPS.has(job?.op))return null;
 const pl=s.players[owner];
 if(job.op==='gim2TraitRetire')
  return frontTargets(api,pack,s,owner,traitCount(api,pack,s,pl,job.trait)*job.per).length>0;
 if(job.op==='gim2KindsRetire'){
  const raised=distinctTraitNames(api,pack,s,pl,job.trait)>=job.min;
  return frontTargets(api,pack,s,owner,raised?job.raised:job.base).length>0;
 }
 if(job.op==='gim2ActiveAp')
  return fieldCards(pl).some(c=>api.card(pack,c).type==='character');
 if(job.op==='gim2BuffAp')return restedAp(pl).length>0;
 return null;
}

function openArrange(s,owner,job,deck){
 const uids=deck.slice(0,Math.min(job.count,deck.length)).map(c=>c.uid);
 if(!uids.length)return;
 ask(s,{player:owner,sourceUid:job.sourceUid,op:job.op,mode:'arrange',
  uids,left:[...uids],top:[],take:job.take,rest:job.rest,
  trait:job.trait??null,color:job.color??null,names:job.names??null,
  discardIf:job.discardIf??null,thenDraw:job.thenDraw??null,
  recoverName:job.recoverName??null,took:null});
}
function takeMatches(api,pack,card,q){
 if(q.take!==1)return false;
 if(q.trait&&!api.cardHasTrait(card,q.trait))return false;
 if(q.color&&card.color!==q.color)return false;
 if(q.names&&!q.names.some(name=>api.cardHasName(card,name,false)))return false;
 return true;
}
function placeDeck(deck,uid,index){
 const from=deck.findIndex(c=>c.uid===uid);
 if(from<0)throw Error('Looked card left the deck');
 const [physical]=deck.splice(from,1);
 deck.splice(index,0,physical);
 return physical;
}

export function runGim2Job(api,pack,s,job){
 if(job?.op==='gim2EffectWake')return openWake(api,pack,s,job);
 if(!OPS.has(job?.op))return false;
 const owner=job.owner,pl=s.players[owner];
 if(job.op==='gim2Arrange'){openArrange(s,owner,job,pl.deck);return true;}
 if(job.op==='gim2TraitRetire'||job.op==='gim2KindsRetire'||job.op==='gim2RetireUpTo'){
  const limit=job.op==='gim2TraitRetire'?traitCount(api,pack,s,pl,job.trait)*job.per:
   job.op==='gim2KindsRetire'?(distinctTraitNames(api,pack,s,pl,job.trait)>=job.min?job.raised:job.base):
   job.bp;
  const choices=frontTargets(api,pack,s,owner,limit);
  if(choices.length)ask(s,{player:owner,sourceUid:job.sourceUid,op:job.op,mode:'retire',
   choices,optional:job.optional===true});
  return true;
 }
 if(job.op==='gim2ActiveAp'){
  const choices=fieldCards(pl).filter(c=>api.card(pack,c).type==='character').map(c=>c.uid);
  if(choices.length)ask(s,{player:owner,sourceUid:job.sourceUid,op:job.op,mode:'activeAp',
   choices,trait:job.trait,optional:false});
  return true;
 }
 if(job.op==='gim2BuffAp')return openBuffAp(api,pack,s,owner,job);
 if(job.op==='gim2DrawOther'){
  api.draw(pack,s,owner,job.count,{reason:'own-effect',sourceUid:job.sourceUid});
  if(otherEventUsed(s,owner,job.sourceUid,c=>api.card(pack,c)))
   api.draw(pack,s,owner,1,{reason:'own-effect',sourceUid:job.sourceUid});
  return true;
 }
 if(job.op==='gim2NamesBuff'){
  const choices=fieldCards(pl).filter(c=>{
   const d=api.card(pack,c);
   if(d.type!=='character'||c.faceDown)return false;
   const named=job.names.some(name=>api.cardHasName(d,name,api.originalEffectsDisabled(s,c)));
   if(!named)return false;
   if(api.cardHasName(d,job.otherName,false)&&c.uid===job.sourceUid)return false;
   return true;
  }).map(c=>c.uid);
  if(choices.length)ask(s,{player:owner,sourceUid:job.sourceUid,op:job.op,mode:'buff',
   choices,bp:job.bp,optional:true});
  return true;
 }
 if(job.op==='gim2BattleRecover')return openBattle(api,pack,s,owner,job);
 if(job.op==='gim2Reenter')return openReenter(api,pack,s,owner,job);
 if(job.op==='gim2RaidBaseHand'){
  const choices=(job.baseUids||[]).filter(uid=>pl.outside.some(c=>c.uid===uid));
  if(choices.length)ask(s,{player:owner,sourceUid:job.sourceUid,op:job.op,mode:'base',
   choices,optional:true});
  return true;
 }
 if(job.op==='gim2ChooseEntry'){
  ask(s,{player:owner,sourceUid:job.sourceUid,op:job.op,mode:'entryOrRest',
   color:job.color,trait:job.trait,energy:job.energy,ap:job.ap,optional:false});
  return true;
 }
 if(job.op==='gim2DiscardChoose'){
  if(!pl.hand.length)return true;
  ask(s,{player:owner,sourceUid:job.sourceUid,op:job.op,mode:'discard',
   choices:pl.hand.map(c=>c.uid),bp:job.bp,maxPrintedBp:job.maxPrintedBp,optional:true});
  return true;
 }
 if(job.op==='gim2ShiftWhen')return openShift(api,pack,s,owner,job);
 if(job.op==='gim2BuffUpTo'){
  const choices=fieldCards(pl).filter(c=>api.card(pack,c).type==='character').map(c=>c.uid);
  if(choices.length)ask(s,{player:owner,sourceUid:job.sourceUid,op:job.op,mode:'buff',
   choices,bp:job.bp,optional:true});
  return true;
 }
 if(job.op==='gim2DeployIf'){
  if(!matches(api,pack,s,owner,job.sourceUid,job.when))return true;
  const choices=pl.hand.filter(c=>{
   const d=api.card(pack,c);
   return d.type==='character'&&d.color===job.color&&d.energy<=job.energy&&
    job.names.some(name=>api.cardHasName(d,name,false));
  }).map(c=>c.uid);
  handRest(s,owner,job.sourceUid,choices,{color:job.color,energy:job.energy,names:job.names});
  return true;
 }
 if(job.op==='gim2DrawFront'){
  const loc=api.location(s,owner,job.sourceUid);
  if(loc?.line===job.line&&fieldCards(pl).some(c=>c.uid!==job.sourceUid&&
   api.cardHasName(api.card(pack,c),job.name,api.originalEffectsDisabled(s,c))))
   api.draw(pack,s,owner,job.count,{reason:'own-effect',sourceUid:job.sourceUid});
  return true;
 }
 if(job.op==='gim2LineShift')return openShift(api,pack,s,owner,{...job,line:'other',optional:true,when:null});
 if(job.op==='gim2LeaveDeploy')return openLeave(api,pack,s,owner,job);
 if(job.op==='gim2AttackBottom')return openBottom(api,pack,s,owner,job);
 if(job.op==='gim2FieldWake')return openFieldWake(api,pack,s,owner,job);
 if(job.op==='gim2OrderedModes'){wakeRaidCount(api,pack,s,owner,job);return true;}
 return false;
}

function openBuffAp(api,pack,s,owner,job){
 const pl=s.players[owner];
 const choices=fieldCards(pl).filter(c=>c.uid!==job.sourceUid&&!c.faceDown&&
  api.card(pack,c).type==='character'&&api.card(pack,c).bp<=job.maxPrintedBp).map(c=>c.uid);
 if(choices.length)ask(s,{player:owner,sourceUid:job.sourceUid,op:job.op,mode:'buffAp',
  choices,bp:job.bp,optional:true});
 else openAp(s,owner,job.sourceUid,job.op);
 return true;
}
function openAp(s,owner,sourceUid,op){
 const rested=restedAp(s.players[owner]);
 if(rested.length===1)rested[0].ready=true;
 else if(rested.length>1)ask(s,{player:owner,sourceUid,op,mode:'ap',
  choices:rested.map(c=>c.uid),optional:false});
}
function openBattle(api,pack,s,owner,job){
 const pl=s.players[owner];
 if(job.by!=='battle')return true;
 if(!fieldCards(pl).some(c=>api.cardHasName(api.card(pack,c),job.name,api.originalEffectsDisabled(s,c))))
  return true;
 const choices=pl.outside.filter(c=>c.uid!==job.sourceUid&&api.card(pack,c).type==='character'&&
  !api.card(pack,c).raidName&&api.card(pack,c).bp<=job.maxPrintedBp).map(c=>c.uid);
 if(choices.length)ask(s,{player:owner,sourceUid:job.sourceUid,op:job.op,mode:'recover',
  choices,optional:true});
 return true;
}
function openReenter(api,pack,s,owner,job){
 const pl=s.players[owner];
 const choices=pl.hand.filter(c=>!api.card(pack,c).trigger).map(c=>c.uid);
 if(choices.length)ask(s,{player:owner,sourceUid:job.sourceUid,op:job.op,mode:'reenter',
  choices,optional:true});
 return true;
}
function openShift(api,pack,s,owner,job){
 const loc=api.location(s,owner,job.sourceUid);
 if(!loc||api.originalEffectsDisabled(s,loc.c))return true;
 if(job.when&&!matches(api,pack,s,owner,job.sourceUid,job.when))return true;
 const line=job.line==='front'?'front':(loc.line==='front'?'energy':'front');
 if(loc.line===line)return true;
 const dests=api.legalDestinations(s.players[owner],line,loc.c);
 if(!dests.length)return true;
 ask(s,{player:owner,sourceUid:job.sourceUid,op:job.op||'gim2ShiftWhen',mode:'shift',
  line,dests:dests.map(d=>({slot:d.slot,replaceUid:d.replaceUid??null})),
  stamp:loc.c.fieldEntryStamp,optional:job.optional!==false});
 return true;
}
function openLeave(api,pack,s,owner,job){
 const pl=s.players[owner];
 const choices=pl.hand.filter(c=>{
  const d=api.card(pack,c);
  return d.type==='character'&&d.color===job.color&&d.energy<=job.maxEnergy&&d.ap===job.ap&&
   api.cardHasName(d,job.name,false);
 }).map(c=>c.uid);
 handRest(s,owner,job.sourceUid,choices,{color:job.color,energy:job.maxEnergy,ap:job.ap});
 return true;
}
function openBottom(api,pack,s,owner,job){
 const loc=api.location(s,owner,job.sourceUid);
 if(!loc)return true;
 ask(s,{player:owner,sourceUid:job.sourceUid,op:job.op,mode:'bottom',
  then:job.then,trait:job.trait??null,excludeName:job.excludeName??null,
  bp:job.bp??null,stamp:loc.c.fieldEntryStamp,optional:true});
 return true;
}
function triggerlessTrait(api,pack,s,pl,trait){
 return fieldCards(pl).filter(c=>{
  if(c.faceDown)return false;
  const d=api.card(pack,c);
  return d.type==='character'&&!d.trigger&&api.cardHasTrait(d,trait);
 });
}
function raidKeywordCount(api,pack,pl,trait){
 return pl.front.filter(c=>c&&!c.faceDown&&api.card(pack,c).raidName&&
  api.cardHasTrait(api.card(pack,c),trait)).length;
}
function affordableRaid(api,pack,s,owner,host,physical){
 const d=api.card(pack,physical);
 return d.type==='character'&&api.validRaidBase(pack,s,owner,host,d)&&
  api.handEnergyMet(pack,s,owner,physical);
}
function nameOnField(api,pack,s,pl,printed){
 return fieldCards(pl).some(c=>!c.faceDown&&
  api.cardHasName(api.card(pack,c),printed.name,api.originalEffectsDisabled(s,c)));
}
function openFieldWake(api,pack,s,owner,job){
 const pl=s.players[owner];
 const loc=api.location(s,owner,job.sourceUid);
 if(!loc||api.card(pack,loc.c).type!=='field'||!pl.hand.length)return true;
 ask(s,{player:owner,sourceUid:job.sourceUid,op:job.op,mode:'wakePay',
  choices:pl.hand.map(c=>c.uid),optional:true});
 return true;
}
function wakeRaidCount(api,pack,s,owner,job){
 if(job.then!=='active')return;
 const loc=api.location(s,owner,job.sourceUid);
 if(!loc||api.originalEffectsDisabled(s,loc.c))return;
 if(raidKeywordCount(api,pack,s.players[owner],job.trait)>=job.raidMin)
  api.attemptFieldActive(s,owner,loc.c);
}
function openFieldFresh(api,pack,s,owner,sourceUid,ability){
 const pl=s.players[owner];
 const choices=pl.hand.filter(c=>{
  const d=api.card(pack,c);
  return d.type==='character'&&d.ap===ability.cardAp&&api.cardHasTrait(d,ability.trait)&&
   api.handEnergyMet(pack,s,owner,c)&&!nameOnField(api,pack,s,pl,d);
 }).map(c=>c.uid);
 if(choices.length)ask(s,{player:owner,sourceUid,op:ability.op,mode:'fresh',
  choices,trait:ability.trait,cardAp:ability.cardAp,optional:true});
}
function openHost(s,owner,source,ability,hosts,followActive){
 ask(s,{player:owner,sourceUid:source.uid,op:ability.op,mode:'host',
  choices:hosts.map(c=>c.uid),trait:ability.trait,raidMin:ability.raidMin,
  followActive,optional:false});
}
function openWake(api,pack,s,job){
 const loc=api.location(s,job.owner,job.sourceUid);
 const rule=loc&&api.card(pack,loc.c).effectWakeChoose;
 if(!loc||!rule||loc.c.fieldEntryStamp!==job.sourceStamp||api.originalEffectsDisabled(s,loc.c))
  return true;
 ask(s,{player:job.owner,sourceUid:job.sourceUid,op:rule.op,mode:'wake',
  stamp:loc.c.fieldEntryStamp,optional:false});
 return true;
}

// Pending choices also originate from activated main abilities, not only queued effects.
function isGim2Choice(op){return OPS.has(op)||MAINS.has(op);}
export function legalGim2Pending(api,pack,s){
 const q=s.pending;
 if(q?.kind!=='effect-gim-finish'||!isGim2Choice(q.op))return null;
 const pl=s.players[q.player];
 if(q.mode==='arrange'){
  const out=[];
  if(q.take===1&&q.took===null){
   out.push({type:'chooseGim',mode:'skip',uid:null});
   for(const uid of q.left){
    const card=pl.deck.find(c=>c.uid===uid);
    if(card&&takeMatches(api,pack,api.card(pack,card),q))
     out.push({type:'chooseGim',mode:'take',uid});
   }
   return out;
  }
  if(q.rest==='outside')out.push({type:'chooseGim',mode:'done',uid:null});
  for(const uid of q.left)out.push({type:'chooseGim',mode:q.rest==='bottom'?'bottom':'top',uid});
  return out;
 }
 if(q.mode==='peek'){
  const out=[{type:'chooseGim',mode:'skip',uid:null}];
  if(!q.trigger)out.push({type:'chooseGim',mode:'outside',uid:q.choices[0]});
  return out;
 }
 if(q.mode==='deploy'||q.mode==='front'){
  const out=q.optional?[{type:'chooseGim',mode:'skip',uid:null}]:[];
  const from=q.mode==='front'?pl.outside:pl.outside;
  for(const uid of q.choices){
   const card=from.find(c=>c.uid===uid);
   if(!card)continue;
   const lines=q.mode==='front'?['front']:['front','energy'];
   for(const line of lines)for(const dest of api.legalDestinations(pl,line))
    out.push({type:'chooseGim',mode:q.mode,uid,line,slot:dest.slot,replaceUid:dest.replaceUid??null});
  }
  return out;
 }
 if(q.mode==='forkBuff')return [
  {type:'chooseGim',mode:'buff'},
  {type:'chooseGim',mode:'event'}
 ];
 if(q.mode==='shift')return [
  ...(q.optional?[{type:'chooseGim',mode:'skip',uid:null}]:[]),
  ...q.dests.map(d=>({type:'chooseGim',mode:'shift',line:q.line,slot:d.slot,replaceUid:d.replaceUid}))
 ];
 if(q.mode==='entryOrRest')return [
  {type:'chooseGim',mode:'entry'},
  {type:'chooseGim',mode:'rest'}
 ];
 if(q.mode==='wake')return [
  {type:'chooseGim',mode:'impact'},
  {type:'chooseGim',mode:'look'}
 ];
 if(q.mode==='bottom')return [
  {type:'chooseGim',mode:'skip',uid:null},
  {type:'chooseGim',mode:'bottom',uid:q.sourceUid}
 ];
 if(q.mode==='modes'){
  const out=[{type:'chooseGim',mode:'confirm'}];
  for(const id of q.options)
   if(q.selected.includes(id)||q.selected.length<q.max)
    out.push({type:'chooseGim',mode:'pick',id});
  return out;
 }
 if(q.mode==='host')return q.choices.map(uid=>({type:'chooseGim',mode:'host',uid}));
 if(q.mode==='raidCard'){
  const host=fieldCards(pl).find(c=>c.uid===q.hostUid);
  const out=[{type:'chooseGim',mode:'skip',uid:null}];
  if(host)for(const c of pl.hand)
   if(q.choices.includes(c.uid)&&affordableRaid(api,pack,s,q.player,host,c))
    out.push({type:'chooseGim',mode:'raidCard',uid:c.uid});
  return out;
 }
 if(q.mode==='fresh'){
  const out=[{type:'chooseGim',mode:'skip',uid:null}];
  for(const c of pl.hand){
   if(!q.choices.includes(c.uid))continue;
   const d=api.card(pack,c);
   if(d.type!=='character'||d.ap!==q.cardAp||!api.cardHasTrait(d,q.trait)||
    !api.handEnergyMet(pack,s,q.player,c)||nameOnField(api,pack,s,pl,d))continue;
   for(const line of ['front','energy'])for(const dest of api.legalDestinations(pl,line))
    out.push({type:'chooseGim',mode:'fresh',uid:c.uid,line,slot:dest.slot,
     replaceUid:dest.replaceUid??null});
  }
  return out;
 }
 if(q.mode==='wakePay')return [
  {type:'chooseGim',mode:'skip',uid:null},
  ...q.choices.filter(uid=>pl.hand.some(c=>c.uid===uid))
   .map(uid=>({type:'chooseGim',mode:'wakePay',uid}))
 ];
 if(q.mode==='after'){
  const choices=pl.energy.filter(c=>c&&api.cardHasTrait(api.card(pack,c),q.trait)&&
   !api.cardHasName(api.card(pack,c),q.excludeName,false));
  const out=[{type:'chooseGim',mode:'skip',uid:null}];
  for(const c of choices)for(const dest of api.legalDestinations(pl,'front'))
   out.push({type:'chooseGim',mode:'move',uid:c.uid,line:'front',slot:dest.slot,
    replaceUid:dest.replaceUid??null});
  return out;
 }
 const out=(q.choices||[]).map(uid=>({type:'chooseGim',mode:q.mode,uid}));
 if(q.optional===true)out.unshift({type:'chooseGim',mode:'skip',uid:null});
 return out;
}

function moveOut(api,pack,s,q,deck,uid){
 const from=deck.findIndex(c=>c.uid===uid);
 if(from<0)throw Error('Looked card left the deck');
 const physical=deck.splice(from,1)[0];
 s.players[q.player].outside.push(physical);
 api.recordMove(pack,s,{physical,owner:q.player,from:'deck',to:'outside',
  reason:'own-effect',sourceUid:q.sourceUid});
}
function finishArrange(api,pack,s,q){
 const pl=s.players[q.player],deck=pl.deck;
 if(q.rest==='top'){
  let index=0;
  for(const uid of [...q.top,...q.left]){placeDeck(deck,uid,index);index++;}
 }else if(q.rest==='bottom'){
  for(const uid of [...q.top,...q.left]){
   const from=deck.findIndex(c=>c.uid===uid);
   const physical=deck.splice(from,1)[0];
   deck.push(physical);
  }
 }else{
  let index=0;
  for(const uid of q.top){placeDeck(deck,uid,index);index++;}
  for(const uid of [...q.left])moveOut(api,pack,s,q,deck,uid);
 }
 s.pending=null;
 if(q.took&&q.discardIf==='trigger'&&api.card(pack,q.took).trigger&&pl.hand.length>0){
  ask(s,{player:q.player,sourceUid:q.sourceUid,op:q.op,mode:'pay',
   choices:pl.hand.map(c=>c.uid),optional:false});
  return true;
 }
 if(q.took&&q.discardIf==='triggerless'&&!api.card(pack,q.took).trigger){
  const named=pl.outside.filter(c=>api.cardHasName(api.card(pack,c),q.recoverName,false));
  if(named.length){
   ask(s,{player:q.player,sourceUid:q.sourceUid,op:q.op,mode:'recover',
    choices:named.map(c=>c.uid),optional:true});
   return true;
  }
 }
 if(q.thenDraw===1)api.draw(pack,s,q.player,1,{reason:'own-effect',sourceUid:q.sourceUid});
 api.continueQueue(pack,s);
 return true;
}

export function resolveGim2Pending(api,pack,s,action){
 const q=s.pending;
 if(q?.kind!=='effect-gim-finish'||!isGim2Choice(q.op))return false;
 if(action?.type!=='chooseGim')throw Error('Gakuen Idolmaster choice required');
 const pl=s.players[q.player];
 if(q.mode==='arrange')return resolveArrange(api,pack,s,q,action);
 if(q.mode==='modes')return resolveModes(api,pack,s,q,action);
 if(q.mode==='host')return resolveHost(api,pack,s,q,action);
 if(q.mode==='raidCard')return resolveRaidCard(api,pack,s,q,action);
 if(q.mode==='fresh')return resolveFresh(api,pack,s,q,action);
 if(q.mode==='wakePay')return resolveWakePay(api,pack,s,q,action);
 if(action.mode==='skip'){s.pending=null;api.continueQueue(pack,s);return true;}
 if(q.mode==='shift'){
  const dest=q.dests.find(d=>d.slot===action.slot&&d.replaceUid===(action.replaceUid??null));
  const loc=api.location(s,q.player,q.sourceUid);
  if(!dest||!loc||loc.c.fieldEntryStamp!==q.stamp)
   throw Error('Line shift destination changed');
  s.pending=null;
  api.effectMoveTo(pack,s,q.player,q.sourceUid,q.line,dest.slot,dest.replaceUid||undefined,q.sourceUid);
  if(!s.pending)api.continueQueue(pack,s);
  return true;
 }
 if(q.mode==='entryOrRest')return resolveFork(api,pack,s,q,action);
 if(q.mode==='wake')return resolveWake(api,pack,s,q,action);
 if(q.mode==='bottom')return resolveBottom(api,pack,s,q,action);
 if(q.mode==='after')return resolveAfter(api,pack,s,q,action);
 if(q.mode==='retire')return resolveRetire(api,pack,s,q,action);
 if(q.mode==='buff'||q.mode==='buffAp')return resolveBuff(api,pack,s,q,action);
 if(q.mode==='activeAp')return resolveActive(api,pack,s,q,action);
 if(q.mode==='ap'){
  const ap=pl.apCards.find(c=>c.uid===action.uid&&c.inPlay&&!c.ready);
  if(!ap||!q.choices.includes(action.uid))throw Error('AP activation needs a rested AP');
  ap.ready=true;s.pending=null;api.continueQueue(pack,s);return true;
 }
 if(q.mode==='recover'||q.mode==='base')return resolveHand(api,pack,s,q,action);
 if(q.mode==='reenter')return resolveReenter(api,pack,s,q,action);
 if(q.mode==='discard')return resolveDiscard(api,pack,s,q,action);
 if(q.mode==='pay')return resolvePay(api,pack,s,q,action);
 if(q.mode==='peek')return resolvePeek(api,pack,s,q,action);
 if(q.mode==='deploy'||q.mode==='front')return resolveEnter(api,pack,s,q,action);
 if(q.mode==='forkBuff')return resolveForkBuff(api,pack,s,q,action);
 if(q.mode==='grant')return resolveGrant(api,pack,s,q,action);
 if(q.mode==='restEnergy')return resolveRestEnergy(api,pack,s,q,action);
 if(q.mode==='active')return resolveNamedActive(api,pack,s,q,action);
 throw Error('Unknown Gakuen Idolmaster choice');
}
function queueActive(s,q){
 if(!q.followActive)return;
 s.effectQueue.push({op:'gim2OrderedModes',owner:q.player,sourceUid:q.sourceUid,
  then:'active',trait:q.trait,raidMin:q.raidMin});
}
function resolveModes(api,pack,s,q,action){
 if(action.mode==='pick'){
  if(!q.options.includes(action.id))throw Error('Unknown ordered mode');
  if(q.selected.includes(action.id))q.selected=q.selected.filter(id=>id!==action.id);
  else if(q.selected.length<q.max)q.selected.push(action.id);
  else throw Error('Ordered mode selection is full');
  return true;
 }
 if(action.mode!=='confirm')throw Error('Ordered modes need a confirmation');
 const raid=q.selected.includes('raid');
 const active=q.selected.includes('active');
 s.pending=null;
 if(raid){
  const hosts=triggerlessTrait(api,pack,s,s.players[q.player],q.trait);
  if(hosts.length)openHost(s,q.player,{uid:q.sourceUid},
   {op:q.op,trait:q.trait,raidMin:q.raidMin},hosts,active);
 }else if(active)wakeRaidCount(api,pack,s,q.player,{then:'active',sourceUid:q.sourceUid,
  trait:q.trait,raidMin:q.raidMin});
 if(!s.pending)api.continueQueue(pack,s);
 return true;
}
function resolveHost(api,pack,s,q,action){
 const host=fieldCards(plOf(s,q)).find(c=>c.uid===action.uid);
 if(action.mode!=='host'||!host||!q.choices.includes(action.uid)||host.faceDown)
  throw Error('Raid host left the field');
 const choices=plOf(s,q).hand.filter(c=>affordableRaid(api,pack,s,q.player,host,c)).map(c=>c.uid);
 s.pending=null;
 ask(s,{player:q.player,sourceUid:q.sourceUid,op:q.op,mode:'raidCard',
  choices,hostUid:host.uid,trait:q.trait,raidMin:q.raidMin,
  followActive:q.followActive===true,optional:true});
 return true;
}
function resolveRaidCard(api,pack,s,q,action){
 if(action.mode==='skip'){
  s.pending=null;
  queueActive(s,q);
  api.continueQueue(pack,s);
  return true;
 }
 const pl=plOf(s,q);
 const host=fieldCards(pl).find(c=>c.uid===q.hostUid);
 const index=pl.hand.findIndex(c=>c.uid===action.uid);
 const physical=index>=0?pl.hand[index]:null;
 if(action.mode!=='raidCard'||!host||!physical||!q.choices.includes(action.uid)||
  !affordableRaid(api,pack,s,q.player,host,physical))
  throw Error('Hand raid is no longer legal');
 const loc=api.location(s,q.player,host.uid);
 pl.hand.splice(index,1);
 s.pending=null;
 queueActive(s,q);
 api.performRaid(pack,s,q.player,physical,host.uid,loc.line,loc.slot,null,{
  entryCause:'handEffectRaid',entryFrom:'hand',effectSourceUid:q.sourceUid});
 return true;
}
function resolveFresh(api,pack,s,q,action){
 if(action.mode==='skip'){s.pending=null;api.continueQueue(pack,s);return true;}
 const pl=plOf(s,q);
 const physical=pl.hand.find(c=>c.uid===action.uid);
 const d=physical&&api.card(pack,physical);
 if(action.mode!=='fresh'||!physical||!q.choices.includes(action.uid)||
  d.type!=='character'||d.ap!==q.cardAp||!api.cardHasTrait(d,q.trait)||
  !api.handEnergyMet(pack,s,q.player,physical)||nameOnField(api,pack,s,pl,d)||
  !['front','energy'].includes(action.line))
  throw Error('Freshman entry is no longer legal');
 s.pending=null;
 api.effectEnter(pack,s,{owner:q.player,from:'hand',uid:action.uid,line:action.line,
  slot:action.slot,replaceUid:action.replaceUid||undefined,ready:true,sourceUid:q.sourceUid});
 const landed=api.location(s,q.player,action.uid);
 if(landed)landed.c.attackPhaseEndHand={turn:s.turn,stamp:landed.c.fieldEntryStamp};
 if(!s.pending)api.continueQueue(pack,s);
 return true;
}
function resolveWakePay(api,pack,s,q,action){
 if(action.mode==='skip'){s.pending=null;api.continueQueue(pack,s);return true;}
 const pl=plOf(s,q);
 const index=pl.hand.findIndex(c=>c.uid===action.uid);
 if(action.mode!=='wakePay'||index<0||!q.choices.includes(action.uid))
  throw Error('Field wake discard left the hand');
 api.moveOwnedLinear(pack,s,{owner:q.player,from:'hand',to:'outside',index,
  reason:'payment',sourceUid:q.sourceUid});
 const loc=api.location(s,q.player,q.sourceUid);
 s.pending=null;
 if(loc)api.attemptFieldActive(s,q.player,loc.c);
 api.continueQueue(pack,s);
 return true;
}
function resolvePeek(api,pack,s,q,action){
 const pl=plOf(s,q);
 if(action.mode==='outside'){
  if(q.trigger||pl.deck[0]?.uid!==action.uid)throw Error('Triggerless peek changed');
  moveOut(api,pack,s,q,pl.deck,action.uid);
 }
 s.pending=null;api.continueQueue(pack,s);return true;
}
function resolveEnter(api,pack,s,q,action){
 if(!q.choices.includes(action.uid)||!['front','energy'].includes(action.line))
  throw Error('REST entry changed');
 if(q.mode==='front'&&action.line!=='front')throw Error('Re-entry is the front line');
 s.pending=null;
 api.effectEnter(pack,s,{owner:q.player,from:'outside',uid:action.uid,line:action.line,
  slot:action.slot,replaceUid:action.replaceUid||undefined,ready:false,sourceUid:q.sourceUid});
 if(!s.pending)api.continueQueue(pack,s);
 return true;
}
function resolveForkBuff(api,pack,s,q,action){
 const pl=plOf(s,q);
 s.pending=null;
 if(action.mode==='buff'){
  const choices=fieldCards(pl).filter(c=>c.uid!==q.sourceUid&&api.card(pack,c).type==='character'&&
   api.card(pack,c).bp<=q.maxPrintedBp).map(c=>c.uid);
  if(choices.length)ask(s,{player:q.player,sourceUid:q.sourceUid,op:q.op,mode:'buff',
   choices,bp:q.bp,optional:true});
 }else if(action.mode==='event'){
  const choices=pl.outside.filter(c=>api.card(pack,c).type==='event'&&
   api.card(pack,c).trigger!=='special'&&api.card(pack,c).trigger!=='final').map(c=>c.uid);
  if(choices.length)ask(s,{player:q.player,sourceUid:q.sourceUid,op:q.op,mode:'recover',
   choices,optional:true});
 }else throw Error('Discard follow-up needs one printed result');
 if(!s.pending)api.continueQueue(pack,s);
 return true;
}
function resolveGrant(api,pack,s,q,action){
 const target=fieldCards(plOf(s,q)).find(c=>c.uid===action.uid);
 if(!target||!q.choices.includes(action.uid)||target.ready)throw Error('Grant target left');
 api.attemptFieldActive(s,q.player,target);
 if(Number.isInteger(target.fieldEntryStamp))
  target.attackPhaseEndHand={turn:s.turn,stamp:target.fieldEntryStamp};
 const source=api.location(s,q.player,q.sourceUid);
 if(api.bp(pack,s,target)>=q.minBp&&source){
  addBp(s,source.c,q.bp);
  source.c.impactGranted={turn:s.turn,stamp:source.c.fieldEntryStamp,amount:q.impact};
 }
 s.pending=null;api.continueQueue(pack,s);return true;
}
function resolveRestEnergy(api,pack,s,q,action){
 const target=plOf(s,q).front.find(c=>c?.uid===action.uid);
 if(!target||!q.choices.includes(action.uid)||!target.ready)
  throw Error('Rest energy target left');
 api.noteOwnEffectRest(s,q.player,target);
 target.ready=false;
 const source=api.location(s,q.player,q.sourceUid);
 if(source){source.c.buffs??=[];source.c.buffs.push({energy:1,untilTurn:s.turn});}
 s.pending=null;api.continueQueue(pack,s);return true;
}
function resolveNamedActive(api,pack,s,q,action){
 const target=fieldCards(plOf(s,q)).find(c=>c.uid===action.uid);
 if(!target||!q.choices.includes(action.uid))throw Error('Named activate target left');
 api.attemptFieldActive(s,q.player,target);
 s.pending=null;api.continueQueue(pack,s);return true;
}

function resolveArrange(api,pack,s,q,action){
 const pl=s.players[q.player];
 if(action.mode==='skip'){q.took=false;return finishOrOrder(api,pack,s,q);}
 if(action.mode==='take'){
  if(!q.left.includes(action.uid))throw Error('Looked card is not in the window');
  const card=pl.deck.find(c=>c.uid===action.uid);
  if(!card||!takeMatches(api,pack,api.card(pack,card),q))throw Error('Looked card cannot be added');
  const from=pl.deck.findIndex(c=>c.uid===action.uid);
  const physical=pl.deck.splice(from,1)[0];
  pl.hand.push(physical);
  api.publishAdded(pack,s,q.player,physical);
  api.recordMove(pack,s,{physical,owner:q.player,from:'deck',to:'hand',
   reason:'own-effect',sourceUid:q.sourceUid});
  q.left=q.left.filter(uid=>uid!==action.uid);
  q.took=physical;
  return finishOrOrder(api,pack,s,q);
 }
 if(action.mode==='done'){q.rest='outside';finishArrange(api,pack,s,q);return true;}
 if(!q.left.includes(action.uid))throw Error('Looked card is not in the window');
 q.top.push(action.uid);
 q.left=q.left.filter(uid=>uid!==action.uid);
 if(!q.left.length)return finishArrange(api,pack,s,q);
 return true;
}
function finishOrOrder(api,pack,s,q){
 if(!q.left.length)return finishArrange(api,pack,s,q);
 return true;
}
function resolveFork(api,pack,s,q,action){
 const pl=s.players[q.player];
 s.pending=null;
 if(action.mode==='entry'){
  const choices=pl.hand.filter(c=>{
   const d=api.card(pack,c);
   return d.type==='character'&&d.color===q.color&&d.energy<=q.energy&&d.ap===q.ap&&
    !d.trigger&&api.cardHasTrait(d,q.trait);
  }).map(c=>c.uid);
  handRest(s,q.player,q.sourceUid,choices,{color:q.color,energy:q.energy,ap:q.ap,trait:q.trait});
  if(!s.pending)api.continueQueue(pack,s);
  return true;
 }
 if(action.mode==='rest'){
  s.effectQueue.unshift({op:'restOppFrontOne',owner:q.player,sourceUid:q.sourceUid,optional:true});
  api.continueQueue(pack,s);
  return true;
 }
 throw Error('Entry or rest needs one printed result');
}
function resolveWake(api,pack,s,q,action){
 const loc=api.location(s,q.player,q.sourceUid);
 if(!loc||loc.c.fieldEntryStamp!==q.stamp)throw Error('Woken card left');
 s.pending=null;
 if(action.mode==='impact'){
  loc.c.impactGranted={turn:s.turn,stamp:loc.c.fieldEntryStamp,amount:1};
  api.continueQueue(pack,s);return true;
 }
 if(action.mode==='look'){
  s.effectQueue.unshift({op:'gim2Arrange',owner:q.player,sourceUid:q.sourceUid,
   count:2,rest:'outside',take:0});
  api.continueQueue(pack,s);return true;
 }
 throw Error('Wake needs one printed result');
}
function resolveBottom(api,pack,s,q,action){
 const loc=api.location(s,q.player,q.sourceUid);
 if(action.mode!=='bottom'||!loc||loc.c.fieldEntryStamp!==q.stamp)
  throw Error('Attack-end card left the field');
 s.pending=null;
 api.fieldToDeckBottom(pack,s,q.player,q.sourceUid,q.sourceUid);
 api.draw(pack,s,q.player,1,{reason:'own-effect',sourceUid:q.sourceUid});
 if(q.then==='restSkip')s.effectQueue.unshift({op:'restOppFrontOne',owner:q.player,
  sourceUid:q.sourceUid,optional:true,skipNextActive:true});
 else ask(s,{player:q.player,sourceUid:q.sourceUid,op:q.op,mode:'after',
  trait:q.trait,excludeName:q.excludeName,bp:q.bp,optional:true});
 if(!s.pending)api.continueQueue(pack,s);
 return true;
}
function resolveAfter(api,pack,s,q,action){
 const loc=api.location(s,q.player,action.uid);
 if(action.mode!=='move'||!loc||loc.line!=='energy')throw Error('Energy character left');
 const d=api.card(pack,loc.c);
 if(!api.cardHasTrait(d,q.trait)||api.cardHasName(d,q.excludeName,false))
  throw Error('Energy character no longer matches');
 s.pending=null;
 api.effectMoveTo(pack,s,q.player,action.uid,'front',action.slot,action.replaceUid||undefined,q.sourceUid);
 const moved=api.location(s,q.player,action.uid);
 if(moved)addBp(s,moved.c,q.bp);
 if(!s.pending)api.continueQueue(pack,s);
 return true;
}
function resolveRetire(api,pack,s,q,action){
 if(!q.choices.includes(action.uid))throw Error('Retirement target changed');
 s.pending=null;
 api.retire(pack,s,1-q.player,action.uid,{by:'opponent',controller:q.player,sourceUid:q.sourceUid});
 if(!s.pending)api.continueQueue(pack,s);
 return true;
}
function resolveBuff(api,pack,s,q,action){
 const target=fieldCards(plOf(s,q)).find(c=>c.uid===action.uid);
 if(!target||!q.choices.includes(action.uid))throw Error('Buff target left');
 addBp(s,target,q.bp);
 s.pending=null;
 if(q.mode==='buffAp')openAp(s,q.player,q.sourceUid,q.op);
 if(!s.pending)api.continueQueue(pack,s);
 return true;
}
function plOf(s,q){return s.players[q.player];}
function resolveActive(api,pack,s,q,action){
 const target=fieldCards(plOf(s,q)).find(c=>c.uid===action.uid);
 if(!target||!q.choices.includes(action.uid))throw Error('Activate target left');
 const woke=api.attemptFieldActive(s,q.player,target);
 s.pending=null;
 if(woke&&api.cardHasTrait(api.card(pack,target),q.trait))openAp(s,q.player,q.sourceUid,q.op);
 if(!s.pending)api.continueQueue(pack,s);
 return true;
}
function resolveHand(api,pack,s,q,action){
 const pl=plOf(s,q);
 const index=pl.outside.findIndex(c=>c.uid===action.uid);
 if(index<0||!q.choices.includes(action.uid))throw Error('Outside card left');
 const physical=pl.outside.splice(index,1)[0];
 pl.hand.push(physical);
 api.recordMove(pack,s,{physical,owner:q.player,from:'outside',to:'hand',
  reason:'own-effect',sourceUid:q.sourceUid});
 s.pending=null;api.continueQueue(pack,s);return true;
}
function resolveReenter(api,pack,s,q,action){
 const pl=plOf(s,q);
 if(!q.choices.includes(action.uid)||!pl.hand.some(c=>c.uid===action.uid))
  throw Error('Hand card left');
 if(api.card(pack,pl.hand.find(c=>c.uid===action.uid)).trigger)
  throw Error('Trigger card cannot pay this re-entry');
 const index=pl.hand.findIndex(c=>c.uid===action.uid);
 api.moveOwnedLinear(pack,s,{owner:q.player,from:'hand',to:'outside',index,
  reason:'payment',sourceUid:q.sourceUid});
 const self=pl.outside.find(c=>c.uid===q.sourceUid);
 if(!self){s.pending=null;api.continueQueue(pack,s);return true;}
 const dests=api.legalDestinations(pl,'front');
 if(!dests.length){s.pending=null;api.continueQueue(pack,s);return true;}
 ask(s,{player:q.player,sourceUid:q.sourceUid,op:q.op,mode:'front',
  choices:[q.sourceUid],dests:dests.map(d=>({slot:d.slot,replaceUid:d.replaceUid??null})),
  optional:false});
 return true;
}
function resolveDiscard(api,pack,s,q,action){
 const pl=plOf(s,q);
 if(!q.choices.includes(action.uid))throw Error('Discard changed');
 const index=pl.hand.findIndex(c=>c.uid===action.uid);
 if(index<0)throw Error('Discard left the hand');
 api.moveOwnedLinear(pack,s,{owner:q.player,from:'hand',to:'outside',index,
  reason:'payment',sourceUid:q.sourceUid});
 s.pending=null;
 ask(s,{player:q.player,sourceUid:q.sourceUid,op:q.op,mode:'forkBuff',
  bp:q.bp,maxPrintedBp:q.maxPrintedBp,optional:false});
 return true;
}
function resolvePay(api,pack,s,q,action){
 const pl=plOf(s,q);
 const index=pl.hand.findIndex(c=>c.uid===action.uid);
 if(index<0||!q.choices.includes(action.uid))throw Error('Discard left the hand');
 api.moveOwnedLinear(pack,s,{owner:q.player,from:'hand',to:'outside',index,
  reason:'payment',sourceUid:q.sourceUid});
 s.pending=null;
 if(q.thenDraw===1)api.draw(pack,s,q.player,1,{reason:'own-effect',sourceUid:q.sourceUid});
 api.continueQueue(pack,s);return true;
}

export function legalGim2Activations(api,pack,s,player){
 const pl=s.players[player],out=[];
 for(const c of fieldCards(pl)){
  const ability=api.card(pack,c).mainAbility;
  if(!ability||!MAINS.has(ability.op)||api.originalEffectsDisabled(s,c)||
   !api.raidBoxTextLive(pack,c,'main'))continue;
  if(ability.oncePerTurn===true&&used(s,c.uid,ability.op))continue;
  const onFront=pl.front.some(x=>x?.uid===c.uid);
  if(ability.frontOnly===true&&!onFront)continue;
  if(ability.op==='gim2PeekNone'&&pl.deck.length)
   out.push({type:'activate',uid:c.uid,mode:ability.op});
  if(ability.op==='gim2ActivePeek'&&c.ready&&pl.deck.length)
   out.push({type:'activate',uid:c.uid,mode:ability.op});
  if(ability.op==='gim2RestDeploy'&&c.ready)
   out.push({type:'activate',uid:c.uid,mode:ability.op});
  if(ability.op==='gim2GrantReturn'&&matches(api,pack,s,player,c.uid,ability.when))
   out.push({type:'activate',uid:c.uid,mode:ability.op});
  if(ability.op==='gim2RestEnergy'&&c.ready&&pl.front.some(target=>target?.ready&&
   api.card(pack,target).type==='character'))
   out.push({type:'activate',uid:c.uid,mode:ability.op});
  if(ability.op==='gim2RestSelf'&&c.ready)
   out.push({type:'activate',uid:c.uid,mode:ability.op});
  if(ability.op==='gim2EntryActive'&&c.entryTurn===s.turn&&ability.names.every(name=>
   fieldCards(pl).some(target=>api.cardHasName(api.card(pack,target),name,false))))
   out.push({type:'activate',uid:c.uid,mode:ability.op});
  if(ability.op==='gim2FieldFresh'&&c.ready&&pl.energy.some(x=>x?.uid===c.uid)&&
   pl.apCards.filter(ap=>ap.ready).length>=ability.ap)
   out.push({type:'activate',uid:c.uid,mode:ability.op});
  if(ability.op==='gim2OrderedModes'){
   const hosts=triggerlessTrait(api,pack,s,pl,ability.trait);
   if(hosts.length||raidKeywordCount(api,pack,pl,ability.trait)>=ability.raidMin)
    out.push({type:'activate',uid:c.uid,mode:ability.op});
  }
  if(ability.op==='gim2Recover'&&pl.outside.some(card=>{
   const d=api.card(pack,card);
   return d.color===ability.color&&d.energy<=ability.energy&&!d.trigger&&
    api.cardHasTrait(d,ability.trait);
  }))out.push({type:'activate',uid:c.uid,mode:ability.op});
 }
 return out;
}
export function activateGim2(api,pack,s,action){
 if(action?.type!=='activate'||!MAINS.has(action.mode))return false;
 const owner=s.active,pl=s.players[owner];
 const selected=fieldCards(pl).find(c=>c.uid===action.uid);
 const ability=selected&&api.card(pack,selected).mainAbility;
 if(!selected||ability?.op!==action.mode)throw Error('Gakuen Idolmaster main is not live');
 if(api.originalEffectsDisabled(s,selected)||!api.raidBoxTextLive(pack,selected,'main'))
  throw Error('Gakuen Idolmaster main is not live');
 if(ability.oncePerTurn===true&&used(s,selected.uid,ability.op))
  throw Error('Gakuen Idolmaster main was already used');
 const onFront=pl.front.some(c=>c?.uid===selected.uid);
 if(ability.frontOnly===true&&!onFront)throw Error('Front main left the front');
 spend(s,selected.uid,ability.op);
 if(ability.op==='gim2PeekNone'){
  const top=pl.deck[0];
  if(!top)throw Error('Peek needs a deck card');
  ask(s,{player:owner,sourceUid:selected.uid,op:ability.op,mode:'peek',
   choices:[top.uid],trigger:api.card(pack,top).trigger||null,optional:true});
  return true;
 }
 if(ability.op==='gim2ActivePeek'){
  if(!selected.ready)throw Error('Peek needs an active character');
  s.effectQueue.unshift({op:'peekTopOrOutside',owner,sourceUid:selected.uid});
  api.continueQueue(pack,s);return true;
 }
 if(ability.op==='gim2RestDeploy'){
  if(!selected.ready)throw Error('Rest main needs an active character');
  api.noteOwnEffectRest(s,owner,selected);
  selected.ready=false;
  api.retire(pack,s,owner,selected.uid,{by:'self',controller:owner,sourceUid:selected.uid});
  const choices=pl.outside.filter(c=>{
   const d=api.card(pack,c);
   return c.uid!==selected.uid&&d.type==='character'&&d.color===ability.color&&
    d.energy<=ability.energy&&api.cardHasTrait(d,ability.trait)&&
    !api.cardHasName(d,ability.excludeName,false);
  }).map(c=>c.uid);
  if(choices.length)ask(s,{player:owner,sourceUid:selected.uid,op:ability.op,mode:'deploy',
   choices,optional:true});
  else if(!s.pending)api.continueQueue(pack,s);
  return true;
 }
 if(ability.op==='gim2GrantReturn'){
  const choices=fieldCards(pl).filter(c=>!c.ready&&api.cardHasTrait(api.card(pack,c),ability.trait)&&
   !api.cardHasName(api.card(pack,c),ability.excludeName,api.originalEffectsDisabled(s,c)))
   .map(c=>c.uid);
  if(!choices.length)return true;
  ask(s,{player:owner,sourceUid:selected.uid,op:ability.op,mode:'grant',
   choices,bp:ability.bp,impact:ability.impact,minBp:ability.minBp,optional:false});
  return true;
 }
 if(ability.op==='gim2RestEnergy'){
  const choices=pl.front.filter(c=>c?.ready&&api.card(pack,c).type==='character').map(c=>c.uid);
  if(!choices.length)throw Error('Rest energy needs an active front character');
  ask(s,{player:owner,sourceUid:selected.uid,op:ability.op,mode:'restEnergy',
   choices,optional:false});
  return true;
 }
 if(ability.op==='gim2RestSelf'){
  if(!selected.ready)throw Error('Self rest needs an active character');
  api.noteOwnEffectRest(s,owner,selected);
  selected.ready=false;
  api.continueQueue(pack,s);return true;
 }
 if(ability.op==='gim2Recover'){
  const choices=pl.outside.filter(card=>{
   const d=api.card(pack,card);
   return d.color===ability.color&&d.energy<=ability.energy&&!d.trigger&&
    api.cardHasTrait(d,ability.trait);
  }).map(card=>card.uid);
  if(!choices.length)throw Error('Recovery target left');
  ask(s,{player:owner,sourceUid:selected.uid,op:ability.op,mode:'recover',choices,optional:true});
  return true;
 }
 if(ability.op==='gim2FieldFresh'){
  if(!selected.ready||!pl.energy.some(c=>c?.uid===selected.uid))
   throw Error('Field entry needs an active field');
  if(pl.apCards.filter(c=>c.ready).length<ability.ap)
   throw Error('Field entry needs an action point');
  api.spendAp(pl,ability.ap);
  api.noteOwnEffectRest(s,owner,selected);
  selected.ready=false;
  api.draw(pack,s,owner,1,{reason:'own-effect',sourceUid:selected.uid});
  openFieldFresh(api,pack,s,owner,selected.uid,ability);
  if(!s.pending)api.continueQueue(pack,s);
  return true;
 }
 if(ability.op==='gim2OrderedModes'){
  const hosts=triggerlessTrait(api,pack,s,pl,ability.trait);
  const options=[];
  if(hosts.length)options.push('raid');
  options.push('active');
  ask(s,{player:owner,sourceUid:selected.uid,op:ability.op,mode:'modes',
   options,selected:[],max:ability.max,trait:ability.trait,raidMin:ability.raidMin});
  return true;
 }
 if(ability.op==='gim2EntryActive'){
  if(selected.entryTurn!==s.turn)throw Error('Entry main is only on the entry turn');
  const choices=fieldCards(pl).filter(c=>ability.names.some(name=>
   api.cardHasName(api.card(pack,c),name,api.originalEffectsDisabled(s,c)))&&
   !!(api.card(pack,c).mainAbility||(api.card(pack,c).printedMains||[]).length))
   .map(c=>c.uid);
  if(!choices.length)return true;
  ask(s,{player:owner,sourceUid:selected.uid,op:ability.op,mode:'active',choices,optional:false});
  return true;
 }
 return false;
}

export function noteGim2Enter(api,pack,s,owner,entered){
 const jobs=[];
 for(const watcher of fieldCards(s.players[owner])){
  if(watcher.uid===entered.uid)continue;
  const rule=api.card(pack,watcher).namedLineEnterShift;
  if(!rule||api.originalEffectsDisabled(s,watcher))continue;
  if(used(s,watcher.uid,rule.op))continue;
  const enteredDef=api.card(pack,entered);
  if(!api.cardHasName(enteredDef,rule.name,api.originalEffectsDisabled(s,entered)))continue;
  const watchLine=s.players[owner].front.some(c=>c?.uid===watcher.uid)?'front':'energy';
  const enteredLine=s.players[owner].front.some(c=>c?.uid===entered.uid)?'front':'energy';
  if(watchLine===enteredLine)continue;
  spend(s,watcher.uid,rule.op);
  jobs.push({op:rule.op,owner,sourceUid:watcher.uid});
 }
 return jobs;
}
export function noteGim2Leave(api,pack,s,owner,physical){
 const by=s.csmRetireCause?.by??null;
 const printed=api.card(pack,physical);
 if(by!=='battle'&&by!=='rule'&&printed.effectLeaveRestDeploy)
  s.effectQueue.unshift({...printed.effectLeaveRestDeploy,owner,sourceUid:physical.uid});
 if(by==='battle'&&printed.battleLeaveRecover)
  s.effectQueue.unshift({...printed.battleLeaveRecover,owner,sourceUid:physical.uid,by:'battle'});
}
export function noteGim2AttackEnd(api,pack,s,attacker){
 const owner=s.active;
 const rule=api.card(pack,attacker).attackEndBottom;
 if(!rule||api.originalEffectsDisabled(s,attacker))return;
 if(!api.raidBoxTextLive(pack,attacker,'attackEndBottom'))return;
 s.effectQueue.push({...rule,owner,sourceUid:attacker.uid});
}
export function noteGim2Unblocked(api,pack,s,attacker){
 const owner=s.active,jobs=[];
 for(const watcher of s.players[owner].front.filter(Boolean)){
  const rule=api.card(pack,watcher).watchUnblocked;
  if(!rule||api.originalEffectsDisabled(s,watcher)||used(s,watcher.uid,rule.op))continue;
  if(!api.cardHasName(api.card(pack,attacker),rule.name,api.originalEffectsDisabled(s,attacker)))continue;
  spend(s,watcher.uid,rule.op);
  addBp(s,watcher,rule.bp);
 }
 return jobs;
}
export function noteGim2Win(api,pack,s,attacker){
 const owner=s.active;
 for(const watcher of s.players[owner].front.filter(Boolean)){
  const rule=api.card(pack,watcher).watchWinDraw;
  if(!rule||api.originalEffectsDisabled(s,watcher)||used(s,watcher.uid,rule.op))continue;
  if(!api.cardHasName(api.card(pack,attacker),rule.name,api.originalEffectsDisabled(s,attacker)))continue;
  if(!s.players[owner].deck.length)continue;
  spend(s,watcher.uid,rule.op);
  s.effectQueue.push({op:'optionalDrawOne',owner,sourceUid:watcher.uid});
 }
}
export function gim2BlocksBounce(api,pack,s,owner,physical,reason){
 const rule=api.card(pack,physical).bounceImmuneWhen;
 if(!rule||api.originalEffectsDisabled(s,physical))return false;
 if(reason!=='own-effect'&&reason!=='opponent-effect')return false;
 return matches(api,pack,s,owner,physical.uid,rule.when);
}

function fieldOf(rule){
 return rule&&typeof rule==='object'&&!Array.isArray(rule);
}
export function validateGim2Card(card){
 const shift=card.namedLineEnterShift??null;
 if(shift!==null&&(!fieldOf(shift)||shift.op!=='gim2LineShift'||shift.oncePerTurn!==true||
  !text(shift.name)||keys(shift,'op','oncePerTurn','name')===false))
  throw Error(card.id+' invalid named line shift');
 const leave=card.effectLeaveRestDeploy??null;
 if(leave!==null&&(!fieldOf(leave)||leave.op!=='gim2LeaveDeploy'||leave.color!=='yellow'||
  !text(leave.name)||leave.maxEnergy!==3||leave.ap!==1||
  keys(leave,'op','color','name','maxEnergy','ap')===false))
  throw Error(card.id+' invalid effect leave deploy');
 const end=card.attackEndBottom??null;
 if(end!==null){
  const rest=end.then==='restSkip'&&keys(end,'op','then');
  const move=end.then==='moveTrait'&&end.trait==='1年生'&&text(end.excludeName)&&
   end.bp===2000&&keys(end,'op','then','trait','excludeName','bp');
  if(end.op!=='gim2AttackBottom'||!(rest||move))
   throw Error(card.id+' invalid attack-end bottom');
 }
 const battle=card.battleLeaveRecover??null;
 if(battle!==null&&(battle.op!=='gim2BattleRecover'||battle.maxPrintedBp!==2500||
  !text(battle.name)||keys(battle,'op','maxPrintedBp','name')===false))
  throw Error(card.id+' invalid battle leave recovery');
 const immune=card.bounceImmuneWhen??null;
 if(immune!==null&&(!whenOk(immune.when)||keys(immune,'when')===false))
  throw Error(card.id+' invalid bounce immunity');
 for(const [key,op] of [['watchUnblocked','gim2WatchBlock'],['watchWinDraw','gim2WatchWin']]){
  const rule=card[key]??null;
  if(rule===null)continue;
  const bpOk=key==='watchWinDraw'||rule.bp===1000;
  if(rule.op!==op||rule.line!=='front'||rule.oncePerTurn!==true||!text(rule.name)||!bpOk)
   throw Error(card.id+' invalid watched attack');
 }
 const wake=card.effectWakeChoose??null;
 if(wake!==null&&(wake.op!=='gim2EffectWake'||keys(wake,'op')===false))
  throw Error(card.id+' invalid effect wake');
}

export function gim2Look(q){
 if(q?.kind!=='effect-gim-finish')return null;
 if(q.mode==='arrange'&&Array.isArray(q.uids))return q.uids;
 if(q.mode==='peek'&&Array.isArray(q.choices))return q.choices;
 return null;
}
