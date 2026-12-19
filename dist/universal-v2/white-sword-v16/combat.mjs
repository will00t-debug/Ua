// Public board abstraction. Attacks and blocks consume one action per unit.
// Keep the end-of-turn refresh for our units and start refresh for theirs.
// No hidden draws, LIFE triggers, new plays, or triggered text are simulated.
// The two sides optimize a common heuristic in opposite directions.
const count=Array.from({length:16},(_,n)=>n.toString(2).split('1').length-1)
const index=b=>31-Math.clz32(b)
const mask=(xs,predicate)=>xs.reduce((m,u,i)=>predicate(u)?m|(1<<i):m,0)
function units(xs){
 if(!Array.isArray(xs)||xs.length>4)throw new RangeError('Expected at most four front units')
 const ids=new Set()
 return xs.map(u=>{
  if(!u||u.uid==null||ids.has(u.uid))throw new TypeError('Each front unit needs a distinct uid')
  ids.add(u.uid)
  const damage=u.damage??1,impact=Number(u.impact??0)
  const nextBp=u.nextBp??u.bp,nextDamage=u.nextDamage??damage,nextImpact=Number(u.nextImpact??impact)
  if(![u.bp,nextBp].every(x=>Number.isFinite(x)&&x>=0)||
     ![damage,impact,nextDamage,nextImpact].every(x=>Number.isSafeInteger(x)&&x>=0))
   throw new RangeError('Invalid public combat values')
  const guard=u.guard??true,ward=!!u.ward,must=!!u.must
  return {uid:u.uid,bp:u.bp,damage,impact,guard,ward,must,ready:u.ready??true,
   canAttack:u.canAttack??true,canAttackNext:u.canAttackNext??true,refresh:u.refresh??true,
   nextBp,nextDamage,nextImpact,nextGuard:u.nextGuard??guard,
   nextWard:u.nextWard??ward,nextMust:u.nextMust??must}
 })
}
function lossValues(xs){
 // Around 70 points for a 4000 BP body, compared with 100 per LIFE.
 const cost=xs.map(c=>30+Math.round(Math.min(6000,c.nextBp)/100)+
   8*Number(c.nextImpact>0)+8*Number(c.nextDamage>1)+5*Number(!!c.nextWard))
 const values=[0]
 for(let m=1;m<(1<<xs.length);m++)values[m]=values[m&(m-1)]+cost[index(m&-m)]
 return values
}
const hp=n=>100*n-(n===1?25:0)
const WIN=10000
// Every legal block or pass; a losing attacker remains on the front.
// A tied battle retires only the blocker. Impact and direct damage differ.
function exchanges(attackers,guards,next){
 const must=mask(guards,d=>next?d.nextMust:d.must)
 return attackers.map(a=>{
  const block=guards.map((d,i)=>{
   const falls=next?a.nextBp>=d.nextBp:a.bp>=d.bp
   const ward=next?d.nextWard:d.ward
   return {used:1<<i,lost:falls?1<<i:0,hit:falls&&!ward?(next?a.nextImpact:a.impact):0}
  })
  const pass={used:0,lost:0,hit:next?a.nextDamage:a.damage}
  return Array.from({length:1<<guards.length},(_,available)=>{
   const forced=available&must
   const result=forced?[]:[pass]
   for(let m=forced||available;m;m&=m-1)result.push(block[index(m&-m)])
   return result
  })
 })
}
// Input arrays contain occupied slots only. "refresh" means a rested unit
// can become active at the next relevant reset. "ready" alone says nothing
// about the existence of a reset lock. Input order breaks symmetric ties.
export function solveCombat({us,them,life,theirs,cap=4,replyCap=4}){
 if(![life,theirs].every(n=>Number.isInteger(n)&&n>0&&n<=50)||
    ![cap,replyCap].every(n=>Number.isInteger(n)&&n>=0))
  throw new RangeError('Invalid LIFE or attack budget')
 const a=units(us),b=units(them)
 const aa=(1<<a.length)-1,bb=(1<<b.length)-1
 const available=mask(a,c=>c.ready&&c.canAttack),guards=mask(b,c=>c.ready&&c.guard)
 const readyA=mask(a,c=>c.ready&&c.nextGuard),newA=mask(a,c=>c.refresh&&c.nextGuard)
 const readyB=mask(b,c=>c.ready&&c.canAttackNext),newB=mask(b,c=>c.refresh&&c.canAttackNext)
 const limit=Math.min(cap,count[available])
 const valueA=lossValues(a),valueB=lossValues(b)
 const swings=exchanges(a,b,false),replies=exchanges(b,a,true)
 // Reply chooses the attack order to minimize our outcome. Our blocks
 // maximize it. Find the best continuation separately for each response.
 const replyMemo=new Map()
 function counterplay(attackers,blockers,lifeLeft,slots){
  if(lifeLeft<=0)return {score:-WIN,left:0,lost:0}
  if(!attackers||!slots)return {score:hp(lifeLeft),left:lifeLeft,lost:0}
  const k=((lifeLeft*5+slots)*16+attackers)*16+blockers
  const cached=replyMemo.get(k)
  if(cached)return cached
  let worst=null
  // With static text, another attack cannot improve the defending side.
  for(let at=attackers;at;at&=at-1){
   const bit=at&-at
   let best=null
   for(const x of replies[index(bit)][blockers]){
    const r=counterplay(attackers^bit,blockers^x.used,lifeLeft-x.hit,slots-1)
    const score=r.left?r.score-valueA[x.lost]:-WIN
    if(!best||score>best.score)best=x.lost?{score,left:r.left,lost:r.lost|x.lost}:r
   }
   if(!worst||best.score<worst.score)worst=best
   if(!worst.left)break
  }
  replyMemo.set(k,worst)
  return worst
 }
 // The score difference in this two-attack-phase model is for ranking,
 // never a calibrated probability of winning a real match.
 const terminal=new Map()
 function stop(spent,used,lost,enemyLife){
  const defense=newA|(readyA&~spent)
  const attackers=(newB|(readyB&~used))&~lost
  const key=(((Math.max(0,enemyLife)*16+defense)*16+attackers)*16+lost)*5+count[spent]
  const cache=terminal.get(key)
  if(cache)return cache
  const lethal=enemyLife<=0
  const reply=lethal?{left:life,lost:0}:counterplay(attackers,defense,life,Math.min(replyCap,count[attackers]))
  const score=lethal?WIN-count[spent]:!reply.left?-WIN:
    reply.score-hp(enemyLife)+valueA[aa]-valueB[bb^lost]
  const end={score,left:reply.left,theirLeft:Math.max(0,enemyLife),guards:count[defense],
   removed:count[lost],lost:count[reply.lost],attacks:count[spent]}
  terminal.set(key,end)
  return end
 }
 // Simultaneously evaluate free stopping, all attacks, holding a fresh
 // blocker before refresh, and one attack below the available budget.
 const FREE=0,ALL=1,HOLD=2,LESS=3
 const memo=new Map(),openings=[]
 const prefer=(x,y)=>!x||x.end.score<y.end.score||
    (x.end.score===y.end.score&&x.end.attacks<y.end.attacks)
 function visit(spent,used,lost,enemyLife){
  const k=((Math.max(0,enemyLife)*16+spent)*16+used)*16+lost
  const cache=memo.get(k)
  if(cache)return cache
  const n=count[spent],reserve=readyA&~spent
  const finish=enemyLife<=0||n===limit
  const here={end:stop(spent,used,lost,enemyLife),i:-1,next:null}
  const choices=[here,finish?here:null,reserve?here:null,
   limit>0&&n<limit&&(n===limit-1||finish)?here:null]
  let damageFloor=theirs-here.end.theirLeft
  if(!finish)for(let at=available^spent;at;at&=at-1){
   const bit=at&-at,i=index(bit)
   const worst=[null,null,null,null]
   let floor=Infinity
   for(const x of swings[i][guards^used]){
    const next=visit(spent|bit,used|x.used,lost|x.lost,enemyLife-x.hit)
    floor=Math.min(floor,next.damageFloor)
    for(let j=FREE;j<=LESS;j++){
     const c=next.choices[j]
     if(c&&(!worst[j]||c.end.score<worst[j].end.score))worst[j]=c
    }
   }
   damageFloor=Math.max(damageFloor,floor)
   // A reserve requires an unused, eligible body. Its presence and the
   // attack budget do not depend on the opponent's chosen block.
   for(let j=FREE;j<=LESS;j++){
    const child=worst[j]
    if(!child)continue
    const opening=!spent&&j===FREE
    if(opening||prefer(choices[j],child)){
     const pick={end:child.end,i,next:child}
     if(opening)openings.push({...line(pick),damageFloor:floor})
     if(prefer(choices[j],child))choices[j]=pick
    }
   }
  }
  const result={choices,damageFloor}
  memo.set(k,result)
  return result
 }
 function line(node){
  if(!node)return null
  const {end}=node,order=[]
  for(let p=node;p.i!==-1;p=p.next)order.push(a[p.i].uid)
  return {...end,first:order[0]??null,order,damage:theirs-end.theirLeft,
   counter:life-end.left,lethal:end.theirLeft===0,danger:end.left===0}
 }
 const {choices,damageFloor}=visit(0,0,0,theirs)
 return {best:line(choices[FREE]),all:line(choices[ALL]),hold:line(choices[HOLD]),
  oneLess:line(choices[LESS]),stop:line({end:stop(0,0,0,theirs),i:-1}),openings,damageFloor}
}
