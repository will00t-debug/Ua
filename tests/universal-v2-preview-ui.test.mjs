import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {isExactLegal,uiActor,uiCardLabel,uiActionLabel,
 uiActionGroup,visibleActionsForCard,V2_TITLE_LABELS,
 pendingChoiceCards,inspectedPendingChoiceCards,visiblePendingChoiceCards,pendingChoiceCaption} from '../dist/universal-v2/preview-actions.mjs';
import {verifiedBleachPurplePilotDeck,verifiedTtgRedPilotDeck} from '../dist/universal-v2/verified-real-decks.mjs';
import {newUniversalMatch,legalUniversalActions,dispatchUniversalAction,
 universalPublicView,universalPrivateChoices,assertUniversalMatch} from '../dist/universal-v2/engine.mjs';
const [mine,foe]=[verifiedTtgRedPilotDeck(),verifiedBleachPurplePilotDeck()];
const packs=[mine.pack,foe.pack];
const fresh=(first=0)=>newUniversalMatch(packs,{decks:[mine.counts,foe.counts],first,seed:3001});
const source=path=>readFileSync(fileURLToPath(new URL(path,import.meta.url)),'utf8');
test('V2 standalone preview is never injected into existing production index and references shipped mobile assets',()=>{
 const existing=source('../dist/index.html'),page=source('../dist/universal-v2-preview.html');
 const script=source('../dist/universal-v2-preview.mjs'),css=source('../dist/universal-v2-legacy.css');
 assert.ok(!existing.includes('universal-v2-preview'));
 assert.match(source('../dist/universal-v2-battle.html'),/id="match-view"/);
 assert.doesNotMatch(page,/id="match-view"/);
 assert.ok(page.includes('<meta name="robots" content="noindex,nofollow,noarchive">'));
 for(const asset of ['universal-v2-legacy.css','universal-v2-preview.mjs'])assert.ok(page.includes(asset));
 for(const id of ['my-title','ai-title','ai-level','first-player','start-game'])
  assert.ok(page.includes('id="'+id+'"'));
 assert.match(css,/@media\(max-width:620px\)/);
 assert.match(script,/dispatchUniversalAction\(app.packs,app.state,a,\{actor:0\}\)/);
 assert.match(script,/uiActor\(app.state\)===1/);
 assert.match(script,/universalPrivateChoices\(app.packs,s,0\)/);
 assert.ok(!page.includes('apiKey'));
 assert.doesNotMatch(page,/id="match-seed"|牌序種子/);
});
test('UI presenter only allows actions copied from real per-turn legal options',()=>{
 const s=fresh(),legal=legalUniversalActions(packs,s);
 assert.ok(legal.some(x=>x.type==='next'));
 assert.ok(legal.every(x=>['next','extraDraw'].includes(x.type)),
  'start phase may allow AP-paid extra draw besides next');
 assert.ok(isExactLegal({type:'next'},legal));
 assert.ok(!isExactLegal({type:'attack',uid:'0-99'},legal));
 assert.ok(!isExactLegal({type:'next',uid:'hidden'},legal));
 assert.ok(!isExactLegal({type:'move',uid:'1-2',slot:0},legal));
 assert.equal(uiActor(s),0);
 assert.equal(uiActionLabel(legal[0]),'前進下一階段／結束回合');
 assert.equal(uiActionGroup({type:'raid',uid:'0-1'}),'card');
 assert.equal(uiActionGroup({type:'chooseBlock',uid:null}),'pending');
 assert.deepEqual(visibleActionsForCard(legal,'0-2'),[]);
});
test('UI must not materialize opponent hand or deck card identities from public view',()=>{
 const s=fresh(),view=universalPublicView(packs,s,0);
 assert.equal(view.players[1].hand,null);
 assert.equal(view.players[1].handCount,7);
 assert.equal(view.players[1].deckCount,36);
 assert.equal(view.players[0].hand.length,7);
 assert.equal(universalPrivateChoices(packs,s,1),null);
 assert.equal(assertUniversalMatch(packs,s),true);
 assert.equal(V2_TITLE_LABELS['gurren-lagann'],'天元突破');
});
test('first player/actor logic changes at pending without inferring action owner from active turn',()=>{
 let s=fresh(0);
 for(let i=0;i<2;i++)s=dispatchUniversalAction(packs,s,{type:'next'});
 // An AI can become the actor during a blocked hit even on human attack turn.
 const samples=Object.entries(s.players[0].deck);
 assert.ok(samples.length>1);
 const pending={...s,pending:{kind:'block',player:1},phase:'attack'};
 assert.equal(uiActor(pending),1);
 assert.equal(uiActor(s),0);
});
test('card labels use the correct player title pack, even with identical printed IDs across title sources',()=>{
 let s=fresh();
 const self=s.players[0].hand[0],enemy=s.players[1].hand[0];
 assert.equal(uiCardLabel(packs,s,self.uid),mine.pack.cards[self.cardId].name);
 assert.equal(uiCardLabel(packs,s,enemy.uid),foe.pack.cards[enemy.cardId].name);
 assert.match(uiActionLabel({type:'play',uid:self.uid,line:'energy',slot:2},{pack:packs,state:s}),/能源線 3/);
 assert.equal(uiActionLabel({type:'chooseTrigger',mode:'skip'}),'不使用此觸發');
 assert.equal(uiActionLabel({type:'chooseOwnBounce',uid:self.uid},{pack:packs,state:s}),
  '將 '+mine.pack.cards[self.cardId].name+' 返回手牌');
});

