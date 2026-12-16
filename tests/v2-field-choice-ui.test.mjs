import test from 'node:test';
import assert from 'node:assert/strict';
import {FakeNode} from './helpers/online-client-dom.mjs';
import {fieldChoice,showFieldChoice} from '../dist/universal-v2/field-choice-ui.mjs';
import {onlineBattleCard} from '../dist/universal-v2/online-battle-ui.mjs';

function el(tag,props,...children){
 const node=new FakeNode(tag,props.text);
 node.className=props.class||'';
 if(props.onClick)node.addEventListener('click',props.onClick);
 node.append(...children);
 return node;
}

test('seat 1 can tap an opposing target or decline using the original choice index',()=>{
 const card={uid:'0-a',cardId:'A',ready:false};
 const view={actor:1,pending:{player:1,kind:'effect-target'},
  players:[{front:[card],energy:[]},{front:[],energy:[]}]};
 const actions=[{type:'chooseTarget',uid:null,index:8},{type:'chooseTarget',uid:card.uid,index:4}];
 const pick=fieldChoice(view,actions,1,true);
 const arena=new FakeNode(),middle=new FakeNode(),sent=[];
 showFieldChoice(el,arena,middle,pick,a=>sent.push(a.index));
 const slot=onlineBattleCard({el,card,targetLabel:pick.label,
  click:()=>sent.push(pick.targets.get(card.uid).index)});
 assert.equal(slot.querySelector('.v2-block-option').textContent,'選擇');
 assert.deepEqual(sent,[]);
 slot.handlers.click({target:slot});
 middle.querySelector('.v2-block-skip').handlers.click();
 assert.deepEqual(sent,[4,8]);
 assert.equal(fieldChoice(view,[actions[0]],1,true),null);
 assert.equal(fieldChoice(view,[{...actions[1],uid:'hidden'}],1,true),null);
 assert.equal(fieldChoice(view,[{...actions[1],index:undefined}],1,true),null);
});

const board={actor:0,pending:{kind:'effect-future-series',player:0},
 players:[{front:[],energy:[{uid:'a',cardId:'same'}]},
  {front:[{uid:'b',cardId:'same'},{uid:'c',cardId:'hidden',faceDown:true}],energy:[]}]};

test('future effects need no registration and recompute legal targets after each pick',()=>{
 const legal=['a','b'].map(uid=>({type:'newSeries',mode:'mark',uid}));
 const done={type:'newSeries',mode:'done'};
 for(const online of [false,true]){
  const actions=[done,...legal].map((a,i)=>online?{...a,index:12-i,label:'選擇'}:a);
  const pick=fieldChoice(board,actions,0,online);
  assert.equal(pick.targets.get('a'),actions[1]);
  assert.equal(pick.targets.get('b'),actions[2]);
  assert.equal(pick.skip,actions[0]);
  assert.equal(pick.skipLabel,'完成選擇');
  const next=fieldChoice(board,[actions[0],actions[2]],0,online);
  assert.deepEqual([...next.targets.keys()],['b']);
 }
 const explicit={type:'chooseFuture',targetUid:'b'};
 assert.equal(fieldChoice(board,[explicit]).targets.get('b'),explicit);
});

test('private, composite and ambiguous choices keep their full dialog',()=>{
 const a={type:'future',mode:'mark',uid:'a',index:5};
 for(const extra of [{uid:'c'},{uid:'hand'},{uid:'b',mode:'rest'},
   {uid:'b',slot:1},{uid:'b',targetUid:'a'},{uid:'b',type:'other'},
   {uid:'b',baseUid:'a'},{uid:'b',index:5},{uid:'a'},{uid:null,mode:'pay'}]){
  assert.equal(fieldChoice(board,[a,{...a,index:6,...extra}],0,true),null);
 }
 for(const context of [{inspection:{}},{milled:[{}]},{lookedAt:{}}])
  assert.equal(fieldChoice(board,[a],0,true,context),null);
 for(const kind of ['block','life-trigger','opening-mulligan','attack-life-target'])
  assert.equal(fieldChoice({...board,pending:{kind,player:0}},[a]),null);
});

