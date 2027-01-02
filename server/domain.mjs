// Accounts, per-user decks, and server-hosted Universal V2 matches.
// The HTTP layer only receives the object returned here. Full match state,
// deck order, life cards and the opponent's hand stay in the durable store.
import {createHash,randomBytes,randomInt,scryptSync,timingSafeEqual} from 'node:crypto';
import {editorV2Status,normalizeEditorCounts,registeredPackForEditor} from '../dist/v2-editor-compat.mjs';
import {assertUniversalMatch,dispatchUniversalAction,legalUniversalActions,
 newUniversalMatch,universalActor,universalPublicView,universalPrivateChoices,isPrivateSingleTopKind,
 universalAttackDamage,universalImpact,universalImpactNull} from '../dist/universal-v2/engine.mjs';
import {uiActionLabel,publicLifeTriggerText,pendingEffectPrompt} from '../dist/universal-v2/preview-actions.mjs';
import {publicCardResults} from './public-card-results.mjs';
import {createRepositories,roomTtl} from './repos.mjs';
import {dispatchCoach} from './coach.mjs';
import {recordWhiteSwordStats} from './white-sword-stats.mjs';
import {TITLES as EDITOR_TITLES} from '../dist/title-registry.mjs';

// Keep the account API's accepted titles synchronized with the deck editor.
const TITLES=new Set(EDITOR_TITLES.map(title=>title.id));
const TITLE_LABELS={
 ...Object.fromEntries(EDITOR_TITLES.map(({id,label})=>[id,label])),
 bleach:'BLEACH','gurren-lagann':'天元突破','sword-art-online':'刀劍神域',
 'solo-leveling':'我獨自升級','mushoku-tensei':'無職轉生',rezero:'Re:Zero',
 'steins-gate':'命運石之門',madoka:'魔法少女小圓',inuyasha:'犬夜叉',kjn:'我想成為影之強者！',
 aot:'進擊的巨人',kmr:'假面騎士'
};
const SESSION_MS=14*24*60*60*1000;
const LOGIN_WINDOW_MS=15*60*1000;
const LOGIN_LIMIT=8;
const ROOM_ALPHABET='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const SCRYPT_N=16384;
const packCache=new Map();

export class ApiError extends Error{
 constructor(status,message){super(message);this.status=status;}
}

const sha256=value=>createHash('sha256').update(value).digest('hex');
const chars=value=>Array.from(String(value)).length;
function hashPassword(password,salt=randomBytes(16)){
 const hash=scryptSync(password,salt,32,{N:SCRYPT_N,r:8,p:1,maxmem:64*1024*1024});
 return {salt:salt.toString('hex'),hash:hash.toString('hex'),n:SCRYPT_N};
}
let dummyPassword=null;
function dummyHash(){
 if(!dummyPassword)dummyPassword=hashPassword('not-a-real-password');
 return dummyPassword;
}
function passwordMatches(password,stored){
 const salt=Buffer.from(stored.salt,'hex');
 const expected=Buffer.from(stored.hash,'hex');
 const actual=scryptSync(password,salt,expected.length,{N:stored.n,r:8,p:1,maxmem:64*1024*1024});
 return actual.length===expected.length&&timingSafeEqual(actual,expected);
}
function parseUsername(value){
 if(typeof value!=='string')throw new ApiError(400,'帳號名稱請使用 2–16 個中英文字、數字或底線。');
 const name=value.normalize('NFKC').trim();
 if(!/^[\p{L}\p{N}_]{2,16}$/u.test(name))
  throw new ApiError(400,'帳號名稱請使用 2–16 個中英文字、數字或底線。');
 return name;
}
function parsePassword(value){
 if(typeof value!=='string'||chars(value)<8||chars(value)>72)
  throw new ApiError(400,'密碼請使用 8–72 個字元。');
 return value;
}
function usernameKey(name){return name.normalize('NFKC').toLocaleLowerCase('en');}
function cleanName(value){
 if(typeof value!=='string')throw new ApiError(400,'牌組名稱請填 1–40 個字。');
 const name=value.replace(/[\u0000-\u001f]/g,'').trim();
 if(!name||chars(name)>40)throw new ApiError(400,'牌組名稱請填 1–40 個字。');
 return name;
}
function parseTitle(value){
 if(typeof value!=='string'||!TITLES.has(value))throw new ApiError(400,'請選擇已收錄的作品。');
 return value;
}
function parseLocalId(value){
 if(value==null||value==='')return null;
 if(typeof value!=='string'||!/^[A-Za-z0-9:_-]{1,80}$/.test(value))
  throw new ApiError(400,'本機牌組編號格式不正確。');
 return value;
}
function copyCounts(input){
 if(!input||typeof input!=='object'||Array.isArray(input))throw new ApiError(400,'牌組內容格式不正確。');
 const entries=Object.entries(input);
 if(entries.length>800)throw new ApiError(400,'牌組內容過長。');
 const counts={};
 for(const [raw,n] of entries){
  if(typeof raw!=='string'||raw.length>80||!Number.isInteger(n)||n<0)
   throw new ApiError(400,'牌組張數必須是非負整數。');
  if(n>0)counts[raw]=n;
 }
 if(Object.values(counts).reduce((sum,n)=>sum+n,0)>50)throw new ApiError(400,'一副牌最多 50 張。');
 return counts;
}
function publicActionText(username,action,hadPending,packs,before,after){
 if(action.type==='openingMulligan')return username+'：'+(action.mode==='redraw'?'整手重抽 7 張':'保留起手 7 張');
 const trigger=packs&&before?publicLifeTriggerText(packs,before,after,action):'';
 if(trigger)return username+'：'+trigger;
 if(hadPending)return username+'：完成一項選擇';
 const table={
  next:'前進到下一個階段',extraDraw:'支付 AP 額外抽牌',play:'從手牌登場',
  raid:'進行突襲',event:'使用事件',move:'移動角色',step:'STEP 移動',
  attack:'宣告攻擊',activate:'發動主要能力',activateRemoved:'發動移除區能力'
 };
 return username+'：'+(table[action.type]||'完成一項操作');
}
function labelFor(packs,match,action){
 try{
  const text=uiActionLabel(action,{pack:packs,state:match});
  const cap=action?.type==='activate'?480:180;
  if(typeof text==='string'&&text.trim()&&chars(text)<=cap)return text;
 }catch{/* The button still works with a generic label. */}
 return '執行操作';
}
function visibleChoiceUids(view){
 const ids=new Set();
 const take=card=>{if(card&&typeof card.uid==='string')ids.add(card.uid);};
 for(const player of view?.players||[]){
  for(const key of ['hand','front','energy','outside','removed','faceUpLife','publicLife']){
   for(const card of player?.[key]||[])take(card);
  }
 }
 for(const card of view?.openTriggers||[])take(card);
 for(const card of view?.publicReveals||[])take(card);
 if(typeof view?.battle?.uid==='string')ids.add(view.battle.uid);
 return ids;
}
// Structural fields the table needs to click a card, the same way the solo
// battle does. Only UIDs already present in this player's public view are
// copied, so a hidden hand, deck or life card is never introduced here.
function authorizedChoiceUids(privateChoices){
 const ids=new Set();
 if(!privateChoices)return ids;
 const take=value=>{if(typeof value==='string'&&value)ids.add(value);};
 for(const card of privateChoices.inspected||[])take(card?.uid);
 for(const option of privateChoices.options||[]){
  take(option?.action?.uid);
  take(option?.card?.uid);
  for(const card of option?.cards||[])take(card?.uid);
 }
 return ids;
}
function publicActionChoice(action,index,packs,match,view,extraIds){
 const choice={index,label:labelFor(packs,match,action)};
 if(typeof action?.type==='string'&&action.type.length<=40)choice.type=action.type;
 const ids=visibleChoiceUids(view);
 if(extraIds)for(const id of extraIds)ids.add(id);
 for(const key of ['uid','baseUid','replaceUid','targetUid','retireUid']){
  if(action?.[key]===null&&key==='uid')choice.uid=null;
  else if(typeof action?.[key]==='string'&&ids.has(action[key]))choice[key]=action[key];
 }
 if(action?.line==='front'||action?.line==='energy')choice.line=action.line;
 if(Number.isInteger(action?.slot)&&action.slot>=0&&action.slot<=3)choice.slot=action.slot;
 if(typeof action?.mode==='string'&&/^[A-Za-z0-9_-]{1,40}$/.test(action.mode))choice.mode=action.mode;
 if(action?.from==='hand'||action?.from==='removed'||action?.from==='outside'||action?.from==='deck')
  choice.from=action.from;
 // Public LIFE POSITION indices, never the underlying private card identities.
 if(action?.type==='chooseAttackLife'&&Array.isArray(action.indices)&&
  match?.pending?.kind==='attack-life-target'&&
  action.indices.length>=1&&action.indices.length<=7&&
  action.indices.every(i=>Number.isInteger(i)&&i>=0&&
   i<view.players[match.pending.defender]?.lifeCount))
  choice.indices=[...action.indices];
 return choice;
}
// Only the active controller receives the cards they were authorized to inspect.
 // Never serialize privateChoices itself: it contains engine-only action details.
