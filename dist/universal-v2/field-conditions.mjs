// Shared V2 live-state predicates. No per-title reducer and no cached bonuses.
// Pure condition evaluation shared by energy today and conditional BP later.
// Source traits must already be independently verified by its own pack adapter.
// DO NOT infer Japanese aliases from prose, translate strings, or split slash
// composites. A printed name alias is an explicit card field, never a guess.
import {originalEffectsDisabled} from './continuous-states.mjs';
import {raidBoxListed} from './raid-box.mjs';
// A face-down card's printed information is not referenced: name, trait,
// color, required energy, generated energy, BP and effect text. Cards under
// a host are already outside these field loops. The rule-manual glossary
// calls that card 「裏向きのカード」.
export function printedFieldCard(c){return !!c&&c.faceDown!==true;}
// A face-down card attached before Raid remains below the visible character.
// Test existence across the character's entire pile, not just the array on
// its top physical card. Keep count/payment predicates separate: a face-up
// Raid base is not a facedown, nor is it a new field character.
export function hasFacedownUnder(c){
 const inspect=x=>(x.under||[]).some(v=>v.faceDown===true||inspect(v))||
  (x.stack||[]).some(v=>v.faceDown===true||inspect(v));
 return !!c&&inspect(c);
}
// Q1946: the name printed at the top stays the original name. An alias is
// additional. Q87 applies that extra name in hand, deck, outside, field,
// removed, and the other zones. Q50/Q55: a card buried under a Raid is not
// the field card, so callers must not ask this helper for a buried layer.
// Silence removes the printed alias and leaves the original name.
export function cardHasName(definition,name,silenced=false){
 if(definition?.name===name)return true;
 return silenced!==true&&(definition?.nameAliases||[]).includes(name);
}
// Printed slash-composite remains one immutable card-face token. Only an
// explicitly audited pack-level declaration supplies separately recognized
// components; no title prose/translated alias is inferred here.
export function cardHasTrait(definition,trait){
 return (definition?.traits||[]).includes(trait)||
  (definition?.traitComponents||[]).includes(trait);
}
// Q2230 (UA30BT/IMC-1-020): 「自分の効果でレイド」 includes an effect that
// raids this card and this card's Raid life trigger. Paying AP to Raid
// from hand does not. This is not 「自分の効果で登場」: that question keeps
// life triggers outside OWN_EFFECT_ENTRY, and it includes non-raid entries.
const OWN_EFFECT_RAID_CAUSES=new Set([
 'handEffectRaid','outsideEffectRaid','deckEffectRaid','removedEffectRaid','lifeRaid'
]);
export function ownEffectRaidCause(entryCause){
 return OWN_EFFECT_RAID_CAUSES.has(entryCause);
}
// Printed BP and printed required energy are the card-face numbers. A live
// BP bonus, a generated pip, and a cost discount are not this count.
// Fields, the opponent, hand, deck, and Raid layers are outside the zones.
export function countOwnPrintedTrait(s,owner,sourceUid,{zone='field',excludeSelf=false,trait,printedBp,printedEnergy}={},printed){
 const pl=s.players[owner];
 const zones=zone==='front'?[pl.front]:zone==='energy'?[pl.energy]:[pl.front,pl.energy];
 let found=0;
 for(const area of zones)for(const c of area){
  if(!printedFieldCard(c)||(excludeSelf&&c.uid===sourceUid))continue;
  const d=printed(c);
  if(d.type!=='character'||!cardHasTrait(d,trait))continue;
  if(printedBp!==undefined&&d.bp!==printedBp)continue;
  if(printedEnergy!==undefined&&d.energy!==printedEnergy)continue;
  found++;
 }
 return found;
}
// 「全ての場所でイベントカードとしても扱う」adds an event identity.
// The printed type stays character, so play, front, and energy rules do not
// change. Effects that count or search for an event card include it.
export function cardCountsAsEvent(definition){
 return definition?.type==='event'||definition?.alsoEvent===true;
}
// 「このターン中に自分がイベントカードを使用している」.
// A successful use is a rule move out of the owner's hand. An event card
// goes to outside. A character that is already an event in every zone is
// used when it is played or raided from hand onto the field. Q2079
// (2026-05-15, UA53BT/CSM-1-022 and CSM-1-024): a character that was not an
// event when it was used does not become one afterwards. Payment discards
// and effect entries are not uses. No direct REZ-1-001 FAQ was found.
export function usedOwnEventThisTurn(s,owner,printed){
 return (s.zoneMoveEvents||[]).some(e=>{
  if(e.turn!==s.turn||e.owner!==owner||e.controller!==owner||
   e.from!=='hand'||e.reason!=='rule')return false;
  const d=printed({uid:e.uid,cardId:e.cardId});
  if(!cardCountsAsEvent(d))return false;
  if(e.to==='outside')return true;
  return d.alsoEvent===true&&(e.to==='front'||e.to==='energy');
 });
}
// EX16BT Q2345: while 〈巴 マミ〉 MMM-2-007 is on the field and not silenced,
// an own effect that reads the outside event count treats it as one higher.
// Copies do not stack. No FAQ says otherwise.
export function mamiOutsideEventBonus(s,owner,printed){
 const zones=[s.players[owner]?.front,s.players[owner]?.energy];
 for(const zone of zones)for(const c of zone||[]){
  if(!printedFieldCard(c))continue;
  if(printed(c)?.id==='MMM-2-007'&&!originalEffectsDisabled(s,c))return 1;
 }
 return 0;
}
// Distinct printed names of a trait that entered the field this turn.
// Aliases do not create a second kind. The card currently entering is
// already on the zone-move ledger when its onPlay runs.
export function distinctTraitEntryNames(s,owner,trait,printed){
 const names=new Set();
 for(const e of s.zoneMoveEvents||[]){
  if(e.turn!==s.turn||e.owner!==owner||e.controller!==owner)continue;
  if(!['front','energy'].includes(e.to)||['front','energy'].includes(e.from))continue;
  const d=printed({uid:e.uid,cardId:e.cardId});
  if(!d||d.type!=='character'||!cardHasTrait(d,trait))continue;
  if(typeof d.name==='string'&&d.name.trim())names.add(d.name);
 }
 return names;
}
export const V2_TRAIT_ZONES=Object.freeze(['field','front','energy']);
export const V2_TRAIT_SUBJECTS=Object.freeze(['character','card']);
export function ownFieldTraitKinds(s,owner,sourceUid,profile,printed){
 const pl=s.players[owner];
 const zones=profile.zone==='front'?[pl.front]:
  profile.zone==='energy'?[pl.energy]:[pl.front,pl.energy];
 const distinct=new Set();
 for(const cards of zones)for(const physical of cards){
  if(!printedFieldCard(physical)||profile.excludeSelf&&physical.uid===sourceUid)continue;
  const definition=printed(physical);
  if(profile.subject==='character'&&definition.type!=='character')continue;
  // [] means traitless; a source-verified multi-trait card has separate tokens.
  // An unverified composite string remains ONE exact token, not guessed parts.
  for(const trait of definition.traitComponents||definition.traits||[]){
   if(typeof trait==='string'&&trait.trim())distinct.add(trait);
  }
 }
 return distinct;
}
export function matchesOwnDistinctTraits(s,owner,sourceUid,profile,printed){
 return ownFieldTraitKinds(s,owner,sourceUid,profile,printed).size>=profile.minimumDistinctTraits;
}
// 異なるカード名の［特徴］. fieldOutside is 場 plus 場外. Copies of one
// printed name stay one kind. Hand, deck, removed, and Raid layers stay out.
function traitNameStats(s,owner,sourceUid,condition,printed){
 const pl=s.players[owner];
 const zones=condition.zone==='front'?[pl.front]:
  condition.zone==='energy'?[pl.energy]:
  condition.zone==='fieldOutside'?[pl.front,pl.energy,pl.outside]:
  [pl.front,pl.energy];
 const names=new Set();
 let found=0;
 for(const zone of zones)for(const c of zone){
  if(!printedFieldCard(c)||(condition.excludeSelf&&c.uid===sourceUid))continue;
  const d=printed(c);
  if(!cardHasTrait(d,condition.trait))continue;
  found++;
  if(typeof d.name==='string'&&d.name.trim())names.add(d.name);
 }
 return {names,found};
}
export function countOwnDistinctTraitNames(s,owner,sourceUid,condition,printed){
 return traitNameStats(s,owner,sourceUid,condition,printed).names.size;
}

