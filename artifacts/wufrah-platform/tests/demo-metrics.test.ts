import test from 'node:test';
import assert from 'node:assert/strict';
import { applyAction, EMPTY_CHECKLIST, initialState } from '../src/lib/demo-logic.ts';
import { computeKpis, csvCell, exportCsv } from '../src/lib/demo-metrics.ts';
import type { DemoAction, DemoState, ListingInput } from '../src/lib/demo-types.ts';

const HOUR = 3_600_000;
const clock = new Date('2024-02-29T17:30:00Z');
const at = (hours: number) => new Date(clock.getTime() + hours * HOUR);
const input: ListingInput = {
  crop: 'طماطم', checklist: { ...EMPTY_CHECKLIST }, quantity: 10, price: 1000,
  region: '=HYPERLINK("http://example.invalid")', harvestDate: '2024-02-29', harvestTime: '20:30', storage: 'ambient', pickupDate: '2024-03-01',
};
function ok(state: DemoState, action: DemoAction, now: Date = clock): DemoState {
  const outcome = applyAction(state, action, now);
  assert.equal(outcome.result.ok, true, outcome.result.ok ? '' : outcome.result.error);
  return outcome.state;
}
function ship(state: DemoState, orderId: string, now: Date): DemoState {
  state = ok(state, { type: 'book', orderId, truckId: 'DEMO-TRUCK-0001' }, now);
  state = ok(state, { type: 'advance', orderId, event: 'start' }, now);
  return ok(state, { type: 'advance', orderId, event: 'arrive' }, now);
}

/** سيناريو مكتوب: إدراجان؛ بيع مؤكد، وتبرع مؤكد بعد الانتقال، وبلاغ عدم مطابقة. */
function scenario(): DemoState {
  let state: DemoState = { ...initialState(clock), listings: [], offers: [], orders: [], ledger: [] };
  state = ok(state, { type: 'publish', input });                                   // LST-0001 at h0
  state = ok(state, { type: 'offer', listingId: 'DEMO-LST-0001', quantity: 2, price: 1000, kind: 'purchase' }, at(1));
  state = ok(state, { type: 'publish', input: { ...input, quantity: 4 } }, at(2)); // LST-0002 at h2
  state = ok(state, { type: 'decide', offerId: 'DEMO-OFFER-0001', decision: 'accept' }, at(3));   // match 3h
  state = ok(state, { type: 'offer', listingId: 'DEMO-LST-0002', quantity: 1, price: 900, kind: 'purchase' }, at(4));
  state = ok(state, { type: 'decide', offerId: 'DEMO-OFFER-0002', decision: 'accept' }, at(7));   // match 5h
  state = ship(state, 'DEMO-ORDER-0001', at(8));
  state = ok(state, { type: 'advance', orderId: 'DEMO-ORDER-0001', event: 'confirm' }, at(8));    // 2t × 1000
  state = ship(state, 'DEMO-ORDER-0002', at(9));
  state = ok(state, { type: 'dispute', orderId: 'DEMO-ORDER-0002', issue: 'لين أعلى من المعلن' }, at(9));
  // بعد 24 ساعة ينتقل LST-0001 (8 طن متبقية) إلى التبرع.
  state = ok(state, { type: 'offer', listingId: 'DEMO-LST-0001', quantity: 3, price: 0, kind: 'purchase' }, at(25));
  state = ok(state, { type: 'decide', offerId: 'DEMO-OFFER-0003', decision: 'accept' }, at(25));
  state = ship(state, 'DEMO-ORDER-0003', at(26));
  return ok(state, { type: 'advance', orderId: 'DEMO-ORDER-0003', event: 'confirm' }, at(26));
}

test('المؤشرات فارغة (null) قبل وجود بيانات ولا تقسم على صفر', () => {
  const kpis = computeKpis({ ...initialState(clock), listings: [], offers: [], orders: [], ledger: [] });
  assert.equal(kpis.humanShare, null);
  assert.equal(kpis.matchHoursMedian, null);
  assert.equal(kpis.netPerTon, null);
  assert.equal(kpis.disputeRate, null);
});

test('مؤشرات السؤال البحثي الأربعة تُحسب بمعادلات الوثيقة', () => {
  const kpis = computeKpis(scenario());
  assert.equal(kpis.listedTons, 14);
  assert.equal(kpis.humanTons, 5, 'sale 2 t + donation 3 t; the disputed 1 t is excluded');
  assert.equal(kpis.humanShare, 5 / 14);
  assert.equal(kpis.matchedListings, 2);
  assert.equal(kpis.matchHoursMedian, 4);
  assert.equal(kpis.matchHoursAverage, 4);
  assert.equal(kpis.netPerTon, 950, '(2000 − 100) ÷ 2 t');
  assert.equal(kpis.disputes, 1);
  assert.equal(kpis.closedDeliveries, 3);
  assert.equal(kpis.disputeRate, 1 / 3);
  assert.equal(kpis.reachedDonation, 2);
  assert.equal(kpis.bioTons, 0);
});

test('خلايا CSV محمية من حقن الصيغ ومن كسر التنصيص', () => {
  assert.equal(csvCell('=SUM(A1)'), `"'=SUM(A1)"`);
  assert.equal(csvCell('+1'), `"'+1"`);
  assert.equal(csvCell('-1'), `"'-1"`);
  assert.equal(csvCell('@x'), `"'@x"`);
  assert.equal(csvCell('قال "نعم"'), '"قال ""نعم"""');
  assert.equal(csvCell(12.5), '"12.5"');
  assert.equal(csvCell(undefined), '""');
  assert.equal(csvCell(Number.NaN), '""');
});

test('التصدير يخرج أربعة ملفات بترميز UTF-8 وصف لكل سجل', () => {
  const state = scenario();
  const files = exportCsv(state);
  assert.deepEqual(files.map(file => file.name), ['wufrah-listings.csv', 'wufrah-offers.csv', 'wufrah-orders.csv', 'wufrah-ledger.csv']);
  for (const file of files) {
    assert.ok(file.content.startsWith('\uFEFF'));
    assert.deepEqual([...Buffer.from(file.content, 'utf8').subarray(0, 3)], [0xef, 0xbb, 0xbf]);
    assert.equal(Buffer.from(file.content, 'utf8').toString('utf8'), file.content);
  }
  const lines = (name: string) => files.find(file => file.name === name)!.content.trim().split('\r\n');
  assert.equal(lines('wufrah-listings.csv').length, 1 + state.listings.length);
  assert.equal(lines('wufrah-offers.csv').length, 1 + state.offers.length);
  assert.equal(lines('wufrah-orders.csv').length, 1 + state.orders.length);
  assert.equal(lines('wufrah-ledger.csv').length, 1 + state.ledger.length);
  const listings = files[0].content;
  assert.ok(listings.includes(`"'=HYPERLINK(""http://example.invalid"")"`), 'region formula is neutralised');
  assert.ok(listings.includes('sale@') && listings.includes('donation@'));
  assert.ok(files[2].content.includes('لين أعلى من المعلن'));
});
