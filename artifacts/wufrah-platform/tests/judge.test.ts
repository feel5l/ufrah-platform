import test from 'node:test';
import assert from 'node:assert/strict';
import { judgeSnapshot, JUDGE_STEPS } from '../src/lib/judge-scenario.ts';
import { isValidStoredState } from '../src/lib/demo-validation.ts';
test('كل خطوات التحكيم صالحة وحتمية ولا تتشارك حالة قابلة للطفر', () => {
  for (let step = 0; step < JUDGE_STEPS.length; step++) {
    const s = judgeSnapshot(step); assert.ok(isValidStoredState(s), `step ${step}`);
    assert.deepEqual(s, judgeSnapshot(step));
    s.listings[0].quantity = 999;
    assert.notEqual(judgeSnapshot(step).listings[0].quantity, 999);
  }
});
test('سيناريو اللجنة 7 ثم قبول4 وتتبع3، قيد واحد وتكرار نظيف', () => {
  assert.equal(judgeSnapshot(0).listings[0].quantity, 7);
  assert.equal(judgeSnapshot(2).orders[0].quantity, 4);
  assert.equal(judgeSnapshot(2).listings[0].quantity, 3);
  assert.equal(judgeSnapshot(4).ledger.length, 1);
  assert.equal(judgeSnapshot(5).listings[0].route, 'خيري');
  assert.equal(judgeSnapshot(6).listings[0].route, 'تحويل حيوي');
  assert.equal(judgeSnapshot(0).ledger.length, 0);
  assert.equal(JUDGE_STEPS.reduce((n, s) => n + s.seconds, 0), 360);
});