// Small immutable predicate family for PRINTED persistent bonuses.
// Each condition is evaluated from the current match on every BP/energy read,
// not when a card is played. This is distinct from once-resolved turn buffs.
// Field predicates use this controller's front and energy. Hand, deck,
// removed, and Raid under-cards stay out unless a clause names 場外.
export function matchesV2LiveCondition(s,owner,sourceUid,condition,printed,energy,cardBp,requiredEnergyOf,entryCause=null){
 // A printed 「かつ」 is one bonus with every clause true. The outer turn
 // is the printed turn icon. Each clause keeps its own closed predicate.
 if(condition?.logic==='all'||condition?.logic==='any'){
  if(condition.turn==='own'&&s.active!==owner)return false;
  if(condition.turn==='opponent'&&s.active===owner)return false;
  const hit=q=>matchesV2LiveCondition(s,owner,sourceUid,q,printed,energy,cardBp,requiredEnergyOf,entryCause);
  return condition.logic==='any'?condition.checks.some(hit):condition.checks.every(hit);
 }
 if(condition.turn==='own'&&s.active!==owner)return false;
 if(condition.turn==='opponent'&&s.active===owner)return false;
 // エナジーLにある場合. Front generation does not satisfy an energy-line clause.
 if(condition.kind==='selfOnEnergy')
  return s.players[owner].energy.some(c=>c?.uid===sourceUid);
 // 元々のBP. A facedown card does not supply its printed BP.
 if(condition.kind==='ownOtherFrontPrintedBpAtMost')
  return s.players[owner].front.some(c=>c&&c.uid!==sourceUid&&c.faceDown!==true&&
   printed(c).type==='character'&&printed(c).bp<=condition.maxPrintedBp);
 if(condition.kind==='ownFrontPrintedBpAtMost')
  return s.players[owner].front.some(c=>c&&c.faceDown!==true&&
   printed(c).type==='character'&&printed(c).bp<=condition.maxPrintedBp);
 if(condition.kind==='ownFrontLiveBpAtLeast')
  return s.players[owner].front.some(c=>c&&c.faceDown!==true&&
   printed(c).type==='character'&&cardBp(c)>=condition.minBp);
 if(condition.kind==='ownFrontLiveExceptName')
  return s.players[owner].front.some(c=>c&&c.faceDown!==true&&
   printed(c).type==='character'&&!cardHasName(printed(c),condition.name)&&
   cardBp(c)>=condition.minBp);
 // このターン中に相手がカードを引いている. Only draw() increments the counter.
 if(condition.kind==='opponentDrewThisTurn')
  return Array.isArray(s.drawnThisTurn)&&(s.drawnThisTurn[1-owner]||0)>=1;
 // このターン中に自分がカードをN枚以上引いている. Only draw() counts.
 if(condition.kind==='drawnThisTurnAtLeast')
  return Array.isArray(s.drawnThisTurn)&&(s.drawnThisTurn[owner]||0)>=condition.min;
 // 【レイド】を持つ〈名前〉 in this player's outside. Life-trigger Raid and
 // a printed Raid keyword both count. Copies count separately.
 if(condition.kind==='ownOutsideRaidNameAtLeast')
  return s.players[owner].outside.filter(c=>{
   const d=printed(c);
   return cardHasName(d,condition.name)&&
    (d.trigger==='raid'||(typeof d.raidName==='string'&&!!d.raidName.trim())||
     (typeof d.raidTrait==='string'&&!!d.raidTrait.trim()));
  }).length>=condition.min;
 // Distinct printed names in this player's outside. Copies are one kind.
 // Color and trait are both required. The opponent's outside does not count.
 if(condition.kind==='ownOutsideDistinctColorTraitNames'){
  const names=new Set();
  for(const c of s.players[owner].outside){
   const d=printed(c);
   if(d.color!==condition.color||!cardHasTrait(d,condition.trait))continue;
   if(typeof d.name==='string'&&d.name.trim())names.add(d.name);
  }
  return names.size>=condition.min;
 }
 // カード名に「…」を含む. Printed characters only, substring, not an alias.
 // ownNameIncludesAll is 「と」: every listed fragment must be present.
 if(condition.kind==='ownNameIncludes'||condition.kind==='ownNameIncludesAll'){
  const pl=s.players[owner];
  const zones=condition.zone==='front'?[pl.front]:
   condition.zone==='energy'?[pl.energy]:[pl.front,pl.energy];
  const seen=new Set();
  for(const zone of zones)for(const c of zone){
   if(!printedFieldCard(c))continue;
   const d=printed(c);
   if(d.type!=='character'||typeof d.name!=='string')continue;
   if(condition.kind==='ownNameIncludesAll'){
    for(const n of condition.names)if(d.name.includes(n))seen.add(n);
   }else if(condition.names.some(n=>d.name.includes(n)))return true;
  }
  if(condition.kind==='ownNameIncludesAll')return condition.names.every(n=>seen.has(n));
  return false;
 }
 // The on-play job carries the entry cause. A later check does not invent one.
 if(condition.kind==='selfOwnEffectRaid')return ownEffectRaidCause(entryCause);
 // 自分の場に、指定顏色、特徵，而且持有突襲關鍵字的角色。三項要同時成立。
 if(condition.kind==='ownRaidColorTrait'){
  const pl=s.players[owner];
  const zones=condition.zone==='front'?[pl.front]:
   condition.zone==='energy'?[pl.energy]:[pl.front,pl.energy];
  for(const zone of zones)for(const c of zone){
   if(!printedFieldCard(c))continue;
   const d=printed(c);
   if(d.type!=='character'||d.color!==condition.color)continue;
   if(!cardHasTrait(d,condition.trait))continue;
   if(typeof d.raidName==='string'&&d.raidName.trim())return true;
  }
  return false;
 }
 // 「自分のターン中」かつ「このキャラの下に裏向きのカード」. The physical
 // field card is the one being measured. A buried layer is not itself.
 if(condition.kind==='ownTurnFacedownUnder'){
  const areas=[s.players[owner].front,s.players[owner].energy];
  const physical=areas.flat().find(c=>c?.uid===sourceUid);
  const facedown=c=>!!c&&((c.under||[]).some(v=>v.faceDown===true||facedown(v))||
   (c.stack||[]).some(v=>v.faceDown===true||facedown(v)));
  return facedown(physical);
 }
 // 「このキャラの下」 includes facedowns already under the face-up Raid base;
 // a face-up base alone does not satisfy the condition.
 if(condition.kind==='selfFacedownUnder'){
  const areas=[s.players[owner].front,s.players[owner].energy];
  const physical=areas.flat().find(c=>c?.uid===sourceUid);
  return hasFacedownUnder(physical);
 }
 // Any own character that entered front or energy from outside this turn.
 // The reason is not limited to an own effect.
 if(condition.kind==='ownCharacterFromOutsideThisTurn')
  return (s.zoneMoveEvents||[]).some(e=>e.turn===s.turn&&e.owner===owner&&
   e.from==='outside'&&(e.to==='front'||e.to==='energy')&&
   printed({uid:e.uid,cardId:e.cardId})?.type==='character');
 if(condition.kind==='ownRemovedUseThisTurn')
  return (s.zoneMoveEvents||[]).some(e=>e.turn===s.turn&&e.owner===owner&&
   e.controller===owner&&e.from==='removed'&&
   ['front','energy','outside'].includes(e.to)&&e.reason==='rule');
 if(condition.kind==='ownNamedAttackedThisTurn')
  return (s.attackedNames||[]).some(e=>e.owner===owner&&
   (e.name===condition.name||(e.aliases||[]).includes(condition.name)));
 // Printed 「このターン中」 with no 自分のターン icon. The ledger is effect
 // AP only; paying AP to play a card does not qualify.
 if(condition.kind==='ownEffectApPaidColor')
  return (s.effectApPaidColors?.[owner]||[]).includes(condition.color);
 // Successful use is the hand rule-move recorded by usedOwnEventThisTurn.
 // Never infer it from an event count, a card sitting on the field, a
 // deck inspection, a cancelled play, or an opponent's action.
 // 「自分のターン中」 with no other board fact. The turn check above
 // already rejected the opponent's turn when turn is own.
 if(condition.kind==='controllerTurn')return true;
 if(condition.kind==='ownEventUsedThisTurn')
  return usedOwnEventThisTurn(s,owner,printed);
 // 「このターン中に自分が〈名前〉を使用している」. Same successful hand use
 // as an event: a rule move out of the owner's hand. Each printed name is
 // checked with aliases. Payment discards are not uses.
 if(condition.kind==='ownNamedCardsUsedThisTurn')
  return (s.zoneMoveEvents||[]).some(e=>{
   if(e.turn!==s.turn||e.owner!==owner||e.controller!==owner||
    e.from!=='hand'||e.reason!=='rule')return false;
   const d=printed({uid:e.uid,cardId:e.cardId});
   if(!cardCountsAsEvent(d))return false;
   if(e.to!=='outside'&&!(d.alsoEvent===true&&(e.to==='front'||e.to==='energy')))return false;
   return (condition.names||[]).some(name=>cardHasName(d,name,false));
  });
 // 「使用している」 is a successful play from hand, not a payment discard.
 // Characters enter the field and events leave to outside. Both are rule moves.
 if(condition.kind==='ownTraitUsedThisTurn')
  return (s.zoneMoveEvents||[]).some(e=>e.turn===s.turn&&
   e.owner===owner&&e.controller===owner&&e.from==='hand'&&e.reason==='rule'&&
   cardHasTrait(printed({uid:e.uid,cardId:e.cardId}),condition.trait));
 // 「このターン中に移動している」. A hand-to-field play is an entry, not a move.
 // Front and energy swaps from a rule move or an effect both count.
 if(condition.kind==='selfMovedThisTurn')
  return (s.zoneMoveEvents||[]).some(e=>e.turn===s.turn&&e.owner===owner&&
   e.uid===sourceUid&&((e.from==='front'&&e.to==='energy')||
    (e.from==='energy'&&e.to==='front')));
 if(condition.kind==='ownEffectHandOutsideOrRecovery'){
  // Same-turn factual records, never inferred from deck/hand counts or
  // the printed contents of any card. Own turn check is enforced above.
  const moves=s.turnEffectZoneMoves?.[owner];
  return moves?.handToOutside===true||moves?.outsideToHand===true;
 }
 if(condition.kind==='ownRetiredThisTurn')
  return retiredThisTurn(s,owner,condition.cardType);
 if(condition.kind==='retireCountThisTurn')
  return countRetirementsThisTurn(s,condition.controller==='own'?owner:
   condition.controller==='opponent'?1-owner:'any',condition.cardType,
   condition.excludeSelf===true?sourceUid:null)>=condition.min;
 if(condition.kind==='oppFrontLiveBpBelowPrinted'){
  // 元々のBPよりBPが低い is live BP against the printed number.
  // Only the opponent's front characters count. Energy-line cards do not.
  if(typeof cardBp!=='function')throw Error('Live BP comparison needs a BP reader');
  return s.players[1-owner].front.some(c=>printedFieldCard(c)&&printed(c).type==='character'&&
   cardBp(c)<printed(c).bp);
 }
 if(condition.kind==='oppFrontBelowPrintedCount'){
  // 3枚以上. Same live-versus-printed comparison, counted. A field has no
  // BP. An energy-line character is not on the front line.
  if(typeof cardBp!=='function')throw Error('Live BP comparison needs a BP reader');
  let found=0;
  for(const c of s.players[1-owner].front)
   if(printedFieldCard(c)&&printed(c).type==='character'&&cardBp(c)<printed(c).bp)found++;
  return found>=condition.min;
 }
 if(condition.kind==='ownFrontNoOtherCharacter'){
  // 自分のフロントLに他のキャラがない. Energy-line cards and fields are
  // not front characters. This physical card does not count as another.
  return !s.players[owner].front.some(c=>printedFieldCard(c)&&c.uid!==sourceUid&&
   printed(c).type==='character');
 }
 if(condition.kind==='selfRequiredEnergyAtLeast'){
  // このキャラの必要エナジー. Printed required energy plus a live increase.
  // A hand discount is not this number. The character has to be on the field.
  if(typeof requiredEnergyOf!=='function')
   throw Error('Required-energy condition needs a reader');
  const pl=s.players[owner];
  const physical=[...pl.front,...pl.energy].find(c=>c?.uid===sourceUid);
  if(!physical||printed(physical).type!=='character')return false;
  return requiredEnergyOf(physical)>=condition.min;
 }
 if(condition.kind==='ownFieldNoOtherTrait'){
  // Every own field card has no trait other than the named one. Q2306:
  // a traitless card satisfies it. A buried Raid layer is not on the field.
  const pl=s.players[owner];
  for(const zone of [pl.front,pl.energy])for(const c of zone){
   if(!printedFieldCard(c))continue;
   const d=printed(c);
   const traits=d.traitComponents||d.traits||[];
   if(traits.some(t=>t!==condition.trait))return false;
  }
  return true;
 }
 if(condition.kind==='ownLifeAtMost')
  return s.players[owner].life.length<=condition.max;
 if(condition.kind==='ownHandCountAtLeast')
  return s.players[owner].hand.length>=condition.min;
 if(condition.kind==='ownHandCountAtMost')
  return s.players[owner].hand.length<=condition.max;
 if(condition.kind==='ownFrontOnlyName'){
  // フロントに〈名前〉以外のカードがない. A facedown card has no printed
  // name, so it fails the check. Empty slots are not cards.
  for(const c of s.players[owner].front){
   if(!c)continue;
   if(!printedFieldCard(c))return false;
   if(!cardHasName(printed(c),condition.name,originalEffectsDisabled(s,c)))return false;
  }
  return true;
 }
 if(condition.kind==='oppFrontCountAtLeast'||condition.kind==='ownFrontCountAtLeast'){
  // フロントLのキャラ. Energy-line cards, fields, empty slots and face-down
  // cards are not front characters. The other player's front is a different count.
  const who=condition.kind==='ownFrontCountAtLeast'?owner:1-owner;
  let found=0;
  for(const c of s.players[who].front)
   if(printedFieldCard(c)&&printed(c).type==='character')found++;
  return found>=condition.min;
 }
 if(condition.kind==='ownNameAndDeckAtMost'){
  // Printed deck size is the current OWN deck, not hand, life, or outside.
  // The name is an own field character, including this card when excludeSelf
  // is false. Raid under-cards are not the field.
  if(s.players[owner].deck.length>condition.max)return false;
  const areas=condition.zone==='front'?[s.players[owner].front]:
   condition.zone==='energy'?[s.players[owner].energy]:
   [s.players[owner].front,s.players[owner].energy];
  for(const area of areas)for(const c of area){
   if(!printedFieldCard(c)||(condition.excludeSelf&&c.uid===sourceUid))continue;
   const d=printed(c);
   if(d.type==='character'&&cardHasName(d,condition.name,originalEffectsDisabled(s,c)))
    return true;
  }
  return false;
 }
 if(condition.kind==='outsideCount')
  return s.players[owner].outside.length>=condition.min;
 if(condition.kind==='ownOutsideEventCountAtLeast')
  return s.players[owner].outside.filter(c=>cardCountsAsEvent(printed(c))).length+
   mamiOutsideEventBonus(s,owner,printed)>=condition.min;
 // 〈エミリア〉があり、場外にイベントが N 枚以上. Both are required.
 // The named card is an own field character. Outside events include a
 // character that is also treated as an event. Hand and deck do not count.
 if(condition.kind==='ownNameAndOutsideEvents'){
  const events=s.players[owner].outside.filter(c=>cardCountsAsEvent(printed(c))).length+
   mamiOutsideEventBonus(s,owner,printed);
  if(events<condition.min)return false;
  const areas=[s.players[owner].front,s.players[owner].energy];
  for(const area of areas)for(const c of area){
   if(!printedFieldCard(c)||printed(c).type!=='character')continue;
   if(cardHasName(printed(c),condition.name,originalEffectsDisabled(s,c)))return true;
  }
  return false;
 }
 // 「山札からキャラカードを登場させるかレイド」. The ledger is cleared at
 // the next turn start. A paid hand play, a life trigger, and an opponent
 // effect do not qualify. The moved card must be a character.
 if(condition.kind==='ownDeckCharacterEntryThisTurn')
  return (s.zoneMoveEvents||[]).some(e=>e.owner===owner&&e.controller===owner&&
   e.from==='deck'&&(e.to==='front'||e.to==='energy')&&e.reason==='own-effect'&&
   printed({uid:e.uid,cardId:e.cardId})?.type==='character');
 // 「自分の効果でキャラカードを登場させるかレイド」. A paid play or a paid
 // Raid is a rule move. An effect entry or effect Raid records own-effect
 // onto front or energy. The buried Raid base is not the entering character.
 if(condition.kind==='ownEffectCharacterEntryOrRaidThisTurn')
  return (s.zoneMoveEvents||[]).some(e=>e.turn===s.turn&&e.owner===owner&&
   e.controller===owner&&e.reason==='own-effect'&&
   (e.to==='front'||e.to==='energy')&&
   printed({uid:e.uid,cardId:e.cardId})?.type==='character');
 // 「このキャラが自分の効果で登場していた場合」. The latest entry onto a
 // field line must be an own effect. A later move between front and energy
 // is not a new entry. A paid play and a life trigger are not own effects.
 if(condition.kind==='selfEnteredByOwnEffect'){
  const events=(s.zoneMoveEvents||[]).filter(e=>e.uid===sourceUid&&e.owner===owner&&
   e.controller===owner&&(e.to==='front'||e.to==='energy')&&
   e.from!=='front'&&e.from!=='energy');
  const latest=events.length?events[events.length-1]:null;
  if(latest?.reason!=='own-effect')return false;
  if(condition.sourceTypes===undefined)return true;
  // The completed move records the causing printed source's card ID.
  // An unknown cause must fail closed rather than count as a CHARACTER.
  if(typeof latest.sourceCardId!=='string'||!latest.sourceCardId)return false;
  const sourceDef=printed({cardId:latest.sourceCardId,
    uid:latest.sourceUid??null});
  return !!sourceDef&&condition.sourceTypes.includes(sourceDef.type);
 }
 // Q18 and Q1806: 同じライン is the line this card is on. A front-line
 // card looks along the front line, and an energy-line card looks along
 // the energy line. The slot across from it is a different line. A card
 // buried under a Raid is not on the line.
 if(condition.kind==='sameLineName'||condition.kind==='sameLineNameIncludes'){
  const pl=s.players[owner];
  for(const line of ['front','energy']){
   if(!pl[line].some(c=>c?.uid===sourceUid))continue;
   return pl[line].some(c=>{
    if(!printedFieldCard(c)||c.uid===sourceUid)return false;
    if(condition.kind==='sameLineNameIncludes')
     return String(printed(c).name||'').includes(condition.includes);
    return cardHasName(printed(c),condition.name,originalEffectsDisabled(s,c));
   });
  }
  return false;
 }
 if(condition.kind==='ownNameIncludesInFieldOrOutside'){
  const piece=condition.names[0];
  const board=s.players[owner];
  for(const area of [board.front,board.energy])for(const c of area)
   if(printedFieldCard(c)&&printed(c).type==='character'&&
    String(printed(c).name||'').includes(piece))return true;
  return board.outside.some(c=>printed(c)?.type==='character'&&
   String(printed(c).name||'').includes(piece));
 }
 // 「このキャラはBP+…」while the physical card is a visible own field card.
 // Hand, outside, and a buried Raid layer do not receive the bonus.
 if(condition.kind==='selfOnField'){
  const area=s.players[owner];
  return area.front.some(c=>c?.uid===sourceUid&&printedFieldCard(c))||
   area.energy.some(c=>c?.uid===sourceUid&&printedFieldCard(c));
 }
 if(condition.kind==='ownRestPrintedBpCount')
  return ownRestPrintedBpCount(s,owner,sourceUid,condition,printed)>=condition.min;
 if(condition.kind==='ownOutsideNamedCountAtLeast'){
  // Printed names are a union, not distinct-name kinds: each physical card
  // in OWN OUTSIDE counts ONCE, even when it has multiple audited aliases.
  // Do not count raid underlayers, opponent outside, hand or removed cards.
  return s.players[owner].outside.filter(c=>{
   const d=printed(c);
   return condition.names.some(name=>cardHasName(d,name));
  }).length>=condition.min;
 }
 if(condition.kind==='ownTraitOutsideRemovedAtLeast'){
  // 自分のリムーブエリアと場外エリアの［特徴］の合計. The asking character is
  // on the field, so it is not part of either pile. Facedown under-cards
  // and the opponent's piles are not these zones.
  const area=s.players[owner];
  return [...area.outside,...area.removed].filter(c=>
   cardHasTrait(printed(c),condition.trait)).length>=condition.min;
 }
 if(condition.kind==='ownOutsideTraitCountAtLeast'){
  // 自分の場外に［特徴］がN枚以上. Any card with the trait counts, including
  // a field. The character asking is on the field, so it is not outside.
  // Facedown under-cards and the opponent's outside are not this zone.
  if(condition.turn==='own'&&s.active!==owner)return false;
  if(condition.turn==='opponent'&&s.active===owner)return false;
  return s.players[owner].outside.filter(c=>
   cardHasTrait(printed(c),condition.trait)).length>=condition.min;
 }
 if(condition.kind==='ownNameOrRaidBase'){
  // 〈名前〉 on an own field character, or that character's レイド元.
  // The buried layer keeps its original printed name only (Q50).
  const pl=s.players[owner];
  const zones=condition.zone==='front'?[pl.front]:
   condition.zone==='energy'?[pl.energy]:[pl.front,pl.energy];
  for(const zone of zones)for(const c of zone){
   if(!printedFieldCard(c))continue;
   const d=printed(c);
   if(d.type!=='character')continue;
   const silenced=originalEffectsDisabled(s,c);
   if(!(condition.excludeSelf&&c.uid===sourceUid)&&
    cardHasName(d,condition.name,silenced))return true;
   const base=c.stack?.[0];
   if(base&&printed(base).name===condition.name)return true;
  }
  return false;
 }
 if(condition.kind==='ownEnergyAtLeast')
  return energy()>=condition.min;
 // 自分の場のキャラの必要エナジーの合計. Each character contributes its
 // highest legal required-energy reading. 「としても扱う」is a second reading.
 // Face-down cards, fields, and buried Raid layers are not on the field.
 if(condition.kind==='ownRequiredEnergySumAtLeast'){
  let sum=0;
  const pl=s.players[owner];
  for(const zone of [pl.front,pl.energy])for(const c of zone){
   if(!printedFieldCard(c))continue;
   const d=printed(c);
   if(d.type!=='character'||!Number.isInteger(d.energy))continue;
   let best=d.energy;
   if(Number.isInteger(d.alsoRequiredEnergy)&&d.alsoRequiredEnergy!==d.energy)
    best=Math.max(best,d.alsoRequiredEnergy);
   sum+=best;
  }
  return sum>=condition.min;
 }
 if(condition.kind==='oppFrontCurrentBpBelowPrinted'){
  // 元々のBPよりBPが低い: that front character's current BP is below its
  // own printed BP. Energy, hand, and the measuring card's own front do
  // not qualify. A mutual lookup stops at the card already being measured.
  if(typeof cardBp!=='function')throw Error('Printed-BP gap needs a live BP reader');
  for(const c of s.players[1-owner].front){
   if(!printedFieldCard(c)||printed(c).type!=='character')continue;
   const base=printed(c).bp;
   if(Number.isInteger(base)&&cardBp(c)<base)return true;
  }
  return false;
 }
 if(condition.kind==='oppFieldCurrentBpBelowPrinted'){
  // 相手の場. Front and energy both count. A field has no BP. A character
  // sitting exactly at its printed BP does not qualify.
  if(typeof cardBp!=='function')throw Error('Printed-BP gap needs a live BP reader');
  const foe=s.players[1-owner];
  for(const area of [foe.front,foe.energy])for(const c of area){
   if(!printedFieldCard(c)||printed(c).type!=='character')continue;
   const base=printed(c).bp;
   if(Number.isInteger(base)&&cardBp(c)<base)return true;
  }
  return false;
 }
 if(condition.kind==='oppCharacterBpAtLeast'){
  // Q749: an effect that raises current BP counts. Printed BP alone is not
  // the check. Mutual current-BP lookups stop at the card already being
  // measured so two such sentences cannot recurse.
  if(typeof cardBp!=='function')throw Error('Opponent BP condition needs a live BP reader');
  const foe=s.players[1-owner];
  const areas=condition.zone==='front'?[foe.front]:
   condition.zone==='energy'?[foe.energy]:[foe.front,foe.energy];
  for(const area of areas)for(const c of area){
   if(!printedFieldCard(c)||printed(c).type!=='character')continue;
   if(cardBp(c)>=condition.minBp)return true;
  }
  return false;
 }
 if(condition.kind==='selfCurrentBpAtLeast'){
  // このキャラのBP. Printed BP and a live bonus are different numbers.
  if(typeof cardBp!=='function')throw Error('Current BP condition needs a live BP reader');
  const physical=[s.players[owner].front,s.players[owner].energy]
   .flat().find(c=>c?.uid===sourceUid);
  return !!physical&&printedFieldCard(physical)&&cardBp(physical)>=condition.minBp;
 }
 if(condition.kind==='selfLiveBpAbovePrinted'){
  // 元々のBP is the printed number. Equal does not qualify.
  if(typeof cardBp!=='function')throw Error('Printed BP comparison needs a live BP reader');
  const physical=[s.players[owner].front,s.players[owner].energy]
   .flat().find(c=>c?.uid===sourceUid);
  if(!physical||!printedFieldCard(physical))return false;
  const base=printed(physical).bp;
  return Number.isInteger(base)&&cardBp(physical)>base;
 }
 if(condition.kind==='ownFrontRaidedTraitExceptName'){
  // レイド状態 is a face-up Raid: the top is the field card and a face-up
  // card sits under it. The visible name is the top card's name.
  return s.players[owner].front.some(c=>{
   if(!printedFieldCard(c))return false;
   const d=printed(c);
   const raided=!!(d.raidName||d.raidTrait)&&(c.stack||[]).some(x=>x&&x.faceDown!==true);
   if(!raided||!cardHasTrait(d,condition.trait))return false;
   return !(typeof d.name==='string'&&d.name.includes(condition.nameExcludes));
  });
 }
 if(condition.kind==='raidUnderPrintedBpAtLeast'){
  // このキャラの下. The printed number on a buried card, not its current BP.
  const physical=[s.players[owner].front,s.players[owner].energy]
   .flat().find(c=>c?.uid===sourceUid);
  if(!physical)return false;
  const layers=[];
  const walk=node=>{
   for(const child of [...(node.stack||[]),...(node.under||[])]){
    layers.push(child);walk(child);
   }
  };
  walk(physical);
  return layers.some(layer=>{
   const printedBp=printed(layer)?.bp;
   return Number.isInteger(printedBp)&&printedBp>=condition.minBp;
  });
 }
 if(condition.kind==='ownEffectHandToOutside'){
  // 自分の効果で自分の手札を場外に置いている. Payment and an opponent's
  // discard are different reasons and do not satisfy this sentence.
  return (s.zoneMoveEvents||[]).some(e=>e.turn===s.turn&&e.owner===owner&&
   e.from==='hand'&&e.to==='outside'&&e.reason==='own-effect');
 }
 if(condition.kind==='otherOwnCharacterBpAtLeast'){
  // 他のキャラ. The card being measured never satisfies its own gate.
  if(typeof cardBp!=='function')throw Error('Current BP condition needs a live BP reader');
  const board=s.players[owner];
  const areas=condition.zone==='front'?[board.front]:
   condition.zone==='energy'?[board.energy]:[board.front,board.energy];
  for(const area of areas)for(const c of area){
   if(!c||c.uid===sourceUid||!printedFieldCard(c)||printed(c).type!=='character')continue;
   if(cardBp(c)>=condition.minBp)return true;
  }
  return false;
 }
 if(condition.kind==='ownRemovedCountAtLeast')
  return (s.players[owner].removed||[]).length>=condition.min;
 if(condition.kind==='ownRemovedDistinctTrait'){
  // 異なるカード名 is the printed name. Removed cards are not silenced.
  const names=new Set();
  for(const c of s.players[owner].removed||[]){
   const d=printed(c);
   if(cardHasTrait(d,condition.trait))names.add(d.name);
  }
  return names.size>=condition.min;
 }
 if(condition.kind==='ownHandFewerThanOpponent')
  return s.players[owner].hand.length<s.players[1-owner].hand.length;
 if(condition.kind==='oppRestCharacter'){
  // 場 is the opponent's front and energy. A REST character is type
  // character with the live ready flag false. Printed BP, hand, deck,
  // outside, and a rested field are not this check.
  return countOppRestCharacters(s,owner,condition,printed)>0;
 }
 if(condition.kind==='oppCharacterCurrentBpCount'){
  // 相手の場の BP is the live total, read when the bonus is calculated.
  // A field has no BP. The count is characters, not every card.
  if(typeof cardBp!=='function')throw Error('Opponent BP count needs a live BP reader');
  const foe=s.players[1-owner];
  const areas=condition.zone==='front'?[foe.front]:
   condition.zone==='energy'?[foe.energy]:[foe.front,foe.energy];
  let found=0;
  for(const area of areas)for(const c of area){
   if(!printedFieldCard(c)||printed(c).type!=='character')continue;
   if(cardBp(c)>=condition.minBp)found++;
  }
  return found>=condition.min;
 }
 if(condition.kind==='ownPrintedApAtLeast'){
  // 元々の消費AP is the printed AP. Q2319. Energy-line cards are a
  // different zone, and a field is not a character.
  const pl=s.players[owner];
  const zones=condition.zone==='front'?[pl.front]:
   condition.zone==='energy'?[pl.energy]:[pl.front,pl.energy];
  for(const zone of zones)for(const c of zone){
   if(!printedFieldCard(c)||(condition.excludeSelf&&c.uid===sourceUid))continue;
   const d=printed(c);
   if(d.type==='character'&&d.ap>=condition.minAp)return true;
  }
  return false;
 }
 if(condition.kind==='ownFrontNoOtherCharacter'){
  // 他のキャラ is another character on this player's front line. Energy-line
  // cards and fields are a different zone. This card does not count itself.
  return !s.players[owner].front.some(c=>printedFieldCard(c)&&c.uid!==sourceUid&&
   printed(c).type==='character');
 }
 if(condition.kind==='oppFrontCurrentBpBelowPrinted'){
  // 元々のBP is the number printed at the lower left (Q2325). The live total
  // is read now. Energy-line cards and fields are not the opponent's front.
  // A card sitting exactly at its printed BP does not qualify.
  if(typeof cardBp!=='function')throw Error('Printed BP comparison needs a live BP reader');
  return s.players[1-owner].front.some(c=>printedFieldCard(c)&&printed(c).type==='character'&&
   cardBp(c)<printed(c).bp);
 }
 if(condition.kind==='otherOwnCharacterRetiredThisTurn'){
  // このターン中、自分の場の他のキャラ. Front and energy are both 場.
  // A field is not a character. This physical card does not count itself.
  return (s.turnRetireEvents||[]).some(e=>e.turn===s.turn&&
   e.controller===owner&&e.cardType==='character'&&e.uid!==sourceUid);
 }
 if(condition.kind==='ownEffectHandOutsideAtLeast'){
  // 自分の効果で手札を場外. A rule play and a payment are different reasons.
  const found=(s.zoneMoveEvents||[]).filter(e=>e.turn===s.turn&&e.owner===owner&&
   e.controller===owner&&e.from==='hand'&&e.to==='outside'&&e.reason==='own-effect').length;
  return found>=condition.min;
 }
 if(condition.kind==='ownOtherFrontEnergyAtMost'){
  // 他のキャラの必要エナジー. This card, a facedown card, and a field do not
  // count. Printed energy 0 is a real cost and does count.
  let found=0;
  for(const c of s.players[owner].front)
   if(printedFieldCard(c)&&c.uid!==sourceUid&&printed(c).type==='character'&&
    printed(c).energy<=condition.maxEnergy)found++;
  return found>=condition.min;
 }
 if(condition.kind==='nonMovePhaseLineMove'){
  // 移動フェイズ以外. A move-phase step or energy-to-front rule move does not
  // count. Either player's character moving between the two lines does.
  return (s.zoneMoveEvents||[]).some(e=>e.turn===s.turn&&e.movePhase&&e.movePhase!=='move'&&
   ['front','energy'].includes(e.from)&&['front','energy'].includes(e.to)&&e.from!==e.to&&
   printed({cardId:e.cardId,uid:e.uid}).type==='character');
 }
 if(condition.kind==='ownHandToOutsideThisTurn'){
  // 自分の手札を場外に置いている: the owner placed that hand card.
  // An event play is a rule move. A payment or own effect also counts.
  // An opponent's discard uses a different controller and does not.
  return (s.zoneMoveEvents||[]).some(e=>e.turn===s.turn&&e.owner===owner&&
   e.controller===owner&&e.from==='hand'&&e.to==='outside'&&
   ['rule','payment','own-effect'].includes(e.reason));
 }
 if(condition.kind==='ownLifeToHandThisTurn'){
  // ライフエリアにあるカードを手札に加えている. A direct life-to-hand effect
  // counts. A GET trigger passes through lifeRevealed first and still counts.
  // An opponent moving that card does not.
  return (s.zoneMoveEvents||[]).some(e=>e.turn===s.turn&&e.owner===owner&&
   e.controller===owner&&e.to==='hand'&&
   (e.from==='life'||(e.from==='lifeRevealed'&&e.reason==='life-trigger')));
 }
 if(condition.kind==='ownCardTraitCount'||condition.kind==='ownDistinctTraitNames'){
  const stats=traitNameStats(s,owner,sourceUid,condition,printed);
  return condition.kind==='ownDistinctTraitNames'?stats.names.size>=condition.min:
   stats.found>=condition.min;
 }
 if(condition.kind==='ownDistinctUnionNames'){
  // 〔［特徴］と〈名前〉〕 is one set of printed names. A card counts when it
  // has the trait or that printed name. Copies of one name stay one kind.
  // A facedown card supplies neither. Hand, deck, and outside stay out.
  if(condition.turn==='own'&&s.active!==owner)return false;
  if(condition.turn==='opponent'&&s.active===owner)return false;
  const board=s.players[owner];
  const areas=condition.zone==='front'?[board.front]:
   condition.zone==='energy'?[board.energy]:[board.front,board.energy];
  const names=new Set();
  for(const area of areas)for(const physical of area){
   if(!printedFieldCard(physical)||(condition.excludeSelf&&physical.uid===sourceUid))continue;
   const definition=printed(physical);
   if(!cardHasTrait(definition,condition.trait)&&!cardHasName(definition,condition.name,false))continue;
   if(typeof definition.name==='string'&&definition.name.trim())names.add(definition.name);
  }
  return names.size>=condition.min;
 }
 if(condition.kind==='ownPrintedTraitCount'){
  return countOwnPrintedTrait(s,owner,sourceUid,condition,printed)>=condition.min;
 }
 if(condition.kind==='ownDistinctTraitEntriesThisTurn')
  return distinctTraitEntryNames(s,owner,condition.trait,printed).size>=condition.min;
 if(condition.kind==='ownNameOrDistinctPrintedColorNames'){
  // 〈名前〉 is the usual name check, including an audited alias. The
  // distinct-kind half counts original printed names only. Q2416/Q2417:
  // REZ-2-041 is also 〈シルフィ〉 and still one kind; two copies stay one.
  // Hand, deck, outside, opponent cards, fields and Raid layers are out.
  const board=s.players[owner];
  const areas=condition.zone==='front'?[board.front]:
   condition.zone==='energy'?[board.energy]:[board.front,board.energy];
  const kinds=new Set();
  for(const area of areas)for(const c of area){
   if(!printedFieldCard(c))continue;
   const d=printed(c);
   if(d.type!=='character')continue;
   if(cardHasName(d,condition.name,originalEffectsDisabled(s,c)))return true;
   if(d.color===condition.color)kinds.add(d.name);
  }
  return kinds.size>=condition.min;
 }
 if(condition.kind==='ownPrintedCharacter'){
  // 必要エナジー and 青 are the printed cost and printed color. Current
  // energy, a generated pip, and a color change are not this sentence.
  // Hand, deck, outside, the opponent, and a Raid under-card are not 場.
  const pl=s.players[owner];
  const zones=condition.zone==='front'?[pl.front]:
   condition.zone==='energy'?[pl.energy]:[pl.front,pl.energy];
  for(const zone of zones)for(const c of zone){
   if(!printedFieldCard(c)||(condition.excludeSelf&&c.uid===sourceUid))continue;
   const d=printed(c);
   if(d.type!=='character'||d.color!==condition.color||d.energy!==condition.energy)continue;
   if(cardHasName(d,condition.name,originalEffectsDisabled(s,c)))return true;
  }
  return false;
 }
 if(condition.kind==='ownDistinctPrintedColorNames'){
  // Distinct kinds are original printed names of that color. An alias does
  // not add a kind, and two copies stay one. Q2416/Q2417. The measuring
  // character counts. Hand, deck, outside, opponent cards, fields and Raid
  // layers do not.
  const board=s.players[owner];
  const areas=condition.zone==='front'?[board.front]:
   condition.zone==='energy'?[board.energy]:[board.front,board.energy];
  const kinds=new Set();
  for(const area of areas)for(const c of area){
   if(!printedFieldCard(c))continue;
   const d=printed(c);
   if(d.type==='character'&&d.color===condition.color)kinds.add(d.name);
  }
  return kinds.size>=condition.min;
 }
 if(condition.kind==='ownNameOrDistinctPrintedColorNames'){
  // 〈名前〉 is the usual name check, including an audited alias. The
  // distinct-kind half counts original printed names only. Q2416/Q2417:
  // REZ-2-041 is also 〈シルフィ〉 and still one kind; two copies stay one.
  // Hand, deck, outside, opponent cards, fields and Raid layers are out.
  const board=s.players[owner];
  const areas=condition.zone==='front'?[board.front]:
   condition.zone==='energy'?[board.energy]:[board.front,board.energy];
  const kinds=new Set();
  for(const area of areas)for(const c of area){
   if(!printedFieldCard(c))continue;
   const d=printed(c);
   if(d.type!=='character')continue;
   if(cardHasName(d,condition.name,originalEffectsDisabled(s,c)))return true;
   if(d.color===condition.color)kinds.add(d.name);
  }
  return kinds.size>=condition.min;
 }
 if(condition.kind==='ownNameOrDistinctPrintedColorNames'){
  // 〈名前〉 is the usual name check, including an audited alias. The
  // distinct-kind half counts original printed names only. Q2416/Q2417:
  // REZ-2-041 is also 〈シルフィ〉 and still one kind; two copies stay one.
  // Hand, deck, outside, opponent cards, fields and Raid layers are out.
  const board=s.players[owner];
  const areas=condition.zone==='front'?[board.front]:
   condition.zone==='energy'?[board.energy]:[board.front,board.energy];
  const kinds=new Set();
  for(const area of areas)for(const c of area){
   if(!printedFieldCard(c))continue;
   const d=printed(c);
   if(d.type!=='character')continue;
   if(cardHasName(d,condition.name,originalEffectsDisabled(s,c)))return true;
   if(d.color===condition.color)kinds.add(d.name);
  }
  return kinds.size>=condition.min;
 }
 if(condition.kind==='oppLifeAtLeast')
  return s.players[1-owner].life.length>=condition.min;
 if(condition.kind==='ownActivateMainAtLeast'){
  // 【起動メイン】 on the card itself. Q422/Q423: a keyword that exists only
  // inside the raid frame does not count unless this card is a face-up Raid.
  let found=0;
  const board=s.players[owner];
  for(const area of [board.front,board.energy])for(const c of area){
   if(!printedFieldCard(c)||originalEffectsDisabled(s,c))continue;
   if(condition.excludeSelf===true&&c.uid===sourceUid)continue;
   const d=printed(c);
   if(d.type!=='character'||!d.mainAbility)continue;
   const raided=!!(d.raidName||d.raidTrait)&&(c.stack||[]).some(x=>x&&x.faceDown!==true);
   if(raidBoxListed(d.id,'main')&&!raided)continue;
   found++;
  }
  return found>=condition.min;
 }
 if(condition.kind==='ownTriggerEnteredThisTurn'){
  // 登場 is arrival on front or energy from somewhere else. Moving between
  // the two lines is not an entry. The character does not have to remain.
  return (s.zoneMoveEvents||[]).some(e=>e.turn===s.turn&&e.owner===owner&&
   (e.to==='front'||e.to==='energy')&&e.from!=='front'&&e.from!=='energy'&&
   printed({uid:e.uid,cardId:e.cardId})?.type==='character'&&
   printed({uid:e.uid,cardId:e.cardId})?.trigger===condition.trigger);
 }
 if(condition.kind==='ownTriggerlessAtLeast'){
  // 【トリガー】を持たない is a missing life-trigger icon, on either line,
  // including fields. A printed trait is unrelated.
  const board=s.players[owner];
  let found=0;
  for(const area of [board.front,board.energy])for(const c of area){
   if(!printedFieldCard(c))continue;
   const trigger=printed(c).trigger;
   if(trigger==null||trigger==='')found++;
  }
  return found>=condition.min;
 }
 if(condition.kind==='ownOtherCardEnergyAtLeast'){
  // 他のカード counts every other face-up card, including a field. The
  // number is the printed required energy.
  const board=s.players[owner];
  let found=0;
  for(const area of [board.front,board.energy])for(const c of area){
   if(!printedFieldCard(c)||(condition.excludeSelf&&c.uid===sourceUid))continue;
   const energy=printed(c).energy;
   if(Number.isInteger(energy)&&energy>=condition.minEnergy)found++;
  }
  return found>=condition.min;
 }
 if(condition.kind==='ownOtherRequiredEnergyAtLeast'){
  // 自分の場の他のキャラで、必要エナジーがN以上のものがM枚以上.
  // The retiring card is already outside when a leave effect asks. A
  // facedown card and a field are not characters. Both lines count.
  if(typeof requiredEnergyOf!=='function')
   throw Error('Required-energy condition needs a reader');
  if(condition.turn==='own'&&s.active!==owner)return false;
  if(condition.turn==='opponent'&&s.active===owner)return false;
  const board=s.players[owner];
  let found=0;
  for(const area of [board.front,board.energy])for(const c of area){
   if(!printedFieldCard(c)||(condition.excludeSelf&&c.uid===sourceUid))continue;
   if(printed(c).type!=='character')continue;
   if(requiredEnergyOf(c)>=condition.minEnergy)found++;
  }
  return found>=condition.min;
 }
 if(condition.kind==='ownOtherLostBattleThisTurn'){
  const losses=s.battleLosses?.[owner]||[];
  return losses.some(e=>e.turn===s.turn&&e.uid!==sourceUid);
 }
 if(condition.kind==='ownUnraidedRaidCharacter'){
  const board=s.players[owner];
  for(const area of [board.front,board.energy])for(const c of area){
   if(!printedFieldCard(c)||printed(c).type!=='character')continue;
   const d=printed(c);
   if(!(d.raidName||d.raidTrait))continue;
   if(!(c.stack||[]).length)return true;
  }
  return false;
 }
 if(condition.kind==='ownFrontPrintedEnergies'){
  const present=new Set();
  for(const c of s.players[owner].front){
   if(!printedFieldCard(c)||printed(c).type!=='character')continue;
   present.add(printed(c).energy);
  }
  return condition.energies.every(n=>present.has(n));
 }
 if(condition.kind==='selfLiveEnergyAtLeast'){
  if(typeof requiredEnergyOf!=='function')
   throw Error('Required-energy condition needs a reader');
  const board=s.players[owner];
  const physical=[...board.front,...board.energy].find(c=>c?.uid===sourceUid);
  if(!physical||printed(physical).type!=='character')return false;
  return requiredEnergyOf(physical)>=condition.min;
 }
 if(condition.kind==='ownNameInFieldOrOutside'||condition.kind==='ownNameLeftThisTurn'||
  condition.kind==='ownEffectDeckToHandByName'){
  const named=body=>{
   const d=printed(body);
   return !!d&&cardHasName(d,condition.name,false);
  };
  if(condition.kind==='ownNameInFieldOrOutside'){
   const board=s.players[owner];
   for(const area of [board.front,board.energy])for(const c of area)
    if(printedFieldCard(c)&&named(c))return true;
   return s.players[owner].outside.some(named);
  }
  if(condition.kind==='ownNameLeftThisTurn')
   return (s.zoneMoveEvents||[]).some(e=>e.turn===s.turn&&e.owner===owner&&
    e.reason==='retirement'&&(e.to==='outside'||e.to==='removed')&&
    named({uid:e.uid,cardId:e.cardId}));
  return (s.zoneMoveEvents||[]).some(e=>e.turn===s.turn&&e.owner===owner&&
   e.controller===owner&&e.from==='deck'&&e.to==='hand'&&e.reason==='own-effect'&&
   named({uid:e.sourceUid,cardId:e.sourceCardId}));
 }
 if(condition.kind==='ownNameAbsent'&&condition.zone==='outside'){
  // 自分の場外に〈名前〉がない. Hand, deck, removed, the field, and the
  // opponent's outside are not this zone. Raid under-cards are not outside.
  // An outside card is not silenced, so an audited alias still matches.
  return !s.players[owner].outside.some(c=>
   !(condition.excludeSelf&&c.uid===sourceUid)&&
   cardHasName(printed(c),condition.name,false));
 }
 const pl=s.players[owner];
 const zones=condition.zone==='front'?[pl.front]:
  condition.zone==='energy'?[pl.energy]:[pl.front,pl.energy];
 // A compound printed-name requirement is conjunctive across distinct names.
 // Count only own physical field characters; never opponent cards or hidden zones.
 const remaining=condition.kind==='ownFieldHasAllNames'?new Set(condition.names):null;
 let found=0;
 for(const zone of zones)for(const c of zone){
  if(!printedFieldCard(c)||(condition.excludeSelf&&c.uid===sourceUid))continue;
  const d=printed(c);
  if(d.type!=='character')continue;
  const silenced=originalEffectsDisabled(s,c);
  if(condition.kind==='ownNameExists'&&cardHasName(d,condition.name,silenced))return true;
  if(condition.kind==='ownAnyNameExists'&&
   condition.names.some(n=>cardHasName(d,n,silenced)))return true;
  // 〈名前〉がない is the same character-name check, inverted. Hand, deck,
  // outside, and Raid under-cards are not the field. Silence drops an alias
  // and keeps the printed name, matching ownNameExists.
  if(condition.kind==='ownNameAbsent'&&cardHasName(d,condition.name,silenced))return false;
  if(remaining){
   remaining.delete(d.name);
   if(!silenced)for(const alias of d.nameAliases||[])remaining.delete(alias);
  }
  if(condition.kind==='ownTraitCount'&&cardHasTrait(d,condition.trait))found++;
 }
 if(remaining)return remaining.size===0;
 if(condition.kind==='ownNameAbsent')return true;
 return condition.kind==='ownTraitCount'&&found>=condition.min;
}

