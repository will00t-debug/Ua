import test from 'node:test';
import {raidBoxListed,raidFeatureLive} from '../dist/universal-v2/raid-box.mjs';
import assert from 'node:assert/strict';
import {officialV2Pack} from '../dist/universal-v2/official-entry.mjs';
import {validateUniversalDeck} from '../dist/universal-v2/pack.mjs';
import {newUniversalMatch,legalUniversalActions,dispatchUniversalAction,
 assertUniversalMatch,universalBp,universalImpact,universalImpactNull,universalAttackDamage}
 from '../dist/universal-v2/engine.mjs';

// Rugia span.raidBorder splits one print into ordinary text and raid-frame
// text. Q51 / Q552: the frame is live only with a face-up card underneath.
// Ordinary play still resolves the text outside the frame.
function deckFor(pack, featured){
 const deck={};
 const caps={final:0,color:0,special:0};
 const add=(id,n)=>{
  const c=pack.cards[id];
  if(!c)throw Error('missing '+id);
  let k=Math.min(n,(c.maxCopies||4)-(deck[id]||0));
  if(Object.prototype.hasOwnProperty.call(caps,c.trigger)){
   k=Math.min(k,4-caps[c.trigger]);
   if(k>0)caps[c.trigger]+=k;
  }
  if(k<=0)return;
  deck[id]=(deck[id]||0)+k;
 };
 for(const id of featured)add(id,2);
 let left=50-Object.values(deck).reduce((n,c)=>n+c,0);
 for(const c of Object.values(pack.cards)){
  if(left<=0)break;
  if(c.type!=='character'||c.energy>1||featured.includes(c.id))continue;
  const before=50-left;
  add(c.id,Math.min(4-(deck[c.id]||0),left));
  left-=Object.values(deck).reduce((n,x)=>n+x,0)-before;
 }
 if(left>0)throw Error('short deck');
 assert.deepEqual(validateUniversalDeck(pack,deck),[]);
 return deck;
}
function take(s,p,id){
 for(const zone of ['hand','deck','life','outside']){
  const pile=s.players[p][zone],i=pile.findIndex(c=>c.cardId===id);
  if(i>=0)return pile.splice(i,1)[0];
 }
 throw Error('Missing '+id);
}
function keepHand(s,p,cards){
 s.players[p].deck.push(...s.players[p].hand.splice(0));
 s.players[p].hand.push(...cards);
}
function fuel(s,p,ids){
 let n=0;
 for(const id of ids){
  const e=take(s,p,id);
  e.ready=true;e.fieldEntryStamp=s.nextFieldEntryStamp++;
  s.players[p].energy[n++]=e;
 }
}

test('Genm ordinary entry discards, and the raid-frame main stays closed',()=>{
 const pack=officialV2Pack('kmr');
 const packs=[pack,pack];
 const deck=deckFor(pack,['KMR-1-044','KMR-1-043','KMR-1-046','KMR-1-046','KMR-1-001']);
 let s=newUniversalMatch(packs,{decks:[deck,deck],first:0,seed:44044});
 fuel(s,0,['KMR-1-046','KMR-1-046','KMR-1-046']);
 const genm=take(s,0,'KMR-1-044');
 const extra=take(s,0,'KMR-1-001');
 keepHand(s,0,[genm,extra]);
 s=dispatchUniversalAction(packs,s,{type:'next'});
 s=dispatchUniversalAction(packs,s,{type:'next'});
 const play=legalUniversalActions(packs,s).find(a=>a.type==='play'&&a.uid===genm.uid&&a.line==='front');
 assert.ok(play);
 s=dispatchUniversalAction(packs,s,play);
 // Ordinary Genm on-play discard is an explicit controller choice.
 assert.equal(s.pending?.kind,'kmr');
 assert.equal(s.pending?.step,'discard');
 const cost=legalUniversalActions(packs,s).find(a=>a.mode==='discard'&&a.uid===extra.uid);
 assert.ok(cost,'the printed on-play discard must name the extra hand card');
 s=dispatchUniversalAction(packs,s,cost);
 assert.equal(s.pending,null);
 const body=s.players[0].front.find(c=>c?.uid===genm.uid);
 assert.ok(body);
 assert.equal(body.stack.length,0);
 assert.equal(s.players[0].outside.some(c=>c.uid===extra.uid),true);
 assert.equal(legalUniversalActions(packs,s).some(a=>a.type==='activate'&&a.uid===genm.uid),false);
 const base=take(s,0,'KMR-1-043'); // A Genm base, not unrelated Kamen Rider Birth.
 base.faceDown=false;
 body.stack=[base];
 s.players[0].outside.push(take(s,0,'KMR-1-044'));
 assert.equal(legalUniversalActions(packs,s).some(a=>a.type==='activate'&&a.uid===genm.uid),true);
 assert.equal(assertUniversalMatch(packs,s),true);
});

