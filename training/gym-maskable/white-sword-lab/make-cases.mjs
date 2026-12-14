// Build compact replay snapshots from every observed winner change. The viewer
// receives public rows, not the replay seed's private hands, deck order or RNG.
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {Duel} from './duel.mjs';
import {reference} from './reference.mjs';
import {describe} from './labels.mjs';
const useV2=process.argv.includes('--v2');
const input=useV2?'results/v2-tactics.jsonl':'tactics.jsonl';
const trials=readFileSync(new URL(input,import.meta.url),'utf8').trim().split('\n').map(line=>{
 const r=JSON.parse(line);
 return useV2?{...r,...r.assisted}:r;
});
assert.equal(trials.length,128);
assert.equal(new Set(trials.map(r=>[r.model,r.seed,r.seat,r.first].join('/'))).size,128);
const changed=trials.filter(r=>r.winner!==r.control.winner);
function publicRows(view,p){
 const side=view.players[p];
 return {life:side.lifeCount,energy:side.energyTotal,front:side.front.map(x=>x?{id:x.cardId,bp:x.bp,ready:x.ready,attacking:x.uid===view.battle?.uid}:null)};
}
function run(row,limit){
 const game=new Duel(row.seed,row.first);
 const decisions=[];
 const {model,seat}=row;
 while(game.actor!==null){
  const active=game.actor;
  const choice=useV2&&active!==seat?reference(game):game.suggest(model,active===seat && decisions.length<limit);
  if(useV2&&process.argv.includes('--trace')&&game.steps>=row.changes[0].step&&game.steps<=row.changes[0].step+12){
    const v=game.view(seat);
    console.error(JSON.stringify([row.seed,limit===0?'base':'a',game.steps,v.turn,active,choice.action.type,v.players[seat].lifeCount,v.battle?.bp,v.battle?.damage,v.battle?.impact]));
  }
  if(choice.changed){
    const base=game.legal().get(choice.order[0]);
    const view=game.view(seat);
    decisions.push({step:game.steps,turn:view.turn,
      me:publicRows(view,seat),opponent:publicRows(view,1-seat),
      before:describe(view,null,base,seat),after:describe(view,null,choice.action,seat),
      reason:choice.reason,battle:view.battle?{id:view.battle.cardId,damage:view.battle.damage,
        impact:view.battle.impact,bp:view.battle.bp}:null});
  }
  game.apply(choice.id);
 }
 return {winner:game.state.winner,steps:game.steps,decisions};
}
const cases=[];
for(const row of changed){
 const base=run(row,0);
 assert.deepEqual([base.winner,base.steps],[row.control.winner,row.control.steps]);
 const assisted=run(row,Infinity);
 assert.deepEqual([assisted.winner,assisted.steps],[row.winner,row.steps]);
 assert.deepEqual(assisted.decisions.map(x=>x.step),row.changes.map(x=>x.step));
 const one=assisted.decisions.length===1?assisted:run(row,1);
 cases.push({...(useV2?{opponent:'official-v2'}:{}),model:row.model,seed:row.seed,first:row.first,seat:row.seat,originalSteps:base.steps,
   assistedSteps:assisted.steps,improved:assisted.winner===row.seat,
   firstChangeWon:one.winner===row.seat,firstChangeSteps:one.steps,decisions:assisted.decisions});
}
writeFileSync(new URL(useV2?'v2-cases.json':'cases.json',import.meta.url),JSON.stringify(cases,null,2)+'\n');
