// Replay of the saved acceptance fault. It does not play a new match.
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {getDeck} from '../../dist/universal-v2/white-sword-ai/deck.mjs';
import {matchRules,newComparedMatch} from '../../dist/universal-v2/ai-v3/opening.mjs';
import {dispatchUniversalAction,legalUniversalActions} from '../../dist/universal-v2/engine.mjs';
import {ORDER_CAP,legalActionMap,encodeObservation} from './encode.mjs';
import {assertOrderLists,encodePosition,schema} from './entity.mjs';

const DECK=getDeck('white-sword');
const FAULT='training/gym-maskable/runs/phase2-c1-v2-accept/fault-position.json';
const HERE=path.dirname(fileURLToPath(import.meta.url));
const PREREPAIR='87a415b401e38279aa46dfd0fe79eac199c83cbf';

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

function sha(value){
 return createHash('sha256').update(value).digest('hex');
}

function packed(encoded,mapped){
 const obs=Buffer.from(encoded.observation.buffer,encoded.observation.byteOffset,encoded.observation.byteLength);
 const indices=[...mapped.byIndex.keys()].sort((left,right)=>left-right);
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

function hashed(state,actor,first){
 const mapped=legalActionMap(DECK.pack,state,3);
 return packed(encodePosition(DECK.pack,state,actor,[],first,mapped,3),mapped);
}

function positions(){
 const played=replayFault();
 const boundary=structuredClone(played.after);
 boundary.pending={...boundary.pending,choices:boundary.pending.choices.slice(0,ORDER_CAP)};
 const opening=newComparedMatch(
  [DECK.pack,DECK.pack],[DECK.counts,DECK.counts],561104,0,matchRules('official')
 );
 return {
  played,
  rows:[
   {name:'before',state:played.before,actor:1,first:played.before.first},
   {name:'boundary8',state:boundary,actor:1,first:played.before.first},
   {name:'opening',state:opening,actor:opening.pending?.player??opening.active,first:0}
  ]
 };
}

function showPrerepair(){
 try{
  return execFileSync('git',['show',`${PREREPAIR}:training/gym-maskable/entity.mjs`],{encoding:'utf8',stdio:['ignore','pipe','pipe']});
 }catch{
  execFileSync('git',['fetch','--depth','1','origin',PREREPAIR],{stdio:['ignore','ignore','inherit']});
  return execFileSync('git',['show',`${PREREPAIR}:training/gym-maskable/entity.mjs`],{encoding:'utf8',stdio:['ignore','pipe','pipe']});
 }
}

export async function compareWithPrerepair(){
 const source=showPrerepair();
 const file=path.join(HERE,'entity-prerepair.mjs');
 fs.writeFileSync(file,source);
 let encodeBefore;
 try{
  const loaded=await import(pathToFileURL(file).href);
  encodeBefore=loaded.encodePosition;
 }finally{
  fs.unlinkSync(file);
 }
 const {played,rows}=positions();
 const compared=rows.map(row=>{
  const mapped=legalActionMap(DECK.pack,row.state,3);
  const before=packed(encodeBefore(DECK.pack,row.state,row.actor,[],row.first,mapped,3),mapped);
  const after=packed(encodePosition(DECK.pack,row.state,row.actor,[],row.first,mapped,3),mapped);
  let mismatch=0;
  const width=Math.max(before.observation.length,after.observation.length);
  for(let i=0;i<width;i++)if(before.observation[i]!==after.observation[i])mismatch+=1;
  return {
   name:row.name,
   equal:mismatch===0&&before.maskSha===after.maskSha,
   mismatch,
   obsSha:after.obsSha,
   maskSha:after.maskSha,
   beforeObsSha:before.obsSha,
   beforeMaskSha:before.maskSha,
   obs:Buffer.from(after.observation.buffer,after.observation.byteOffset,after.observation.byteLength).toString('base64'),
   indices:after.indices
  };
 });
 let oldNine='encoded';
 try{
  const mapped=legalActionMap(DECK.pack,played.after,3);
  encodeBefore(DECK.pack,played.after,1,[],played.before.first,mapped,3);
 }catch(error){
  oldNine=error.message;
 }
 const nine=packed(encodePosition(DECK.pack,played.after,1,[],played.before.first,null,3),legalActionMap(DECK.pack,played.after,3));
 return {
  prerepair:PREREPAIR,
  rows:compared,
  nine:{
   oldError:oldNine,
   obsSha:nine.obsSha,
   maskSha:nine.maskSha,
   orderChoices:nine.orderChoices,
   indices:nine.indices,
   obs:Buffer.from(nine.observation.buffer,nine.observation.byteOffset,nine.observation.byteLength).toString('base64')
  }
 };
}

export function representableCases(){
 return positions().rows.map(row=>({name:row.name,...hashed(row.state,row.actor,row.first)}));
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
 const report=await compareWithPrerepair();
 process.stdout.write(JSON.stringify(report));
}