// Live REST characters on the opponent's named line. The ready flag is read
// at the moment of the check, so a blocker who has just rested is included.
export function countOppRestCharacters(s,owner,condition,printed){
 if(condition.turn==='own'&&s.active!==owner)return 0;
 if(condition.turn==='opponent'&&s.active===owner)return 0;
 const foe=s.players[1-owner];
 const areas=condition.zone==='front'?[foe.front]:
  condition.zone==='energy'?[foe.energy]:[foe.front,foe.energy];
 let found=0;
 for(const area of areas)for(const c of area)
  if(printedFieldCard(c)&&!c.ready&&printed(c).type==='character')found++;
 return found;
}
// A history of real field-to-OUTSIDE retirements, not current outside count.
// This is private internal state; public snapshots do not expose the UIDs.
export function countRetirementsThisTurn(s,controller='any',cardType='any',excludeUid=null){
 if(![0,1,'any'].includes(controller)||!['any','field','character'].includes(cardType))
  throw Error('Invalid true-retirement count predicate');
 // Count completed departure EVENTS, not unique UIDs or the cards currently
 // in outside. A returned/replayed physical card can retire again.
 // excludeUid is the printed 他の: this physical card's own departure
 // does not satisfy a sentence about another character.
 return (s.turnRetireEvents||[]).filter(e=>e.turn===s.turn&&
  (controller==='any'||e.controller===controller)&&
  (cardType==='any'||e.cardType===cardType)&&
  (excludeUid==null||e.uid!==excludeUid)).length;
}
// 元々の消費AP count. Front and energy stay separate zones. This card
// counts unless excludeSelf is set. The boolean predicate stays above.
export function countOwnPrintedApAtLeast(s,owner,sourceUid,condition,printed){
 if(condition.turn==='own'&&s.active!==owner)return 0;
 if(condition.turn==='opponent'&&s.active===owner)return 0;
 const pl=s.players[owner];
 const zones=condition.zone==='front'?[pl.front]:
  condition.zone==='energy'?[pl.energy]:[pl.front,pl.energy];
 let found=0;
 for(const zone of zones)for(const c of zone){
  if(!printedFieldCard(c)||(condition.excludeSelf&&c.uid===sourceUid))continue;
  const d=printed(c);
  if(d.type==='character'&&d.ap>=condition.minAp)found++;
 }
 return found;
}
// Q2030: 元々のBP is the number printed on the card, not the current total.
// Q2070: a field has no BP, so it is not counted by a 元々のBP filter even
// when the sentence does not say キャラ. REST is the physical ready flag.
// The trait token is exact. This card is included unless excludeSelf is set.
export function ownRestPrintedBpCount(s,owner,sourceUid,condition,printed){
 if(condition.turn==='own'&&s.active!==owner)return 0;
 if(condition.turn==='opponent'&&s.active===owner)return 0;
 const pl=s.players[owner];
 const zones=condition.zone==='front'?[pl.front]:
  condition.zone==='energy'?[pl.energy]:[pl.front,pl.energy];
 let found=0;
 for(const zone of zones)for(const c of zone){
  if(!printedFieldCard(c)||c.ready||(condition.excludeSelf&&c.uid===sourceUid))continue;
  const d=printed(c);
  if(d.type!=='character'||!Number.isInteger(d.bp)||d.bp>condition.maxPrintedBp)continue;
  if(cardHasTrait(d,condition.trait))found++;
 }
 return found;
}
export function retiredThisTurn(s,controller,cardType='any'){
 if(![0,1].includes(controller))throw Error('Invalid true-retirement predicate');
 return countRetirementsThisTurn(s,controller,cardType)>0;
}


