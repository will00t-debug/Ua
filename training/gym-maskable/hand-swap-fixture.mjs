// One walked position, its hand permutation, and the opening keep/redraw.
// Printed to stdout as JSON when this file is the program.
import {Buffer} from 'node:buffer';
import {getDeck} from '../../dist/universal-v2/white-sword-ai/deck.mjs';
import {matchRules,newComparedMatch} from '../../dist/universal-v2/ai-v3/opening.mjs';
import {dispatchUniversalAction} from '../../dist/universal-v2/engine.mjs';
import {legalActionMap} from './encode.mjs';
import {encodePosition,schema} from './entity.mjs';

const DECK=getDeck('white-sword');
const RULES=matchRules('official');
const SPEC=schema();

function fresh(seed,first=0){
 return newComparedMatch([DECK.pack,DECK.pack],[DECK.counts,DECK.counts],seed,first,RULES);
}
function floats(value){
 const view=value instanceof Float32Array?value:Float32Array.from(value);
 return Buffer.from(view.buffer,view.byteOffset,view.byteLength).toString('base64');
}
function maskOf(candidates){
 const mask=Buffer.alloc(SPEC.actionDim);
 for(const candidate of candidates)mask[candidate.actionIndex]=1;
 return mask.toString('base64');
}
function rowSig(row){
 return row.map(item=>Math.round(item*1e6)/1e6);
}
function pointed(rows,index){
 return index>=0?rowSig(rows[index]):null;
}
function candidateKey(encoded,candidate){
 const pointers=candidate.pointers;
 const select=[];
 for(let slot=0;slot<SPEC.selectCap;slot++){
  const at=pointers[SPEC.pointerSelect+slot];
  if(at>=0)select.push(pointed(encoded.rows,at));
 }
 select.sort((left,right)=>JSON.stringify(left).localeCompare(JSON.stringify(right)));
 const group=[];
 for(let slot=0;slot<SPEC.selectCap;slot++){
  const at=pointers[SPEC.pointerGroup+slot];
  if(at>=0)group.push(pointed(encoded.rows,at));
 }
 return JSON.stringify({
  features:rowSig(candidate.features),
  source:pointed(encoded.rows,pointers[SPEC.pointerSource]),
  base:pointed(encoded.rows,pointers[SPEC.pointerBase]),
  target:pointed(encoded.rows,pointers[SPEC.pointerTarget]),
  dest:pointed(encoded.rows,pointers[SPEC.pointerDest]),
  replaced:pointed(encoded.rows,pointers[SPEC.pointerReplaced]),
  select,group,chosen:pointers[SPEC.pointerChosen]
 });
}
function groupsOf(before,after){
 const left=new Map();
 const right=new Map();
 for(const candidate of before.candidates){
  const key=candidateKey(before,candidate);
  left.set(key,(left.get(key)||[]).concat(candidate.actionIndex));
 }
 for(const candidate of after.candidates){
  const key=candidateKey(after,candidate);
  right.set(key,(right.get(key)||[]).concat(candidate.actionIndex));
 }
 if(left.size!==right.size)throw new Error('hand swap changed the semantic action set');
 const groups=[];
 for(const [key,indices] of left){
  const other=right.get(key);
  if(!other||other.length!==indices.length)throw new Error('hand swap lost a semantic action');
  groups.push({before:indices,after:other});
 }
 return groups;
}
function coveragePick(mapped){
 let best=null;
 let bestScore=Infinity;
 for(const [index,action] of mapped.byIndex){
  let rank=40;
  if(action.type==='play'&&action.line==='front')rank=1;
  else if(action.type==='play')rank=4;
  else if(action.type==='openingMulligan'&&action.mode==='keep')rank=6;
  else if(action.type==='next')rank=30;
  const score=rank*100000+index;
  if(score<bestScore){bestScore=score;best=index;}
 }
 return best;
}
function walk(seed){
 let state=fresh(seed,0);
 const history=[];
 for(let step=0;step<80&&state.status==='playing';step++){
  const mapped=legalActionMap(DECK.pack,state);
  const actor=mapped.actor;
  const encoded=encodePosition(DECK.pack,state,actor,history,0,mapped);
  const sourced=encoded.candidates.some(candidate=>candidate.pointers[SPEC.pointerSource]>=0);
  if(sourced&&encoded.candidates.length>=2)return {state,actor,history:history.slice(),encoded};
  const index=coveragePick(mapped);
  const action=mapped.byIndex.get(index);
  state=dispatchUniversalAction(DECK.pack,state,action,{actor});
  history.push({
   actor,type:action.type,mode:typeof action.mode==='string'?action.mode:'',
   line:action.line==='front'||action.line==='energy'?action.line:'',
   slot:Number.isInteger(action.slot)?action.slot:null,cardId:'',public:true
  });
  if(history.length>8)history.shift();
 }
 throw new Error('no sourced position');
}

