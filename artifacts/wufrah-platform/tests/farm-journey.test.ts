import assert from 'node:assert/strict';
import test from 'node:test';
import { makeBackup, parseBackup } from '../src/lib/backup.ts';
import { initialState, remainingCapacity } from '../src/lib/demo-logic.ts';
import { getFarmJourney } from '../src/lib/farm-journey.ts';
import { calculateEconomics } from '../src/lib/economics.ts';
import { EMPTY_COSTS } from '../src/lib/competition-types.ts';
import { isValidStoredState } from '../src/lib/demo-validation.ts';
import { safeApplyAction } from '../src/lib/safe-actions.ts';

const now = new Date('2026-11-28T09:00:00Z');
const eligiblePassport = {
    maturity: 'crop-appropriate', temperatureC: 22, temperatureSource: 'declared',
    storageEvidence: '', transportHours: 1, recipientEligible: true, recipientEvidence: 'سيناريو اختبار',
    bioFacilityAccepted: false, source: 'سيناريو', evidence: '', mode: 'simulation', checkedAt: now.toISOString(),
  } as const;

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


test('يعيد الإدراج معرف الدفعة الجديدة ويحفظ لقطة المزرعة وصورة محلية اختيارية', () => {
  const legacy = initialState(now);
  const profile = safeApplyAction(legacy, { type: 'saveFarmProfile', name: 'مزرعة الاختبار', region: 'القصيم' }, now).state;
  const photo = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j50cAAAAASUVORK5CYII=';
  const input = {
    crop: 'طماطم', checklist: { cracks: false, mold: false, softness: false, color: false, insects: false },
    quantity: 7, price: 225, region: 'القصيم', harvestDate: '2026-11-28', harvestTime: '11:00', storage: 'ambient',
    pickupDate: '2026-11-29', farmId: profile.farmProfile!.id, photo,
  } as const;
  const published = safeApplyAction(profile, { type: 'publish', input }, now);
  assert.equal(published.result.ok, true);
  if (!published.result.ok) return;
  const listing = published.state.listings.at(-1)!;
  assert.equal(published.result.listingId, listing.id);
  assert.equal(listing.farmId, profile.farmProfile?.id);
  assert.equal(listing.farm, 'مزرعة الاختبار');
  assert.equal(listing.photo, photo);
  assert.equal(isValidStoredState(published.state), true);
  assert.equal(isValidStoredState({ ...published.state, farmProfile: undefined }), false);

  const rejected = safeApplyAction(profile, { type: 'publish', input: { ...input, photo: 'data:image/svg+xml;base64,PHN2Zz4=' } }, now);
  assert.equal(rejected.result.ok, false);
  assert.deepEqual(rejected.state.listings, profile.listings);
});

test('يرفع اقتراب النافذة أولوية التصريف ويوقفها عند تغير الحفظ', () => {
  const state = initialState(now);
  const listing = state.listings[0];
  const eligible = safeApplyAction(state, { type: 'passport', listingId: listing.id, data: eligiblePassport }, now).state;
  assert.equal(getFarmJourney(eligible, listing.id, now)?.priority.level, 'normal');
  const nearEnd = new Date(Date.parse(listing.harvestAt) + 19 * 3600000);
  assert.equal(getFarmJourney(eligible, listing.id, nearEnd)?.priority.level, 'urgent');
  const held = safeApplyAction(eligible, {
    type: 'passport', listingId: listing.id, data: { ...eligiblePassport, storageChanged: true },
  }, nearEnd).state;
  assert.equal(getFarmJourney(held, listing.id, nearEnd)?.decision.status, 'review');
  assert.equal(getFarmJourney(held, listing.id, nearEnd)?.priority.level, 'hold');
  assert.equal(held.listings[0].quantity, listing.quantity);
  assert.equal(safeApplyAction(held, { type: 'decide', offerId: held.offers[0].id, decision: 'accept' }, nearEnd).result.ok, false);
});

