import {createAotV2Pack} from '../dist/universal-v2/aot-pack.mjs'
import {createGimStagingPack} from '../dist/universal-v2/gim-staging-pack.mjs'
export const A=createAotV2Pack(),G=createGimStagingPack()
import test from 'node:test'
import assert from 'node:assert/strict'
import {newUniversalMatch,legalUniversalActions as legal,dispatchUniversalAction as act} from '../dist/universal-v2/engine.mjs'
const levi='AOT-2-042',event='GIM-1-079'
function setup(pack,hand,energy,front=[]){
 const counts={}
 let left=50
 for(const id of new Set([...hand,...energy,...front,...Object.values(pack.cards).filter(c=>c.type==='character'&&c.color===pack.cards[hand[0]].color&&!['final','special','color'].includes(c.trigger)).map(c=>c.id)])){
  counts[id]=Math.min(left,4);left-=counts[id];if(!left)break
 }
 const s=newUniversalMatch(pack,{decks:[counts,counts]}),p=s.players[0]
 s.phase='main';s.turn=5;p.ownTurns=3
 p.deck.push(...p.hand,...p.life)
 function take(id){const i=p.deck.findIndex(c=>c.cardId===id);assert.ok(i>=0);return p.deck.splice(i,1)[0]}
 p.hand=hand.map(take);p.life=p.deck.splice(0,7)
 for(const [line,ids] of Object.entries({energy,front}))ids.forEach((id,i)=>p[line][i]={...take(id),ready:true,fieldEntryStamp:s.nextFieldEntryStamp++})
 for(const c of p.apCards)c.inPlay=c.ready=true
 return s
}
const save=s=>JSON.parse(JSON.stringify(s))
const ap=s=>s.players[0].apCards.filter(c=>c.ready).length
function use(pack,s,id,type){
 const uid=s.players[0].hand.find(c=>c.cardId===id).uid
 const a=legal(pack,s).find(x=>x.uid===uid&&x.type===type&&!x.replaceUid&&(!x.line||x.line==='front'))
 assert.ok(a,JSON.stringify(legal(pack,s).filter(x=>x.uid===uid)))
 return save(act(pack,s,a))
}
for(const mode of ['discard','done','blocked'])test('AOT-2-042 RAID '+mode,()=>{
 let s=setup(A,[levi],['AOT-1-002','AOT-1-006','AOT-1-007'],['AOT-1-008'])
 if(mode==='blocked')s.players[0].apEffectReadyBanTurn=s.turn
 const top=s.players[0].deck[0].uid
 s=use(A,s,levi,'raid')
 assert.equal(ap(s),2)
 assert.deepEqual(s.players[0].hand.map(c=>c.uid),[top])
 const skip=mode==='done'
 s=save(act(A,s,legal(A,s).find(a=>skip?a.mode==='done':a.mode==='discard'&&a.uid===top)))
 assert.equal(ap(s),mode==='discard'?3:2)
 assert.equal(s.players[0].outside.some(c=>c.uid===top),!skip)
 assert.equal(s.players[0].hand.length,skip?1:0)
 assert.equal(s.pending,null)
 legal(A,s)
})
function playEvent(){
 const s=setup(G,[event,'GIM-1-045','GIM-1-050','GIM-1-041'],['GIM-1-041','GIM-1-055'])
 const t=use(G,s,event,'event')
 assert.equal(ap(t),2)
 assert.equal(t.players[0].deck.length,s.players[0].deck.length-1)
 assert.ok(t.players[0].hand.some(c=>c.uid===s.players[0].deck[0].uid))
 return t
}
for(const [first,second] of [['GIM-1-045','GIM-1-050'],['GIM-1-050','GIM-1-045']])
 test('GIM-1-079 saved discount applies once to '+first,()=>{
  let s=use(G,playEvent(),'GIM-1-041','play')
  assert.equal(ap(s),1)
  s=use(G,s,first,'play')
  assert.equal(ap(s),1)
  s=use(G,s,second,'play')
  assert.equal(ap(s),0)
 })
test('GIM-1-079 rejects changed names after reload',()=>{
 const s=playEvent()
 s.continuousStates.find(e=>e.sourceCardId===event).filter.namesAny[0]='有村 麻央'
 assert.throws(()=>legal(G,s),/Unproven hand discount source/)
})

import {DISCOUNT_KIND,definitionGrantsDiscount,definitionGrantsUsedEventDiscount} from '../dist/universal-v2/ap-discounts.mjs'
test('shared discounts preserve scalar restrictions and exact printed names across JSON',()=>{
 for(const op of [DISCOUNT_KIND,'frontNameOnceApDiscount']){
  for(const filter of [{name:'A',noRaid:true},{trait:'B'},{cardType:'event',printedRequiredEnergyAtMost:2},{namesAny:['A','B']}]) {
   const source={op,filter,fromUsedEvent:op===DISCOUNT_KIND}
   assert.ok(definitionGrantsDiscount(source,save(filter)))
   assert.equal(definitionGrantsUsedEventDiscount(source,save(filter)),op===DISCOUNT_KIND)
   for(const changed of [{},{...filter,color:'red'},{name:'A',noRaid:false},{trait:'C'},{cardType:'event',printedRequiredEnergyAtMost:3},{namesAny:['A','B','C']},{namesAny:['B','A']}]){
    assert.equal(definitionGrantsDiscount(source,changed),false)
    assert.equal(definitionGrantsUsedEventDiscount(source,changed),false)
   }
  }
 }
})
