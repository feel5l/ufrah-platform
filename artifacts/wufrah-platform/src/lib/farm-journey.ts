import { evaluateCascade } from './cascade-engine.ts';
import type { Decision } from './competition-types';
import type { DemoState, Order } from './demo-types';

export function farmJourneyHref(listingId: string, orderId?: string) {
  const query = new URLSearchParams({ id: listingId });
  if (orderId) query.set('order', orderId);
  return `/farm/journey?${query}`;
}

export function dispositionPriority(decision: Decision, quantity: number) {
  if (quantity <= 0)
    return { level: 'empty', label: 'لا كمية متبقية', explanation: 'تابع الطلبات المسجلة على الدفعة.' } as const;
  if (decision.status !== 'eligible')
    return { level: 'hold', label: 'أولوية للتحقق', explanation: 'البيانات الحالية تتطلب مراجعة قبل التصريف.' } as const;
  if (decision.remainingHours !== null && decision.remainingHours <= 6)
    return { level: 'urgent', label: 'أولوية مرتفعة', explanation: 'تبقت ست ساعات تنسيقية أو أقل للمسار المقترح.' } as const;
  return { level: 'normal', label: 'أولوية عادية', explanation: 'المسار مستوفٍ لقواعد المحاكاة ولا يقترب من حد الست ساعات.' } as const;
}

export function getFarmJourney(state: DemoState, listingId: string, now: Date) {
  const listing = state.listings.find(item => item.id === listingId);
  if (!listing) return null;
  const decision = evaluateCascade(listing, now);
  return {
    listing,
    decision,
    priority: dispositionPriority(decision, listing.quantity),
    offers: state.offers.filter(offer => offer.listingId === listingId),
    orders: state.orders.filter(order => order.listingId === listingId),
  };
}

export function nextOrderAction(order: Order) {
  switch (order.status) {
    case 'accepted':
      if (!order.truckId) return 'احجز سعة للنقل';
      return order.guided && !order.preparedAt ? 'سجّل تجهيز الشحنة' : 'ابدأ التحميل';
    case 'in_transit': return 'سجّل وصول الشحنة';
    case 'delivered': return 'سجّل الاستلام والمطابقة';
    case 'confirmed': return 'راجع التسوية التجريبية';
    case 'disputed': return 'راجع بلاغ عدم المطابقة';
    case 'cancelled': return 'أُلغي الطلب وأعيدت كميته للمخزون';
  }
}
