import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyAction, cascadePlan, CHECKLIST_ITEMS, CROP_CONFIG, CROPS, EMPTY_CHECKLIST, effectiveNow, gradeFromChecklist,
  harvestInstant, hoursLeft, initialState, MAX_CLOCK_OFFSET_MINUTES, QUALITIES, remainingCapacity, riyadhParts, routePrice, sweep, validateListing,
} from '../src/lib/demo-logic.ts';
import type { Checklist, DemoAction, DemoState, ListingInput } from '../src/lib/demo-types.ts';

const HOUR = 3_600_000;
const clock = new Date('2024-02-29T17:30:00Z'); // 20:30 in Riyadh, independent of the host timezone.
const at = (hours: number) => new Date(clock.getTime() + hours * HOUR);
const input: ListingInput = {
  crop: 'طماطم', checklist: { ...EMPTY_CHECKLIST }, quantity: 10, price: 1200,
  region: 'القصيم', harvestDate: '2024-02-29', harvestTime: '20:30', storage: 'ambient', pickupDate: '2024-03-01',
};
function empty(): DemoState {
  return { ...initialState(clock), listings: [], offers: [], orders: [], ledger: [] };
}
function ok(state: DemoState, action: DemoAction, now: Date = clock): DemoState {
  const outcome = applyAction(state, action, now);
  assert.equal(outcome.result.ok, true, outcome.result.ok ? '' : outcome.result.error);
  return outcome.state;
}
function no(state: DemoState, action: DemoAction, now: Date = clock): DemoState {
  const outcome = applyAction(state, action, now);
  assert.equal(outcome.result.ok, false);
  return outcome.state;
}
function publish(change: Partial<ListingInput> = {}): DemoState {
  return ok(empty(), { type: 'publish', input: { ...input, ...change } });
}
function deliver(state: DemoState, orderId: string, now: Date = clock): DemoState {
  state = ok(state, { type: 'book', orderId, truckId: 'DEMO-TRUCK-0001' }, now);
  state = ok(state, { type: 'advance', orderId, event: 'start' }, now);
  return ok(state, { type: 'advance', orderId, event: 'arrive' }, now);
}
function acceptedOrder(quantity = 2, price = 1200): DemoState {
  let state = publish();
  state = ok(state, { type: 'offer', listingId: 'DEMO-LST-0001', quantity, price, kind: 'purchase' });
  return ok(state, { type: 'decide', offerId: state.offers.at(-1)!.id, decision: 'accept' });
}

test('قاعدة قائمة الفحص الخماسية مكتوبة وتغطي كل التركيبات الـ32', () => {
  const keys = CHECKLIST_ITEMS.map(item => item.key);
  assert.deepEqual(keys, ['cracks', 'mold', 'softness', 'color', 'insects']);
  for (let mask = 0; mask < 32; mask++) {
    const checklist = Object.fromEntries(keys.map((key, index) => [key, Boolean(mask & (1 << index))])) as unknown as Checklist;
    const expected = checklist.mold || checklist.insects ? 'تالف / مخلفات حصاد'
      : checklist.cracks || checklist.softness || checklist.color ? 'درجة ثانية تصنيعية' : 'درجة أولى ممتازة';
    assert.equal(gradeFromChecklist(checklist), expected, JSON.stringify(checklist));
  }
});

