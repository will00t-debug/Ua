import {createGimStagingPack} from '../dist/universal-v2/gim-staging-pack.mjs'
import {newUniversalMatch,legalUniversalActions as legal,dispatchUniversalAction as act} from '../dist/universal-v2/engine.mjs'
const G=createGimStagingPack(),P=[G,G],id=n=>'GIM-2-'+String(n).padStart(3,'0')
const counts=Object.fromEntries([29,24,23,2,4,5,6,7,15,25,26,27,28].map(n=>[id(n),n===28?2:4]))
function setup(frontTarget=24){
 const s=newUniversalMatch(P,{decks:[counts,counts]}),p=s.players[0]
 s.phase='main';s.turn=7;p.ownTurns=4
 p.deck.push(...p.hand,...p.life);p.hand=[];p.life=[]
 function put(n,ready){return {...p.deck.splice(p.deck.findIndex(c=>c.cardId===id(n)),1)[0],ready,fieldEntryStamp:s.nextFieldEntryStamp++}}
 p.front=[put(29,true),put(5,true),put(26,true),put(frontTarget,false)]
 p.energy=[null,put(23,true),put(2,false),put(27,true)]
 p.hand=p.deck.splice(0,6);p.life=p.deck.splice(0,7)
 for(const c of p.apCards)c.inPlay=c.ready=true
 return s
}
const save=s=>JSON.parse(JSON.stringify(s))
import test from 'node:test'
import assert from 'node:assert/strict'
import {universalBp,universalImpact} from '../dist/universal-v2/engine.mjs'
const actions=s=>legal(P,s)
const step=(s,a)=>save(act(P,s,a,{actor:0}))
const main=s=>actions(s).find(x=>x.type==='activate'&&x.mode==='gim2GrantReturn')
for(const [line,index,high,immune] of [['front',3,true,true],['front',3,true,false],['energy',2,false]])test('Saki selects '+line+(immune?' immune':'')+' after a room reload',()=>{
 let s=setup(immune?24:26)
 const p=s.players[0],target=p[line][index].uid
 s=step(s,main(s))
 assert.deepEqual(actions(s).map(a=>a.uid).sort(),[p.front[3].uid,p.energy[2].uid].sort())
 s=step(s,actions(s).find(x=>x.uid===target))
 assert.equal(s.players[0][line][index].ready,true)
 assert.equal(main(s),undefined)
 const source=s.players[0].front[0]
 assert.equal(universalBp(P,s,source),high?5000:4000)
 assert.equal(universalImpact(P,s,source),high?1:0)
 for(let i=0;i<2;i++)s=step(s,actions(s).find(x=>x.type==='next'))
 assert.equal(s.players[0].hand.some(c=>c.uid===target),!immune)
 if(immune)assert.equal(s.players[0].front[3].uid,target)
})
test('Saki must be in front and cannot wake another Saki',()=>{
 const s=setup()
 const p=s.players[0]
 p.energy[3].ready=false
 const t=step(s,main(s))
 assert.ok(!actions(t).some(a=>a.uid===p.energy[3].uid))
 p.energy[0]=p.front[0]
 p.front[0]=null
 assert.equal(main(s),undefined)
})
test('Saki needs four first-year names or Ume',()=>{
 const s=setup(),p=s.players[0]
 p.hand.push(p.energy[1],p.front[3],p.front[1])
 p.energy[1]=p.front[3]=p.front[1]=null
 assert.equal(main(s),undefined)
 p.front[1]=p.hand.pop()
 assert.ok(main(s))
})
test('GIM-2-015 uses the same main choice routing for a triggerless peek',()=>{
 const s=setup(15),p=s.players[0]
 const i=p.deck.findIndex(c=>!G.cards[c.cardId].trigger)
 assert.ok(i>=0)
 p.deck.unshift(...p.deck.splice(i,1))
 const top=p.deck[0].uid
 const q=step(s,actions(s).find(a=>a.mode==='gim2PeekNone'))
 const choices=actions(q)
 assert.deepEqual(choices.map(a=>a.mode),['skip','outside'])
 assert.equal(step(q,choices[0]).players[0].deck[0].uid,top)
 assert.ok(step(q,choices[1]).players[0].outside.some(c=>c.uid===top))
})
