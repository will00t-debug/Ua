import {cghCatalog} from './catalog.mjs';
import {rulings} from './rulings.mjs';
import {emblemCard} from './art.mjs';
let cached;
export function cghEditorCards(){
 return cached??=Object.freeze(cghCatalog().deck.map(c=>{
  const entries=Object.freeze(c.officialFaqIds.map(id=>Object.freeze({id,...rulings[id]})));
  const faq=Object.freeze(entries.map(q=>[q.id,q.question,q.answer].join(' ')));
  // The card-number search includes both original and starter printings.
  const rugia='https://rugiacreation.com/ua/search?Find1='+encodeURIComponent(c.id)+'&Name=HK';
  return Object.freeze({...c,image:emblemCard(c),rulings:entries,faq,rugia});
 }));
}