test('الشلال الزمني: بيع ثم تبرع ثم تحويل حيوي بحدود محسوبة من النشر', () => {
  const start = clock.toISOString();
  const a = cascadePlan('طماطم', 'درجة أولى ممتازة', 1200, start, 'ambient');
  assert.deepEqual(a.map(step => [step.stage, step.route, step.price]), [
    ['sale', 'بيع مباشر طازج', 1200], ['donation', 'خيري', 0], ['bio', 'تحويل حيوي', 0],
  ]);
  assert.equal(a[0].until, at(24).toISOString());
  assert.equal(a[1].from, at(24).toISOString());
  assert.equal(a[1].until, at(48).toISOString());
  assert.equal(a[2].until, null);
  const b = cascadePlan('طماطم', 'درجة ثانية تصنيعية', 1200, start, 'ambient');
  assert.deepEqual(b.map(step => step.route), ['تصنيع غذائي', 'خيري', 'تحويل حيوي']);
  assert.equal(b[0].price, 240, 'processing tomatoes ≈ 20% of fresh');
  const c = cascadePlan('طماطم', 'تالف / مخلفات حصاد', 1200, start, 'ambient');
  assert.deepEqual(c.map(step => [step.stage, step.route, step.until]), [['bio', 'تحويل حيوي', null]]);
  assert.deepEqual(cascadePlan('طماطم', 'درجة أولى ممتازة', 1200, 'not-a-date', 'ambient'), []);
  assert.deepEqual(cascadePlan('طماطم', 'درجة أولى ممتازة', 1200, start, 'frozen' as never), []);
});

test('الغذاء الصالح لا يذهب إلى التحويل الحيوي قبل انتهاء نافذتي البيع والتبرع', () => {
  for (const crop of CROPS) {
    for (const quality of QUALITIES.slice(0, 2)) {
      for (const storage of ['ambient', 'cold'] as const) {
        const plan = cascadePlan(crop, quality, CROP_CONFIG[crop].price, clock.toISOString(), storage);
        assert.notEqual(plan[0].route, 'تحويل حيوي');
        assert.equal(plan[1].route, 'خيري');
        assert.ok(CROP_CONFIG[crop].windows[storage].saleHours < CROP_CONFIG[crop].windows[storage].donationHours);
      }
    }
  }
});

test('كل محصول يعطي خطة مختلفة (نوافذ أو أسعار)', () => {
  const signatures = CROPS.map(crop => JSON.stringify(cascadePlan(crop, 'درجة أولى ممتازة', CROP_CONFIG[crop].price, clock.toISOString(), 'ambient')));
  assert.equal(new Set(signatures).size, CROPS.length);
  assert.equal(routePrice('خيري', 5000, 'طماطم'), 0);
  assert.equal(routePrice('تحويل حيوي', 5000, 'طماطم'), 0);
  assert.equal(routePrice('تصنيع غذائي', 0.01, 'طماطم'), 0.01);
  assert.equal(routePrice('تصنيع غذائي', 1000, 'خيار'), 500);
});

test('النشر يضع الكمية كلها في مرحلة واحدة بلا تقسيم ولا طلب مصطنع', () => {
  const state = publish({ checklist: { ...EMPTY_CHECKLIST, color: true } });
  assert.equal(state.listings.length, 1);
  const listing = state.listings[0];
  assert.equal(listing.quality, 'درجة ثانية تصنيعية');
  assert.equal(listing.route, 'تصنيع غذائي');
  assert.equal(listing.stage, 'sale');
  assert.equal(listing.quantity, 10);
  assert.equal(listing.originalQuantity, 10);
  assert.equal(listing.price, 240);
  assert.equal(listing.createdAt, clock.toISOString());
  assert.equal(listing.harvestAt, clock.toISOString());
  assert.equal(listing.storage, 'ambient');
  assert.equal(listing.history.length, 1);
  assert.equal(state.orders.length, 0);
  assert.equal(state.offers.length, 0);
  const damaged = publish({ checklist: { ...EMPTY_CHECKLIST, mold: true } }).listings[0];
  assert.deepEqual([damaged.route, damaged.stage, damaged.price], ['تحويل حيوي', 'bio', 0]);
});

test('sweep لا يغيّر شيئاً قبل الحد ويعيد الكائن نفسه، ويطبق الانتقال عند الحد بالضبط', () => {
  const state = publish();
  assert.equal(sweep(state, new Date(at(24).getTime() - 1)), state);
  const moved = sweep(state, at(24));
  const listing = moved.listings[0];
  assert.deepEqual([listing.route, listing.stage, listing.price], ['خيري', 'donation', 0]);
  assert.equal(listing.history.length, 2);
  assert.equal(listing.history[1].at, at(24).toISOString());
  assert.equal(listing.quantity, 10);
  assert.equal(sweep(moved, at(24)), moved, 'idempotent');
  assert.equal(hoursLeft(listing, at(30)), 18);
});

