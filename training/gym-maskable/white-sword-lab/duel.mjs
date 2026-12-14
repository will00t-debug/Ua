// Headless AI-versus-AI testing on a frozen white-sword mirror only.
import {newUniversalMatch,dispatchUniversalAction,universalPublicView,universalPrivateChoices} from '../../../dist/universal-v2/engine.mjs';
import {legalActionMap} from '../encode.mjs';
import {remember,createWhiteSwordActor} from './adapter.mjs';
import deck from './pack.json' with {type:'json'};
import extras from './reference-catalog.json' with {type:'json'};
import start from './retrain-1.json' with {type:'json'};
import later from './continue-2.json' with {type:'json'};
export const {pack,counts}=deck;
// Engine and hard search share the same catalogue. The extra definitions
// preserve sourceResolutionBoundary and hidden-slot substitutes from the
// full pack. Only the original 13 IDs in counts can enter the actual deal.
export const playPack={...pack,cards:{...pack.cards,...extras}};
const actors={'retrain-1':createWhiteSwordActor(start),'continue-2':createWhiteSwordActor(later)};
export class Duel{
  constructor(seed,first=0){
    if(!Number.isSafeInteger(seed)||seed<1||seed>4294967295||![0,1].includes(first))throw Error('Invalid match parameters');
    this.first=first;this.seed=seed;this.history=[];this.steps=0;
    this.state=newUniversalMatch([playPack,playPack],{decks:[counts,counts],seed,first,openingMulligan:true,attackerChoosesLife:true});
  }
  get actor(){return this.state.status==='playing'?(this.state.pending?.player??this.state.active):null}
  legal(){return legalActionMap(playPack,this.state,3).byIndex}
  view(seat){return universalPublicView(playPack,this.state,seat)}
  choice(seat){return universalPrivateChoices(playPack,this.state,seat)}
  snapshot(){return {state:this.state,history:this.history,steps:this.steps}}
  restore(frame){this.state=frame.state;this.history=frame.history;this.steps=frame.steps}
  suggest(model,tactics=false){
    if(!Object.hasOwn(actors,model))throw Error('Unknown policy');
    return actors[model]({state:this.state,pack:playPack,first:this.first,history:this.history,tactics});
  }
  apply(id){
    if(this.steps>=600)throw Error('達到 600 步測試上限，本局不計勝負。');
    const action=this.legal().get(id),actor=this.actor;
    if(!action)throw Error('這個操作不適用於目前的局面。');
    const after=dispatchUniversalAction(playPack,this.state,action,{actor});
    this.history=remember(playPack,after,actor,action,this.history);
    this.state=after;
    this.steps++;
    return action;
  }
}
