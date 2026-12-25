import test from 'node:test';
import assert from 'node:assert/strict';
import {cghCatalog,CGH_STARTER} from '../dist/cgh/catalog.mjs';
import {TITLES} from '../dist/title-registry.mjs';
import {normalizeEditorCounts,editorV2Status} from '../dist/v2-editor-compat.mjs';
import {makeVisualDeckModel} from '../dist/visual-deck-builder.mjs';
import {collectSavedV2LobbyDecks,accountLobbyRows} from '../dist/universal-v2/lobby-saved-decks.mjs';
import {officialV2Pack,v2DeckReport} from '../dist/universal-v2/official-entry.mjs';
import {newUniversalMatch,dispatchUniversalAction,legalUniversalActions,universalBp} from '../dist/universal-v2/engine.mjs';
import {dispatchRoom} from '../server/domain.mjs';
const id=n=>'CGH-1-'+String(n).padStart(3,'0');
const {deck,booster,starter,ap}=cghCatalog(),{counts}=CGH_STARTER;
const cards=TITLES.find(t=>t.id==='cgh').cards;
const pack=officialV2Pack('cgh');
const search=q=>makeVisualDeckModel({cards,search:q,counts:{},titleName:'Code Geass 反叛的魯路修'}).results;
test('JP UA01BT and UA01ST: printed identities, AP cards and alternate prints',()=>{
 assert.deepEqual(deck.map(c=>c.id),Array.from({length:109},(_,i)=>id(i+1)));
 assert.deepEqual([booster.length,starter.length,deck.length,ap.length],[100,18,109,8]);
 assert.equal(starter.filter(c=>c.sets.length===2).length,9);
 assert.deepEqual(['C','U','R','SR'].map(r=>booster.filter(c=>c.rarity===r).length),[35,35,18,12]);
 assert.deepEqual(['purple','green','red'].map(k=>deck.filter(c=>c.color===k).length),[42,34,33]);
 assert.equal(new Set(deck.flatMap(c=>c.aliases)).size,146);
 assert.equal(deck.filter(c=>c.raid).length,17);
 for(const c of deck){
  assert.ok(c.source.endsWith(encodeURIComponent(c.number)));
  assert.ok(c.nameJa&&c.name&&c.deckLegal&&!c.battleReady&&!c.auto);
  assert.equal(!!c.trigger,!!c.triggerText);
  for(const alias of c.aliases)assert.deepEqual(normalizeEditorCounts('cgh',{[alias]:1}),{[c.id]:1});
 }
 for(const c of ap)assert.throws(()=>normalizeEditorCounts('cgh',{[c.id]:1}));
 assert.deepEqual(normalizeEditorCounts('cgh',{'UA01ST/CGH-1-005':2,'UA01BT/CGH-1-005_p1':2}),{[id(5)]:4});
 assert.throws(()=>normalizeEditorCounts('cgh',{'UA01ST/CGH-1-005':2,'UA01BT/CGH-1-005_p1':3}));
 assert.throws(()=>normalizeEditorCounts('cgh',{'UA01BT/CGH-1-083':2}));
 assert.throws(()=>normalizeEditorCounts('cgh',{'UA01BT/CGH-1-101':1}));
 assert.throws(()=>normalizeEditorCounts('cgh',{'CGH-2-001':1}));
 assert.throws(()=>normalizeEditorCounts('cgh',{'BLC-1-001':1}));
});
test('CGH emblem art is local, distinct and includes the printed identifiers and stats',()=>{
 assert.equal(new Set(cards.map(c=>c.image)).size,109);
 const illustrations=new Set();
 for(const c of cards){
  const svg=decodeURIComponent(c.image.split(',')[1]);
  assert.match(svg,/^<svg .*viewBox="0 0 224 314"/);
  assert.doesNotMatch(svg,/undefined|NaN|<script|<image|href="(?!#)/);
  assert.ok(svg.includes('<title>'+c.id+' · '+c.name+'</title>'));
  assert.ok(svg.includes('>AP '+c.ap+'</text>'));
  assert.ok(svg.includes('>'+c.energy+'</text>'));
  if(c.bp)assert.ok(svg.includes('>BP '+c.bp+c.bpMark));
  const icon=svg.match(/<path fill="url\(#metal\)" fill-rule="evenodd" d="([^"]+)"/);
  assert.ok(icon?.[1].length>30,c.id);
  illustrations.add(icon[1]);
 }
 assert.ok(illustrations.size>=20);
});
test('Traditional Chinese and JP search, reprints, errata and zero energy',()=>{
 assert.equal(search('UA01ST').length,18);
 assert.equal(search('ua01bt').length,100);
 assert.equal(search('預組').length,18);
 assert.equal(search('紅月卡蓮').length,4);
 assert.equal(search('朝比奈 省悟')[0].nameJa,'朝比奈 昇悟');
 assert.ok(search('魯路修').some(c=>c.id===id(103)));
 assert.ok(search('魯路修').length<cards.length);
 assert.ok(search('ルルーシュ').some(c=>c.id===id(103)));
 assert.equal(search('UA01BT/CGH-1-017_p2')[0].id,id(17));
 assert.match(deck[62].effect,/卡名含「蘭斯洛特」/);
 assert.equal(cards.every(c=>c.image.startsWith('data:image/svg+xml')),true);
 assert.deepEqual([deck[0].gen,deck[0].genMark,deck[1].energy,deck[4].gen,deck[7].gen],[1,'+',0,1,2]);
 assert.equal(cards.length,109);
});
test('UA01ST exact 50 and independent eligibility of editor, saved deck, account and battle',()=>{
 const expected={};
 for(const n of [1,2,5,8,11,15,29,30,33,101,102,103,104,105,106,107,108,109])
  expected[id(n)]=[5,11,15,101,102,104,105].includes(n)?4:2;
 assert.deepEqual(counts,expected);
 assert.deepEqual(['character','event','field'].map(t=>starter.filter(c=>c.type===t)
  .reduce((n,c)=>n+counts[c.id],0)),[40,8,2]);
 const status=editorV2Status('cgh',counts);
 assert.ok(status.ready,status.issues.join(' '));
 assert.equal(status.total,50);
 assert.equal(status.registered,109);
 assert.deepEqual(Object.keys(pack.cards).sort(),deck.map(c=>c.id));
 assert.equal(pack.cards[id(83)].maxCopies,1);
 assert.equal(v2DeckReport('cgh',counts).ok,true);
 const row={id:'d01234567890abcde',name:'UA01ST',title:'cgh',counts};
 const local=collectSavedV2LobbyDecks({getItem:key=>key==='ua-cgh-saved-v1'?JSON.stringify([row]):null});
 assert.equal(local.length,1);
 for(const r of [local[0],accountLobbyRows([row])[0]]){
  assert.equal(r.ready,true);
  assert.deepEqual(r.counts,counts);
 }
 const upgraded={...counts,[id(1)]:1,[id(7)]:1};
 assert.ok(editorV2Status('cgh',upgraded).ready);
 assert.ok(v2DeckReport('cgh',upgraded).ok);
 const unknown={...counts,[id(1)]:1,[id(110)]:1};
 assert.equal(editorV2Status('cgh',unknown).ready,false);
 assert.equal(v2DeckReport('cgh',unknown).ok,false);
 assert.equal(pack.cards[id(110)],undefined);
});
test('server restores CGH in both seats, advances a live action and hides the other hand',()=>{
 let room={code:'BCDE2345',status:'playing',revision:1,first:0,log:[],updatedAt:1,
  match:newUniversalMatch(pack,{decks:[counts,counts],first:0,seed:811}),
  seats:[0,1].map(i=>({userId:'p'+i,username:'test'+i,title:'cgh',battleCounts:counts}))};
 const repos={pruneRooms(){},loadRoom:()=>structuredClone(room),saveRoom:r=>{room=structuredClone(r);}};
 const request=(i,msg)=>dispatchRoom(repos,{code:room.code,userId:'p'+i,...msg},2+room.revision).public;
 const mine=request(0,{op:'view'}),other=request(1,{op:'view'});
 assert.ok(mine.choices.length);
 for(const c of room.match.players[0].hand)assert.ok(!JSON.stringify(other).includes('"'+c.uid+'"'));
 const previous=room.revision;
 request(0,{op:'act',index:mine.choices[0].index});
 assert.equal(room.revision,previous+1);
 assert.ok(request(0,{op:'view'}).view);
});
function greenFixture(n){
 const list={...counts,[id(42)]:3,[id(60)]:1,[id(34)]:1,[id(n)]:1};
 delete list[id(5)];list[id(11)]=2;
 let s=newUniversalMatch(pack,{decks:[list,list],first:0,seed:1091});
 while(s.phase!=='main')s=dispatchUniversalAction(pack,s,{type:'next'});
 for(const ap of s.players[0].apCards)ap.inPlay=ap.ready=true;
 const take=(side,num)=>{
  for(const zone of ['deck','hand','life']){
   const pile=s.players[side][zone],i=pile.findIndex(c=>c.cardId===id(num));
   if(i!==-1)return pile.splice(i,1)[0];
  }
  throw Error('fixture missing '+num);
 };
 const place=(p,n,line,i)=>{
  const c=take(p,n);c.ready=true;c.entryTurn=s.turn;c.fieldEntryStamp=s.nextFieldEntryStamp++;
  s.players[p][line][i]=c;return c.uid;
 };
 for(let i=0;i<3;i++)place(0,42,'energy',i);
 const event=take(0,n);s.players[0].hand.push(event);
 const playable=()=>legalUniversalActions(pack,s).find(a=>a.type==='event'&&a.uid===event.uid);
 return {s,place,playable};
}
test('CGH-1-063 Q385 / Q1119: exact name or substring, mandatory BP gate before payment',()=>{
 for(const ally of [34,60]){
  const {s,place,playable}=greenFixture(63);
  assert.ok(!playable());
  const target=place(1,102,'front',0);
  assert.ok(!playable());
  place(0,ally,'front',0);
  const after=dispatchUniversalAction(pack,s,playable());
  assert.deepEqual(after.pending.choices,[target]);
 }
});
test('CGH-1-065 Q1119: allies on energy alone are not front targets',()=>{
 const {s,place,playable}=greenFixture(65);
 assert.ok(!playable());
 const target=place(0,34,'front',0);
 const before=universalBp(pack,s,s.players[0].front[0]);
 let t=dispatchUniversalAction(pack,s,playable());
 assert.deepEqual(t.pending.choices,[target]);
 t=dispatchUniversalAction(pack,t,legalUniversalActions(pack,t).find(a=>a.uid===target));
 assert.equal(universalBp(pack,t,t.players[0].front[0]),before+3000);
});

