import test from 'node:test';
import assert from 'node:assert/strict';
import {exportRenrukiTraining} from '../dist/universal-v2/renruki-training.mjs';
import {DESIGNATED_BLEACH_DECKS} from '../dist/universal-v2/bleach-designated-decks.mjs';
import {classifyDecision} from '../dist/universal-v2/coach-format.mjs';

function fixture(first=0){
 const counts=Object.fromEntries(DESIGNATED_BLEACH_DECKS.find(d=>d.key==='renruki').entries.map(e=>[e.cardId,e.copies]));
 const matchId='m-secret',anonymousId='a-secret';
 const h={matchId,anonymousId,engine:'universal-v2',engineVersion:'ua-v2.0',pool:{titles:['bleach','bleach'],versions:['1','1']},
  deck:{title:'bleach',counts},aiVersion:'white-sword-r113'};
 const steps=[];
 for(const legal of [[{type:'openingMulligan',mode:'keep'},{type:'openingMulligan',mode:'redraw'}],
  [{type:'next'}],[{type:'play',uid:'0-22',line:'energy',slot:0},{type:'pass'}]]){
  const step=steps.length,prev=steps.at(-1),choiceIndex=step===0?1:0,choice=legal[choiceIndex];
  const turn=step?1+first:0,phase=step?'main':'setup',clientKey=matchId+':'+step+':human';
  const visible={turn,phase,actor:0,active:step?0:first,status:'playing',seed:'secret',debugReplay:'secret',players:[
   {hand:[{uid:'0-22',cardId:'BLC-1-039'}],life:['secret']},{hand:null,deck:['secret']}]};
  steps.push({...h,format:'ua-v2-coach-step-v2',clientKey,step,turn,phase,replayIndex:step?step+3:first,channel:'solo',
   source:'human',actor:'human',seat:0,legal,choice,choiceIndex,decisionClass:classifyDecision(choice),forced:legal.length===1,
   observation:{visible,private:null},previous:prev?{step:prev.step,type:prev.choice.type,replayIndex:prev.replayIndex}:null,
   chain:{matchId,step,clientKey,previousStep:prev?.step??null}});
 }
 return {format:'ua-v2-coach-export-v1',anonymousId,demonstrations:['secret'],
  matches:[{...h,steps,label:{completed:true,unfinished:false,winner:first,endReason:'unblocked-attack'}}]};
}

test('keeps opening order, mulligan, outcomes and aligned action identities without exporting private fields',()=>{
 for(const first of [0,1]){
  const out=exportRenrukiTraining(fixture(first)),game=out.matches[0];
  assert.deepEqual(out.summary,{games:1,decisions:2});
  assert.equal(game.first,first);
  assert.equal(game.mulligan,'redraw');
  assert.equal(game.label.winner,first);
  assert.equal(game.steps[2].choice.uid,game.steps[2].observation.visible.players[0].hand[0].uid);
  assert.doesNotMatch(JSON.stringify(out),/secret|anonymousId|matchId|0-22|debugReplay|seed/);
 }
});
test('excludes entire wrong, interrupted, duplicate or unlinked games',()=>{
 for(const change of [
  m=>m.aiVersion='white-sword-r112',m=>m.deck.counts['BLC-1-039']--,m=>m.label.completed=false,
  m=>m.label.winner=null,m=>m.label.endReason='conceded',m=>m.steps.splice(1,1),
  m=>m.steps.push(m.steps[2]),m=>m.steps[2].replayIndex=4,m=>m.steps[2].previous.step=0,
  m=>m.steps[1].source='ai',m=>m.steps[1].anonymousId='other',m=>m.steps[1].channel='online',
  m=>m.steps[1].observation.visible.players[1].hand=['secret'],m=>m.steps[2].choiceIndex=1,
  m=>m.steps[2].legal.push(m.steps[2].choice),m=>m.steps[2].legal[1].debugReplay='secret'
 ]){
  const data=fixture();
  change(data.matches[0]);
  assert.equal(exportRenrukiTraining(data).summary.games,0,String(change));
 }
 const data=fixture();
 data.matches.push(data.matches[0]);
 assert.equal(exportRenrukiTraining(data).summary.games,0);
});

function setChoice(s,legal,index=0){
 s.legal=legal;
 s.choiceIndex=index;
 s.choice=legal[index];
 s.forced=legal.length===1;
 s.decisionClass=classifyDecision(s.choice);
}

