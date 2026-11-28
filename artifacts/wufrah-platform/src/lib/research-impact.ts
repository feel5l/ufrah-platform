import { computeKpis } from './demo-metrics.ts';
import { calculateEconomics } from './economics.ts';
import type { DemoState } from './demo-types';
export function researchImpact(state: DemoState) {
  const active = state.orders.filter(o => o.status !== 'cancelled');
  const received = active.filter(o => o.status === 'delivered' || o.status === 'confirmed' || o.status === 'disputed');
  const receipts = received.flatMap(order => order.receipt ? [order.receipt] : []);
  const confirmed = active.filter(o => o.status === 'confirmed');
  const sum = (items: typeof active) => Math.round(items.reduce((n, o) => n + o.quantity * 1000, 0)) / 1000;
  const capacity = state.trucks.reduce((n, t) => n + t.capacity, 0);
  const reserved = sum(active.filter(o => o.truckId));
  const reports = confirmed.map(o => state.costs?.[o.id] ? calculateEconomics(o.quantity, o.price, state.costs[o.id], o.route !== 'خيري' && o.route !== 'تحويل حيوي') : null);
  const netAfterCosts = confirmed.length > 0 && reports.every(r => r?.net !== null && r?.net !== undefined) ? reports.reduce((n, r) => n + r!.net!, 0) : null;
  return {
    ...computeKpis(state), acceptedTons: sum(active), confirmedTons: sum(confirmed),
    receivedTons: Math.round(receipts.reduce((total, receipt) => total + receipt.observedQuantity * 1000, 0)) / 1000,
    arrivalWithoutReceiptTons: sum(received.filter(order => !order.receipt)),
    remainingTons: Math.round(state.listings.reduce((n, l) => n + l.quantity * 1000, 0)) / 1000,
    disputedTons: sum(active.filter(o => o.status === 'disputed')),
    matchedListingRate: state.listings.length ? new Set(active.map(o => o.listingId)).size / state.listings.length : null,
    capacityUse: capacity ? reserved / capacity : null, netAfterCosts,
    // Baseline and measured actual use are not present in local transactions.
    avoidedWaste: null, savedWater: null, avoidedEmissions: null,
    fieldRecords: state.listings.filter(l => l.passport?.mode === 'field').length,
    confirmedRoutes: Object.fromEntries(['بيع مباشر طازج', 'تصنيع غذائي', 'خيري', 'تحويل حيوي'].map(route => [route, sum(confirmed.filter(o => o.route === route))])),
    rejectedTons: receipts.length ? Math.round(receipts.reduce((total, receipt) => total + (receipt.observedQuantity - receipt.acceptedQuantity) * 1000, 0)) / 1000 : null,
    limitation: 'الحالات والأوزان مراحل متداخلة وليست كميات تُجمع معًا. لا هدر متجنب أو مياه أو انبعاثات دون خط أساس وإثبات استخدام ومعاملات موثقة. السجلات الميدانية إقرارات محلية وليست تحققًا مستقلًا.',
  };
}