test('editor loads and saves UA01ST, exports its 18 print codes and hands the list to V2',async()=>{
 const old=new Map(['document','window','localStorage','sessionStorage','setTimeout','fetch','confirm']
  .map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 const makeStorage=()=>{
  const m=new Map();
  return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)};
 };
 const app={innerHTML:''},toast={textContent:'',classList:{add(){},remove(){}}};
 let url='',confirms=0;
 try{
  globalThis.document={querySelector:s=>s==='#app'?app:s==='#toast'?toast:null,addEventListener(){},querySelectorAll:()=>[]};
  globalThis.window={location:{search:'',hash:'#cards',assign:u=>url=u},scrollX:0,scrollY:0,scrollTo(){}};
  globalThis.localStorage=makeStorage();globalThis.sessionStorage=makeStorage();
  globalThis.fetch=async()=>({ok:false,status:401});
  globalThis.confirm=()=>{confirms++;return false;};
  globalThis.setTimeout=()=>0;
  await import('../dist/v2-deck-editor.mjs?cgh-integration');
  const click=dataset=>app.onclick({target:{closest:s=>s==='button'?{dataset,disabled:false}:null}});
  click({action:'pickTitle'});click({title:'cgh'});
  assert.ok(app.innerHTML.includes('data-action="loadCghStarter"'));
  assert.equal((app.innerHTML.match(/class="vdb-card-name" data-inspect=/g)||[]).length,109);
  click({action:'loadCghStarter'});
  assert.deepEqual(JSON.parse(localStorage.getItem('ua-cgh-draft-v1')),counts);
  assert.equal(confirms,0);
  click({inspect:id(107)});
  assert.ok(app.innerHTML.includes('日版官方資料')&&app.innerHTML.includes('預組收錄 2 張'));
  assert.ok(app.innerHTML.includes('日版官方卡頁未列個別問答'));
  assert.ok(app.innerHTML.includes('紅蓮貳式 卡面'));
  assert.ok(app.innerHTML.includes('https://rugiacreation.com/ua/search?Find1=CGH-1-107&amp;Name=HK'));
  click({action:'dismiss'});click({inspect:id(40)});
  for(const q of ['Q123','Q124','Q125'])assert.ok(app.innerHTML.includes('<summary>'+q));
  const open=app.innerHTML;
  app.onclick({target:{closest:s=>s==='.cgh-detail'||s==='.arena-card-detail-backdrop'?{}:null}});
  assert.equal(app.innerHTML,open);
  click({action:'dismiss'});click({inspect:id(63)});
  assert.ok(app.innerHTML.includes('Q385')&&app.innerHTML.includes('日版勘誤')&&app.innerHTML.includes('日版官方資料'));
  click({action:'dismiss'});click({action:'visualExport'});
  assert.equal((app.innerHTML.match(/xUA01ST\/CGH-1-/g)||[]).length,18);
  click({action:'dismiss'});click({action:'saveDeck'});
  const stored=JSON.parse(localStorage.getItem('ua-cgh-saved-v1'))[0];
  assert.deepEqual(stored.counts,counts);
  click({action:'loadCghStarter'});
  assert.equal(confirms,1);
  click({action:'v2Play'});
  assert.equal(url,'/universal-v2-preview.html');
  const list=JSON.parse(sessionStorage.getItem('ua-v2-editor-deck-v1'));
  assert.equal(list.title,'cgh');assert.deepEqual(list.counts,counts);
 }finally{
  // Let the asynchronous account lookup complete while the DOM is still installed.
  await new Promise(resolve=>setImmediate(resolve));
  for(const [key,d] of old)if(d)Object.defineProperty(globalThis,key,d);else delete globalThis[key];
 }
});
