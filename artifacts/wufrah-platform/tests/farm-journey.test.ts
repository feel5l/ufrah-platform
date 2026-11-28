import assert from 'node:assert/strict';
import test from 'node:test';
import { makeBackup, parseBackup } from '../src/lib/backup.ts';
import { initialState } from '../src/lib/demo-logic.ts';
import { isValidStoredState } from '../src/lib/demo-validation.ts';
import { safeApplyAction } from '../src/lib/safe-actions.ts';

const now = new Date('2026-11-28T09:00:00Z');

test('يحفظ ملف المزرعة المحلي ويحتفظ بمعرفه عبر التحرير والاستعادة', () => {
  const legacy = initialState(now);
  assert.equal(isValidStoredState(legacy), true);
  const saved = safeApplyAction(legacy, { type: 'saveFarmProfile', name: '  مزرعة اختبار  ', region: ' القصيم ' }, now);
  assert.equal(saved.result.ok, true);
  assert.ok(saved.state.farmProfile);
  assert.equal(saved.state.farmProfile.name, 'مزرعة اختبار');
  assert.equal(saved.state.farmProfile.region, 'القصيم');
  assert.deepEqual(saved.state.listings, legacy.listings);
  assert.deepEqual(parseBackup(JSON.stringify(makeBackup(saved.state, now))).state, saved.state);
  const edited = safeApplyAction(saved.state, { type: 'saveFarmProfile', name: 'اسم محدث', region: 'الرياض' }, now);
  assert.equal(edited.state.farmProfile?.id, saved.state.farmProfile.id);
  assert.equal(edited.state.farmProfile?.name, 'اسم محدث');
});

test('يرفض اسمًا أو منطقة غير صالحة ويمنع استعادة ملف مزرعة تالف', () => {
  const legacy = initialState(now);
  for (const input of [{ name: ' ', region: 'القصيم' }, { name: 'مزرعة', region: 'ق'.repeat(81) }]) {
    const saved = safeApplyAction(legacy, { ...input, type: 'saveFarmProfile' }, now);
    assert.equal(saved.result.ok, false);
    assert.equal(saved.state.farmProfile, undefined);
  }
  assert.equal(isValidStoredState({ ...legacy, farmProfile: { id: 'DEMO-FARM-0001', name: '', region: 'القصيم' } }), false);
});