test('القفز عبر مرحلتين يسجل الانتقالين بتوقيتي الحدين لا بوقت التشغيل', () => {
  const moved = sweep(publish(), at(100));
  const listing = moved.listings[0];
  assert.equal(listing.stage, 'bio');
  assert.equal(listing.route, 'تحويل حيوي');
  assert.equal(listing.price, 0);
  assert.deepEqual(listing.history.map(change => [change.stage, change.at]), [
    ['sale', clock.toISOString()], ['donation', at(24).toISOString()], ['bio', at(48).toISOString()],
  ]);
  assert.equal(hoursLeft(listing, at(100)), null);
});

test('الانتقال ينهي العروض المعلقة على المسار السابق ولا يمس الطلبات المقبولة', () => {
  let state = publish();
  state = ok(state, { type: 'offer', listingId: 'DEMO-LST-0001', quantity: 2, price: 1100, kind: 'offer' }, at(1));
  state = ok(state, { type: 'offer', listingId: 'DEMO-LST-0001', quantity: 3, price: 1150, kind: 'purchase' }, at(2));
  state = ok(state, { type: 'decide', offerId: 'DEMO-OFFER-0002', decision: 'accept' }, at(3));
  const moved = sweep(state, at(25));
  assert.equal(moved.offers[0].status, 'expired');
  assert.equal(moved.offers[0].decidedAt, at(24).toISOString());
  assert.equal(moved.offers[1].status, 'accepted');
  assert.equal(moved.orders[0].route, 'بيع مباشر طازج');
  assert.equal(moved.orders[0].price, 1150);
  assert.equal(moved.listings[0].quantity, 7);
  // قبول العرض المنتهي بعد الانتقال مرفوض برسالة واضحة.
  const outcome = applyAction(state, { type: 'decide', offerId: 'DEMO-OFFER-0001', decision: 'accept' }, at(25));
  assert.equal(outcome.result.ok, false);
  assert.match(outcome.result.ok ? '' : outcome.result.error, /انتهت صلاحية/);
  assert.equal(outcome.state.offers[0].status, 'expired', 'the due transition is persisted even on failure');
});

test('التبرع والتحويل الحيوي: طلب استلام بسعر صفر فقط، بلا عرض سعر', () => {
  let state = sweep(publish(), at(24));
  no(state, { type: 'offer', listingId: 'DEMO-LST-0001', quantity: 1, price: 100, kind: 'purchase' }, at(24));
  no(state, { type: 'offer', listingId: 'DEMO-LST-0001', quantity: 1, price: 0, kind: 'offer' }, at(24));
  state = ok(state, { type: 'offer', listingId: 'DEMO-LST-0001', quantity: 1, price: 0, kind: 'purchase' }, at(24));
  assert.equal(state.offers[0].route, 'خيري');
  const bio = sweep(publish(), at(48));
  no(bio, { type: 'offer', listingId: 'DEMO-LST-0001', quantity: 1, price: 240, kind: 'purchase' }, at(48));
  no(bio, { type: 'offer', listingId: 'DEMO-LST-0001', quantity: 1, price: 0, kind: 'offer' }, at(48));
  let free = ok(bio, { type: 'offer', listingId: 'DEMO-LST-0001', quantity: 1, price: 0, kind: 'purchase' }, at(48));
  assert.equal(free.offers[0].route, 'تحويل حيوي');
  free = ok(free, { type: 'decide', offerId: 'DEMO-OFFER-0001', decision: 'accept' }, at(48));
  free = deliver(free, 'DEMO-ORDER-0001', at(49));
  free = ok(free, { type: 'advance', orderId: 'DEMO-ORDER-0001', event: 'confirm' }, at(49));
  assert.equal(free.ledger.length, 0, 'no ledger for a no-payment handover');
});

