// Replay of the saved acceptance fault. It does not play a new match.
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import {getDeck} from '../../dist/universal-v2/white-sword-ai/deck.mjs';
import {matchRules,newComparedMatch} from '../../dist/universal-v2/ai-v3/opening.mjs';
import {dispatchUniversalAction,legalUniversalActions} from '../../dist/universal-v2/engine.mjs';
import {ORDER_CAP,legalActionMap,encodeObservation} from './encode.mjs';
import {assertOrderLists,encodePosition,schema} from './entity.mjs';

const DECK=getDeck('white-sword');
const FAULT='training/gym-maskable/runs/phase2-c1-v2-accept/fault-position.json';

export function loadFault(){
 return JSON.parse(fs.readFileSync(FAULT,'utf8'));
}

export function replayFault(){
 const fault=loadFault();
 const before=structuredClone(fault.debug.before);
 const action=fault.debug.action;
 const after=dispatchUniversalAction(DECK.pack,before,action);
 const legal=legalUniversalActions(DECK.pack,after);
 const selected=action.uid?1:(Array.isArray(action.uids)?action.uids.length:0);
 return {
  fault,before,after,action,legal,selected,
  pendingKind:after.pending?.kind??null,
  entries:Array.isArray(after.pending?.entries)?after.pending.entries.length:0,
  choices:Array.isArray(after.pending?.choices)?after.pending.choices.length:0,
  alreadySelected:Array.isArray(after.pending?.selected)?after.pending.selected.length:0
 };
}

function hashed(state,actor,first){
 const mapped=legalActionMap(DECK.pack,state,3);
 const encoded=encodePosition(DECK.pack,state,actor,[],first,mapped,3);
 const obs=Buffer.from(encoded.observation.buffer,encoded.observation.byteOffset,encoded.observation.byteLength);
 const indices=[...mapped.byIndex.keys()].sort((left,right)=>left-right);
 const sha=value=>createHash('sha256').update(value).digest('hex');
 return {
  observation:encoded.observation,
  rows:encoded.rows,
  records:encoded.records,
  indices,
  obsSha:sha(obs),
  maskSha:sha(Buffer.from(JSON.stringify(indices))),
  orderChoices:encoded.records.filter(row=>row.role==='orderChoice').length
 };
}

export function representableCases(){
 const played=replayFault();
 const boundary=structuredClone(played.after);
 boundary.pending={...boundary.pending,choices:boundary.pending.choices.slice(0,ORDER_CAP)};
 const opening=newComparedMatch(
  [DECK.pack,DECK.pack],[DECK.counts,DECK.counts],561104,0,matchRules('official')
 );
 const actor=opening.pending?.player??opening.active;
 return [
  {name:'before',...hashed(played.before,1,played.before.first)},
  {name:'boundary8',...hashed(boundary,1,played.before.first)},
  {name:'opening',...hashed(opening,actor,0)}
 ];
}

export function encodeNine(){
 const played=replayFault();
 const encoded=hashed(played.after,1,played.before.first);
 const flat=encodeObservation(DECK.pack,played.after,1,[],played.before.first);
 return {...played,...encoded,flatDim:flat.length};
}

export function stillCapped(kind){
 const nine=['a','b','c','d','e','f','g','h','i'];
 const pending=kind==='entries'
  ?{kind:'effect-move-order',entries:nine.map(key=>({key}))}
  :{kind,choices:nine};
 try{
  assertOrderLists(pending);
 }catch(error){
  return error.message;
 }
 return null;
}

export function schemaShape(){
 const view=schema(3);
 return {version:view.version,obsDim:view.obsDim,actionDim:view.actionDim,selectCap:view.selectCap};
}

if(process.argv.includes('--dump')){
 const rows=representableCases().map(row=>{
  const obs=Buffer.from(row.observation.buffer,row.observation.byteOffset,row.observation.byteLength);
  return {name:row.name,obs:obs.toString('base64'),indices:row.indices};
 });
 process.stdout.write(JSON.stringify(rows));
}