test('Fang Joker impact is printed inside the raid frame',()=>{
 const pack=officialV2Pack('kmr');
 const packs=[pack,pack];
 const deck=deckFor(pack,['KMR-2-049','KMR-2-048']);
 let s=newUniversalMatch(packs,{decks:[deck,deck],first:0,seed:49049});
 const rider=take(s,0,'KMR-2-049');
 rider.ready=true;rider.fieldEntryStamp=s.nextFieldEntryStamp++;
 s.players[0].front[0]=rider;
 assert.equal(universalImpact(packs,s,rider),0);
 const base=take(s,0,'KMR-2-048');
 rider.stack=[base];
 assert.equal(universalImpact(packs,s,rider),1);
 assert.equal(universalBp(packs,s,rider),pack.cards['KMR-2-049'].bp);
 assert.equal(assertUniversalMatch(packs,s),true);
});

test('Colossal Titan ordinary play keeps the outside front limit and skips the raid-frame entry',()=>{
 const pack=officialV2Pack('aot');
 const packs=[pack,pack];
 const deck=deckFor(pack,['AOT-2-013','AOT-2-003','AOT-2-004','AOT-2-012','AOT-2-017','AOT-2-001']);
 let s=newUniversalMatch(packs,{decks:[deck,deck],first:0,seed:13013});
 fuel(s,0,['AOT-2-003','AOT-2-004','AOT-2-012','AOT-2-017']);
 const titan=take(s,0,'AOT-2-013');
 const victim=take(s,1,'AOT-2-001');
 victim.ready=true;victim.fieldEntryStamp=s.nextFieldEntryStamp++;
 s.players[1].front[0]=victim;
 keepHand(s,0,[titan]);
 s=dispatchUniversalAction(packs,s,{type:'next'});
 s=dispatchUniversalAction(packs,s,{type:'next'});
 const play=legalUniversalActions(packs,s).find(a=>a.type==='play'&&a.uid===titan.uid&&a.line==='front');
 assert.ok(play);
 s=dispatchUniversalAction(packs,s,play);
 assert.equal(s.pending,null);
 assert.equal(s.players[1].front[0].uid,victim.uid);
 s=dispatchUniversalAction(packs,s,{type:'next'});
 assert.equal(s.players[0].aotFrontLimit,3);
 assert.equal(assertUniversalMatch(packs,s),true);
});


const reviewed=['CSM-1-017','CSM-1-024','CSM-1-031','CSM-1-056','CSM-1-061',
 'CSM-1-066','IMC-1-012','IMC-1-016','IMC-1-020','IMC-1-024',
 'IMC-1-028','IMC-1-043','IMC-1-049','IMC-1-057','IMC-1-078',
 'IMC-1-087','IMC-1-094','IMC-1-102','IMC-1-106','IMC-1-112',
 'MHA-1-010','MHA-1-017','MHA-1-026','MHA-1-051','MHA-1-060',
 'MHA-1-081','MHA-1-085','MHA-1-090','MHA-1-107','MHA-2-009',
 'MHA-2-012','MHA-2-042','MHA-2-046','MHA-2-053','MHA-2-057',
 'MHA-2-072','MHA-3-002','MMM-1-110','REZ-1-027','REZ-1-040',
 'REZ-1-044','REZ-1-053','REZ-1-058','REZ-1-089','REZ-1-090',
 'REZ-1-093','RNK-1-008','RNK-1-011','RNK-1-018','RNK-1-039',
 'RNK-1-040','RNK-1-054','RNK-1-059','RNK-1-077','RNK-1-090',
 'RNK-1-106','RNK-1-110'];
const titles=['bleach','gurren-lagann','sword-art-online','solo-leveling','mushoku-tensei',
 'rezero','steins-gate','madoka','inuyasha','kjn','csm','aot','kmr','imc','mha',
 'rnk','eva','mcr','gim','upd','toriko','dgm','mgs'];
