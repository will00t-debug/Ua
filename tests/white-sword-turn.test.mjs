import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createBleachV2Pack} from '../dist/universal-v2/bleach-pack.mjs'
import {DESIGNATED_BLEACH_DECKS} from '../dist/universal-v2/bleach-designated-decks.mjs'
import {assertUniversalMatch,newUniversalMatch,legalUniversalActions,dispatchUniversalAction} from '../dist/universal-v2/engine.mjs'
import {inspectTurn,planTurn} from '../dist/universal-v2/white-sword-v16/plan.mjs'
import {hiddenSlots,visibleUidSet,applyHiddenIds} from '../dist/universal-v2/ai-v3/observation.mjs'
const pack=createBleachV2Pack()
const deck=k=>Object.fromEntries(DESIGNATED_BLEACH_DECKS.find(l=>l.key===k).entries.map(c=>[c.cardId,c.copies]))
const low='BLC-1-083',regular='BLC-4-070',high='BLC-3-008',raid='BLC-2-067',generator='BLC-3-009'
const pass={type:'next'}
function fixture({us=[],them=[],energy=[],hand=[],life=2,theirs=2,budget=1,cross=false}){
 const p=cross?[pack,pack]:pack
 const s=newUniversalMatch(p,{decks:[deck(cross?'renruki':'white-sword'),deck('white-sword')],seed:816,first:1,attackerChoosesLife:true})
 s.turn=9;s.phase='main'
 for(const [i,pl] of s.players.entries()){
  pl.ownTurns=i+4
  pl.deck.push(...pl.hand.splice(0),...pl.life.splice(0))
  const take=id=>{
   const j=pl.deck.findIndex(c=>c.cardId===id)
   assert(j>=0)
   return pl.deck.splice(j,1)[0]
  }
  for(const [k,ids] of [['front',i?us:them],['energy',i?energy:[]]])for(const [j,id] of ids.entries()){
   pl[k][j]={...take(id),fieldEntryStamp:s.nextFieldEntryStamp++,ready:true}
  }
  pl.hand=i?hand.map(take):pl.deck.splice(0,4)
  pl.life=pl.deck.splice(0,7)
  pl.outside.push(...pl.life.splice(i?life:theirs))
  pl.apCards.forEach((c,j)=>{c.inPlay=true;c.ready=i===1&&j<budget})
 }
 assertUniversalMatch(p,s)
 // Supply an already substituted input, like the actual worker.
 const visible=visibleUidSet(p,s,1)
 const replace=()=>s.players.map(q=>hiddenSlots(q,visible).map(c=>c.cardId).reverse())
 assert(applyHiddenIds(s,visible,replace()))
 return {s,p}
}
test('MAIN pass versus a two-action energy then Raid line',()=>{
 const {p,s}=fixture({energy:[high,low],hand:[generator,raid],budget:2})
 const before=structuredClone(s)
 const r=inspectTurn(p,s,pass,1,{released:true})
 assert(r)
 assert.equal(r.reason,'turn-finish')
 assert.equal(r.detail.base.lethal,false)
 assert.deepEqual(r.detail.best.path,['play-energy','raid-front'])
 assert.equal(r.detail.best.left,0)
 assert.equal(r.detail.best.floor,2)
 assert.equal(r.memory.released,true)
 assert.equal(r.memory.placement,s.turn)
 assert.deepEqual(s,before)
 const next=dispatchUniversalAction(p,s,r.action,{actor:1})
 const follow=planTurn(p,next,pass,1,r.memory)
 assert.equal(follow.action.type,'raid')
 assert.equal(dispatchUniversalAction(p,next,follow.action,{actor:1}).players[1].front[0].ready,true)
})
test('preserve an energy deployment enabling the remaining AP to finish',()=>{
 const {s,p}=fixture({energy:[high,low],hand:[generator,raid],budget:2})
 const base=legalUniversalActions(p,s).find(a=>a.type==='play'&&a.line==='energy')
 const probe=inspectTurn(p,s,base,1)
 assert(probe?.detail.base.lethal)
 assert.equal(probe.detail.base.path.length,2)
 assert.equal(planTurn(p,s,base,1),null)
})
test('cross deck has the same public two-action opportunity and never uses hypothetical draws',()=>{
 const {p,s}=fixture({cross:true,energy:[high,low],hand:[generator,raid],budget:2})
 const r=inspectTurn(p,s,pass,1)
 assert.equal(r?.reason,'turn-finish')
 const x=structuredClone(s)
 const seen=visibleUidSet(p,x,1)
 const shuffled=x.players.map(pl=>hiddenSlots(pl,seen).map(c=>c.cardId).reverse())
 assert(applyHiddenIds(x,seen,shuffled))
 x.rng=321
 assert.deepEqual(inspectTurn(p,x,pass,1),r)
 assert(!JSON.stringify(r.detail).includes('BLC-'))
 const o=fixture({cross:true,energy:[high,low],hand:[generator],budget:2})
 const single=inspectTurn(o.p,o.s,pass,1)
 assert(!single?.detail.best.lethal)
})
test('avoid sacrificing energy for one temporary blocker or bypassing an unresolved choice',()=>{
 const {s,p}=fixture({them:[regular],life:1,hand:[high],energy:[generator,regular]})
 const back=legalUniversalActions(p,s).find(m=>m.type==='play'&&m.line==='energy')
 const info=inspectTurn(p,s,back,1)
 assert(info?.detail.base.danger)
 assert.equal(planTurn(p,s,back,1),null)
 const x=fixture({hand:['BLC-4-066',regular],energy:[regular]})
 const original=legalUniversalActions(x.p,x.s).find(m=>m.type==='play'&&m.uid===x.s.players[1].hand[0].uid)
 assert.equal(planTurn(x.p,x.s,original,1),null)
 assert.equal(planTurn(x.p,x.s,pass,0),null)
})
test('bounded branching in a crowded legal position, no mutation or card IDs in summaries',()=>{
 const {s,p}=fixture({budget:3,energy:[generator,high],us:[regular],them:[low,regular],hand:[low,high,regular,raid,raid,generator]})
 const r=inspectTurn(p,s,pass,1)
 assert(r&&r.detail.expanded<=32&&r.detail.complete>=2&&r.detail.pruned>0)
 assert(!JSON.stringify(r.detail).includes('uid'))
 assert.deepEqual(inspectTurn(p,s,pass,1),r)
})
