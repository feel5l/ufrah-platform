import { applyAction, effectiveNow, isZeroPriceRoute, sweep } from './demo-logic.ts';
import { evaluateCascade, validPassport } from './cascade-engine.ts';
import { LOCAL_FARM_ID, validFarmProfile } from './demo-validation.ts';
import { rankMatches } from './smart-match.ts';
import { validCosts } from './economics.ts';
import type { DemoAction, DemoState, Listing } from './demo-types';

function evaluateTransfer(listing: Listing, now: Date, transportHours?: number) {
  const decision = evaluateCascade(listing, now);
  if (decision.status !== 'eligible' || decision.remainingHours === null ||
      transportHours === undefined || transportHours < decision.remainingHours) return decision;
  return {
    ...decision, status: 'review' as const, route: null,
    reasons: ['زمن نقل جهة العرض المسجل يتجاوز النافذة الحالية. يلزم إعادة التقييم.'],
  };
}

export function reviewOrders(state: DemoState, now: Date): DemoState {
  let changed = false;
  const reviews = { ...state.reviews };
  for (const order of state.orders) {
    if (['confirmed', 'cancelled', 'disputed'].includes(order.status)) continue;
    const listing = state.listings.find(l => l.id === order.listingId);
    if (!listing) continue;
    const eta = state.offers.find(offer => offer.id === order.offerId)?.origin?.transportHours;
    const d = evaluateTransfer(listing, now, eta);
    const reason = d.status !== 'eligible' ? [...d.reasons, ...d.missing].join('؛ ') :
      d.route !== order.route ? 'تغير المسار بعد القبول؛ يتطلب الطلب مراجعة قبل متابعة النقل أو المال.' : '';
    if (reason && reviews[order.id]?.reason !== reason) { reviews[order.id] = { reason, at: now.toISOString() }; changed = true; }
    if (!reason && reviews[order.id]) { delete reviews[order.id]; changed = true; }
  }
  return changed ? { ...state, reviews } : state;
}

export function safeApplyAction(state: DemoState, action: DemoAction, realNow: Date) {
  if (!Number.isFinite(realNow.getTime())) return { state, result: { ok: false as const, error: 'وقت غير صالح.' } };
  const now = effectiveNow(state, realNow);
  let base = sweep(state, now);
  const stamp = now.toISOString();
  function audit(next: DemoState, entityId: string, result: string) {
    return { ...next, audit: [...(next.audit ?? []), { id: `EVENT-${(next.audit?.length ?? 0) + 1}`, at: stamp, action: action.type, entityId, result }] };
  }
  if (action.type === 'saveFarmProfile') {
    const farmProfile = {
      id: LOCAL_FARM_ID,
      name: typeof action.name === 'string' ? action.name.trim() : '',
      region: typeof action.region === 'string' ? action.region.trim() : '',
    };
    if (!validFarmProfile(farmProfile))
      return { state, result: { ok: false as const, error: 'أدخل اسم المزرعة والمنطقة، بحد أقصى 80 حرفًا لكل حقل.' } };
    return { state: audit({ ...base, farmProfile }, farmProfile.id, 'حُفظ ملف المزرعة التجريبي.'), result: { ok: true as const } };
  }
  if (action.type === 'passport') {
    if (!validPassport(action.data) || !base.listings.some(l => l.id === action.listingId))
      return { state: base, result: { ok: false as const, error: 'بيانات الجواز غير صالحة.' } };
    const next = { ...base, listings: base.listings.map(l => l.id === action.listingId ? { ...l, passport: action.data } : l) };
    return { state: audit(reviewOrders(next, now), action.listingId, 'حُدّث الفحص اليدوي؛ ليس اعتمادًا رسميًا.'), result: { ok: true as const } };
  }
  if (action.type === 'costs') {
    if (!validCosts(action.data) || !base.orders.some(o => o.id === action.orderId))
      return { state: base, result: { ok: false as const, error: 'تكاليف غير صالحة أو طلب غير موجود.' } };
    return { state: audit({ ...base, costs: { ...base.costs, [action.orderId]: action.data } }, action.orderId, 'تسجيل تكاليف يدوية.'), result: { ok: true as const } };
  }
  const order = 'orderId' in action ? base.orders.find(o => o.id === action.orderId) : undefined;
  const offerId = action.type === 'decide' ? action.offerId : order?.offerId;
  const offer = offerId === undefined ? undefined : base.offers.find(item => item.id === offerId);
  const listingId = 'listingId' in action ? action.listingId : order?.listingId ?? offer?.listingId;
  const listing = base.listings.find(l => l.id === listingId);
  const needsGate = action.type === 'offer' || (action.type === 'decide' && action.decision === 'accept') ||
    action.type === 'book' || action.type === 'prepare' || action.type === 'advance' ||
    (action.type === 'recordReceipt' && action.input?.outcome === 'match');
  if (needsGate && listing) {
    const decision = evaluateTransfer(listing, now, offer?.origin?.transportHours);
    const routeChanged = Boolean(order && decision.status === 'eligible' && order.route !== decision.route);
    if (decision.status !== 'eligible' || routeChanged) {
      const reason = routeChanged ? 'تغيرت أهلية المسار بعد القبول؛ أوقف الطلب للمراجعة ولا تنشئ قيدًا ماليًا.' : [...decision.reasons, ...decision.missing].join('؛ ');
      const held = order ? { ...base, reviews: { ...base.reviews, [order.id]: { reason, at: stamp } } } : base;
      return { state: audit(held, order?.id ?? listing.id, reason), result: { ok: false as const, error: `${reason} افتح جواز الدفعة لاستكمال التحقق.` } };
    }
    // A previous hold is only cleared when current data and the route pass the same gate.
    if (order && base.reviews?.[order.id]) {
      const reviews = { ...base.reviews }; delete reviews[order.id]; base = { ...base, reviews };
    }
  }
  const candidate = action.type === 'offer' ? action.candidate : undefined;
  if (candidate && listing && action.type === 'offer') {
    const price = isZeroPriceRoute(listing.route) ? 0 : candidate.offeredPrice;
    const [match] = rankMatches(listing, [candidate], now);
    if (!match.eligibleForMatch || action.price !== price || action.quantity !== candidate.quantity ||
        base.offers.some(item => item.listingId === listing.id && item.origin?.id === candidate.id))
      return { state, result: { ok: false as const, error: 'العرض لا يطابق جهة مؤهلة أو سبق تسجيله لهذه الدفعة.' } };
  }
  const outcome = applyAction(base, action, realNow);
  if (candidate && outcome.result.ok) {
    const created = outcome.state.offers.at(-1)!;
    const { id, name, source, reference, transportHours } = candidate;
    outcome.state = { ...outcome.state, offers: [...outcome.state.offers.slice(0, -1), { ...created, origin: { id, name, source, reference, transportHours } }] };
  }
  return { ...outcome, state: outcome.state === state && !outcome.result.ok ? state : audit(reviewOrders(outcome.state, effectiveNow(outcome.state, realNow)), order?.id ?? listingId ?? 'local', outcome.result.ok ? 'إجراء تجريبي ناجح' : outcome.result.error) };
}
