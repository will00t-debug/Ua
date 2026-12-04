// Research bridge for the retrain-1 page. The training session stays unchanged.
// The table is the public view of one seat. The other seat's hand is absent.
import {pathToFileURL} from 'node:url';
import {universalPublicView} from '../../dist/universal-v2/engine.mjs';
import {getDeck} from '../../dist/universal-v2/white-sword-ai/deck.mjs';
import {EXPANSION_CARDS} from '../../dist/expansion-cards.mjs';
import {GymSession} from './session.mjs';

const PACK = getDeck('white-sword').pack;
const PRINTED = new Map(EXPANSION_CARDS.map(card => [card.identity, card]));

function cardName(cardId) {
  const card = cardId && PACK.cards ? PACK.cards[cardId] : null;
  return (card && (card.name || card.title)) || cardId || '';
}

function showCard(card) {
  if (!card) return null;
  return {
    cardId: card.cardId || '',
    name: cardName(card.cardId),
    ready: card.ready !== false,
    bp: card.bp ?? null,
  };
}

function showSide(side) {
  return {
    title: side.title,
    lifeCount: side.lifeCount,
    deckCount: side.deckCount,
    handCount: side.handCount,
    hand: side.hand ? side.hand.map(card => ({cardId: card.cardId, name: cardName(card.cardId)})) : null,
    front: side.front.map(showCard),
    energy: side.energy.map(showCard),
    outside: (side.outside || []).map(card => ({cardId: card.cardId, name: cardName(card.cardId)})),
    removedCount: (side.removed || []).length,
    apReady: side.apReady,
    apTotal: side.apTotal,
    energyTotal: side.energyTotal,
  };
}

function visibleName(view, uid) {
  if (!view || typeof uid !== 'string') return '';
  for (const side of view.players || []) {
    for (const zone of ['hand', 'front', 'energy', 'outside']) {
      for (const card of side[zone] || []) {
        if (card && card.uid === uid) return cardName(card.cardId);
      }
    }
  }
  return '';
}

const ORDER_LEAD = {
  chooseLifeOrder: '先處理公開生命',
  chooseLifeEffect: '先結算登場效果',
  choosePhaseOrder: '先結算階段效果',
  chooseRetirementOrder: '先結算退場效果',
  chooseMoveEffectOrder: '先處理移動效果',
};

function remember(card, found) {
  if (!card || typeof card !== 'object' || card.faceDown === true) return;
  if (typeof card.uid === 'string' && typeof card.cardId === 'string' && card.cardId)
    found.set(card.uid, card.cardId);
  for (const key of ['stack', 'under', 'raidLayers', 'underLayers']) {
    for (const layer of card[key] || []) remember(layer, found);
  }
}

function visibleIdentities(view) {
  const found = new Map();
  for (const side of view?.players || []) {
    for (const zone of ['hand', 'front', 'energy', 'outside', 'removed', 'faceUpLife']) {
      for (const card of side?.[zone] || []) remember(card, found);
    }
  }
  for (const item of view?.publicReveals || []) remember(item, found);
  for (const item of view?.openTriggers || []) remember(item, found);
  return found;
}

function clip(text) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean || clean === '-' || clean.startsWith('無')) return '';
  return clean.length > 56 ? clean.slice(0, 56) + '…' : clean;
}

function effectSummary(cardId, type) {
  const card = PRINTED.get(cardId);
  if (!card) return '';
  if (type === 'chooseLifeOrder') return clip(card.triggerEffect);
  const text = typeof card.effect === 'string' ? card.effect : '';
  const at = type === 'chooseRetirementOrder' ? text.indexOf('退場') :
    type === 'chooseMoveEffectOrder' ? text.search(/移動|場外/) :
    type === 'choosePhaseOrder' ? text.search(/階段|回合/) : text.indexOf('登場');
  const entry = at >= 0 ? text.slice(at) : text;
  return clip(entry.split('。')[0]);
}

