// Deliberately separate from personal coaching. No upload queue, inferred
// consent, per-user preference, automatic retry or live match telemetry.
import {DESIGNATED_BLEACH_DECKS} from './bleach-designated-decks.mjs';

const names=new Map([
 ['white-sword','白劍'],['reject-blue','我拒絕（藍）'],['renruki','戀露'],
 ['bleach-other','BLEACH 其他牌組'],['aot','進擊的巨人'],['sword-art-online','刀劍神域'],
 ['solo-leveling','我獨自升級'],['steins-gate','命運石之門'],['rezero','Re:Zero'],['other','其他作品']
]);
const titles=new Set(['aot','sword-art-online','solo-leveling','steins-gate','rezero']);
const completed=new Set(['life-zero','unblocked-attack','required-draw-empty']);
const receiptValid=id=>typeof id==='string'&&/^[0-9a-f]{32}$/.test(id);
const refresh=new WeakMap();

// This nonce exists only in the current solo tab's progress snapshot.
// It is never derived from a seed, replay key, account or coach match ID.
export function newSwordShare(source=globalThis.crypto){
 try{
  const random=source.getRandomValues(new Uint8Array(16));
  return {receipt:Array.from(random,b=>b.toString(16).padStart(2,'0')).join(''),sent:false};
 }catch{return null;}
}
export function snapshotSwordShare(value){
 if(!receiptValid(value?.receipt)||typeof value.sent!=='boolean')return null;
 return {receipt:value.receipt,sent:value.sent};
}
function group(title,counts){
 if(title!=='bleach')return titles.has(title)?title:'other';
 const deck=DESIGNATED_BLEACH_DECKS.find(d=>d.entries.length===Object.keys(counts).length&&
  d.entries.every(c=>counts[c.cardId]===c.copies));
 return deck&&names.has(deck.key)?deck.key:'bleach-other';
}

// Read only the validated setup and terminal label. No hand, LIFE order,
// player names, deck names, replay, coach preferences or action logs.
export function swordStatSummary({launch,state,aiCompletedSteps,aiFallbacks,swordMemory,swordShare},label){
 const cfg=launch?.config;
 if(!snapshotSwordShare(swordShare)||cfg?.whiteSwordV16!==true||cfg.whiteSwordV2||
    cfg.difficulty!=='hard'||!Array.isArray(cfg.decks)||cfg.decks.length!==2||
    typeof cfg.id!=='string'||cfg.id.startsWith('audit-')||
    !Number.isSafeInteger(aiCompletedSteps)||aiCompletedSteps<1||aiFallbacks!==0||
    state?.status!=='finished'||!completed.has(state.endReason)||
    ![0,1].includes(state.first)||![0,1].includes(state.winner)||
    label?.completed!==true||label.winner!==state.winner||label.endReason!==state.endReason)return null;
 for(const [i,d] of cfg.decks.entries()){
  const counts=state.initialCounts?.[i];
  if(!d?.counts||!counts||d.title!==state.packIds?.[i]||
     Object.keys(counts).length!==Object.keys(d.counts).length||
     !Object.entries(d.counts).every(([id,n])=>counts[id]===n))return null;
 }
 const [mine,ai]=cfg.decks;
 if(group(ai.title,ai.counts)!=='white-sword')return null;
 return {bucket:group(mine.title,mine.counts),aiFirst:state.first===1,aiWon:state.winner===1,
  cover:swordMemory?.cover===true};
}