const INSPECT_ACTION={
 'effect-top-filter-choice':'chooseTopFiltered',
 'effect-top-filter-many-choice':'chooseTopFilteredMany',
 'effect-top-trait-event':'chooseTopTraitEvent',
 'effect-top-trait-outside':'chooseTopTraitOutside',
 'effect-search-deck':'chooseDeckSearch',
 'effect-search-deck-multi':'chooseDeckSearchMulti',
 'effect-wyrm-look':'chooseWyrmLook',
 'effect-top-character-outside':'chooseTopCharacterOutside',
 'effect-top-deploy':'chooseTopDeploy',
 'effect-top-deploy-rest':'chooseTopDeployRest',
 'effect-top-inspect':'chooseInspectedOutside',
 'effect-top-inspect-many':'chooseInspectedOutside',
 'effect-top-order':'chooseTopOrder',
 iys:'iys',kmr:'kmr',kmr2:'kmr2',kjn:'kjn',aot:'aot',aot2:'aot2',mmm2:'mmm2'
};
// A private inspection is display-only. Choice indices must come from the
// already computed legalUniversalActions list; client-created actions are never trusted.
function deckWindowGallery(legal,packs,match){
 const q=match?.pending;
 if(!q||(q.player!==0&&q.player!==1)||!Array.isArray(q.uids)||!q.uids.length)return null;
 const player=match.players?.[q.player];
 const window=(player?.deck||[]).slice(0,q.uids.length);
 if(window.length!==q.uids.length||window.some((card,index)=>card?.uid!==q.uids[index]))
  return null;
 const pack=packs?.[q.player];
 const order=q.phase==='order';
 const cards=window.map(card=>{
  const printed=pack?.cards?.[card.cardId];
  return {uid:card.uid,cardId:card.cardId,name:printed?.name||card.cardId,
   color:printed?.color||'',actions:[],
   caption:order?'下一個放到牌庫底':'點選此牌'};
 });
 for(const card of cards){
  const available=[];
  for(const [index,action] of legal.entries()){
   if(action?.uid!==card.uid)continue;
   available.push({index,label:labelFor(packs,match,action)});
  }
  card.actions=available;
  if(!available.length)card.caption='目前不能選';
  else if(available.length===1)card.caption=order?'下一個放到牌庫底':'點選此牌';
  else card.caption='選擇方式／位置';
 }
 return {kind:q.kind,cards};
}
export function onlinePrivateGallery(privateChoices,legal,packs,match){
 if(!Array.isArray(legal)||!match?.pending)return null;
 if(!privateChoices)return deckWindowGallery(legal,packs,match);
 const kind=privateChoices.kind;
 // A kmr deck window sets inspected, including cards that cannot enter.
 // Without that array, kind kmr stays closed so ordinary discards do not
 // open the private inspector.
 if(!Array.isArray(privateChoices.inspected)&&
  !/(top|search|look|peek|inspect)/i.test(kind))return null;
 const cards=new Map();
 const add=(value)=>{
  if(!value||typeof value.uid!=='string'||typeof value.cardId!=='string'||!value.uid||!value.cardId)return;
  if(!cards.has(value.uid))cards.set(value.uid,{uid:value.uid,cardId:value.cardId,
   name:typeof value.name==='string'&&value.name?value.name:value.cardId,
   color:typeof value.color==='string'?value.color:'',actions:[]});
 };
 if(Array.isArray(privateChoices.inspected)){
  for(const card of privateChoices.inspected)add(card);
 }
 // Some arbitrary TOP-N inspect/reorder effects expose every selectable UID
 // through the pending window, not through privateChoices.inspected. Resolve
 // only the acting player's own inspected deck window; never the opponent's.
 const topKinds=new Set(['effect-top-inspect','effect-top-inspect-many','effect-top-order']);
 if(topKinds.has(kind)&&match.pending.kind===kind&&
  match.pending.player===privateChoices.player&&
  Array.isArray(match.pending.uids)){
  const player=match.players?.[privateChoices.player];
  const pack=packs?.[privateChoices.player];
  const ordered=new Set(match.pending.order||[]);
  for(const uid of match.pending.uids){
   if(ordered.has(uid))continue;
   const physical=player?.deck?.find(c=>c?.uid===uid);
   if(!physical)continue;
   const printed=pack?.cards?.[physical.cardId];
   add({uid,cardId:physical.cardId,name:printed?.name||physical.cardId,color:printed?.color||''});
  }
 }
 const indices=new Map(legal.map((action,index)=>[JSON.stringify(action),index]));
 const actionType=INSPECT_ACTION[kind];
 for(const option of privateChoices.options||[]){
  if(option?.card)add({...option.card,uid:option.card.uid||option.action?.uid});
  const listed=Array.isArray(option?.cards)?option.cards:[];
  for(const card of listed)add({...card,
   uid:card.uid||(listed.length===1?option.action?.uid:null)});
 }
 // For every displayed card, attach only exact, legal, current-revision action
 // indices. The private gallery never makes an ineligible card actionable.
 for(const card of cards.values()){
  const available=[];
  for(const [index,action] of legal.entries()){
   if(action.uid!==card.uid)continue;
   if(actionType){
    if(action.type!==actionType)continue;
    if(kind==='iys'&&action.mode!=='take'&&action.mode!=='next')continue;
    if(kind!=='iys'&&(action.mode==='skip'||action.mode==='done'))continue;
   }else{
    const option=(privateChoices.options||[]).find(opt=>opt?.action&&
     indices.get(JSON.stringify(opt.action))===index&&
     [opt.card,...(Array.isArray(opt.cards)?opt.cards:[])].some(c=>
      c?.uid===card.uid||(!c?.uid&&opt.action?.uid===card.uid)));
    if(!option)continue;
   }
   available.push({index,label:labelFor(packs,match,action)});
  }
  card.actions=available;
 }
 if(!cards.size)return null;
 const q=match.pending;
 const umaOwner=q.kind==='effect-uma'&&q.player===privateChoices.player;
 const umaLook=umaOwner&&q.op==='lookFiltered';
 const umaReveal=umaOwner&&q.op==='bottomRevealEntry';
 // The card has already been selected by the controller. These slot actions
 // have no uid, so convey the authorized inspected UID separately, never
 // alter the reducer action or expose any uninspected deck card.
 const placementUid=umaLook&&q.mode==='restSlot'?q.deployUid:
  umaReveal&&q.mode==='enterSlot'?q.uid:null;
 return {kind,cards:[...cards.values()],...(umaLook||umaReveal?{
  stage:q.mode,...(umaReveal?{direction:'bottom'}:
   ['top','bottom'].includes(q.from)?{direction:q.from}:{}),
  ...(placementUid&&cards.has(placementUid)?{placementUid}:{})
 }:{})};
}
function paintCard(pack,card){
 if(!card)return null;
 const next={...card};
 if(card.cardId&&pack?.cards?.[card.cardId]){
  next.name=pack.cards[card.cardId].name||card.cardId;
  next.color=pack.cards[card.cardId].color||'';
 }
 if(Array.isArray(card.raidLayers))next.raidLayers=card.raidLayers.map(layer=>paintCard(pack,layer));
 if(Array.isArray(card.underLayers))next.underLayers=card.underLayers.map(layer=>paintCard(pack,layer));
 return next;
}
function decorateView(packs,view,match){
 const copy=structuredClone(view);
 copy.players=copy.players.map((player,index)=>{
  const pack=packs[index];
  return {
   ...player,
   front:player.front.map(card=>{
    const painted=paintCard(pack,card);
    const physical=card&&match?.players[index].front.find(c=>c?.uid===card.uid);
    if(painted&&physical){
     painted.damage=universalAttackDamage(packs,match,physical);
     painted.impact=universalImpact(packs,match,physical);
     painted.impactNull=universalImpactNull(packs,match,physical);
    }
    return painted;
   }),
   energy:player.energy.map(card=>paintCard(pack,card)),
   outside:player.outside.map(card=>paintCard(pack,card)),
   removed:(player.removed||[]).map(card=>paintCard(pack,card)),
   hand:Array.isArray(player.hand)?player.hand.map(card=>paintCard(pack,card)):null
  };
 });
 return copy;
}
function canonicalizeCoach(message){
 const apply=item=>{
  if(!item||item.channel!=='online'||!item.pool||!Array.isArray(item.pool.titles))return;
  item.pool={
   titles:item.pool.titles,
   versions:item.pool.titles.map(title=>titlePack(title).version)
  };
 };
 apply(message?.body);
 apply(message?.body?.header);
}
function titlePack(title){
 if(packCache.has(title))return packCache.get(title);
 const pack=registeredPackForEditor(title);
 if(!pack)throw new ApiError(500,'這場對局的作品資料無法載入。');
 packCache.set(title,pack);
 return pack;
}
function revive(room){
 if(!room?.match)return room?{...room,packs:null}:room;
 if(!Array.isArray(room.seats)||room.seats.some(seat=>!seat?.title))
  throw new ApiError(500,'這場對局的資料不完整。');
 const packs=room.seats.map(seat=>titlePack(seat.title));
 try{assertUniversalMatch(packs,room.match);}
 catch(error){
  console.error(error);
  throw new ApiError(500,'這場對局的資料無法還原。');
 }
 return {...room,packs};
}
function freshCode(exists){
 for(let attempt=0;attempt<8;attempt++){
  const bytes=randomBytes(8);
  let code='';
  for(let i=0;i<8;i++)code+=ROOM_ALPHABET[bytes[i]%ROOM_ALPHABET.length];
  if(!exists(code))return code;
 }
 throw new ApiError(503,'目前無法建立房間，請再試一次。');
}
function seatOf(room,userId){return room.seats.findIndex(seat=>seat?.userId===userId);}
// The controller may see the identity of the card resolving the pending
// effect, and the *single* deck card the engine has explicitly let them peek.
// Never serialize the raw pending state, deck, life or opponent's private zones.
export function onlinePendingDisplay(packs,match,seat,privateChoices){
 const pending=match?.pending;
 if(!pending||pending.player!==seat||![0,1].includes(seat))
  return {effectSource:null,lookedAt:null};
 const owner=match.players?.[seat],pack=packs?.[seat];
 const uid=pending.sourceUid;
 const findOwn=card=>{
  if(!card||typeof card!=='object')return null;
  if(card.uid===uid&&typeof card.cardId==='string')return card;
  for(const layer of [...(card.stack||[]),...(card.under||[])]){
   const found=findOwn(layer);
   if(found)return found;
  }
  return null;
 };
 let source=null;
 if(typeof uid==='string'&&uid&&owner){
  // Own visible/playable zones only. Deck, LIFE and opponent's hidden cards
  // are never traversed to infer an effect source.
  for(const zone of ['front','energy','hand','outside','removed','resolvingEvents','lifeRevealed']){
   source=(owner[zone]||[]).map(findOwn).find(Boolean)||null;
   if(source)break;
  }
 }
 const printed=source&&pack?.cards?.[source.cardId];
 const effectSource=printed?{cardId:source.cardId,name:printed.name||source.cardId}:null;
 const canPeekTop=isPrivateSingleTopKind(pending.kind)&&
  privateChoices?.kind===pending.kind&&privateChoices.player===seat;
 const disclosed=canPeekTop?(privateChoices.options||[])
  .map(option=>option?.card).find(card=>typeof card?.cardId==='string'&&card.cardId):null;
 const top=owner?.deck?.[0];
 const lookedAt=disclosed&&top?.cardId===disclosed.cardId?
  {cardId:disclosed.cardId,name:disclosed.name||pack?.cards?.[disclosed.cardId]?.name||disclosed.cardId}:null;
 const milled=publicMilledCards(owner,pack,pending);
 // A controller can see the instruction, never the reducer's private UID list.
 const prompt=pendingEffectPrompt(pending,false);
 return {effectSource,lookedAt,...(milled.length?{milled}:{}),...(prompt?{prompt}:{})};
}
// Outside is already public. Show only the cards this pending step names,
// and only after they have left the deck. Deck order stays closed.
function publicMilledCards(owner,pack,pending){
 const show=((pending.kind==='effect-mill-up-to'||pending.kind==='effect-optional-mill'||
  pending.kind==='effect-mill-optional')&&pending.phase==='shown')||
  pending.kind==='effect-mill-recover-discard'||pending.kind==='effect-mill-recover';
 const uids=pending.kind==='effect-mill-recover'?pending.choices:pending.milled;
 if(!show||!Array.isArray(uids)||!uids.length)return [];
 const outside=Array.isArray(owner?.outside)?owner.outside:[];
 const cards=[];
 for(const uid of uids){
  const physical=outside.find(card=>card?.uid===uid&&typeof card.cardId==='string');
  if(!physical)continue;
  const printed=pack?.cards?.[physical.cardId];
  cards.push({cardId:physical.cardId,name:printed?.name||physical.cardId});
 }
 return cards;
}

