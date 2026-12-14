// Hard search hides every unknown slot behind a triggerless substitute from
// the unchanged engine catalogue. Keep that catalogue independent of the deck.
import {writeFileSync} from 'node:fs';
import {getDeck} from '../../../dist/universal-v2/white-sword-ai/deck.mjs';
const {pack,counts}=getDeck('white-sword');
const filler=Object.fromEntries(Object.entries(pack.cards).filter(([id,c])=>c&&!c.trigger&&!Object.hasOwn(counts,id)));
writeFileSync(new URL('reference-catalog.json',import.meta.url),JSON.stringify(filler)+'\n');
console.log('Extra search definitions',Object.keys(filler).length);
