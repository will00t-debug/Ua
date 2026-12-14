// Static, public-only combat projection. No continuation reads unrevealed LIFE,
// hand contents or an RNG. Future triggers, boosts and fresh entries can alter
// these estimates, so they are deliberately not called certain wins.
export function hit(attack, defender) {
  if (!defender) return attack.damage;
  return !defender.impactNull && attack.bp >= defender.bp ? attack.impact : 0;
}

// Maximise damage over attack order, minimise it over every block/pass choice.
// Each active front unit is used at most once in the projected exchange.
export function exchange(attackers, blockers) {
  const cache = new Map();
  const without = (a,i) => a.filter((_,j)=>i!==j);
  function solve(A,B) {
    if(!A.length)return 0;
    const k=A.map(x=>x.uid).join(',')+'|'+B.map(x=>x.uid).join(',');
    if(cache.has(k))return cache.get(k);
    let best=0;
    for(let i=0;i<A.length;i++){
      const rest=without(A,i);
      const forced=B.some(b=>b.mustBlock);
      let worst=forced?Infinity:hit(A[i],null)+solve(rest,B);
      for(let j=0;j<B.length;j++)if(!forced||B[j].mustBlock)
        worst=Math.min(worst,hit(A[i],B[j])+solve(rest,without(B,j)));
      best=Math.max(best,worst);
    }
    cache.set(k,best);
    return best;
  }
  return solve(attackers,blockers);
}

export function battleChoice(position,ranked){
  const base=ranked[0];
  const pick=(entry,reason,estimate=null)=>({id:entry.id,reason,estimate,changed:entry.id!==base.id});
  const plain=()=>pick(base,'policy');
  if(!position || ranked.length<=1)return plain();
  const {kind,life,enemyLife,attack,ready,defenders}=position;
  if(kind==='life-trigger' && life===0){
    const restore=ranked.find(x=>x.action.type==='chooseTrigger'&&x.action.mode==='final');
    if(restore)return pick(restore,'final');
  }
  if(kind==='block' && attack){
    // Only a currently legal block can compete with the actor's proposal.
    const options=ranked.filter(x=>x.action.type==='chooseBlock').map(r=>{
      const d=defenders.find(x=>x.uid===r.action.uid);
      if(r.action.uid && !d)throw Error('Unmapped legal blocker');
      const direct=hit(attack,d);
      const later=exchange(ready,defenders.filter(x=>x!==d));
      return {r,direct,total:direct+later};
    });
    if(!options.length || options[0].r!==base)return plain();
    const viable=options.filter(x=>x.direct<life);
    if(!viable.length)return plain();
    const survive=viable.filter(x=>x.total<life);
    if(options[0].direct>=life)
      return pick((survive[0]||viable[0]).r,'block-now',(survive[0]||viable[0]).total);
    if(options[0].total>=life && survive.length)
      return pick(survive[0].r,'block-later',survive[0].total);
  }
  if(kind==='attack' && ready.length && enemyLife>0){
    const options=ranked.filter(r=>r.action.type==='attack').map(r=>{
      const a=ready.find(x=>x.uid===r.action.uid);
      if(!a)throw Error('Unmapped legal attacker');
      const rest=ready.filter(x=>x!==a);
      const forced=defenders.some(b=>b.mustBlock);
      let floor=forced?Infinity:hit(a,null)+exchange(rest,defenders);
      for(const b of defenders)if(!forced||b.mustBlock)floor=Math.min(floor,hit(a,b)+exchange(rest,defenders.filter(x=>x!==b)));
      return {r,floor};
    });
    const finish=options.find(x=>x.floor>=enemyLife);
    if(finish)return pick(finish.r,'pressure',finish.floor);
  }
  return plain();
}
