import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {verifiedTtgRedPilotDeck,verifiedBleachPurplePilotDeck}
 from '../dist/universal-v2/verified-real-decks.mjs';
import {newUniversalMatch,assertUniversalMatch,legalUniversalActions}
 from '../dist/universal-v2/engine.mjs';
import {prepareSoloBattle,saveSoloBattle,loadSoloBattle,clearSoloBattle,resolveSoloFirst,matchesSoloFirst,
 SOLO_BATTLE_ENTRY_KEY,SOLO_BATTLE_PROGRESS_KEY,SOLO_BATTLE_URL,SOLO_SETUP_URL}
 from '../dist/universal-v2/solo-battle-session.mjs';

import {makeUniversalPreviewReplay,replayUniversalPreview} from '../dist/universal-v2/preview-replay.mjs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
function fakeStorage(){
 const data=new Map();
 return {getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),
  removeItem:k=>data.delete(k),data};
}
const now=1793181000000;
const mine=()=>({...verifiedTtgRedPilotDeck(),label:'我的紅色大紅蓮'});
const foe=()=>({...verifiedBleachPurplePilotDeck(),label:'電腦紫色 BLEACH'});
const launch=(overrides={})=>prepareSoloBattle({
 mine:mine(),foe:foe(),first:1,difficulty:'hard',now,nonce:31337,
 recordDeckId:'my-original-deck',...overrides
});

test('setup and actual battle are two separate documents on distinct URLs',()=>{
 const setup=read('dist/universal-v2-preview.html');
 const battle=read('dist/universal-v2-battle.html');
 const worker=read('worker/index.mjs');
 assert.equal(SOLO_SETUP_URL,'/universal-v2-preview.html');
 assert.equal(SOLO_BATTLE_URL,'/universal-v2-battle.html');
 assert.match(setup,/id="start-game"/);
 assert.match(setup,/id="ai-level"/);
 assert.match(setup,/id="my-title"/);
 assert.doesNotMatch(setup,/id="match-view"/);
 assert.match(battle,/data-v2-screen="battle"/);
 assert.match(battle,/id="match-view"/);
 assert.match(battle,/id="exit-battle"/);
 assert.doesNotMatch(battle,/id="start-game"|id="my-title"|id="ai-level"|class="panel setup"/);
 assert.match(battle,/universal-v2-battle\.css\?v=20261028triggercenter1/);
 assert.match(battle,/universal-v2-preview\.mjs\?v=[0-9a-z]+/);
 assert.match(worker,/'\/universal-v2-battle\.html':'\/universal-v2-battle\.html'/);
 assert.match(worker,/'\/universal-v2-battle':'\/universal-v2-battle\.html'/);
});

test('the new route carries only validated deck lists, metadata and preferences',()=>{
 const storage=fakeStorage();
 storage.setItem(SOLO_BATTLE_PROGRESS_KEY,'old match progress');
 const original=launch();
 assert.equal(original.decks[0].title,'gurren-lagann');
 assert.equal(original.decks[1].title,'bleach');
 assert.equal(original.decks[0].name,'我的紅色大紅蓮');
 assert.equal(original.recordDeckId,'my-original-deck');
 assert.equal(JSON.stringify(original).includes('"rng"'),false);
 assert.equal(JSON.stringify(original).includes('"hand"'),false);
 assert.equal(JSON.stringify(original).includes('"life"'),false);
 saveSoloBattle(storage,original);
 assert.equal(storage.getItem(SOLO_BATTLE_PROGRESS_KEY),null);
 const data=loadSoloBattle(storage,{now:now+10});
 assert.ok(data);
 assert.equal(data.config.first,1);
 assert.equal(data.config.difficulty,'hard');
 assert.equal(data.decks[0].label,'我的紅色大紅蓮');
 assert.equal(data.decks[1].label,'電腦紫色 BLEACH');
 assert.equal(data.packs[0].version,original.decks[0].packVersion);
 const state=newUniversalMatch(data.packs,{decks:data.decks.map(d=>d.counts),
  seed:99881,first:data.config.first,openingMulligan:true});
 assert.equal(assertUniversalMatch(data.packs,state),true);
 assert.equal(state.pending.kind,'opening-mulligan');
 assert.deepEqual(legalUniversalActions(data.packs,state).map(a=>a.mode),['keep','redraw']);
 clearSoloBattle(storage);
 assert.equal(storage.getItem(SOLO_BATTLE_ENTRY_KEY),null);
 assert.equal(loadSoloBattle(storage,{now}),null);
});