test('الساعة التجريبية تقدّم الوقت وتطبق الانتقالات ضمن حدود صارمة', () => {
  let state = publish();
  state = ok(state, { type: 'advanceClock', hours: 24 });
  assert.equal(state.clockOffsetMinutes, 1440);
  assert.equal(state.listings[0].stage, 'donation');
  assert.equal(effectiveNow(state, clock).toISOString(), at(24).toISOString());
  for (const hours of [0, -1, 1.5, 73, Number.NaN]) no(state, { type: 'advanceClock', hours });
  // الأوقات الجديدة تُختم بالوقت التجريبي.
  state = ok(state, { type: 'offer', listingId: 'DEMO-LST-0001', quantity: 1, price: 0, kind: 'purchase' });
  assert.equal(state.offers[0].createdAt, at(24).toISOString());
  let capped = empty();
  for (let index = 0; index < 20; index++) capped = ok(capped, { type: 'advanceClock', hours: 72 });
  assert.equal(capped.clockOffsetMinutes, MAX_CLOCK_OFFSET_MINUTES);
  no(capped, { type: 'advanceClock', hours: 1 });
  assert.equal(ok(capped, { type: 'reset' }).clockOffsetMinutes, 0);
});

test('إلغاء طلب بعد الانتقال يعيد الكمية إلى المرحلة الحالية للإدراج', () => {
  let state = acceptedOrder(2);
  state = ok(state, { type: 'cancel', orderId: 'DEMO-ORDER-0001' }, at(30));
  assert.equal(state.listings[0].stage, 'donation');
  assert.equal(state.listings[0].quantity, 10);
  assert.equal(state.orders[0].status, 'cancelled');
  assert.equal(state.orders[0].closedAt, at(30).toISOString());
});

test('تواريخ مدنية صحيحة وكبيسة وحدود الكمية والمنطقة والأسعار وقائمة الفحص', () => {
  assert.deepEqual(validateListing(input, clock), {});
  const bad = (change: Partial<ListingInput> | Record<string, unknown>, key: string) =>
    assert.ok(key in validateListing({ ...input, ...change } as ListingInput, clock), `${key}: ${JSON.stringify(change)}`);
  bad({ quantity: 0.09 }, 'quantity');
  bad({ quantity: 200.001 }, 'quantity');
  bad({ quantity: 1.0001 }, 'quantity');
  bad({ quantity: 1e9 }, 'quantity');
  bad({ price: 0 }, 'price');
  bad({ price: 1.001 }, 'price');
  bad({ region: '   ' }, 'region');
  bad({ region: 'ا'.repeat(81) }, 'region');
  bad({ harvestDate: '2020-02-30' }, 'harvestDate');
  bad({ harvestDate: '2024-03-01' }, 'harvestDate');
  bad({ pickupDate: '2024-02-28', harvestDate: '2024-02-27' }, 'pickupDate');
  bad({ crop: 'قمح' }, 'crop');
  bad({ checklist: { cracks: true } }, 'checklist');
  bad({ checklist: null }, 'checklist');
  assert.deepEqual(validateListing({ ...input, quantity: 200, price: 0.01 }, clock), {});
  assert.ok('harvestDate' in validateListing(input, new Date(Number.NaN)));
});

test('يُحدد يوم الاستلام حسب توقيت السعودية لا توقيت جهاز التشغيل', () => {
  // 21:30 UTC on 29 Feb = 00:30 on 1 Mar in Riyadh.
  const late = new Date('2024-02-29T21:30:00Z');
  assert.ok('pickupDate' in validateListing({ ...input, pickupDate: '2024-02-29' }, late));
  assert.deepEqual(validateListing({ ...input, harvestDate: '2024-03-01', harvestTime: '00:15', pickupDate: '2024-03-01' }, late), {});
});

test('بذرة محلية متماسكة ولا تشارك بيانات قابلة للتغيير بين مثيلين', () => {
  const first = initialState(clock);
  const second = initialState(clock);
  assert.equal(first.version, 3);
  assert.equal(first.clockOffsetMinutes, 0);
  assert.equal(first.listings.length, 1);
  assert.equal(first.listings[0].stage, 'sale');
  assert.equal(first.offers.length, 2);
  assert.ok(first.offers.reduce((sum, offer) => sum + offer.quantity, 0) > first.listings[0].quantity, 'seed offers compete');
  first.listings[0].checklist.mold = true;
  assert.equal(second.listings[0].checklist.mold, false);
});