function present(room,userId){
 const seat=seatOf(room,userId);
 if(seat<0)throw new ApiError(404,'找不到這個房間。');
 const mine=room.seats[seat],other=room.seats[1-seat];
 const payload={
  code:room.code,status:room.status,revision:room.revision,seat,
  you:{username:mine.username,deckId:mine.deckId,deckName:mine.deckName,title:mine.title,titleLabel:TITLE_LABELS[mine.title]||mine.title},
  opponent:other?{username:other.username,deckName:other.deckName,title:other.title,titleLabel:TITLE_LABELS[other.title]||other.title}:null,
  youAreFirst:room.first==null?null:room.first===seat,
  yourTurn:false,choices:[],inspection:null,view:null,log:room.log.slice(-40),
  winner:null,round:room.seats[0].round||1,
  rematch:room.status==='finished'?{you:mine.rematchReady===true,opponent:other?.rematchReady===true}:null
 };
 if(room.status==='waiting'||!room.match||!room.packs)return payload;
 const view=decorateView(room.packs,universalPublicView(room.packs,room.match,seat),room.match);
 if(room.status==='finished'){view.status='finished';view.winner=room.winner;}
 payload.view=view;
 const actor=universalActor(room.match);
 payload.yourTurn=room.status==='playing'&&room.match.status==='playing'&&actor===seat;
 if(payload.yourTurn){
  const legal=legalUniversalActions(room.packs,room.match);
  const privateChoices=room.match.pending?
   universalPrivateChoices(room.packs,room.match,seat):null;
  const extraIds=authorizedChoiceUids(privateChoices);
  payload.choices=legal.map((action,index)=>
   publicActionChoice(action,index,room.packs,room.match,view,extraIds));
  if(room.match.pending){
   payload.inspection=onlinePrivateGallery(privateChoices,legal,room.packs,room.match);
   payload.pendingDisplay=onlinePendingDisplay(room.packs,room.match,seat,privateChoices);
  }
 }
 if(room.status==='finished'&&(room.winner===0||room.winner===1))
  payload.winner={seat:room.winner,username:room.seats[room.winner]?.username||''};
 return payload;
}
function outcome(room,userId){
 const live=revive(room);
 return {
  public:present(live,userId),status:room.status,updatedAt:room.updatedAt,
  guestId:room.seats[1]?.userId||null,participantIds:room.seats.filter(Boolean).map(seat=>seat.userId),alarmAt:room.updatedAt+roomTtl(room.status)
 };
}
function requireUser(repos,token,now){
 if(typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token))throw new ApiError(401,'請先登入。');
 const user=repos.findSessionUser(sha256(token),now);
 if(!user)throw new ApiError(401,'請先登入。');
 return user;
}
function lockedOut(repos,ip,key,now){
 const row=repos.failure(ip+'\n'+key,now);
 return !!row&&row.count>=LOGIN_LIMIT;
}
function parseDeckCoverId(value,counts){
 if(value==null)return null;
 if(typeof value!=='string'||!value||value.length>128||
  !Object.prototype.hasOwnProperty.call(counts,value)||
  !Number.isInteger(counts[value])||counts[value]<1)
  throw new ApiError(400,'封面必須選擇這副牌組中已有的卡片。');
 return value;
}

