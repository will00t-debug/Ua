// White Sword guard. The caller supplies a view masked for the acting seat.
// Compare only public combat and legal moves. Never simulate future draws.
import {legalUniversalActions,universalPublicView,universalAttackDamage,universalImpact,
  universalImpactNull,effectiveHandRequiredEnergy,universalCardEnergy} from '../engine.mjs'

function eq(a,b){
  return a===b || (!!a && !!b && typeof a==='object' && typeof b==='object' &&
    Object.keys(a).length===Object.keys(b).length &&
    Object.keys(a).every(k=>Object.hasOwn(b,k) && eq(a[k],b[k])))
}
function check(value){if(!value)throw Error('Inconsistent White Sword position')}
// White Sword static exchange. Inputs contain visible units only. A unit may
// attack or defend at most once. No prediction of LIFE, draws or new effects.
function hit(a,d){
  return d ? (a.bp>=d.bp&&!d.ward?a.impact:0) : a.damage
}
const without=(xs,x)=>xs.filter(c=>c!==x)
const replies=guards=>{
  const must=guards.filter(c=>c.must)
  return must.length?must:[null,...guards]
}
function exchange(hits,guards,slots=hits.length){
  // Return the maximum damage the attacker can force against optimal blocks,
  // and the floor for every distinct first declaration. Slots are spent even
  // if the opponent has to block. Mask popcount fixes remaining slots.
  const memo=new Map()
  function force(available,ready,left){
    if(!available||left<=0)return 0
    const key=available*32+ready
    if(memo.has(key))return memo.get(key)
    let best=0
    for(const [i,a] of hits.entries()){
      if(!(available&(1<<i)))continue
      const rest=available^(1<<i)
      const choices=guards.filter((c,j)=>ready&(1<<j))
      let worst=Infinity
      for(const d of replies(choices)){
        const remaining=d?ready^(1<<guards.indexOf(d)):ready
        const amount=hit(a,d)+force(rest,remaining,left-1)
        worst=Math.min(worst,amount)
      }
      best=Math.max(best,worst)
    }
    memo.set(key,best)
    return best
  }
  const all=(1<<hits.length)-1,full=(1<<guards.length)-1
  const opening=hits.map((a,i)=>{
    let early=Infinity,damage=Infinity
    if(slots<=0)return {early:0,damage:0}
    for(const d of replies(guards)){
      const taken=hit(a,d)
      const rest=d?full^(1<<guards.indexOf(d)):full
      early=Math.min(early,taken)
      damage=Math.min(damage,taken+force(all^(1<<i),rest,slots-1))
    }
    return {early,damage}
  })
  return {opening,damage:Math.max(0,...opening.map(x=>x.damage))}
}
function allowAttack(life,theirs,base,alt,attackers,guards){
  if(base.early>=theirs||alt.damage<base.damage)return null
  if(alt.early>=theirs)return 'finish-now'
  if(alt.damage>base.damage&&base.damage<theirs)return 'force-damage'
  if(base.damage>=theirs)return null
  return null
}
function remove(xs,unit){return xs.filter(c=>c!==unit)}
// White Sword only. Estimate a SINGLE paid Raid from known cards. No
// discounts, entry searches, optional enemy rests or hypothetical draws.
// Do not assume replacement of a full front or count a host twice.
function raidUnit(pack,board,host,id){
  const top=pack.cards[id],base=pack.cards[host.id]
  if(!base||!top?.raidName||top.ap>board.ap||top.energy>board.energy||
    host.stacked||base.raidName||!top.raidBaseNames.includes(base.name))return null
  const bonus=id==='BLC-2-067'&&base.energy>=4
  return {id,bp:top.bp+(bonus?1000:0),damage:bonus?2:1,impact:top.raidImpact||0}
}