const packsByTitle=new Map(titles.map(title=>[title,officialV2Pack(title)]));

test('every Raid timing has a frame decision, including mixed prints',()=>{
 const outside=[];
 for(const pack of packsByTitle.values())for(const d of Object.values(pack.cards)){
  if(!d.raidName&&!d.raidTrait)continue;
  for(const timing of ['onPlay','onRetire','onAttack','onBlock','main']){
   const printed=timing==='main'?d.mainAbility||d.printedMains?.length:d.effects[timing]?.length;
   if(printed&&!raidBoxListed(d.id,timing))outside.push(d.id+' '+timing);
  }
 }
 // Future additions require checking the actual border before extending this list.
 assert.deepEqual(outside.sort(),[
  'BLC-1-047 main','DGM-1-067 onAttack','DGM-1-068 onAttack','KMR-1-044 onPlay',
  'KMR-1-044 onRetire','KMR-2-055 onAttack','MGS-2-026 onPlay','MHA-1-014 onPlay',
  'TTG-1-071 onAttack'
 ]);
});

for(const id of reviewed)test(id+' ordinary play, facedown layers and a face-up base',()=>{
 const pack=[...packsByTitle.values()].find(p=>p.cards[id]);
 const d=pack.cards[id];
 const source=id==='CSM-1-056'?pack.cards['CSM-1-060']:Object.values(pack.cards).find(c=>c.color===d.color&&c.gen>=2&&
  c.type==='character'&&!c.energyLineForbidden&&c.id!==id);
 assert.ok(source,'missing energy source');
 const base=id==='CSM-1-056'?pack.cards['CSM-1-052']:Object.values(pack.cards).find(c=>c.type==='character'&&!c.frontForbidden&&
  c.id!==source.id&&!c.raidName&&!c.raidTrait&&
  (d.raidBaseNames.includes(c.name)||c.traits.includes(d.raidTrait)))||d;
 const deck=deckFor(pack,[id,source.id,source.id,base.id]);
 const packs=[pack,pack];
 let s=newUniversalMatch(packs,{decks:[deck,deck],first:0,seed:5712});
 fuel(s,0,Array(4).fill(source.id));
 const top=take(s,0,id);
 keepHand(s,0,[top]);
 for(let i=0;i<6&&s.phase!=='main';i++)s=dispatchUniversalAction(packs,s,{type:'next'});
 for(const ap of s.players[0].apCards)ap.inPlay=ap.ready=true;
 const action=legalUniversalActions(packs,s).find(a=>a.type==='play'&&a.uid===top.uid&&a.line==='front');
 assert.ok(action,'missing ordinary play');
 const raidState=structuredClone(s);
 const baseCard=take(raidState,0,base.id);
 baseCard.fieldEntryStamp=raidState.nextFieldEntryStamp++;
 raidState.players[0].front[0]=baseCard;
 const raid=legalUniversalActions(packs,raidState).find(a=>a.type==='raid'&&a.uid===top.uid&&a.baseUid===baseCard.uid);
 assert.ok(raid,'missing Raid action on '+base.id);
 const resolved=dispatchUniversalAction(packs,raidState,raid);
 const raider=resolved.players[0].front.find(c=>c?.uid===top.uid);
 assert.equal(raider?.stack[0]?.uid,baseCard.uid);
 assertUniversalMatch(packs,resolved);
 const before=s.players[0].deck.length;
 s=dispatchUniversalAction(packs,s,action);
 const body=s.players[0].front.find(c=>c?.uid===top.uid);
 assert.ok(body);
 assert.equal(s.pending,null);
 assert.equal(s.players[0].deck.length,before);
 assert.equal(s.players[0].hand.length,0);
 assert.equal(legalUniversalActions(packs,s).some(a=>a.type==='activate'&&a.uid===top.uid),false);
 assert.equal(universalImpact(pack,s,body),0);
 assert.equal(universalImpactNull(pack,s,body),false);
 assert.equal(universalAttackDamage(pack,s,body),1);
 assert.equal(universalBp(pack,s,body),d.bp);
 assertUniversalMatch(packs,s);
 for(const timing of ['onPlay','onRetire','onAttack','main']){
  assert.equal(raidFeatureLive(d,body,timing),false);
  assert.equal(raidFeatureLive(d,{...body,stack:[{faceDown:true}]},timing),false);
  assert.equal(raidFeatureLive(d,raider,timing),true);
 }
});
