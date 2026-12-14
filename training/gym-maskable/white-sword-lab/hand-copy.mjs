// Classify, never rewrite, an actual ID mismatch. A physically different copy
// still counts as non-exact. Require the same printed ID, same public hand
// properties and exactly the same action parameters apart from that UID.
export function nearHandCopy(first,second,hand,margin){
  if(!first||!second||!Number.isFinite(margin)||margin<0||margin>=1e-5)return null;
  if(first.type!==second.type||!['play','chooseDiscardGate'].includes(first.type))return null;
  if(!first.uid||!second.uid||first.uid===second.uid||first.from||second.from)return null;
  const left=hand.find(c=>c.uid===first.uid),right=hand.find(c=>c.uid===second.uid);
  if(!left?.cardId||left.cardId!==right?.cardId)return null;
  const withoutId=({uid,...rest})=>rest;
  if(JSON.stringify(withoutId(left))!==JSON.stringify(withoutId(right)))return null;
  if(JSON.stringify(withoutId(first))!==JSON.stringify(withoutId(second)))return null;
  return {cardId:left.cardId,...withoutId(first)};
}