function future(pack,board,alive){
  const front=alive.filter(x=>x.refresh&&x.canAttackNext)
  const back=exchange(front,board.reply).damage
  let projected=back,volley=front.length,raid=null,raidBase=null,source=null
  for(const id of board.raidCards){
    for(const [zone,cards] of [['front',alive],['energy',board.energyBases]]){
      if(zone==='energy'&&alive.length>=4)continue
      for(const host of cards){
        const attacker=raidUnit(pack,board,host,id)
        if(!attacker)continue
        const attackers=[...remove(front,host),attacker]
        const value=exchange(attackers,board.reply).damage
        if(value<projected||(value===projected&&attackers.length<=volley))continue
        projected=value
        volley=attackers.length
        raid=id
        raidBase=host.id
        source=zone
      }
    }
  }
  return {back,bodies:front.length,names:new Set(alive.map(x=>x.name)).size,
    draw:front.filter(x=>x.draw).length,impact:front.filter(x=>x.impact).length,
    wards:alive.filter(x=>x.ward&&x.refresh).length,finish:back>=board.theirs,
    projected,volley,raid,raidBase,source,gain:projected-back,theirs:board.theirs}
}

// The current hit and survival come before any projected raid.
function rank(x){
  if(x.left<=0)return -100000+x.left
  return 50000*Number(x.finish)+5000*Number(x.left>=2)+
    550*Math.min(x.back,4)+100*x.draw+75*x.bodies+50*x.impact+35*x.wards+
    24*x.names+20*Math.min(x.gain,4)+8*x.volley+5*x.left
}

function solve(pack,board){
  const {hits,guards,all,current,life,slots}=board
  const memo=new Map(),leaf=new Map()
  const mask=(xs,cards)=>xs.reduce((m,x)=>m|(1<<cards.indexOf(x)),0)
  function stop(hp,alive){
    const k=mask(alive,all)
    if(!leaf.has(k))leaf.set(k,future(pack,board,alive))
    return {left:hp,...leaf.get(k)}
  }
  function branch(hp,ready,alive,remaining,left,a,d){
    const falls=d&&a.bp>=d.bp
    const after=hp-hit(a,d)
    const survivors=falls?remove(alive,d):alive
    if(after<=0||!left||!remaining.length)return stop(after,survivors)
    return minimax(after,d?remove(ready,d):ready,survivors,remaining,left)
  }
  function minimax(hp,ready,alive,remaining,left){
    const key=[hp,mask(ready,all),mask(alive,all),mask(remaining,hits),left].join('/')
    if(memo.has(key))return memo.get(key)
    const forced=ready.filter(d=>d.must)
    const opts=forced.length?forced:[null,...ready]
    let worst=stop(hp,alive)
    for(const a of remaining){
      let best=null
      const rest=remove(remaining,a)
      for(const d of opts){
        const x=branch(hp,ready,alive,rest,left-1,a,d)
        if(!best||rank(x)>rank(best))best=x
      }
      if(rank(best)<rank(worst))worst=best
    }
    memo.set(key,worst)
    return worst
  }
  return function assess(d){
    const end=branch(life,guards,all,hits,slots,current,d)
    return {now:hit(current,d),total:life-end.left,...end}
  }
}

function improvement(life,base,alt){
  if(alt.now>=life)return null
  if(base.now>=life)return 'save-now'
  if(alt.left<=0)return null
  if(base.left<=0)return 'save-later'
  if(alt.now>base.now||alt.left<base.left||alt.back<base.back)return null
  if(alt.draw<base.draw||alt.wards<base.wards||alt.impact<base.impact)return null
  if(alt.projected<base.projected)return null
  if(alt.bodies<base.bodies||alt.volley<base.volley){
    // Cover at two only with a spare attacker and a finishing reply
    // already on the board. A possible raid is not a substitute.
    if(life===2&&alt.left>base.left&&alt.theirs===1&&alt.finish&&
       alt.names>=base.names&&alt.bodies>=2)return 'protect-two'
    return null
  }
  if(alt.finish&&!base.finish)return 'reply-lethal'
  if(alt.back>base.back)return 'keep-counter'
  if(alt.left>base.left)return 'free-guard'
  if(alt.bodies>base.bodies&&alt.names>=base.names)return 'save-body'
  if(alt.raid&&alt.projected>=alt.theirs&&base.projected<alt.theirs&&
    alt.names>=base.names)return 'raid-pressure'
  return null
}

