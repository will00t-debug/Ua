// Package only the simulator's existing white-sword deck definitions for the offline viewer.
import {writeFileSync} from 'node:fs';
import {getDeck,verifyWhiteSword} from '../../../dist/universal-v2/white-sword-ai/deck.mjs';
const {pack,counts}=getDeck('white-sword');
if(!verifyWhiteSword().ok)throw Error('Deck manifest changed');
const cards=Object.fromEntries(Object.keys(counts).map(k=>[k,pack.cards[k]]));
writeFileSync(new URL('pack.json',import.meta.url),JSON.stringify({pack:{...pack,cards},counts}));
