// Verify all pairs, including unchanged outcomes. Each seed is one block.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const input=process.argv[2]||new URL('results/v2-tactics.jsonl',import.meta.url);
const rows=readFileSync(input,'utf8').trim().split('\n').map(x=>JSON.parse(x));
const key=(seed,seat,first)=>[seed,seat,first].join('/');
const games=new Map(rows.map(r=>[key(r.seed,r.seat,r.first),r]));
assert.equal(rows.length,128);
assert.equal(games.size,128);
const summary={seeds:32,pairs:rows.length,controlWins:0,assistedWins:0,changedPairs:0,
  gained:0,lost:0,betterSeeds:0,tiedSeeds:0,worseSeeds:0,reasons:{},flips:[]};
for(let seed=2850000;seed<2850032;seed++){
  let diff=0;
  for(const seat of [0,1])for(const first of [0,1]){
    const row=games.get(key(seed,seat,first));
    assert.ok(row);
    assert.deepEqual([row.model,row.seed,row.seat,row.first],['continue-2',seed,seat,first]);
    const {control,assisted,changes}=row;
    for(const x of [control,assisted]){
      assert.ok([0,1].includes(x.winner));
      assert.ok(Number.isInteger(x.steps)&&x.steps>0&&x.steps<=600);
    }
    if(changes.length)summary.changedPairs++;
    else assert.deepEqual(assisted,control);
    let previous=-1;
    for(const {step,reason} of changes){
      assert.ok(Number.isInteger(step)&&step>previous&&step<assisted.steps);
      if(previous<0)assert.ok(step<control.steps);
      previous=step;
      assert.ok(['block-now','block-later','pressure','final'].includes(reason));
      summary.reasons[reason]=(summary.reasons[reason]||0)+1;
    }
    const a=Number(control.winner===seat),b=Number(assisted.winner===seat);
    summary.controlWins+=a;
    summary.assistedWins+=b;
    diff+=b-a;
    if(a!==b){
      summary[b?'gained':'lost']++;
      summary.flips.push({seed,seat,first,change:b-a,changes});
    }
  }
  summary[diff>0?'betterSeeds':diff<0?'worseSeeds':'tiedSeeds']++;
}
assert.equal(summary.assistedWins-summary.controlWins,summary.gained-summary.lost);
console.log(JSON.stringify(summary,null,2));
