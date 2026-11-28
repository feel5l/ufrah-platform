import assert from 'node:assert/strict';
import test from 'node:test';
import { makeBackup, parseBackup } from '../src/lib/backup.ts';
import { initialState } from '../src/lib/demo-logic.ts';
import { getFarmJourney } from '../src/lib/farm-journey.ts';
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
  const passport = {
    maturity: 'crop-appropriate', temperatureC: 22, temperatureSource: 'declared',
    storageEvidence: '', transportHours: 1, recipientEligible: true, recipientEvidence: 'سيناريو اختبار',
    bioFacilityAccepted: false, source: 'سيناريو', evidence: '', mode: 'simulation', checkedAt: now.toISOString(),
  } as const;
  const eligible = safeApplyAction(state, { type: 'passport', listingId: listing.id, data: passport }, now).state;
  assert.equal(getFarmJourney(eligible, listing.id, now)?.priority.level, 'normal');
  const nearEnd = new Date(Date.parse(listing.harvestAt) + 19 * 3600000);
  assert.equal(getFarmJourney(eligible, listing.id, nearEnd)?.priority.level, 'urgent');
  const held = safeApplyAction(eligible, {
    type: 'passport', listingId: listing.id, data: { ...passport, storageChanged: true },
  }, nearEnd).state;
  assert.equal(getFarmJourney(held, listing.id, nearEnd)?.decision.status, 'review');
  assert.equal(getFarmJourney(held, listing.id, nearEnd)?.priority.level, 'hold');
  assert.equal(held.listings[0].quantity, listing.quantity);
  assert.equal(safeApplyAction(held, { type: 'decide', offerId: held.offers[0].id, decision: 'accept' }, nearEnd).result.ok, false);
});
