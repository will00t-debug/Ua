import {WHITE_SWORD_V16_POLICY,guardMemory} from './bridge.mjs?ws=97';
import {chooseV16,resetV16} from './index.mjs';
import {planTurn} from './plan.mjs';
import {refine} from './guard.mjs';
import {chooseProgressSafeAiAction} from '../ai-driver-safety.mjs';
import {isDesignatedWhiteSword} from '../solo-battle-session.mjs?ws=97';

export function handleV16Request(message){
 const {requestId,stateVersion,actor,pack,state,steps,history}=message||{};
 const response={requestId,stateVersion,actor,policy:WHITE_SWORD_V16_POLICY,action:null};
 const cross=message?.cross===true;
 const home=cross?pack?.[1]:pack;
 if(message?.sealed!==true||message.policy!==WHITE_SWORD_V16_POLICY||
    !isDesignatedWhiteSword(home?.id,state?.initialCounts?.[1])||
    (cross&&(!Array.isArray(pack)||pack.length!==2||!pack[0]?.cards))||
    actor!==1||state?.status!=='playing'||(state.pending?.player??state.active)!==1||
    !Array.isArray(history)||history.length>8||!history.every(row=>row?.public===true))
  return {...response,error:'invalid-v16-request'};
 try{
  if(cross)resetV16();
  const hard=cross?chooseProgressSafeAiAction(pack,state,{
   difficulty:'hard',actionsInPhase:message.actionsInPhase
  }):null;
  const base=cross?hard.action:chooseV16({pack,state,first:state.first,steps,history});
  const memory=guardMemory(message.memory,state.turn);
  let changed=refine(pack,state,base,1,memory);
  let fallback=hard?.reason??null;
  if(message.legacy697!==true&&state.phase==='main'&&!state.pending&&state.active===1){
   try{
    changed=planTurn(pack,state,changed?.action??base,1,changed?.memory??memory)??changed;
   }catch{
    fallback='turn-planning-error';
   }
  }
  if(changed)resetV16();
  return {...response,action:changed?.action??base,error:null,fallback,memory:changed?.memory??memory,
   strategy:cross?'white-sword-guard-cross':'white-sword-guard-mirror'};
 }catch{
  resetV16();
  return {...response,error:'v16-action-failed'};
 }
}
if(typeof self!=='undefined'&&typeof document==='undefined'){
 self.onmessage=event=>self.postMessage(handleV16Request(event.data));
}