test('عرض مؤقت بلا حجز، والقبول فقط يخفض المخزون وينهي العروض التي لم تعد تكفيها الكمية', () => {
  let state = initialState(clock);
  assert.equal(state.listings[0].quantity, 7);
  state = ok(state, { type: 'decide', offerId: 'DEMO-OFFER-0002', decision: 'accept' }, at(1));
  assert.equal(state.listings[0].quantity, 2);
  assert.equal(state.offers[0].status, 'expired');
  assert.equal(state.offers[0].decidedAt, at(1).toISOString());
  assert.equal(state.offers[1].decidedAt, at(1).toISOString());
  no(state, { type: 'decide', offerId: 'DEMO-OFFER-0002', decision: 'accept' });
  no(state, { type: 'offer', listingId: 'DEMO-LST-0001', quantity: 2.001, price: 900, kind: 'offer' });
  no(state, { type: 'offer', listingId: 'missing', quantity: 1, price: 900, kind: 'offer' });
  const rejected = ok(initialState(clock), { type: 'decide', offerId: 'DEMO-OFFER-0001', decision: 'reject' });
  assert.equal(rejected.offers[0].status, 'rejected');
  assert.equal(rejected.listings[0].quantity, 7);
});

test('حجز السعة يمنع التجاوز والتكرار، وتسلسل الشحن يسجل أوقات كل مرحلة', () => {
  let state = acceptedOrder(2);
  no(state, { type: 'advance', orderId: 'DEMO-ORDER-0001', event: 'start' });
  no(state, { type: 'book', orderId: 'DEMO-ORDER-0001', truckId: 'missing' });
  state = ok(state, { type: 'book', orderId: 'DEMO-ORDER-0001', truckId: 'DEMO-TRUCK-0001' }, at(1));
  assert.equal(remainingCapacity(state, 'DEMO-TRUCK-0001'), 18);
  no(state, { type: 'book', orderId: 'DEMO-ORDER-0001', truckId: 'DEMO-TRUCK-0001' });
  no(state, { type: 'advance', orderId: 'DEMO-ORDER-0001', event: 'arrive' });
  state = ok(state, { type: 'advance', orderId: 'DEMO-ORDER-0001', event: 'start' }, at(2));
  no(state, { type: 'advance', orderId: 'DEMO-ORDER-0001', event: 'confirm' });
  state = ok(state, { type: 'advance', orderId: 'DEMO-ORDER-0001', event: 'arrive' }, at(3));
  state = ok(state, { type: 'advance', orderId: 'DEMO-ORDER-0001', event: 'confirm' }, at(4));
  const order = state.orders[0];
  assert.deepEqual([order.status, order.startedAt, order.deliveredAt, order.closedAt],
    ['confirmed', at(2).toISOString(), at(3).toISOString(), at(4).toISOString()]);
  assert.deepEqual(state.ledger.map(entry => [entry.gross, entry.commission, entry.net]), [[2400, 120, 2280]]);
  no(state, { type: 'advance', orderId: 'DEMO-ORDER-0001', event: 'confirm' });
  assert.equal(remainingCapacity(state, 'DEMO-TRUCK-0001'), 18, 'completed bookings stay reserved for the single trip');
});

test('التبرع المؤكد لا ينتج أي قيد مالي، ويظل يتطلب الحجز والوصول', () => {
  let state = sweep(publish(), at(24));
  state = ok(state, { type: 'offer', listingId: 'DEMO-LST-0001', quantity: 0.01, price: 0, kind: 'purchase' }, at(24));
  state = ok(state, { type: 'decide', offerId: 'DEMO-OFFER-0001', decision: 'accept' }, at(24));
  no(state, { type: 'advance', orderId: 'DEMO-ORDER-0001', event: 'confirm' }, at(24));
  state = deliver(state, 'DEMO-ORDER-0001', at(25));
  state = ok(state, { type: 'advance', orderId: 'DEMO-ORDER-0001', event: 'confirm' }, at(25));
  assert.equal(state.orders[0].status, 'confirmed');
  assert.equal(state.ledger.length, 0);
});

