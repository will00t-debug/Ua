import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Duel,counts,pack} from './duel.mjs';
import {hit,battleChoice,exchange} from './tactics.mjs';
import {makeActor} from './actor.mjs';
import later from './continue-2.json' with {type:'json'};
import {schema} from '../entity.mjs';
import {validateUniversalDeck} from '../../../dist/universal-v2/pack.mjs';

const hit1={uid:'a',bp:4000,impact:0,damage:1};
const impact={...hit1,uid:'i',impact:1};
const guard={uid:'b',bp:4000};
const wall={uid:'c',bp:5000};
const choice=(id,type,uid,mode)=>({id,action:{type,uid,mode}});
const choose=(p,ranked)=>battleChoice({kind:'block',life:1,attack:hit1,ready:[],defenders:[guard,wall],...p},ranked);

test('pack is a legal 50 card white-sword deck',()=>{
 assert.equal(Object.keys(counts).length,13);
 assert.equal(Object.values(counts).reduce((a,b)=>a+b),50);
 assert.deepEqual(validateUniversalDeck(pack,counts),[]);
});
test('equal BP takes impact unless the defender cancels it',()=>{
 assert.equal(hit(impact,guard),1);
 assert.equal(hit(impact,wall),0);
 assert.equal(hit(impact,{...guard,impactNull:true}),0);
 assert.equal(hit({...impact,damage:2},null),2);
});
test('mandatory block is included in projected attacks',()=>{
 const b={...guard,mustBlock:true};
 assert.equal(exchange([hit1,impact],[b,wall]),1);
 assert.equal(exchange([hit1,impact],[guard,wall]),0);
 assert.equal(exchange([hit1,impact],[]),2);
});
test('last LIFE saves an available legal block and chooses a winning BP',()=>{
 const options=[choice(4,'chooseBlock',null),choice(8,'chooseBlock','b'),choice(9,'chooseBlock','c')];
 assert.equal(choose({attack:impact},options).id,9);
 assert.equal(choose({attack:impact},options.slice(0,2)).id,4);
 assert.equal(choose({life:5,attack:impact},options).id,4);
});
test('save a high-BP blocker for the following impact attack',()=>{
 const b=choice(1,'chooseBlock','b'),c=choice(2,'chooseBlock','c');
 assert.equal(choose({ready:[impact]},[c,b]).id,1);
});
test('prefer FINAL at zero when the engine actually offers it',()=>{
 const pass=choice(8,'chooseTrigger',null,'skip'),final=choice(11,'chooseTrigger',null,'final');
 assert.equal(choose({kind:'life-trigger',life:0},[pass,final]).id,11);
 assert.equal(choose({kind:'life-trigger',life:0},[pass]).id,8);
});
test('pressure search considers legal attacks before passing',()=>{
 const options=[choice(0,'next'),choice(12,'attack','a')];
 assert.equal(choose({kind:'attack',enemyLife:1,ready:[hit1],defenders:[]},options).id,12);
 assert.equal(choose({kind:'attack',enemyLife:1,ready:[hit1],defenders:[wall]},options).id,0);
});
test('invalid weights and observations fail closed',()=>{
 assert.throws(()=>makeActor(later,schema(2)),/schema/);
 const rank=makeActor(later,schema(3));
 assert.throws(()=>rank(new Float32Array(schema(3).obsDim)),/Invalid observation/);
});
test('reordering unseen cards cannot change the choice or the public table',()=>{
 const g=new Duel(2810001,0);
 const orig=g.snapshot();
 const actor=g.actor;
 const prev=g.suggest('continue-2',true), view=g.view(actor);
 assert.equal(view.players[1-actor].hand,null);
 assert.equal(g.choice(1-actor),null);
 const copy=structuredClone(g.state);
 copy.players[1-actor].hand.reverse();
 for(const p of copy.players){p.deck.reverse();p.life.reverse()}
 copy.rng=(copy.rng^12345)>>>0;
 g.restore({...orig,state:copy});
 assert.deepEqual(g.view(actor),view);
 assert.deepEqual(g.suggest('continue-2',true),prev);
 g.restore(orig);
 assert.throws(()=>g.apply(-1),/操作/);
 assert.equal(g.steps,0);
});
test('empty positions never run a model for the wrong player, snapshots rewind exactly',()=>{
 const g=new Duel(2810002,1), orig=g.snapshot();
 const a=g.suggest('retrain-1',false);
 g.apply(a.id);
 const next=g.snapshot();
 g.restore(orig);
 assert.equal(g.steps,0);
 assert.deepEqual(g.suggest('retrain-1',false),a);
 g.apply(a.id);
 assert.deepEqual(g.snapshot(),next);
});
test('one browser match reaches a normal ending through legal moves only',()=>{
 const g=new Duel(2711000,0);
 while(g.actor!==null){
   const move=g.suggest(g.actor?'continue-2':'retrain-1');
   assert.deepEqual(move.action,g.legal().get(move.id));
   g.apply(move.id);
 }
 assert.equal(g.state.winner,1);
 assert.equal(g.steps,195);
 assert.equal(g.legal().size,0);
});