// R45 Q2337: count DIFFERENT original printed card names in the owner's
// OUTSIDE among a union of allowed types. Four physical copies bearing the
// same printed name are one kind. RAID undercards and hand/deck are not OUTSIDE.
// The caller supplies the existing owner-aware printed-card resolver.
export function countOwnOutsideDistinctPrintedNames(s,owner,printed,{color,types}){
 if(![0,1].includes(owner)||typeof printed!=='function'||
  typeof color!=='string'||!['green','yellow','blue','purple','red'].includes(color)||
  !Array.isArray(types)||!types.length||types.length>3||
  new Set(types).size!==types.length||
  types.some(x=>!['character','event','field'].includes(x))||
  !Array.isArray(s?.players?.[owner]?.outside))
  throw Error('Invalid outside printed-name count predicate');
 const names=new Set();
 for(const physical of s.players[owner].outside){
  if(!physical||typeof physical.uid!=='string'||
   !physical.uid.startsWith(owner+'-'))throw Error('Invalid outside physical owner');
  const d=printed(physical);
  if(!d||typeof d.name!=='string'||!d.name.trim()||
   !['character','event','field'].includes(d.type))
   throw Error('Invalid outside printed card face');
  if(d.color===color&&types.includes(d.type))names.add(d.name);
 }
 return names.size;
}

