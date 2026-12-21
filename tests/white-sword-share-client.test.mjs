import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {newSwordShare,snapshotSwordShare,swordStatSummary,mountSwordShare} from '../dist/universal-v2/white-sword-stats.mjs';
import {DESIGNATED_BLEACH_DECKS} from '../dist/universal-v2/bleach-designated-decks.mjs';
const source=readFileSync(new URL('../dist/universal-v2-preview.mjs',import.meta.url),'utf8');
const list=key=>Object.fromEntries(DESIGNATED_BLEACH_DECKS.find(d=>d.key===key).entries.map(c=>[c.cardId,c.copies]));
const receipt='000102030405060708090a0b0c0d0e0f';
const entropy={getRandomValues:xs=>xs.map((_,i)=>i)};
function game(){
 const decks=['reject-blue','white-sword'].map(key=>({title:'bleach',counts:list(key),name:'private user deck'}));
 const state={status:'finished',endReason:'life-zero',winner:1,first:0,packIds:decks.map(d=>d.title),
  initialCounts:decks.map(d=>({...d.counts})),players:[{hand:['never read me']}],rng:112358};
 const app={launch:{config:{id:'private-setup-key',whiteSwordV16:true,difficulty:'hard',decks}},
  state,aiCompletedSteps:60,aiFallbacks:0,swordMemory:{cover:true,attack:12},swordShare:newSwordShare(entropy),
  replay:{seed:112358,actions:[{uid:'secret'}]}};
 const session={reviewing:true,signedIn:true,matchId:'private-match-key',label:{completed:true,winner:1,endReason:'life-zero'}};
 return {app,session};
}
function element(tag,props={},...children){
 const listeners={};
 return {tag,children,checked:false,open:false,...props,textContent:props.text||'',
  append(...nodes){this.children.push(...nodes);},
  replaceChildren(...nodes){children.splice(0,children.length,...nodes);},
  querySelector(selector){
   if(selector==='.coach-review-actions')return this.find('nav');
   return null;
  },
  addEventListener(name,fn){listeners[name]=fn;},
  send(name='click'){return listeners[name]?.();},
  showModal(){this.open=true;},
  close(){this.open=false;this.send('close');},
  find(wanted){
   if(this.tag===wanted)return this;
   for(const child of children){
    const found=child.find?.(wanted);
    if(found)return found;
   }
  }};
}
function mount({app,session}=game(),respond=async()=>({ok:true,json:async()=>({ok:true})})){
 const nav=element('nav'),requests=[],saved=[];
 const fetchImpl=(...args)=>{requests.push(args);return respond(...args);};
 mountSwordShare(nav,{app,session,el:element,save(){saved.push(snapshotSwordShare(app.swordShare));},fetchImpl});
 const [open,dialog]=nav.children;
 if(!open)return {app,session,nav,requests};
 const [close,submit]=dialog.find('div').children;
 const input=dialog.find('input'),status=dialog.children.find(x=>x.role==='status');
 function consent(){
  input.checked=true;
  input.send('change');
 }
 return {app,session,nav,open,dialog,input,close,submit,consent,status,requests,saved};
}
test('one independent 128-bit receipt per fresh game, no consent or request state in snapshots',()=>{
 const token=newSwordShare(entropy);
 assert.deepEqual(token,{receipt,sent:false});
 assert.notEqual(newSwordShare().receipt,newSwordShare().receipt);
 assert.equal(newSwordShare(null),null);
 assert.deepEqual(snapshotSwordShare({...token,checked:true,pending:true,replay:{}}),token);
 for(const bad of [null,{},false,{receipt,sent:1},{receipt:receipt.toUpperCase(),sent:false},{receipt:'old',sent:false}])
  assert.equal(snapshotSwordShare(bad),null);
});
test('only explicit deck groups are emitted, even for named custom lists',()=>{
 for(const key of ['white-sword','reject-blue','renruki','bleach-other','aot','steins-gate','solo-leveling','sword-art-online','rezero','other']){
  const {app,session}=game();
  const mine=app.launch.config.decks[0];
  mine.name='white-sword';
  if(['white-sword','reject-blue','renruki'].includes(key))mine.counts=list(key);
  else if(key==='bleach-other'){
   mine.counts=list('white-sword');
   mine.counts['BLC-3-009']--;
   mine.counts['BLC-3-008']++;
  }else mine.title=key==='other'?'unknown-set':key;
  app.state.packIds[0]=mine.title;
  app.state.initialCounts[0]={...mine.counts};
  const stat=swordStatSummary(app,session.label);
  assert.deepEqual(stat,{bucket:key,aiFirst:false,aiWon:true,cover:true});
 }
 const {app,session}=game();
 app.state.first=1;
 app.state.winner=session.label.winner=0;
 app.state.endReason=session.label.endReason='required-draw-empty';
 app.swordMemory={};
 assert.deepEqual(swordStatSummary(app,session.label),{bucket:'reject-blue',aiFirst:true,aiWon:false,cover:false});
});
test('unplayed, abandoned, audit, stale, restored without receipt, fallback and non-White Sword games are silent',()=>{
 for(const alter of [
  ({app})=>app.swordShare=null,
  ({app})=>app.aiFallbacks++,
  ({app})=>app.aiCompletedSteps=0,
  ({app})=>app.launch.config.whiteSwordV16=false,
  ({app})=>app.launch.config.whiteSwordV2=true,
  ({app})=>app.launch.config.id='audit-fixture',
  ({app})=>app.launch.config.difficulty='learned',
  ({app})=>app.state.status='playing',
  ({app})=>app.state.winner=null,
  ({app})=>app.state.first=4,
  ({app})=>app.state.packIds[0]='other',
  ({app})=>app.state.initialCounts[0].extra=1,
  ({app})=>app.state.initialCounts[1]=app.launch.config.decks[1].counts=list('reject-blue'),
  ({session})=>session.label.completed=false,
  ({session})=>session.label.winner=0,
  ({session,app})=>session.label.endReason=app.state.endReason='conceded',
  ({session,app})=>session.label.endReason=app.state.endReason='interrupted'
 ]){
  const fixture=game();
  alter(fixture);
  const ui=mount(fixture);
  assert.deepEqual(ui.nav.children,[]);
  assert.deepEqual(ui.requests,[]);
 }
});
test('review, personal coach consent, opening, cancelling, re-render and reload never post a result',async()=>{
 const fixture=game();
 fixture.app.coachBattle={consent:()=>true};
 const ui=mount(fixture);
 ui.open.send();
 assert.equal(ui.input.checked,false);
 assert.equal(ui.submit.disabled,true);
 await ui.submit.send();
 ui.consent();ui.close.send();
 await ui.submit.send();
 ui.open.send();
 assert.equal(ui.input.checked,false);
 ui.consent();
 const reloaded=mount(fixture);
 await ui.submit.send();
 reloaded.open.send();
 assert.equal(reloaded.input.checked,false);
 assert.equal(ui.requests.length+reloaded.requests.length,0);
 for(const signedIn of [false,null]){
  fixture.session.signedIn=signedIn;
  const guest=mount(fixture);
  guest.open.send();
  assert.equal(guest.input.disabled,true);
  guest.consent();await guest.submit.send();
  assert.equal(guest.requests.length,0);
 }
});
test('share requires a fresh opt-in and sends a single allowlisted same-origin POST, even on double click',async()=>{
 let finish;
 const ui=mount(game(),()=>new Promise(resolve=>{finish=resolve;}));
 ui.open.send();ui.consent();
 const result=ui.submit.send();
 ui.consent();
 await ui.submit.send();
 assert.equal(ui.submit.disabled,true);
 assert.equal(ui.requests.length,1);
 const [path,opts]=ui.requests[0];
 assert.equal(path,'/api/coach/white-sword-stats');
 assert.equal(opts.method,'POST');
 assert.equal(opts.credentials,'same-origin');
 assert.equal(opts.mode,'same-origin');
 assert.equal(opts.redirect,'error');
 assert.deepEqual(opts.headers,{'content-type':'application/json'});
 assert.deepEqual(JSON.parse(opts.body),{version:1,optIn:true,policy:'ws697',bucket:'reject-blue',
  aiFirst:false,aiWon:true,cover:true,receipt});
 finish({ok:true,json:async()=>({ok:true})});
 await result;
 assert.deepEqual(ui.saved,[{receipt,sent:true}]);
 const restored=mount({...ui,app:{...ui.app,swordShare:snapshotSwordShare(ui.saved[0])}});
 assert.equal(restored.open.disabled,true);
 restored.open.send();restored.consent();await restored.submit.send();
 assert.equal(restored.requests.length,0);
});
test('failure clears consent, receipt survives retries, no implicit resend or stale submission',async()=>{
 for(const code of [401,403,429,500,0,200]){
  const ui=mount(game(),async()=>{
   if(!code)throw Error('offline');
   return {ok:code===200,status:code,json:async()=>({ok:false})};
  });
  ui.open.send();ui.consent();await ui.submit.send();
  assert.equal(ui.requests.length,1);
  assert.equal(ui.saved.length,0);
  assert.equal(ui.submit.disabled,true);
  assert.equal(ui.input.checked,false);
  assert.match(ui.status.textContent,code===401?/登入/:code===429?/上限/:/送出|驗證/);
  await ui.submit.send();
  assert.equal(ui.requests.length,1);
  ui.consent();await ui.submit.send();
  assert.equal(ui.requests.length,2);
  assert.equal(ui.requests[0][1].body,ui.requests[1][1].body);
  ui.app.swordShare=newSwordShare();
  ui.consent();await ui.submit.send();
  assert.equal(ui.requests.length,2);
 }
});
test('browser integration limits sharing to solo review and invalidates human undo and manual AI rescue',()=>{
 assert.match(source,/if\(whiteSwordV16On\(\)\)app.swordShare=newSwordShare\(\)/);
 assert.match(source,/swordShare:snapshotSwordShare\(app.swordShare\)/);
 assert.match(source,/app.swordShare=snapshotSwordShare\(data.swordShare\)/);
 assert.match(source.slice(source.indexOf('function undoMove()'),source.indexOf('function manualAiStep()')),/app.swordShare=null/);
 assert.match(source.slice(source.indexOf('function manualAiStep()'),source.indexOf('function driveAi()')),/app.swordShare=null/);
 const review=source.slice(source.indexOf('function renderCoachReview'),source.indexOf('function renderAuditOpponent'));
 assert.match(review,/IS_BATTLE_PAGE&&app.swordShare&&whiteSwordV16On\(\)/);
 assert.equal(source.match(/mountSwordShare\(/g).length,1);
 assert.ok(review.includes('mountSwordShare('));
});
test('the real review handler and progress snapshot keep sharing independent of coaching and silent on re-entry',async()=>{
 const {app,session}=game();
 Object.assign(session,{marks:[],signedIn:true});
 Object.assign(app,{history:[],recordNoted:false,v16History:[],lastAiProgress:'finished',
  coachBattle:{session,consent:()=>true,snapshot:()=>({personal:'separate'})}});
 const requests=[],store=new Map();
 const ctx={app,sessionStorage:{setItem:(k,v)=>store.set(k,v)},SOLO_BATTLE_PROGRESS_KEY:'local',
  document:{body:{classList:{add(){}}}},IS_BATTLE_PAGE:true,el:element,btn:()=>element('button'),
  whiteSwordV16On:()=>true,snapshotSwordShare,mountCoachReview(){},
  mountSwordShare(nav,args){
   mountSwordShare(nav,{...args,fetchImpl:async(url,opts)=>{
    requests.push({url,stats:JSON.parse(opts.body)});
    return {ok:true,json:async()=>({ok:true})};
   }});
  }};
 const hooks=source.slice(source.indexOf('function saveBattleProgress(){'),source.indexOf('function restoreBattleProgress(){'))+
  source.slice(source.indexOf('function renderCoachReview'),source.indexOf('function renderAuditOpponent'));
 const review=new Function(...Object.keys(ctx),hooks+'\nreturn renderCoachReview;')(...Object.values(ctx));
 const target=element('main');
 review(target);
 const nav=target.find('nav');
 nav.children.at(-2).send();
 const dialog=nav.find('dialog'),input=dialog.find('input');
 input.checked=true;
 input.send('change');
 assert.equal(requests.length,0);
 await dialog.find('div').children.at(-1).send();
 assert.equal(requests.length,1);
 assert.equal(requests[0].url,'/api/coach/white-sword-stats');
 const progress=JSON.parse(store.get('local'));
 assert.deepEqual(progress.swordShare,{receipt,sent:true});
 assert.deepEqual(progress.coach,{personal:'separate'});
 assert.equal(JSON.stringify(requests).includes('personal'),false);
 app.swordShare=snapshotSwordShare(progress.swordShare);
 review(target);
 assert.equal(target.find('nav').children.at(-2).disabled,true);
 assert.equal(requests.length,1);
});
test('R113 consent shares only the existing fields with a distinct policy for a Renruki game',async()=>{
 const fixture=game(),{app}=fixture;
 app.swordRevision='ws113';
 app.launch.config.decks[0].counts=list('renruki');
 app.state.initialCounts[0]=list('renruki');
 const ui=mount(fixture);
 ui.open.send();
 assert.equal(ui.input.checked,false);
 await ui.submit.send();
 assert.equal(ui.requests.length,0);
 ui.consent();
 await ui.submit.send();
 assert.deepEqual(JSON.parse(ui.requests[0][1].body),{version:1,optIn:true,policy:'ws113',bucket:'renruki',
  aiFirst:false,aiWon:true,cover:true,receipt});
});
test('Renruki link selects random initiative without starting play or touching consent',()=>{
 const start=source.indexOf("if(mirrorToggle&&new URLSearchParams(location.search).get('ai')==='renruki-vs-white-sword'");
 const end=source.indexOf("mirrorToggle?.addEventListener('change'",start);
 assert.ok(start>0&&end>start);
 const ids={'ai-title':{},'my-title':{},'first-player':{}};
 const toggle={checked:false},other={checked:true};
 let shown=[];
 const elements={...ids,'renruki-recording':{hidden:true,append(...nodes){shown=nodes;}},
  'coach-consent':{parentElement:{label:true},checked:false},'coach-notice':{notice:true}};
 const run=new Function('mirrorToggle','whiteSwordToggle','location','designatedReady','$','document',source.slice(start,end));
 run(toggle,other,{search:'?ai=renruki-vs-white-sword'},new Set(['renruki','white-sword']),id=>elements[id],{});
 assert.deepEqual(Object.values(ids).map(x=>x.value),['white-sword','renruki','random']);
 assert.deepEqual([toggle.checked,other.checked,elements['renruki-recording'].hidden],[true,false,false]);
 assert.equal(elements['coach-consent'].checked,false);
 assert.deepEqual(shown,[{label:true},{notice:true}]);
 assert.doesNotMatch(source.slice(start,end),/setConsent|launchBattle|startGame|location\.assign/);
});
test('only a newly tagged R113 match has the new coaching version, even after restore',()=>{
 const start=source.indexOf('function coachHeaderNow(');
 const end=source.indexOf('function coachStatusText()',start);
 const app={launch:{decks:[{counts:{}}]},aiDifficulty:'hard'};
 const get=new Function('app','whiteSwordV16On','coachHeader','aiPolicyFor',
  source.slice(start,end)+'\nreturn coachHeaderNow;');
 for(const [revision,on,expected] of [['ws113',true,'white-sword-r113'],['ws113',false,'hard'],['ws697',true,'hard'],[undefined,true,'hard']]){
  app.swordRevision=revision;
  assert.equal(get(app,()=>on,h=>h,x=>x)('match').aiVersion,expected);
 }
 assert.ok(source.includes("app.swordRevision=data.swordRevision==='ws113'?'ws113':'ws697'"));
 assert.ok(source.includes("app.swordRevision==='ws697')request.legacy697=true"));
});
