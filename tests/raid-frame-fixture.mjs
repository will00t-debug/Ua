// Isolate a printed effect in small test decks that may not include its named
// base. Like the existing bury() fixtures, preserve physical UID conservation.
// Real Raid legality and payment are tested separately with matching bases.
export function withRaidBase(s,owner,top){
 if(top.stack?.length)throw Error('Expected an unstacked fixture '+top.cardId);
 const base=s.players[owner].deck.pop();
 if(!base)throw Error('Missing fixture base for '+top.cardId);
 base.faceDown=false;
 top.stack=[base];
 return top;
}