test('بلاغ عدم المطابقة بعد الوصول فقط، بلا قيد مالي، ويمنع التأكيد اللاحق', () => {
  let state = acceptedOrder(2);
  no(state, { type: 'dispute', orderId: 'DEMO-ORDER-0001', issue: 'عفن ظاهر' });
  state = deliver(state, 'DEMO-ORDER-0001');
  no(state, { type: 'dispute', orderId: 'DEMO-ORDER-0001', issue: '  ' });
  no(state, { type: 'dispute', orderId: 'DEMO-ORDER-0001', issue: 'ا'.repeat(301) });
  no(state, { type: 'dispute', orderId: 'missing', issue: 'عفن ظاهر' });
  state = ok(state, { type: 'dispute', orderId: 'DEMO-ORDER-0001', issue: '  عفن أعلى من المعلن  ' }, at(5));
  assert.equal(state.orders[0].status, 'disputed');
  assert.equal(state.orders[0].issue, 'عفن أعلى من المعلن');
  assert.equal(state.orders[0].closedAt, at(5).toISOString());
  assert.equal(state.ledger.length, 0);
  no(state, { type: 'advance', orderId: 'DEMO-ORDER-0001', event: 'confirm' });
  no(state, { type: 'cancel', orderId: 'DEMO-ORDER-0001' });
  assert.equal(remainingCapacity(state, 'DEMO-TRUCK-0001'), 18);
});

test('لا يقبل عرضاً أكبر من الشاحنة، وإلغاء الطلب قبل النقل يعيد المخزون والسعة مرة واحدة', () => {
  let state = publish({ quantity: 40 });
  no(state, { type: 'offer', listingId: 'DEMO-LST-0001', quantity: 20.001, price: 1200, kind: 'purchase' });
  state = ok(state, { type: 'offer', listingId: 'DEMO-LST-0001', quantity: 20, price: 1200, kind: 'purchase' });
  state = ok(state, { type: 'decide', offerId: 'DEMO-OFFER-0001', decision: 'accept' });
  state = ok(state, { type: 'book', orderId: 'DEMO-ORDER-0001', truckId: 'DEMO-TRUCK-0001' });
  assert.equal(remainingCapacity(state, 'DEMO-TRUCK-0001'), 0);
  state = ok(state, { type: 'cancel', orderId: 'DEMO-ORDER-0001' });
  assert.equal(state.listings[0].quantity, 40);
  assert.equal(remainingCapacity(state, 'DEMO-TRUCK-0001'), 20);
  no(state, { type: 'cancel', orderId: 'DEMO-ORDER-0001' });
});

test('تقريب العمولة لنصف هللة إلى هللة والحفاظ على تساوي الصافي', () => {
  let state = acceptedOrder(0.001, 10.1); // 1.01 هللة إجمالي → 1 هللة، العمولة 0.05 هللة → 0.
  state = deliver(state, 'DEMO-ORDER-0001');
  state = ok(state, { type: 'advance', orderId: 'DEMO-ORDER-0001', event: 'confirm' });
  const [entry] = state.ledger;
  assert.equal(entry.gross, 0.01);
  assert.equal(entry.commission, 0);
  assert.equal(entry.net, 0.01);
  let other = acceptedOrder(0.1, 1.05); // 10.5 هللة → 11، العمولة 0.55 → 1 هللة.
  other = deliver(other, 'DEMO-ORDER-0001');
  other = ok(other, { type: 'advance', orderId: 'DEMO-ORDER-0001', event: 'confirm' });
  assert.deepEqual([other.ledger[0].gross, other.ledger[0].commission, other.ledger[0].net], [0.11, 0.01, 0.1]);
});

test('إجراء غير معروف أو وقت غير صالح لا يغير الحالة', () => {
  const state = publish();
  assert.equal(no(state, { type: 'unknown' } as unknown as DemoAction), state);
  assert.equal(no(state, { type: 'publish', input }, new Date(Number.NaN)), state);
});