test('attack LIFE choices keep only valid numeric positions and never reveal a card',()=>{
 const data=fixture(),s=data.matches[0].steps[2];
 s.observation.visible.pending={kind:'attack-life-target',player:0,count:2,defender:1,hidden:'secret'};
 s.observation.visible.players[1].lifeCount=3;
 setChoice(s,[{type:'chooseAttackLife',indices:[0,1]},{type:'chooseAttackLife',indices:[0,2]}],1);
 const row=exportRenrukiTraining(data).matches[0].steps[2];
 assert.deepEqual(row.choice,{type:'chooseAttackLife',indices:[0,2]});
 assert.deepEqual(row.observation.visible.pending,{kind:'attack-life-target',player:0,count:2,defender:1});
 assert.equal(row.trainable,true);
 for(const indices of [[0,0],[2,1],[-1,1],[0,7],['secret'],[0,0.5],[]]){
  s.choice.indices=indices;
  assert.equal(exportRenrukiTraining(data).summary.games,0);
 }
});

test('collapse only byte-identical oncePay activations and remap the selected action index',()=>{
 const data=fixture(),s=data.matches[0].steps[2];
 const pay={type:'activate',mode:'oncePay',uid:'0-22'};
 setChoice(s,[pay,{...pay},{type:'next'}],2);
 const row=exportRenrukiTraining(data).matches[0].steps[2];
 assert.equal(row.legal.length,2);
 assert.equal(row.choiceIndex,1);
 assert.equal(row.choice.type,'next');
 setChoice(s,[pay,{...pay}],0);
 const file=exportRenrukiTraining(data);
 assert.equal(file.matches[0].steps[2].forced,true);
 assert.equal(file.summary.decisions,1);
 setChoice(s,[{type:'next'},{type:'next'}]);
 assert.equal(exportRenrukiTraining(data).summary.games,0);
});

test('recover only previous own known prints for the current order and never look ahead',()=>{
 const data=fixture(),steps=data.matches[0].steps;
 const seen={uid:'0-24',cardId:'BLC-1-041'};
 steps[0].observation.private={kind:'effect-top-trait-outside',inspected:[seen,{uid:'0-37',cardId:'BLC-1-047'}]};
 const order=steps[1];
 setChoice(order,[{type:'chooseTopOrder',uid:'0-22'},{type:'chooseTopOrder',uid:'0-24'}]);
 order.observation.visible.players[0].hand=[];
 order.observation.visible.pending={kind:'effect-top-order',player:0};
 order.observation.private={kind:'effect-top-order',options:order.legal.map(action=>({action}))};
 steps[2].previous.type=order.choice.type;
 const out=exportRenrukiTraining(data),row=out.matches[0].steps[1];
 assert.equal(out.summary.decisions,3);
 assert.equal(row.trainable,true);
 assert.deepEqual(row.observation.private.inspected,[
  {uid:row.legal[0].uid,cardId:'BLC-1-039'},{uid:row.legal[1].uid,cardId:'BLC-1-041'}
 ]);
 steps[0].observation.private=null;
 steps[2].observation.visible.players[0].hand.push(seen);
 steps[0].observation.visible.players[1].outside=[seen];
 const missing=exportRenrukiTraining(data);
 assert.deepEqual(missing.summary,{games:1,decisions:2});
 const incomplete=missing.matches[0].steps[1];
 assert.equal(incomplete.trainable,false);
 assert.equal(incomplete.skipReason,'unknown-order-card');
 assert.doesNotMatch(JSON.stringify(incomplete),/BLC-1-041/);
 assert.equal(missing.matches[0].steps[2].trainable,true);
});

test('a private top choice with no recorded print is not training evidence',()=>{
 const data=fixture(),s=data.matches[0].steps[2];
 setChoice(s,[{type:'chooseTopCard',mode:'outside'},{type:'chooseTopCard',mode:'keep'}]);
 s.observation.visible.pending={kind:'private-top-choice',player:0};
 s.observation.private={kind:'private-top-choice',options:s.legal.map(action=>({action}))};
 const out=exportRenrukiTraining(data);
 assert.deepEqual(out.summary,{games:1,decisions:1});
 assert.equal(out.matches[0].steps[2].skipReason,'unknown-top-card');
 assert.equal(out.matches[0].steps[2].trainable,false);
});

test('blocking retains public attacker stats, restrictions and the aligned target UID',()=>{
 const data=fixture(),s=data.matches[0].steps[2],v=s.observation.visible;
 v.battle={uid:'1-4',cardId:'BLC-1-070',owner:1,bp:5000,damage:2,impact:1,debug:'secret'};
 v.players[1].front=[{...v.battle,restrictions:[{kind:'cannotBlock',until:{player:0,phase:'attack',edge:'end'}}]}];
 v.pending={kind:'block',player:0};
 setChoice(s,[{type:'chooseBlock',uid:'0-22'},{type:'chooseBlock',uid:null}]);
 const row=exportRenrukiTraining(data).matches[0].steps[2];
 const view=row.observation.visible;
 assert.equal(view.battle.cardId,'BLC-1-070');
 assert.equal(view.battle.uid,view.players[1].front[0].uid);
 assert.equal(view.battle.damage,2);
 assert.equal(view.players[1].front[0].restrictions[0].kind,'cannotBlock');
 assert.doesNotMatch(JSON.stringify(row),/secret|1-4/);
});
