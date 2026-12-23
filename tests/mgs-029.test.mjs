import {createMgsV2Pack} from '../dist/universal-v2/mgs-pack.mjs'
import {newUniversalMatch,legalUniversalActions as legal,dispatchUniversalAction as act,assertUniversalMatch as check} from '../dist/universal-v2/engine.mjs'
const pack=createMgsV2Pack(),P=[pack,pack],id=n=>'MGS-1-'+String(n).padStart(3,'0')
const counts=Object.fromEntries([26,27,29,9,3,4,6,7,10,11,12,13,14].map(n=>[id(n),n===14?2:4]))
let s=newUniversalMatch(P,{decks:[counts,counts]}),p=s.players[0]
s.phase='main';s.turn=5;p.ownTurns=3
p.deck.push(...p.hand,...p.life);p.hand=[];p.life=[]
function take(n){return p.deck.splice(p.deck.findIndex(c=>c.cardId===id(n)),1)[0]}
p.energy=[3,26,27,4].map(n=>({...take(n),ready:true,fieldEntryStamp:s.nextFieldEntryStamp++}))
p.hand=[take(29),take(9),take(9)];p.life=p.deck.splice(0,7)
for(const c of p.apCards)c.inPlay=c.ready=true
p.outside.push(take(6));const opp=s.players[1];opp.front=opp.deck.filter(c=>pack.cards[c.cardId].type==='character').slice(0,4).map(c=>opp.deck.splice(opp.deck.indexOf(c),1)[0]).map(c=>({...c,ready:true,fieldEntryStamp:s.nextFieldEntryStamp++}))
s=act(P,s,legal(P,s).find(a=>a.type==='event'))
import assert from 'node:assert/strict'
import test from 'node:test'
assert.equal(legal(P,s).length,2)
for(const a of legal(P,s)){
 const fieldId=p.energy.find(c=>c.uid===a.uid).cardId
 for(const pick of [false,true])test(fieldId+' retirement, choose target = '+pick,()=>{
  let t=act(P,s,a)
  assert.ok(t.pending)
  t=JSON.parse(JSON.stringify(t))
  const choices=legal(P,t)
  const target=choices.find(x=>!!x.uid===pick)
  assert.ok(target)
  t=act(P,t,target)
  check(P,t)
  const side=t.players[0]
  assert.ok(side.outside.some(c=>c.uid===a.uid))
  assert.equal(side.deck.length,s.players[0].deck.length-1)
  assert.equal(side.hand.length,3+Number(pick&&fieldId===id(26)))
  if(pick&&fieldId===id(27))assert.ok(t.players[1].outside.some(c=>c.uid===target.uid))
  assert.equal(side.nextNamedHandApCut.amount,1)
  const ready=u=>u.players[0].apCards.filter(c=>c.ready).length
  const play=u=>act(P,u,legal(P,u).find(x=>x.type==='play'&&x.line==='front'&&!x.replaceUid&&u.players[0].hand.some(c=>c.uid===x.uid&&c.cardId===id(9))))
  const first=play(t)
  assert.equal(ready(first),ready(t))
  assert.equal(first.players[0].nextNamedHandApCut,null)
  assert.equal(ready(play(first)),ready(t)-1)
 })
}