// Reuse one board calculation for emergency blocks, preserving a counterattack
// and covering an extra hit at two LIFE. Seat numbers stay native to the engine.
function combat(pack,v,me,original,legal){
  const opp=1-me
  const home=Array.isArray(pack)?pack[me]:pack
  function front(v,visible,seat){
    return visible.front.flatMap((u,slot)=>{
      if(!u)return []
      const x=v.players[seat].front[slot],d=(Array.isArray(pack)?pack[seat].cards[u.cardId]??pack[1-seat].cards[u.cardId]:pack.cards[u.cardId])??{}
      check(x.uid===u.uid)
      const banned=kind=>u.restrictions?.some(r=>r.kind===kind)
      const noAttack=x.attackBanned?.turn===v.turn&&x.attackBanned.stamp===x.fieldEntryStamp
      const lock=x.blockBannedUntil
      const noBlock=lock&&lock.stamp===x.fieldEntryStamp&&
        v.players[lock.granter]?.ownTurns<lock.untilOwnTurnStart
      const canAttackNext=!(d.cannotAttack||banned('cannotAttack'))
      return [{id:u.cardId,slot,uid:u.uid,stacked:!!x.stack?.length,name:d.name,
        bp:u.bp,ready:u.ready,canAttackNext,canAttack:canAttackNext&&!noAttack,
        guard:!(banned('cannotBlock')||noBlock),
        refresh:u.ready||!(banned('skipNextActive')||banned('cannotActive')||x.ownEffectActiveOnly),
        must:!!d.mustBlock||x.forcedBlockThisTurn?.turn===v.turn,
        draw:!!d.effects?.onAttack?.some(job=>job.op==='draw'),
        impact:Number(universalImpact(pack,v,x)),damage:universalAttackDamage(pack,v,x),
        ward:!!universalImpactNull(pack,v,x)}]
    })
  }

  function board(v){
    const view=universalPublicView(pack,v,me)
    const [us,them]=[me,opp].map(i=>front(v,view.players[i],i))
    const life=[me,opp].map(i=>view.players[i].lifeCount)
    const cap=v.attackCap?.[v.active]
    const limit=n=>cap==null?n:Math.max(0,Math.min(n,cap-v.attacksThisTurn))
    return {view,life,us,them,limit}
  }

  const readyGuard=x=>x.ready&&x.guard
  const nextAttack=x=>x.refresh&&x.canAttackNext
  const without=(xs,c)=>xs.filter(x=>x!==c)
  const byMove=(xs,a)=>a.uid?xs.find(c=>c.uid===a.uid):null
  const baseOf=(options,original)=>options.find(x=>eq(x.action,original))

  function defend(v,original){
    if(original?.type!=='chooseBlock'||v.status!=='playing'||v.active!==opp||
      v.pending?.player!==me||v.pending?.kind!=='block')return null
    const choices=legal.filter(a=>a.type==='chooseBlock')
    if(!choices.some(a=>eq(a,original)))return null
    const {view,life,us,them,limit}=board(v)
    const b=view.battle
    check(b&&b.uid===v.pending.attackerUid)
    const hits=them.filter(c=>c.uid!==b.uid&&c.ready&&c.canAttack)
    const guards=us.filter(readyGuard),slots=limit(hits.length)
    const current={bp:b.bp,damage:b.damage,impact:Number(b.impact)}
    const reply=them.filter(c=>c.guard&&c.refresh)
    const energy=view.players[me].energyTotal
    const ap=v.players[me].apCards.filter(c=>c.inPlay).length
    const energyBases=v.players[me].energy.flatMap((c,slot)=>c?
      [{slot,id:c.cardId,stacked:!!c.stack?.length}]:[])
    const raidCards=[...new Set(v.players[me].hand.map(c=>c.cardId).filter(id=>home.cards[id]?.raidName))]
    const score=solve(home,{life:life[0],theirs:life[1],all:us,hits,guards,slots,current,reply,
      energyBases,raidCards,energy,ap})
    const pierce=slots?hits.filter(c=>c.impact>0):[]
    const maxBp=Math.max(0,...pierce.map(x=>x.bp))
    const piercers=Math.min(slots,pierce.length)
    const options=choices.map(action=>{
      const unit=byMove(us,action)
      check(!action.uid||unit)
      const falls=!!unit&&current.bp>=unit.bp
      // Immediate cost of using this character. The solve fields below also
      // account for subsequent hits and can therefore lose more characters.
      const after=without(guards,unit)
      const losesDraw=falls&&unit.draw&&nextAttack(unit)
      const losesImpact=falls&&unit.impact>0&&nextAttack(unit)
      const losesWard=falls&&unit.ward&&unit.refresh
      const others=without(us,unit)
      const safeLeft=after.length
      const antiLeft=piercers?after.filter(x=>x.ward||x.bp>maxBp).length:0
      return {action,id:unit?.id??null,bp:unit?.bp??0,...score(unit),
        falls,losesDraw,losesImpact,losesWard,
        losesOnlyDraw:losesDraw&&!others.some(x=>x.draw&&nextAttack(x)),
        losesOnlyImpact:losesImpact&&!others.some(x=>x.impact>0&&nextAttack(x)),
        losesOnlyWard:losesWard&&!others.some(x=>x.ward&&x.refresh),
        safeLeft,antiLeft,shortage:Math.max(0,slots-safeLeft),
        uncoveredImpact:Math.max(0,piercers-antiLeft)}
    })
    return {us,them,limit,life,attacker:b.cardId,remaining:slots,guards:guards.length,piercers,
      impact:current.impact,damage:current.damage,energy,ap,base:baseOf(options,original),options}
  }
  if(original.type==='chooseBlock')return defend(v,original)
  const {life,us,them,limit}=board(v)
  const attacks=legal.filter(a=>a.type==='attack')
  if(attacks.length<2||attacks.some(a=>a.targetUid||!byMove(us,a)))return null
  const hits=attacks.map(a=>byMove(us,a)),slots=limit(hits.length)
  if(!slots)return null
  const guards=them.filter(readyGuard)
  const {opening}=exchange(hits,guards,slots)
  const index=attacks.findIndex(a=>eq(a,original))
  check(index>=0)
  const base=opening[index],options=[]
  for(const [i,action] of attacks.entries()){
    if(hits[i].id===hits[index].id)continue
    const score=opening[i],reason=allowAttack(...life,base,score,slots,guards.length)
    if(reason)options.push({action,reason,score})
  }
  options.sort((a,b)=>Number(b.reason==='finish-now')-Number(a.reason==='finish-now')||
    b.score.damage-a.score.damage||b.score.early-a.score.early)
  const pick=options[0]
  if(!pick)return null
  if(pick.reason==='finish-now'&&life[1]===1&&hits[index].draw&&slots>=2&&base.damage>=1&&
     base.damage===pick.score.damage&&pick.score.early>base.early&&pick.score.early===1)return null
  return pick
}

