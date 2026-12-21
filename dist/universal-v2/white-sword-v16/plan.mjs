// White Sword. Evaluate complete MAIN lines on the already sealed worker input.
// Never continue through unresolved choices or play a hypothetical draw. Replan
// from the next accepted position, without persisting a hand or a move queue.
import {dispatchUniversalAction,legalUniversalActions,universalPublicView,
 universalAttackDamage,universalImpact,universalImpactNull} from '../engine.mjs'
import {solveCombat} from './combat.mjs?ws=113'

const ROOTS=4, NODES=8, DEPTH=4
const ap=p=>p.apCards.filter(c=>c.ready).length
const side=(pack,i)=>Array.isArray(pack)?pack[i]:pack
const kind=a=>a.type==='next'?'next':a.type+'-'+(a.line??'front')
const same=(a,b)=>Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>a[k]===b[k])

// Symmetric hand copies and interchangeable open slots get one representative.
// Distinct Raid hosts are different choices. Avoid destructive replacements.
function choices(ctx,s,legal,preferred){
 const {ids,cards}=ctx,p=s.players[1],seen=new Set(),list=[]
 const occupied=[...p.front,...p.energy].filter(Boolean)
 const add=m=>{
  if(!['play','raid'].includes(m.type)||m.from||m.replaceUid)return
  const id=ids.get(m.uid),card=cards[id]
  if(!card||card.type!=='character')return
  const k=kind(m),sig=[k,id,m.baseUid??''].join('/')
  if(seen.has(sig))return
  seen.add(sig)
  const raid=m.type==='raid',front=(m.line??'front')==='front'
  const host=raid?occupied.find(c=>c.uid===m.baseUid):null
  const base=host&&cards[host.cardId]
  const bonus=base&&card.effects?.onPlay?.some(e=>e.op==='raidBaseEnergyThen'&&base.energy>=e.minEnergy)
  const enables=!raid&&p.hand.some(h=>{
   const next=cards[ids.get(h.uid)]
   return h.uid!==m.uid&&next?.raidBaseNames?.includes(card.name)
  })
  const weight=(preferred&&preferred.uid===m.uid?55:0)+(raid&&front?50:front?12:0)+
   (bonus?20:0)+(enables?8:0)+(front?card.bp/1000:card.gen*4)+
   (host&&p.energy.includes(host)&&front?6:0)
  list.push({move:m,weight})
 }
 if(preferred&&preferred.type!=='next')add(preferred)
 for(const m of legal)add(m)
 if(preferred?.type==='next')list.push({move:preferred,weight:Infinity})
 if(preferred){
  const i=list.findIndex(x=>x.move===preferred)
  if(i<0)return []
  list[i].weight=Infinity
 }
 return list.sort((a,b)=>b.weight-a.weight).map(c=>c.move)
}

