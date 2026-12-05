import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {verifiedBleachPurplePilotDeck} from '../dist/universal-v2/verified-real-decks.mjs';
import {newUniversalMatch,legalUniversalActions,dispatchUniversalAction,assertUniversalMatch} from '../dist/universal-v2/engine.mjs';
import {isExactLegal,uiActor,uiActionLabel} from '../dist/universal-v2/preview-actions.mjs';
import {makeUniversalPreviewReplay,appendUniversalReplay,replayUniversalPreview,publicPreviewActionLabel} from '../dist/universal-v2/preview-replay.mjs';
const source=readFileSync(new URL('../dist/universal-v2-preview.mjs',import.meta.url),'utf8');
const deck=verifiedBleachPurplePilotDeck(),packs=[deck.pack,deck.pack];
const opts={decks:[deck.counts,deck.counts],seed:123456,first:0,openingMulligan:true,attackerChoosesLife:true};
const limit=Number(source.match(/const MAX_SOLO_UNDO_STEPS=(\d+);/)[1]);
// Execute the actual browser handlers with the real legal reducer and replay;
// only the DOM, timers, coach network and persistence are replaced.
function fixture(){
 const app={packs,state:newUniversalMatch(packs,opts),replay:makeUniversalPreviewReplay(packs,opts),
  history:['new'],publicMoves:[],undoStack:[],busy:false,dismissedTriggerKeys:new Set(),
  aiCompletedSteps:0,aiFallbacks:0,lastAiProgress:'new'};
 const errors=[],saves=[],aiStarts=[];
 const progress=(action,player)=>{
  const legal=legalUniversalActions(packs,app.state);
  assert.ok(isExactLegal(action,legal));
  app.state=dispatchUniversalAction(packs,app.state,action,{actor:player});
  app.replay=appendUniversalReplay(app.replay,action,player);
  app.history.unshift('action '+action.type);
  app.publicMoves.unshift({actor:player,type:action.type});
  if(player===1){app.aiCompletedSteps++;app.aiFallbacks++;app.lastAiProgress=action.type;}
 };
 const driveAi=()=>{
  aiStarts.push(app.replay.actions.length);
  for(let guard=0;uiActor(app.state)===1&&app.state.status==='playing';guard++){
   assert.ok(guard<50);
   const legal=legalUniversalActions(packs,app.state);
   progress(legal.find(a=>a.mode==='keep')||legal.find(a=>a.type==='play'&&a.line==='energy'&&!a.replaceUid)||legal.find(a=>a.type==='next')||legal[0],1);
  }
 };
 const d={app,MAX_SOLO_UNDO_STEPS:limit,uiActor,isExactLegal,legalUniversalActions,
  dispatchUniversalAction,assertUniversalMatch,appendUniversalReplay,publicPreviewActionLabel,uiActionLabel,
  window:{confirm:()=>true},cardDef:(side,id)=>packs[side].cards[id],rememberHuman(){},
  notePublicMove(_p,_b,_n,a,actor){app.publicMoves.unshift({actor,type:a.type});},
  pushHistory(label){app.history.unshift(label);},saveBattleProgress(){saves.push(app.replay.actions.length);},
  maybeFinishCoach(){},render(){},driveAi,resetAi(){app.busy=false;},alertText(message){errors.push(message);},
  btn:(label,click,cls)=>({label,click,cls}),console:{error(){},warn(){}}};
 const handler=source.slice(source.indexOf('function applyAction(a){'),source.indexOf('// Fully synchronous'));
 const button=source.slice(source.indexOf('function undoButton('),source.indexOf('const fmtTitle='));
 const f=new Function(...Object.keys(d),handler+'\n'+button+'\nreturn {applyAction,undoMove,undoButton};')(...Object.values(d));
 return {app,errors,saves,aiStarts,...f};
}
function snapshot(app){
 return structuredClone({state:app.state,replay:app.replay,history:app.history,publicMoves:app.publicMoves,
  aiCompletedSteps:app.aiCompletedSteps,aiFallbacks:app.aiFallbacks,lastAiProgress:app.lastAiProgress});
}
function act(f){
 assert.equal(uiActor(f.app.state),0);
 const legal=legalUniversalActions(packs,f.app.state);
 f.applyAction(legal.find(a=>a.mode==='keep')||legal.find(a=>a.type==='play'&&a.line==='energy'&&!a.replaceUid)||legal.find(a=>a.type==='next')||legal[0]);
 assert.deepEqual(f.errors,[]);
}

test('the real solo handler retains 20 human checkpoints across AI turns and can restore each exactly',()=>{
 const f=fixture(),previous=[];
 assert.equal(limit,20);
 for(let i=0;i<limit+5;i++){
  previous.push(snapshot(f.app));
  act(f);
 }
 assert.ok(f.app.aiCompletedSteps>0);
 assert.ok(f.app.replay.actions.some(row=>row.actor===0&&row.action.type==='play'));
 assert.ok(f.app.replay.actions.some(row=>row.actor===1&&row.action.type==='play'));
 assert.equal(f.app.undoStack.length,limit);
 assert.match(f.undoButton('btn').label,/20\/20/);
 for(let i=0;i<limit;i++){
  f.app.targetChoices=['stale'];f.app.raidBaseUid='stale';f.app.selectedUid='stale';
  f.undoMove();
  assert.deepEqual(snapshot(f.app),previous[previous.length-1-i]);
  assert.equal(f.app.targetChoices,null);
  assert.equal(f.app.raidBaseUid,null);
  assert.equal(f.app.selectedUid,null);
  assert.deepEqual(replayUniversalPreview(packs,f.app.replay),f.app.state);
  assert.equal(assertUniversalMatch(packs,f.app.state),true);
 }
 assert.equal(f.undoButton('btn').disabled,true);
 const exhausted=snapshot(f.app);
 f.undoMove();
 assert.deepEqual(snapshot(f.app),exhausted);
});

test('invalid actions and AI busy guard preserve existing checkpoints; a new branch can be undone again',()=>{
 const f=fixture();
 assert.equal(f.undoButton('btn').disabled,true);
 act(f);act(f);
 const before=snapshot(f.app),stack=f.app.undoStack.slice();
 f.applyAction({type:'not-a-legal-move'});
 assert.equal(f.errors.length,1);
 assert.deepEqual(snapshot(f.app),before);
 assert.deepEqual(f.app.undoStack,stack);
 f.app.busy=true;
 assert.equal(f.undoButton('btn').disabled,true);
 f.undoMove();
 assert.deepEqual(snapshot(f.app),before);
 f.app.busy=false;
 f.undoMove();
 const branch=snapshot(f.app);
 f.errors.length=0;
 act(f);
 assert.equal(f.app.undoStack.length,2);
 assert.equal(f.undoButton('btn').disabled,false);
 f.undoButton('btn').click();
 assert.deepEqual(snapshot(f.app),branch);
});

test('new and restored matches each clear old in-memory checkpoints; both views show the counter',()=>{
 assert.match(source.split('async function startGame(){')[1],/app.undoStack=\[\]/);
 assert.match(source.split('function restoreBattleProgress(){')[1].split('function noteAiRecord')[0],/app.undoStack=\[\]/);
 assert.match(source,/undoButton\('quiet','復原操作'\)/);
 assert.match(source,/undoButton\('btn small'\)/);
});
