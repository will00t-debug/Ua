import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {onlinePendingDisplay} from '../server/domain.mjs';
import {createDgmV2Pack} from '../dist/universal-v2/dgm-pack.mjs';
import {newUniversalMatch,dispatchUniversalAction,legalUniversalActions,universalPrivateChoices,universalPublicView} from '../dist/universal-v2/engine.mjs';

const packs=[
 {cards:{
  'REZ-1-106':{name:'愛蜜莉雅',type:'character'},
  'REZ-1-007':{name:'牌庫頂卡',type:'character'},
  'SECRET':{name:'不能公開',type:'event'}
 }},
 {cards:{'SECRET':{name:'對手隱藏卡',type:'event'}}}
];
const card=(uid,cardId)=>({uid,cardId});
function state(){
 return {
  pending:{kind:'private-top-choice',player:0,sourceUid:'0-emilia'},
  players:[
   {front:[card('0-emilia','REZ-1-106')],energy:[],hand:[],outside:[],
    removed:[],resolvingEvents:[],lifeRevealed:[],
    deck:[card('0-top','REZ-1-007'),card('0-secret','SECRET')]},
   {front:[],energy:[],hand:[card('1-hand','SECRET')],outside:[],
    removed:[],resolvingEvents:[],lifeRevealed:[],deck:[card('1-deck','SECRET')]}
  ]
 };
}
const privateChoices={
 kind:'private-top-choice',player:0,options:[
  {action:{type:'chooseTopCard',mode:'top'},
   card:{cardId:'REZ-1-007',name:'牌庫頂卡'}},
  {action:{type:'chooseTopCard',mode:'outside'},
   card:{cardId:'REZ-1-007',name:'牌庫頂卡'}}
 ]
};
test('the acting owner sees Emilia as effect source and the authorized inspected top only',()=>{
 const shown=onlinePendingDisplay(packs,state(),0,privateChoices);
 assert.deepEqual(shown,{
  effectSource:{cardId:'REZ-1-106',name:'愛蜜莉雅'},
  lookedAt:{cardId:'REZ-1-007',name:'牌庫頂卡'}
 });
 const serialized=JSON.stringify(shown);
 assert.equal(serialized.includes('0-emilia'),false);
 assert.equal(serialized.includes('0-top'),false);
 assert.equal(serialized.includes('SECRET'),false);
});
test('non-controller, missing private grant or changed top reveals no hidden card',()=>{
 const s=state();
 assert.deepEqual(onlinePendingDisplay(packs,s,1,privateChoices),
  {effectSource:null,lookedAt:null});
 assert.equal(onlinePendingDisplay(packs,s,0,null).lookedAt,null);
 assert.equal(onlinePendingDisplay(packs,s,0,{...privateChoices,player:1}).lookedAt,null);
 assert.equal(onlinePendingDisplay(packs,s,0,{...privateChoices,kind:'private-top-place'}).lookedAt,null);
 s.players[0].deck[0]=card('0-changed','SECRET');
 assert.equal(onlinePendingDisplay(packs,s,0,privateChoices).lookedAt,null);
});
test('all authorized single-top choice kinds show only the current viewed card',()=>{
 for(const kind of ['private-top-choice','private-top-place','private-top-or-outside',
  'private-top-triggerless-hand','effect-top-trait-hand','effect-peek-top-place']){
  const s=state();s.pending.kind=kind;
  const grant={...privateChoices,kind};
  assert.deepEqual(onlinePendingDisplay(packs,s,0,grant).lookedAt,
   {cardId:'REZ-1-007',name:'牌庫頂卡'},kind);
  assert.equal(onlinePendingDisplay(packs,s,1,grant).lookedAt,null,kind);
  assert.equal(onlinePendingDisplay(packs,s,0,{...grant,player:1}).lookedAt,null,kind);
  assert.equal(onlinePendingDisplay(packs,s,0,{...grant,options:[]}).lookedAt,null,kind);
  assert.ok(!JSON.stringify(onlinePendingDisplay(packs,s,0,grant)).includes('SECRET'),kind);
 }
 const s=state();s.pending.kind='effect-other-private-hand';
 assert.equal(onlinePendingDisplay(packs,s,0,{...privateChoices,kind:s.pending.kind}).lookedAt,null);
});