function publicDeck(deck){
 let playable=false,issues=[];
 try{
  const status=editorV2Status(deck.title,deck.counts);
  playable=status.ready===true;
  issues=Array.isArray(status.issues)?status.issues.slice(0,8):[];
 }catch(error){
  issues=[error instanceof ApiError?error.message:'這副牌組目前無法讀取。'];
 }
 return {
  id:deck.id,name:deck.name,title:deck.title,titleLabel:TITLE_LABELS[deck.title]||deck.title,
  counts:deck.counts,localId:deck.localId||null,coverId:deck.coverId||null,updatedAt:deck.updatedAt,
  playable,issues,shared:deck.shared===true
 };
}
function publicSharedDeck(deck){
 const view=publicDeck(deck);
 delete view.localId;
 const owner=String(deck.owner||'').replace(/[\u0000-\u001f]/g,'').trim().slice(0,40);
 return {...view,shared:true,owner};
}
function ownedDeck(repos,userId,deckId){
 if(typeof deckId!=='string'||!deckId)throw new ApiError(400,'請選擇牌組。');
 const deck=repos.findDeck(userId,deckId);
 if(!deck)throw new ApiError(404,'找不到這副牌組。');
 return deck;
}
function battleReady(deck){
 let status;
 try{status=editorV2Status(deck.title,deck.counts);}
 catch{throw new ApiError(400,'這副牌組還不能進入 V2 對戰。');}
 if(!status.ready)throw new ApiError(400,status.issues?.[0]||'這副牌組還不能進入 V2 對戰。');
 return {counts:status.counts};
}
function commitRoom(repos,room){
 if(room.match){
  room.match=JSON.parse(JSON.stringify(room.match));
  revive(room);
 }
 repos.saveRoom(room);
}
function publicUser(user){return {id:user.id,username:user.username};}
function roomSummary(row,userId){
 return {
  code:row.code,status:row.status,role:row.hostId===userId?'host':'guest',
  createdAt:row.createdAt,updatedAt:row.updatedAt
 };
}
// Waiting and opening rooms have no opponent yet. Creating a new room closes
// those hosted by the same player. A live match is left only when the player
// explicitly asks to replace the oldest one.
export function roomsToDrop(rooms,replaceOldest){
 const abandoned=rooms.filter(room=>room.role==='host'&&(room.status==='opening'||room.status==='waiting'));
 const dropped=abandoned.map(room=>({code:room.code,status:room.status,how:'abandoned'}));
 let remaining=rooms.filter(room=>!abandoned.some(item=>item.code===room.code));
 if(replaceOldest===true){
  while(remaining.length>=3){
   const playing=remaining.filter(room=>room.status==='playing').sort((a,b)=>(a.updatedAt-b.updatedAt)||(a.createdAt-b.createdAt));
   if(!playing.length)break;
   const target=playing[0];
   dropped.push({code:target.code,status:target.status,how:'left'});
   remaining=remaining.filter(room=>room.code!==target.code);
  }
 }
 return dropped;
}
function settleDrop(repos,userId,drop,now){
 const op=drop.how==='abandoned'?'cancel':'resign';
 try{
  dispatchRoom(repos,{op,code:drop.code,userId},now);
  return true;
 }catch(error){
  if(!(error instanceof ApiError))throw error;
  if(error.status===404)return true;
  if(drop.how==='left'&&error.status===409)return true;
  if(drop.how==='abandoned'&&(error.status===403||error.status===409))return false;
  throw error;
 }
}