test('يربط العرض بمصدر المطابقة ويخصم المقدار المقبول جزئيًا مرة واحدة', () => {
  const seed = initialState(now);
  const listing = seed.listings[0];
  const ready = safeApplyAction(seed, { type: 'passport', listingId: listing.id, data: eligiblePassport }, now).state;
  const candidate = {
    id: 'candidate-1', name: 'جهة اختبار', source: 'scenario', reference: 'سيناريو الاختبار',
    quantity: 5, capacity: 7, transportHours: 1, distanceKm: null, totalCost: 40, offeredPrice: 225,
    eligible: true, storageSuitable: true,
  } as const;
  const requested = safeApplyAction(ready, {
    type: 'offer', listingId: listing.id, quantity: 5, price: 225, kind: 'offer', candidate,
  }, now);
  assert.equal(requested.result.ok, true);
  const offer = requested.state.offers.at(-1)!;
  assert.equal(offer.origin?.name, candidate.name);
  assert.equal(requested.state.listings[0].quantity, 7);
  const rejected = safeApplyAction(requested.state, { type: 'decide', offerId: offer.id, decision: 'accept', acceptQuantity: 6 }, now);
  assert.equal(rejected.result.ok, false);
  const accepted = safeApplyAction(requested.state, { type: 'decide', offerId: offer.id, decision: 'accept', acceptQuantity: 4 }, now);
  assert.equal(accepted.result.ok, true);
  assert.equal(accepted.state.orders[0].quantity, 4);
  assert.equal(accepted.state.offers.at(-1)?.acceptedQuantity, 4);
  assert.equal(accepted.state.listings[0].quantity, 3);
  assert.equal(isValidStoredState(accepted.state), true);
  const duplicate = safeApplyAction(accepted.state, { type: 'decide', offerId: offer.id, decision: 'accept', acceptQuantity: 4 }, now);
  assert.equal(duplicate.result.ok, false);
  assert.equal(duplicate.state.orders.length, 1);
  assert.equal(duplicate.state.listings[0].quantity, 3);
});

function readyGuidedOrder() {
  const profile = safeApplyAction(initialState(now), { type: 'saveFarmProfile', name: 'مزرعة اختبار', region: 'القصيم' }, now).state;
  const published = safeApplyAction(profile, { type: 'publish', input: {
    crop: 'طماطم', checklist: { cracks: false, mold: false, softness: false, color: false, insects: false },
    quantity: 7, price: 225, region: 'القصيم', harvestDate: '2026-11-28', harvestTime: '11:00',
    storage: 'ambient', pickupDate: '2026-11-28', farmId: profile.farmProfile!.id,
  } }, now);
  assert.ok(published.result.ok && published.result.listingId);
  const listingId = published.result.listingId;
  const ready = safeApplyAction(published.state, { type: 'passport', listingId, data: eligiblePassport }, now).state;
  const offered = safeApplyAction(ready, { type: 'offer', listingId, quantity: 4, price: 225, kind: 'offer' }, now).state;
  const accepted = safeApplyAction(offered, { type: 'decide', offerId: offered.offers.at(-1)!.id, decision: 'accept' }, now);
  assert.equal(accepted.result.ok, true);
  return { state: accepted.state, listingId, orderId: accepted.state.orders[0].id, truckId: accepted.state.trucks[0].id };
}

test('يحجز سعة الشحنة الموجهة ولا يبدأ النقل قبل التجهيز', () => {
  const fixture = readyGuidedOrder();
  const { orderId, truckId } = fixture;
  const earlyPrepare = safeApplyAction(fixture.state, { type: 'prepare', orderId }, now);
  assert.equal(earlyPrepare.result.ok, false);
  const booked = safeApplyAction(fixture.state, { type: 'book', orderId, truckId }, now).state;
  assert.equal(remainingCapacity(booked, truckId), 16);
  const earlyStart = safeApplyAction(booked, { type: 'advance', orderId, event: 'start' }, now);
  assert.equal(earlyStart.result.ok, false);
  const prepared = safeApplyAction(booked, { type: 'prepare', orderId }, now);
  assert.equal(prepared.result.ok, true);
  assert.equal(prepared.state.orders[0].preparedAt, now.toISOString());
  assert.equal(safeApplyAction(prepared.state, { type: 'prepare', orderId }, now).result.ok, false);
  const started = safeApplyAction(prepared.state, { type: 'advance', orderId, event: 'start' }, now);
  assert.equal(started.result.ok, true);
  assert.equal(isValidStoredState(started.state), true);
  const cancelled = safeApplyAction(prepared.state, { type: 'cancel', orderId }, now);
  assert.equal(cancelled.result.ok, true);
  assert.equal(remainingCapacity(cancelled.state, truckId), 20);
  assert.equal(cancelled.state.listings.at(-1)?.quantity, 7);
  assert.equal(safeApplyAction(cancelled.state, { type: 'cancel', orderId }, now).result.ok, false);
});

