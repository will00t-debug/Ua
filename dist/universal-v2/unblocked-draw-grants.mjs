// Each distinct earned unblocked draw is retained on the target incarnation.
// Keep the original first-grant shape for saved matches and existing readers.
export function unblockedDrawGrants(target){
 return target?.unblockedDrawGranted===undefined?[]:
  [target.unblockedDrawGranted,...(Array.isArray(target.unblockedDrawAdditionalGrants)?target.unblockedDrawAdditionalGrants:[])];
}
export function unblockedDrawGrantKey(grant){
 return JSON.stringify(Object.keys(grant).sort().map(key=>[key,grant[key]]));
}
export function appendUnblockedDrawGrant(target,grant){
 const existing=unblockedDrawGrants(target);
 if(existing.some(g=>unblockedDrawGrantKey(g)===unblockedDrawGrantKey(grant)))return;
 if(!existing.length)target.unblockedDrawGranted=grant;
 else (target.unblockedDrawAdditionalGrants??=[]).push(grant);
}
export function clearUnblockedDrawGrants(target){
 delete target.unblockedDrawGranted;
 delete target.unblockedDrawAdditionalGrants;
}