export function dispatchAccount(repos,message,now){
 switch(message?.op){
  case 'register':{
   const username=parseUsername(message.username);
   const password=parsePassword(message.password);
   const key=usernameKey(username);
   const ip=String(message.ip||'local').slice(0,80);
   if(lockedOut(repos,ip,key,now))throw new ApiError(429,'嘗試次數太多，請稍後再登入。');
   if(repos.findUserByKey(key))throw new ApiError(409,'這個帳號名稱已被使用。');
   const id='u'+randomBytes(8).toString('hex');
   try{
    repos.insertUser({id,username,usernameKey:key,password:hashPassword(password),createdAt:new Date(now).toISOString()});
   }catch(error){
    if(String(error?.message||'').includes('UNIQUE'))throw new ApiError(409,'這個帳號名稱已被使用。');
    throw error;
   }
   const token=randomBytes(32).toString('hex');
   repos.insertSession(sha256(token),id,now+SESSION_MS);
   return {token,username};
  }
  case 'login':{
   const username=parseUsername(message.username);
   const password=parsePassword(message.password);
   const key=usernameKey(username);
   const ip=String(message.ip||'local').slice(0,80);
   if(lockedOut(repos,ip,key,now))throw new ApiError(429,'嘗試次數太多，請稍後再登入。');
   const user=repos.findUserByKey(key);
   const matches=passwordMatches(password,user?user.password:dummyHash());
   if(!user||!matches){
    repos.noteFailure(ip+'\n'+key,now,LOGIN_WINDOW_MS);
    throw new ApiError(401,'帳號或密碼不正確。');
   }
   repos.clearFailure(ip+'\n'+key);
   const token=randomBytes(32).toString('hex');
   repos.insertSession(sha256(token),user.id,now+SESSION_MS);
   return {token,username:user.username};
  }
  case 'logout':{
   if(typeof message.token==='string'&&/^[a-f0-9]{64}$/.test(message.token))
    repos.deleteSession(sha256(message.token));
   return {ok:true};
  }
  case 'me':
   return {username:requireUser(repos,message.token,now).username};
  case 'session':
   return publicUser(requireUser(repos,message.token,now));
  case 'listDecks':{
   const user=requireUser(repos,message.token,now);
   return {decks:repos.listDecks(user.id).map(publicDeck)};
  }
  case 'listSharedDecks':{
   requireUser(repos,message.token,now);
   return {decks:repos.listSharedDecks(80).map(publicSharedDeck)};
  }
  case 'setDeckShare':{
   const user=requireUser(repos,message.token,now);
   if(message.shared!==true&&message.shared!==false)throw new ApiError(400,'請指定是否公開。');
   const deck=ownedDeck(repos,user.id,message.deckId);
   const updatedAt=new Date(now).toISOString();
   repos.setDeckShared(user.id,deck.id,message.shared,updatedAt);
   return {deck:publicDeck({...deck,shared:message.shared,updatedAt})};
  }
  case 'saveDeck':{
   const user=requireUser(repos,message.token,now);
   const input=message.input||{};
   const title=parseTitle(input.title);
   const name=cleanName(input.name);
   const counts=copyCounts(input.counts);
   const localId=parseLocalId(input.localId);
   let storedCounts;
   try{storedCounts=normalizeEditorCounts(title,counts);}
   catch(error){
    const text=error instanceof Error&&error.message?error.message.slice(0,180):'';
    throw new ApiError(400,text||'牌組內容無法讀取。');
   }
   const existing=localId?repos.findDeckByLocal(user.id,localId):null;
   if(!existing&&repos.countDecks(user.id)>=30)throw new ApiError(400,'最多保存 30 副牌組。');
   const record={
    id:existing?.id||('d'+randomBytes(8).toString('hex')),
    name,title,counts:storedCounts,localId,
    coverId:input.coverId===undefined?(storedCounts[existing?.coverId]>0?existing.coverId:null):parseDeckCoverId(input.coverId,storedCounts),
    shared:existing?.shared===true,
    updatedAt:new Date(now).toISOString()
   };
   if(existing)repos.updateDeck(user.id,record);
   else repos.insertDeck(user.id,record);
   return {deck:publicDeck(record)};
  }
  case 'updateDeck':{
   const user=requireUser(repos,message.token,now);
   const old=ownedDeck(repos,user.id,message.deckId);
   const input=message.input||{};
   const title=parseTitle(input.title);
   const name=cleanName(input.name);
   const counts=copyCounts(input.counts);
   let storedCounts;
   try{storedCounts=normalizeEditorCounts(title,counts);}
   catch(error){
    const text=error instanceof Error&&error.message?error.message.slice(0,180):'';
    throw new ApiError(400,text||'牌組內容無法讀取。');
   }
   // Preserve remote identity and local source ID. Only the authenticated
   // owner can change their saved deck; a different user always receives 404.
   const record={...old,name,title,counts:storedCounts,
    coverId:input.coverId===undefined?(storedCounts[old.coverId]>0?old.coverId:null):parseDeckCoverId(input.coverId,storedCounts),
    updatedAt:new Date(now).toISOString()};
   repos.updateDeck(user.id,record);
   return {deck:publicDeck(record)};
  }
  case 'deleteDeck':{
   const user=requireUser(repos,message.token,now);
   if(!repos.findDeck(user.id,message.deckId))throw new ApiError(404,'找不到這副牌組。');
   repos.deleteDeck(user.id,message.deckId);
   return {ok:true};
  }
  case 'prepareSeat':{
   const user=requireUser(repos,message.token,now);
   const deck=ownedDeck(repos,user.id,message.deckId);
   const battle=battleReady(deck);
   return {user:publicUser(user),deck:{id:deck.id,name:deck.name,title:deck.title},battleCounts:battle.counts};
  }
  case 'listOpen':{
   const user=requireUser(repos,message.token,now);
   repos.pruneDirectory(now);
   return {rooms:repos.listOpenDirectory(user.id).map(row=>roomSummary(row,user.id))};
  }
  case 'rematchCapacity':{
   repos.pruneDirectory(now);
   if(message.participantIds.some(id=>repos.countOpenDirectory(id)>=3))throw new ApiError(429,'其中一位玩家已有 3 個未結束的房間，請先結束其他對局。');
   return {ok:true};
  }
  case 'reserve':{
   repos.pruneDirectory(now);
   if(typeof message.userId!=='string'||!message.userId)throw new ApiError(401,'請先登入。');
   if(repos.countOpenDirectory(message.userId)>=3)throw new ApiError(429,'你已經有 3 個未結束的房間。');
   const code=freshCode(value=>repos.directoryExists(value));
   repos.insertDirectory({code,hostId:message.userId,guestId:null,status:'opening',createdAt:now,updatedAt:now});
   return {code};
  }
  case 'mark':{
   repos.markDirectory({code:message.code,guestId:message.guestId||null,status:message.status,updatedAt:message.updatedAt});
   return {ok:true};
  }
  case 'release':{
   repos.deleteDirectory(message.code);
   return {ok:true};
  }
  case 'whiteSwordStats':
   return recordWhiteSwordStats(repos,requireUser(repos,message.token,now),message.body,now);
  case 'coachStep':
  case 'coachLabel':
  case 'coachDemo':
  case 'coachDebug':
  case 'coachList':
  case 'coachMatch':
  case 'coachExport':
  case 'coachListDemos':
  case 'coachDemoOne':
  case 'coachDebugOne':
  case 'coachDeleteMatch':
  case 'coachDeleteDemo':
  case 'coachDeleteDebug':
  case 'coachDeleteAll':
  case 'coachLearn':
  case 'coachPolicy':
  case 'coachDeletePolicy':
   canonicalizeCoach(message);
   return dispatchCoach(repos,requireUser(repos,message.token,now),message,now);
  default:throw new ApiError(404,'找不到這個功能。');
 }
}