function snapshot(ctx,s){
 const {pack}=ctx,view=universalPublicView(pack,s,1)
 const row=i=>view.players[i].front.flatMap((u,slot)=>{
  if(!u)return []
  const c=s.players[i].front[slot],d=side(pack,i).cards[u.cardId]
  if(!d||u.faceDown)throw Error('Unsupported public front')
  const banned=k=>u.restrictions?.some(r=>r.kind===k)
  const locked=c.blockBannedUntil
  const cannotBlock=locked&&locked.stamp===c.fieldEntryStamp&&s.players[locked.granter]?.ownTurns<locked.untilOwnTurnStart
  const noAttack=c.attackBanned?.turn===s.turn&&c.attackBanned.stamp===c.fieldEntryStamp
  const attack=!d.cannotAttack&&!banned('cannotAttack')
  const bonus=(c.buffs||[]).filter(x=>x.untilTurn===s.turn).reduce((n,x)=>n+(x.bp||0),0)
  return [{uid:c.uid,bp:u.bp,ready:!!u.ready,nextBp:Math.max(0,u.bp-bonus),
   canAttack:attack&&!noAttack,canAttackNext:attack,
   guard:!banned('cannotBlock')&&!cannotBlock,
   must:!!d.mustBlock||c.forcedBlockThisTurn?.turn===s.turn,nextMust:!!d.mustBlock,
   refresh:!(banned('skipNextActive')||banned('cannotActive')||c.ownEffectActiveOnly||c.mmm2SkipEndActive===s.turn),
   impact:Number(universalImpact(pack,s,c)),damage:universalAttackDamage(pack,s,c),ward:!!universalImpactNull(pack,s,c)}]
 })
 const us=row(1),them=row(0)
 const life=view.players[1].lifeCount,theirs=view.players[0].lifeCount
 const solution=solveCombat({us,them,life,theirs,cap:s.attackCap?.[1]??4})
 const {lethal,danger,counter,guards,damage,score,attacks,lost,removed}=solution.best
 const energy=view.players[1].energyTotal
 const hand=s.players[1].hand.length
 // Surviving material and usable energy for the next MAIN. No assumptions
 // about the next card drawn or what the opponent will deploy.
 const survivors=us.length-lost,pressure=survivors-(them.length-removed)
 const resources=24*Math.min(4,energy)+10*Math.min(2,Math.max(0,energy-4))+
  11*Math.min(8,hand)+12*pressure
 return {lethal,danger,counter,guards,damage,attacks,floor:solution.damageFloor,
  life,theirs,energy,hand,front:us.length,survivors,pressure,score:score+resources}
}
function playable(s){
 return s.status==='playing'&&s.active===1&&!s.pending&&!s.effectQueue.length&&!s.battle
}
function step(ctx,s,m){
 ctx.expanded++
 const next=dispatchUniversalAction(ctx.pack,s,m,{actor:1})
 if(!playable(next)){ctx.pending++;return null}
 return next
}
// Each first action gets the same expansion quota. Every scored position
// actually crossed MAIN -> ATTACK through the reducer. A legal pass may
// end a branch early; partial branches never count as finished placements.
function search(ctx,root,action){
 const end=ctx.expanded+NODES
 let best=null
 function finish(s,path,left){
  if(s.phase!=='attack')return
  const result=snapshot(ctx,s)
  ctx.complete++
  if(!best||result.score>best.score)best={...result,path,left}
 }
 const first=step(ctx,root,action)
 if(!first)return null
 const path=[kind(action)]
 if(action.type==='next'){finish(first,path,ap(root.players[1]));return best}
 function visit(s,seq){
  if(s.phase!=='main'||ctx.expanded>=end){ctx.pruned++;return}
  const legal=legalUniversalActions(ctx.pack,s),pass=legal.find(m=>m.type==='next')
  const left=ap(s.players[1])
  if(pass){
   const after=step(ctx,s,pass)
   if(after)finish(after,seq,left)
  }
  if(seq.length>=DEPTH){ctx.pruned++;return}
  const options=choices(ctx,s,legal)
  // Depth-first so a complete 3 AP sequence can finish under this quota.
  for(let i=0;i<options.length;i++){
   if(ctx.expanded+2>end){ctx.pruned+=options.length-i;break}
   const m=options[i],next=step(ctx,s,m)
   if(next)visit(next,[...seq,kind(m)])
  }
 }
 visit(first,path)
 return best
}
function improves(base,alt){
 if(base.lethal)return null
 if(alt.lethal)return 'turn-finish'
 if(alt.danger||alt.floor<base.floor||alt.attacks<base.attacks)return null
 // No emergency trade based on a premature board. Conserve the original
 // energy curve up to six and never give up a remaining action to intervene.
 if(alt.energy<Math.min(base.energy,6)||alt.left>base.left||alt.survivors<base.survivors)return null
 if(base.danger&&alt.guards>base.guards)return 'turn-cover'
 if(!alt.left&&alt.damage>=base.damage&&alt.counter<=base.counter&&
    alt.guards>=base.guards&&alt.score>=base.score+75&&alt.front>=base.front&&
    (alt.floor>base.floor||alt.counter<base.counter))return 'turn-pressure'
 return null
}

export function inspectTurn(pack,maskedState,base,me=1,memory={}){
 const v=maskedState
 if(me!==1||v?.phase!=='main'||v.turn<5||!playable(v)||!['next','play','raid'].includes(base?.type)||
    base.from||base.replaceUid||v.players.every(p=>p.life.length>4)||!v.players[1].hand.length)return null
 const s=structuredClone(v)
 const ctx={pack,cards:side(pack,1).cards,ids:new Map(s.players[1].hand.map(h=>[h.uid,h.cardId])),
  expanded:0,complete:0,pruned:0,pending:0}
 const legal=legalUniversalActions(pack,s),preferred=legal.find(m=>same(m,base))
 if(!preferred)return null
 const roots=choices(ctx,s,legal,preferred)
 if(roots.length<2)return null
 const original=search(ctx,s,preferred)
 if(!original)return null
 ctx.pruned+=Math.max(0,roots.length-ROOTS)
 let action=preferred,reason='keep',best=original,compared=0
 for(const alt of roots.slice(1,ROOTS)){
  const trial=search(ctx,s,alt)
  if(!trial)continue
  compared++
  const why=improves(original,trial)
  if(why&&(best===original||trial.score>best.score)){best=trial;action=alt;reason=why}
 }
 if(!compared)return null
 const changed=action!==preferred
 const {expanded,complete,pruned,pending}=ctx
 return {action,reason,memory:changed?{...memory,placement:s.turn}:{...memory},
  detail:{expanded,complete,pruned,pending,compared,ap:ap(s.players[1]),base:original,best,changed}}
}
export function planTurn(pack,maskedState,base,me=1,memory={}){
 // Optional refinement: unsupported boards leave the worker move intact.
 try{
  const result=inspectTurn(pack,maskedState,base,me,memory)
  return result?.detail.changed?result:null
 }catch{return null}
}
