// Cross-check the public recordings. No simulator, file or RNG modifies the fixtures.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {Duel,counts,pack,playPack} from './duel.mjs';
import {reference} from './reference.mjs';
import extras from './reference-catalog.json' with {type:'json'};
import cases from './cases.json' with {type:'json'};
import parity from './parity.json' with {type:'json'};

const rows=readFileSync(new URL('tactics.jsonl',import.meta.url),'utf8').trim().split('\n').map(line=>JSON.parse(line));
function validateCounts(state){
  return state.players.map(p=>{
    const result={};
    for(const c of [...p.hand,...p.life,...p.deck])result[c.cardId]=(result[c.cardId]||0)+1;
    return result;
  });
}
const key=r=>[r.model,r.seed,r.first,r.seat].join('/');
const lookup=new Map(rows.map(r=>[key(r),r]));
test('every intervention has an unchanged control with the same deal and first seat',()=>{
  assert.equal(rows.length,128);
  assert.equal(lookup.size,128);
  for(const model of ['retrain-1','continue-2'])for(let seed=2820000;seed<2820016;seed++)for(const first of [0,1]){
    const seats=[0,1].map(seat=>lookup.get(key({model,seed,first,seat})));
    assert.deepEqual(seats[0].control,seats[1].control);
    for(const row of seats){
      for(const end of [row,row.control]){
        assert.ok([0,1].includes(end.winner));
        assert.ok(end.steps>0&&end.steps<=600);
      }
      if(!row.changes.length)assert.deepEqual({winner:row.winner,steps:row.steps},row.control);
      for(const [i,change] of row.changes.entries()){
        assert.ok(change.step>=0&&change.step<row.steps);
        if(i)assert.ok(change.step>row.changes[i-1].step);
      }
    }
  }
});
test('the review includes every winner change and no unchanged match',()=>{
  const changes=rows.filter(r=>r.winner!==r.control.winner);
  assert.deepEqual(cases.map(key),changes.map(key));
  assert.equal(rows.filter(r=>r.changes.length).length,37);
  assert.equal(changes.length,3);
  for(const c of cases){
    const row=lookup.get(key(c));
    assert.equal(row.winner,row.seat);
    assert.ok(c.improved);
    assert.equal(c.assistedSteps,row.steps);
    assert.equal(c.originalSteps,row.control.steps);
    assert.deepEqual(c.decisions.map(d=>d.step),row.changes.map(r=>r.step));
    for(const d of c.decisions){
      assert.equal(d.me.life,1);
      assert.equal(d.battle.impact,0);
      assert.equal(d.reason,'block-now');
      assert.equal(d.before,'不阻擋');
      assert.ok(d.after.startsWith('阻擋'));
      assert.equal(d.opponent.front.filter(x=>x?.attacking).length,1);
      for(const x of [d.me,d.opponent])assert.deepEqual(Object.keys(x).sort(),['energy','front','life']);
    }
  }
});
test('the portable actor retains the referenced source digests and score check',()=>{
  const lock=JSON.parse(readFileSync(new URL('../runs/phase2-c1-continue2-v2/lock.json',import.meta.url)));
  for(const [name,k] of [['retrain-1','start'],['continue-2','candidate']]){
    const a=JSON.parse(readFileSync(new URL(name+'.json',import.meta.url)));
    assert.equal(a.source,lock[k].sha256);
  }
  const bytes=readFileSync(new URL('../../white-sword-ai/weights/v2-capped.json',import.meta.url));
  assert.equal(createHash('sha256').update(bytes).digest('hex'),lock.opponent_sha256);
  assert.equal(parity.checked,parity.exact+parity.duplicates.length);
  assert.equal(parity.mismatches,0);
  for(const play of parity.duplicates){
    assert.equal(play.type,'play');assert.ok(play.margin<1e-5);
  }
});
test('v2 has its original triggerless search substitutes separate from the 50-card deck',()=>{
  assert.ok(Object.keys(extras).length>=50);
  assert.ok(Object.values(playPack.cards).some(c=>c.moveTriggers?.length||c.moveObserver));
  assert.deepEqual(validateCounts(new Duel(1411000,0).state),[counts,counts]);
  for(const [id,card] of Object.entries(extras)){
    assert.equal(card.id,id);assert.ok(!card.trigger);
    assert.ok(!Object.hasOwn(counts,id)&&!Object.hasOwn(pack.cards,id));
  }
  const g=new Duel(1411000,0),snapshot=g.snapshot(),pick=reference(g);
  assert.deepEqual(g.legal().get(pick.id),pick.action);
  assert.deepEqual(g.snapshot(),snapshot);
  const state=structuredClone(g.state);
  state.players[1].hand.reverse();
  for(const player of state.players)player.deck.reverse();
  g.restore({...snapshot,state});
  assert.deepEqual(reference(g),pick);
});

