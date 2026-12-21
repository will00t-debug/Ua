import test from 'node:test'
import assert from 'node:assert/strict'
import {solveCombat} from '../dist/universal-v2/white-sword-v16/combat.mjs'
const c=(uid,bp,o={})=>({uid,bp,...o})
const battle=(us,them,extra={})=>solveCombat({life:2,theirs:2,us,them,...extra})

test('ordinary attacks still leave defenders after end refresh; locked units do not',()=>{
 const foe=c('foe',4000,{guard:false}),me=c('me',2000)
 const live=battle([me],[foe],{life:1}),lock=battle([{...me,refresh:false}],[foe],{life:1})
 assert.equal(live.all.guards,1)
 assert.equal(live.all.danger,false)
 assert.equal(live.all.lost,1)
 assert.equal(live.hold.attacks,0)
 assert.equal(live.best.attacks,1)
 assert.equal(lock.all.guards,0)
 assert.equal(lock.all.danger,true)
 assert.equal(lock.all.counter,1)
 assert.equal(lock.best.first,null)
 assert.deepEqual(lock.best,lock.oneLess)
 assert.deepEqual(lock.best,lock.hold)
})

test('weak attackers stay, tied blockers retire, and enemy blockers get start refresh',()=>{
 const foe=c('f',4000,{must:true})
 const small=battle([c('s',3000,{guard:false})],[foe])
 assert.equal(small.all.removed,0)
 assert.equal(small.all.damage,0)
 assert.equal(small.all.lost,0)
 assert.equal(small.all.counter,1)
 const locked=battle([c('s',3000,{guard:false})],[{...foe,refresh:false}])
 assert.equal(locked.all.counter,0)
 const tie=battle([c('s',4000)],[foe])
 assert.equal(tie.all.removed,1)
 assert.equal(tie.all.counter,0)
})
test('a forced blocker makes Impact first and a double direct hit second lethal',()=>{
 const us=[c('double',1500,{damage:2}),c('impact',4000,{impact:1})]
 const block=c(0,4000,{must:true})
 const win=battle(us,[block],{theirs:3})
 assert.deepEqual(win.best.order,['impact','double'])
 assert.deepEqual(win.openings.map(x=>x.damageFloor),[1,3])
 assert(win.best.lethal&&win.damageFloor===3)
 assert(!win.oneLess.lethal)
 assert.equal(battle(us,[{...block,ward:true}],{theirs:3}).damageFloor,2)
 assert.equal(battle(us,[block],{theirs:3,cap:1}).damageFloor,1)
 assert.equal(battle(us,[],{theirs:4}).damageFloor,3)
})
test('exhausted units, guard restrictions, no attackers and reply cap',()=>{
 const me=c(0,4000,{ready:false})
 const foe=c(1,4000,{ready:false,nextImpact:1})
 const x=battle([me],[foe],{life:1})
 assert.deepEqual(x.openings,[])
 assert.equal(x.hold,null)
 assert.equal(x.oneLess,null)
 assert(x.best.danger)
 assert(!battle([{...me,nextWard:true}],[foe],{life:1}).best.danger)
 assert(!battle([me],[foe],{life:1,replyCap:0}).best.danger)
 assert(!battle([me],[{...foe,canAttackNext:false}],{life:1}).best.danger)
 assert.equal(battle([{...me,nextGuard:false}],[foe]).best.guards,0)
 assert.equal(battle([c('a',4000,{canAttack:false})],[]).best.attacks,0)
 assert.equal(battle([],[]).best.score,0)
})
test('malformed public input is rejected; unused private fields are never touched',()=>{
 const z=c('a',1000)
 assert.throws(()=>battle([z,z],[]))
 assert.throws(()=>battle([],[],{life:0}))
 assert.throws(()=>battle([],[],{replyCap:-1}))
 assert.throws(()=>battle([c(1,NaN)],[]))
 assert.throws(()=>battle(Array(5).fill(z),[]))
 const x={life:1,theirs:1,us:[z],them:[]}
 for(const obj of [z,x])for(const field of ['hand','deck','lifeOrder','cardId','rng','seed','winner'])
  Object.defineProperty(obj,field,{get(){throw new Error('private field')}})
 assert(solveCombat(x).best.lethal)
})

// Independent miniature enumerator. Arrays, no transposition keys and no
// material scoring. A terminal must outrank every material difference.
function oracle(us,them,hp,foeHp,cap,replyCap){
 const omit=(xs,c)=>xs.filter(x=>x!==c)
 const blocks=xs=>xs.some(x=>x.must)?xs.filter(x=>x.must):[null,...xs]
 const hurt=(a,d)=>!d?a.damage:a.bp>=d.bp&&!d.ward?a.impact:0
 function force(attack,guards,n){
  if(!n||!attack.length)return 0
  return Math.max(...attack.map(a=>Math.min(...blocks(guards).map(d=>
   hurt(a,d)+force(omit(attack,a),omit(guards,d),n-1)))))
 }
 function visit(spent,busy,alive,left){
  if(left<=0)return 1
  const angry=alive.filter(x=>x.canAttackNext&&(x.refresh||x.ready&&!busy.includes(x)))
  const guard=us.filter(x=>x.guard&&(x.refresh||x.ready&&!spent.includes(x)))
  let result=force(angry,guard,replyCap)>=hp?-1:0
  if(spent.length<cap){
   const ready=alive.filter(x=>x.guard&&x.ready&&!busy.includes(x))
   for(const a of us.filter(x=>x.canAttack&&x.ready&&!spent.includes(x))){
    const outcomes=blocks(ready).map(d=>visit([...spent,a],[...busy,d],
     d&&a.bp>=d.bp?omit(alive,d):alive,left-hurt(a,d)))
    result=Math.max(result,Math.min(...outcomes))
   }
  }
  return result
 }
 return [Math.min(foeHp,force(us.filter(x=>x.ready&&x.canAttack),them.filter(x=>x.ready&&x.guard),cap)),visit([],[],them,foeHp)]
}
test('minimax kill and survival agree with an exhaustive two-phase oracle',()=>{
 let s=112
 const r=n=>((s=Math.imul(s,1664525)+1013904223>>>0)>>>8)%n
 const team=()=>Array.from({length:1+r(3)},(_,uid)=>c(uid,1000*(1+r(4)),{
  damage:r(2)+1,impact:r(2),must:!r(3),guard:!!r(4),ready:!!r(4),refresh:!!r(3),
  canAttack:!!r(4),canAttackNext:!!r(4),ward:!r(4)
 }))
 for(let i=0;i<300;i++){
  const us=team(),them=team(),life=1+r(4),theirs=1+r(4),cap=r(5),replyCap=r(5)
  const board={us,them,life,theirs,cap,replyCap},snapshot=structuredClone(board)
  const x=solveCombat(board)
  const [floor,win]=oracle(us,them,life,theirs,cap,replyCap)
  assert.equal(x.damageFloor,floor)
  assert.equal(x.best.lethal,win===1)
  assert.equal(x.best.danger,win===-1)
  assert.equal(x.best.attacks,x.best.order.length)
  assert.equal(x.best.score,Math.max(x.stop.score,...x.openings.map(y=>y.score)))
  assert.deepEqual(board,snapshot)
  assert.equal(solveCombat({...board,us:us.slice().reverse(),them:them.slice().reverse()}).best.score,x.best.score)
 }
})