const errors={
 401:'請先登入，再回來分享這一局。',
 403:'這次送出未通過網站驗證。',
 429:'已達每 24 小時 20 局的上限。請稍後再試。'
};
export function mountSwordShare(nav,{app,session,el,save,fetchImpl=globalThis.fetch}){
 const stats=swordStatSummary(app,session?.label);
 if(!stats)return;
 const policy=app.swordRevision==='ws113'?'ws113':'ws697';
 const marker=app.swordShare;
 const input=el('input',{type:'checkbox',autocomplete:'off'});
 const submit=el('button',{type:'button',class:'ws-submit',text:'送出本局統計',disabled:true});
 const close=el('button',{type:'button',text:'取消'});
 const status=el('p',{role:'status','aria-live':'polite'});
 const open=el('button',{type:'button',class:'btn small','aria-haspopup':'dialog'});
 const signIn=el('a',{href:'/online.html',target:'_blank',rel:'noopener noreferrer',text:'開新分頁登入'});
 const title='白劍 AI 對戰統計';
 const dialog=el('dialog',{class:'ws-stats','aria-label':title},
  el('h2',{text:title}),
  el('p',{text:'自願分享這一局，供離線分析與改進白劍 AI。與「教 AI」個人紀錄分開，略過不影響遊玩。'}),
  el('ul',{},
   el('li',{text:'你的牌組分類　'+names.get(stats.bucket)}),
   el('li',{text:'白劍 AI（'+policy+'）　'+(stats.aiFirst?'先攻':'後攻')+'、'+(stats.aiWon?'勝':'敗')}),
   el('li',{text:'兩命提前防守　'+(stats.cover?'有':'無')})),
  el('p',{text:'只累加分組統計，合併後無法單獨撤回。本功能不傳牌表、手牌、牌序或操作紀錄。'}),
  el('p',{text:'需登入。另傳格式版本、同意標記及隨機收據。網站用帳號摘要與收據防重，每 24 小時限 20 局。防重紀錄到期後於下次提交時清除。'}),
  el('label',{},input,'我同意分享本局統計'),
  status,signIn,el('div',{class:'ws-actions'},close,submit));
 // The selector is optional. Keep navigation working on old browsers.
 if(typeof dialog.showModal!=='function')return;
 function update(){
  open.disabled=!!marker.pending||marker.sent;
  open.textContent=marker.sent?'已分享本局統計':marker.pending?'統計送出中…':'分享本局統計';
  signIn.hidden=session.signedIn===true||marker.sent;
  input.disabled=!!marker.pending||marker.sent||session.signedIn!==true;
  submit.disabled=input.disabled||!input.checked;
  close.textContent=marker.pending||marker.sent?'關閉':'取消';
 }
 refresh.set(marker,update);
 const current=()=>app.swordShare===marker&&refresh.get(marker)===update;
 open.addEventListener('click',()=>{
  if(!current()||open.disabled||dialog.open)return;
  input.checked=false;
  status.textContent=session.signedIn===true?'':'尚未確認登入。請先在大廳登入，再重新整理本頁來分享。';
  update();
  dialog.showModal();
 });
 input.addEventListener('change',update);
 close.addEventListener('click',()=>dialog.close());
 dialog.addEventListener('close',()=>{input.checked=false;update();});
 submit.addEventListener('click',async()=>{
  if(!current()||!dialog.open||!input.checked||session.signedIn!==true||marker.pending||marker.sent)return;
  const live=swordStatSummary(app,session.label);
  if(!live||JSON.stringify(live)!==JSON.stringify(stats))return;
  const {bucket,aiFirst,aiWon,cover}=live;
  const body={version:1,optIn:true,policy,bucket,aiFirst,aiWon,cover,receipt:marker.receipt};
  marker.pending=true;
  input.checked=false;
  status.textContent='正在送出…';
  update();
  try{
   const r=await fetchImpl('/api/coach/white-sword-stats',{
    method:'POST',credentials:'same-origin',mode:'same-origin',redirect:'error',
    headers:{'content-type':'application/json'},body:JSON.stringify(body)
   });
   if(r.ok&&(await r.json())?.ok===true){
    marker.sent=true;
    status.textContent='本局統計已送出，謝謝！';
    if(app.swordShare===marker)save();
   }else status.textContent=errors[r.status]||'未確認送出。可重新勾選再試。';
  }catch{
   status.textContent='無法確認送出。可重新勾選再試，同一收據不會重複計入。';
  }finally{
   marker.pending=false;
   refresh.get(marker)?.();
  }
 });
 update();
 nav.append(open,dialog);
}
