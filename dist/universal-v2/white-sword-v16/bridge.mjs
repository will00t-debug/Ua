// The registered decks in this solo matchup are both public. Substitute every
// unseen card from those counts before the worker boundary, including LIFE.
import {actorObservation,visibleUidSet,ownRemainderIds,applyHiddenIds} from '../ai-v3/observation.mjs';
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

export function buildV16Request(packs,state,{requestId,stateVersion,steps,history=[]}){
 if(state?.status!=='playing'||(state.pending?.player??state.active)!==1)return null;
 const visible=visibleUidSet(packs,state,1);
 const copy=structuredClone(state);
 copy.rng=1;
 const replacements=[0,1].map(i=>ownRemainderIds(packs,copy,i,visible));
 if(!applyHiddenIds(copy,visible,replacements))return null;
 // Use the exact public catalogue of the running page. The official pack and
 // the standalone BLEACH port have different rule version stamps.
 const pack=Array.isArray(packs)?packs[1]:packs;
 return {sealed:true,actor:1,policy:WHITE_SWORD_V16_POLICY,requestId,stateVersion,
  pack,state:copy,history:history.slice(-8),steps};
}
