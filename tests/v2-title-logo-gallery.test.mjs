import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {renderVisualDeckBuilder} from '../dist/visual-deck-builder.mjs';
import {TITLE_LOGOS,titleLogo} from '../dist/title-logos.mjs';
import {TITLES} from '../dist/title-registry.mjs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
// Browser-verified standalone wordmarks replace the failed official card-catalogue thumbnails.
const RECOVERED_LOGOS={
 mcr:{image:'https://upload.wikimedia.org/wikipedia/commons/3/3e/Super_Dimension_Fortress_Macross_logo.webp',source:'https://commons.wikimedia.org/wiki/File:Super_Dimension_Fortress_Macross_logo.webp'},
 toriko:{image:'https://king-cr.jp/special/toriko/images/logo.png',source:'https://king-cr.jp/special/toriko/'},
 dgm:{image:'https://static.wikia.nocookie.net/dgrayman/images/3/38/D.Gray-man_Logo.PNG/revision/latest/scale-to-width-down/1200?cb=20190802093122',source:'https://dgrayman.fandom.com/wiki/D.Gray-man_(Manga)'},
 gim:{image:'https://upload.wikimedia.org/wikipedia/commons/1/1a/THE_IDOLM%40STER_Gakuen_Logo.png',source:'https://commons.wikimedia.org/wiki/File:THE_IDOLM@STER_Gakuen_Logo.png'}
};
const build=()=>renderVisualDeckBuilder({
 titles:TITLES.map(title=>({id:title.id,label:title.label,cards:[
  {id:title.id+'-sample',image:'assets/cards/example-card.png',name:'代表卡',type:'character',energy:0}
 ]})),titleId:'bleach',ready:false
});

test('every registered work displays its actual series wordmark, not a card thumbnail',()=>{
 const wordmarked=TITLES.filter(title=>title.id!=='upd'&&title.id!=='cgh');
 assert.equal(Object.keys(TITLE_LOGOS).length,wordmarked.length);
 assert.deepEqual(new Set(Object.keys(TITLE_LOGOS)),new Set(wordmarked.map(t=>t.id)));
 const markup=build();
 assert.equal((markup.match(/class="vdb-title-tile/g)||[]).length,TITLES.length);
 assert.equal((markup.match(/class="vdb-title-logo"/g)||[]).length,wordmarked.length);
 assert.equal((markup.match(/src="assets\/cards\/example-card\.png"/g)||[]).length,1);
 for(const title of TITLES){
  if(title.id==='cgh'){
   assert.equal(titleLogo('cgh'),null);
   assert.match(markup,/data-title="cgh"/);
   assert.match(markup,/CGH · UA01/);
   continue;
  }
  if(title.id==='upd'){
   assert.equal(titleLogo('upd'),null);
   assert.ok(markup.includes('data-title="upd"'));
   continue;
  }
  const logo=titleLogo(title.id);
  assert.ok(logo,'logo missing for '+title.id);
  const wordmark=title.id==='imc'||title.id==='rnk'
   ?/^https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\/[a-f0-9]\/[a-f0-9]{2}\/.+\.png$/
   :/^https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\/[a-f0-9]\/[a-f0-9]{2}\/.+\.svg$/;
  if(Object.hasOwn(RECOVERED_LOGOS,title.id)){
   assert.equal(logo.image,RECOVERED_LOGOS[title.id].image);
   assert.equal(logo.source,RECOVERED_LOGOS[title.id].source);
   assert.doesNotMatch(logo.image,/unionarena-tcg\.com|cardlist|img_thumbnail_/);
   assert.equal(logo.format,undefined);
  }else{
   assert.match(logo.image,wordmark,title.id);
   assert.match(logo.source,/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
  }
  if(title.id==='imc'){
   assert.equal(logo.image,'https://upload.wikimedia.org/wikipedia/commons/b/b4/THE_IDOLM%40STER_CINDERELLA_GIRLS_Logo.png');
  }
  if(title.id==='rnk'){
   assert.equal(logo.image,'https://upload.wikimedia.org/wikipedia/commons/4/42/Rurouni_Kenshin_2023_Anime_Logo.png');
  }
  assert.ok(markup.includes('data-title="'+title.id+'"'));
  assert.ok(markup.includes('src="'+logo.image.replaceAll('&','&amp;')+'"'));
  assert.ok(markup.includes('alt="'+logo.label+' Logo"'));
 }
});

test('logo errors show text fallback and attribution is accessible',()=>{
 const html=build();
 assert.equal((html.match(/this\.nextElementSibling\.hidden=false/g)||[]).length,Object.keys(TITLE_LOGOS).length);
 assert.equal((html.match(/class="vdb-title-logo-fallback" hidden/g)||[]).length,Object.keys(TITLE_LOGOS).length);
 assert.match(html,/referrerpolicy="no-referrer"/);
 assert.doesNotMatch(html,/data-logo-format="catalogue"|img_thumbnail_(?:mcr|trk|dgm)/);
 assert.match(html,/loading="lazy" decoding="async"/);
 assert.match(html,/<summary>作品 Logo 來源與授權<\/summary>/);
 assert.match(html,/CC BY-SA 4\.0/);
 assert.match(html,/https:\/\/creativecommons\.org\/licenses\/by-sa\/4\.0\//);
 for(const logo of Object.values(TITLE_LOGOS))
  assert.ok(html.includes('href="'+logo.source.replaceAll('&','&amp;')+'"'),'missing credit '+logo.label);
});

test('mobile layout centers logo inside each series tile without altering cards in actual editor',()=>{
 const css=read('dist/arena-deck-landing.css');
 assert.match(css,/\.vdb-title-logo-plate\{/);
 assert.match(css,/\.vdb-tile-art img\.vdb-title-logo\{/);
 assert.match(css,/transform:none/);
 assert.match(css,/img\.vdb-title-logo\[hidden\]/);
 assert.match(css,/@media\(max-width:680px\)/);
 const active=renderVisualDeckBuilder({
  titles:[{id:'bleach',label:'BLEACH',cards:[{id:'x',image:'x.png',type:'character',energy:0}]}],
  titleId:'bleach',ready:true,counts:{x:2},tab:'pick'
 });
 assert.match(active,/src="x\.png"/,'ordinary editor card art must stay unchanged');
 assert.doesNotMatch(active,/vdb-title-logo-plate/,'logo only replaces title picker art');
});

test('unknown or future series without a known brand logo keep compatible artwork fallback',()=>{
 const html=renderVisualDeckBuilder({titles:[{id:'new-title',label:'新作品',cards:[
  {id:'card',image:'new-title-card.png',type:'character'}
 ]}],ready:false});
 assert.match(html,/src="new-title-card\.png"/);
 assert.doesNotMatch(html,/class="vdb-title-logo"/);
 assert.doesNotMatch(html,/作品 Logo 來源與授權/);
});

test('logo repair reaches the deck builder through fresh cache versions',()=>{
 const html=read('dist/index.html');
 const editor=read('dist/v2-deck-editor.mjs');
 const builder=read('dist/visual-deck-builder.mjs');
 assert.match(html,/v2-deck-editor\.mjs\?v=[^"]*logos21sources1"/);
 assert.match(editor,/visual-deck-builder\.mjs\?v=[^']*logos21sources1'/);
 assert.match(builder,/title-logos\.mjs\?v=20261130logoSources1'/);
});
