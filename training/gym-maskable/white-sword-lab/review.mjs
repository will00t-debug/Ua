// Off-table review. Every outcome is recovered from a completed replay.
import cases from './cases.json' with {type:'json'};
import {short,tag} from './labels.mjs';

const $=id=>document.getElementById(id);
const set=(id,text)=>{$(id).textContent=text};
function front(container,side,label){
  const heading=document.createElement('b');
  heading.textContent=label+'前線　生命 '+side.life+'　能源 '+side.energy;
  const row=document.createElement('div');
  row.className='tiles';
  for(const [slot,x] of side.front.entries()){
    const tile=document.createElement('div');
    tile.className='tile '+(!x?'empty':x.attacking?'unit strike':x.ready?'unit':'unit rest');
    if(!x)tile.textContent=slot+1;
    else{
      const status=document.createElement('small'),bp=document.createElement('span');
      status.textContent=(slot+1)+' · '+(x.attacking?'攻擊中':x.ready?'活動':'休息');
      bp.className='bp';bp.textContent=x.bp+' BP';
      tile.append(status,short(x.id),bp);
    }
    row.append(tile);
  }
  container.append(heading,row);
}

let selected=0;
export const currentCase=()=>cases[selected];
export function showReview(index=0,point=0){
 selected=index;
 const match=cases[index],d=match.decisions[point],b=d.battle;
 const examples=$('examples'),field=$('lines'),next=$('nextPoint');
 examples.replaceChildren();
 cases.forEach((row,i)=>{
   const button=document.createElement('button');
   button.textContent='案例 '+(i+1)+' · '+row.decisions.length+' 次';
   button.setAttribute('aria-pressed',String(index===i));
   button.onclick=()=>showReview(i);
   examples.append(button);
 });
 set('caseInfo','牌序 '+match.seed+' · '+(match.model==='continue-2'?'續訓版':'起始版'));
 set('caseTurn','第 '+d.turn+' 回合');
 field.replaceChildren();
 front(field,d.opponent,'對手');front(field,d.me,'我方');
 set('attackSummary',tag(b.id)+' 攻擊，'+b.bp+' BP，傷害 '+b.damage+'，衝擊 '+b.impact+'。');
 set('pass',d.before);set('guard',d.after);
 $('explain').hidden=true;next.hidden=true;
 for(const id of ['pass','guard'])$(id).setAttribute('aria-pressed','false');
 function reveal(block){
   const more=point+1<match.decisions.length;
   const win=block&&(more?match.firstChangeWon:match.improved);
   const steps=block?(more?match.firstChangeSteps:match.assistedSteps):(point?match.firstChangeSteps:match.originalSteps);
   const label=block?'採用推演的阻擋':'依照原模型放行';
   set('resultTitle',label+'，'+(win?'我方勝':'我方敗')+'（共 '+steps+' 步）');
   const detail=more&&block?'這次擋下後，第 '+match.decisions[point+1].turn+' 回合還得再做一次選擇。只改第一次阻擋，之後交回原模型，這局仍輸了。':
    block?'對手這次攻擊沒有衝擊。擋下後，最後一張生命得以保留，接著由原模型打完這局。':
    '原模型讓這一擊通過，失去了最後一張生命，這次沒有觸發能挽回勝負的效果。';
   set('resultBody',detail);
   $('explain').hidden=false;
   $('pass').setAttribute('aria-pressed',String(!block));$('guard').setAttribute('aria-pressed',String(block));
   if(more){
     next.textContent='擋下這一擊，前往第 '+match.decisions[point+1].turn+' 回合 →';
     next.onclick=()=>showReview(index,point+1);
   }else{
     next.textContent=point?'回到這局第一次阻擋':'下一個案例 →';
     next.onclick=()=>showReview(point?index:(index+1)%cases.length);
   }
   next.hidden=false;
 }
 $('pass').onclick=()=>reveal(false);
 $('guard').onclick=()=>reveal(true);
 $('replays').scrollTop=0;
}
