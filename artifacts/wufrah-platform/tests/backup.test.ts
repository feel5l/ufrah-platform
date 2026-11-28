import test from 'node:test';
import assert from 'node:assert/strict';
import { initialState } from '../src/lib/demo-logic.ts';
import { makeBackup, parseBackup } from '../src/lib/backup.ts';
test('النسخة الاحتياطية تستعيد حالة متطابقة ولا تطفر المصدر', () => {
  const state = initialState(new Date('2026-11-27T09:00:00Z'));
  const before = JSON.stringify(state);
  assert.deepEqual(parseBackup(JSON.stringify(makeBackup(state))).state, state);
  assert.equal(JSON.stringify(state), before);
});
test('رفض JSON تالف وإصدار مختلف وروابط مخزون غير متسقة', () => {
  assert.throws(() => parseBackup('{'));
  const backup = makeBackup(initialState());
  assert.throws(() => parseBackup(JSON.stringify({ ...backup, schema: 2 })));
  const broken = structuredClone(backup);
  broken.state.listings[0].quantity = 999;
  assert.throws(() => parseBackup(JSON.stringify(broken)));
});