function deliveredGuidedOrder() {
  const fixture = readyGuidedOrder();
  const { orderId, truckId } = fixture;
  let working = fixture.state;
  for (const action of [
    { type: 'book', orderId, truckId }, { type: 'prepare', orderId },
    { type: 'advance', orderId, event: 'start' }, { type: 'advance', orderId, event: 'arrive' },
  ] as const) {
    const result = safeApplyAction(working, action, now);
    assert.equal(result.result.ok, true);
    working = result.state;
  }
  return { ...fixture, state: working };
}

test('سجل الاستلام يربط المطابقة بقيد واحد ويمنع التجاوز وتكرار الإغلاق', () => {
  const fixture = deliveredGuidedOrder();
  const { orderId } = fixture;
  const request = { type: 'recordReceipt', orderId, input: { outcome: 'match', observedQuantity: 4, acceptedQuantity: 4, note: '' } } as const;
  const premature = readyGuidedOrder();
  assert.equal(safeApplyAction(premature.state, { ...request, orderId: premature.orderId }, now).result.ok, false);
  assert.equal(safeApplyAction(fixture.state, { type: 'advance', orderId, event: 'confirm' }, now).result.ok, false);
  assert.equal(safeApplyAction(fixture.state, { ...request, input: { ...request.input, observedQuantity: 3 } }, now).result.ok, false);
  const result = safeApplyAction(fixture.state, request, now);
  assert.equal(result.result.ok, true);
  assert.equal(result.state.orders[0].status, 'confirmed');
  assert.equal(result.state.orders[0].receipt?.observedQuantity, 4);
  assert.equal(result.state.ledger.length, 1);
  assert.equal(result.state.ledger[0].net, 855);
  assert.equal(isValidStoredState(result.state), true);
  assert.equal(safeApplyAction(result.state, request, now).result.ok, false);
});

test('يحفظ الرفض الجزئي مع البلاغ دون قيد أو إعادة الكمية للمخزون', () => {
  const fixture = deliveredGuidedOrder();
  const result = safeApplyAction(fixture.state, {
    type: 'recordReceipt', orderId: fixture.orderId,
    input: { outcome: 'dispute', observedQuantity: 4, acceptedQuantity: 3.5, note: 'عدم مطابقة افتراضي' },
  }, now);
  assert.equal(result.result.ok, true);
  assert.equal(result.state.orders[0].status, 'disputed');
  assert.equal(result.state.orders[0].receipt?.acceptedQuantity, 3.5);
  assert.equal(result.state.ledger.length, 0);
  assert.equal(result.state.listings.at(-1)?.quantity, 3);
  assert.equal(isValidStoredState(result.state), true);
});

test('يتطابق تقريب نصف الهللة بين قيد الطلب وحساب الاقتصاد', () => {
  const quote = calculateEconomics(1.005, 1, EMPTY_COSTS);
  assert.equal(quote.gross, 1.01);
});

