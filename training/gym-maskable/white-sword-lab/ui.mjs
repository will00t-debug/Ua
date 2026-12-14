import {reference} from './reference.mjs';
import {showReview,currentCase} from './review.mjs';
import {Duel,pack} from './duel.mjs';
import {tips,short,number,tag,line,phases,triggers,prompt,describe,publicLog,viewedCards} from './labels.mjs';
const $=id=>document.getElementById(id);
const esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const modes=['retrain-1','continue-2'];
const v2='official-v2';
const version=m=>m===v2?'白劍 v2':m===modes[1]?'續訓版':'起始版';
const rand=()=>crypto.getRandomValues(new Uint32Array(1))[0]||1;
const choiceReason={final:'保留最後一張生命',pressure:'前線有機會打完剩餘生命','block-now':'降低這次致命傷害的風險','block-later':'考慮後續攻擊，減少這回合的傷害'};
let cfg,g,log=[],memory=[],timer=null,paused=false,highlight='',group='',advice=null,locked=false,ms=0;
const waiting=()=>g.actor!==null&&(cfg.mode==='watch'||g.actor===1);
const who=s=>cfg.mode==='watch'?(s===1?'上方':'下方'):s===1?'對手':'我方';
const policy=s=>s===1?cfg.bot:cfg.lower;
const reviewSide=s=>cfg.smart&&s===cfg.smartSeat;
const modelTitle=s=>version(policy(s))+(reviewSide(s)?'＋推演':'');
const suggest=(m,smart)=>m===v2?reference(g):g.suggest(m,smart);
function set(id,text){$(id).textContent=text}
function renderError(e){
  clearTimeout(timer);timer=null;paused=true;locked=true;
  $('warning').hidden=false;
  set('warning','本局暫停。'+e.message+' 可退一步或開啟新對局。');
  $('hint').disabled=true;$('auto').disabled=true;
}
function safe(fn){try{fn()}catch(e){renderError(e)}}
function side(v,p){
 const x=v.players[p],current=v.actor===p&&v.status==='playing';
 const n=who(p)+(p===1||cfg.mode==='watch'?' AI':'');
 const opening=v.pending?.kind==='opening-mulligan';
 const life=opening?'':Array.from({length:7},(_,i)=>'<i class="'+(i<x.lifeCount?'live':'')+'"></i>').join('');
 const stats=[['AP',x.apReady+'/'+x.apTotal],['能源',x.energyTotal],['手牌',x.handCount],['牌庫',x.deckCount]];
 return '<div class="side"><div class="titleline"><i class="dot '+(current?'on':'')+'"></i>'+n+'<span class="health" aria-label="生命 '+(opening?'尚未放置':x.lifeCount)+'"><b>'+(opening?'待放生命':x.lifeCount)+'</b>'+life+'</span></div><div class="stats">'+stats.map(([k,a])=>'<span>'+k+'<strong>'+a+'</strong></span>').join('')+'</div></div>';
}
function lane(v,p,zone){
 const z=zone==='energy';
 return '<div class="lane"><span>'+line(zone)+'</span><div class="tiles">'+v.players[p][zone].map((x,i)=>{
   if(!x)return '<div class="tile empty">'+(i+1)+'</div>';
   const active=x.ready?'活動':'休息',trigger=x.uid===v.battle?.uid;
   const pp=pack.cards[x.cardId],record=pp?pp.name:x.cardId;
   const energy=typeof x.produces==='object'?Object.values(x.produces).reduce((a,b)=>a+b,0):x.produces||0;
   const text=z?'能源 +'+energy:(x.bp||0)+' BP';
   const cls=['tile unit',z?'eng':'',x.ready?'':'rest',trigger?'strike':'',highlight===x.uid?'mark':''].join(' ');
   return '<button class="'+cls+'" data-card="'+esc(x.uid)+'" data-id="'+esc(x.cardId)+'" title="'+esc(record)+'"><small>'+(i+1)+' · '+active+(x.raidDepth?' · 突襲':'')+'</small>'+esc(short(x.cardId))+'<span class="bp">'+text+'</span></button>';
 }).join('')+'</div></div>';
}
function handHint(){
 const rack=$('hand');
 set('handHint',rack.scrollWidth>rack.clientWidth?'左右滑動 · 點牌看效果':'點牌查看效果');
}
window.addEventListener('resize',handHint);
function hand(v){
 const list=v.players[0].hand;
 set('handTitle',(cfg.mode==='watch'?'下方手牌':'我的手牌')+' · '+list.length);
 $('hand').innerHTML=list.map((x,i)=>{
   const c=pack.cards[x.cardId],cls=c.type==='event'?'event':c.raidName?'raid':'';
   const type=cls==='event'?'事件':cls==='raid'?'突襲':'角色';
   return '<button class="hcard '+cls+(highlight===x.uid?' mark':'')+'" data-id="'+esc(x.cardId)+'" data-card="'+esc(x.uid)+'"><span><i>'+c.energy+'</i><small>'+type+'</small></span><b>'+esc(short(x.cardId))+'</b><small>'+(c.bp?c.bp+' BP':c.ap+' AP')+'</small><em>'+number(x.cardId)+'</em></button>';
 }).join('')||'<small>沒有手牌</small>';
 handHint();
}
function mark(uid,cardId){
 highlight=uid===highlight?'':uid;
 $('detail').hidden=!highlight;
 if(highlight){
   const c=pack.cards[cardId];
   set('detail',tag(cardId)+'　'+c.ap+' AP　'+(c.gen?'產能 '+c.gen+'　':'')+'觸發 '+(triggers[c.trigger]||'無')+'。'+(tips[cardId]||''));
 }
 if(g.actor===0&&cfg.mode==='human'){
   const entries=Array.from(g.legal()).filter(([,a])=>a.uid===highlight);
   group=entries.length>1?key(entries[0][1]):'';
 }
 document.querySelectorAll('[data-card]').forEach(n=>n.classList.toggle('mark',n.dataset.card===highlight));
 if(!waiting())panel();
}
function clearPick(){
  group='';highlight='';advice=null;
  $('detail').hidden=true;$('pick').hidden=true;
}
function key(a){return [a.type,a.mode||'',a.uid||'',a.baseUid||''].join('|')}
function moveList(v,priv){
 const entries=[...g.legal()].map(([id,a])=>({id,a,label:describe(v,priv,a,0),key:key(a)}));
 const panel=$('moves');panel.replaceChildren();
 const buckets=new Map();
 for(const r of entries){
   if(!buckets.has(r.key))buckets.set(r.key,[]);
   buckets.get(r.key).push(r);
 }
 if(group&&!buckets.has(group))group='';
 const add=(text,fn,cls='')=>{
   const button=document.createElement('button');button.type='button';button.className=cls;button.textContent=text;
   const seen=g.steps,match=g;
   button.addEventListener('click',()=>{if(match===g&&g.steps===seen&&!locked)safe(fn)});
   panel.append(button);
 };
 if(group)add('‹ 所有操作',()=>{group='';moveList(v,priv)},'back');
 const output=rows=>{
   const rec=advice&&rows.some(r=>r.id===advice.id),first=rows[0];
   const cls=rec?'suggest':first.a.type==='next'?'pass':'';
   const expandable=rows.length>1&&['play','move','raid','step','chooseTrigger'].includes(first.a.type);
   if(!group&&expandable){
     add(first.label.split(' → ')[0]+'（'+rows.length+' 個位置）',()=>{group=first.key;moveList(v,priv)},cls);
   }else{
     for(const r of rows){
       const same=entries.filter(x=>x.label===r.label);
       const suffix=same.length>1?'（'+(same.findIndex(x=>x.id===r.id)+1)+'）':'';
       add(r.label+suffix,()=>human(r.id),advice?.id===r.id?'suggest':r.a.type==='next'?'pass':'');
     }
   }
 };
 if(group)output(buckets.get(group));else{
   const list=[...buckets.values()];
   list.sort((a,b)=>Number(b.some(r=>r.id===advice?.id))-Number(a.some(r=>r.id===advice?.id)));
   list.forEach(output);
 }
 panel.scrollTop=0;
}
function adviceForPlayer(v,priv){
 const lines=[];
 let best;
 for(const m of (cfg.bot===v2?[...modes,v2]:modes)){
   const raw=suggest(m,false);
   if(m===cfg.bot)best=cfg.smart?suggest(m,true):raw;
   lines.push([version(m),describe(v,priv,raw.action,0)]);
 }
 if(best.changed)lines.push(['攻防推演',describe(v,priv,best.action,0)+'。'+choiceReason[best.reason]+'。']);
 advice=best;group='';
 $('pick').innerHTML=lines.map(([label,txt])=>'<div><span>'+label+'</span>'+esc(txt)+'</div>').join('');
 $('pick').hidden=false;
 moveList(v,priv);
}
function panel(){
 const done=g.actor===null, watch=cfg.mode==='watch',busy=waiting();
 const v=g.view(0);
 $('moves').replaceChildren();set('peek','');
 $('turn').className='turn'+(busy?' waiting':'');
 set('think',ms?'上次計算 '+ms+' ms':'');
 $('hint').disabled=locked||(busy&&!watch);$('auto').disabled=locked||(busy&&!watch);
 $('hint').hidden=done;$('auto').hidden=false;
 if(done){
  set('turn','對局結束');set('prompt',who(g.state.winner)+'獲勝');
  set('tip','對局共 '+g.steps+' 步。你可以換牌序，或回到上一步嘗試其他打法。');
  set('auto','再來一局');$('auto').disabled=false;return;
 }
 if(watch){
  set('turn',paused?'已暫停':'AI 對戰中');
  set('prompt',who(g.actor)+' · '+version(policy(g.actor))+'・'+(phases[v.phase]||'結算'));
  set('tip','上方為'+modelTitle(1)+'，下方為'+modelTitle(0)+'。');
  set('hint',paused?(g.steps?'繼續播放':'開始播放'):'暫停'); set('auto','前進一步'); return;
 }
 set('hint','看 AI 建議');set('auto','AI 代打一步');
 if(busy){
  set('turn','輪到對手');set('prompt',version(cfg.bot)+'正在出牌');
  set('tip','對手完成這一段操作後，會停在需要你選擇的地方。');return;
 }
 const priv=g.choice(0);
 const [heading,tip]=prompt(v);
 set('turn','輪到你了');set('prompt',heading);set('tip',tip);
 const cards=viewedCards(priv,0);
 if(cards.length)set('peek','可查看的牌　'+cards.map((c,i)=>(i+1)+'. '+tag(c.cardId)).join('、'));
 else if(v.openTriggers?.length)set('peek','觸發　'+v.openTriggers.map(c=>tag(c.cardId)).join('、'));
 moveList(v,priv);
}
function draw(){
 const v=g.view(0);
 set('round',v.turn===0?'開局調度':'第 '+v.turn+' 回合 · '+(phases[v.phase]||'結算'));
 set('modeText',cfg.mode==='watch'?'AI 對戰':'對手 '+version(cfg.bot)+(cfg.smart?'＋推演':''));
 set('foot','牌序 '+cfg.seed+'　·　'+(g.first?'上方':'下方')+'先手');
 $('field').innerHTML=side(v,1)+lane(v,1,'energy')+lane(v,1,'front')+
  '<div class="divide">'+(v.battle?'攻擊中 · '+v.battle.bp+' BP':cfg.mode==='watch'?'MODEL  /  MODEL':'WHITE  SWORD')+'</div>'+
  lane(v,0,'front')+lane(v,0,'energy')+side(v,0);
 hand(v);panel();
 $('undo').disabled=!memory.length;
 set('counter',g.steps+' 步');
 $('log').innerHTML=log.slice(-25).reverse().map(r=>'<li><span>'+who(r.p)+'</span><b>'+esc(r.text)+'</b><em>#'+r.step+'</em></li>').join('')||
 '<li class="none">第一步完成後，這裡會顯示雙方的出牌。</li>';
 $('log').scrollTop=0;
}
function push(){
 memory.push({frame:g.snapshot(),length:log.length});if(memory.length>20)memory.shift();
}
function play(id,reason){
 const p=g.actor,v=g.view(0),a=g.legal().get(id);
 const title=p===0?describe(v,g.choice(0),a,0):'';
 g.apply(id);
 const text=p?publicLog(a,['play','raid','event'].includes(a.type)?g.view(0):v):title;
 const why=reason&&choiceReason[reason]?'（'+choiceReason[reason]+'）':'';
 log.push({step:g.steps,p,text:text+why});
 clearPick();
}
function human(id){
 if(waiting()||g.actor!==0||locked)return;
 push();play(id);draw();queue();
}
function cpu(){
 if(!waiting()||locked)return;
 if(cfg.mode==='watch')push();
 const now=performance.now(),p=g.actor;
 const pick=suggest(policy(p),reviewSide(p));
 ms=Math.max(1,Math.round(performance.now()-now));
 play(pick.id,pick.changed?pick.reason:null);draw();
}
function queue(){
 clearTimeout(timer);timer=null;
 if(!waiting()||paused||locked)return;
 timer=setTimeout(()=>safe(()=>{cpu();queue()}),cfg.mode==='watch'?260:95);
}
function start(config){
 clearTimeout(timer);timer=null;
 const fresh=new Duel(config.seed,config.first);
 cfg=config;g=fresh;paused=cfg.mode==='watch';memory=[];log=[];locked=false;ms=0;
 clearPick();$('warning').hidden=true;draw();queue();
}
$('hint').onclick=()=>safe(()=>{
 if(cfg.mode==='watch'){paused=!paused;draw();queue()}
 else if(g.actor===0)adviceForPlayer(g.view(0),g.choice(0));
});
$('auto').onclick=()=>safe(()=>{
 if(g.actor===null){start({...cfg,seed:rand()});return}
 if(cfg.mode==='watch'){paused=true;clearTimeout(timer);cpu();return}
 if(g.actor===0)human((advice||suggest(cfg.bot,cfg.smart)).id);
});
$('undo').onclick=()=>safe(()=>{
 if(!memory.length)return;
 clearTimeout(timer);paused=cfg.mode==='watch';locked=false;$('warning').hidden=true;
 const {frame,length}=memory.pop();g.restore(frame);log.length=length;ms=0;clearPick();draw();queue();
});
$('same').onclick=()=>safe(()=>start({...cfg}));
function settings(){
 const watch=$('mode').value==='watch';
 $('lowerLabel').hidden=!watch;
 const upper=$('bot').value!==v2,lower=watch&&$('lower').value!==v2;
 $('smart').disabled=!upper&&!lower;
 if($('smart').disabled)$('smart').checked=false;
 if(!lower)$('smartSeat').value='1';
 else if(!upper)$('smartSeat').value='0';
 for(const o of $('smartSeat').options)o.disabled=o.value==='1'?!upper:!lower;
 $('smartLabel').hidden=!(watch&&$('smart').checked);
}
for(const id of ['mode','bot','lower','smart'])$(id).onchange=settings;
$('restart').onclick=()=>{
 $('seed').value=rand();$('first').value=cfg.first;$('bot').value=cfg.bot;$('mode').value=cfg.mode;
 $('lower').value=cfg.lower;$('smartSeat').value=cfg.smartSeat;
 $('smart').checked=cfg.smart;settings();showDialog('setup');
};
$('config').onsubmit=e=>{
 e.preventDefault();$('setup').close();
 safe(()=>start({mode:$('mode').value,first:Number($('first').value),bot:$('bot').value,lower:$('lower').value,smartSeat:Number($('smartSeat').value),seed:Number($('seed').value),smart:$('smart').checked}));
};
$('random').onclick=()=>{$('seed').value=rand()};
function showDialog(id){
 clearTimeout(timer);timer=null;
 const popup=$(id);
 popup.onclose=()=>queue();
 popup.showModal();
}
$('guide').onclick=()=>showDialog('help');
$('review').onclick=()=>{showReview();showDialog('replays')};
$('watchCase').onclick=()=>safe(()=>{
 const row=currentCase();
 $('replays').close();
 const opponent=row.opponent||row.model;
 start({mode:'watch',bot:row.seat===1?row.model:opponent,lower:row.seat===0?row.model:opponent,
   seed:row.seed,first:row.first,smart:true,smartSeat:row.seat});
 paused=false;draw();queue();
});
document.addEventListener('click',e=>{
 const btn=e.target.closest('button');if(!btn)return;
 if(btn.dataset.close)$(btn.dataset.close).close();
 if(btn.dataset.card)safe(()=>mark(btn.dataset.card,btn.dataset.id));
});
safe(()=>start({seed:80,first:0,bot:'continue-2',lower:'retrain-1',mode:'human',smart:false,smartSeat:1}));
