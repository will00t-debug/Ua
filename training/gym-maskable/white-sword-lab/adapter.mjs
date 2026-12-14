// Browser adapter for existing V2 matches. State transitions remain in the host engine.
import {universalPublicView,universalAttackDamage,universalImpact,universalImpactNull} from '../../../dist/universal-v2/engine.mjs';
import {observeActor} from '../../../dist/universal-v2/white-sword-ai/observe.mjs';
import {visibleIndex} from '../../white-sword-nn/encode.mjs';
import {encodePosition,schema} from '../entity.mjs';
import {HISTORY_CAP,legalActionMap} from '../encode.mjs';
import {makeActor} from './actor.mjs';
import {battleChoice} from './tactics.mjs';

export function remember(pack,after,active,action,history){
  // Use only what the other seat could see after this action. Mirrors GymSession.recordHistory.
  const observer=1-active;
  const byUid=visibleIndex(observeActor(pack,after,observer),observer);
  const card=byUid.get(action.uid)||byUid.get(action.baseUid);
  let cardId=card?.cardId||'';
  if(/[01]-\d+/.test(cardId))cardId='';
  const row={actor:active,type:action.type||'',mode:action.mode||'',
    line:['front','energy'].includes(action.line)?action.line:'',
    slot:Number.isInteger(action.slot)?action.slot:null,cardId,public:true};
  return [...history,row].slice(-HISTORY_CAP);
}

function board(pack,state,me,mapped){
  const kind=state.pending?.kind||state.phase;
  if(!['attack','block','life-trigger'].includes(kind))return null;
  const view=universalPublicView(pack,state,me);
  const attacker=kind==='block'?1-me:me;
  const live=(seat,field)=>view.players[seat].front.flatMap((card,slot)=>{
    if(!card?.ready || card.uid===view.battle?.uid)return [];
    if(card.restrictions?.some(x=>x.kind===(field==='a'?'cannotAttack':'cannotBlock')))return [];
    if(kind==='attack' && field==='a' && !mapped.legal.some(a=>a.type==='attack'&&a.uid===card.uid))return [];
    const c=state.players[seat].front[slot];
    const sealed=card.restrictions?.some(x=>x.kind==='originalEffectsDisabled');
    return [{uid:card.uid,bp:card.bp,damage:universalAttackDamage(pack,state,c),
      impact:universalImpact(pack,state,c),impactNull:universalImpactNull(pack,state,c),
      mustBlock:!sealed&&!!pack.cards[card.cardId].mustBlock}];
  });
  return {kind,attack:view.battle,life:view.players[me].lifeCount,
    enemyLife:view.players[1-me].lifeCount,ready:live(attacker,'a'),defenders:live(1-attacker,'b')};
}

export function createWhiteSwordActor(archive){
  const rank=makeActor(archive,schema(3));
  return ({pack,state,first,history=[],tactics=false})=>{
    const map=legalActionMap(pack,state,3);
    if(!map.byIndex.size)throw Error('No decision is available');
    const id=map.byIndex.keys().next().value;
    if(map.byIndex.size===1)return {id,action:map.byIndex.get(id),reason:'forced',changed:false,order:[id]};
    const {observation}=encodePosition(pack,state,map.actor,history,first,map,3);
    const ranked=rank(observation).map(r=>({...r,action:map.byIndex.get(r.id)}));
    if(ranked.length!==map.byIndex.size||ranked.some(r=>!r.action))throw Error('Policy / legal action mismatch');
    const result=tactics?battleChoice(board(pack,state,map.actor,map),ranked):
      {id:ranked[0].id,reason:'policy',changed:false};
    const action=map.byIndex.get(result.id);
    if(!action)throw Error('Illegal model choice');
    return {...result,action,order:ranked.map(r=>r.id)};
  };
}