export function buildFixtures(){
 const spec=SPEC;
 const opening=fresh(195330,0);
 const actor=opening.pending?.player??opening.active;
 const mulligan=encodePosition(DECK.pack,opening,actor,[],0,legalActionMap(DECK.pack,opening));
 const keep=mulligan.candidates.find(candidate=>candidate.action.type==='openingMulligan'&&candidate.action.mode==='keep');
 const redraw=mulligan.candidates.find(candidate=>candidate.action.type==='openingMulligan'&&candidate.action.mode==='redraw');
 if(!keep||!redraw)throw new Error('opening has no keep/redraw pair');
 const handEntity=mulligan.records.findIndex(record=>record.role==='hand');
 if(handEntity<0)throw new Error('opening has no hand entity');
 const cardless= [keep,redraw].every(candidate=>{
  const pointers=candidate.pointers;
  return pointers[spec.pointerSource]<0&&pointers[spec.pointerTarget]<0&&
   pointers.slice(spec.pointerSelect,spec.pointerSelect+spec.selectCap).every(value=>value<0);
 });
 const found=walk(195331);
 const orderAt=spec.entityNames.indexOf('orderValid');
 const orderValue=spec.entityNames.indexOf('order');
 const roleHand=spec.entityNames.indexOf('role.'+spec.roles.indexOf('hand'));
 const handOrderClear=found.encoded.rows.every(row=>row[roleHand]!==1||(row[orderAt]===0&&row[orderValue]===0));
 const slotValid=spec.entityNames.indexOf('slotValid');
 const roleBoard=spec.entityNames.indexOf('role.'+spec.roles.indexOf('board'));
 const boardSlotKept=found.encoded.rows.some(row=>row[roleBoard]===1&&row[slotValid]===1);
 const lifeValid=spec.entityNames.indexOf('lifeValid');
 const roleLife=spec.entityNames.indexOf('role.'+spec.roles.indexOf('life'));
 const lifeKept=found.encoded.rows.filter(row=>row[roleLife]===1).every(row=>row[lifeValid]===1);
 const hand=found.state.players[found.actor].hand;
 const left=hand[0];
 const right=hand.find(card=>card!==left);
 const held=hand[0];
 const other=hand.indexOf(right);
 hand[0]=hand[other];
 hand[other]=held;
 const after=encodePosition(DECK.pack,found.state,found.actor,found.history,0,legalActionMap(DECK.pack,found.state));
 const groups=groupsOf(found.encoded,after);
 const stackValid=spec.entityNames.indexOf('stackValid');
 const roleRaid=spec.entityNames.indexOf('role.'+spec.roles.indexOf('raid'));
 return {
  swap:{
   before:{obs:floats(found.encoded.observation),mask:maskOf(found.encoded.candidates)},
   after:{obs:floats(after.observation),mask:maskOf(after.candidates)},
   groups,
   sourced:found.encoded.candidates.some(candidate=>candidate.pointers[spec.pointerSource]>=0),
   handOrderClear,boardSlotKept,lifeKept,
   raidStackKept:found.encoded.rows.filter(row=>row[roleRaid]===1).every(row=>row[stackValid]===1),
   handCards:[left.cardId,right.cardId]
  },
  mulligan:{
   obs:floats(mulligan.observation),
   mask:maskOf(mulligan.candidates),
   keep:keep.actionIndex,
   redraw:redraw.actionIndex,
   handEntity,
   cardAt:spec.entityNames.indexOf('card.0'),
   energyAt:spec.entityNames.indexOf('energyMe'),
   cardless
  }
 };
}

if(process.argv[1]&&process.argv[1].endsWith('hand-swap-fixture.mjs')){
 process.stdout.write(JSON.stringify(buildFixtures()));
}
