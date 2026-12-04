import test from 'node:test';
import assert from 'node:assert/strict';
import {createBleachV2Pack} from '../dist/universal-v2/bleach-pack.mjs';
import {newUniversalMatch, legalUniversalActions, dispatchUniversalAction,
 assertUniversalMatch, universalPublicView} from '../dist/universal-v2/engine.mjs';
import {summarizeDesignatedDecks, designatedPlayableCounts}
 from '../dist/universal-v2/bleach-designated-decks.mjs';
import {actionLabel} from '../training/gym-maskable/prototype-session.mjs';

const pack = createBleachV2Pack();
const packs = [pack, pack];
const white = summarizeDesignatedDecks(id => !!pack.cards[id]).find(row => row.key === 'white-sword');
const counts = designatedPlayableCounts(white);

function take(state, player, id) {
  for (const zone of ['hand', 'deck', 'life', 'outside']) {
    const list = state.players[player][zone];
    const index = list.findIndex(card => card.cardId === id);
    if (index >= 0) return list.splice(index, 1)[0];
  }
  throw new Error('Missing ' + id);
}
function actorOf(state) {
  return state.pending?.player ?? state.active;
}
function play(state, pred) {
  const action = legalUniversalActions(packs, state).find(pred);
  assert.ok(action, 'missing legal action');
  const next = dispatchUniversalAction(packs, state, action, {actor: actorOf(state)});
  assert.equal(assertUniversalMatch(packs, next), true);
  return next;
}
function phase(state, target) {
  for (let i = 0; i < 8 && state.phase !== target; i++) state = play(state, action => action.type === 'next');
  assert.equal(state.phase, target);
  return state;
}
function sit(state, card, ready = true) {
  card.ready = ready;
  card.fieldEntryStamp = state.nextFieldEntryStamp++;
  return card;
}
function place(state, player, id, line, slot, ready = true) {
  const card = sit(state, take(state, player, id), ready);
  state.players[player][line][slot] = card;
  return card;
}
function hold(state, player, id) {
  const card = take(state, player, id);
  state.players[player].hand.push(card);
  return card;
}
function fresh() {
  return phase(newUniversalMatch(packs, {decks: [counts, counts], first: 0, seed: 9001}), 'main');
}

function labelsFor(state, viewer) {
  const view = universalPublicView(packs, state, viewer);
  return legalUniversalActions(packs, state).map(action => ({
    action,
    label: actionLabel(view, action, state),
  }));
}

function assertPublic(label, action) {
  assert.equal(/[01]-\d+/.test(label), false, label);
  assert.equal(label.includes(String(action.uid || '')), action.uid == null);
  assert.equal(label.includes(String(action.key || '')), action.key == null);
}

