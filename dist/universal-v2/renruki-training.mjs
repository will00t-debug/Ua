import {DESIGNATED_BLEACH_DECKS} from './bleach-designated-decks.mjs';
import {DECIDED_ENDINGS,DECISION_FORMAT,classifyDecision} from './coach-format.mjs';

const aiVersion='white-sword-r113';
const entries=DESIGNATED_BLEACH_DECKS.find(d=>d.key==='renruki'&&d.color==='purple').entries;
function matchesDeck(deck){
 return deck?.title==='bleach'&&deck.counts&&Object.keys(deck.counts).length===entries.length&&
  entries.every(({cardId,copies})=>deck.counts[cardId]===copies);
}
function check(ok){if(!ok)throw Error('不完整的對局');}
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const numberFields='lifeCount deckCount handCount apReady apTotal energyTotal';
const cardFields='cardId ready bp produces baseProduces raidDepth currentRequiredEnergy index owner trigger damage impact inPlay faceUp faceDown checking color kind turn';
const actionFields='type mode line slot from index place value zone count player color position target amount step';
const uidFields=new Set(['uid','baseUid','replaceUid','targetUid','retireUid','discardUid','recoverUid','restUid','sourceUid','attackerUid','blockerUid']);
const ownPrints=new Set(entries.map(e=>e.cardId));
// Select scalar game fields only. Physical UIDs encode pre-shuffle positions,
// so project references onto per-game aliases in order of first observation.
function projection(){
 const ids=new Map(),knownOwn=new Map(),actionKeys=new Map();
 function alias(uid){
  if(uid==null)return null;
  if(!ids.has(uid))ids.set(uid,'c'+ids.size);
  return ids.get(uid);
 }
 function pick(x,keys){
  const out={};
  for(const k of keys.split(' ')){
   const value=x?.[k];
   if(typeof value==='number'||typeof value==='boolean'||(typeof value==='string'&&/^[a-zA-Z0-9_.-]{1,80}$/.test(value)))out[k]=value;
  }
  return out;
 }
 function card(c,own=false){
  if(!c)return null;
  const out=pick(c,cardFields);
  if(c.uid!=null){
   out.uid=alias(c.uid);
   if(own&&/^0-\d+$/.test(c.uid)&&ownPrints.has(out.cardId)){
    const previous=knownOwn.get(out.uid);
    check(!previous||previous===out.cardId);
    knownOwn.set(out.uid,out.cardId);
   }
  }
  if(Array.isArray(c.restrictions))out.restrictions=c.restrictions.map(r=>({
   ...pick(r,'kind'),until:r.until?pick(r.until,'player phase edge ownTurn'):null
  }));
  for(const k of ['raidLayers','underLayers','stack','under'])if(Array.isArray(c[k]))out[k]=c[k].map(layer=>card(layer,own));
  return out;
 }
 function player(p,i){
  const out=pick(p,numberFields);
  out.hand=i===0?p.hand.map(c=>card(c,true)):null;
  for(const k of ['front','energy','outside','removed','publicLife','faceUpLife','apCards'])out[k]=(p[k]||[]).map(c=>card(c,i===0));
  out.energyByColor=pick(p.energyByColor,'blue green purple red yellow white');
  return out;
 }
 function action(a){
  const out=pick(a,actionFields);
  for(const k of Object.keys(a)){
   if(uidFields.has(k))out[k]=alias(a[k]);
   if(k==='key'&&typeof a.key==='string'){
    // Effect order keys may contain physical card numbers.
    if(!actionKeys.has(a.key))actionKeys.set(a.key,'e'+actionKeys.size);
    out.key=actionKeys.get(a.key);
   }
   if(k==='indices'&&a.type==='chooseAttackLife'){
    check(Array.isArray(a.indices)&&a.indices.length>0&&a.indices.every((n,i)=>
     Number.isInteger(n)&&n>=0&&n<7&&(!i||n>a.indices[i-1])));
    out.indices=a.indices.slice();
   }
   if(k==='uids')out.uids=a.uids.map(alias);
  }
  // Do not silently collapse distinct choices by dropping unsupported fields.
  check(Object.keys(out).length===Object.keys(a).length&&out.type);
  return out;
 }
 function observe({visible:v,private:priv}){
  const visible=pick(v,'turn phase active actor');
  visible.players=v.players.map(player);
  visible.pending=v.pending?pick(v.pending,'kind player defender count'):null;
  visible.battle=card(v.battle,v.battle?.owner===0);
  for(const k of ['openTriggers','publicReveals','attackLifeReveals'])visible[k]=(v[k]||[]).map(c=>card(c,c?.owner===0));
  return {visible,private:priv?{...pick(priv,'kind step'),inspected:(priv.inspected||[]).map(c=>card(c,true))}:null};
 }
 // The server keeps only the actions for ordering a previously inspected
 // window. Resolve those choices in a single forward pass, never from a
 // future draw, an opponent's card, a hidden zone, or a debug replay.
 function completeOrder(observation,legal){
  if(observation.visible.pending?.kind!=='effect-top-order'&&!legal.some(a=>a.type==='chooseTopOrder'))return true;
  const ids=[...new Set(legal.map(a=>a.uid))];
  const inspected=ids.filter(uid=>knownOwn.has(uid)).map(uid=>({uid,cardId:knownOwn.get(uid)}));
  observation.private={kind:'effect-top-order',inspected};
  return inspected.length===ids.length;
 }
 return {observe,action,completeOrder};
}
// Some engine builds list the same oncePay activation twice. Collapse
// only that byte-identical source action, before UID projection.
function normalizedActions(s){
 const unique=[],seen=new Map();
 for(const a of s.legal){
  const key=JSON.stringify(a);
  if(seen.has(key)){
   check(a.type==='activate'&&a.mode==='oncePay'&&typeof a.uid==='string'&&Object.keys(a).length===3);
   continue;
  }
  seen.set(key,unique.length);
  unique.push(a);
 }
 return {unique,choiceIndex:seen.get(JSON.stringify(s.choice))};
}
function projectGame(m,anonymousId){
 const {label,steps,matchId}=m;
 check(m.anonymousId===anonymousId&&m.engine==='universal-v2'&&m.aiVersion===aiVersion&&matchesDeck(m.deck));
 check(label?.completed===true&&label.unfinished===false&&[0,1].includes(label.winner)&&DECIDED_ENDINGS.includes(label.endReason));
 check(Array.isArray(steps)&&steps.length>1&&steps[0].choice.type==='openingMulligan');
 const first=steps[0].observation.visible.active;
 check([0,1].includes(first)&&steps[0].replayIndex===first&&steps[0].turn===0&&
  ['keep','redraw'].includes(steps[0].choice.mode));
 const {observe,action,completeOrder}=projection();
 const rows=steps.map((s,i)=>{
  const prev=steps[i-1],v=s.observation.visible,key=matchId+':'+i+':human';
  check(s.format===DECISION_FORMAT&&s.source==='human'&&s.actor==='human'&&s.seat===0&&s.channel==='solo'&&
   s.anonymousId===anonymousId&&s.aiVersion===aiVersion&&s.matchId===matchId&&matchesDeck(s.deck)&&
   s.engine===m.engine&&s.engineVersion===m.engineVersion&&same(s.pool,m.pool));
  check(s.step===i&&s.clientKey===key&&s.chain.matchId===matchId&&s.chain.clientKey===key&&
   s.chain.step===i&&s.chain.previousStep===(i?i-1:null)&&Number.isInteger(s.replayIndex));
  if(prev)check(s.previous.step===i-1&&s.previous.type===prev.choice.type&&s.previous.replayIndex===prev.replayIndex&&
   (!s.previous.clientKey||s.previous.clientKey===prev.clientKey)&&s.replayIndex>prev.replayIndex&&
   s.turn>=prev.turn&&s.turn>0&&s.choice.type!=='openingMulligan');
  else check(s.previous===null);
  check(v.status==='playing'&&v.actor===0&&v.turn===s.turn&&v.phase===s.phase&&v.players.length===2&&
   Array.isArray(v.players[0].hand)&&v.players[1].hand===null);
  check(Array.isArray(s.legal)&&s.legal.length&&s.forced===(s.legal.length===1)&&Number.isInteger(s.choiceIndex)&&
   same(s.legal[s.choiceIndex],s.choice)&&s.decisionClass===classifyDecision(s.choice));
  const {unique,choiceIndex}=normalizedActions(s);
  const observation=observe(s.observation),legal=unique.map(action);
  check(new Set(legal.map(a=>JSON.stringify(a))).size===legal.length);
  const forced=legal.length===1;
  let skipReason=null;
  if(!completeOrder(observation,legal))skipReason='unknown-order-card';
  if((v.pending?.kind==='private-top-choice'||s.choice.type==='chooseTopCard')&&
     !observation.private?.inspected?.some(c=>c?.cardId))skipReason='unknown-top-card';
  return {step:i,replayIndex:s.replayIndex,observation,legal,choiceIndex,choice:legal[choiceIndex],
   forced,decisionClass:s.decisionClass,trainable:!skipReason&&!forced,
   ...(skipReason?{skipReason}:{})};
 });
 return {first,mulligan:rows[0].choice.mode,label:{winner:label.winner,endReason:label.endReason},steps:rows};
}

// Only called with the authenticated /api/coach/export response. No replay
// or demonstration payload is consulted. Keep outcomes outside observations.
export function exportRenrukiTraining(data){
 check(data?.format==='ua-v2-coach-export-v1'&&typeof data.anonymousId==='string'&&data.anonymousId&&Array.isArray(data.matches));
 const ids=new Map(),matches=[];
 for(const m of data.matches)ids.set(m?.matchId,(ids.get(m?.matchId)||0)+1);
 for(const m of data.matches){
  if(!m?.matchId||ids.get(m.matchId)!==1)continue;
  try{matches.push(projectGame(m,data.anonymousId));}catch{/* Skip the entire game on any broken link. */}
 }
 const decisions=matches.reduce((n,m)=>n+m.steps.filter(s=>s.trainable).length,0);
 return {format:'ua-v2-renruki-training-v1',aiVersion,seat:0,deck:'renruki',
  counts:Object.fromEntries(entries.map(e=>[e.cardId,e.copies])),summary:{games:matches.length,decisions},matches};
}
