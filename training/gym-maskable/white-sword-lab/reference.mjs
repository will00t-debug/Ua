// Same white-sword opponent, 48-node search and policy blend as GymSession.
// This reference is used only on request in the practice room.
import {chooseWhiteSwordAction} from '../../../dist/universal-v2/white-sword-ai/choose.mjs';
import {BLEND_HARD_CAP,BLEND_SCALE} from '../../../dist/universal-v2/white-sword-ai/constants.mjs';
import model from '../../white-sword-ai/weights/v2-capped.json' with {type:'json'};
import {canonicalAction} from '../encode.mjs';
import {playPack} from './duel.mjs';

export function reference(game){
  const pick=chooseWhiteSwordAction(playPack,game.state,{
    actor:game.actor,model,mode:'blend',hardCap:BLEND_HARD_CAP,scale:BLEND_SCALE,
    explore:0,seed:game.seed,step:game.steps,timeoutMs:60000
  });
  if(!pick?.action||pick.source==='fallback')throw Error('白劍 v2 無法完成這次推演。');
  const match=canonicalAction(pick.action);
  for(const [id,action] of game.legal())if(canonicalAction(action)===match)
    return {id,action,changed:false,reason:'reference'};
  throw Error('白劍 v2 的選擇無法對應至合法操作。');
}
