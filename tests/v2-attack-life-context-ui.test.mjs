import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {FakeNode,texts} from './helpers/online-client-dom.mjs';
import {renderOnlineBattle} from '../dist/universal-v2/online-battle-ui.mjs';
import {attackLifeSummary,attackLifeResult} from '../dist/universal-v2/attack-life-context-ui.mjs';

function el(tag,props={},...children){
 const n=new FakeNode(tag,props.text||'');n.tagName=tag.toUpperCase();
 for(const [key,value] of Object.entries(props)){
  if(key==='class')n.className=value;
  else if(key==='onClick')n.addEventListener('click',value);
  else n.setAttribute(key,value);
 }
 n.append(...children.filter(Boolean));return n;
}
const cards=[
 {owner:1,uid:'1-revealed',cardId:'SPECIAL',trigger:'special',choice:'special',targetName:'李利鳴'},
 {owner:1,uid:'1-skipped',cardId:'RAID',trigger:'raid',choice:'skip'},
 {owner:1,uid:'1-none',cardId:'NONE',trigger:null,choice:'none'}
];
for(const seat of [0,1])test('both seats see public attack LIFE results, with correct card-side artwork and inspection',()=>{
 const opened=[];
 const node=attackLifeSummary({el,cards,seat,
  definition:(side,id)=>({name:id,triggerTextJa:'印刷觸發 '+id}),
  imageSource:(side,id)=>side+'/'+id+'.png',openCard:(...args)=>opened.push(args)});
 const copy=texts(node);
 assert.match(copy,/本次攻擊/);
 assert.match(copy,/SPECIAL/);assert.match(copy,/對象：李利鳴/);
 assert.match(copy,/RAID/);assert.match(copy,/未發動/);assert.match(copy,/無觸發/);
 assert.match(copy,/印刷觸發 SPECIAL/);
 assert.match(copy,seat===0?/對手 · SPECIAL/:/你 · SPECIAL/);
 const first=node.querySelector('img');
 assert.equal(first.getAttribute('src'),(seat===0?1:0)+'/SPECIAL.png');
 node.querySelector('button').handlers.click();
 assert.deepEqual(opened,[[seat===0?1:0,'public',{cardId:'SPECIAL',name:'SPECIAL'}]]);
 assert.equal(node.querySelectorAll('button').length,3,'inspection is the only extra control');
});
test('no stale card, no fake confirmation or pending selection disclosed',()=>{
 assert.equal(attackLifeSummary({el,cards:[],seat:0}),null);
 assert.equal(attackLifeSummary({el,cards:undefined,seat:0}),null);
 assert.equal(attackLifeResult({choice:'pending'}),'等待結算');
 assert.equal(attackLifeResult({choice:'unavailable'}),'不符合發動條件');
 const read=p=>readFileSync(new URL('../dist/'+p,import.meta.url),'utf8');
 assert.match(read('universal-v2/online-battle-ui.mjs'),/class:'online-effect-scroll'},attackLifeSummary\(/);
 assert.match(read('universal-v2-preview.mjs'),/const summary=attackLifeSummary\(\{el,cards:view.attackLifeReveals/);
});

test('online attack-end modal keeps the opponent reveal with the original legal decision buttons',()=>{
 const sent=[],opened=[];
 const player={lifeCount:5,deckCount:30,handCount:5,apReady:2,apTotal:3,front:[],energy:[],outside:[],removed:[]};
 const room={seat:0,yourTurn:true,status:'playing',code:'TEST',view:{
  phase:'attack',active:0,actor:0,pending:{kind:'effect-print',player:0},
  players:[player,player],attackLifeReveals:cards
 }};
 const actions=el('div',{class:'actions'},
  el('button',{text:'橫置角色',onClick:()=>sent.push(17)}),
  el('button',{text:'不發動',onClick:()=>sent.push(21)}));
 const root=renderOnlineBattle({room,el,siteHeader:el('header'),notices:el('div'),
  renderLine:()=>el('div',{},el('div',{class:'zone'})),hand:el('div',{},el('div',{class:'hand'})),
  actions,log:el('div'),consent:el('div'),definition:(_side,id)=>({name:id}),
  imageSource:(_side,id)=>id+'.png',openCard:(...args)=>opened.push(args)});
 const modal=root.querySelector('.online-compact-effect-dialog');
 assert.ok(modal);
 const context=modal.querySelector('.v2-attack-life-summary');
 assert.ok(context);assert.match(texts(context),/對手 · SPECIAL/);
 context.querySelector('button').handlers.click();
 assert.equal(opened[0][2].cardId,'SPECIAL');
 const footer=modal.querySelector('.online-effect-decision-actions');
 assert.equal(footer.querySelectorAll('button').length,2);
 footer.querySelector('button').handlers.click();
 assert.deepEqual(sent,[17]);
 assert.ok(root.querySelector('.online-public-notice'),'public details still available on the table');
});
