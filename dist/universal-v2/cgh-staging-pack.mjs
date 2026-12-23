// The editor sees the full JP catalog. Only mapped shared programs enter a match.
import {cghCatalog} from '../cgh/catalog.mjs';
import {createUniversalPack} from './pack.mjs?v=20261223cgh02';
import {purple} from './cgh/purple.mjs?v=20261223cgh02';
import {green} from './cgh/green.mjs?v=20261223cgh02';
import {red} from './cgh/red.mjs?v=20261223cgh02';

const programs={purple,green,red};
const sources=cghCatalog().deck;
const printed=sources.flatMap(c=>{
 const program=programs[c.color][Number(c.id.slice(-3))];
 if(!program)return [];
 if((program.implementation==='vanilla')!==!c.effect||
    !!c.raid!==!!(program.raidName||program.raidTrait))
  throw Error('CGH program / print mismatch '+c.id);
 const {id,color,type,energy,ap,bp,gen,trigger,traits,maxCopies}=c;
 return [{id,color,type,energy,ap,bp,gen,trigger,traits,maxCopies,name:c.nameJa,
  implementation:'dsl',effects:{},...program}];
});
if(printed.length!==Object.values(programs).reduce((sum,p)=>sum+Object.keys(p).length,0))
 throw Error('Unmapped or wrong-color CGH program');
export const CGH_STAGING_IDS=Object.freeze(printed.map(c=>c.id));
let cached;
export function createCghStagingPack(){
 return cached??=createUniversalPack({id:'cgh',version:'cgh-ua01-v1',cards:printed});
}