test('life order and life effects name the public source and stay distinct', () => {
  let state = fresh();
  place(state, 0, 'BLC-3-009', 'energy', 0);
  place(state, 0, 'BLC-3-009', 'energy', 1);
  const base = place(state, 0, 'BLC-3-008', 'front', 0);
  const ken = hold(state, 0, 'BLC-2-067');
  state = play(state, action => action.type === 'raid' && action.uid === ken.uid && action.baseUid === base.uid);
  const attacker = state.players[0].front[0].uid;
  state = phase(state, 'attack');
  place(state, 1, 'BLC-3-009', 'energy', 0);
  place(state, 1, 'BLC-3-009', 'energy', 1);
  const host = place(state, 1, 'BLC-1-083', 'front', 0, false);
  place(state, 1, 'BLC-1-072', 'front', 1, false);
  place(state, 1, 'BLC-2-069', 'front', 2, false);
  place(state, 1, 'BLC-4-066', 'front', 3, false);
  const handCard = hold(state, 1, 'BLC-4-066');
  const raidLife = take(state, 1, 'BLC-1-085');
  const colorLife = take(state, 1, 'BLC-3-009');
  state.players[1].deck.push(state.players[1].life.shift(), state.players[1].life.shift());
  state.players[1].life.unshift(colorLife, raidLife);
  state = play(state, action => action.type === 'attack' && action.uid === attacker);
  state = play(state, action => action.type === 'chooseBlock' && action.uid === null);

  assert.equal(state.pending.kind, 'life-batch-order');
  const lifeNames = {
    [raidLife.uid]: pack.cards['BLC-1-085'].name,
    [colorLife.uid]: pack.cards['BLC-3-009'].name,
  };
  const orders = labelsFor(state, 1).filter(row => row.action.type === 'chooseLifeOrder');
  assert.ok(orders.length >= 2);
  assert.equal(new Set(orders.map(row => row.label)).size, orders.length);
  for (const row of orders) {
    assertPublic(row.label, row.action);
    assert.match(row.label, /^先處理公開生命：/);
    assert.match(row.label, new RegExp(lifeNames[row.action.uid].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    assert.match(row.label, row.action.uid === raidLife.uid ? /RAID/ : /COLOR/);
    const next = dispatchUniversalAction(
      packs, JSON.parse(JSON.stringify(state)), row.action, {actor: 1},
    );
    assert.equal(next.pending.kind, 'life-trigger');
    assert.equal(next.pending.uid, row.action.uid);
  }
  const hidden = universalPublicView(packs, state, 0);
  assert.equal(hidden.players[1].hand, null);
  const opponentOrders = labelsFor(state, 0).filter(row => row.action.type === 'chooseLifeOrder');
  assert.deepEqual(opponentOrders.map(row => row.label), orders.map(row => row.label));

  state = play(state, action => action.type === 'chooseLifeOrder' && action.uid === raidLife.uid);
  state = play(state, action => action.type === 'chooseTrigger' && action.mode === 'raid' &&
    action.baseUid === host.uid && action.line === 'front' && action.slot === 0);
  state = play(state, action => action.type === 'chooseLifeOrder' && action.uid === colorLife.uid);
  state = play(state, action => action.type === 'chooseTrigger' && action.mode === 'color' &&
    action.uid === handCard.uid && action.line === 'front' && action.slot === 0 &&
    action.replaceUid === raidLife.uid);
  assert.equal(state.pending.kind, 'life-batch-order');
  const effects = labelsFor(state, 1);
  assert.deepEqual(effects.map(row => row.action.type), ['chooseLifeEffect', 'chooseLifeEffect']);
  assert.equal(new Set(effects.map(row => row.label)).size, 2);
  const frost = pack.cards['BLC-1-085'].name;
  const uno = pack.cards['BLC-4-066'].name;
  for (const row of effects) {
    assertPublic(row.label, row.action);
    assert.match(row.label, /^先結算登場效果：/);
    const next = dispatchUniversalAction(
      packs, JSON.parse(JSON.stringify(state)), row.action, {actor: 1},
    );
    if (next.pending?.kind === 'effect-rest-lock') {
      assert.match(row.label, new RegExp(frost));
      assert.match(row.label, /敵方前線/);
    } else {
      assert.notEqual(next.pending?.kind, 'effect-rest-lock');
      assert.match(row.label, new RegExp(uno));
      assert.match(row.label, /手牌/);
    }
  }
  const opponentEffects = labelsFor(state, 0);
  assert.equal(universalPublicView(packs, state, 0).players[1].hand, null);
  assert.deepEqual(opponentEffects.map(row => row.label), effects.map(row => row.label));
});

test('phase, retirement, and move order stay on the visible card', () => {
  const view = {
    players: [
      {hand: null, front: [{uid: '0-4', cardId: 'BLC-4-066'}], energy: [], outside: [], removed: []},
      {hand: [], front: [], energy: [], outside: [], removed: []},
    ],
    publicReveals: [],
    openTriggers: [],
  };
  const visible = {
    pending: {entries: [{key: '0-4:phase:1', sourceUid: '0-4', jobs: [{op: 'retireSelfAtOwnStart', sourceName: '不該顯示內部名'}]}]},
  };
  const leads = {
    choosePhaseOrder: '先結算階段效果',
    chooseRetirementOrder: '先結算退場效果',
    chooseMoveEffectOrder: '先處理移動效果',
  };
  for (const type of Object.keys(leads)) {
    const label = actionLabel(view, {type, key: '0-4:phase:1'}, visible);
    assert.match(label, new RegExp('^' + leads[type] + '：'));
    assert.match(label, /卯ノ花 烈/);
    assert.equal(label.includes('0-4'), false);
    assert.equal(label.includes('retireSelf'), false);
    assert.equal(label.includes('不該顯示內部名'), false);
  }
  const hidden = actionLabel(
    view,
    {type: 'choosePhaseOrder', key: '1-9:phase:1'},
    {pending: {entries: [{key: '1-9:phase:1', sourceUid: '1-9', jobs: [{sourceName: '暗牌名字'}]}]}},
  );
  assert.equal(hidden, '先結算階段效果：未公開的卡');
  assert.equal(hidden.includes('1-9'), false);
  assert.equal(hidden.includes('暗牌名字'), false);
});