function normalBlock(q){
  const b=q.base
  const opts=q.options.filter(x=>x.id!==b.id).map(x=>({
    x,reason:improvement(q.life[0],b,x)
  })).filter(t=>t.reason)
  opts.sort((a,b)=>rank(b.x)-rank(a.x)||a.x.now-b.x.now)
  return opts[0]
}
// A printed Raid is only a reason to keep a body when no other current
// host can support that same card. Do not count a possible draw or discount.
function anchors(v,q,me,pack){
  const us=v.players[me]
  const pool=[...us.front,...us.energy].filter(Boolean)
  const single=new Map()
  for(const id of new Set(us.hand.map(c=>c.cardId))){
    const hosts=pool.filter(c=>raidUnit(pack,q,{id:c.cardId,stacked:!!c.stack?.length},id))
    if(hosts.length===1)single.set(hosts[0].uid,id)
  }
  return x=>x.falls?(single.get(x.action.uid)??null):null
}
const holds=(x,b)=>x.back>=b.back&&x.projected>=b.projected&&
  x.bodies>=b.bodies&&x.volley>=b.volley&&x.impact>=b.impact&&
  x.draw>=b.draw&&x.wards>=b.wards
function release(q,host){
  const b=q.base
  // Do not volunteer damage against Impact, multi-damage, a forced guard,
  // a surviving blocker, an existing board kill or the last life.
  if(q.life[0]<2||q.impact||q.damage!==1||b.now||!b.falls||b.finish)return null
  const x=q.options.find(o=>!o.id)
  if(!x||x.now!==1||x.left<=0||x.uncoveredImpact||!holds(x,b))return null
  // Prefer a different live blocker if the same counterattack can be kept
  // without paying a life (even when it leaves fewer expendable bodies).
  if(q.options.some(o=>o.id&&o.id!==b.id&&!o.now&&o.left>=x.left&&
    o.back>=x.back&&o.projected>=x.projected&&o.impact>=x.impact&&
    o.draw>=x.draw&&o.wards>=x.wards&&!host(o)))return null
  // If only one life will remain, require the last opposing attack AND
  // immediate printed damage on our existing front. No hypothetical Raid.
  if(x.left===1&&(!x.finish||q.remaining))return null
  if(x.finish)return {x,reason:'yield-finish'}
  if(x.projected>=q.life[1]&&b.projected<q.life[1]&&x.raid&&host(b)===x.raid)
    return {x,reason:'yield-raid'}
  // Otherwise require a visible increase in pressure or preservation of
  // the only attack-draw engine, with a two-life cushion after the volley.
  if(b.losesOnlyImpact&&x.impact>b.impact&&x.back>b.back)
    return {x,reason:'yield-impact'}
  if(b.losesOnlyDraw&&x.draw>b.draw&&x.bodies>b.bodies&&x.bodies>=2&&
     (x.back>b.back||q.life[0]>=4&&q.remaining===0))
    return {x,reason:'yield-draw'}
  return null
}

