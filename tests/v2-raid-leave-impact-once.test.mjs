// Regression for the duplicated postImpact callback at effect-raid-leave.
// Run with node --test tests/v2-raid-leave-impact-once.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import {createBleachV2Pack} from '../dist/universal-v2/bleach-pack.mjs'
import {DESIGNATED_BLEACH_DECKS} from '../dist/universal-v2/bleach-designated-decks.mjs'
import {newUniversalMatch,dispatchUniversalAction,legalUniversalActions,assertUniversalMatch} from '../dist/universal-v2/engine.mjs'

const pack=createBleachV2Pack()
const deck=Object.fromEntries(DESIGNATED_BLEACH_DECKS.find(d=>d.key==='white-sword').entries.map(c=>[c.cardId,c.copies]))
function take(p,id){
 for(const zone of [p.deck,p.hand,p.life]){
  const i=zone.findIndex(c=>c.cardId===id)
  if(i>=0)return zone.splice(i,1)[0]
 }
 throw Error('No remaining copy of '+id)
}
function fixture(n){
 const s=newUniversalMatch(pack,{decks:[deck,deck],first:0,seed:1652501483,attackerChoosesLife:true})
 const [a,b]=s.players
 const top=take(b,'BLC-2-067'),base=take(b,'BLC-3-008')
 top.stack.push(base)
 const attacker=take(a,'BLC-2-067')
 attacker.stack.push(take(a,'BLC-3-008'))
 for(const [owner,c] of [[a,attacker],[b,top]]){
  c.ready=true
  c.fieldEntryStamp=s.nextFieldEntryStamp++
  owner.front[0]=c
 }
 // First use a second attacker. On a lone attack the duplicate callback can
 // silently reselect the same attacker. Two attackers disallow that fallback.
 const first=take(a,'BLC-1-083')
 first.ready=true
 first.fieldEntryStamp=s.nextFieldEntryStamp++
 a.front[1]=first
 // Use trigger-free cards to isolate the pending LIFE target itself.
 b.deck.push(...b.life.splice(0))
 for(let i=0;i<=n;i++)b.life.push(take(b,'BLC-2-069'))
 s.phase='attack'
 assertUniversalMatch(pack,s)
 let current=act(s,'attack',a=>a.uid===first.uid)
 current=act(current,'chooseBlock',a=>a.uid==null)
 current=act(current,'chooseAttackLife',a=>a.indices[0]===n)
 assert.equal(current.players[1].life.length,n)
 assert.equal(current.pending,null)
 return {s:current,base}
}
function act(s,type,filter=()=>true){
 const action=legalUniversalActions(pack,s).find(a=>a.type===type&&filter(a))
 assert(action,'missing legal '+type+' during '+(s.pending?.kind||s.phase))
 return dispatchUniversalAction(pack,s,action,{actor:s.pending?.player??s.active})
}
for(const mode of ['pay','decline'])for(const n of [1,3]){
 test('Raid leave '+mode+' at '+n+' LIFE resolves a single Impact 1',()=>{
  let {s,base}=fixture(n)
  const blocker=s.players[1].front[0].uid
  const original=s.players[1].life.map(c=>c.uid)
  const hand=s.players[1].hand.length
  s=act(s,'attack')
  s=act(s,'chooseBlock',a=>a.uid===blocker)
  assert.equal(s.pending?.kind,'effect-raid-leave')
  assert.equal(Number(s.pending.postImpact),1)
  s=act(s,'chooseRaidLeave',a=>a.mode===mode)
  assert.equal(s.players[1].hand.length,hand-Number(mode==='pay'))
  assert.equal(s.players[1].front[0]?.uid,mode==='pay'?base.uid:undefined)
  assert.equal(s.pending?.kind,'attack-life-target')
  assert.equal(s.pending.player,0)
  assert.equal(s.pending.count,1)
  assert.deepEqual(s.players[1].life.map(c=>c.uid),original)
  assert.equal(s.effectQueue.some(e=>['additionalBattleDamage','battleImpactDamage'].includes(e.op)),false)
  s=act(s,'chooseAttackLife',a=>a.indices[0]===n-1)
  assert.deepEqual(s.players[1].life.map(c=>c.uid),original.slice(0,-1))
  assert.notEqual(s.pending?.kind,'attack-life-target')
  assert.equal(s.status,n===1?'finished':'playing')
  if(n===1)assert.equal(s.winner,0)
  assertUniversalMatch(pack,s)
 })
}