function orderSourceUid(state, action) {
  if (action.type === 'chooseLifeOrder') return typeof action.uid === 'string' ? action.uid : '';
  const entry = (state?.pending?.entries || []).find(item => item && item.key === action.key);
  if (!entry) return '';
  if (typeof entry.sourceUid === 'string') return entry.sourceUid;
  const job = (entry.jobs || []).find(item => typeof item?.sourceUid === 'string');
  return job ? job.sourceUid : '';
}

function orderLabel(view, action, state) {
  const lead = ORDER_LEAD[action.type];
  const cardId = visibleIdentities(view).get(orderSourceUid(state, action)) || '';
  const name = cardId ? cardName(cardId) : '';
  const summary = cardId ? effectSummary(cardId, action.type) : '';
  if (!name) return lead + '：未公開的卡';
  return summary ? lead + '：' + name + '：' + summary : lead + '：' + name;
}

export function actionLabel(view, action, state) {
  if (!action) return '';
  if (ORDER_LEAD[action.type]) return orderLabel(view, action, state);
  if (action.type === 'openingMulligan' && action.mode === 'keep') return '保留這手牌';
  if (action.type === 'openingMulligan' && action.mode === 'redraw') return '重抽';
  if (action.type === 'next') return '下一階段';
  if (action.type === 'extraDraw') return '額外抽牌';
  if (action.type === 'chooseBlock' && action.uid == null) return '不阻擋';
  if (action.type === 'chooseTrigger' && action.mode === 'skip') return '不使用觸發';
  if (action.type === 'chooseTrigger' && action.mode === 'get') return '拿取觸發牌';
  if (action.type === 'chooseTrigger' && action.mode === 'draw') return '抽牌代替觸發';
  if (action.type === 'chooseTrigger' && action.mode === 'final') return '最終觸發：恢復生命';
  if (action.type === 'chooseTrigger' && action.mode === 'raid') return '使用突襲觸發' + place(action);
  if (action.type === 'chooseTrigger' && action.mode === 'active') return '活動觸發 ' + (named(view, action) || '一個角色') + '，本回合 BP＋3000';
  if (action.type === 'chooseTrigger' && action.mode === 'special') {
    const target = named(view, action);
    return target ? '特殊觸發，使 ' + target + ' 退場' : '使用特殊觸發';
  }
  if (action.type === 'chooseTrigger' && action.mode === 'color') return '顏色觸發登場 ' + (named(view, action) || '一張手牌') + place(action);
  if (action.type === 'chooseHandLimit') return '超過上限，移除 ' + (named(view, action) || '一張手牌');
  if (action.type === 'chooseDiscard' || action.type === 'chooseDiscardCost') return '棄 ' + (named(view, action) || '一張手牌');
  if (action.type === 'chooseDiscardGate') {
    const card = named(view, action);
    return card ? '棄 ' + card + ' 支付成本' : '不支付成本';
  }
  const words = {
    play: '打出', attack: '攻擊', chooseBlock: '阻擋', move: '移動', step: '放到能量區',
    raid: '突襲', activate: '啟動', block: '阻擋', event: '使用事件',
  };
  const name = named(view, action);
  if (!words[action.type] && String(action.type || '').startsWith('choose')) {
    if (action.uid == null && !name) return '不選擇';
    return (name ? '選擇 ' + name : '選擇這個效果') + place(action);
  }
  const bits = [words[action.type] || '選擇這個效果'];
  if (name) bits.push(name);
  const where = place(action).trim();
  if (where) bits.push(where);
  return bits.join(' ');
}

function named(view, action) {
  if (!action) return '';
  const name = action.cardId ? cardName(action.cardId) : visibleName(view, action.uid);
  const spot = publicSpot(view, action);
  return name && spot ? name + ' ' + spot : name;
}

function publicSpot(view, action) {
  const uid = action?.uid;
  if (typeof uid !== 'string' || !view) return '';
  const lineName = {front: '前線', energy: '能量區'};
  for (const side of view.players || []) {
    for (const line of ['front', 'energy']) {
      const index = (side[line] || []).findIndex(card => card && card.uid === uid && card.faceDown !== true);
      if (index >= 0) return lineName[line] + '第' + (index + 1) + '格';
    }
  }
  return '';
}

