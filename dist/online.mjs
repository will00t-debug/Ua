const TITLES=[
 ['bleach','BLEACH'],['gurren-lagann','天元突破'],['sword-art-online','刀劍神域'],
 ['solo-leveling','我獨自升級'],['mushoku-tensei','無職轉生'],['rezero','Re:Zero'],
 ['steins-gate','命運石之門'],['madoka','魔法少女小圓'],
 ['inuyasha','犬夜叉'],['kjn','我想成為影之強者！'],
 ['aot','進擊的巨人'],
 ['rnk','浪客劍心']
];
const SAVED=[
 ['bleach','bleach-arena-saved-decks-v1'],['gurren-lagann','ua-ttg-saved-v1'],
 ['sword-art-online','ua-sao-saved-v1'],['solo-leveling','ua-slg-saved-v1'],
 ['mushoku-tensei','ua-mst-saved-v1'],['rezero','ua-rez-saved-v1'],
 ['steins-gate','ua-stg-saved-v1'],['madoka','ua-mmm-saved-v1'],
 ['inuyasha','ua-iys-saved-v1'],['kjn','ua-kjn-saved-v1'],
 ['aot','ua-aot-saved-v1'],
 ['rnk','ua-rnk-saved-v1']
];
const DRAFTS=[
 ['bleach','bleach-arena-deck-v1'],['gurren-lagann','ua-ttg-draft-v1'],
 ['sword-art-online','ua-sao-draft-v1'],['solo-leveling','ua-slg-draft-v1'],
 ['mushoku-tensei','ua-mst-draft-v1'],['rezero','ua-rez-draft-v1'],
 ['steins-gate','ua-stg-draft-v1'],['madoka','ua-mmm-draft-v1'],
 ['inuyasha','ua-iys-draft-v1'],['kjn','ua-kjn-draft-v1'],
 ['aot','ua-aot-draft-v1'],
 ['rnk','ua-rnk-draft-v1']
];
const ROOM=/^[A-HJ-NP-Z2-9]{8}$/;
const app={offline:false,user:null,decks:[],publicDecks:[],openRooms:[],room:null,pick:null,zone:null,inspectPick:null,inspectionPaused:false,error:'',notice:'',busy:false,mode:'login',deckTab:'mine',pollToken:0,timer:0,showPassword:false,remember:true,recordedCode:'',draftUser:'',draftPass:''};
let battleUi=typeof onlineBattleUiBootstrap==='undefined'?null:onlineBattleUiBootstrap;
// online.mjs is intentionally a classic script: its VM smoke tests and
// account bootstrap must not see a top-level import. The loaded battle UI
// supplies the same legal-action helper used by the solo card gallery.
function legalRemovedMainAction(actions,uid,enabled=true){
 return battleUi?.legalRemovedMainAction?.(actions,uid,enabled)||null;
}
function removedMainActionText(action){
 return battleUi?.removedMainActionText?.(action)||'起動主要';
}
let battleUiLoading=false,battleUiError=false;
let facedownUid='',facedownSignature='';
function watchBattleViewport(module){
 window.matchMedia?.(module.DESKTOP_BATTLE_QUERY)?.addEventListener?.('change',()=>{
  if(app.room?.view)render();
 });
}
if(battleUi)watchBattleViewport(battleUi);
function loadBattleUi(retry=false){
 if(battleUi||battleUiLoading||battleUiError&&!retry)return;
 battleUiLoading=true;battleUiError=false;
 const url='./universal-v2/online-battle-ui.mjs?v=20261201attacklife-upd16'+(retry?'&retry='+Date.now():'');
 import(url).then(module=>{
  battleUi=module;battleUiLoading=false;
  watchBattleViewport(module);
  render();
 }).catch(error=>{
  if(document.body)battleUi?.setOnlineBattleMode?.(false);
  battleUi=null;battleUiLoading=false;battleUiError=true;
  console.error('線上對戰介面載入失敗',error);
  render();
 });
}
function captureAuthDraft(form){
 if(!form)return;
 const data=new FormData(form);
 app.draftUser=String(data.get('username')??'');
 app.draftPass=String(data.get('password')??'');
 if(form.elements.remember)app.remember=data.get('remember')!=null;
}