test('invalid, expired, corrupted, unknown and no-longer-playable handoffs are rejected',()=>{
 const storage=fakeStorage(),base=launch();
 assert.equal(loadSoloBattle(storage,{now}),null);
 assert.throws(()=>launch({difficulty:'nightmare'}),/設定/);
 assert.throws(()=>launch({first:2}),/設定/);
 assert.throws(()=>launch({mine:{pack:mine().pack,counts:{'NOPE':50}}}),/規則/);
 storage.setItem(SOLO_BATTLE_ENTRY_KEY,'{invalid json}');
 assert.equal(loadSoloBattle(storage,{now}),null);
 storage.setItem(SOLO_BATTLE_ENTRY_KEY,JSON.stringify(base));
 assert.equal(loadSoloBattle(storage,{now:now+24*60*60*1000+1}),null);
 const modified=structuredClone(base);
 modified.decks[0].counts={'TTG-1-042':50};
 storage.setItem(SOLO_BATTLE_ENTRY_KEY,JSON.stringify(modified));
 assert.equal(loadSoloBattle(storage,{now}),null);
 modified.decks[0]={...base.decks[0],packVersion:'invented-v0'};
 storage.setItem(SOLO_BATTLE_ENTRY_KEY,JSON.stringify(modified));
 assert.equal(loadSoloBattle(storage,{now}),null);
});

