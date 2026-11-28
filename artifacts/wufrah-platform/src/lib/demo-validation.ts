import { CHECKLIST_ITEMS, gradeFromChecklist, harvestInstant, isZeroPriceRoute, listingPlan, MAX_CLOCK_OFFSET_MINUTES } from './demo-logic.ts';
import { validPassport } from './cascade-engine.ts';
import { validReceiptInput } from './receipt.ts';
import { validListingPhoto } from './listing-photo.ts';
import { settlementAmounts, validCosts } from './economics.ts';
import type { Checklist, DemoState, Destination, FarmProfile, LedgerEntry, Listing, Offer, Order, RouteChange, Truck } from './demo-types';

// This validates a local snapshot for consistency; it is not an authenticity or security check.
const crops = new Set(['طماطم', 'تمور', 'خيار', 'بطاطس', 'ورقيات']);
const qualities = new Set(['درجة أولى ممتازة', 'درجة ثانية تصنيعية', 'تالف / مخلفات حصاد']);
const routes = new Set(['بيع مباشر طازج', 'تصنيع غذائي', 'خيري', 'تحويل حيوي']);
const stages = new Set(['sale', 'donation', 'bio']);
const storages = new Set(['cold', 'ambient']);
const offerKinds = new Set(['offer', 'purchase']);
const offerStatuses = new Set(['pending', 'accepted', 'rejected', 'expired']);
const orderStatuses = new Set(['accepted', 'in_transit', 'delivered', 'confirmed', 'disputed', 'cancelled']);
const MAX_QUANTITY = 200;
const MAX_PRICE = 1_000_000_000;

type RecordValue = Record<string, unknown>;
const record = (value: unknown): value is RecordValue =>
  value !== null && typeof value === 'object' && !Array.isArray(value);
const text = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0;
const optionalText = (value: unknown) => value === undefined || text(value);
const timestamp = (value: unknown): value is string => text(value) && Number.isFinite(Date.parse(value));
const optionalTimestamp = (value: unknown) => value === undefined || timestamp(value);
const member = (values: Set<string>, value: unknown): value is string =>
  typeof value === 'string' && values.has(value);
const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
function arrayOf<T>(value: unknown, check: (item: unknown) => item is T): value is T[] {
  if (!Array.isArray(value)) return false;
  // for...of visits holes as undefined, unlike Array.every.
  for (const item of value) if (!check(item)) return false;
  return true;
}

// Quantities use the same thousandth-of-a-ton precision and tolerance as demo-logic.
function quantity(value: unknown, minimum: number): value is number {
  return finite(value) && value >= minimum && value <= MAX_QUANTITY &&
    Math.abs(value - Math.round(value * 1000) / 1000) <= Number.EPSILON * Math.max(1, Math.abs(value)) * 2;
}
const toMilli = (value: number): number => Math.round(value * 1000 + Number.EPSILON * Math.abs(value * 1000));
function price(route: Destination, value: unknown): value is number {
  return finite(value) && value >= 0 && value <= MAX_PRICE && (isZeroPriceRoute(route) ? value === 0 : value > 0) &&
    Math.abs(value * 100 - Math.round(value * 100)) <= Number.EPSILON * Math.max(1, Math.abs(value * 100)) * 2;
}

function civilDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4,6}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const isLeap = (y: number) => y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0);
  // reset() can use any valid Date. Intl emits an era-less year for BCE dates,
  // and more than four digits for years after 9999, even though publish() is stricter.
  const leap = isLeap(year) || isLeap(1 - year);
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return year >= 1 && month >= 1 && month <= 12 && day >= 1 && day <= days[month - 1];
}