function el(tag,props={},...children){
 const node=document.createElement(tag);
 for(const [key,value] of Object.entries(props)){
  if(value==null)continue;
  if(key==='text')node.textContent=String(value);
  else if(key==='class')node.className=value;
  else if(key.startsWith('on')&&typeof value==='function')node.addEventListener(key.slice(2).toLowerCase(),value);
  else if(key==='disabled'||key==='checked'||key==='selected')node[key]=!!value;
  else node.setAttribute(key,String(value));
 }
 for(const child of children.flat()){
  if(child==null||child===false)continue;
  node.append(child instanceof Node?child:document.createTextNode(String(child)));
 }
 return node;
}
async function api(path,options={}){
 let response;
 try{
  response=await fetch(path,{
   method:options.method||'GET',credentials:'same-origin',
   headers:options.body===undefined?{}:{'content-type':'application/json'},
   body:options.body===undefined?undefined:JSON.stringify(options.body)
  });
 }catch{
  const error=new Error('連不到帳號伺服器。');
  error.offline=true;throw error;
 }
 const data=await response.json().catch(()=>({}));
 if(!response.ok){
  const error=new Error(data.error||'操作失敗');
  error.status=response.status;throw error;
 }
 return data;
}
function stopPoll(){app.pollToken+=1;clearInterval(app.timer);app.timer=0;}
function startPoll(){
 stopPoll();
 const token=app.pollToken;
 app.timer=setInterval(async()=>{
  if(!app.room||app.busy||token!==app.pollToken)return;
  const code=app.room.code;
  try{const next=await api('/api/rooms/'+code);if(token===app.pollToken&&app.room?.code===code&&!app.busy)applyRoom(next);}
  catch(error){
   if(error.status===404&&token===app.pollToken&&app.room?.code===code&&!app.busy){app.room=null;app.error=error.message;stopPoll();history.replaceState(null,'','online.html');render();}
  }
 },1200);
}
let decisionLog=null;
let decisionLoading=null;
const decisionStub={
 consent(){try{return localStorage.getItem('ua-v2-coach-consent')==='1';}catch{return false;}},
 get queued(){return decisionLog?.queued||0;},
 get uploaded(){return decisionLog?.uploaded||0;},
 get lastError(){return decisionLog?.lastError||'';},
 setConsent(enabled){
  try{
   if(enabled)localStorage.setItem('ua-v2-coach-consent','1');
   else localStorage.removeItem('ua-v2-coach-consent');
  }catch{/* A private browser can still play without storing the choice. */}
  decisionLog?.setConsent(enabled);
 },
 arm(room,choice){return decisionLog?decisionLog.arm(room,choice):false;},
 cancel(){decisionLog?.cancel();},
 settle(room){return decisionLog?decisionLog.settle(room):undefined;},
 result(room,endReason,extra){return decisionLog?decisionLog.result(room,endReason,extra):undefined;},
 prepare(room){return decisionLog?decisionLog.prepare(room):Promise.resolve();},
 start(){decisionLog?.start();},
 flush(){return decisionLog?decisionLog.flush():Promise.resolve();}
};
function loadDecisions(){
 if(decisionLog)return Promise.resolve(decisionLog);
 if(decisionLoading)return decisionLoading;
 try{
  decisionLoading=import('./universal-v2/coach-online.mjs').then(mod=>{
   decisionLog=mod.createOnlineCollector({
    storage:localStorage,
    deckById(id){return app.decks.find(deck=>deck.id===id)||null;},
    onChange(){
     const node=document.querySelector('[data-coach-status]');
     if(!node||!decisionLog)return;
     node.textContent=decisionStatus();
     node.dataset.coachConsent=decisionLog.consent()?'1':'0';
     node.dataset.coachQueued=String(decisionLog.queued||0);
    }
   });
   return decisionLog;
  }).catch(()=>null);
 }catch{decisionLoading=Promise.resolve(null);}
 return decisionLoading;
}
function decisions(){
 void loadDecisions();
 return decisionLog||decisionStub;
}
function decisionStatus(){
 const log=decisions();
 if(!log.consent())return '未記錄';
 if(log.lastError)return '未送出';
 if(log.queued)return '排隊 '+log.queued;
 return '已傳 '+log.uploaded;
}
function consentControl(){
 const log=decisions();
 const input=el('input',{type:'checkbox','aria-label':'提供對戰紀錄改善 AI'});
 input.checked=log.consent();
 input.addEventListener('change',()=>{
  log.setConsent(input.checked);
  const node=document.querySelector('[data-coach-status]');
  if(node){node.textContent=decisionStatus();node.dataset.coachConsent=input.checked?'1':'0';}
 });
 return el('label',{class:'coach-consent',title:'提供對戰紀錄改善 AI。預設關閉。只記錄你自己的決策。'},
  input,'提供對戰紀錄改善 AI',
  el('span',{class:'coach-status','data-coach-status':'1',text:decisionStatus()}));
}
const roundKey=room=>room.code+':'+(room.round||1);
function applyRoom(next,{label=true}={}){
 const previous=app.room;
 if(previous?.code===next.code&&next.revision<previous.revision)return;
 const newRound=previous?.code===next.code&&(previous.round||1)!==(next.round||1);
 const finished=next?.status==='finished'&&(previous?.status!=='finished'||newRound)&&app.recordedCode!==roundKey(next);
 if(newRound){app.zone=null;app.pick=null;app.inspectPick=null;app.inspectionPaused=false;facedownUid='';facedownSignature='';battleUi?.closeOnlineCard?.();}
 const same=previous&&next.revision===previous.revision&&next.status===previous.status&&!app.busy;
 if(app.room&&next?.revision!==app.room.revision){app.pick=null;app.inspectPick=null;app.inspectionPaused=false;
  app.lifeRaidActivated=false;app.lifeRaidBoard=false;}
 void decisions().settle(next);
 app.room=next;app.busy=false;
 // A lobby/waiting-room success message must not remain above an active match.
 if(next?.status==='playing'&&previous?.status!=='playing')app.notice='';
 if(finished){
  noteOnlineResult(next);
  if(label){
   const winner=next.winner?.seat;
   if(winner===0||winner===1)
    void decisions().result(next,'finished',{completed:true,winner});
   else void decisions().result(next,'incomplete',{completed:false,winner:null});
  }
 }
 if(next?.status==='playing')void decisions().prepare(next);
 if(!same)render();
}
function noteOnlineResult(room){
 const deckId=room?.you?.deckId;
 if(typeof deckId!=='string'||!deckId)return;
 if(room.winner?.seat!==0&&room.winner?.seat!==1)return;
 app.recordedCode=roundKey(room);
 const win=room.winner.seat===room.seat;
 import('./deck-records.mjs').then(mod=>{
  mod.recordDeckResult(localStorage,{deckId,channel:'online',win,opponent:room.opponent?.username||'對手',at:new Date().toISOString()});
 }).catch(()=>{});
}
function total(deck){return Object.values(deck.counts||{}).reduce((sum,n)=>sum+Number(n||0),0);}
function readJson(key){try{return JSON.parse(localStorage.getItem(key)||'null');}catch{return null;}}
function notices(){
 return el('div',{},
  app.error?el('div',{class:'banner error',role:'alert',text:app.error}):null,
  app.notice?el('div',{class:'banner ok',role:'status',text:app.notice}):null);
}
function arenaHeader(){
 return el('header',{class:'ua-site-header','aria-label':'UNION ARENA 主要導覽'},
  el('a',{class:'ua-header-brand',href:'/online.html','aria-label':'UNION ARENA V2 首頁'},
   el('span',{class:'ua-header-overline',text:'TRADING CARD GAME'}),
   el('span',{class:'ua-header-logo'},
    el('strong',{text:'UNION ARENA'}),el('em',{text:'V2'}))),
  el('nav',{class:'ua-header-nav','aria-label':'主要功能'},
   el('a',{href:'/online.html','aria-current':'page',text:'首頁'}),
   el('a',{href:'/universal-v2-preview.html',text:'對戰'}),
   el('a',{href:'/index.html',text:'牌組'}),
   el('a',{href:'/index.html#cards',text:'卡牌一覽'}),
   el('a',{href:'/index.html#records',text:'排行榜'}),
   el('a',{href:'/index.html#rules',text:'規則／FAQ'}),
   el('a',{href:'/coach.html',text:'教 AI'})),
  app.user?el('div',{class:'ua-header-account'},
   el('span',{class:'ua-header-username',title:app.user.username,text:app.user.username}),
   el('button',{class:'ua-header-logout',type:'button',text:'登出',onClick:logout})):null);
}
function shell(...body){
 return el('div',{class:'arena-app'},arenaHeader(),notices(),...body);
}
function authView(){
 const register=app.mode==='register';
 return el('div',{class:'arena-login'},
  el('div',{class:'arena-login-bg','aria-hidden':'true'}),
  el('section',{class:'arena-login-card'},
   el('div',{class:'arena-wordmark'},el('small',{text:'TRADING CARD GAME'}),el('strong',{text:'UNION ARENA'}),el('em',{text:'ユニオンアリーナ'})),
   notices(),
   el('form',{id:'auth-form',class:'arena-login-form',onSubmit:submitAuth},
    el('h1',{text:register?'註冊新帳號':'歡迎回到競技場'}),
    el('p',{class:'arena-login-sub',text:register?'建立帳號後，牌組存在這個帳號。':'登入您的帳號，開始對戰'}),
    el('label',{class:'arena-field'},'帳號',el('input',{name:'username',value:app.draftUser,required:'',minlength:'2',maxlength:'16',autocomplete:'username',placeholder:'帳號',onInput:event=>{app.draftUser=event.target.value;}})),
    el('label',{class:'arena-field'},'密碼',
     el('span',{class:'arena-pass'},
      el('input',{name:'password',value:app.draftPass,type:app.showPassword?'text':'password',required:'',minlength:'8',maxlength:'72',autocomplete:register?'new-password':'current-password',placeholder:'密碼',onInput:event=>{app.draftPass=event.target.value;}}),
      el('button',{type:'button',class:'arena-eye',text:app.showPassword?'隱藏':'顯示','aria-pressed':String(app.showPassword),onClick:event=>{captureAuthDraft(event.currentTarget.form);app.showPassword=!app.showPassword;render();}}))),
    el('div',{class:'arena-login-row'},
     el('label',{class:'arena-check'},el('input',{type:'checkbox',name:'remember',checked:app.remember!==false,onChange:event=>{app.remember=event.target.checked;}}),'保持登入狀態'),
     register?null:el('button',{type:'button',class:'arena-text-button',text:'忘記密碼？',onClick:event=>{captureAuthDraft(event.currentTarget.form);app.notice='這個站只保存密碼雜湊，沒有寄信重設。忘記密碼就無法登回原帳號，可以註冊新帳號。';render();}})),
    el('button',{class:'arena-login-submit',type:'submit',text:register?'註冊並登入':'登入 →',disabled:app.busy}),
    el('p',{class:'arena-or',text:'或'}),
    el('button',{type:'button',class:'arena-login-alt',text:register?'已有帳號':'註冊新帳號',onClick:event=>{captureAuthDraft(event.currentTarget.form);app.mode=register?'login':'register';app.error='';render();}}))));
}
let coverCatalogue=null;
function loadCovers(){
 if(loadCovers.started||coverCatalogue)return;
 loadCovers.started=true;
 // Loaded only after login. The account script itself stays a classic script so
 // the login screen can boot even when the card catalogue is unavailable.
 try{
  Promise.all([import('./title-registry.mjs?v=20261205upd11'),import('./deck-gallery.mjs')]).then(([titles,gallery])=>{
   coverCatalogue={titles:titles.TITLES,summarize:gallery.summarizeDeck};
   if(app.user)render();
  }).catch(()=>{});
 }catch{/* catalogue is optional for the account list */}
}
function deckWhen(iso,publish){
 const missing=publish?'尚未記錄發布時間':'尚未記錄更新時間';
 const time=Date.parse(iso||'');
 if(!Number.isFinite(time))return missing;
 const elapsed=Math.max(0,Date.now()-time),verb=publish?'發布':'更新',day=86400000;
 if(elapsed<60000)return '剛剛'+verb;
 if(elapsed<3600000)return Math.floor(elapsed/60000)+' 分鐘前'+verb;
 if(elapsed<day)return Math.floor(elapsed/3600000)+' 小時前'+verb;
 return Math.floor(elapsed/day)+' 天前'+verb;
}
function readShareSet(){
 try{
  const raw=JSON.parse(localStorage.getItem('ua-v2-deck-shared-ids-v1')||'[]');
  return new Set(Array.isArray(raw)?raw.filter(id=>typeof id==='string'&&id):[]);
 }catch{return new Set();}
}
function deckCoverSrc(deck){
 if(!coverCatalogue)return 'assets/mark.svg';
 const cards=coverCatalogue.titles.find(item=>item.id===deck.title)?.cards||[];
 const cover=coverCatalogue.summarize(cards,deck.counts).cover;
 return cover?.onlineImage||cover?.image||'assets/mark.svg';
}
function publicDeckCard(deck){
 const art=el('img',{src:deckCoverSrc(deck),alt:deck.name||'公開牌組',loading:'lazy',decoding:'async'});
 art.addEventListener('error',()=>{art.src='assets/mark.svg';});
 const owner=String(deck.owner||'玩家');
 return el('article',{class:'deck-visual'},
  el('button',{type:'button',class:'dkg-card','aria-label':'查看公開牌組 '+(deck.name||''),
   onClick:()=>window.location.assign('/index.html?sharedDeck='+encodeURIComponent(deck.id))},
   el('span',{class:'dkg-card-art'},art),
   el('span',{class:'dkg-card-copy'},
    el('strong',{text:deck.name||'未命名牌組'}),
    el('small',{text:deckWhen(deck.updatedAt,true)}),
    el('small',{text:owner+' 公開 · '+(deck.titleLabel||deck.title)+' · '+total(deck)+' 張'}))));
}
function deckList(){
 loadCovers();
 const sharedIds=readShareSet();
 const ownShared=app.decks.filter(deck=>deck.shared===true||sharedIds.has(deck.id));
 const rows=app.deckTab==='shared'?ownShared:app.decks;
 const box=el('div',{class:'dkg dkg-account'});
 box.append(el('div',{class:'dkg-tabs',role:'tablist','aria-label':'我的牌組與分享列表'},
  el('button',{type:'button',role:'tab',class:app.deckTab==='mine'?'active':'','aria-selected':String(app.deckTab==='mine'),text:'我的牌組',onClick:()=>{app.deckTab='mine';render();}}),
  el('button',{type:'button',role:'tab',class:app.deckTab==='shared'?'active':'','aria-selected':String(app.deckTab==='shared'),text:'分享列表',onClick:()=>{app.deckTab='shared';render();}})));
 if(app.deckTab==='shared'){
  const published=(Array.isArray(app.publicDecks)?app.publicDecks:[]).filter(deck=>deck&&typeof deck.id==='string'&&/^d[a-f0-9]{16}$/.test(deck.id));
  box.append(el('h2',{text:'大家的公開牌組'}));
  if(!published.length)box.append(el('div',{class:'dkg-empty',text:'還沒有玩家公開牌組。在牌組頁把帳號牌組設成公開後，其他登入的玩家會在這裡看到。'}));
  for(const deck of published)box.append(publicDeckCard(deck));
  box.append(el('h2',{text:'我公開的帳號牌組'}));
 }
 if(!rows.length)box.append(el('div',{class:'dkg-empty',text:app.deckTab==='shared'?'帳號裡還沒有設成公開的牌組。':'這個帳號還沒有牌組。可以從本機組卡紀錄匯入，或貼上牌表。'}));
 for(const deck of rows){
  const when=deckWhen(deck.updatedAt,app.deckTab==='shared');
  const art=el('img',{src:deckCoverSrc(deck),alt:deck.name||'牌組封面',loading:'lazy',decoding:'async'});
  art.addEventListener('error',()=>{art.src='assets/mark.svg';});
  const open=el('button',{type:'button',class:'dkg-card',disabled:app.busy,'aria-label':'查看牌組 '+(deck.name||''),onClick:()=>viewAccountDeck(deck)},
   el('span',{class:'dkg-card-art'},art),
   el('span',{class:'dkg-card-copy'},
    el('strong',{text:deck.name}),
    el('small',{text:when}),
    el('small',{text:(deck.titleLabel||deck.title)+' · '+total(deck)+' 張'+(deck.playable?'':' · '+((deck.issues||[])[0]||'還不能對戰'))})));
  box.append(el('article',{class:'deck-visual'},
   open,
   el('div',{class:'row'},
    el('span',{class:'tag'+(deck.playable?' ready':''),text:deck.playable?'可對戰':'僅保存'}),
    el('button',{type:'button',class:'primary',text:'圖片編輯',disabled:app.busy,onClick:()=>editAccountDeck(deck)}),
    el('button',{type:'button',text:'刪除',disabled:app.busy,onClick:()=>removeDeck(deck)}))));
 }
 return box;
}
// Only transiently transfer the logged-in user's own deck to the visual editor.
// No credentials or hidden match information are serialized.
function openAccountDeck(deck,intent){
 if(!app.user||!deck||typeof deck.title!=='string'||!deck.counts)return;
 try{
  sessionStorage.setItem('ua-account-visual-editor-v1',JSON.stringify({
   title:deck.title,name:deck.name,counts:deck.counts,
   remoteId:deck.id,localId:deck.localId||null,coverId:deck.coverId||null,intent
  }));
  window.location.assign('/index.html');
 }catch(error){
  app.error='無法開啟圖片式組卡：'+(error?.message||'瀏覽器儲存不可用');
  render();
 }
}
function editAccountDeck(deck){openAccountDeck(deck,'edit');}
function viewAccountDeck(deck){openAccountDeck(deck,'detail');}
function deckSelect(){
 const playable=app.decks.filter(deck=>deck.playable);
 if(!playable.length)return el('select',{name:'deckId'},el('option',{value:'',text:'還沒有可對戰的牌組'}));
 return el('select',{name:'deckId',required:''},...playable.map(deck=>el('option',{value:deck.id,text:deck.name+' · '+(deck.titleLabel||deck.title)})));
}
function recentBattleList(){
 const box=el('div',{class:'arena-recent'});
 let rows=[];
 try{
  const raw=JSON.parse(localStorage.getItem('ua-deck-records-v1')||'{}');
  for(const [deckId,record] of Object.entries(raw||{})){
   for(const item of record?.recent||[])rows.push({deckId,...item});
  }
 }catch{rows=[];}
 rows.sort((a,b)=>String(b.at||'').localeCompare(String(a.at||'')));
 rows=rows.slice(0,6);
 if(!rows.length)return el('p',{class:'muted',text:'尚無戰績'});
 for(const row of rows){
  const deck=app.decks.find(item=>item.id===row.deckId);
  box.append(el('p',{},(row.result==='win'?'勝':'敗')+' · '+(row.channel==='online'?'線上對戰':'電腦對戰')+' · '+(deck?.name||row.deckId)));
 }
 return box;
}
function openRoomList(){
 const rooms=Array.isArray(app.openRooms)?app.openRooms:[];
 if(!rooms.length)return null;
 return el('div',{class:'open-rooms'},
  el('h3',{text:'還沒結束的房間'}),
  el('p',{class:'muted',text:'等待加入的房間會在建立新房間時自動關閉。正在對戰的房間可以進入，或離開後再建立。'}),
  ...rooms.map(room=>el('div',{class:'room-row'},
   el('span',{class:'room-code',text:room.code}),
   el('span',{text:(room.status==='playing'?'對戰中':'等待加入')+(room.role==='guest'?' · 你是訪客':'')}),
   el('button',{type:'button',text:'進入',disabled:app.busy,onClick:()=>enterListed(room.code)}),
   room.status==='playing'
    ?el('button',{type:'button',text:'離開',disabled:app.busy,onClick:()=>leaveListed(room)})
    :room.role==='host'
     ?el('button',{type:'button',text:'取消',disabled:app.busy,onClick:()=>leaveListed(room)})
     :null)));
}
function homeView(){
 const playable=app.decks.some(deck=>deck.playable);
 const live=(app.openRooms||[]).filter(room=>room.status==='playing').length;
 const createLabel=app.busy?'建立中…':live>=3?'關閉最舊的對戰並建立':'建立房間';
 return shell(el('main',{class:'arena-lobby'},
  el('header',{class:'arena-battle-heading'},
   el('span',{class:'arena-battle-eyebrow',text:'UNION ARENA · V2 MATCH LOBBY'}),
   el('h1',{text:'對戰大廳'}),
   el('p',{class:'muted',text:'選擇對戰方式，使用你的 V2 牌組展開對決。'})),
  el('section',{class:'panel'},
   el('h2',{text:'提供對戰紀錄改善 AI'}),
   consentControl(),
   el('p',{class:'muted',text:'預設關閉，並記住你的選擇。開啟後，你正常打牌就會在背景累積自己的決策；關閉會立刻停止，並清掉還沒上傳的佇列。線上對戰只收集已同意的你，不取得對手的隱藏手牌、未知牌序或未公開生命。不收集姓名、密碼或聊天內容。單人對戰要先到教 AI 頁按「用這些紀錄學習」，再選「學習」難度。'}),
   el('a',{href:'/coach.html',text:'查看、匯出或刪除我的紀錄'})),
  el('div',{class:'arena-entries arena-battle-modes'},
   el('a',{class:'arena-entry arena-entry-solo',href:'/universal-v2-preview.html'},el('span',{class:'arena-mode-icon',text:'⚔'}),el('strong',{text:'電腦對戰'}),el('span',{text:'選擇雙方牌組與 AI 難度，開始 V2 單人對戰。'}),el('span',{class:'arena-mode-cta',text:'設定電腦對戰 →'})),
   el('a',{class:'arena-entry arena-entry-online',href:'#online-match'},el('span',{class:'arena-mode-icon',text:'◎'}),el('strong',{text:'線上對戰'}),el('span',{text:'建立房間或輸入代碼，與其他玩家對戰。'}),el('span',{class:'arena-mode-cta',text:'前往線上房間 ↓'})),
   el('a',{class:'arena-entry arena-entry-deck',href:'/index.html'},el('span',{class:'arena-mode-icon',text:'▣'}),el('strong',{text:'牌組構築'}),el('span',{text:'圖片式牌組構築：搜尋卡牌、調整張數並保存牌組。'}),el('span',{class:'arena-mode-cta',text:'管理我的牌組 →'}))),
  el('section',{class:'panel'},
   el('h2',{text:'我的牌組'}),
   el('p',{class:'muted',text:'帳號牌組預設只有自己看得到。設成公開後，其他登入玩家會在分享列表看到。點選自己的牌組會先打開詳情；圖片編輯才會改牌。'}),
   el('div',{class:'row'},
    el('a',{class:'primary linkish',href:'/index.html',text:'開啟組卡畫面'}),
    el('button',{type:'button',text:'匯入這台瀏覽器的牌組',disabled:app.busy,onClick:importLocal})),
   deckList(),
   el('details',{},el('summary',{text:'貼上牌表保存'}),
    el('form',{class:'grid',onSubmit:savePasted},
     el('label',{},'牌組名稱',el('input',{name:'name',maxlength:'40',required:''})),
     el('label',{},'作品',el('select',{name:'title'},...TITLES.map(([id,label])=>el('option',{value:id,text:label})))),
     el('label',{},'牌表（每行「4 BLC-1-034」）',el('textarea',{name:'list',required:''})),
     el('button',{class:'primary',type:'submit',text:'保存到帳號',disabled:app.busy})))),
  el('section',{class:'panel',id:'online-match'},
   el('h2',{text:'線上房間 · 建立或加入'}),
   el('p',{class:'muted',text:'雙方各用自己的帳號和一副 50 張、已完整支援 V2 的牌組。伺服器發牌，並只把你看得到的場面傳回來。'}),
   openRoomList(),
   app.error?el('div',{id:'room-alert',class:'banner error',role:'alert',text:app.error}):null,
   el('form',{class:'grid',onSubmit:createRoom},
    el('label',{},'使用牌組',deckSelect()),
    el('label',{},'先手',el('select',{name:'first'},
     el('option',{value:'me',text:'我先手'}),el('option',{value:'opponent',text:'對方先手'}),el('option',{value:'random',text:'隨機'}))),
    el('button',{class:'primary',type:'submit',text:createLabel,disabled:app.busy||!playable})),
   el('form',{class:'grid',onSubmit:joinRoom},
    el('label',{},'房間代碼',el('input',{name:'code',maxlength:'8',autocapitalize:'characters',required:''})),
    el('label',{},'使用牌組',deckSelect()),
    el('button',{type:'submit',text:app.busy?'加入中…':'加入房間',disabled:app.busy||!playable}))),
  el('section',{class:'panel'},el('h2',{text:'最近對戰'}),recentBattleList())));
}
let artById=null,definitionsById=null;
function artIndex(){
 if(artById||!coverCatalogue)return artById;
 const index=new Map();
 const definitions=new Map();
 for(const title of coverCatalogue.titles||[]){
  for(const card of title.cards||[]){
   const src=card?.onlineImage||card?.image;
   if(typeof src!=='string'||!src)continue;
   const keys=[card.id,card.number,...(Array.isArray(card.aliases)?card.aliases:[])]
    .filter(key=>typeof key==='string').flatMap(key=>[key,key.split('/').at(-1)]);
   for(const key of keys)if(typeof key==='string'&&key&&!index.has(key)){
    index.set(key,src);definitions.set(key,card);
   }
  }
 }
 artById=index;
 definitionsById=definitions;
 return artById;
}
function cardSrc(card){
 const index=artIndex();
 return index&&card?.cardId?index.get(card.cardId)||'':'';
}
function onlineCardDefinition(cardId){artIndex();return definitionsById?.get(cardId)||{};}
function onlineFacedownLookups(root){
 const effectText=id=>{
  const printed=onlineCardDefinition(id);
  const effect=printed.effect||printed.text||printed.description||'';
  return typeof effect==='string'?effect:'';
 };
 return {
  nameOf:id=>onlineCardDefinition(id).name||'',
  imageOf:id=>cardSrc({cardId:id}),
  effectOf:effectText,
  onInspect:entry=>{
   const layer=root&&battleUi?.findKnownLayer?battleUi.findKnownLayer(root,entry.uid):null;
   openOnlineCard(layer||{uid:entry.uid,cardId:entry.cardId,name:onlineCardDefinition(entry.cardId).name||''});
  }
 };
}
function facedownHost(uid){
 if(!uid||!battleUi?.onlineBattleView||!app.room?.view)return null;
 const view=battleUi.onlineBattleView(app.room);
 for(const player of view.players||[]){
  for(const line of ['front','energy']){
   const card=(player?.[line]||[]).find(item=>item?.uid===uid);
   if(card)return card;
  }
 }
 return null;
}
function openOnlineFacedown(card){
 if(!card?.uid||!battleUi?.showOnlineFacedown)return;
 const parent=document.querySelector('.online-battle-shell')||document.body;
 const previous=facedownSignature;
 facedownUid=card.uid;
 facedownSignature=battleUi.showOnlineFacedown({el,parent,card,...onlineFacedownLookups(card),
  previous,focus:true,onClose:()=>{facedownUid='';facedownSignature='';}})||'';
 if(!facedownSignature)facedownUid='';
}
function openOnlineCard(card){
 facedownUid='';facedownSignature='';
 battleUi?.closeFacedownOverlays?.();
 battleUi?.showOnlineCard({el,card,definition:onlineCardDefinition(card.cardId),src:cardSrc(card),
  ...onlineFacedownLookups(card)});
}
function cardBox(card,opts={}){
 const click=opts.click||null;
 const extra=opts.className?' '+opts.className:'';
 if(!card){
  const emptyLabel=opts.label||'空位';
  return el(click?'button':'div',{class:'slot empty'+extra,type:click?'button':null,'aria-label':emptyLabel,onClick:click},el('span',{text:'空'}));
 }
 if(card.faceDown&&!card.cardId)return el(click?'button':'div',{class:'slot facedown'+extra,type:click?'button':null,text:'蓋牌',onClick:click});
 const bits=[card.cardId,card.bp!=null?'BP '+card.bp:'',card.ready===true?'ACTIVE':card.ready===false?'REST':''].filter(Boolean);
 const label=opts.label||[card.name||card.cardId||'卡片',...bits].join(' · ');
 const box=el(click?'button':'div',{class:'slot occupied'+(card.color?' '+card.color:'')+(card.ready===false?' rest':'')+extra,type:click?'button':null,title:label,'aria-label':label,onClick:click});
 const src=cardSrc(card);
 if(src){
  const img=el('img',{class:'art',src,alt:card.name||card.cardId||'卡片',decoding:'async',referrerpolicy:'no-referrer'});
  img.addEventListener('error',()=>{img.remove();box.classList.add('art-missing');});
  box.append(img);
 }
 box.append(el('strong',{text:card.name||card.cardId||'卡片'}),el('small',{text:bits.join(' · ')}));
 if(card.raidDepth)box.append(el('small',{class:'art-meta',text:'Raid '+card.raidDepth}));
 return box;
}
// Same entry plan as the solo battle. Copied here so the online page does
// not load the rules engine; the server remains the only place that accepts
// an action, and only by the index it already listed.
function visibleActionsForCard(legal,uid){
 return (legal||[]).filter(action=>action.uid===uid||action.baseUid===uid);
}
function moveClickPlan({selectedUid,slotUid,line,slot,legal}){
 const options=(Array.isArray(legal)?legal:[]).filter(action=>action?.type==='move'||action?.type==='step');
 const destinations=options.filter(action=>action.uid===selectedUid&&action.slot===slot&&
  (action.type==='move'?'front':'energy')===line&&
  (slotUid?action.replaceUid===slotUid:action.replaceUid===undefined));
 if(destinations.length)return {type:'destination',actions:destinations};
 if(slotUid&&options.some(action=>action.uid===slotUid))return {type:'choose-mover',uid:slotUid};
 return {type:'select'};
}
const NORMAL_BOARD_ENTRY=new Set([
 'play','chooseOutsideExactRest','chooseOutsideColorApRest','chooseOutsideTraitApRest',
 'chooseOutsideActivePair','chooseOutsideNameRest','chooseOutsideRest',
 'chooseOutsidePrintedRest','chooseOutsidePrintedActive','chooseOutsidePrinted',
 'chooseHandNamedRest','chooseHandRest','chooseHandRestCap','chooseHandGirlRest',
 'chooseMayHandRest','chooseOppFrontRest',
 'chooseRemovedEnter','chooseNamedZoneDeploy',
  'chooseOutsideUse','chooseOutsideReferenced','chooseRestReenter',
  'chooseDeployOutside','chooseOutsideExcept','chooseOutsideColorRest',
  'chooseOutsideColorTraitActive','chooseHandFreshName','chooseHandRestEntry',
  'chooseRaidBaseRest','chooseRaidBottomActive','chooseHandFrontActive','chooseDeploySelfActive'
]);
// kmr, kjn and aot2 character entry use this set too: select the physical card,
// then 突襲進場 or 普通進場 only when the print allows both.
// Ordinary entry taps the destination cell. Raid taps the base, then the
// destination cell, the same two clicks as a paid Raid.
// Do not list one execute button per destination. A REST-only print such as
// Epsilon, Beta, or a raidless yellow Zeke stays normal entry and does not
// invent Raid.
const MODE_BOARD_ENTRY=new Set([
 'choosePrintedRestRaid','chooseOutsideRestOrRaid','chooseHandRestOrRaid','chooseHandActiveOrRaid','chooseTopScript',
 'chooseNamedOutside','chooseOutsideTraitlessRest','chooseRemovedRestPair',
 'chooseOutsideOrRest','chooseSayakaReenter','kmr','kjn','aot2'
]);
function boardEntryMode(action){
 if(!action||typeof action.uid!=='string'||!action.uid)return null;
 if(!Number.isInteger(action.slot)||action.slot<0||action.slot>3)return null;
 if(action.type==='raid'){
  if(action.line!=null&&action.line!=='front'&&action.line!=='energy')return null;
  return 'raid';
 }
 if(action.line!=='front'&&action.line!=='energy')return null;
 if(action.type==='play'||NORMAL_BOARD_ENTRY.has(action.type))return 'normal';
 if(action.type==='chooseRemovedOkabeRaid'||action.type==='chooseOutsideRaid')return 'raid';
 if(action.type==='chooseTrigger'&&(action.mode==='color'||action.mode==='colorOutside'))
  return 'normal';
 // Same gate as the solo page. A RAID life action becomes a board gesture
 // only after the player chooses 突襲 and the revealed card uid is stamped on.
 if(action.type==='chooseTrigger'&&action.mode==='raid')return 'raid';
 if(!MODE_BOARD_ENTRY.has(action.type))return null;
 // Epsilon and Beta print REST entry only. mode dest is that cell.
 // Do not treat any other kjn mode as Raid.
 if(action.type==='kjn')return action.mode==='dest'?'normal':null;
 if(action.mode==='raid')return 'raid';
 if(action.mode==='enter'||action.mode==='place'||action.mode==='rest'||action.mode==='active')return 'normal';
 return null;
}
function boardEntrySelection(legal,uid){
 const mine=(Array.isArray(legal)?legal:[]).filter(action=>
  boardEntryMode(action)&&action.uid===uid);
 const normal=mine.filter(action=>boardEntryMode(action)==='normal');
 const raid=mine.filter(action=>boardEntryMode(action)==='raid');
 // Only effects explicitly presenting both entry modes require a mode button.
 // Paid hand cards choose ordinary entry by cell, or Raid by tapping a base.
 const paidRaid=raid.some(action=>action.type==='raid');
 return {normal,raid,needsMode:normal.length>0&&raid.length>0&&!paidRaid};
}
function entryDestination(action,line,slot,slotUid){
 const dest=action.line==='energy'?'energy':'front';
 if(dest!==line||action.slot!==slot)return false;
 if(typeof action.replaceUid==='string')return action.replaceUid===slotUid;
 if(boardEntryMode(action)==='raid'&&action.baseUid&&slotUid&&action.baseUid===slotUid)
  return true;
 if(slotUid&&action.baseUid&&action.baseUid!==slotUid)return false;
 return !slotUid;
}
function entryClickPlan({selectedUid,entryMode,raidBaseUid=null,line,slot,slotUid,legal}){
 const selection=boardEntrySelection(legal,selectedUid);
 if(!selection.normal.length&&!selection.raid.length)return {type:'idle'};
 const paidRaid=selection.raid.some(action=>action.type==='raid');
 // Standard paid play: empty legal cell = ordinary entry. Tapping a legal
 // Raid base enters the two-step base -> destination flow; no mode button.
 if(paidRaid){
  // Once a base is fixed, a second occupied card is a destination click,
  // even if that card is also a legal Raid base.
  if(raidBaseUid){
   const hits=selection.raid.filter(action=>action.baseUid===raidBaseUid&&
    entryDestination(action,line,slot,slotUid));
   return hits.length?{type:'entry',mode:'raid',actions:hits}:{type:'entry-wait',mode:'raid'};
  }
  const baseCandidate=slotUid&&selection.raid.some(action=>action.baseUid===slotUid);
  if(entryMode!=='normal'&&baseCandidate)return {type:'raid-base',baseUid:slotUid};
  // An explicitly entered Raid gesture cannot silently become ordinary play
  // by clicking another occupied cell before choosing its legitimate base.
  if(entryMode==='raid')return {type:'entry-wait',mode:'raid'};
  const hits=selection.normal.filter(action=>entryDestination(action,line,slot,slotUid));
  return hits.length?{type:'entry',mode:'normal',actions:hits}:{type:'entry-wait',mode:'normal'};
 }
 // Effect entry, including kmr and EX15BT/BLC-4-054: choose the card, then
 // 普通進場 or 突襲進場 only when both are printed. Ordinary entry taps the
 // cell. Raid uses the same base, then destination, clicks as a paid Raid.
 const mode=entryMode==='raid'&&selection.raid.length?'raid':
  entryMode==='normal'&&selection.normal.length?'normal':
  selection.needsMode?null:selection.raid.length?'raid':'normal';
 if(!mode)return {type:'entry-mode'};
 if(mode==='raid'&&selection.raid.some(action=>action.baseUid)){
  if(raidBaseUid){
   const hits=selection.raid.filter(action=>action.baseUid===raidBaseUid&&
    entryDestination(action,line,slot,slotUid));
   return hits.length?{type:'entry',mode:'raid',actions:hits}:{type:'entry-wait',mode:'raid'};
  }
  const baseCandidate=slotUid&&selection.raid.some(action=>action.baseUid===slotUid);
  if(baseCandidate)return {type:'raid-base',baseUid:slotUid};
  return {type:'entry-wait',mode:'raid'};
 }
 const hits=(mode==='raid'?selection.raid:selection.normal)
  .filter(action=>entryDestination(action,line,slot,slotUid));
 return hits.length?{type:'entry',mode,actions:hits}:{type:'entry-wait',mode};
}
// Keep these two functions identical to dist/universal-v2/life-raid-flow.mjs.
// This page stays import-free so the table test can run the file as a script.
function lifeRaidStage({raid,actions,activated=false,boarding=false}={}){
 if(raid!==true)return null;
 const list=Array.isArray(actions)?actions:[];
 const raids=list.filter(action=>action?.type==='chooseTrigger'&&action.mode==='raid'&&action.baseUid);
 const skip=list.find(action=>action?.type==='chooseTrigger'&&action.mode==='skip')||null;
 const hand=list.find(action=>action?.type==='chooseTrigger'&&action.mode==='get')||null;
 if(!raids.length&&!hand&&!skip)return null;
 if(boarding||(!skip&&!hand&&raids.length))return {phase:'board',raids,skip,hand};
 if(activated||(!skip&&(raids.length||hand)))return {phase:'mode',raids,skip,hand};
 return {phase:'activate',raids,skip,hand};
}
function withLifeRaidBoard(actions,uid){
 const list=Array.isArray(actions)?actions:[];
 if(typeof uid!=='string'||!uid)return list;
 return list.map(action=>action?.type==='chooseTrigger'&&action.mode==='raid'
  ?{...action,uid,lifeRaidSource:action}:action);
}
function checkingLifeCard(room){
 return (room?.view?.openTriggers||[]).find(card=>card?.checking&&card.owner===room.seat)||null;
}
function lifeRaidMenu(room){
 if(!room?.yourTurn||room.view?.pending?.kind!=='life-trigger'||room.view.pending.player!==room.seat)return null;
 const card=checkingLifeCard(room);
 return lifeRaidStage({raid:card?.trigger==='raid',actions:room.choices||[],
  activated:app.lifeRaidActivated===true,boarding:app.lifeRaidBoard===true});
}
function prepareLifeRaid(room){
 const menu=lifeRaidMenu(room);
 const card=checkingLifeCard(room);
 if(menu?.phase!=='board'||!card?.uid)return;
 if(app.lifeRaidBoard&&app.pick?.uid===card.uid){
  if(app.pick.entryMode!=='raid')app.pick={...app.pick,entryMode:'raid'};
  return;
 }
 app.lifeRaidBoard=true;app.lifeRaidActivated=true;
 app.pick={uid:card.uid,entryMode:'raid',raidBaseUid:null,options:null};
}
function legalChoices(){
 const room=app.room,raw=room?.choices||[];
 if(!app.lifeRaidBoard||room?.view?.pending?.kind!=='life-trigger')return raw;
 const card=checkingLifeCard(room);
 return card?.uid?withLifeRaidBoard(raw,card.uid):raw;
}
function tableReady(){
 const room=app.room;
 return !!room?.yourTurn&&!app.busy&&room.view?.phase!=='setup'&&room.status==='playing'&&
  legalChoices().some(action=>typeof action.type==='string');
}
function inlineBlock(room,legal){
 const view=room?.view;
 if(!view||view.pending?.kind!=='block'||view.pending.player!==room.seat||view.actor!==room.seat||!view.battle)return null;
 if(view.battle.owner===room.seat)return null;
 const front=view.players?.[room.seat]?.front||[];
 const actions=(legal||[]).filter(action=>action.type==='chooseBlock');
 const blockers=actions.filter(action=>typeof action.uid==='string'&&front.some(card=>card?.uid===action.uid));
 const skip=actions.find(action=>action.uid===null)||null;
 return blockers.length||skip?{blockers,skip}:null;
}
// Uma's staged deck entry already selected the physical card server-side.
// Only the exact choice indices issued for this stage are clickable on the
// board; no client-side UID stamping or additional legal action is needed.
function privateUmaPlacement(room){
 const inspection=room?.inspection;
 if(!room?.yourTurn||room.view?.pending?.kind!=='effect-uma'||
  room.view.pending.player!==room.seat||inspection?.kind!=='effect-uma')return null;
 const mode=inspection.stage==='restSlot'?'fieldSlot':
  inspection.stage==='enterSlot'?'slot':null;
 if(!mode||!inspection.placementUid)return null;
 const chosen=(inspection.cards||[]).find(card=>card.uid===inspection.placementUid);
 const choices=room.choices||[];
 if(!chosen||!choices.length||!choices.every(action=>action.type==='uma'&&
  action.mode===mode&&Number.isInteger(action.index)&&
  ['front','energy'].includes(action.line)&&Number.isInteger(action.slot)&&
  action.slot>=0&&action.slot<4))return null;
 return {card:chosen,choices};
}
function fieldPlan(engineSeat,line,index,card){
 const room=app.room;
 if(!tableReady()||engineSeat!==room.seat)return {type:'select'};
 const placement=privateUmaPlacement(room);
 if(placement){
  const actions=placement.choices.filter(action=>action.line===line&&action.slot===index&&
   (card?.uid?action.replaceUid===card.uid:action.replaceUid===undefined));
  return actions.length?{type:'entry',mode:'normal',actions}:{type:'entry-wait',mode:'normal'};
 }
 const legal=legalChoices();
 const pick=app.pick||{};
 const deploying=legal.some(action=>boardEntryMode(action));
 if(room.view?.phase==='move'&&!deploying)
  return moveClickPlan({selectedUid:pick.uid||null,slotUid:card?.uid||null,line,slot:index,legal});
 const entry=entryClickPlan({selectedUid:pick.uid||null,entryMode:pick.entryMode||null,
  raidBaseUid:pick.raidBaseUid||null,line,slot:index,slotUid:card?.uid||null,legal});
 if(entry.type!=='idle')return entry;
 if(room.view?.phase==='move')
  return moveClickPlan({selectedUid:pick.uid||null,slotUid:card?.uid||null,line,slot:index,legal});
 return {type:'select'};
}
function clickField(engineSeat,line,index,card){
 if(!tableReady())return;
 const room=app.room,legal=legalChoices(),mine=engineSeat===room.seat,pick=app.pick||{};
 if(!mine&&room.view?.phase==='attack'&&card&&pick.uid){
  const aimed=legal.filter(action=>action.type==='attack'&&action.uid===pick.uid&&action.targetUid===card.uid);
  if(aimed.length===1){sendAction(aimed[0].index);return;}
  return;
 }
 if(!mine)return;
 const blocking=inlineBlock(room,legal);
 if(blocking&&line==='front'&&card){
  const block=blocking.blockers.find(action=>action.uid===card.uid);
  if(block){sendAction(block.index);return;}
 }
 if(room.view?.phase==='attack'&&card&&!legal.some(action=>boardEntryMode(action))){
  const attacks=legal.filter(action=>action.type==='attack'&&action.uid===card.uid);
  const plain=attacks.filter(action=>!action.targetUid);
  if(plain.length===1&&attacks.length===plain.length){sendAction(plain[0].index);return;}
  if(attacks.length){app.pick={uid:card.uid,entryMode:null,options:null};app.zone=null;render();return;}
 }
 const plan=fieldPlan(engineSeat,line,index,card);
 if(plan.type==='raid-base'){
  app.pick={uid:pick.uid,entryMode:'raid',raidBaseUid:plan.baseUid,options:null};
  render();return;
 }
 if(plan.type==='choose-mover'){
  app.pick={uid:pick.uid===plan.uid?null:plan.uid,entryMode:null,options:null};render();return;
 }
 if(plan.type==='destination'||plan.type==='entry'){
  const acts=plan.actions||[];
  if(acts.length===1){sendAction(acts[0].index);return;}
  if(acts.length>1){
   const own=room.view?.players?.[room.seat];
   const bases=[...(own?.front||[]),...(own?.energy||[])];
   const options=acts.every(action=>boardEntryMode(action)==='raid'&&action.type!=='raid')?
    acts.map(action=>{
     const base=bases.find(c=>c?.uid===action.baseUid);
     return {...action,label:'突襲底座：'+(base?.name||base?.cardId||action.baseUid||'指定底座')};
    }):acts;
   app.pick={uid:pick.uid||null,entryMode:pick.entryMode||null,
    raidBaseUid:pick.raidBaseUid||null,options};render();return;
  }
 }
 if(plan.type==='entry-mode'||plan.type==='entry-wait'){
  // The selected hand card's placement must not suppress MAIN abilities
  // on another field card (including newly played 神無).
  if(card&&legal.some(a=>a.type==='activate'&&a.uid===card.uid)){
   app.pick={uid:card.uid,entryMode:null,options:null};app.zone=null;render();
  }
  return;
 }
 if(app.lifeRaidBoard)return;
 if(card){app.pick={uid:pick.uid===card.uid?null:card.uid,entryMode:null,options:null};app.zone=null;render();}
}
function clickHand(card){
 if(app.lifeRaidBoard||privateUmaPlacement(app.room))return;
 if(!tableReady()||!card?.uid)return;
 const acts=legalChoices().filter(action=>action.uid===card.uid);
 const placed=acts.some(action=>boardEntryMode(action)||['move','step'].includes(action.type));
 const plain=acts.filter(action=>action.type==='attack'&&!action.targetUid);
 if(!placed&&plain.length===1&&acts.length===1){sendAction(plain[0].index);return;}
 app.pick={uid:app.pick?.uid===card.uid?null:card.uid,entryMode:null,options:null};
 app.zone=null;
 render();
}
function clickZoneCard(card){
 if(!tableReady()||!card?.uid)return;
 if(!legalChoices().some(action=>boardEntryMode(action)&&action.uid===card.uid))return;
 app.pick={uid:card.uid,entryMode:null,options:null};
 app.zone=null;
 render();
}
function zone(title,cards,engineSeat){
 const kind=title==='能源線'?'energy':'front';
 const ready=tableReady();
 const slots=(cards||[]).map((card,index)=>{
  const mine=engineSeat===app.room?.seat;
  const plan=mine?fieldPlan(engineSeat,kind,index,card):{type:'select'};
  const blocking=mine?inlineBlock(app.room,legalChoices()):null;
  const canBlock=!!(blocking&&kind==='front'&&card&&blocking.blockers.some(action=>action.uid===card.uid));
  const selected=!!(card&&card.uid===app.pick?.uid);
  const classes=[
   plan.type==='destination'||plan.type==='entry'?'destination':'',
   plan.type==='choose-mover'?'move-source':'',
   plan.type==='raid-base'||(!!card&&!!app.pick?.raidBaseUid&&card.uid===app.pick.raidBaseUid)?'raid-base':'',
   selected?'selected':'',
   canBlock?'can-block':''
  ].filter(Boolean).join(' ');
  const clickable=ready&&(mine||(!!card&&app.room?.view?.phase==='attack'&&app.pick?.uid));
  const replacing=plan.type==='entry'&&(plan.actions||[]).length>0&&
   plan.actions.every(action=>typeof action.replaceUid==='string');
  const place=plan.type==='destination'?'移動至此':plan.type==='entry'?
   (plan.mode==='raid'?(kind==='energy'?'突襲留後線':'突襲進場'):
    replacing?'替換並移入移除區':'普通進場'):
   plan.type==='raid-base'?'選為突襲底座':canBlock?'阻擋':'';
  const spoken=[card?.name||card?.cardId||'空位',place].filter(Boolean).join('，');
  if(battleUi)return battleUi.onlineBattleCard({el,card,src:cardSrc(card),classes,
   label:spoken,index,line:kind,placement:place,
    definition:onlineCardDefinition(card?.cardId),
   attacking:!!card&&kind==='front'&&app.room.view.battle?.uid===card.uid,
   blocking:canBlock,click:clickable?()=>clickField(engineSeat,kind,index,card):null,
   inspect:card?()=>openOnlineCard(card):null,
   onFacedown:card?()=>openOnlineFacedown(card):null});
  return cardBox(card,{className:classes,click:clickable?()=>clickField(engineSeat,kind,index,card):null,label:spoken});
 });
 return el('div',{class:'online-line '+kind},
  el('div',{class:'line-label',text:title}),
  el('div',{class:'zone','data-zone':kind},...slots));
}
function statPills(player,setup){
 const pills=el('div',{class:'online-pills'},
  el('span',{text:setup?'生命尚未設置':(player.lifeCount??0)+' 生命'}),
  el('span',{text:(player.deckCount??0)+' 牌庫'}),
  el('span',{text:(player.handCount??0)+' 手牌'}),
  el('span',{text:(player.apReady??0)+'/'+(player.apTotal??0)+' AP'}),
  el('span',{text:(player.energyTotal??0)+' 能源'}));
 if(Array.isArray(player.outside)&&player.outside.length)pills.append(el('span',{text:player.outside.length+' 場外'}));
 if(Array.isArray(player.removed)&&player.removed.length)pills.append(el('span',{text:player.removed.length+' 移除區'}));
 return pills;
}
function side(name,player,packLabel,{openHand=false,setup=false,engineSeat=0}={}){
 const who=el('div',{class:'who'},el('h2',{text:name}),packLabel?el('span',{class:'muted',text:packLabel}):null);
 const head=el('header',{},who);
 if(!openHand){
  const backs=el('div',{class:'hidden-hand','aria-label':'對手手牌是隱藏的，這裡只顯示張數。'});
  const count=Math.min(10,Number(player.handCount)||0);
  for(let i=0;i<count;i++)backs.append(el('i',{'aria-hidden':'true'}));
  backs.append(el('span',{text:'對手手牌是隱藏的，這裡只顯示張數。'}));
  head.append(backs);
 }
 const block=el('section',{class:'online-side'+(openHand?' you':' opponent')},head,statPills(player,setup));
 const front=zone('前線',player.front,engineSeat),energy=zone('能源線',player.energy,engineSeat);
 // Opponent sits across the table: energy is the far row, front faces the center.
 if(openHand)block.append(front,energy,zoneTray(player));
 else block.append(energy,front);
 return block;
}
function zoneTray(player){
 const ready=tableReady();
 const legal=legalChoices();
 const row=el('div',{class:'online-zones'});
 for(const [zone,label] of [['outside','場外'],['removed','移除區']]){
  const cards=player[zone]||[];
  const playable=ready&&cards.some(card=>legal.some(action=>boardEntryMode(action)&&action.uid===card.uid)||
   app.zone!=='outside'&&!!legalRemovedMainAction(legal,card.uid));
  const chosen=cards.some(card=>card?.uid&&card.uid===app.pick?.uid);
  row.append(el('button',{type:'button',class:'zone-pile'+(playable?' playable':'')+
   (app.zone===zone?' open':'')+(chosen?' selected':''),
   text:label+' '+cards.length,'aria-label':label+' '+cards.length+' 張'+(playable?'，可選擇登場':''),
   onClick:()=>{app.zone=app.zone===zone?null:zone;render();}}));
 }
 const open=app.zone==='outside'||app.zone==='removed'?player[app.zone]||[]:null;
 const gallery=open?el('div',{class:'online-zone-gallery','aria-label':app.zone==='removed'?'移除區':'場外'}):null;
 if(gallery){
  if(!open.length)gallery.append(el('p',{class:'muted',text:'目前沒有卡片'}));
  for(const card of [...open].reverse()){
   const canPlay=ready&&legal.some(action=>boardEntryMode(action)&&action.uid===card.uid);
   const activate=legalRemovedMainAction(legal,card.uid,ready&&app.zone==='removed');
   const tile=el('div',{class:'online-zone-card'});
   tile.append(cardBox(card,{
    className:(canPlay?'playable ':'')+(card.uid===app.pick?.uid?'selected':''),
    click:canPlay?()=>clickZoneCard(card):null,
    label:(canPlay?'選擇登場：':'')+(card.name||card.cardId||'卡片')
   }));
   if(activate)tile.append(el('button',{type:'button',class:'v2-zone-activate',
    text:removedMainActionText(activate),
    'aria-label':'發動 '+(card.name||card.cardId)+' 的移除區起動主要',
    onClick:()=>{app.zone=null;sendAction(activate.index);}}));
   gallery.append(tile);
  }
 }
 return el('div',{class:'online-zone-tray'},row,gallery);
}
function ownHand(player){
 const hand=el('div',{class:'hand'});
 const ready=tableReady();
 const legal=legalChoices();
 for(const card of player.hand||[]){
  const playable=ready&&legal.some(action=>action.uid===card.uid&&
   (!!boardEntryMode(action)||['event','attack','activate','handActivate'].includes(action.type)));
  const selected=card.uid&&card.uid===app.pick?.uid;
  if(battleUi){
   hand.append(battleUi.onlineBattleCard({el,card,src:cardSrc(card),hand:true,
    definition:onlineCardDefinition(card.cardId),label:card.name||card.cardId,
    classes:(playable?'playable ':'unplayable ')+(selected?'selected':''),
    click:ready?()=>clickHand(card):null,inspect:()=>openOnlineCard(card)}));
   continue;
  }
  hand.append(cardBox(card,{
   className:(playable?'playable ':'')+(selected?'selected':''),
   click:ready?()=>clickHand(card):null
  }));
 }
 if(!(player.hand||[]).length)hand.append(el('div',{class:'slot empty',text:'沒有手牌'}));
 return el('div',{class:'online-hand'},el('div',{class:'line-label',text:'你的手牌'}),hand);
}
function playHint(room){
 prepareLifeRaid(room);
 if(!room?.yourTurn)return room?.view?.pending?.kind==='life-trigger'?'對手正在確認已公開的觸發。':'等待對手操作。';
 if(room.view?.phase==='setup')return '';
 if(privateUmaPlacement(room))return '已選好登場角色，請點自己場上亮起的格子。';
 if(room.view?.pending?.kind==='block'&&room.view.pending.player===room.seat)return '點自己可以阻擋的角色，或選擇不阻擋。';
 const menu=lifeRaidMenu(room);
 if(menu?.phase==='activate')return '要發動這個突襲觸發嗎？';
 if(menu?.phase==='mode')return '選擇突襲登場，或是加入手牌。';
 const legal=legalChoices();
 const board=legal.some(action=>boardEntryMode(action));
 const pick=app.pick||{};
 const selection=pick.uid?boardEntrySelection(legal,pick.uid):{normal:[],raid:[],needsMode:false};
 if(app.pick?.options?.length){
  const choices=app.pick.options;
  return choices.length>1&&choices.every(a=>boardEntryMode(a)==='raid'&&a.type!=='raid')&&
   new Set(choices.map(a=>a.baseUid)).size>1?
   '這個位置有多個合法突襲底座，請選一張底座。':
   '這個格子有多種登場方式，請選一個。';
 }
 if(board){
  if(!pick.uid)return '先選擇要登場的角色。手牌直接點；場外或移除區請先打開該區。';
  if(selection.needsMode&&pick.entryMode!=='normal'&&pick.entryMode!=='raid')
   return '再選擇登場方式：普通進場或突襲進場。';
  if(selection.raid.some(a=>a.type==='raid'))return pick.raidBaseUid?
   '一般突襲：已選好底座，請點合法登場位置（可點後線底座原位）。':
   pick.entryMode==='raid'?
   '已選突襲進場：先點自己的合法底座，再點要登場的格子。':
   selection.normal.length?
   '一般出牌：點合法格子普通登場；要突襲請按突襲進場或直接點底座。':
   '一般突襲：先點合法底座，再點登場位置。';
  const mode=pick.entryMode==='raid'||(!selection.needsMode&&selection.raid.length)?'raid':'normal';
  if(mode==='raid')return pick.raidBaseUid?
   '已選好底板，請點登場格子（可點底板原位）。':
   '突襲登場：先點底板，再點登場格子。';
  return '普通進場。請直接點要登場的格子。';
 }
 if(room.view?.pending&&room.view.pending.player===room.seat)return '請完成這個選擇。';
 if(room.view?.phase==='move')return app.pick?.uid?'再點另一條線上亮起的位置。':'先點要移動的角色，再點另一條線的位置。';
 if(room.view?.phase==='attack')return app.pick?.uid?'點這個角色的攻擊，或點對方前線指定目標。':'點自己可攻擊的角色。';
 return '點手牌，再點亮起的位置出牌。';
}
function entryModeButtons(room){
 const legal=room?.choices||[];
 const pick=app.pick||{};
 const selection=pick.uid?boardEntrySelection(legal,pick.uid):{needsMode:false,normal:[],raid:[]};
 // Paid Raid normally uses base-first taps. An explicit RAID button also makes
 // 5/1 Power and similar cards discoverable when ordinary entry is available.
 const paidDual=selection.normal.length>0&&selection.raid.some(a=>a.type==='raid');
 if(!room?.yourTurn||(!selection.needsMode&&!paidDual)||pick.options?.length)return [];
 if(pick.entryMode!=='normal'&&pick.entryMode!=='raid')return [
  {label:'普通進場',mode:'normal'},{label:'突襲進場',mode:'raid'}
 ];
 return [{label:pick.entryMode==='raid'?'改為普通進場':'改為突襲進場',
  mode:pick.entryMode==='raid'?'normal':'raid'}];
}
function dockChoices(room){
 const legal=room?.choices||[];
 if(!room?.yourTurn||privateUmaPlacement(room))return [];
 const menu=lifeRaidMenu(room);
 if(menu?.phase==='board')return [];
 if(menu)return legal.filter(action=>!(action.type==='chooseTrigger'&&
  (action.mode==='raid'||action.mode==='skip'||action.mode==='get')));
 if(room.view?.phase==='setup'||!legal.some(action=>action.type))return legal;
 if(app.pick?.options?.length)return app.pick.options;
 const block=inlineBlock(room,legal);
 if(block)return block.skip?[block.skip]:[];
 if(legal.some(action=>boardEntryMode(action))){
  const rest=legal.filter(action=>action.type&&action.type!=='next'&&!boardEntryMode(action)&&
   !['move','step'].includes(action.type));
  if(room.view?.pending&&room.view.pending.player===room.seat)return rest;
  if(app.pick?.uid)return rest.filter(action=>!action.uid||action.uid===app.pick.uid||
   action.baseUid===app.pick.uid);
  return rest.filter(action=>!action.uid);
 }
 if(room.view?.pending&&room.view.pending.player===room.seat)
  return legal.filter(action=>action.type&&!['next','play','move','step','attack','raid'].includes(action.type));
 if(app.pick?.uid)
  return visibleActionsForCard(legal,app.pick.uid).filter(action=>!boardEntryMode(action)&&!['move','step','next'].includes(action.type));
 return legal.filter(action=>action.type&&!action.uid&&!['next','play','move','step','attack','raid'].includes(action.type));
}
function choiceIsBoardEntry(room,index){
 const full=(room?.choices||[]).find(choice=>choice.index===index);
 return !!(full&&boardEntryMode(full));
}
function onlineInspectionGallery(room){
 const inspection=room?.yourTurn?room.inspection:null;
 if(!inspection||!Array.isArray(inspection.cards)||!inspection.cards.length)return null;
 const placement=privateUmaPlacement(room);
 if(placement){
  const card=placement.card;
  return el('button',{type:'button',class:'online-uma-placement',text:
   '已選擇：'+(card.name||card.cardId)+' · 點亮起的格子休息登場',
   onClick:()=>openOnlineCard(card)});
 }
 const legalIndices=new Set((room.choices||[]).map(action=>action.index));
 const shown=inspection.cards.map(card=>({
  ...card,
  actions:(card.actions||[]).filter(action=>Number.isInteger(action.index)&&legalIndices.has(action.index))
 }));
 const ordering=inspection.kind==='effect-uma'&&inspection.stage==='order';
 const title=ordering?'將剩餘卡依序放回牌庫底':
  inspection.direction==='bottom'?'查看牌庫底／私人檢視':
  inspection.kind?.includes('search')?'檢索：查看符合條件的卡':'查看牌頂／私人檢視';
 if(app.inspectionPaused){
  return el('div',{class:'online-inspection-return',role:'status'},
   el('span',{text:'正在查看場面與手牌 · 選牌尚未完成'}),
   el('button',{type:'button',class:'primary',text:'返回選牌',
    onClick:()=>{app.inspectionPaused=false;render();
     document.querySelector('.online-private-inspection')?.scrollIntoView({block:'nearest'});}}));
 }
 const gallery=el('section',{class:'online-private-inspection',role:'region',
  'aria-label':title},
  el('div',{class:'online-inspection-heading'},
   el('h2',{text:title}),
   el('button',{type:'button',class:'online-inspection-peek',text:'查看場面與手牌',
    onClick:()=>{app.inspectionPaused=true;render();
     if(window.matchMedia('(max-width:820px)').matches)
      document.querySelector('.online-table')?.scrollIntoView({block:'start',behavior:'smooth'});}})),
  el('p',{class:'online-inspection-hint',text:
   ordering?'以下只有你能看到。依想要的順序點選剩餘的卡，放回牌庫底；不會加入手牌或登場。':
   '以下只有你能看到。符合條件的卡可選擇；不符合條件仍顯示卡圖，但不能選擇。'}));
 const grid=el('div',{class:'online-inspection-grid',
  style:'display:grid;grid-template-columns:repeat(auto-fill,minmax(86px,100px));gap:8px;align-content:start;justify-content:start;max-height:38dvh;overflow-y:auto'});
 for(const card of shown){
  const enabled=card.actions.length>0;
  const picking=app.inspectPick===card.uid&&enabled;
  const img=el('img',{src:cardSrc(card)||'assets/mark.svg',
   alt:card.name||card.cardId,loading:'lazy',decoding:'async'});
  img.addEventListener('error',()=>{
   if(!img.src.endsWith('/assets/mark.svg'))img.src='assets/mark.svg';
  });
  const entryActions=enabled?card.actions.map(action=>
   (room.choices||[]).find(choice=>choice.index===action.index)).filter(Boolean):[];
  const entry=entryActions.some(action=>boardEntryMode(action));
  const entrySelection=entry?boardEntrySelection(entryActions,card.uid):null;
  const entryLabel=!entry?'':entrySelection.needsMode?'選擇此角色 · 再選登場方式':
   entrySelection.raid.length?'選擇此角色 · 再點底板與登場格子':'選擇此角色 · 再點登場格子';
  const choice=el('button',{type:'button',class:'online-inspection-card '+
   (enabled?'eligible':'ineligible')+(picking?' selected':''),
   disabled:!enabled,'aria-disabled':String(!enabled),
   'aria-label':(card.name||card.cardId)+(entry?'，'+entryLabel:
    enabled?'，符合條件，可選擇':'，不符合條件，無法選擇'),
   ...(enabled?{onClick:()=>{if(app.busy)return;
    if(card.actions.some(action=>choiceIsBoardEntry(room,action.index))){
     app.pick={uid:card.uid,entryMode:null,raidBaseUid:null,options:null};
     app.inspectPick=null;app.zone=null;render();
     return;
    }
    if(card.actions.length===1){sendAction(card.actions[0].index);return;}
    app.inspectPick=picking?null:card.uid;render();
   }}:{})},
   el('span',{class:'online-inspection-art',
     style:'display:block;width:100%;max-width:96px;max-height:138px;aspect-ratio:63/88;overflow:hidden'},img),
   el('strong',{text:card.name||card.cardId}),
   el('small',{text:enabled?(entry?entryLabel:card.actions.length>1?'選擇方式／位置':
    (ordering?'點選放回牌庫底':card.caption||'符合條件 · 點選此牌')):
    (card.caption||'不符合條件 · 無法選擇')}));
  grid.append(choice);
  if(picking){
   const listed=card.actions.filter(action=>!choiceIsBoardEntry(room,action.index));
   if(listed.length){
    const options=el('div',{class:'online-inspection-options',
     'aria-label':(card.name||card.cardId)+'可用操作'});
    for(const action of listed)options.append(el('button',{
     type:'button',disabled:app.busy,text:action.label,
     onClick:()=>sendAction(action.index)
    }));
    grid.append(options);
   }
  }
 }
 gallery.append(grid);
 return gallery;
}
// Unlike TOP-N inspection, outside/removed effect-entry decisions can have
// both a destination and a "take to hand" choice. Show those exact legal
// choices next to the known card art, not as anonymous text buttons.
// Online LIFE-order cards are PUBLIC after damage reveals them. Match only
// the current exact legal UID; never inspect hidden LIFE or guess from a label.
function onlineLifeOrderGallery(room){
 if(!room?.yourTurn||room.view?.pending?.kind!=='life-batch-order'||
  room.view.pending.player!==room.seat)return null;
 const available=(room.choices||[]).filter(action=>
  action.type==='chooseLifeOrder'&&Number.isInteger(action.index));
 const revealed=room.view?.publicReveals||[];
 const cards=available.flatMap(action=>{
  const open=revealed.find(item=>item?.owner===room.seat&&
   item.uid===action.uid&&typeof item.cardId==='string'&&item.cardId);
  return open?[{action,cardId:open.cardId}]:[];
 });
 if(!cards.length)return null;
 const section=el('section',{class:'online-private-inspection',
  role:'region','aria-label':'選擇公開 LIFE 的結算順序'},
  el('h2',{text:'選擇 LIFE 結算順序'}),
  el('p',{class:'online-inspection-hint',
   text:'這些 LIFE 已經公開。點選卡圖，決定先結算哪張；其他效果將繼續依合法順序處理。'}));
 const grid=el('div',{class:'online-inspection-grid',
  style:'display:grid;grid-template-columns:repeat(auto-fill,minmax(86px,100px));gap:8px;align-content:start;justify-content:start;max-height:38dvh;overflow-y:auto'});
 for(const {action,cardId} of cards){
  const img=el('img',{src:cardSrc({cardId})||'assets/mark.svg',
   alt:cardId,loading:'eager',decoding:'async'});
  img.addEventListener('error',()=>{
   if(!img.src.endsWith('/assets/mark.svg'))img.src='assets/mark.svg';
  });
  grid.append(el('button',{type:'button',
   class:'online-inspection-card eligible',
   disabled:app.busy,'aria-label':action.label,
   onClick:()=>sendAction(action.index)},
   el('span',{class:'online-inspection-art',
     style:'display:block;width:100%;max-width:96px;max-height:138px;aspect-ratio:63/88;overflow:hidden'},img),
   el('strong',{text:cardId}),
   el('small',{text:'先結算此公開 LIFE'})));
 }
 section.append(grid);
 return {node:section,handled:new Set(cards.map(x=>x.action.index))};
}
function visibleChoiceCard(room,action){
 const uid=typeof action?.uid==='string'?action.uid:
  action?.uid==null&&typeof action?.retireUid==='string'?action.retireUid:
  action?.uid==null&&typeof action?.targetUid==='string'?action.targetUid:null;
 if(!uid)return null;
 const piles=[];
 const take=(player,side,zones)=>{
  if(!player)return;
  for(const zone of zones)for(const card of player[zone]||[]){
   if(card?.uid&&card.cardId&&!card.faceDown)piles.push({card,side});
  }
 };
 take(room.view?.players?.[room.seat],room.seat,['hand','front','energy','outside','removed']);
 take(room.view?.players?.[1-room.seat],1-room.seat,['front','energy','outside','removed']);
 const hit=piles.find(item=>item.card.uid===uid);
 if(!hit)return null;
 return {uid,cardId:hit.card.cardId,name:hit.card.name||hit.card.cardId,side:hit.side};
}
// Effect targets that are already on the table, in hand, outside or removed.
// Deck looks stay on the private inspection payload. Skip/decline stays text.
function onlineVisibleChoiceGallery(room,choices){
 if(!room?.yourTurn||app.inspectionPaused||room.view?.pending?.player!==room.seat)return null;
 const gridProps={class:'online-inspection-grid',
  style:'display:grid;grid-template-columns:repeat(auto-fill,minmax(86px,100px));gap:8px;align-content:start;justify-content:start;max-height:38dvh;overflow-y:auto'};
 const visibleTile=(card,caption,props={},tag='button')=>{
  const img=el('img',{src:cardSrc({cardId:card.cardId})||'assets/mark.svg',
   alt:card.name,loading:'lazy',decoding:'async'});
  img.addEventListener('error',()=>{
   if(!img.src.endsWith('/assets/mark.svg'))img.src='assets/mark.svg';
  });
  return el(tag,{class:'online-inspection-card eligible',...props},
   el('span',{class:'online-inspection-art',
    style:'display:block;width:100%;max-width:96px;max-height:138px;aspect-ratio:63/88;overflow:hidden'},img),
   el('strong',{text:card.name}),el('small',{text:caption}));
 };
 const cardName=card=>onlineCardDefinition(card.cardId)?.name||card.name||card.cardId;
 const handPlacement=battleUi?.makeUmaHandPlacementPicker?.({el,pending:room.view.pending,
  seat:room.seat,hand:room.view.players?.[room.seat]?.hand,actions:choices,
  gridProps,optionsProps:{class:'online-inspection-options'},cardName,
  cardTile:(card,caption,onClick)=>visibleTile({...card,name:cardName(card)},caption,
   {type:'button','aria-label':cardName(card)+'，'+caption,disabled:app.busy,onClick}),
  onAction:action=>sendAction(action.index),
  canChoose:()=>!app.busy&&app.room?.yourTurn&&app.room.code===room.code&&
   app.room.revision===room.revision&&app.room.seat===room.seat});
 if(handPlacement)return {node:el('section',{class:'online-private-inspection',role:'region',
  'aria-label':'效果：選擇手牌'},el('h2',{text:'效果：選擇手牌'}),handPlacement),
  handled:new Set(choices.map(action=>action.index))};
 const groups=new Map();
 for(const action of choices||[]){
  if(!Number.isInteger(action?.index))continue;
  const card=visibleChoiceCard(room,action);
  if(!card)continue;
  if(!groups.has(card.uid))groups.set(card.uid,{card,actions:[]});
  groups.get(card.uid).actions.push(action);
 }
 if(!groups.size)return null;
 const section=el('section',{class:'online-private-inspection',role:'region',
  'aria-label':'效果：選擇對象卡圖'},
  el('h2',{text:'效果：選擇對象'}),
  el('p',{class:'online-inspection-hint',text:
   '點卡圖完成這個選擇。沒有卡圖的按鈕是放棄或結算方式。'}));
 const grid=el('div',gridProps);
 const handled=new Set();
 for(const {card,actions} of groups.values()){
  const single=actions.length===1;
  const tile=visibleTile(card,single?actions[0].label:'選擇下方效果',
   single?{type:'button','aria-label':actions[0].label,disabled:app.busy,
    onClick:()=>sendAction(actions[0].index)}:{},single?'button':'div');
  grid.append(tile);
  if(!single){
   const options=el('div',{class:'online-inspection-options','aria-label':card.name+' 的合法操作'});
   for(const action of actions)options.append(el('button',{type:'button',disabled:app.busy,
    text:action.label,onClick:()=>sendAction(action.index)}));
   grid.append(options);
  }
  for(const action of actions)handled.add(action.index);
 }
 section.append(grid);
 return {node:section,handled};
}
function effectEntryGallery(room){
 if(!room?.yourTurn||!room.view?.pending||room.inspection?.cards?.length||app.pick?.uid||app.busy)return null;
 if(room.view.pending.player!==room.seat)return null;
 const legal=room.choices||[];
 const entries=legal.filter(action=>boardEntryMode(action));
 if(!entries.length)return null;
 const choices=dockChoices(room).filter(action=>typeof action.uid==='string'&&action.uid);
 const candidateUids=[...new Set([...entries,...choices].map(action=>action.uid)
  .filter(uid=>typeof uid==='string'&&uid))];
 const own=room.view.players?.[room.seat];
 const publicPiles=(room.view.players||[]).flatMap((player,seat)=>
  ['outside','removed'].flatMap(zone=>(player?.[zone]||[])
   .map(card=>({card,seat}))));
 const mine=(own?.hand||[]).map(card=>({card,seat:room.seat}));
 const visible=[...mine,...publicPiles];
 const section=el('section',{class:'online-private-inspection',role:'region',
  'aria-label':'效果：選擇角色卡圖'},
  el('h2',{text:'效果：選擇角色'}),
  el('p',{class:'online-inspection-hint',text:
   '點卡圖選擇要登場的角色，再選合法模式及格子；若要加入手牌，按該角色下方的對應選項。'}));
 const grid=el('div',{class:'online-inspection-grid',
  style:'display:grid;grid-template-columns:repeat(auto-fill,minmax(86px,100px));gap:8px;align-content:start;justify-content:start;max-height:38dvh;overflow-y:auto'});
 const handled=new Set();
 for(const uid of candidateUids){
  const match=visible.find(({card})=>card?.uid===uid&&card.cardId&&!card.faceDown);
  const card=match?.card||null;
  const canEnter=entries.some(action=>action.uid===uid);
  const options=choices.filter(action=>action.uid===uid&&
   !boardEntryMode(action)&&Number.isInteger(action.index));
  if(!canEnter&&!options.length)continue;
  const name=card?.name||card?.cardId||'可選擇角色';
  const img=card?el('img',{src:cardSrc(card)||'assets/mark.svg',
   alt:name,loading:'lazy',decoding:'async'}):null;
  if(img)img.addEventListener('error',()=>{
   if(!img.src.endsWith('/assets/mark.svg'))img.src='assets/mark.svg';
  });
  const tile=el(canEnter?'button':'div',{class:'online-inspection-card eligible',
   ...(canEnter?{type:'button','aria-label':'選擇 '+name+' 登場',
    onClick:()=>{app.pick={uid,entryMode:null,options:null};app.zone=null;render();}}:{})},
   img?el('span',{class:'online-inspection-art',
     style:'display:block;width:100%;max-width:96px;max-height:138px;aspect-ratio:63/88;overflow:hidden'},img):null,
   el('strong',{text:name}),
   el('small',{text:canEnter?'選擇登場 · 再點位置':'選擇下方效果'}));
  grid.append(tile);
  if(options.length){
   const actions=el('div',{class:'online-inspection-options','aria-label':name+' 的合法操作'});
   for(const action of options){
    handled.add(action.index);
    actions.append(el('button',{type:'button',disabled:app.busy,
     text:action.label,onClick:()=>sendAction(action.index)}));
   }
   grid.append(actions);
  }
 }
 if(!grid.childElementCount)return null;
 section.append(grid);
 return {node:section,handled};
}
function appendLifeRaidButtons(actions,room){
 const menu=lifeRaidMenu(room);
 if(!menu)return;
 if(menu.phase==='board'){
  const raw=room.choices||[];
  if(raw.some(action=>action.type==='chooseTrigger'&&(action.mode==='skip'||action.mode==='get')))
   actions.append(el('button',{type:'button',text:'返回',disabled:app.busy,onClick:()=>{
    app.lifeRaidBoard=false;app.lifeRaidActivated=true;app.pick=null;render();
   }}));
  return;
 }
 if(menu.phase==='activate'){
  actions.append(el('button',{type:'button',class:'primary',text:'發動',disabled:app.busy,onClick:()=>{
   app.lifeRaidActivated=true;render();
  }}));
  if(menu.skip)actions.append(el('button',{type:'button',text:'不發動',disabled:app.busy,
   onClick:()=>sendAction(menu.skip.index)}));
  return;
 }
 if(menu.raids.length)actions.append(el('button',{type:'button',class:'primary',text:'突襲',disabled:app.busy,
  onClick:()=>{
   const card=checkingLifeCard(room);
   if(!card?.uid)return;
   app.lifeRaidActivated=true;app.lifeRaidBoard=true;
   app.pick={uid:card.uid,entryMode:'raid',raidBaseUid:null,options:null};
   render();
  }}));
 if(menu.hand)actions.append(el('button',{type:'button',text:'加入手牌',disabled:app.busy,
  onClick:()=>sendAction(menu.hand.index)}));
 if(menu.skip)actions.append(el('button',{type:'button',text:'返回',disabled:app.busy,onClick:()=>{
  app.lifeRaidActivated=false;render();
 }}));
}
function matchView(){
 loadCovers();
 loadBattleUi();
 const room=app.room,view=room.view,seat=room.seat;
 if(room.status==='waiting'||!view){
  return shell(el('section',{class:'panel'},
   el('h1',{text:'等待對手加入'}),
   el('p',{class:'muted',text:'把房間代碼給另一位已登入、而且有可對戰牌組的玩家。'}),
   el('div',{class:'code',text:room.code}),
   el('p',{text:'你的牌組：'+(room.you?.deckName||'')+' · '+(room.you?.titleLabel||'')}),
   el('div',{class:'row'},
    el('button',{type:'button',class:'primary',text:'複製代碼',onClick:()=>copyCode(room.code)}),
    el('button',{type:'button',text:'取消房間',disabled:app.busy,onClick:cancelRoom}))));
 }
 if(!battleUi)return shell(el('section',{class:'panel',role:'status','aria-live':'polite'},
  el('h1',{text:battleUiError?'對戰介面載入失敗':'正在載入對戰介面…'}),
  el('p',{text:battleUiError?'請重新載入對戰介面，再繼續這場對局。':'準備場地與卡片操作，請稍候。'}),
  battleUiError?el('button',{type:'button',class:'primary',text:'重新載入對戰介面',onClick:()=>{loadBattleUi(true);render();}}):null,
  el('button',{type:'button',text:'返回大廳',onClick:leaveFinished})));
 const you=view.players[seat];
 const placement=privateUmaPlacement(room);
 const actions=el('div',{class:'actions'});
 const lifeOrder=onlineLifeOrderGallery(room);
 const hint=playHint(room);
 if(view.phase==='setup')actions.append(el('p',{class:'setup-note',text:'開局可選擇保留 7 張，或整手重抽 7 張一次。先手先選，後手再選，完成後才設定生命卡。'}));
 else if(hint)actions.append(el('p',{class:'play-hint',text:hint}));
 for(const choice of entryModeButtons(room))
  actions.append(el('button',{type:'button',class:choice.mode==='raid'?'primary':'',
   text:choice.label,disabled:app.busy,onClick:()=>{
    app.pick={uid:app.pick.uid,entryMode:choice.mode,
     raidBaseUid:choice.mode==='raid'?app.pick.raidBaseUid:null,options:null};render();
   }}));
 if(room.yourTurn&&app.pick?.raidBaseUid&&!app.pick?.options?.length)
  actions.append(el('button',{type:'button',text:'重新選擇底板',disabled:app.busy,onClick:()=>{
   app.pick={...app.pick,entryMode:'raid',raidBaseUid:null,options:null};render();
  }}));
 if(room.yourTurn&&room.view?.pending&&app.pick?.uid&&
  (room.choices||[]).some(action=>boardEntryMode(action)))
  actions.append(el('button',{type:'button',text:'重新選擇角色',onClick:()=>{
   app.pick=null;render();
  }}));
 const next=room.yourTurn?(room.choices||[]).find(action=>action.type==='next'):null;
 if(next)actions.append(el('button',{type:'button',class:'primary','data-online-next':'true',text:view.phase==='attack'?'結束回合 →':'下一階段 →',disabled:app.busy,onClick:()=>sendAction(next.index)}));
 const triggers=el('div',{class:'trigger-public'});
 for(const card of view.openTriggers||[]){
  const word=card.trigger?String(card.trigger).toUpperCase():'無觸發';
  const who=card.owner===seat?'你':'對手';
  // Public trigger images belong in a small information row, not the
  // field's full-size .slot. That element has no intrinsic art cap inside
  // the online effect overlay and used to overflow the mobile dialog.
  const title=card.name||card.cardId||'公開卡片';
  const art=el('img',{class:'online-trigger-thumbnail',src:cardSrc(card)||'assets/mark.svg',
   alt:title,decoding:'async'});
  art.addEventListener('error',()=>{
   if(!art.src.endsWith('/assets/mark.svg'))art.src='assets/mark.svg';
  });
  triggers.append(el('div',{class:'online-trigger-preview','aria-label':title+' · '+word},
   el('span',{class:'online-trigger-preview-art'},art),
   el('span',{class:'online-trigger-preview-copy'},
    el('strong',{text:title}),
    el('small',{text:who+' · '+word+(card.checking?' · 確認中':'')}))));
 }
 if(view.battle){
  const who=view.battle.owner===seat?'你的':'對手的';
  const tags=[];
  if(Number.isInteger(view.battle.bp))tags.push('BP '+view.battle.bp);
  if(Number.isInteger(view.battle.damage))tags.push(view.battle.damage===2?'直傷2':'直傷'+view.battle.damage);
  if(Number.isInteger(view.battle.impact))tags.push(view.battle.impact>0?'衝擊'+view.battle.impact:'無衝擊');
  actions.append(el('p',{text:who+(view.battle.name||view.battle.cardId)+' 正在攻擊 · '+tags.join(' · ')}));
 }
 if(room.status==='finished')actions.append(el('p',{text:(room.winner?.username||'對局')+' 獲勝。'}));
 let visibleChoices=null;
 if(room.status!=='finished'&&room.yourTurn){
  appendLifeRaidButtons(actions,room);
  const shownInGallery=new Set((room.inspection?.cards||[]).flatMap(card=>
   (card.actions||[]).map(action=>action.index)));
  const effectTarget=effectEntryGallery(room);
  for(const index of effectTarget?.handled||[])shownInGallery.add(index);
  for(const index of lifeOrder?.handled||[])shownInGallery.add(index);
  const listed=(app.inspectionPaused?[]:dockChoices(room)).filter(choice=>
   choice.type!=='activate'&&choice!==next&&!shownInGallery.has(choice.index));
  visibleChoices=onlineVisibleChoiceGallery(room,listed);
  for(const index of visibleChoices?.handled||[])shownInGallery.add(index);
  const textChoices=listed.filter(choice=>!shownInGallery.has(choice.index));
  if(!textChoices.length&&!next&&!lifeOrder&&!visibleChoices&&!effectTarget&&!room.inspection)actions.append(el('p',{class:'muted',text:app.inspectionPaused?'正在查看場面與手牌，按「返回選牌」繼續。':'正在等待可以執行的操作。'}));
  for(const choice of textChoices)actions.append(el('button',{type:'button',text:choice.label,disabled:app.busy,onClick:()=>sendAction(choice.index)}));
 }
 const inspection=onlineInspectionGallery(room);
 const effectTarget=effectEntryGallery(room);
 const log=el('div',{class:'log'});
 for(const line of room.log||[]){
  const item=el('div',{class:'online-public-log-entry'},
   el('span',{text:line.text}));
  if(Array.isArray(line.cards)&&line.cards.length){
   const cards=el('div',{class:'online-public-card-gallery',
    'aria-label':'雙方可見的公開選牌與移動結果'});
   for(const card of line.cards){
    if(!card||typeof card.cardId!=='string'||![0,1].includes(card.owner))continue;
    const artwork=el('img',{src:cardSrc({cardId:card.cardId})||'assets/mark.svg',
     alt:card.name||card.cardId,loading:'lazy',decoding:'async'});
    artwork.addEventListener('error',()=>{
     if(!artwork.src.endsWith('/assets/mark.svg'))artwork.src='assets/mark.svg';
    });
    cards.append(el('figure',{class:'online-public-card-result'},
     el('span',{class:'online-inspection-art'},artwork),
     el('figcaption',{},
      el('strong',{text:card.name||card.cardId}),
      el('small',{text:(card.owner===room.seat?'你':'對手')+' · '+card.label}))));
   }
   if(cards.childElementCount)item.append(cards);
  }
  log.append(item);
 }
 // Keep the latest public result near the controls too. The full history is
 // still available below; this makes the reveal visible to the opponent.
 const lastPublic=(room.log||[]).slice(-12).reverse().find(line=>
  Array.isArray(line.cards)&&line.cards.length);
 const recent=lastPublic?el('section',{class:'panel online-public-card-recent',
  role:'status','aria-label':'最近公開的卡片'},
  el('h2',{text:'最近公開的卡片'}),
  el('p',{class:'online-inspection-hint',text:lastPublic.text}),
  el('div',{class:'online-public-card-gallery'},
   ...lastPublic.cards.filter(card=>card?.cardId&&[0,1].includes(card.owner))
    .slice(0,12).map(card=>{
     const img=el('img',{src:cardSrc({cardId:card.cardId})||'assets/mark.svg',
      alt:card.name||card.cardId,loading:'lazy',decoding:'async'});
     img.addEventListener('error',()=>{
      if(!img.src.endsWith('/assets/mark.svg'))img.src='assets/mark.svg';
     });
     return el('figure',{class:'online-public-card-result'},
      el('span',{class:'online-inspection-art',
     style:'display:block;width:100%;max-width:96px;max-height:138px;aspect-ratio:63/88;overflow:hidden'},img),
      el('figcaption',{},
       el('strong',{text:card.name||card.cardId}),
       el('small',{text:(card.owner===room.seat?'你':'對手')+' · '+card.label})));
    }))) :null;
 if(battleUi){
  for(const node of [effectTarget?.node,lifeOrder?.node,visibleChoices?.node,app.inspectionPaused&&!placement?null:inspection])
   if(node)actions.append(node);
  if(recent)log.prepend(recent);
  if((view.openTriggers||[]).length)actions.prepend(triggers);
  const placing=!!placement||!!app.pick?.uid&&legalChoices().some(action=>boardEntryMode(action));
  return battleUi.renderOnlineBattle({room,el,siteHeader:arenaHeader(),notices:notices(),
   renderLine:zone,hand:ownHand(you),actions,choices:legalChoices(),log,consent:consentControl(),
   selectedUid:app.pick?.uid,paused:app.inspectionPaused&&!placement,placing,
   publicCards:(view.openTriggers||[]).length?view.openTriggers:(lastPublic?.cards||[]).filter(card=>card?.cardId&&[0,1].includes(card.owner)),
   blocking:inlineBlock(room,legalChoices()),onAction:sendAction,
   onPause:()=>{app.inspectionPaused=true;render();},onResume:()=>{app.inspectionPaused=false;render();},
   onResign:resign,onLeave:leaveFinished,onRematch:requestRematch,rematchBusy:app.busy,onCopy:()=>copyCode(room.code),
   definition:(_side,id)=>onlineCardDefinition(id),imageSource:(_side,id)=>cardSrc({cardId:id}),
   openCard:(_side,_line,card)=>openOnlineCard(card),onSelectZone:clickZoneCard});
 }
}
function restoreOnlineFacedown(saved,focusInside,focusCard){
 if(!facedownUid||!battleUi?.showOnlineFacedown)return;
 const host=facedownHost(facedownUid);
 const parent=document.querySelector('.online-battle-shell');
 const model=host&&battleUi.facedownInspectModel?battleUi.facedownInspectModel(host):null;
 const signature=model?.count?JSON.stringify(model):'';
 if(!host||!parent||!signature){facedownUid='';facedownSignature='';return;}
 if(saved&&signature===facedownSignature){
  parent.append(saved);
  if(focusInside){
   const safe=globalThis.CSS?.escape?CSS.escape(focusCard):String(focusCard||'').replace(/["\\]/g,'');
   const opener=safe?saved.querySelector?.('[data-facedown-card="'+safe+'"]'):null;
   (opener||saved.querySelector?.('button'))?.focus?.({preventScroll:true});
  }
  return;
 }
 facedownSignature=battleUi.showOnlineFacedown({el,parent,card:host,...onlineFacedownLookups(host),
  focus:!saved,onClose:()=>{facedownUid='';facedownSignature='';}})||'';
 if(!facedownSignature)facedownUid='';
}
function render(){
 const root=document.querySelector('#app');
 const oldHandScroll=root.querySelector?.('.hand')?.scrollLeft||0;
 const savedFacedown=document.querySelector('.v2-facedown-overlay');
 const focusInside=!!savedFacedown?.contains?.(document.activeElement);
 const focusCard=focusInside?(document.activeElement.getAttribute?.('data-facedown-card')||''):'';
 if(savedFacedown)savedFacedown.remove();
 if(battleUi&&document.body){
  battleUi.closeOnlineCard();
  battleUi.setOnlineBattleMode(!!app.room?.view&&app.room.status!=='waiting');
 }
 const view=app.offline?shell(el('section',{class:'panel'},
  el('h1',{text:'帳號服務沒有啟動'}),
  el('p',{text:'這個頁面要和帳號服務放在同一個網址。本機請執行 npm start。公開使用時，把網站部署到 Cloudflare，帳號和每一場對戰會留在 Durable Objects，你的電腦不用一直開著。'}),
  el('p',{class:'muted',text:'只部署靜態檔案時，牌組仍留在這台瀏覽器，也不會有線上對戰。'}))):
  app.room?matchView():app.user?homeView():authView();
 root.replaceChildren(view);
 const hand=root.querySelector?.('.hand');if(hand)hand.scrollLeft=oldHandScroll;
 restoreOnlineFacedown(savedFacedown,focusInside,focusCard);
}
async function submitAuth(event){
 event.preventDefault();
 captureAuthDraft(event.currentTarget);
 const data=new FormData(event.currentTarget);
 app.busy=true;app.error='';render();
 try{
  const result=await api(app.mode==='register'?'/api/register':'/api/login',{method:'POST',body:{username:data.get('username'),password:data.get('password'),remember:data.get('remember')!=null}});
  app.user={username:result.username};
  app.draftUser='';app.draftPass='';
  await refreshDecks();
  await refreshOpenRooms();
  app.notice='已登入 '+result.username+'。';
 }catch(error){app.error=error.message;}
 app.busy=false;render();
}
async function logout(){
 app.busy=true;
 try{await api('/api/logout',{method:'POST'});}catch{/* The local screen still returns to the login form. */}
 stopPoll();app.user=null;app.decks=[];app.publicDecks=[];app.openRooms=[];app.room=null;app.mode='login';app.notice='';app.busy=false;
 history.replaceState(null,'','online.html');render();
}
async function refreshDecks(){
 app.decks=(await api('/api/decks')).decks;
 try{app.publicDecks=(await api('/api/shared-decks')).decks||[];}
 catch{app.publicDecks=[];}
}
async function refreshOpenRooms(){
 try{app.openRooms=(await api('/api/rooms')).rooms||[];}
 catch{app.openRooms=Array.isArray(app.openRooms)?app.openRooms:[];}
}
async function importLocal(){
 app.busy=true;app.error='';app.notice='';render();
 let count=0;
 try{
  for(const [title,key] of SAVED){
   const rows=readJson(key);
   if(!Array.isArray(rows))continue;
   for(const row of rows){
    if(!row||typeof row.name!=='string'||!row.counts)continue;
    const localId=typeof row.id==='string'&&/^[A-Za-z0-9:_-]{1,80}$/.test(row.id)?row.id:null;
    await api('/api/decks',{method:'POST',body:{title,name:row.name,counts:row.counts,localId}});
    count+=1;
   }
  }
  for(const [title,key] of DRAFTS){
   const counts=readJson(key);
   if(!counts||typeof counts!=='object'||Array.isArray(counts))continue;
   if(!Object.values(counts).some(n=>Number(n)>0))continue;
   await api('/api/decks',{method:'POST',body:{title,name:'本機草稿',counts,localId:'draft-'+title}});
   count+=1;
  }
  await refreshDecks();
  app.notice=count?'已匯入 '+count+' 筆牌組。':'這台瀏覽器沒有可匯入的牌組。';
 }catch(error){app.error=error.message;}
 app.busy=false;render();
}
function parseList(text){
 const counts={};
 for(const raw of String(text).split(/\r?\n/)){
  const line=raw.trim();
  if(!line||line.startsWith('#')||line.startsWith('//'))continue;
  let count,id,match;
  if((match=line.match(/^(\d{1,2})\s*[x×]?\s*(\S+)$/))){count=Number(match[1]);id=match[2];}
  else if((match=line.match(/^(\S+)\s*[x×:]\s*(\d{1,2})$/))){id=match[1];count=Number(match[2]);}
  else throw new Error('無法讀取這一行：'+line.slice(0,40));
  counts[id]=(counts[id]||0)+count;
 }
 return counts;
}
async function savePasted(event){
 event.preventDefault();
 const data=new FormData(event.currentTarget);
 app.busy=true;app.error='';
 try{
  await api('/api/decks',{method:'POST',body:{name:data.get('name'),title:data.get('title'),counts:parseList(data.get('list'))}});
  await refreshDecks();app.notice='已保存到帳號。';
 }catch(error){app.error=error.message;}
 app.busy=false;render();
}
async function removeDeck(deck){
 if(!confirm('刪除「'+deck.name+'」？這只會從帳號移除。'))return;
 app.busy=true;app.error='';
 try{await api('/api/decks/'+deck.id,{method:'DELETE'});await refreshDecks();app.notice='已刪除牌組。';}
 catch(error){app.error=error.message;}
 app.busy=false;render();
}
function showRoomAlert(){
 const alert=document.getElementById?.('room-alert');
 alert?.scrollIntoView?.({block:'nearest',inline:'nearest'});
}
function enterCreated(result){
 const released=Array.isArray(result?.released)?result.released:[];
 if(released.some(item=>item.how==='left'))app.notice='已離開最舊的對戰，並建立新房間 '+result.code+'。';
 else if(released.length)app.notice='已關閉還沒人加入的舊房間，並建立新房間 '+result.code+'。';
 app.room=result;
 history.replaceState(null,'','online.html#'+result.code);
 startPoll();
}
async function postRoom(deckId,first,replaceOldest){
 return api('/api/rooms',{method:'POST',body:{deckId,first,replaceOldest}});
}
async function createRoom(event){
 event.preventDefault();
 if(app.busy)return;
 const data=new FormData(event.currentTarget);
 const deckId=data.get('deckId');
 const first=data.get('first');
 const live=(app.openRooms||[]).filter(room=>room.status==='playing');
 let replaceOldest=false;
 if(live.length>=3){
  replaceOldest=confirm('你有 '+live.length+' 場還沒結束的對戰。建立新房間會先離開最久沒有更新的一場，並視為認輸。要繼續嗎？');
  if(!replaceOldest){
   app.error='還沒建立新房間。可以先進入列出的對戰，或離開其中一場。';
   render();showRoomAlert();return;
  }
 }
 app.busy=true;app.error='';app.notice='';render();
 try{
  enterCreated(await postRoom(deckId,first,replaceOldest));
 }catch(error){
  if(error.status===429&&!replaceOldest){
   await refreshOpenRooms();
   const leave=confirm('你已經有 3 個未結束的房間。要離開最久沒有更新的一場（視為認輸），然後建立新房間嗎？');
   if(leave){
    try{enterCreated(await postRoom(deckId,first,true));}
    catch(again){app.error=again.message;}
   }else app.error='還沒建立新房間。列出的房間可以進入，或離開其中一場。';
  }else app.error=error.message;
 }
 await refreshOpenRooms();
 app.busy=false;render();
 if(app.error)showRoomAlert();
}
async function joinRoom(event){
 event.preventDefault();
 if(app.busy)return;
 const data=new FormData(event.currentTarget);
 const code=String(data.get('code')||'').trim().toUpperCase();
 if(!ROOM.test(code)){app.error='房間代碼是 8 個英數。';render();showRoomAlert();return;}
 app.busy=true;app.error='';render();
 try{
  app.room=await api('/api/rooms/'+code+'/join',{method:'POST',body:{deckId:data.get('deckId')}});
  app.notice='';
  history.replaceState(null,'','online.html#'+code);
  startPoll();
 }catch(error){app.error=error.message;}
 app.busy=false;render();
 if(app.error)showRoomAlert();
}
async function enterListed(code){
 if(app.busy)return;
 app.busy=true;app.error='';render();
 try{
  app.room=await api('/api/rooms/'+code);
  app.notice='';
  history.replaceState(null,'','online.html#'+code);
  startPoll();
 }catch(error){app.error=error.message;}
 app.busy=false;render();
 if(app.error)showRoomAlert();
}
async function leaveListed(room){
 if(app.busy)return;
 if(room.status==='playing'&&!confirm('離開房間 '+room.code+'？這會被視為認輸。'))return;
 app.busy=true;app.error='';render();
 try{
  await api('/api/rooms/'+room.code+'/'+(room.status==='playing'?'resign':'cancel'),{method:'POST'});
  app.notice=room.status==='playing'?'已離開對戰 '+room.code+'。':'已取消房間 '+room.code+'。';
  await refreshOpenRooms();
 }catch(error){app.error=error.message;}
 app.busy=false;render();
 if(app.error)showRoomAlert();
}
async function copyCode(code){
 try{await navigator.clipboard.writeText(code);app.notice='';}
 catch{app.notice='房間代碼：'+code;}
 render();
}
async function cancelRoom(){
 if(!app.room)return;
 app.busy=true;
 try{await api('/api/rooms/'+app.room.code+'/cancel',{method:'POST'});app.room=null;app.notice='已取消房間。';stopPoll();history.replaceState(null,'','online.html');await refreshOpenRooms();}
 catch(error){app.error=error.message;}
 app.busy=false;render();
}
async function sendAction(index){
 if(!app.room||app.busy)return;
 const snapshot=app.room;
 const choice=(snapshot.choices||[]).find(item=>item.index===index);
 if(!choice)return;
 // The server remains authoritative; confirm only a reducer-approved
 // replacement and never send a stale action after an awaited UI operation.
 if(typeof choice.replaceUid==='string'){
  const line=choice.line==='energy'?'energy':'front';
  const displaced=snapshot.view?.players?.[snapshot.seat]?.[line]?.[choice.slot];
  if(displaced?.uid!==choice.replaceUid){
   app.error='格子內容已改變，請重新選擇登場位置。';render();return;
  }
  const name=displaced.name||displaced.cardId||'原角色';
  if(!window.confirm('確認擠位？\n將取代 '+name+' 所在的'+
   (line==='front'?'前線':'能源線')+'格子，原角色及底牌會依規則處理。\n取消可保留目前選好的突襲底板。'))return;
 }
 await loadDecisions();
 if(!app.room||app.room.code!==snapshot.code||
  app.room.revision!==snapshot.revision||!app.room.yourTurn||app.busy||
  !(app.room.choices||[]).some(item=>item.index===index&&item.uid===choice.uid&&
   item.replaceUid===choice.replaceUid&&item.baseUid===choice.baseUid&&
   item.slot===choice.slot&&item.line===choice.line)){
  app.error='對局操作已更新，請重新選擇。';render();return;
 }
 decisions().arm(app.room,choice);
 app.busy=true;app.error='';render();
 try{applyRoom(await api('/api/rooms/'+app.room.code+'/actions',{method:'POST',body:{index,round:snapshot.round||1}}));}
 catch(error){
  if(error.status)decisions().cancel();
  app.error=error.message;app.busy=false;render();
 }
}
async function resign(){
 if(!app.room||!confirm('確定認輸？'))return;
 app.busy=true;
 const room=app.room;
 try{
  const next=await api('/api/rooms/'+room.code+'/resign',{method:'POST',body:{round:room.round||1}});
  applyRoom(next,{label:false});
  const winner=next.winner?.seat;
  if(winner===0||winner===1)
   void decisions().result(room,'conceded',{completed:false,winner});
 }catch(error){app.error=error.message;app.busy=false;render();}
}
async function requestRematch(){
 const room=app.room;
 if(!room||room.status!=='finished'||app.busy)return;
 app.busy=true;app.error='';render();
 try{const next=await api('/api/rooms/'+room.code+'/actions',{method:'POST',body:{kind:'rematch',round:room.round||1,ready:!room.rematch?.you}});
  if(app.room?.code===room.code)applyRoom(next);else app.busy=false;
 }catch(error){app.error=error.message;app.busy=false;render();}
}
async function leaveFinished(){
 if(app.busy)return;
 if(app.room?.status==='finished'&&app.room.rematch?.you){
  await requestRematch();
  if(app.room?.status==='finished'&&app.room.rematch?.you)return;
 }
 const ongoing=app.room?.status==='playing';
 stopPoll();app.room=null;app.pick=null;app.inspectionPaused=false;
 app.notice=ongoing?'已返回大廳；對局仍保留，可從未結束房間重新進入。':'已離開對局。';
 history.replaceState(null,'','online.html');render();
 refreshOpenRooms().then(()=>{if(!app.room)render();});
}
async function boot(){
 try{
  const health=await api('/api/health');
  const build=typeof onlineClientBuild==='string'?onlineClientBuild:health.uiVersion;
  if(typeof onlineClientBuild==='string'&&build!==health.uiVersion){window.location.reload();return;}
  if(typeof onlineReleaseMarker==='function')onlineReleaseMarker(build);
  if(typeof onlineReleaseWatcher==='function')onlineReleaseWatcher({version:build});
 }
 catch{app.offline=true;render();return;}
 try{
  app.user=await api('/api/me');
  await refreshDecks();
  await refreshOpenRooms();
  const code=location.hash.slice(1);
  if(ROOM.test(code)){
   try{app.room=await api('/api/rooms/'+code);startPoll();}catch{/* An old code just opens the lobby. */}
  }
 }catch(error){if(error.status!==401)app.error=error.message;}
 render();
 await loadDecisions();
 if(app.room)await decisions().prepare(app.room);
 decisions().start();
}
if(typeof window?.addEventListener==='function')window.addEventListener('pagehide',()=>{
 const room=app.room;
 if(!room||room.status!=='playing'||!decisions().consent())return;
 void decisions().result(room,'interrupted',{completed:false,winner:null,holdMs:4000});
});
boot();
