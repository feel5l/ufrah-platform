import test from 'node:test';
import assert from 'node:assert/strict';
import { initialState, applyAction } from '../src/lib/demo-logic.ts';
import { evaluateCascade, EMPTY_PASSPORT, referenceCascade } from '../src/lib/cascade-engine.ts';
import { safeApplyAction } from '../src/lib/safe-actions.ts';
import { isValidStoredState } from '../src/lib/demo-validation.ts';
import { rankMatches } from '../src/lib/smart-match.ts';
import type { PassportData, MatchCandidate } from '../src/lib/competition-types';
const now = new Date('2026-11-27T09:00:00Z');
const passport = (): PassportData => ({ ...EMPTY_PASSPORT, maturity: 'crop-appropriate', temperatureC: 22, temperatureSource: 'declared', transportHours: 1, storageEvidence: 'سياق حفظ معلن لاختبار برمجي فقط', recipientEligible: true, recipientEvidence: 'أهلية في سيناريو تجريبي، لا جهة حقيقية', source: 'سيناريو اختبار', checkedAt: now.toISOString() });
const seed = () => { const s = initialState(now); s.listings[0].passport = passport(); return s; };
test('محاكي النوافذ القديم يمر بنفس بوابة العزل والنضج عند التشغيل', () => {
  assert.throws(() => referenceCascade('طماطم', 'تالف / مخلفات حصاد', 100, now.toISOString(), 'ambient'), /عزل/);
  assert.throws(() => referenceCascade('تمور', 'درجة أولى ممتازة', 100, now.toISOString(), 'ambient', 'rutab'), /تحقق/);
  assert.equal(referenceCascade('تمور', 'درجة أولى ممتازة', 100, now.toISOString(), 'ambient', 'tamr').length, 3);
});
test('البيانات القديمة محفوظة، ونقص البيانات يوقف المسار الفعلي', () => {
  const s = initialState(now), before = JSON.stringify(s);
  assert.equal(evaluateCascade(s.listings[0], now).status, 'review');
  assert.equal(safeApplyAction(s, { type: 'decide', offerId: s.offers[0].id, decision: 'accept' }, now).result.ok, false);
  assert.equal(JSON.stringify(s), before);
});
test('التلف يعزل ولا يتحول إلى الإنسان أو العلف ولو اكتملت بياناته', () => {
  const s = seed(); s.listings[0].checklist.mold = true;
  const result = evaluateCascade(s.listings[0], now);
  assert.equal(result.status, 'quarantine'); assert.equal(result.route, null);
});
test('الخلال والرطب يتطلبان تحققًا ولا يرثان مدد التمر', () => {
  const s = seed(); const l = { ...s.listings[0], crop: 'تمور' as const };
  for (const maturity of ['unknown', 'khalal', 'rutab'] as const)
    assert.equal(evaluateCascade(l, now, { ...passport(), maturity }).status, 'review');
  assert.equal(evaluateCascade(l, now, { ...passport(), maturity: 'tamr' }).status, 'eligible');
});
test('حرارة افتراضية أو وقت نقل متجاوز للنافذة يمنعان المعاملة', () => {
  const l = seed().listings[0];
  assert.equal(evaluateCascade(l, now, { ...passport(), temperatureSource: 'assumed' }).status, 'review');
  assert.equal(evaluateCascade(l, now, { ...passport(), transportHours: 48 }).status, 'review');
});
test('إعادة التقييم بعد القبول تضع مراجعة دون خصم ثانٍ أو مال', () => {
  let s = seed();
  s = safeApplyAction(s, { type: 'decide', offerId: s.offers[0].id, decision: 'accept' }, now).state;
  const order = s.orders[0]; assert.ok(order);
  const quantity = s.listings[0].quantity;
  s = safeApplyAction(s, { type: 'advanceClock', hours: 24 }, now).state;
  const outcome = safeApplyAction(s, { type: 'book', orderId: order.id, truckId: s.trucks[0].id }, now);
  assert.equal(outcome.result.ok, false); assert.ok(outcome.state.reviews?.[order.id]);
  assert.equal(outcome.state.listings[0].quantity, quantity); assert.equal(outcome.state.ledger.length, 0);
  assert.ok(isValidStoredState(outcome.state));
});
test('رحلة آمنة كاملة، لا مال مكرر ولا تجاوز للمخزون، والبيانات تبقى قابلة للاستعادة', () => {
  let s = seed();
  for (const action of [
    { type: 'decide', offerId: s.offers[0].id, decision: 'accept' } as const,
  ]) { const r = safeApplyAction(s, action, now); assert.ok(r.result.ok); s = r.state; }
  const id = s.orders[0].id;
  for (const action of [
    { type: 'book', orderId: id, truckId: s.trucks[0].id } as const,
    ...(['start','arrive','confirm'] as const).map(event => ({ type: 'advance' as const, orderId: id, event })),
  ]) { const r = safeApplyAction(s, action, now); assert.ok(r.result.ok, JSON.stringify(r.result)); s = r.state; }
  assert.equal(s.ledger.length, 1);
  assert.equal(safeApplyAction(s, { type: 'advance', orderId: id, event: 'confirm' }, now).result.ok, false);
  assert.ok(isValidStoredState(s));
});
test('قبول التحويل الحيوي مشروط بمنشأة، بلا تصريح تلقائي بالعلف', () => {
  const s = seed(); const later = new Date(now.getTime() + 50 * 3600000);
  assert.equal(evaluateCascade(s.listings[0], later).status, 'review');
  assert.equal(evaluateCascade(s.listings[0], later, { ...passport(), bioFacilityAccepted: true }).route, 'تحويل حيوي');
});
test('المطابقة ترفض نقص السعة والوقت ولا تختلق مسافة، والتوصية لا تغير الحالة', () => {
  const s = seed(), before = JSON.stringify(s);
  const c: MatchCandidate = { id: 'manual-1', name: 'جهة اختبار فقط', quantity: 2, capacity: 3, transportHours: 1, distanceKm: null, totalCost: 20, offeredPrice: 500, eligible: true, storageSuitable: true, source: 'scenario', reference: 'سيناريو اختبار معلن' };
  const ranked = rankMatches(s.listings[0], [c, { ...c, id: '2', capacity: 1 }], now);
  assert.equal(ranked[0].eligibleForMatch, true); assert.equal(ranked[1].eligibleForMatch, false);
  assert.equal(ranked[0].distanceKm, null); assert.equal(JSON.stringify(s), before);
});
test('التحقق يرفض حقول الجواز والتكاليف التالفة ولو صحت النسخة الأساسية', () => {
  const s = seed(); assert.ok(isValidStoredState(s));
  const bad = JSON.parse(JSON.stringify(s)); bad.listings[0].passport.transportHours = -5;
  assert.equal(isValidStoredState(bad), false);
});
test('حرارة متطرفة وخروج ETA عن نافذة المسار يتطلبان مراجعة، لا تمديدًا مفترضًا', () => {
  const l = seed().listings[0];
  assert.equal(evaluateCascade(l, now, { ...passport(), temperatureC: 70 }).status, 'review');
  assert.equal(evaluateCascade(l, now, { ...passport(), transportHours: 24 }).status, 'review');
});
test('تغير الأهلية قبل كل انتقال يوقفه ويحتفظ بالكمية والمال', () => {
  for (const stop of ['book', 'start', 'arrive', 'confirm']) {
    let s = seed();
    s = safeApplyAction(s, { type: 'decide', offerId: s.offers[0].id, decision: 'accept' }, now).state;
    const id = s.orders[0].id;
    const steps = [{ type: 'book', orderId: id, truckId: s.trucks[0].id } as const,
      ...(['start','arrive','confirm'] as const).map(event => ({ type: 'advance' as const, orderId: id, event }))];
    for (const action of steps) {
      const current = action.type === 'book' ? 'book' : action.event;
      if (current === stop) {
        s.listings[0].passport!.recipientEligible = false;
        const before = s.listings[0].quantity;
        const r = safeApplyAction(s, action, now);
        assert.equal(r.result.ok, false, stop); assert.equal(r.state.listings[0].quantity, before); assert.equal(r.state.ledger.length, 0);
        assert.ok(r.state.reviews?.[id]); break;
      }
      const r = safeApplyAction(s, action, now); assert.ok(r.result.ok); s = r.state;
    }
  }
});
