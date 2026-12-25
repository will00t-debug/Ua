import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {cghEditorCards} from '../dist/cgh/editor.mjs';
import {rulings} from '../dist/cgh/rulings.mjs';
import {appendCardQa} from '../dist/cgh/qa-panel.mjs';
import {TITLES} from '../dist/title-registry.mjs';
import {makeVisualDeckModel} from '../dist/visual-deck-builder.mjs';
import {showOnlineCard} from '../dist/universal-v2/online-battle-ui.mjs';
import {FakeNode,texts} from './helpers/online-client-dom.mjs';

const id=n=>'CGH-1-'+String(n).padStart(3,'0');
const cards=TITLES.find(t=>t.id==='cgh').cards;
const search=query=>makeVisualDeckModel({cards,search:query,counts:{}}).results.map(c=>c.id);
// Independent JP per-print Q&A index. Reprints share the original card's entry.
const expected={
 4:[107],5:[108],7:[109,514],14:[110],17:[111],18:[112],20:[113,114],
 22:[115],23:[116],24:[117],26:[118,119],30:[120],33:[121],36:[122],
 40:[123,124,125],46:[126,127],48:[128,129],59:[130],63:[385],
 66:[131,132],67:[133],70:[134],74:[135],76:[136,137],77:[138],79:[139],
 84:[140],88:[141],91:[142],93:[143],94:[144],96:[145],105:[146],108:[147],109:[148]
};
const corrections={18:'058',63:'010'};
const jp='https://www.unionarena-tcg.com/jp/';
const faqIds=n=>(expected[n]||[]).map(q=>'Q'+q);

test('CGH JP Q&A attaches 44 unique entries to exactly 35 of 109 identities',()=>{
 const editor=cghEditorCards();
 assert.equal(editor.filter(c=>c.rulings.length).length,35);
 const questions=editor.flatMap(c=>c.rulings.map(q=>q.id));
 assert.equal(questions.length,44);
 assert.equal(new Set(questions).size,44);
 assert.deepEqual(new Set(Object.keys(rulings)),new Set(questions));
 assert.equal(editor.length,109);
 for(const [i,c] of editor.entries()){
  const n=i+1,ids=faqIds(n);
  assert.equal(c.id,id(n));
  assert.deepEqual(c.officialFaqIds,ids,c.id);
  assert.deepEqual(c.rulings,ids.map(q=>({id:q,...rulings[q]})),c.id);
  assert.deepEqual(c.faq,c.rulings.map(q=>[q.id,q.question,q.answer].join(' ')),c.id);
  for(const q of c.rulings){
   assert.match(q.question,/\p{Script=Han}.*？$/u,q.id);
   assert.match(q.answer,/\p{Script=Han}/u,q.id);
  }
 }
});

test('CGH deck search finds the owning card by FAQ number, question, answer and correction',()=>{
 for(const n of Object.keys(expected))
  for(const q of faqIds(n))assert.deepEqual(search(q),[id(n)],q);
 assert.deepEqual(search(' q110 '),[id(14)]);
 assert.deepEqual(search('場外沒有具「KMF」特徵'),[id(14)]);
 assert.deepEqual(search('仍可支付代價發動'),[id(14)]);
 assert.deepEqual(search('勘誤'),[id(63)]);
 assert.deepEqual(search('Q149'),[]);
 for(const n of [5,30,33]){
  assert.deepEqual(search('UA01ST/'+id(n)),[id(n)]);
  assert.deepEqual(cards.find(c=>c.id===id(n)).rulings.map(q=>q.id),faqIds(n));
 }
});

function el(tag,props={},...children){
 const node=new FakeNode(tag);
 for(const [name,value] of Object.entries(props)){
  if(name==='text')node.textContent=value;
  else if(name==='class')node.className=value;
  else if(name==='onClick')node.addEventListener('click',value);
  else node.setAttribute(name,value);
 }
 node.append(...children.filter(c=>c!=null));
 return node;
}
function checkPanel(dialog,n){
 const panels=dialog.querySelectorAll('.cgh-qa');
 assert.equal(panels.length,1,id(n));
 const panel=panels[0],ids=faqIds(n);
 assert.match(panel.getAttribute('aria-label'),/官方問答.*繁中摘要/);
 const details=panel.querySelectorAll('details');
 assert.equal(details.length,ids.length,id(n));
 for(const [i,item] of details.entries()){
  const q=ids[i];
  assert.equal(item.querySelector('summary').textContent,q+'　'+rulings[q].question);
  assert.equal(item.querySelector('.field-effect').textContent,rulings[q].answer);
 }
 if(!ids.length)assert.match(texts(panel),/未列個別問答/);
 if(n===14)assert.match(texts(panel),/Q110.*沒有.*KMF.*仍可支付代價發動/);
 if(n===63)assert.match(texts(panel),/Q385.*3000.*卡名含「蘭斯洛特」.*5000/);
 const set=n>100?'UA01ST':'UA01BT';
 const expectedLinks=[jp+'cardlist/detail_iframe.php?card_no='+encodeURIComponent(set+'/'+id(n))];
 if(corrections[n])expectedLinks.push(jp+'news/'+corrections[n]+'.php');
 expectedLinks.push('https://rugiacreation.com/ua/search?Find1='+id(n)+'&Name=HK');
 const links=panel.querySelectorAll('a');
 assert.match(links.at(-1).textContent,/路基亞中文卡表/);
 assert.deepEqual(links.map(a=>a.getAttribute('href')),expectedLinks,id(n));
 assert.match(links[0].textContent,/日版官方資料/);
 if(corrections[n])assert.match(links[1].textContent,/勘誤/);
 for(const a of links){
  assert.equal(a.getAttribute('target'),'_blank');
  assert.match(a.getAttribute('rel'),/\bnoopener\b/);
 }
}

test('CGH solo inspection passes printed catalogue data to the shared Q&A panel',()=>{
 // The solo entry point boots the whole browser app and has no exported sheet.
 const solo=readFileSync(new URL('../dist/universal-v2-preview.mjs',import.meta.url),'utf8');
 assert.match(solo,/cgh:\s*printedCatalogueMap\(cghEditorCards\(\)\)/);
 assert.match(solo,/function showFieldSheet\([^]*?const catalogue=printedCatalogue\(side,card.cardId\)[^]*?appendCardQa\(el,dialog,catalogue\)/);
 for(const [i,card] of cghEditorCards().entries()){
  const dialog=el('div');
  appendCardQa(el,dialog,card);
  checkPanel(dialog,i+1);
 }
});

test('CGH online card inspection shows the matching Q&A, official sources and only applicable errata',()=>{
 const root=el('div'),previous=globalThis.document;
 globalThis.document={body:root,activeElement:null,querySelector:s=>root.querySelector(s)};
 try{
  for(const definition of cards){
   showOnlineCard({el,card:{cardId:definition.id},definition});
   assert.equal(root.querySelectorAll('.online-card-overlay').length,1);
   checkPanel(root.querySelector('.field-sheet'),Number(definition.id.slice(-3)));
  }
  showOnlineCard({el,card:{cardId:'BLC-1-001'},definition:{title:'bleach',rulings:[]}});
  assert.equal(root.querySelector('.cgh-qa'),null);
 }finally{
  if(previous===undefined)delete globalThis.document;
  else globalThis.document=previous;
 }
});

test('CGH panel ignores absent definitions, other titles and definitions without rulings',()=>{
 const dialog=el('div');
 for(const card of [null,undefined,{title:'cgh'},{...cards[13],title:'bleach'}])
  appendCardQa(el,dialog,card);
 assert.equal(dialog.childElementCount,0);
});
