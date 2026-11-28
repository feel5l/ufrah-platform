import { evaluateCascade } from './cascade-engine.ts';
import type { DemoState, Order } from './demo-types';

export function farmJourneyHref(listingId: string, orderId?: string) {
  const query = new URLSearchParams({ id: listingId });
  if (orderId) query.set('order', orderId);
  return `/farm/journey?${query}`;
}

export function getFarmJourney(state: DemoState, listingId: string, now: Date) {
  const listing = state.listings.find(item => item.id === listingId);
  if (!listing) return null;
  return {
    listing,
    decision: evaluateCascade(listing, now),
    offers: state.offers.filter(offer => offer.listingId === listingId),
    orders: state.orders.filter(order => order.listingId === listingId),
  };
}

export function nextOrderAction(order: Order) {
  switch (order.status) {
    case 'accepted': return order.truckId ? 'ابدأ التحميل' : 'احجز سعة للنقل';
    case 'in_transit': return 'سجّل وصول الشحنة';
    case 'delivered': return 'سجّل الاستلام والمطابقة';
    case 'confirmed': return 'راجع التسوية التجريبية';
    case 'disputed': return 'راجع بلاغ عدم المطابقة';
    case 'cancelled': return 'أُلغي الطلب وأعيدت كميته للمخزون';
  }
}