function place(action) {
  const bits = [];
  if (action?.line === 'front') bits.push('前線');
  else if (action?.line === 'energy') bits.push('能量區');
  else if (action?.line) bits.push(String(action.line));
  if (Number.isInteger(action?.slot)) bits.push('第' + (action.slot + 1) + '格');
  return bits.length ? ' ' + bits.join(' ') : '';
}

function tableFor(session, viewer) {
  if (!session.state) return null;
  const view = universalPublicView(PACK, session.state, viewer);
  if (view.players[1 - viewer].hand != null) throw new Error('hidden-hand-leak');
  return {
    viewer,
    phase: view.phase,
    turn: view.turn,
    active: view.active,
    actor: view.actor,
    status: view.status,
    winner: view.winner,
    pending: view.pending,
    players: view.players.map(showSide),
  };
}

function stateOf(session, viewer, lastLabel) {
  const view = session.view(0);
  const actor = view.actor;
  const raw = session.state && !view.fault ? universalPublicView(PACK, session.state, viewer) : null;
  const actions = [];
  if (actor === viewer && !view.fault && !view.endReason) {
    const mapped = session.mapLegal();
    if (mapped) {
      for (const [index, action] of mapped.byIndex) {
        actions.push({index, label: actionLabel(raw, action, session.state)});
      }
    }
  }
  return {
    ok: !view.fault,
    actor,
    seat: view.seat,
    phase: view.phase,
    pending: view.pendingKind,
    status: view.status,
    winner: view.winner,
    endReason: view.endReason,
    fault: view.fault,
    error: view.error,
    steps: view.steps,
    legalCount: view.legalCount,
    lastChoice: session.lastChoice || '',
    lastLabel: lastLabel || '',
    obs: view.obs || '',
    mask: view.mask || '',
    table: view.fault ? null : tableFor(session, viewer),
    actions,
  };
}

function serve(input, output) {
  const session = new GymSession();
  let viewer = 1;
  let lastLabel = '';
  let buf = Buffer.alloc(0);
  function take(index) {
    const raw = session.state ? universalPublicView(PACK, session.state, viewer) : null;
    const mapped = session.mapLegal();
    const action = mapped ? mapped.byIndex.get(index) : null;
    lastLabel = actionLabel(raw, action, session.state);
    session.applyIndex(index);
    return stateOf(session, viewer, lastLabel);
  }
  input.on('data', chunk => {
    buf = Buffer.concat([buf, chunk]);
    while (buf.length >= 4) {
      const size = buf.readUInt32BE(0);
      if (buf.length < 4 + size) break;
      const request = JSON.parse(buf.subarray(4, 4 + size).toString('utf8'));
      buf = buf.subarray(4 + size);
      let response;
      try {
        if (request.cmd === 'reset') {
          viewer = request.viewer === 0 ? 0 : 1;
          session.reset({
            seed: request.seed,
            first: request.first,
            seat: request.modelSeat,
            policySeed: request.policySeed,
            maxSteps: 600,
            debug: false,
            entity: true,
            entityVersion: 3,
          });
          lastLabel = '';
          response = stateOf(session, viewer, lastLabel);
        } else if (request.cmd === 'step') {
          response = take(request.index);
        } else if (request.cmd === 'mirror') {
          const mapped = session.mapLegal();
          const index = mapped ? session.choose('official-v2', mapped) : null;
          if (index == null) response = {ok: false, fault: true, error: 'no-advice'};
          else response = take(index);
        } else response = {ok: false, fault: true, error: 'unknown-command'};
      } catch (error) {
        response = {ok: false, fault: true, error: String(error?.message || error)};
      }
      const body = Buffer.from(JSON.stringify(response));
      const head = Buffer.alloc(4);
      head.writeUInt32BE(body.length);
      output.write(Buffer.concat([head, body]));
    }
  });
}

const invoked = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (invoked) serve(process.stdin, process.stdout);
