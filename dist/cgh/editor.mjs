// A compact text index for the shared editor, saved deck lists and V2 hand.
// It uses the public print facts only and has no artwork or network dependency.
import {cghCatalog} from './catalog.mjs';
const accents={purple:'#d2a5ff',green:'#64e5bd',red:'#ff948e'};
const types={character:'角色',event:'事件',field:'場域'};
const xml=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
function label(c){
 const accent=accents[c.color],n=c.id.slice(-3);
 const size=Math.min(30,Math.floor(196/[...c.name].length));
 const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 224 314" width="224" height="314">
 <rect width="224" height="314" rx="11" fill="#10192a"/>
 <path d="M0 0H224V50H0Z" fill="${accent}"/>
 <g font-family="sans-serif" font-weight="700" fill="#10192a">
 <text x="12" y="36" font-size="30">${c.energy} <tspan font-size="16">${types[c.type]}</tspan></text>
 <text x="210" y="34" text-anchor="end" font-size="22">AP ${c.ap}</text>
 <g fill="#fff" text-anchor="middle"><text x="112" y="88" font-size="19" letter-spacing="2">${c.set}  ·  ${c.rarity}</text>
 <text x="112" y="165" fill="${accent}" font-size="82">${n}</text>
 <text x="112" y="211" font-size="${size}">${xml(c.name)}</text>
 <text x="112" y="255" font-size="19">BP ${c.bp||'—'}${c.bpMark}　產能 ${c.gen}${c.genMark}</text>
 <text x="112" y="294" font-size="21" fill="${accent}" letter-spacing="2">${c.trigger?.toUpperCase()||'—'}</text></g></g></svg>`;
 return 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);
}
let cached;
export function cghEditorCards(){
 return cached??=Object.freeze(cghCatalog().deck.map(c=>Object.freeze({...c,image:label(c)})));
}