test('النوافذ تبدأ من القطف: إدراج متأخر يُنشر مباشرة في التبرع بتاريخ انتقال سابق للنشر', () => {
  const late = ok(empty(), { type: 'publish', input: { ...input, pickupDate: '2024-03-03' } }, at(30));
  const listing = late.listings[0];
  assert.equal(listing.stage, 'donation');
  assert.equal(listing.route, 'خيري');
  assert.deepEqual(listing.history.map(change => [change.stage, change.at]), [['sale', clock.toISOString()], ['donation', at(24).toISOString()]]);
  assert.equal(listing.createdAt, at(30).toISOString());
  const gone = ok(empty(), { type: 'publish', input: { ...input, harvestDate: '2024-02-27', pickupDate: '2024-02-29' } });
  assert.equal(gone.listings[0].stage, 'bio');
});

test('ظروف الحفظ تغيّر النوافذ، والتبريد لا يقصّرها أبداً', () => {
  for (const crop of CROPS) {
    const { ambient, cold } = CROP_CONFIG[crop].windows;
    assert.ok(cold.saleHours >= ambient.saleHours && cold.donationHours >= ambient.donationHours, crop);
    assert.ok(CROP_CONFIG[crop].windowEvidence.length > 40 && CROP_CONFIG[crop].priceEvidence.length > 40, crop);
  }
  const cold = ok(empty(), { type: 'publish', input: { ...input, storage: 'cold' } });
  assert.equal(sweep(cold, at(47)).listings[0].stage, 'sale');
  assert.equal(sweep(cold, at(48)).listings[0].stage, 'donation');
});

test('حواجز الأدلة: لا تتجاوز نهاية التبرع الحدود الموثقة للمحاصيل سريعة التلف', () => {
  const W = (crop: (typeof CROPS)[number]) => CROP_CONFIG[crop].windows;
  assert.ok(W('طماطم').cold.donationHours <= 5 * 24, 'ripe tomato 3–5 days at 7–10°C (WFLO)');
  assert.ok(W('طماطم').ambient.donationHours <= W('طماطم').cold.donationHours / 2, 'ambient heat shortens tomato life');
  assert.ok(W('خيار').cold.donationHours < 14 * 24, 'cucumber < 14 days at 10–12.5°C (UC Davis)');
  assert.ok(W('خيار').ambient.donationHours <= 4 * 24, '2–3 days market life at room temperature (secondary review)');
  assert.ok(W('ورقيات').cold.donationHours < 14 * 24, 'lettuce ≈ 14 days at 5°C (UC Davis)');
  assert.ok(W('ورقيات').ambient.donationHours <= 48, 'yellowing within 1–2 days at ambient (UC Davis)');
  assert.ok(W('بطاطس').ambient.donationHours <= 30 * 24, 'about 1 month at 30°C');
  assert.equal(CROP_CONFIG['طماطم'].processingFactor, 0.2);
});

test('وقت القطف بتوقيت الرياض: تحويل دقيق، ورفض المستقبل والتنسيق الخاطئ', () => {
  assert.equal(harvestInstant('2024-02-29', '20:30'), clock.toISOString());
  assert.equal(harvestInstant('2024-03-01', '00:15'), '2024-02-29T21:15:00.000Z');
  assert.equal(harvestInstant('2024-02-30', '10:00'), null);
  assert.equal(harvestInstant('2024-02-29', '24:00'), null);
  assert.deepEqual(riyadhParts(clock), { date: '2024-02-29', time: '20:30' });
  assert.ok('harvestTime' in validateListing({ ...input, harvestTime: '20:31' }, clock), 'one minute in the future');
  assert.deepEqual(validateListing({ ...input, harvestTime: '20:30' }, clock), {});
  assert.ok('harvestTime' in validateListing({ ...input, harvestTime: '8:30' }, clock));
  assert.ok('storage' in validateListing({ ...input, storage: 'frozen' as never }, clock));
});