function earlyBlock(q){
  if(q.impact||q.damage!==1||q.base.now!==1)return null
  const b=q.base
  const xs=q.options.filter(x=>x.id&&!x.now&&x.left>b.left&&x.left===2&&
    x.back>=b.back&&x.projected>=b.projected&&x.uncoveredImpact<=b.uncoveredImpact&&
    !x.losesOnlyImpact&&!x.losesOnlyWard&&!x.losesOnlyDraw)
  xs.sort((x,y)=>y.bodies-x.bodies||y.volley-x.volley||y.impact-x.impact||y.draw-x.draw||x.bp-y.bp)
  return xs[0]
}
function placement(pack,v,me,original,legal){
  if(v.phase!=='main'||v.active!==me||v.pending||v.battle||v.effectQueue.length||
    !['play','raid'].includes(original.type)||original.from)return null
  const p=v.players[me],top=p.hand.find(c=>c.uid===original.uid)
  if(!top||p.life.length>2||p.life.length<1)return null
  const d=pack.cards[top.cardId],ap=p.apCards.filter(x=>x.inPlay&&x.ready).length
  if(d.type!=='character'||d.cannotBlock||ap!==1||d.ap!==1)return null
  const view=universalPublicView(pack,v,me)
  const own=view.players[me],foe=view.players[1-me],life=[own.lifeCount,foe.lifeCount]
  const front=own.front.filter(Boolean),energy=own.energyTotal
  const pressure=foe.front.filter(x=>x&&!pack.cards[x.cardId].cannotAttack).length
  if(front.length>=4||pressure<2||pressure<front.length)return null
  const choices=legal
  check(choices.some(a=>eq(a,original)))
  const open=choices.filter(a=>a.type===original.type&&a.uid===original.uid&&
    !a.from&&!a.replaceUid&&(a.line??'front')==='front'&&p.front[a.slot]==null)
  if(!open.length)return null
  const info=(zone,id)=>({zone,host:id??null})
  const main=(alt,reason,from,to,cost)=>{
    const label=(act,x)=>act.type==='raid'?
      ['raid',top.cardId,x.zone,x.host,act.line??'front'].join('/'):
      ['play',top.cardId,act.line].join('/')
    return {kind:original.type,turn:v.turn,life,original,alt,reason,
      labels:[label(original,from),label(alt,to)],detail:{
        ap,pressure,base:{front:front.length,energy:energy+(original.type==='play'?d.gen:0)},
        alt:{front:front.length+1,energy:energy-cost}}}
  }
  if(original.type==='play'){
    // A normal deployment will refresh for defense, not attack immediately.
    // Keep a four-energy floor. Never spend a remaining action point.
    if(original.line!=='energy'||original.replaceUid||front.length>2||energy<4||
      d.gen!==1||d.bp<2500||pressure+1<life[0]+front.length)return null
    return main(open[0],'fill-front',info('energy'),info('front'),0)
  }
  const old=p.front.find(x=>x?.uid===original.baseUid)
  if(!old||!old.ready||original.replaceUid||(original.line??'front')!=='front')return null
  const visible=front.find(x=>x.uid===old.uid)
  if(!visible||pack.cards[old.cardId].cannotAttack||
     visible.restrictions?.some(x=>x.kind==='cannotAttack')||
     (old.attackBanned?.turn===v.turn&&old.attackBanned.stamp===old.fieldEntryStamp))return null
  // For Kenpachi a lower energy host can forfeit both +1000 BP and Damage 2.
  const high=top.cardId==='BLC-2-067'&&pack.cards[old.cardId].energy>=4
  const options=open.flatMap(a=>{
    const c=p.energy.find(x=>x?.uid===a.baseUid)
    if(!c)return []
    const base=pack.cards[c.cardId],cost=base.gen
    if((high&&base.energy<4)||energy-cost<3)return []
    return [{a,id:c.cardId,cost}]
  }).sort((a,b)=>a.cost-b.cost)
  if(!options.length)return null
  const {a,id,cost}=options[0]
  return main(a,'keep-front',info('front',old.cardId),info('energy',id),cost)
}

