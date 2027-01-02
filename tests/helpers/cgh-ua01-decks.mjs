import {cghCatalog} from '../../dist/cgh/catalog.mjs';
const catalog=cghCatalog().deck;
const id=n=>'CGH-1-'+String(n).padStart(3,'0');
// Coverage fixtures, not recommended or official lists. Every identity occurs at
// least once. The other slots supply the low-cost cards needed to set up plays.
function list(color,extra){
 const counts=Object.fromEntries(catalog.filter(c=>c.color===color).map(c=>[c.id,1]));
 for(const n of extra)counts[id(n)]++;
 return counts;
}
export const purple=list('purple',[2,5,8,9,12,18,20,21]);
export const green=list('green',[34,38,44,45,46,53,54,43,42,48,40,59,56,46,35,34]);
export const red=list('red',[68,69,72,75,79,90,89,76,77,99,100,90,74,84,94,72,91]);