export function dispatchRoom(repos,message,now){
 repos.pruneRooms(now);
 switch(message?.op){
  case 'create':{
   const first=message.first;
   if(!['me','opponent','random'].includes(first))throw new ApiError(400,'請選擇先手。');
   if(repos.roomExists(message.code))throw new ApiError(409,'這個房間編號剛被使用，請再試一次。');
   const room={
    code:message.code,status:'waiting',revision:1,createdAt:now,updatedAt:now,
    firstChoice:first,first:null,seed:null,winner:null,log:[],match:null,
    seats:[{
     userId:message.user.id,username:message.user.username,deckId:message.deck.id,
     deckName:message.deck.name,title:message.deck.title,battleCounts:message.battleCounts
    },null]
   };
   commitRoom(repos,room);
   return outcome(room,message.user.id);
  }
  case 'joinPreview':{
   const room=repos.loadRoom(message.code);
   if(!room||room.status!=='waiting')throw new ApiError(404,'找不到可加入的房間。');
   if(room.seats[0].userId===message.userId)throw new ApiError(409,'請用另一個帳號加入這個房間。');
   if(room.seats[1])throw new ApiError(409,'這個房間已經滿了。');
   return {ok:true};
  }
  case 'join':{
   const room=repos.loadRoom(message.code);
   if(!room||room.status!=='waiting')throw new ApiError(404,'找不到可加入的房間。');
   if(room.seats[0].userId===message.user.id)throw new ApiError(409,'請用另一個帳號加入這個房間。');
   if(room.seats[1])throw new ApiError(409,'這個房間已經滿了。');
   const host=room.seats[0];
   const seed=randomInt(1,1000000000);
   const first=room.firstChoice==='me'?0:room.firstChoice==='opponent'?1:randomInt(0,2);
   const seats=[host,{
    userId:message.user.id,username:message.user.username,deckId:message.deck.id,
    deckName:message.deck.name,title:message.deck.title,battleCounts:message.battleCounts
   }];
   const packs=seats.map(seat=>titlePack(seat.title));
   let match;
   try{match=newUniversalMatch(packs,{decks:[host.battleCounts,message.battleCounts],seed,first,openingMulligan:true,attackerChoosesLife:true});}
   catch{throw new ApiError(400,'這副牌組還不能進入 V2 對戰。');}
   assertUniversalMatch(packs,match);
   room.seats=seats;
   room.match=match;room.seed=seed;room.first=first;
   room.status='playing';room.revision+=1;room.updatedAt=now;
   room.log.push({text:'對局開始。'+room.seats[first].username+' 先手。'});
   commitRoom(repos,room);
   return outcome(room,message.user.id);
  }
  case 'view':{
   const room=repos.loadRoom(message.code);
   if(!room||seatOf(room,message.userId)<0)throw new ApiError(404,'找不到這個房間。');
   room.updatedAt=now;
   commitRoom(repos,room);
   return outcome(room,message.userId);
  }
  case 'rematch':{
   const room=repos.loadRoom(message.code);
   if(!room||seatOf(room,message.userId)<0)throw new ApiError(404,'找不到這個房間。');
   const round=room.seats[0].round||1;
   if(message.round!==round||room.status!=='finished'||!room.seats[1])throw new ApiError(409,'這場對局已更新，請重新整理。');
   if(typeof message.ready!=='boolean')throw new ApiError(400,'請確認是否再戰。');
   const seat=seatOf(room,message.userId);
   if(Boolean(room.seats[seat].rematchReady)===message.ready)return outcome(room,message.userId);
   room.seats[seat].rematchReady=message.ready;
   if(room.seats.every(player=>player.rematchReady===true)){
    const packs=room.seats.map(player=>titlePack(player.title));
    const seed=randomInt(1,1000000000),first=randomInt(0,2);
    const match=newUniversalMatch(packs,{decks:room.seats.map(player=>player.battleCounts),seed,first,openingMulligan:true,attackerChoosesLife:true});
    assertUniversalMatch(packs,match);
    room.match=match;room.seed=seed;room.first=first;room.winner=null;room.status='playing';
    room.seats[0].round=round+1;
    for(const player of room.seats)delete player.rematchReady;
    room.log=[{text:'第 '+(round+1)+' 局開始。'+room.seats[first].username+' 先手。'}];
   }
   room.revision+=1;room.updatedAt=now;
   commitRoom(repos,room);
   return outcome(room,message.userId);
  }
  case 'act':{
   const room=repos.loadRoom(message.code);
   if(!room||seatOf(room,message.userId)<0)throw new ApiError(404,'找不到這個房間。');
   const seat=seatOf(room,message.userId);
   if((room.seats[0].round||1)>1&&message.round!==(room.seats[0].round||1))throw new ApiError(409,'對局已更新，請重新整理。');
   if(room.status!=='playing'||!room.match)throw new ApiError(409,'這場對局目前不能操作。');
   if(!Number.isInteger(message.index)||message.index<0)throw new ApiError(400,'請選擇列出的操作。');
   const live=revive(room);
   if(universalActor(live.match)!==seat)throw new ApiError(409,'現在不是你的回合。');
   const legal=legalUniversalActions(live.packs,live.match);
   const action=legal[message.index];
   if(!action)throw new ApiError(400,'這個操作已經不能使用，請重新整理場面。');
   const hadPending=!!live.match.pending;
   let next;
   try{next=dispatchUniversalAction(live.packs,live.match,action,{actor:seat});}
   catch{throw new ApiError(400,'這個操作沒有被接受。');}
   assertUniversalMatch(live.packs,next);
   room.match=next;
   room.revision+=1;room.updatedAt=now;
   const actorName=room.seats[seat].username;
   const publicCards=publicCardResults(live.match,next,action).map(result=>{
    const printed=live.packs[result.owner]?.cards?.[result.cardId];
    return {...result,name:printed?.name||result.cardId};
   });
   room.log.push({text:publicActionText(actorName,action,hadPending,live.packs,live.match,next),
    ...(publicCards.length?{cards:publicCards}:{})});
   if(room.log.length>80)room.log.splice(0,room.log.length-80);
   if(next.status==='finished'){room.status='finished';room.winner=next.winner;}
   commitRoom(repos,room);
   return outcome(room,message.userId);
  }
  case 'resign':{
   const room=repos.loadRoom(message.code);
   if(!room||seatOf(room,message.userId)<0)throw new ApiError(404,'找不到這個房間。');
   if(message.round!=null&&message.round!==(room.seats[0].round||1))throw new ApiError(409,'對局已更新，請重新整理。');
   if(room.status!=='playing')throw new ApiError(409,'這場對局已經結束。');
   const seat=seatOf(room,message.userId);
   room.status='finished';room.winner=1-seat;room.revision+=1;room.updatedAt=now;
   room.log.push({text:room.seats[seat].username+' 認輸。'});
   commitRoom(repos,room);
   return outcome(room,message.userId);
  }
  case 'cancel':{
   const room=repos.loadRoom(message.code);
   if(!room||seatOf(room,message.userId)<0)throw new ApiError(404,'找不到這個房間。');
   if(room.status!=='waiting')throw new ApiError(409,'對局開始後不能取消房間。');
   if(seatOf(room,message.userId)!==0)throw new ApiError(403,'只有房主可以取消還沒開始的房間。');
   repos.deleteRoom(message.code);
   return {public:{ok:true},status:'cancelled',updatedAt:now,guestId:null,alarmAt:null};
  }
  default:throw new ApiError(404,'找不到這個功能。');
 }
}