function isChecklist(value: unknown): value is Checklist {
  return record(value) && Object.keys(value).length === CHECKLIST_ITEMS.length &&
    CHECKLIST_ITEMS.every(item => typeof value[item.key] === 'boolean');
}
function isRouteChange(value: unknown): value is RouteChange {
  return record(value) && member(routes, value.route) && member(stages, value.stage) &&
    price(value.route as Destination, value.price) && timestamp(value.at) && text(value.reason);
}
function isListing(value: unknown): value is Listing {
  if (!record(value)) return false;
  if (value.photo !== undefined && !validListingPhoto(value.photo)) return false;
  if (value.passport !== undefined && !validPassport(value.passport)) return false;
  return text(value.id) && member(crops, value.crop) && member(qualities, value.quality) && isChecklist(value.checklist) &&
    text(value.farm) && text(value.region) && quantity(value.quantity, 0) && quantity(value.originalQuantity, 0.001) &&
    price('بيع مباشر طازج', value.basePrice) && member(routes, value.route) && member(stages, value.stage) &&
    price(value.route as Destination, value.price) && civilDate(value.harvestDate) && civilDate(value.pickupDate) &&
    value.harvestDate <= value.pickupDate && timestamp(value.createdAt) && member(storages, value.storage) &&
    typeof value.harvestTime === 'string' && timestamp(value.harvestAt) &&
    harvestInstant(value.harvestDate, value.harvestTime) === value.harvestAt && Date.parse(value.harvestAt) <= Date.parse(value.createdAt) &&
    Array.isArray(value.history) && value.history.length > 0 && arrayOf(value.history, isRouteChange);
}
function isOffer(value: unknown): value is Offer {
  if (!record(value)) return false;
  if (value.acceptedQuantity !== undefined && (value.status !== 'accepted' ||
      !quantity(value.acceptedQuantity, 0.001) || !quantity(value.quantity, 0.001) ||
      toMilli(value.acceptedQuantity) >= toMilli(value.quantity))) return false;
  const origin = value.origin;
  if (origin !== undefined && (!record(origin) || !text(origin.id) || !text(origin.name) ||
      !text(origin.reference) || !finite(origin.transportHours) || origin.transportHours < 0 ||
      origin.transportHours > 720 || !['manual', 'scenario'].includes(String(origin.source)))) return false;
  return text(value.id) && text(value.listingId) && member(crops, value.crop) && member(routes, value.route) &&
    quantity(value.quantity, 0.001) && price(value.route as Destination, value.price) &&
    member(offerKinds, value.kind) && (!isZeroPriceRoute(value.route as Destination) || value.kind === 'purchase') &&
    member(offerStatuses, value.status) && timestamp(value.createdAt) &&
    (value.status === 'pending' ? value.decidedAt === undefined : timestamp(value.decidedAt));
}
function isOrder(value: unknown): value is Order {
  if (!record(value)) return false;
  if (value.guided !== undefined && value.guided !== true) return false;
  if (value.guided && (value.status === 'confirmed' || value.status === 'disputed') && value.receipt === undefined) return false;
  if (value.receipt !== undefined) {
    const receipt = value.receipt;
    if (!record(receipt) || !finite(value.quantity) || !validReceiptInput(receipt, value.quantity) ||
        receipt.mode !== 'simulation' || !timestamp(receipt.recordedAt) || receipt.recordedAt !== value.closedAt ||
        (receipt.outcome === 'match' ? value.status !== 'confirmed' : value.status !== 'disputed' || receipt.note !== value.issue)) return false;
  }
  if (value.guided && value.startedAt !== undefined && !timestamp(value.preparedAt)) return false;
  if (value.preparedAt !== undefined && (!timestamp(value.preparedAt) || !text(value.truckId))) return false;
  if (['in_transit', 'delivered', 'confirmed', 'disputed'].includes(String(value.status)) && !timestamp(value.startedAt)) return false;
  if (['delivered', 'confirmed', 'disputed'].includes(String(value.status)) && !timestamp(value.deliveredAt)) return false;
  if (['confirmed', 'disputed'].includes(String(value.status)) && !timestamp(value.closedAt)) return false;
  const sequence = [value.createdAt, value.preparedAt, value.startedAt, value.deliveredAt, value.closedAt]
    .filter((t): t is string => typeof t === 'string').map(Date.parse);
  if (sequence.some((t, index) => index > 0 && t < sequence[index - 1])) return false;
  return text(value.id) && text(value.offerId) && text(value.listingId) && member(crops, value.crop) &&
    member(routes, value.route) && quantity(value.quantity, 0.001) && price(value.route as Destination, value.price) &&
    member(orderStatuses, value.status) && (value.truckId === undefined || text(value.truckId)) && timestamp(value.createdAt) &&
    optionalTimestamp(value.startedAt) && optionalTimestamp(value.deliveredAt) && optionalTimestamp(value.closedAt) &&
    optionalText(value.issue) && (value.status === 'disputed') === (value.issue !== undefined);
}
function isTruck(value: unknown): value is Truck {
  return record(value) && text(value.id) && text(value.name) && finite(value.capacity) && value.capacity >= 0;
}
function isLedgerEntry(value: unknown): value is LedgerEntry {
  return record(value) && text(value.id) && text(value.orderId) && finite(value.gross) && value.gross >= 0 &&
    finite(value.commission) && value.commission >= 0 && finite(value.net) && value.net >= 0 && timestamp(value.at);
}
function indexById<T extends { id: string }>(items: T[]): Map<string, T> | null {
  const index = new Map<string, T>();
  for (const item of items) {
    if (index.has(item.id)) return null;
    index.set(item.id, item);
  }
  return index;
}

