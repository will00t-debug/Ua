import {WHITE_SWORD_V16_POLICY} from './bridge.mjs';
import {chooseV16} from './index.mjs';

export function handleV16Request(message){
 const {requestId,stateVersion,actor,pack,state,steps,history}=message||{};
 const response={requestId,stateVersion,actor,policy:WHITE_SWORD_V16_POLICY,action:null};
 if(message?.sealed!==true||message.policy!==WHITE_SWORD_V16_POLICY||
    pack?.id!=='bleach'||actor!==1||state?.status!=='playing'||(state.pending?.player??state.active)!==1||
    !Array.isArray(history)||history.length>8||!history.every(row=>row?.public===true))
  return {...response,error:'invalid-v16-request'};
 try{
  const action=chooseV16({pack,state,first:state.first,steps,history});
  return {...response,action,error:null};
 }catch{return {...response,error:'v16-action-failed'};}
}
if(typeof self!=='undefined'&&typeof document==='undefined'){
 self.onmessage=event=>self.postMessage(handleV16Request(event.data));
}