test('target-many keeps the finish action even after a selection',()=>{
 const finish={type:'chooseTargetMany',uid:null};
 const pick=fieldChoice({...board,pending:{kind:'effect-target-many',player:0}},
  [finish,{type:'chooseTargetMany',uid:'b'}]);
 assert.equal(pick.skip,finish);
 assert.equal(pick.skipLabel,'完成選擇');
});

test('a preselected card uses only authorized cells, including exact replacements',()=>{
 const view={...board,players:[{front:[null],energy:[{uid:'a'}]},board.players[1]]};
 const empty={type:'uma',mode:'fieldSlot',line:'front',slot:0,index:7};
 const replace={...empty,line:'energy',replaceUid:'a',index:2};
 for(const online of [false,true]){
  const choice=fieldChoice(view,[empty,replace],0,online);
  assert.equal(choice.cells.get('front0'),empty);
  assert.equal(choice.cells.get('energy0'),replace);
  assert.equal(fieldChoice(view,[empty,{...replace,replaceUid:'b'}],0,online),null);
  assert.equal(fieldChoice(view,[empty,{...empty,index:3}],0,online),null);
  assert.equal(fieldChoice(view,[empty,{type:'uma',mode:'skip'}],0,online),null);
 }
});

test('series-specific field targets keep the exact offered action and reject ordering',()=>{
 for(const [kind,mode,extra] of [['aot','rest',{key:'1'}],['aot2','retire',{zone:'field'}],
  ['iys','pick',{}],['kjn','buff',{bp:1000}],['kmr','retire',{}],['kmr2','own',{}],
  ['mmm2',undefined,{}],['csm','pick',{}]]){
  const view={...board,pending:{kind,player:0}};
  const a={type:kind,mode,uid:'b',...extra};
  const skip={type:kind,mode:'skip'};
  assert.equal(fieldChoice(view,[skip,a]).targets.get('b'),a);
  const projected={type:kind,mode,uid:'b',index:4};
  assert.equal(fieldChoice(view,[{...skip,index:0},projected],0,true).targets.get('b'),projected);
  assert.equal(fieldChoice(view,[{...a,mode:'first'}]),null);
  assert.equal(fieldChoice(view,[a,{...a,mode:'second'}]),null);
 }
});

test('AOT-2 opponent zones and legacy Impact aliases map to one physical target',()=>{
 for(const zone of ['opp','front']){
  const a={type:'aot2',mode:'retire',zone,uid:'b'};
  assert.equal(fieldChoice({...board,pending:{kind:'aot2',player:0}},[a]).targets.get('b'),a);
 }
 const actions=[null,'a'].flatMap(uid=>['chooseGrantImpact','chooseImpactGrant'].map(type=>({type,uid})));
 const result=fieldChoice({...board,pending:{kind:'effect-grant-impact',player:0}},actions);
 assert.equal(result.skip,actions[0]);
 assert.equal(result.targets.get('a'),actions[2]);
});

test('RNK outside Raid keeps destinations with their base and original online indices',()=>{
 const view={actor:0,pending:{kind:'effect-outside-raid',player:0},players:[
  {front:[null],energy:[{uid:'a',cardId:'A'},{uid:'b',cardId:'B'}]}]};
 const choices=['a','b'].flatMap((uid,i)=>['front','energy'].map((line,j)=>({
  type:'chooseEnergyRaid',uid,line,slot:j?i:0,index:i*2+j})));
 const pick=fieldChoice(view,choices,0,true,{raidBaseUid:'b'});
 assert.equal(pick.cells.get('front0'),choices[2]);
 assert.equal(pick.cells.get('energy1'),choices[3]);
 assert.equal(pick.cells.has('energy0'),false);
});