function preventLethal(pack,state,seatId,action,legal){
  const def=c=>pack.cards[c.cardId]
  const banned=(u,k)=>u.restrictions?.some(r=>r.kind===k)
  const readyNext=(u,c)=>u.ready||!(c.ownEffectActiveOnly||banned(u,'cannotActive')||banned(u,'skipNextActive'))
  const available=(v,c)=>c&&c.raidLockedTurn!==v.turn&&!c.stack?.length&&!def(c).raidName
  const accepts=(v,raid,c)=>available(v,c)&&raid.raidBaseNames.includes(def(c).name)
  const body=d=>({bp:d.bp,ward:!!d.impactNull,must:!!d.mustBlock})
  function board(v,u,seat){
    const attackers=[],guards=[]
    for(const [i,x] of u.front.entries()){
      if(!x)continue
      const c=v.players[seat].front[i],d=def(c),lock=c.blockBannedUntil
      const canRefresh=readyNext(x,c)
      const mayBlock=!(lock&&lock.stamp===c.fieldEntryStamp&&
        v.players[lock.granter]?.ownTurns<lock.untilOwnTurnStart)
      // Opponents must already be ready to defend this turn. Our ordinary new
      // characters refresh for defense, but they cannot attack right away.
      if((seat!==seatId?x.ready:canRefresh)&&mayBlock&&!d.cannotBlock&&!banned(x,'cannotBlock'))
        guards.push({uid:c.uid,bp:x.bp,ward:!!universalImpactNull(pack,v,c),must:!!d.mustBlock})
      const locked=c.attackBanned?.turn===v.turn&&c.attackBanned.stamp===c.fieldEntryStamp
      if((seat!==seatId?canRefresh:x.ready&&!locked)&&!d.cannotAttack&&!banned(x,'cannotAttack'))
        attackers.push({uid:c.uid,bp:x.bp,impact:Number(universalImpact(pack,v,c)),
          damage:universalAttackDamage(pack,v,c)})
    }
    return {attackers,guards}
  }

  function context(v,a){
    if(v.status!=='playing'||v.turn<5||v.active!==seatId||
       v.phase!=='main'||v.pending||v.battle||v.effectQueue.length||a?.from||a?.replaceUid||
       !['play','raid'].includes(a?.type))return null
    const us=v.players[seatId],physical=us.hand.find(c=>c.uid===a.uid)
    const ap=us.apCards.filter(x=>x.inPlay&&x.ready).length
    if(!physical||!ap||us.life.length<1||us.life.length>4)return null
    const top=def(physical)
    if(top.type!=='character'||top.ap!==1||top.frontForbidden||top.cannotBlock)return null
    const raid=a.type==='raid'
    if(raid?(a.line??'front')!=='front':a.line!=='energy')return null
    const opts=legal
    if(!opts.some(x=>eq(x,a)))return null
    const both=universalPublicView(pack,v,seatId).players
    const ours=both[seatId],theirs=both[1-seatId]
    const front=ours.front.filter(Boolean).length,energy=ours.energyTotal
    if(front>=4)return null
    const zone='front'
    const choices=opts.filter(x=>x.type===a.type&&x.uid===a.uid&&!x.from&&!x.replaceUid&&
      (x.line??'front')===zone&&!us[zone][x.slot])
    if(!choices.length)return null
    const own=board(v,ours,seatId),foe=board(v,theirs,1-seatId)
    const old=raid?us.front.find(c=>c?.uid===a.baseUid):null
    if(raid&&(!old||!own.attackers.some(c=>c.uid===old.uid)))return null
    const life=[ours.lifeCount,theirs.lifeCount]
    const hand=us.hand.filter(c=>c.uid!==a.uid)
    const cap=v.attackCap?.[seatId]
    const strike=hits=>exchange(hits,foe.guards,cap==null?hits.length:
      Math.max(0,Math.min(hits.length,cap-v.attacksThisTurn))).damage
    const danger=guards=>exchange(foe.attackers,guards).damage
    return {v,a,ap,top,physical,me:us,old,opts,choices,front,energy,own,foe,life,hand,strike,danger}
  }

  // Energy-to-front changes must leave the currently affordable cards,
  // every known energy Raid base and the corresponding front slots available.
  function reserves(q,production){
    let floor=Math.min(4,production),slots=0
    const bases=new Set()
    for(const c of q.hand){
      const d=def(c),need=effectiveHandRequiredEnergy(pack,q.v,seatId,d,c)
      if(need>production)continue
      floor=Math.max(floor,need)
      if(!d.raidName)continue
      const hosts=q.me.energy.filter(h=>accepts(q.v,d,h))
      for(const h of hosts)bases.add(h.uid)
      if(hosts.length||(!q.old&&accepts(q.v,d,q.physical)))slots++
    }
    if(q.opts.some(x=>x.type==='activate'&&q.me.energy.some(c=>c?.uid===x.uid&&c.cardId==='BLC-4-060')))
      slots=Math.max(1,slots)
    return {floor,slots,bases}
  }

  function towardFront(q){
    const {old,top,energy,own,me,front,life,ap,foe,danger,strike,v,a}=q
    const production=energy+(old?0:top.gen)
    const limits=reserves(q,production)
    if(front+1+limits.slots>4)return null
    const line=old?[...own.guards.filter(x=>x.uid!==old.uid),body(top)]:own.guards
    const extra=[...own.guards,body(top)]
    const before=danger(line),after=danger(extra)
    if(after>=life[0])return null
    if(before<life[0])return null
    const paid=h=>raidUnit(pack,{energy,ap},{id:h.cardId,stacked:!!h.stack?.length},top.id)
    const natural=old?paid(old):null
    if(old&&!natural)return null
    const initial=old?[...own.attackers.filter(x=>x.uid!==old.uid),natural]:own.attackers
    const prior=strike(initial)
    const picks=[]
    for(const alt of q.choices){
      const host=old?me.energy.find(x=>x?.uid===alt.baseUid):null
      if(old&&(!host||limits.bases.has(host.uid)))continue
      const remaining=production-(host?universalCardEnergy(pack,v,seatId,host):top.gen)
      if(remaining<limits.floor)continue
      const unit=host?paid(host):null
      if(old&&(!unit||unit.bp<natural.bp||unit.damage<natural.damage))continue
      const damage=unit?strike([...own.attackers,unit]):prior
      if(damage<prior)continue
      picks.push({alt,host,remaining,damage})
    }
    picks.sort((l,r)=>r.damage-l.damage||r.remaining-l.remaining)
    if(!picks.length)return null
    const {alt,host,remaining,damage}=picks[0]
    const labels=old?['raid/'+top.id+'/front/'+old.cardId+'/front','raid/'+top.id+'/energy/'+host.cardId+'/front']:
      ['play/'+top.id+'/energy','play/'+top.id+'/front']
    return {kind:a.type,turn:v.turn,life,original:a,alt,labels,
      reason:'survive-line',
      detail:{ap,pressure:foe.attackers.length,energyFloor:limits.floor,reservedSlots:limits.slots,
        base:{front,energy:production,guards:line.length,damage:before,attack:prior},
        alt:{front:front+1,energy:remaining,guards:extra.length,damage:after,attack:damage}}}
  }
  const q=context(state,action)
  return q?towardFront(q):null
}

