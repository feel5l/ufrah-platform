import test from 'node:test';
import assert from 'node:assert/strict';
import { initialState, applyAction } from '../src/lib/demo-logic.ts';
import { EMPTY_COSTS } from '../src/lib/competition-types.ts';
import { calculateEconomics } from '../src/lib/economics.ts';
import { simulateScenario, simulationExampleAt, fieldRecordErrors, EMPTY_FIELD_RECORD } from '../src/lib/research-tools.ts';
import { EMPTY_PASSPORT } from '../src/lib/cascade-engine.ts';
import { researchImpact } from '../src/lib/research-impact.ts';
const zero = { ...EMPTY_COSTS, transport: 0, sorting: 0, packaging: 0, cooling: 0, storage: 0, fees: 0, other: 0 };
test('مثال المختبر صالح قبل السادسة وعند اختلاف اليوم بين الرياض وUTC', () => {
  for (const stamp of ['2026-11-27T00:30:00Z', '2026-11-27T22:30:00Z', '2026-11-27T20:59:59Z']) {
    const at = new Date(stamp), listing = simulationExampleAt(at);
    const r = simulateScenario({ listing, passport: { ...EMPTY_PASSPORT, checkedAt: stamp }, costs: zero, advanceHours: 24 }, at);
    assert.equal(r.input.listing.quantity, 4);
    assert.equal(r.current.status, 'review');
  }
});
test('الاقتصاد لا يستبدل التكلفة المجهولة بصفر ويحسب الصافي والتعادل بالريال', () => {
  assert.equal(calculateEconomics(4, 1000, EMPTY_COSTS).net, null);
  const r = calculateEconomics(4, 1000, { ...zero, transport: 200, sorting: 100 });
  assert.equal(r.gross, 4000); assert.equal(r.commission, 200); assert.equal(r.net, 3500); assert.equal(r.netPerTon, 875);
  assert.ok(r.breakEvenPerTon! >= 300 / (4 * .95));
  assert.equal(calculateEconomics(4, 0, { ...zero, transport: 200 }, false).net, -200);
});
test('المختبر معزول وحتمي ويستشرف قواعد معلنة فقط', () => {
  const now = new Date('2026-11-27T09:00:00Z'), s = initialState(now), before = JSON.stringify(s);
  const l = s.listings[0];
  const input = { listing: { crop: l.crop, checklist: l.checklist, quantity: 7, price: 1000, region: 'سيناريو', harvestDate: l.harvestDate, harvestTime: l.harvestTime, storage: l.storage, pickupDate: l.pickupDate },
    passport: { ...EMPTY_PASSPORT, checkedAt: now.toISOString() }, costs: zero, advanceHours: 24 };
  assert.deepEqual(simulateScenario(input, now), simulateScenario(input, now));
  assert.equal(JSON.stringify(s), before); assert.equal(simulateScenario(input, now).mode, 'simulation');
});
test('الأثر لا يجمع القبول والاستلام ككميات مستقلة ولا يختلق أثرًا بيئيًا', () => {
  let s = initialState(new Date('2026-11-27T09:00:00Z'));
  s = applyAction(s, { type: 'decide', offerId: s.offers[0].id, decision: 'accept' }, new Date('2026-11-27T09:00:00Z')).state;
  const i = researchImpact(s); assert.equal(i.acceptedTons, 4); assert.equal(i.receivedTons, 0); assert.equal(i.remainingTons, 3);
  assert.equal(i.avoidedWaste, null); assert.equal(i.savedWater, null); assert.equal(i.avoidedEmissions, null); assert.equal(i.netAfterCosts, null);
});
test('نموذج الميدان يرفض الفراغ والأوزان المتجاوزة ولا يولد نتائج', () => {
  assert.ok(fieldRecordErrors(EMPTY_FIELD_RECORD).length);
  const r = { ...EMPTY_FIELD_RECORD, id: 'f1', batchId: 'b1', crop: 'طماطم', maturity: 'ناضج', storage: 'مصرح', originalKg: 100, receivedKg: 90, usedKg: 80, rejectedKg: 10,
    harvestAt: '2026-11-27T01:00:00Z', acceptedAt: '2026-11-27T02:00:00Z', deliveredAt: '2026-11-27T03:00:00Z',
    costsSar: 10, rejectionReason: 'مثال اختبار برمجي فقط', expectedWithoutWufrah: 'يدخلها الباحث من مصدره', actualUse: 'يدخلها الباحث مع الإثبات', evidenceReference: 'مرجع محلي' };
  assert.deepEqual(fieldRecordErrors(r), []);
  assert.ok(fieldRecordErrors({ ...r, usedKg: 99 }).length);
});