/** The stored history must be exactly the plan's steps that had started by publication or later, ending at its current route. */
function historyMatchesPlan(listing: Listing): boolean {
  if (gradeFromChecklist(listing.checklist) !== listing.quality) return false;
  const plan = listingPlan(listing);
  if (!plan.length || listing.history.length > plan.length) return false;
  // Every stage that had started when the listing was published must be in its history.
  const startedAtPublish = plan.filter((step, index) => index === 0 || Date.parse(step.from) <= Date.parse(listing.createdAt)).length;
  if (listing.history.length < startedAtPublish) return false;
  for (let index = 0; index < listing.history.length; index++) {
    const change = listing.history[index];
    const step = plan[index];
    if (change.route !== step.route || change.stage !== step.stage || change.price !== step.price || Date.parse(change.at) !== Date.parse(step.from)) return false;
  }
  const last = listing.history[listing.history.length - 1];
  return last.route === listing.route && last.stage === listing.stage && last.price === listing.price;
}

export const LOCAL_FARM_ID = 'DEMO-FARM-0001';
export function validFarmProfile(value: unknown): value is FarmProfile {
  return record(value) && value.id === LOCAL_FARM_ID &&
    [value.name, value.region].every(field => text(field) && field === field.trim() && field.length <= 80);
}