function dgmPeekFixture(sourceId){
 const pack=createDgmV2Pack(),packs=[pack,pack];
 const counts={['DGM-1-'+sourceId]:4};
 for(const d of Object.values(pack.cards)){
  if(d.id in counts||d.type!=='character'||!['draw','get','active',null].includes(d.trigger))continue;
  const left=50-Object.values(counts).reduce((a,b)=>a+b,0);
  if(!left)break;counts[d.id]=Math.min(4,left);
 }
 let s=newUniversalMatch(packs,{decks:[counts,counts],seed:58125,first:0});
 while(s.phase!=='main')s=dispatchUniversalAction(packs,s,{type:'next'});
 const pl=s.players[0];let src;
 for(const zone of ['hand','deck','life','outside']){
  const i=pl[zone].findIndex(c=>c.cardId==='DGM-1-'+sourceId);
  if(i>=0){src=pl[zone].splice(i,1)[0];break;}
 }
 assert.ok(src);
 if(sourceId==='025'){
  pl.hand.push(src);
  const play=legalUniversalActions(packs,s).find(a=>a.type==='play'&&a.uid===src.uid&&a.line==='front');
  assert.ok(play);s=dispatchUniversalAction(packs,s,play);
 }else{
  src.ready=true;src.entryTurn=0;src.fieldEntryStamp=s.nextFieldEntryStamp++;
  pl.front[0]=src;
  while(s.phase!=='attack')s=dispatchUniversalAction(packs,s,{type:'next'});
  const attack=legalUniversalActions(packs,s).find(a=>a.type==='attack'&&a.uid===src.uid);
  assert.ok(attack);s=dispatchUniversalAction(packs,s,attack);
 }
 return {packs,s,src};
}
for(const sourceId of ['025','026'])test('DGM-'+sourceId+' actual Rabi private peek shows card before either placement',()=>{
 const {packs,s,src}=dgmPeekFixture(sourceId);
 assert.equal(s.pending?.kind,'private-top-place');
 const top=s.players[0].deck[0],other=s.players[0].deck[1];
 const grant=universalPrivateChoices(packs,s,0);
 const display=onlinePendingDisplay(packs,s,0,grant);
 assert.equal(display.effectSource.cardId,src.cardId);
 assert.equal(display.lookedAt?.cardId,top.cardId);
 assert.equal(onlinePendingDisplay(packs,s,1,universalPrivateChoices(packs,s,1)).lookedAt,null);
 assert.equal(universalPrivateChoices(packs,s,1),null);
 assert.ok(!JSON.stringify(universalPublicView(packs,s,1)).includes(top.uid));
 assert.ok(!JSON.stringify(display).includes(other.uid));
 const before=s.players[0].deck.map(x=>x.uid);
 for(const mode of ['top','bottom']){
  const a=legalUniversalActions(packs,s).find(a=>a.type==='chooseTopCard'&&a.mode===mode);
  assert.ok(a);
  const after=dispatchUniversalAction(packs,s,a);
  assert.deepEqual(after.players[0].deck.map(x=>x.uid),mode==='top'?before:[...before.slice(1),before[0]]);
 }
});
test('a finished mill shows the outside cards and not the remaining deck',()=>{
 const s=state();
 s.pending={kind:'effect-mill-up-to',player:0,phase:'shown',sourceUid:'0-emilia',
  milled:['0-out']};
 s.players[0].outside=[card('0-out','REZ-1-007')];
 s.players[0].deck=[card('0-secret','SECRET')];
 const shown=onlinePendingDisplay(packs,s,0,null);
 assert.deepEqual(shown.milled,[{cardId:'REZ-1-007',name:'牌庫頂卡'}]);
 assert.equal(JSON.stringify(shown).includes('SECRET'),false);
 assert.equal(JSON.stringify(shown).includes('0-out'),false);
 s.pending.phase=undefined;
 s.pending.milled=[];
 assert.equal(onlinePendingDisplay(packs,s,0,null).milled,undefined);
});
test('cannot infer source from the deck, life or opponent private zones',()=>{
 const s=state();
 s.pending.sourceUid='0-secret';
 assert.equal(onlinePendingDisplay(packs,s,0,privateChoices).effectSource,null);
 s.pending.sourceUid='1-hand';
 assert.equal(onlinePendingDisplay(packs,s,0,privateChoices).effectSource,null);
 s.pending.sourceUid='0-under';
 s.players[0].front[0].stack=[card('0-under','REZ-1-106')];
 assert.equal(onlinePendingDisplay(packs,s,0,privateChoices).effectSource?.cardId,'REZ-1-106');
 s.pending.player=1;
 assert.equal(onlinePendingDisplay(packs,s,0,privateChoices).effectSource,null);
});
test('online modal includes source and peeked card art, print and legal-choice actions',()=>{
 const read=name=>readFileSync(new URL('../dist/'+name,import.meta.url),'utf8');
 const ui=read('universal-v2/online-battle-ui.mjs');
 const css=read('online-battle.css');
 assert.match(ui,/room\.pendingDisplay/);
 assert.match(ui,/label:'發動效果的卡牌'/);
 assert.match(ui,/label:'目前查看的牌庫頂'/);
 assert.match(ui,/printed\.effect/);
 assert.match(ui,/actions,effectSource,lookedAt/);
 assert.match(ui,/class:'online-pending-card-effect'/);
 assert.match(ui,/text:'查看完整卡圖'/);
 assert.match(css,/\.online-pending-card-effect\{/);
 assert.match(css,/white-space:pre-wrap/);
 assert.match(css,/max-height:30dvh/);
 assert.match(read('online.mjs'),/20261201attacklife/);
});