import {nearHandCopy} from './hand-copy.mjs';
test('a tie between physical copies must match in every other parameter',()=>{
  const a={type:'play',line:'energy',slot:2,uid:'a'};
  const b={...a,uid:'b'};
  const hand=[{uid:'a',cardId:'X'},{uid:'b',cardId:'X'},{uid:'c',cardId:'Y'}];
  assert.ok(nearHandCopy(a,b,hand,1e-7));
  assert.ok(nearHandCopy({type:'chooseDiscardGate',uid:'a'},{type:'chooseDiscardGate',uid:'b'},hand,0));
  for(const move of [{...b,slot:3},{...b,line:'front'},{...b,uid:'c'},{...b,uid:'z'},{...b,type:'raid'}])
    assert.equal(nearHandCopy(a,move,hand,0),null);
  for(const value of [NaN,Infinity,1e-5,-1])assert.equal(nearHandCopy(a,b,hand,value),null);
  assert.equal(nearHandCopy(a,b,[hand[0],{...hand[1],modified:true}],0),null);
});

import {describe,viewedCards,publicLog} from './labels.mjs';
test('inspection, duplicate card names and bottom ordering use the authorized window only',()=>{
 const g=new Duel(2711001,1);
 while(g.steps<97)g.apply(g.suggest(g.actor?'retrain-1':'continue-2').id);
 assert.equal(g.actor,1);
 for(let n=4;n>0;n--){
   const view=g.view(1),priv=g.choice(1);
   assert.equal(priv.kind,n===4?'effect-top-filter-many-choice':'effect-top-order');
   assert.equal(g.choice(0),null);
   assert.equal(viewedCards(priv,0).length,0);
   const inspected=viewedCards(priv,1);
   assert.equal(inspected.length,n);
   const labels=[];
   for(const move of g.legal().values()){
     if(!move.uid)continue;
     const text=describe(view,priv,move,1);
     const card=inspected.find(x=>x.uid===move.uid);
     assert.ok(text.includes(card.cardId.replace('BLC-','')));
     assert.equal(publicLog(move,g.view(0)),'處理卡牌效果');
     assert.ok(!labels.includes(text));labels.push(text);
   }
   assert.equal(labels.length,n===4?3:n);
   g.apply(g.suggest('retrain-1').id);
 }
});

import heldout from './v2-cases.json' with {type:'json'};
test('V2 intervention examples reproduce all reported flips without mixing the two pools',()=>{
  const inputs=readFileSync(new URL('results/v2-tactics.jsonl',import.meta.url),'utf8').trim().split('\n').map(x=>JSON.parse(x));
  const flips=inputs.filter(r=>r.control.winner!==r.assisted.winner);
  assert.equal(inputs.length,128);
  assert.equal(flips.length,4);
  assert.deepEqual(heldout.map(key),flips.map(key));
  heldout.forEach((c,i)=>{
    const row=flips[i];
    assert.equal(c.opponent,'official-v2');
    assert.equal(c.assistedSteps,row.assisted.steps);
    assert.equal(c.originalSteps,row.control.steps);
    assert.ok(c.improved&&c.firstChangeWon);
    assert.equal(c.decisions.length,1);
    const d=c.decisions[0];
    assert.equal(d.step,row.changes[0].step);
    assert.equal(d.me.life,c.seed===2850010?2:1);
    assert.equal(d.before,'不阻擋');
    assert.ok(d.after.startsWith('阻擋'));
    assert.equal(d.battle.impact,0);
  });
});
