// Compare identical actors with/without the public combat projection. A common
// deterministic prefix is shared; only the first differing decision forks.
// This exploratory check is independent of the original Python A/B test.
import assert from 'node:assert/strict';
import {Duel} from './duel.mjs';

const models=['retrain-1','continue-2'];
const trials=[];
const size=16;
function branch(g,seat,model,changes) {
  while(g.actor!==null){
    const side=g.actor;
    const pick=g.suggest(model,side===seat);
    if(pick.changed)changes.push({step:g.steps,reason:pick.reason,action:pick.action.type});
    g.apply(pick.id);
  }
  assert.ok([0,1].includes(g.state.winner));
  return {winner:g.state.winner,steps:g.steps,changes};
}
for(const model of models){
  for(let seed=2820000;seed<2820000+size;seed++){
    for(const first of [0,1]){
      const g=new Duel(seed,first);
      const forks=new Map();
      while(g.actor!==null){
        const side=g.actor;
        const pick=g.suggest(model,!forks.has(side));
        if(pick.changed)forks.set(side,g.snapshot());
        g.apply(pick.order[0]);
      }
      const control={winner:g.state.winner,steps:g.steps};
      assert.ok([0,1].includes(control.winner));
      for(const seat of [0,1]){
        let record={...control,changes:[]};
        if(forks.has(seat)){
          g.restore(forks.get(seat));
          record=branch(g,seat,model,[]);
          assert.ok(record.changes.length);
        }
        const row={model,seed,first,seat,control,...record};
        trials.push(row);
        console.log(JSON.stringify(row));
      }
    }
  }
}
for(const model of models) {
  const rows=trials.filter(r=>r.model===model);
  assert.equal(rows.length,4*size);
  const better=rows.filter(r=>r.winner===r.seat && r.control.winner!==r.seat);
  const worse=rows.filter(r=>r.winner!==r.seat && r.control.winner===r.seat);
  console.error(JSON.stringify({model,paired:rows.length,wins:rows.filter(r=>r.winner===r.seat).length,
    changed:rows.filter(r=>r.changes.length).length,better:better.length,worse:worse.length}));
}