test('setup launches the new URL and battle-only boot preserves V2 reducer, AI and session recovery',()=>{
 const code=read('dist/universal-v2-preview.mjs');
 assert.match(code,/const IS_BATTLE_PAGE=document\.body\?\.dataset\?\.v2Screen==='battle'/);
 assert.match(code,/function launchBattle\(\)/);
 assert.match(code,/window\.location\.assign\(SOLO_BATTLE_URL\)/);
 assert.match(code,/saveSoloBattle\(sessionStorage,config\)/);
 assert.match(code,/if\(!IS_BATTLE_PAGE\)renderDesignatedDecks\(\)/);
 assert.match(code,/if\(!IS_BATTLE_PAGE\)importV2EditorDeck\(\)/);
 assert.match(code,/if\(!IS_BATTLE_PAGE\)\{/);
 assert.match(code,/const auditName=auditFixtureName\(location\.search, location\.hostname\)/);
 assert.match(code,/const loaded=auditName\?null:loadSoloBattle\(sessionStorage\)/);
 assert.match(code,/if\(auditName\)\{\s*void startAuditFixture\(auditName\);\s*\}else if\(loaded\)/);
 assert.match(code,/if\(!restoreBattleProgress\(\)\)void startGame\(\)/);
 assert.match(code,/sessionStorage\.setItem\(SOLO_BATTLE_PROGRESS_KEY,JSON\.stringify\(data\)\)/);
 assert.match(code,/assertUniversalMatch\(app\.packs,data\.state\)/);
 assert.match(code,/saveBattleProgress\(\)/);
 assert.match(code,/clearSoloBattle\(sessionStorage\)/);
 assert.match(code,/newUniversalMatch\(app\.packs,\{decks:\[mine\.counts,foe\.counts\],seed,first,openingMulligan:true,attackerChoosesLife:true\}\)/);
 assert.match(code,/dispatchUniversalAction\(app\.packs,app\.state,a,\{actor:0\}\)/);
 assert.match(code,/chooseProgressSafeAiAction\(app\.packs,app\.state/);
 assert.match(code,/function renderOpeningMulligan\(target,s\)/);
 assert.match(code,/const seed=generateMatchSeed\(\)/);
 assert.doesNotMatch(read('dist/universal-v2-battle.html'),/app\.mjs|match-runtime\.mjs/);
});

test('random first player is a real setup preference, preserved across the dedicated route',()=>{
 const storage=fakeStorage();
 const original=launch({first:'random'});
 assert.equal(original.first,'random');
 saveSoloBattle(storage,original);
 const data=loadSoloBattle(storage,{now:now+10});
 assert.equal(data.config.first,'random');
 assert.throws(()=>launch({first:'ai'}),/設定/);
 storage.setItem(SOLO_BATTLE_ENTRY_KEY,JSON.stringify({...original,first:'invalid'}));
 assert.equal(loadSoloBattle(storage,{now}),null);
 const setup=read('dist/universal-v2-preview.html'),code=read('dist/universal-v2-preview.mjs');
 assert.match(setup,/<select id="first-player"><option value="human">你先手<\/option><option value="ai">電腦先手<\/option><option value="random">隨機<\/option><\/select>/);
 assert.match(code,/firstChoice==='random'\?'random'/);
 assert.match(code,/\['human','ai','random'\]\.includes\(saved.first\)/);
 assert.match(code,/const first=resolveSoloFirst\(app.launch.config.first\)/);
 assert.match(code,/隨機結果：/);
});

test('random selection resolves both seats without bias and does not sample explicit choices',()=>{
 const samples=[0,1,0xfffffffe,0xffffffff,1,1];
 const cryptoSource={getRandomValues(a){a[0]=samples.shift();return a;}};
 assert.equal(resolveSoloFirst(0,{cryptoSource}),0);
 assert.equal(resolveSoloFirst(1,{cryptoSource}),1);
 assert.deepEqual(Array.from({length:6},()=>resolveSoloFirst('random',{cryptoSource})),[0,1,0,1,1,1]);
 assert.equal(samples.length,0);
 assert.equal(resolveSoloFirst('random',{cryptoSource:null,random:()=>0.499999}),0);
 assert.equal(resolveSoloFirst('random',{cryptoSource:null,random:()=>0.5}),1);
 assert.throws(()=>resolveSoloFirst('other'),/先後手/);
 assert.throws(()=>resolveSoloFirst('random',{cryptoSource:null,random:()=>NaN}),/先後手/);
});

test('fresh random matches use their sampled numeric seat for opening and exact replay; saved progress is not rerolled',()=>{
 const storage=fakeStorage();
 saveSoloBattle(storage,launch({first:'random'}));
 for(const nextSeat of [0,1]){
  const data=loadSoloBattle(storage,{now:now+10});
  const first=resolveSoloFirst(data.config.first,{cryptoSource:{getRandomValues(a){a[0]=nextSeat;return a;}}});
  const options={decks:data.decks.map(d=>d.counts),seed:31337,first,openingMulligan:true,attackerChoosesLife:true};
  const state=newUniversalMatch(data.packs,options);
  const replay=makeUniversalPreviewReplay(data.packs,options);
  assert.equal(state.first,first);
  assert.equal(state.pending.player,first);
  assert.equal(replay.first,first);
  assert.equal(matchesSoloFirst(data.config.first,replay.first),true);
  assert.deepEqual(replayUniversalPreview(data.packs,replay),state);
  assert.equal(matchesSoloFirst(first,first),true);
  assert.equal(matchesSoloFirst(1-first,first),false);
 }
 for(const invalid of ['random','0',null,2,undefined])
  assert.equal(matchesSoloFirst('random',invalid),false);
 const code=read('dist/universal-v2-preview.mjs');
 assert.match(code,/!matchesSoloFirst\(cfg.first,data.replay.first\)/);
 assert.match(code,/data.state.first!==data.replay.first/);
 assert.match(code,/if\(!restoreBattleProgress\(\)\)void startGame\(\)/);
});

test('actual solo page handlers hand off random preference, roll once per game and restore without rerolling',async()=>{
 const code=read('dist/universal-v2-preview.mjs');
 // Execute the production setup, launch and session recovery handlers with
 // real deck validation, reducer, replay and session helpers. Only the DOM,
 // clock/entropy and the presentation/AI scheduling side effects are stubbed.
 const handlers=code.slice(code.indexOf('function saveBattleProgress(){'),code.indexOf('function noteAiRecord(state){'))+
  code.slice(code.indexOf('async function launchBattle(){'),code.indexOf('function downloadBlob(content,type,filename){'));
 const sessionStorage=fakeStorage(),draws=[0,1];
 const choices={'my-title':{value:'mine'},'ai-title':{value:'foe'},
  'first-player':{value:'random'},'ai-level':{value:'normal'}};
 const app={dismissedPublicMoveIds:new Set(),dismissedTriggerKeys:new Set()};
 let seed=100,route=null,randomCalls=0;
 const context=vm.createContext({IS_BATTLE_PAGE:false,app,sessionStorage,
  $:id=>choices[id],decks:{mine:mine(),foe:foe()},designatedReady:new Map(),
  whiteSwordOn:()=>false,whiteSwordV16On:()=>false,ensureLearnedPolicy:async()=>true,
  alertText:message=>{throw Error(message);},window:{location:{assign:url=>{route=url;}}},
  prepareSoloBattle,saveSoloBattle,SOLO_BATTLE_URL,SOLO_BATTLE_PROGRESS_KEY,
  generateMatchSeed:()=>++seed,resolveSoloFirst:choice=>resolveSoloFirst(choice,{
   cryptoSource:{getRandomValues(a){randomCalls++;a[0]=draws.shift();return a;}}
  }),matchesSoloFirst,newUniversalMatch,assertUniversalMatch,makeUniversalPreviewReplay,
  resetAi(){},render(){},driveAi(){},coachApi:()=>({begin(){}}),
  coachHeaderNow:()=>null,newCoachMatchId:()=>null});
 vm.runInContext(handlers,context);
 await vm.runInContext('launchBattle()',context);
 assert.equal(route,SOLO_BATTLE_URL);
 assert.equal(randomCalls,0,'the lobby should not consume the random seat');
 context.IS_BATTLE_PAGE=true;
 app.launch=loadSoloBattle(sessionStorage);
 assert.equal(app.launch.config.first,'random');
 app.packs=app.launch.packs;
 await vm.runInContext('startGame()',context);
 assert.equal(app.state.first,0);
 assert.equal(app.replay.first,0);
 assert.equal(randomCalls,1);
 const initial=JSON.parse(sessionStorage.getItem(SOLO_BATTLE_PROGRESS_KEY));
 app.state=null;app.replay=null;
 assert.equal(vm.runInContext('restoreBattleProgress()',context),true);
 assert.equal(app.state.first,0);
 assert.equal(app.replay.seed,initial.replay.seed);
 assert.equal(randomCalls,1,'refresh must not resample the seat');
 await vm.runInContext('startGame()',context);
 assert.equal(app.state.first,1);
 assert.equal(app.replay.first,1);
 assert.equal(app.state.pending.player,1);
 assert.notEqual(app.replay.seed,initial.replay.seed);
 assert.equal(randomCalls,2);
 const second=JSON.parse(sessionStorage.getItem(SOLO_BATTLE_PROGRESS_KEY));
 app.state=null;app.replay=null;
 assert.equal(vm.runInContext('restoreBattleProgress()',context),true);
 assert.equal(app.state.first,1);
 assert.equal(randomCalls,2);
 // A corrupted snapshot cannot pretend a different seat was chosen.
 sessionStorage.setItem(SOLO_BATTLE_PROGRESS_KEY,JSON.stringify({...second,replay:{...second.replay,first:0}}));
 assert.equal(vm.runInContext('restoreBattleProgress()',context),false);
 sessionStorage.setItem(SOLO_BATTLE_PROGRESS_KEY,JSON.stringify(second));
 app.launch.config.first=0;
 assert.equal(vm.runInContext('restoreBattleProgress()',context),false);
 app.launch.config.first=1;
 assert.equal(vm.runInContext('restoreBattleProgress()',context),true);
 await vm.runInContext('startGame()',context);
 assert.equal(app.state.first,1);
 assert.equal(randomCalls,2,'explicit manual choice must not consume random entropy');
});