// Per-match memory contains only public intervention flags and turn numbers.
// The page commits the returned copy only if the current move was accepted.
export function refine(pack,v,a,me,memory={}){
  if(v.status!=='playing'||(v.pending?.player??v.active)!==me)return null
  const {turn}=v,life=v.players[me].life.length
  const block=a.type==='chooseBlock',attack=a.type==='attack'
  if(!block&&!attack&&!['play','raid'].includes(a.type))return null
  if(!block&&turn<5)return null
  if(block&&(v.pending?.kind!=='block'||v.active===me||life<1||life>4))return null
  if(attack&&(memory.attack===turn||v.active!==me||v.phase!=='attack'||a.targetUid||
     v.battle||v.pending||v.effectQueue.length||v.players.every(p=>p.life.length>3)))return null
  const legal=legalUniversalActions(pack,v)
  function pick(action,reason,flags={}){
    if(!action||eq(action,a)||!legal.some(x=>eq(action,x)))return null
    return {action,reason,memory:{...memory,...flags}}
  }
  if(!attack&&!block){
    if(memory.placement===turn||life>4)return null
    if(Array.isArray(pack))return null
    const p=placement(pack,v,me,a,legal)
    if(p)return pick(p.alt,p.reason,{placement:turn})
    if(memory.optional===turn)return null
    const q=preventLethal(pack,v,me,a,legal)
    if(q)return pick(q.alt,q.reason,{placement:turn,optional:turn})
    return null
  }
  const q=combat(pack,v,me,a,legal)
  if(attack)return q?pick(q.action,q.reason,{attack:turn}):null
  if(!q?.base||q.options.length<2)return null
  if(life<=3&&(turn>=5||life===1)){
    const swap=normalBlock(q)
    if(swap)return pick(swap.x.action,swap.reason)
  }
  if(a.uid&&turn>=5&&!memory.released&&memory.optional!==turn){
    const r=release(q,anchors(v,q,me,Array.isArray(pack)?pack[me]:pack))
    if(r&&(r.x.finish||r.x.left>=2&&r.x.projected>=q.life[1]))
      return pick(r.x.action,r.reason,{released:true,optional:turn})
  }
  if(!a.uid&&life===2&&!memory.cover){
    const x=earlyBlock(q)
    if(x)return pick(x.action,'two-life-cover',{cover:true})
  }
  return null
}