test('mobile board shares one prevalidated legal set per render and freezes selected AI difficulty',()=>{
 const script=source('../dist/universal-v2-preview.mjs');
 const slots=script.split('function legacySlot(')[1]?.split('function legacyLine(')[0];
 assert.ok(slots);
 assert.ok(!slots.includes('legalUniversalActions('),
  'classic V2 board must reuse one validated legal list per render');
 assert.match(script,/legal=legalUniversalActions\(app.packs,s\)/);
 assert.match(script,/legacyPlayer\(v,1,legal,choice\)/);
 assert.match(script,/legacyPlayer\(v,0,legal,choice\)/);
 assert.match(script,/legacyCommands\(legal\)/);
 assert.match(script,/pendingDialog\(legal,v\)/);
 assert.match(script,/app.aiDifficulty=\$\('ai-level'\).value/);
 assert.match(script,/difficulty:app.aiDifficulty/);
 assert.match(script,/publicPreviewActionLabel\(app.packs,previous,app.state,choice,1\)/);
 assert.match(script,/window.confirm\('除錯重播檔包含/);
 assert.match(script,/app.replay=undo.replay/);
});


test('discard and other legal selections display only viewer-visible hand/outside artwork',()=>{
 const s=fresh(),view=universalPublicView(packs,s,0);
 const own=view.players[0].hand[0];
 const second=view.players[0].hand[1];
 const hiddenOpponentHand=s.players[1].hand[0];
 assert.deepEqual(visiblePendingChoiceCards(view,{type:'chooseDiscard',uid:own.uid}),
  [{cardId:own.cardId,side:0}]);
 assert.deepEqual(visiblePendingChoiceCards(view,{type:'chooseDiscard',uids:[own.uid,second.uid]}),
  [{cardId:own.cardId,side:0},{cardId:second.cardId,side:0}]);
 assert.deepEqual(visiblePendingChoiceCards(view,{type:'chooseDiscard',uid:hiddenOpponentHand.uid}),[],
  'never resolve an opponent hidden hand UID');
 assert.deepEqual(visiblePendingChoiceCards(view,{type:'chooseDiscard',uid:null}),[]);
 const visibleOutside={players:[{hand:view.players[0].hand,outside:[]},
  {hand:null,outside:[{uid:'1-public',cardId:'PUBLIC-001'}]}]};
 assert.deepEqual(visiblePendingChoiceCards(visibleOutside,{type:'chooseOutsideRecovery',uid:'1-public'}),
  [{cardId:'PUBLIC-001',side:1}]);
 assert.deepEqual(visiblePendingChoiceCards({players:[{hand:[],outside:[]},
  {hand:[{uid:'1-secret',cardId:'SECRET-001'}],outside:[]}]},
  {type:'chooseDiscard',uid:'1-secret'}),[]);
 const script=source('../dist/universal-v2-preview.mjs');
 assert.match(script,/visiblePendingChoiceCards\(view,action\)/);
 assert.match(script,/visiblePendingChoiceCards\(view,row.action\)/);
});

test('hand and deck prompts show private card art and leave the legal action unchanged',()=>{
 const script=source('../dist/universal-v2-preview.mjs');
 const css=source('../dist/universal-v2-legacy.css');
 const battle=source('../dist/universal-v2-battle.css');
 const body=script.split('function pendingChoiceControl(')[1]?.split('function pendingDialog(')[0];
 assert.ok(body);
 assert.match(body,/pendingChoiceCards\(option\)/);
 assert.match(body,/choicePicture\(card\.cardId,card\.name,card\.side\)/);
 assert.match(body,/onClick:\(\)=>applyAction\(action\)/);
 assert.doesNotMatch(body,/action\.card|action\.image|action\.src/);
 assert.match(script,/class:'choice-card recommended'/);
 assert.match(script,/choice-gallery/);
 assert.match(script,/mountPendingOverlay\(overlay\)/);
 assert.match(script,/v2-pending-overlay/);
 assert.match(script,/function triggerBoard\(/);
 assert.match(script,/這張觸發已經公開，對手也能看到/);
 assert.match(script,/if\(app\.state\?\.pending\)return null/);
 assert.match(script,/if\(revealed\)mountTriggerOverlay\(revealed\)/);
 assert.match(css,/\.action-list\.choice-gallery/);
 assert.match(css,/button\.choice-card/);
 assert.match(battle,/dialog\.pending/);
 assert.deepEqual(pendingChoiceCards(null),[]);
 assert.deepEqual(pendingChoiceCards({action:{type:'chooseDiscardGate',uid:null}}),[]);
 assert.deepEqual(pendingChoiceCards({
  card:{cardId:'BLC-1-001',name:'更木 劍八',color:'green',image:'https://evil.example/a.png'}
 }),[{cardId:'BLC-1-001',name:'更木 劍八',color:'green'}]);
 assert.deepEqual(pendingChoiceCards({
  cards:[{cardId:'A',name:'甲'},{cardId:'B',name:'乙',color:'purple'}],
  card:{cardId:'ignored',name:'不要用這張'}
 }),[{cardId:'A',name:'甲',color:''},{cardId:'B',name:'乙',color:'purple'}]);
 assert.equal(pendingChoiceCaption('棄 更木 劍八 支付成本',['更木 劍八']),'棄 支付成本');
 assert.equal(pendingChoiceCaption('將 京樂 春水 加入手牌',['京樂 春水']),'將 加入手牌');
 assert.equal(pendingChoiceCaption('將 甲 放到牌組上面',['甲']),'將 放到牌組上面');
 assert.equal(pendingChoiceCaption('將 甲 放到場外',['甲']),'將 放到場外');
 assert.equal(pendingChoiceCaption('不支付成本',[]),'');
 assert.equal(pendingChoiceCaption('保留在牌庫頂',['更木 劍八']),'保留在牌庫頂');
 assert.equal(pendingChoiceCaption('棄 指定卡片 支付成本',['更木 劍八']),'棄 指定卡片 支付成本');
});

test('a trait BP bonus is labeled as that bonus, and a REST choice is not labeled as leaving',()=>{
 const s=fresh();
 const self=s.players[0].hand[0];
 const name=mine.pack.cards[self.cardId].name;
 const buffState={...s,pending:{kind:'effect-buff-trait',bp:1000,player:0}};
 const buff=uiActionLabel({type:'chooseTraitBuff',uid:self.uid},{pack:packs,state:buffState});
 assert.equal(buff,'本回合使 '+name+' BP＋1000');
 assert.equal(pendingChoiceCaption(buff,[name]),'本回合使 BP＋1000');
 assert.equal(uiActionLabel({type:'chooseTraitBuff',uid:null},{pack:packs,state:buffState}),'不增加 BP');
 const impact={...s,pending:{kind:'effect-buff-trait',impactPlus:1,player:0}};
 assert.equal(uiActionLabel({type:'chooseTraitBuff',uid:self.uid},{pack:packs,state:impact}),
  '本回合使 '+name+' 衝擊＋1');
 const rest={...s,pending:{kind:'effect-rest-bp',player:0}};
 assert.equal(uiActionLabel({type:'chooseRestBp',uid:self.uid},{pack:packs,state:rest}),
  '使 '+name+' 休息');
 assert.equal(uiActionLabel({type:'chooseRestBp',uid:null},{pack:packs,state:rest}),'不使角色休息');
 const skipNext={...s,pending:{kind:'effect-rest-bp',restTarget:false,player:0}};
 assert.equal(uiActionLabel({type:'chooseRestBp',uid:self.uid},{pack:packs,state:skipNext}),
  '使 '+name+' 跳過下次活動');
 assert.equal(uiActionLabel({type:'chooseRestBp',uid:null},{pack:packs,state:skipNext}),'不跳過下次活動');
 assert.equal(uiActionLabel({type:'chooseRetireAtMost',uid:self.uid},{pack:packs,state:s}),
  '使 '+name+' 退場');
});

test('choice labels name the result the resolver actually applies',()=>{
 const s=fresh();
 const self=s.players[0].hand[0];
 const name=mine.pack.cards[self.cardId].name;
 const ctx=pending=> ({pack:packs,state:{...s,pending}});
 assert.equal(uiActionLabel({type:'chooseTrigger',mode:'colorRetire',uid:self.uid},ctx({})),
  'COLOR：使 '+name+' 退場');
 assert.equal(pendingChoiceCaption('COLOR：使 '+name+' 退場',[name]),'COLOR：使 退場');
 assert.equal(uiActionLabel({type:'chooseTrigger',mode:'colorBounce',uid:self.uid},ctx({})),
  'COLOR：將 '+name+' 返回手牌');
 assert.equal(uiActionLabel({type:'chooseTrigger',mode:'getDeploy',line:'front',slot:0},ctx({})),
  '改以休息狀態登場 · 前線 1');
 assert.equal(uiActionLabel({type:'chooseTrigger',mode:'swapGet'},ctx({})),'改為加入手牌');
 assert.equal(uiActionLabel({type:'chooseTrigger',mode:'active',uid:self.uid},ctx({})),
  '使 '+name+' 活動，本回合 BP＋3000');
 const retire=ctx({kind:'effect-retire-bp',player:0});
 assert.equal(uiActionLabel({type:'chooseRetireBp',uid:self.uid},retire),'使 '+name+' 退場');
 assert.equal(uiActionLabel({type:'chooseRetireBp',uid:null},retire),'不使角色退場');
 const removed=ctx({kind:'effect-retire-bp',destination:'removed',player:0});
 assert.equal(uiActionLabel({type:'chooseRetireBp',uid:self.uid},removed),'將 '+name+' 移入移除區');
 assert.equal(uiActionLabel({type:'chooseRetireBp',uid:null},removed),'不移入移除區');
 const many=ctx({kind:'effect-target-many',bp:2000,player:0});
 assert.equal(uiActionLabel({type:'chooseTargetMany',uid:self.uid},many),'本回合使 '+name+' BP－2000');
 assert.equal(uiActionLabel({type:'chooseTargetMany',uid:null},many),'完成目標選擇');
 assert.equal(uiActionLabel({type:'chooseEitherBuff',uid:self.uid},ctx({bp:2000})),
  '選擇 '+name+'，本回合 BP＋2000');
 assert.equal(uiActionLabel({type:'chooseMainBuff',uid:self.uid},ctx({bp:1000})),
  '指定 '+name+'，本回合 BP＋1000');
 assert.equal(uiActionLabel({type:'chooseNameOrTraitBuff',uid:self.uid},ctx({bp:1000})),
  '本回合使 '+name+' BP＋1000');
 assert.equal(uiActionLabel({type:'choosePeekBuff',uid:self.uid},ctx({bp:1500})),
  '本回合使 '+name+' BP＋1500');
 assert.equal(uiActionLabel({type:'chooseScaleBuff',uid:self.uid},ctx({bp:500})),
  '本回合使 '+name+' BP＋500');
 assert.equal(uiActionLabel({type:'chooseRemovedSelfGrant',uid:self.uid},ctx({bp:2000,impact:2})),
  '將 '+name+' 放到場外，並獲得 BP＋2000 與衝擊 2');
 const scaled=ctx({kind:'effect-buff-own',bp:1000,scaleName:name,scaledBp:3000,player:0});
 assert.equal(uiActionLabel({type:'chooseOwnBuff',uid:self.uid},scaled),
  '本回合使 '+name+' BP＋3000');
 const lasting=ctx({kind:'effect-buff-own',bp:1000,untilName:name,player:0});
 assert.equal(uiActionLabel({type:'chooseOwnBuff',uid:self.uid},lasting),
  '直到下一次自己的回合開始使 '+name+' BP＋1000');
 const impactOnly=ctx({kind:'effect-buff-own',impactOnly:1,player:0});
 assert.equal(uiActionLabel({type:'chooseOwnBuff',uid:self.uid},impactOnly),'使 '+name+' 獲得衝擊');
 assert.equal(uiActionLabel({type:'chooseOwnBuff',uid:null},impactOnly),'不給予衝擊');
 const rested=ctx({kind:'effect-rest-bp',skipNextActive:true,thenDraw:1,player:0});
 assert.equal(uiActionLabel({type:'chooseRestBp',uid:self.uid},rested),
  '使 '+name+' 休息，下一次不活動，並抽 1 張');
 assert.equal(uiActionLabel({type:'chooseMoveOppFront',uid:self.uid},
  ctx({kind:'effect-move-opp-cap',player:0})),'移動 '+name);
 assert.equal(uiActionLabel({type:'chooseTarget',uid:self.uid},ctx({bp:3000})),
  '本回合使 '+name+' BP－3000');
 assert.equal(uiActionLabel({type:'chooseAnyBuff',uid:self.uid},ctx({bp:1000})),
  '本回合使 '+name+' BP＋1000');
 assert.equal(uiActionLabel({type:'chooseOtherTraitBuff',uid:null},ctx({bp:1000})),'不提高 BP');
 assert.equal(uiActionLabel({type:'chooseActiveTraitBuff',uid:self.uid},ctx({bp:1000})),
  '使 '+name+' 活動，本回合 BP＋1000');
 const bounce=ctx({player:0,min:1,names:['不存在的名字']});
 assert.equal(uiActionLabel({type:'chooseNamedOutsideBounceRetire',uid:self.uid},bounce),
  '將 '+name+' 返回手牌');
 const outside={...s,players:s.players.map((p,i)=>i?p:{...p,outside:[{uid:'0-out',cardId:self.cardId}]})};
 const retireNow={pack:packs,state:{...outside,pending:{player:0,min:1,names:[name]}}};
 assert.equal(uiActionLabel({type:'chooseNamedOutsideBounceRetire',uid:self.uid},retireNow),
  '使 '+name+' 退場');
});

test('inspected nonmatching cards are visible but disabled',()=>{
 const window={kind:'effect-top-filter-choice',inspected:[
  {uid:'top-a',cardId:'BLC-1-001',name:'甲'},
  {uid:'top-b',cardId:'BLC-1-002',name:'乙'}]};
 const legal=[{type:'chooseTopFiltered',uid:null},{type:'chooseTopFiltered',uid:'top-b'}];
 assert.deepEqual(inspectedPendingChoiceCards(window,legal).map(c=>!!c.action),[false,true]);
 assert.deepEqual(inspectedPendingChoiceCards({...window,kind:'other'},legal).map(c=>!!c.action),[false,true]);
 const future=inspectedPendingChoiceCards({kind:'future-title',inspected:[
  {uid:'top-a',cardId:'NEW-1',name:'甲'},
  {uid:'top-b',cardId:'NEW-2',name:'乙'}]},
  [{type:'future-title',mode:'take',uid:'top-b'},{type:'future-title',mode:'done'}]);
 assert.deepEqual(future.map(c=>[c.uid,!!c.action]),[['top-a',false],['top-b',true]]);
 const searched=inspectedPendingChoiceCards({kind:'effect-search-deck',inspected:[
  {uid:'deck-a',cardId:'Q00',name:'能源'},
  {uid:'deck-b',cardId:'Q02',name:'Scout'}]},
  [{type:'chooseDeckSearch',uid:'deck-b'}]);
 assert.deepEqual(searched.map(c=>[c.uid,!!c.action,c.keepLegal]),[
  ['deck-a',false,false],['deck-b',true,false]]);
 const deployed=inspectedPendingChoiceCards({kind:'effect-top-deploy',inspected:[
  {uid:'top-a',cardId:'SAO-1-001',name:'甲'},
  {uid:'top-b',cardId:'SAO-1-054',name:'乙'}]},[
  {type:'chooseTopDeploy',uid:'top-b',line:'front',slot:0},
  {type:'chooseTopDeploy',uid:'top-b',line:'front',slot:1}]);
 assert.equal(deployed[0].action,null);
 assert.equal(deployed[0].keepLegal,false);
 assert.equal(deployed[1].action,null);
 assert.equal(deployed[1].keepLegal,true);
 const script=source('../dist/universal-v2-preview.mjs');
 assert.match(script,/inspectedPendingChoiceCards\(privateChoices,legal\)/);
 assert.match(script,/const pictured=\[\.\.\.inspected,\.\.\.windowCards\]/);
 assert.match(script,/for\(const card of pictured\)list\.append\(inspectedChoiceControl\(card\)\)/);
 assert.match(script,/disabled:!enabled/);
 assert.match(source('../dist/universal-v2-legacy.css'),/choice-card\.v2-ineligible/);
});
