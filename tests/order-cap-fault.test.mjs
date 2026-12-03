// The saved discard-gate fault is a nine-card candidate pool, not a nine-card order.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import {ORDER_CAP} from '../training/gym-maskable/encode.mjs';
import {
 compareWithPrerepair,encodeNine,replayFault,representableCases,schemaShape,stillCapped
} from '../training/gym-maskable/order-cap-case.mjs';

const GOLDEN={
 before:{
  obsSha:'be2e74d7720b3d1e0b44366f526d00ab4343034c0d06c52a5dcede6c09cf046e',
  maskSha:'f58abcb5c7e86bd3af87df6ed09458cd075c0af349af1d1393c243e7185a8d80'
 },
 boundary8:{
  obsSha:'e67afd8aeb8cc473091960616b620e7acdf2ccf5a9359bb25ea6c15ec33bfa80',
  maskSha:'0e584216bac3173488f2595e316ef1c23d3c81582ca489f2b8d36082564bdaec'
 },
 opening:{
  obsSha:'39683561643a6c3c5b6351c6459f45ac62a332cd2f625444bc134f8d4361c4e9',
  maskSha:'18b058689d010062a25cd7fb949b2abfea1757d2de45ca3abdda17db956e506b'
 }
};

test('the saved action opens a nine-card single choice, and the order cap stays on real orders',()=>{
 const played=replayFault();
 assert.equal(played.fault.match_seed,1230052);
 assert.equal(played.fault.seat,1);
 assert.equal(played.fault.first,1);
 assert.equal(played.action.type,'chooseDiscardGate');
 assert.equal(played.selected,1);
 assert.equal(played.pendingKind,'effect-recover-outside');
 assert.equal(played.entries,0);
 assert.equal(played.choices,9);
 assert.equal(played.alreadySelected,0);
 assert.equal(played.legal.length,10);
 assert.equal(played.legal.filter(action=>action.type==='chooseOutsideRecovery').length,10);
 const encoded=encodeNine();
 assert.equal(encoded.orderChoices,9);
 assert.equal(encoded.indices.length,10);
 assert.ok(encoded.indices.every(index=>index>=0&&index<schemaShape().actionDim));
 const shape=schemaShape();
 assert.equal(shape.version,3);
 assert.equal(shape.obsDim,107778);
 assert.equal(shape.actionDim,4257);
 assert.equal(ORDER_CAP,8);
 assert.equal(encoded.flatDim>0,true);
 assert.equal(stillCapped('entries'),'order-cap: 9');
 assert.equal(stillCapped('life-batch-order'),'order-cap: 9');
 assert.equal(stillCapped('effect-recover-outside'),null);
 const source=fs.readFileSync('training/gym-maskable/entity.mjs','utf8');
 assert.match(source,/assertOrderLists\(state\.pending\)/);
 assert.match(source,/action\.uids\.length>SELECT_CAP/);
 assert.equal(schemaShape().selectCap,8);
});

test('positions that already encoded keep their observation and mask',()=>{
 const shape=schemaShape();
 assert.equal(shape.obsDim,107778);
 assert.equal(shape.actionDim,4257);
 for(const row of representableCases()){
  const expected=GOLDEN[row.name];
  assert.equal(row.observation.length,107778);
  assert.equal(row.obsSha,expected.obsSha);
  assert.equal(row.maskSha,expected.maskSha);
 }
 const boundary=representableCases().find(row=>row.name==='boundary8');
 assert.equal(boundary.orderChoices,ORDER_CAP);
 const nine=encodeNine();
 assert.equal(nine.orderChoices,9);
 assert.notEqual(nine.obsSha,GOLDEN.boundary8.obsSha);
});

test('the pre-repair encoder matches the repaired encoder on the three representable positions',async()=>{
 const report=await compareWithPrerepair();
 assert.equal(report.prerepair,'87a415b401e38279aa46dfd0fe79eac199c83cbf');
 assert.equal(fs.existsSync('training/gym-maskable/entity-prerepair.mjs'),false);
 assert.equal(report.rows.length,3);
 for(const row of report.rows){
  const expected=GOLDEN[row.name];
  assert.equal(row.equal,true,row.name);
  assert.equal(row.mismatch,0);
  assert.equal(row.obsSha,expected.obsSha);
  assert.equal(row.beforeObsSha,expected.obsSha);
  assert.equal(row.maskSha,expected.maskSha);
  assert.equal(row.beforeMaskSha,expected.maskSha);
 }
 assert.equal(report.nine.oldError,'order-cap: 9');
 assert.equal(report.nine.orderChoices,9);
 assert.equal(report.nine.indices.length,10);
});
