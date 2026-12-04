import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {TITLES} from '../dist/title-registry.mjs';
import {BLEACH_GREEN_V2_COUNTS} from '../dist/universal-v2/preview-real-decks.mjs';
import {LEGACY_DECK_KEYS,V2_EDITOR_TRANSFER_KEY,normalizeEditorCounts,toV2Counts,editorV2Status,registeredPackForEditor}
 from '../dist/v2-editor-compat.mjs';
import {officialV2Pack,practiceDeck,rezeroSet1PracticeDeck,steinsGatePracticeDeck,rnkPracticeDeck} from '../dist/universal-v2/official-entry.mjs';
import {renderVisualDeckBuilder} from '../dist/visual-deck-builder.mjs';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
test('six-title production editor cannot load old battle engine or old app script',()=>{
 const html=read('../dist/index.html'),code=read('../dist/v2-deck-editor.mjs');
 assert.match(html,/src="v2-deck-editor\.mjs/);
 assert.doesNotMatch(html,/src="app\.mjs/);
 for(const dependency of ['engine.mjs','match-runtime.mjs','ttg-core-match.mjs','solo-match.mjs','ai-v2.mjs'])
  assert.doesNotMatch(code,new RegExp("from ['\"][^'\"]*"+dependency.replace('.','\\.')+"['\"]"));
 assert.match(read('../vercel.json'),/online\.html/);
 assert.equal(TITLES.length,23);
 const gimCards=TITLES.find(t=>t.id==='gim').cards;
 assert.equal(gimCards.filter(card=>card.id.startsWith('GIM-1-')).length,80);
 assert.equal(gimCards.filter(card=>card.id.startsWith('GIM-2-')).length,70);
 assert.equal(gimCards.length,150);
 assert.equal(TITLES.find(t=>t.id==='gim').playable,true);
 assert.equal(TITLES.find(t=>t.id==='gim').label,'學園偶像大師');
 assert.equal(TITLES.find(t=>t.id==='dgm').cards.length,80);
 assert.equal(TITLES.find(t=>t.id==='mgs').cards.length,186);
 assert.equal(TITLES.find(t=>t.id==='mgs').playable,false);
 assert.equal(TITLES.find(t=>t.id==='mgs').label,'〈物語〉系列');
 assert.equal(TITLES.find(t=>t.id==='dgm').playable,false);
 assert.equal(TITLES.find(t=>t.id==='steins-gate').cards.length,80);
 assert.equal(TITLES.find(t=>t.id==='madoka').cards.length,186);
 assert.equal(TITLES.find(t=>t.id==='madoka').playable,false);
 assert.equal(TITLES.find(t=>t.id==='inuyasha').cards.length,80);
 assert.equal(TITLES.find(t=>t.id==='inuyasha').playable,false);
 assert.equal(TITLES.find(t=>t.id==='kjn').cards.length,80);
 assert.equal(TITLES.find(t=>t.id==='kjn').playable,false);
 assert.equal(TITLES.find(t=>t.id==='aot').cards.length,186);
 assert.equal(TITLES.find(t=>t.id==='aot').playable,false);
 assert.equal(TITLES.find(t=>t.id==='kmr').cards.length,216);
 assert.equal(TITLES.find(t=>t.id==='kmr').playable,false);
 assert.equal(TITLES.find(t=>t.id==='csm').cards.length,80);
 assert.equal(TITLES.find(t=>t.id==='csm').playable,false);
 assert.equal(TITLES.find(t=>t.id==='imc').cards.length,113);
 assert.equal(TITLES.find(t=>t.id==='imc').playable,true);
 assert.equal(TITLES.find(t=>t.id==='imc').cards.every(card=>card.battleReady===false&&card.deckLegal===true),true);
 assert.equal(TITLES.find(t=>t.id==='mha').cards.filter(card=>card.id.startsWith('MHA-1-')).length,109);
 assert.equal(TITLES.find(t=>t.id==='mha').cards.length,196);
 assert.equal(TITLES.find(t=>t.id==='mha').playable,true);
 assert.equal(TITLES.find(t=>t.id==='mha').cards.every(card=>card.battleReady===false&&card.playable===false&&card.deckLegal===true),true);
 assert.equal(new Set(TITLES.find(t=>t.id==='mha').cards.map(card=>card.id)).size,196);
 const rnk=TITLES.find(t=>t.id==='rnk');
 assert.equal(rnk.label,'浪客劍心');
 assert.equal(rnk.playable,true);
 assert.equal(rnk.cards.length,114);
 assert.equal(new Set(rnk.cards.map(card=>card.id)).size,114);
 assert.equal(rnk.cards.filter(card=>card.id.startsWith('RNK-1-')).length,113);
 assert.equal(rnk.cards.some(card=>card.id==='RNK-P-001'),true);
 assert.equal(rnk.cards.every(card=>card.battleReady===false&&card.playable===false&&card.deckLegal===true&&card.image),true);
});
test('old browser keys remain the backing stores, not deleted or migrated destructively',()=>{
 assert.deepEqual(LEGACY_DECK_KEYS.bleach,['bleach-arena-deck-v1','bleach-arena-saved-decks-v1']);
 assert.deepEqual(LEGACY_DECK_KEYS['gurren-lagann'],['ua-ttg-draft-v1','ua-ttg-saved-v1']);
 assert.deepEqual(LEGACY_DECK_KEYS.rezero,['ua-rez-draft-v1','ua-rez-saved-v1']);
 assert.deepEqual(LEGACY_DECK_KEYS.rnk,['ua-rnk-draft-v1','ua-rnk-saved-v1']);
 const cards=normalizeEditorCounts('bleach',{'034':4});
 assert.equal(cards['034'],4);
 assert.equal(toV2Counts('bleach',cards)['BLC-1-034'],4);
});
test('real supported V2 Bleach 50-card deck can be used, unlike a legacy auto-only card',()=>{
 const editor=normalizeEditorCounts('bleach',BLEACH_GREEN_V2_COUNTS);
 const status=editorV2Status('bleach',editor);
 assert.equal(status.total,50);
 assert.equal(status.ready,true,status.issues.join('；'));
 assert.equal(status.registered,276);
 const supported=registeredPackForEditor('bleach');
 assert.ok(supported?.cards['BLC-1-067']);
 const catalogue=TITLES.find(t=>t.id==='bleach').cards;
 assert.equal(catalogue.every(c=>status.supported.has(c.id)),true);
 const bad=editorV2Status('bleach',{'NO-SUCH':4});
 assert.equal(bad.ready,false);
 assert.ok(bad.issues.some(x=>x.includes('卡號或張數不合法')));
});
test('Tengen Toppa 81 and Re:Zero set 1 can start production V2; regular Vol.2 cards are registered',()=>{
 assert.equal(TITLES.find(t=>t.id==='rezero').cards.length,186);
 const ttg=editorV2Status('gurren-lagann',practiceDeck(registeredPackForEditor('gurren-lagann'),{color:'red'}));
 assert.equal(ttg.registered,81);
 assert.equal(ttg.ready,true,ttg.issues.join('；'));
 const thin=editorV2Status('rezero',{'REZ-1-001':4});
 assert.equal(thin.ready,false);
 assert.equal(thin.registered,186);
 assert.ok(thin.issues.every(x=>!x.includes('尚未接入正式 V2')));
 const set1=rezeroSet1PracticeDeck();
 const ready=editorV2Status('rezero',set1.counts);
 assert.equal(ready.ready,true,ready.issues.join('；'));
 assert.ok(Object.keys(ready.counts).every(id=>id.startsWith('REZ-1-')));
 const mixed=editorV2Status('rezero',{'REZ-1-001':46,'REZ-2-001':4});
 assert.equal(mixed.ready,false);
 assert.equal(mixed.supported.has('REZ-2-001'),true);
 assert.ok(mixed.issues.every(x=>!x.includes('尚未完整移植')));
 const stg=steinsGatePracticeDeck();
 const stgReady=editorV2Status('steins-gate',stg.counts);
 assert.equal(stgReady.ready,true,stgReady.issues.join('；'));
 assert.equal(stgReady.registered,80);
 const stgShort=editorV2Status('steins-gate',{'STG-1-011':4});
 assert.equal(stgShort.ready,false);
 assert.ok(stgShort.issues.some(x=>x.includes('4/50')));
 assert.ok(stgShort.issues.every(x=>!x.includes('尚未完整移植')));
});
test('V2 match reads precise custom deck handoff and revalidates before play',()=>{
 const source=read('../dist/universal-v2-preview.mjs');
 assert.ok(source.includes('V2_EDITOR_TRANSFER_KEY'));
 assert.ok(source.includes('validateUniversalDeck(pack,counts)'));
 assert.ok(source.includes('registeredV2TitlePack(raw.title)'));
 assert.ok(source.includes("const value='editor-v2-mine'"));
 assert.equal(V2_EDITOR_TRANSFER_KEY,'ua-v2-editor-deck-v1');
});
test('visual builder marks V2 status instead of legacy auto and guards play button',async()=>{
 const {renderVisualDeckBuilder}=await import('../dist/visual-deck-builder.mjs');
 const t=TITLES.find(t=>t.id==='bleach');
 const a=t.cards[0];
 const props={titles:TITLES,titleId:'bleach',ready:true,tab:'pick',search:'',type:'all',color:'all',energy:'all',counts:{[a.id]:1},name:'Test',nameId:'x',savedId:'y',savedOptions:[],saveAction:'saveDeck',newAction:'newDeck',issues:['only draft'],v2SupportedIds:new Set(),v2Ready:false};
 const html=renderVisualDeckBuilder(props);
 assert.match(html,/V2 尚未移植/);
 assert.match(html,/data-action="v2Play" disabled/);
 assert.doesNotMatch(html,/可自動結算/);
 const readyHtml=renderVisualDeckBuilder({...props,v2SupportedIds:new Set([a.id]),v2Ready:true,issues:[]});
 assert.match(readyHtml,/data-action="v2Play"/);
 assert.doesNotMatch(readyHtml,/data-action="v2Play" disabled/);
});

test('standalone browser editor boots without legacy runtime and preserves TTG drafts',async()=>{
 const memory=new Map([['bleach-arena-deck-v1',JSON.stringify({'034':4})]]);
 const app={innerHTML:'',onclick:null},toast={textContent:'',classList:{add(){},remove(){}}};
 const bySel={'#app':app,'#toast':toast};
 const originalTimer=globalThis.setTimeout;
 globalThis.document={querySelector:s=>bySel[s]||null,addEventListener(){}};
 globalThis.localStorage={getItem:k=>memory.get(k)||null,setItem:(k,v)=>memory.set(k,v)};
 globalThis.sessionStorage={getItem:k=>memory.get(k)||null,setItem:(k,v)=>memory.set(k,v),removeItem:k=>memory.delete(k)};
 globalThis.window={location:{assign(){}},scrollTo(){}};
 globalThis.setTimeout=()=>0;
 try{
  await import('../dist/v2-deck-editor.mjs?run-browser-smoke');
  assert.match(app.innerHTML,/我的牌組/);
  assert.match(app.innerHTML,/分享列表/);
  assert.match(app.innerHTML,/建立新牌組/);
  assert.doesNotMatch(app.innerHTML,/data-builder-count=/);
  const click=dataset=>app.onclick({target:{closest:()=>({dataset,disabled:false})}});
  click({action:'pickTitle'});
  assert.match(app.innerHTML,/先選擇卡牌作品/);
  click({title:'gurren-lagann'});
  assert.match(app.innerHTML,/Universal V2/);
  assert.match(app.innerHTML,/data-builder-count="TTG-1-/);
  click({builderCount:'TTG-1-001',delta:'1'});
  assert.equal(JSON.parse(memory.get('ua-ttg-draft-v1'))['TTG-1-001'],1);
  click({action:'backLibrary'});
  assert.match(app.innerHTML,/data-deck-open="draft:gurren-lagann"/);
  click({deckOpen:'draft:gurren-lagann'});
  assert.match(app.innerHTML,/牌組詳情/);
  assert.match(app.innerHTML,/編輯牌組/);
  assert.doesNotMatch(app.innerHTML,/data-builder-count=/);
  click({action:'editDeck'});
  assert.match(app.innerHTML,/Universal V2/);
  assert.match(app.innerHTML,/data-builder-count="TTG-1-/);
  click({builderTab:'overview'});
  assert.match(app.innerHTML,/vdb-count-badge">×1/);
  assert.equal(JSON.parse(memory.get('bleach-arena-deck-v1'))['034'],4);
 }finally{
  globalThis.setTimeout=originalTimer;
  delete globalThis.document;delete globalThis.localStorage;delete globalThis.sessionStorage;delete globalThis.window;
 }
});
test('Rurouni Kenshin is listed in the picture deck builder and can start an official match',()=>{
 const title=TITLES.find(t=>t.id==='rnk');
 const pack=registeredPackForEditor('rnk');
 assert.equal(pack.id,'rnk');
 assert.equal(Object.keys(pack.cards).length,114);
 assert.equal(Object.keys(officialV2Pack('rnk').cards).length,114);
 const four=normalizeEditorCounts('rnk',{'RNK-1-010':4,'RNK-P-001':1});
 assert.equal(four['RNK-1-010'],4);
 const status=editorV2Status('rnk',four);
 assert.equal(status.registered,114);
 assert.equal(status.ready,false);
 assert.ok(status.issues.some(issue=>issue.includes('5/50')));
 const practice=rnkPracticeDeck();
 const ready=editorV2Status('rnk',practice.counts);
 assert.equal(ready.ready,true,ready.issues.join('；'));
 assert.equal(ready.total,50);
 const picker=renderVisualDeckBuilder({
  titles:TITLES.map(item=>({id:item.id,label:item.label,cards:item.id==='rnk'?item.cards:item.cards.slice(0,1)})),
  titleId:'rnk',ready:false
 });
 assert.match(picker,/data-title="rnk"/);
 assert.match(picker,/浪客劍心/);
 assert.match(picker,/114 種已收錄卡牌/);
 const kenshin=title.cards.find(card=>card.id==='RNK-1-010');
 const promo=title.cards.find(card=>card.id==='RNK-P-001');
 const editor=renderVisualDeckBuilder({
  titles:[title],titleId:'rnk',ready:true,tab:'pick',counts:{},
  v2SupportedIds:status.supported,issues:status.issues
 });
 assert.match(editor,/data-card-id="RNK-1-010"/);
 assert.match(editor,/data-card-id="RNK-P-001"/);
 assert.match(editor,new RegExp(kenshin.image.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')));
 assert.match(editor,/多色/);
 assert.ok(promo.image.includes('UAPR_RNK-P-001'));
 const battle=renderVisualDeckBuilder({
  titles:[title],titleId:'rnk',ready:true,tab:'overview',counts:practice.counts,
  v2SupportedIds:ready.supported,v2Ready:ready.ready,issues:ready.issues
 });
 assert.match(battle,/data-action="v2Play"\s+class="arena-battle">測試對戰/);
 assert.doesNotMatch(battle,/data-action="v2Play" disabled/);
});