test('يفصل تقرير الدفعة المتبقي والاستلام والقيد والصافي بعد التكاليف', async () => {
  const { exportBatchSettlement, getBatchSettlement } = await import('../src/lib/batch-settlement.ts');
  const fixture = deliveredGuidedOrder();
  const orderId = fixture.orderId;
  const closed = safeApplyAction(fixture.state, {
    type: 'recordReceipt', orderId, input: { outcome: 'match', observedQuantity: 4, acceptedQuantity: 4, note: '' },
  }, now).state;
  const awaitingCosts = getBatchSettlement(closed, fixture.listingId)!;
  assert.equal(awaitingCosts.impact.confirmedTons, 4);
  assert.equal(awaitingCosts.impact.remainingTons, 3);
  assert.equal(awaitingCosts.impact.netAfterCosts, null);
  const costed = safeApplyAction(closed, {
    type: 'costs', orderId, data: {
      ...EMPTY_COSTS, transport: 100, sorting: 0, packaging: 0, cooling: 0, storage: 0, fees: 0, other: 0,
    },
  }, now).state;
  const settled = getBatchSettlement(costed, fixture.listingId)!;
  assert.equal(settled.lines[0].ledger?.net, 855);
  assert.equal(settled.lines[0].operationalNet, 755);
  assert.equal(settled.impact.netAfterCosts, 755);
  assert.equal(settled.impact.avoidedWaste, null);
  const csv = exportBatchSettlement({ ...settled, listing: { ...settled.listing, farm: '=1+1' } });
  assert.deepEqual([...new TextEncoder().encode(csv).slice(0, 3)], [0xef, 0xbb, 0xbf]);
  assert.ok(csv.includes(`"'=1+1"`));
});

test('لا يقبل عرض مرشح بعد استعادة النسخة إذا صار زمنه أطول من النافذة', () => {
  const seed = initialState(now);
  const listing = seed.listings[0];
  const ready = safeApplyAction(seed, { type: 'passport', listingId: listing.id, data: eligiblePassport }, now).state;
  const candidate = {
    id: 'lateness-check', name: 'جهة افتراضية', source: 'scenario', reference: 'اختبار التأخر',
    quantity: 4, capacity: 7, transportHours: 4, distanceKm: null, totalCost: 0, offeredPrice: 225,
    eligible: true, storageSuitable: true,
  } as const;
  const offered = safeApplyAction(ready, { type: 'offer', listingId: listing.id, quantity: 4, price: 225, kind: 'offer', candidate }, now);
  assert.equal(offered.result.ok, true);
  const restored = parseBackup(JSON.stringify(makeBackup(offered.state, now))).state;
  const late = new Date(Date.parse(listing.harvestAt) + 21 * 3_600_000);
  const outcome = safeApplyAction(restored, { type: 'decide', offerId: restored.offers.at(-1)!.id, decision: 'accept' }, late);
  assert.equal(outcome.result.ok, false);
  assert.equal(outcome.state.orders.length, 0);
  assert.equal(outcome.state.listings[0].quantity, 7);
});

test('لا تستعيد نسخة تجرّد الطلب الموجّه من شرط تجهيز الشحنة والاستلام', () => {
  const fixture = readyGuidedOrder();
  const state = { ...fixture.state, orders: fixture.state.orders.map(order => ({ ...order, guided: undefined })) };
  assert.equal(isValidStoredState(state), false);
});

test('يعرض الرصد ومبلغ الطلب المختلف عليه دون احتسابهما قيدًا أو وزنًا مؤكدًا', async () => {
  const { exportBatchSettlement, getBatchSettlement } = await import('../src/lib/batch-settlement.ts');
  const fixture = deliveredGuidedOrder();
  const withoutReceipt = getBatchSettlement(fixture.state, fixture.listingId)!;
  assert.equal(withoutReceipt.impact.receivedTons, 0);
  assert.equal(withoutReceipt.impact.arrivalWithoutReceiptTons, 4);
  const outcome = safeApplyAction(fixture.state, {
    type: 'recordReceipt', orderId: fixture.orderId,
    input: { outcome: 'dispute', observedQuantity: 0, acceptedQuantity: 0, note: 'لم يصل وزن مطابق' },
  }, now);
  assert.equal(outcome.result.ok, true);
  const report = getBatchSettlement(outcome.state, fixture.listingId)!;
  assert.equal(report.impact.receivedTons, 0);
  assert.equal(report.impact.confirmedTons, 0);
  assert.equal(report.lines[0].disputedGross, 900);
  assert.equal(report.lines[0].ledger, undefined);
  assert.match(exportBatchSettlement(report), /"900","محاكاة"/);
});
