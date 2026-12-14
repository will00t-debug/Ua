// Exploratory holdout for the optional combat projection. Keep these seeds
// and the browser actor separate from the locked PyTorch model comparison.
import assert from 'node:assert/strict';
import {Duel} from './duel.mjs';
import {reference} from './reference.mjs';

const base=2850000, size=32, model='continue-2';
const part=Number(process.argv[2]??0),parts=Number(process.argv[3]??1);
assert.ok(Number.isInteger(part)&&Number.isInteger(parts)&&parts<=size&&part>=0&&part<parts);
function finish(game,seat,tactics,change){
  while(game.actor!==null){
    if(game.actor!==seat){game.apply(reference(game).id);continue}
    const move=game.suggest(model,true);
    if(move.changed)change(game,move);
    game.apply(tactics?move.id:move.order[0]);
  }
  assert.ok([0,1].includes(game.state.winner));
  return {winner:game.state.winner,steps:game.steps};
}

for(let seed=base+part;seed<base+size;seed+=parts){
  for(const seat of [0,1])for(const first of [0,1]){
    const game=new Duel(seed,first);
    let divergence=null;
    const control=finish(game,seat,false,g=>{divergence??=g.snapshot()});
    const changes=[];
    let assisted=control;
    if(divergence){
      game.restore(divergence);
      assisted=finish(game,seat,true,(g,m)=>{
        changes.push({step:g.steps,reason:m.reason,type:m.action.type});
      });
      assert.equal(divergence.steps,changes[0]?.step);
    }
    console.log(JSON.stringify({model,seed,seat,first,control,assisted,changes}));
  }
}