/** Validate both the shape and the cross-record invariants of a stored demo snapshot. */
export function isValidStoredState(value: unknown): value is DemoState {
  if (!record(value) || value.version !== 3 ||
      (value.farmProfile !== undefined && !validFarmProfile(value.farmProfile)) ||
      !Number.isInteger(value.clockOffsetMinutes) || (value.clockOffsetMinutes as number) < 0 ||
      (value.clockOffsetMinutes as number) > MAX_CLOCK_OFFSET_MINUTES ||
      !arrayOf(value.listings, isListing) || !arrayOf(value.offers, isOffer) ||
      !arrayOf(value.orders, isOrder) || !arrayOf(value.trucks, isTruck) ||
      !arrayOf(value.ledger, isLedgerEntry)) return false;

  const listings = indexById(value.listings);
  const offers = indexById(value.offers);
  const orders = indexById(value.orders);
  const trucks = indexById(value.trucks);
  const entries = indexById(value.ledger);
  if (!listings || !offers || !orders || !trucks || !entries) return false;
  if (value.costs !== undefined && (!record(value.costs) ||
      !Object.entries(value.costs).every(([id, costs]) => orders.has(id) && validCosts(costs)))) return false;
  if (value.reviews !== undefined && (!record(value.reviews) ||
      !Object.entries(value.reviews).every(([id, review]) => orders.has(id) && record(review) && text(review.reason) && timestamp(review.at)))) return false;
  if (value.audit !== undefined && (!Array.isArray(value.audit) || !arrayOf(value.audit, (entry): entry is RecordValue =>
      record(entry) && text(entry.id) && timestamp(entry.at) && text(entry.action) && text(entry.entityId) && text(entry.result)))) return false;
  const farmProfile = value.farmProfile as FarmProfile | undefined;
  for (const listing of value.listings) {
    if (!historyMatchesPlan(listing) || (listing.farmId !== undefined && listing.farmId !== farmProfile?.id)) return false;
  }

  for (const offer of value.offers) {
    const listing = listings.get(offer.listingId);
    // An offer belongs to one of the routes the listing has passed through; a pending offer only to the current one.
    if (!listing || offer.crop !== listing.crop || !listing.history.some(change => change.route === offer.route) ||
        (offer.status === 'pending' && offer.route !== listing.route) ||
        toMilli(offer.quantity) > toMilli(listing.originalQuantity)) return false;
  }

  const orderedOffers = new Set<string>();
  const committedByListing = new Map<string, number>();
  const reservedByTruck = new Map<string, number>();
  for (const order of value.orders) {
    const offer = offers.get(order.offerId);
    const listing = listings.get(order.listingId);
    if (!offer || !listing || offer.status !== 'accepted' || orderedOffers.has(order.offerId) ||
        offer.listingId !== order.listingId || offer.crop !== order.crop || offer.route !== order.route ||
        offer.price !== order.price || (offer.acceptedQuantity ?? offer.quantity) !== order.quantity) return false;
    orderedOffers.add(order.offerId);

    if (Boolean(order.guided) !== Boolean(listing.farmId)) return false;
    if (order.truckId !== undefined && !trucks.has(order.truckId)) return false;
    if (order.status !== 'accepted' && order.status !== 'cancelled' && !order.truckId) return false;
    if (order.status !== 'cancelled') {
      const committed = (committedByListing.get(order.listingId) ?? 0) + toMilli(order.quantity);
      if (committed > toMilli(listing.originalQuantity)) return false;
      committedByListing.set(order.listingId, committed);
      if (order.truckId) {
        const reserved = (reservedByTruck.get(order.truckId) ?? 0) + toMilli(order.quantity);
        if (reserved / 1000 > trucks.get(order.truckId)!.capacity) return false;
        reservedByTruck.set(order.truckId, reserved);
      }
    }
  }
  for (const offer of value.offers) {
    if ((offer.status === 'accepted') !== orderedOffers.has(offer.id)) return false;
  }
  for (const listing of value.listings) {
    if (toMilli(listing.quantity) + (committedByListing.get(listing.id) ?? 0) !== toMilli(listing.originalQuantity)) return false;
  }

  const ledgerOrders = new Set<string>();
  for (const entry of value.ledger) {
    const order = orders.get(entry.orderId);
    if (!order || order.status !== 'confirmed' || isZeroPriceRoute(order.route) || ledgerOrders.has(entry.orderId)) return false;
    const { grossCents, commissionCents } = settlementAmounts(order.quantity, order.price);
    if (entry.gross !== grossCents / 100 || entry.commission !== commissionCents / 100 ||
        entry.net !== (grossCents - commissionCents) / 100) return false;
    ledgerOrders.add(entry.orderId);
  }
  for (const order of value.orders) {
    if (order.status === 'confirmed' && !isZeroPriceRoute(order.route) && !ledgerOrders.has(order.id)) return false;
  }
  return true;
}
