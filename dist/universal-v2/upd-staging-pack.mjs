// Staging pack for Uma Musume cards whose full Japanese print is a shared
// V2 profile. Raid-frame cards stay in the catalog until every framed keyword
// is gated. This is not full-set certification.
import {updCatalog} from '../upd/catalog.mjs?v=20261204upd2';
import {updSharedProgram} from './upd/programs.mjs?v=20261204upd2';
import {createUpdSharedStagingPack} from './upd-shared-adapter.mjs?v=20261204upd2';

export const UPD_STAGING_IDS=Object.freeze(updCatalog().deck
 .filter(card=>updSharedProgram(card).ready===true)
 .map(card=>card.id));

let cached=null;
export function createUpdStagingPack(){
 if(cached)return cached;
 const pack=createUpdSharedStagingPack({
  cards:updCatalog().deck,
  version:'upd-shared-'+UPD_STAGING_IDS.length
 });
 const ids=Object.keys(pack.cards).sort();
 const expected=[...UPD_STAGING_IDS].sort();
 if(JSON.stringify(ids)!==JSON.stringify(expected))
  throw Error('Uma Musume staging included a non-matching card');
 cached=pack;
 return pack;
}
