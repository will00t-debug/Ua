// The mirror uses the two public starter lists. In other matchups replace
// the player's unknown cards AND their original deck list before posting.
import {beliefWorld} from '../ai-v3/belief.mjs';
import {isDesignatedWhiteSword} from '../solo-battle-session.mjs?ws=97';
import {actorObservation,visibleUidSet,ownRemainderIds,applyHiddenIds,hiddenSlots} from '../ai-v3/observation.mjs';
export const WHITE_SWORD_V16_POLICY='white-sword-v16';

// Keep only the last eight public action features used during training. Do not
// forward replay objects, live card identifiers or a player's hidden choices.
export function appendV16History(packs,after,actor,action,history=[]){
 const seat=1-actor;
 const view=actorObservation(packs,after,seat);
 const visible=new Map();
 function add(card){
  if(!card)return;
  if(card.uid&&(card.cardId||card.faceDown))visible.set(card.uid,card.cardId||'');
  for(const key of ['raidLayers','underLayers','stack','under'])
   for(const layer of card[key]||[])add(layer);
 }
 for(const c of view.visible.players[seat].hand||[])add(c);
 for(const p of view.visible.players)
  for(const k of ['front','energy','outside','removed','faceUpLife','publicLife'])
   for(const c of p[k]||[])add(c);
 for(const c of view.private?.inspected||[])add(c);
 const id=visible.get(action.uid)??visible.get(action.baseUid)??'';
 return [...history.slice(-7),{actor,type:action.type||'',mode:action.mode||'',
  line:['front','energy'].includes(action.line)?action.line:'',
  slot:Number.isInteger(action.slot)?action.slot:null,
  cardId:/[01]-\d+/.test(id)?'':id,public:true}];
}

// No observations, card identities or game ids belong in policy memory.
export function guardMemory(value,turn){
 const result={};
 for(const k of ['attack','placement','optional'])
  if(Number.isSafeInteger(value?.[k])&&value[k]>0&&value[k]<=turn)result[k]=value[k];
 for(const k of ['cover','released'])if(value?.[k]===true)result[k]=true;
 return result;
}

// The reducer numbers physical cards before shuffling. Assign slot-based
// aliases so the worker cannot recover hidden identities from those numbers.
// The reverse lookup stays on the page and never enters the posted message.
const originalIds=new WeakMap();
function substitute(value,ids){
 if(typeof value==='string')return ids.get(value)??value;
 if(!value||typeof value!=='object')return value;
 for(const key of Object.keys(value)){
  const mapped=ids.get(key)??key;
  value[mapped]=substitute(value[key],ids);
  if(mapped!==key)delete value[key];
 }
 return value;
}
function seal(request,visible){
 const aliases=new Map();
 for(const player of request.state.players){
  for(const card of hiddenSlots(player,visible)){
   if(!aliases.has(card.uid))aliases.set(card.uid,card.uid[0]+'-'+(100+aliases.size));
  }
 }
 substitute(request.state,aliases);
 originalIds.set(request,new Map([...aliases].map(([real,alias])=>[alias,real])));
 return request;
}
export function resolveSwordAction(request,action){
 const ids=originalIds.get(request);
 return ids&&action?substitute(structuredClone(action),ids):action;
}

export function buildV16Request(packs,state,{requestId,stateVersion,steps,history=[],memory,actionsInPhase=0}){
 if(state?.status!=='playing'||(state.pending?.player??state.active)!==1)return null;
 const pair=Array.isArray(packs)?packs:[packs,packs];
 if(!isDesignatedWhiteSword(pair[1]?.id,state.initialCounts?.[1]))return null;
 const flags=guardMemory(memory,state.turn);
 if(!isDesignatedWhiteSword(pair[0]?.id,state.initialCounts?.[0])){
  const world=beliefWorld(pair,state,1,1,0);
  if(!world)return null;
  return seal({sealed:true,actor:1,policy:WHITE_SWORD_V16_POLICY,requestId,stateVersion,
   pack:pair,state:world.state,history:[],steps,cross:true,memory:flags,actionsInPhase},world.visible);
 }
 const visible=visibleUidSet(packs,state,1);
 const copy=structuredClone(state);
 copy.rng=1;
 const replacements=[0,1].map(i=>ownRemainderIds(packs,copy,i,visible));
 if(!applyHiddenIds(copy,visible,replacements))return null;
 // Use the exact public catalogue of the running page. The official pack and
 // the standalone BLEACH port have different rule version stamps.
 const pack=Array.isArray(packs)?packs[1]:packs;
 return seal({sealed:true,actor:1,policy:WHITE_SWORD_V16_POLICY,requestId,stateVersion,
  pack,state:copy,history:history.slice(-8),steps,memory:flags},visible);
}
