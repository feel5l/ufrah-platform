import test from 'node:test';
import assert from 'node:assert/strict';
import { applyAction, EMPTY_CHECKLIST, initialState, sweep } from '../src/lib/demo-logic.ts';
import { isValidStoredState } from '../src/lib/demo-validation.ts';
import type { DemoAction, DemoState, ListingInput } from '../src/lib/demo-types.ts';

const HOUR = 3_600_000;
const clock = new Date('2024-02-29T17:30:00Z');
const at = (hours: number) => new Date(clock.getTime() + hours * HOUR);
const input: ListingInput = {
  crop: 'طماطم', checklist: { ...EMPTY_CHECKLIST }, quantity: 10, price: 1000,
  region: 'القصيم', harvestDate: '2024-02-29', harvestTime: '20:30', storage: 'ambient', pickupDate: '2024-03-01',
};
function empty(): DemoState {
  return { ...initialState(clock), listings: [], offers: [], orders: [], ledger: [] };
}
function act(state: DemoState, action: DemoAction, now: Date = clock): DemoState {
  const outcome = applyAction(state, action, now);
  assert.equal(outcome.result.ok, true, outcome.result.ok ? '' : outcome.result.error);
  assert.equal(isValidStoredState(JSON.parse(JSON.stringify(outcome.state))), true, `invalid after ${action.type}`);
  return outcome.state;
}
function accepted(quantity = 0.1, price = 1): DemoState {
  let state = act(empty(), { type: 'publish', input });
  state = act(state, { type: 'offer', listingId: 'DEMO-LST-0001', quantity, price, kind: 'purchase' });
  return act(state, { type: 'decide', offerId: 'DEMO-OFFER-0001', decision: 'accept' });
}
function delivered(state: DemoState): DemoState {
  state = act(state, { type: 'book', orderId: 'DEMO-ORDER-0001', truckId: 'DEMO-TRUCK-0001' });
  state = act(state, { type: 'advance', orderId: 'DEMO-ORDER-0001', event: 'start' });
  return act(state, { type: 'advance', orderId: 'DEMO-ORDER-0001', event: 'arrive' });
}
function confirmed(): DemoState {
  return act(delivered(accepted(2, 1000)), { type: 'advance', orderId: 'DEMO-ORDER-0001', event: 'confirm' });
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function invalid(state: DemoState, change: (copy: any) => void, reason: string): void {
  const copy = JSON.parse(JSON.stringify(state));
  change(copy);
  assert.equal(isValidStoredState(copy), false, reason);
}

test('البذرة والعروض المتنافسة والنشر والقرار والنقل والانتقال الزمني والبلاغ حالات صالحة', () => {
  assert.equal(isValidStoredState(initialState(clock)), true);
  let state = act(initialState(clock), { type: 'decide', offerId: 'DEMO-OFFER-0002', decision: 'accept' });
  state = act(state, { type: 'publish', input: { ...input, checklist: { ...EMPTY_CHECKLIST, insects: true } } });
  state = act(state, { type: 'advanceClock', hours: 24 });
  state = act(state, { type: 'advanceClock', hours: 72 });
  assert.equal(state.listings[0].stage, 'bio');
  assert.equal(state.listings[0].history.length, 3);
  assert.equal(isValidStoredState(sweep(state, at(500))), true);
  const disputed = act(delivered(accepted()), { type: 'dispute', orderId: 'DEMO-ORDER-0001', issue: 'عفن ظاهر' });
  assert.equal(isValidStoredState(disputed), true);
  assert.equal(isValidStoredState(confirmed()), true);
  assert.equal(isValidStoredState(act(confirmed(), { type: 'reset' })), true);
});

test('كل وقت مقبول لإعادة الضبط ينتج حالة قابلة للتحقق، بما فيها السنوات غير المعتادة', () => {
  for (const time of ['0001-01-01T00:00:00Z', '1999-12-31T21:00:00Z', '2100-02-28T23:59:59Z', '9999-12-31T20:59:59Z']) {
    assert.equal(isValidStoredState(applyAction(empty(), { type: 'reset' }, new Date(time)).state), true, time);
  }
});

test('بيانات الإصدارين 1 و2 القديمة مرفوضة ولا تُفسَّر كأنها إصدار 3', () => {
  const v1 = { version: 1, listings: [], offers: [], orders: [], trucks: [], ledger: [] };
  assert.equal(isValidStoredState(v1), false);
  assert.equal(isValidStoredState({ ...v1, version: 2, clockOffsetMinutes: 0 }), false);
  invalid(initialState(clock), copy => { copy.version = 2; }, 'version');
  invalid(initialState(clock), copy => { delete copy.listings[0].harvestAt; }, 'v2-shaped listing');
  invalid(initialState(clock), copy => { delete copy.clockOffsetMinutes; }, 'missing clock');
  invalid(initialState(clock), copy => { copy.clockOffsetMinutes = -60; }, 'negative clock');
  invalid(initialState(clock), copy => { copy.clockOffsetMinutes = 1.5; }, 'fractional clock');
  invalid(initialState(clock), copy => { copy.clockOffsetMinutes = 60 * 24 * 61; }, 'clock beyond cap');
});

test('سجل الانتقال يجب أن يطابق خطة الشلال حرفياً ولا يُزوَّر', () => {
  const moved = act(act(empty(), { type: 'publish', input }), { type: 'advanceClock', hours: 30 });
  invalid(moved, copy => { copy.listings[0].history[1].at = at(20).toISOString(); }, 'early transition');
  invalid(moved, copy => { copy.listings[0].history[1].price = 5; }, 'tampered price');
  invalid(moved, copy => { copy.listings[0].history.splice(1, 1); copy.listings[0].history.push({ ...copy.listings[0].history[0], stage: 'bio', route: 'تحويل حيوي', price: 200 }); }, 'skipped stage');
  invalid(moved, copy => { copy.listings[0].route = 'بيع مباشر طازج'; }, 'route not equal to last history');
  invalid(moved, copy => { copy.listings[0].stage = 'sale'; }, 'stage not equal to last history');
  invalid(moved, copy => { copy.listings[0].history = []; }, 'empty history');
  invalid(moved, copy => { copy.listings[0].checklist.mold = true; }, 'grade not derived from checklist');
  invalid(moved, copy => { copy.listings[0].checklist.extra = true; }, 'unknown checklist key');
  invalid(moved, copy => { copy.listings[0].basePrice = 0; }, 'zero base price');
  invalid(moved, copy => { copy.listings[0].createdAt = 'yesterday'; }, 'bad timestamp');
  invalid(moved, copy => { copy.listings[0].harvestTime = '20:00'; }, 'harvestAt not derived from date and time');
  invalid(moved, copy => { copy.listings[0].storage = 'cold'; }, 'storage changed after the fact');
  invalid(moved, copy => { copy.listings[0].storage = 'frozen'; }, 'unknown storage');
  invalid(moved, copy => { copy.listings[0].createdAt = '2024-02-29T17:00:00.000Z'; }, 'published before harvest');
});

test('العرض المعلق يخص المسار الحالي فقط، والعرض المقرر يحمل وقت القرار', () => {
  let state = act(empty(), { type: 'publish', input });
  state = act(state, { type: 'offer', listingId: 'DEMO-LST-0001', quantity: 1, price: 900, kind: 'offer' });
  invalid(state, copy => { copy.listings[0].route = 'خيري'; copy.listings[0].stage = 'donation'; copy.listings[0].price = 0; }, 'listing forged to donation');
  const moved = act(state, { type: 'advanceClock', hours: 24 });
  assert.equal(moved.offers[0].status, 'expired');
  invalid(moved, copy => { copy.offers[0].status = 'pending'; delete copy.offers[0].decidedAt; }, 'pending offer on past route');
  invalid(moved, copy => { delete copy.offers[0].decidedAt; }, 'decided offer without decidedAt');
  invalid(state, copy => { copy.offers[0].decidedAt = clock.toISOString(); }, 'pending offer with decidedAt');
  invalid(state, copy => { copy.offers[0].route = 'تصنيع غذائي'; }, 'route never taken by the listing');
});

test('حالة البلاغ تتطلب نص البلاغ، والنص لا يظهر في حالة أخرى', () => {
  const disputed = act(delivered(accepted()), { type: 'dispute', orderId: 'DEMO-ORDER-0001', issue: 'عفن ظاهر' });
  invalid(disputed, copy => { delete copy.orders[0].issue; }, 'disputed without issue');
  invalid(confirmed(), copy => { copy.orders[0].issue = 'x'; }, 'issue on confirmed order');
  invalid(disputed, copy => { copy.orders[0].status = 'confirmed'; delete copy.orders[0].issue; }, 'confirmed sale without ledger');
  invalid(disputed, copy => { copy.orders[0].startedAt = 'soon'; }, 'bad order timestamp');
});

test('إلغاء الطلب يعيد المخزون ويحرر الحجز حتى عند بقاء معرف الشاحنة', () => {
  let state = accepted(2, 10);
  state = act(state, { type: 'book', orderId: 'DEMO-ORDER-0001', truckId: 'DEMO-TRUCK-0001' });
  state = act(state, { type: 'cancel', orderId: 'DEMO-ORDER-0001' });
  assert.equal(state.orders[0].truckId, 'DEMO-TRUCK-0001');
  assert.equal(state.listings[0].quantity, 10);
  invalid(state, copy => { copy.listings[0].quantity = 8; }, 'stock not restored');
});

test('قيم مجهولة وعناصر فارغة أو null ومصفوفات متناثرة لا تُقبل ولا ترمي استثناء', () => {
  for (const value of [null, undefined, 0, 'x', [], {}, { version: 2 }]) assert.equal(isValidStoredState(value), false);
  const state = initialState(clock);
  invalid(state, copy => { copy.listings[0] = null; }, 'null listing');
  invalid(state, copy => { copy.offers = [, copy.offers[1]]; }, 'sparse');
  invalid(state, copy => { copy.listings[0].crop = 'قمح'; }, 'unknown crop');
  invalid(state, copy => { copy.listings[0].quantity = -1; }, 'negative stock');
  invalid(state, copy => { copy.listings[0].quantity = 1.0001; }, 'precision');
  invalid(state, copy => { copy.offers[0].price = 1.001; }, 'price precision');
  invalid(state, copy => { copy.trucks[0].capacity = Number.POSITIVE_INFINITY; }, 'infinite capacity');
  invalid(state, copy => { copy.listings[0].harvestDate = '2024-03-02'; }, 'harvest after pickup');
});

test('الهويات فريدة وكل السجلات مترابطة وكل طلب مطابق لعرضه المقبول', () => {
  const state = confirmed();
  invalid(state, copy => { copy.offers.push({ ...copy.offers[0] }); }, 'duplicate offer id');
  invalid(state, copy => { copy.ledger.push({ ...copy.ledger[0], id: 'other' }); }, 'second entry for one order');
  invalid(state, copy => { copy.orders[0].offerId = 'missing'; }, 'orphan order');
  invalid(state, copy => { copy.orders[0].price = 999; }, 'order price differs from offer');
  invalid(state, copy => { copy.orders[0].truckId = undefined; }, 'shipped without truck');
  invalid(state, copy => { copy.offers[0].status = 'rejected'; }, 'order for rejected offer');
});

test('الإجمالي والعمولة والصافي متطابقة مع التقريب بالهللات، وقيد واحد لكل طلب مؤكد', () => {
  const state = confirmed();
  assert.deepEqual([state.ledger[0].gross, state.ledger[0].commission, state.ledger[0].net], [2000, 100, 1900]);
  invalid(state, copy => { copy.ledger[0].net = 2000; }, 'net mismatch');
  invalid(state, copy => { copy.ledger[0].commission = 99.99; }, 'commission mismatch');
  invalid(state, copy => { copy.ledger = []; }, 'missing entry');
});

test('إدراج متأخر بعد القطف صالح، وحذف مرحلة بدأت قبل النشر مرفوض', () => {
  const late = act(empty(), { type: 'publish', input: { ...input, pickupDate: '2024-03-03' } }, at(30));
  assert.equal(late.listings[0].stage, 'donation');
  invalid(late, copy => { copy.listings[0].history.shift(); }, 'missing sale stage that started before publication');
  const bio = act(act(late, { type: 'advanceClock', hours: 24 }, at(30)), { type: 'offer', listingId: 'DEMO-LST-0001', quantity: 1, price: 0, kind: 'purchase' }, at(30));
  invalid(bio, copy => { copy.offers[0].price = 10; }, 'priced offer on a no-payment route');
});