// Printed trigger icons among own OUTSIDE events of one color whose printed
// energy is at most the given number. Two copies of the same icon are one
// kind. A card with no trigger icon adds nothing. Raid under, hand, deck,
// and the opponent are not this zone. excludeUid drops the resolving card
// when the print says 他の.
export function countOwnOutsideEventTriggerKinds(s,owner,printed,{color,maxEnergy,excludeUid=null}={}){
 if(![0,1].includes(owner)||typeof printed!=='function'||
  !['green','yellow','blue','purple','red'].includes(color)||
  !Number.isInteger(maxEnergy)||maxEnergy<0||maxEnergy>30||
  (excludeUid!==null&&typeof excludeUid!=='string')||
  !Array.isArray(s?.players?.[owner]?.outside))
  throw Error('Invalid outside event trigger-kind count');
 const kinds=new Set();
 for(const physical of s.players[owner].outside){
  if(!physical||typeof physical.uid!=='string'||
   !physical.uid.startsWith(owner+'-'))throw Error('Invalid outside physical owner');
  if(excludeUid!==null&&physical.uid===excludeUid)continue;
  const d=printed(physical);
  if(!d||!cardCountsAsEvent(d)||d.color!==color||
   !Number.isInteger(d.energy)||d.energy>maxEnergy)continue;
  if(typeof d.trigger==='string'&&d.trigger)kinds.add(d.trigger);
 }
 return kinds.size;
}


// R53: physical own-OUTSIDE groups. This is a pure reusable piece for cards
// printing "every N cards in OWN outside", not a global cached power source.
// A Raid's buried base/undercards, HAND and opponent outside are NOT in this
// linear zone. For SLG-1-021, unit 5 is printed but later recovery and onAttack
// both need independently audited consumers.
export function countOwnOutsidePhysicalGroups(s,owner,unit){
 if(![0,1].includes(owner)||!Number.isInteger(unit)||unit<1||unit>200||
  !Array.isArray(s?.players?.[owner]?.outside))
  throw Error('Invalid own OUTSIDE physical group query');
 const seen=new Set();
 for(const physical of s.players[owner].outside){
  if(!physical||typeof physical.uid!=='string'||
   !physical.uid.startsWith(owner+'-')||seen.has(physical.uid))
   throw Error('Invalid/duplicated outside physical UID');
  seen.add(physical.uid);
 }
 return Math.floor(seen.size/unit);
}