export function createService({sql,now=()=>Date.now()}){
 const repos=createRepositories(sql);
 let chain=Promise.resolve();
 function enqueue(fn){
  const run=chain.then(()=>sql.transaction(()=>fn()));
  chain=run.then(()=>{},()=>{});
  return run;
 }
 return {
  register(input,meta){
   return enqueue(()=>dispatchAccount(repos,{op:'register',username:input?.username,password:input?.password,ip:meta?.ip},now()));
  },
  login(input,meta){
   return enqueue(()=>dispatchAccount(repos,{op:'login',username:input?.username,password:input?.password,ip:meta?.ip},now()));
  },
  logout(token){return enqueue(()=>dispatchAccount(repos,{op:'logout',token},now()));},
  me(token){return enqueue(()=>dispatchAccount(repos,{op:'me',token},now()));},
  listDecks(token){return enqueue(()=>dispatchAccount(repos,{op:'listDecks',token},now()));},
  listSharedDecks(token){return enqueue(()=>dispatchAccount(repos,{op:'listSharedDecks',token},now()));},
  setDeckShare(token,deckId,input){return enqueue(()=>dispatchAccount(repos,{op:'setDeckShare',token,deckId,shared:input?.shared},now()));},
  saveDeck(token,input){return enqueue(()=>dispatchAccount(repos,{op:'saveDeck',token,input},now()));},
  updateDeck(token,deckId,input){return enqueue(()=>dispatchAccount(repos,{op:'updateDeck',token,deckId,input},now()));},
  deleteDeck(token,deckId){return enqueue(()=>dispatchAccount(repos,{op:'deleteDeck',token,deckId},now()));},
  createRoom(token,input){
   return enqueue(()=>{
    repos.pruneRooms(now());
    dispatchAccount(repos,{op:'session',token},now());
    const first=input?.first;
    if(!['me','opponent','random'].includes(first))throw new ApiError(400,'請選擇先手。');
    const prepared=dispatchAccount(repos,{op:'prepareSeat',token,deckId:input?.deckId},now());
    const open=repos.listOpenRooms(prepared.user.id).map(row=>roomSummary(row,prepared.user.id));
    const released=[];
    for(const drop of roomsToDrop(open,input?.replaceOldest===true)){
     if(settleDrop(repos,prepared.user.id,drop,now()))released.push({code:drop.code,how:drop.how});
    }
    if(repos.countOpenRooms(prepared.user.id)>=3)throw new ApiError(429,'你已經有 3 個未結束的房間。');
    const code=freshCode(value=>repos.roomExists(value));
    return {...dispatchRoom(repos,{op:'create',code,first,...prepared},now()).public,released};
   });
  },
  listRooms(token){
   return enqueue(()=>{
    const user=dispatchAccount(repos,{op:'session',token},now());
    repos.pruneRooms(now());
    return {rooms:repos.listOpenRooms(user.id).map(row=>roomSummary(row,user.id))};
   });
  },
  joinRoom(token,code,input){
   return enqueue(()=>{
    repos.pruneRooms(now());
    const session=dispatchAccount(repos,{op:'session',token},now());
    dispatchRoom(repos,{op:'joinPreview',code,userId:session.id},now());
    const prepared=dispatchAccount(repos,{op:'prepareSeat',token,deckId:input?.deckId},now());
    return dispatchRoom(repos,{op:'join',code,...prepared},now()).public;
   });
  },
  roomView(token,code){
   return enqueue(()=>{
    const session=dispatchAccount(repos,{op:'session',token},now());
    return dispatchRoom(repos,{op:'view',code,userId:session.id},now()).public;
   });
  },
  rematch(token,code,input){
   return enqueue(()=>{
    const session=dispatchAccount(repos,{op:'session',token},now());
    const room=repos.loadRoom(code);
    if(room&&seatOf(room,session.id)>=0&&input?.ready===true&&room.status==='finished'&&room.seats.filter(Boolean).some(player=>repos.countOpenRooms(player.userId)>=3))throw new ApiError(429,'其中一位玩家已有 3 個未結束的房間，請先結束其他對局。');
    return dispatchRoom(repos,{op:'rematch',code,userId:session.id,round:input?.round,ready:input?.ready},now()).public;
   });
  },
  act(token,code,input){
   return enqueue(()=>{
    const session=dispatchAccount(repos,{op:'session',token},now());
    return dispatchRoom(repos,{op:'act',code,userId:session.id,index:input?.index,round:input?.round},now()).public;
   });
  },
  resign(token,code,input){
   return enqueue(()=>{
    const session=dispatchAccount(repos,{op:'session',token},now());
    return dispatchRoom(repos,{op:'resign',code,userId:session.id,round:input?.round},now()).public;
   });
  },
  cancel(token,code){
   return enqueue(()=>{
    const session=dispatchAccount(repos,{op:'session',token},now());
    return dispatchRoom(repos,{op:'cancel',code,userId:session.id},now()).public;
   });
  },
  coach(token,message){
   return enqueue(()=>dispatchAccount(repos,{...message,token},now()));
  }
 };
}
