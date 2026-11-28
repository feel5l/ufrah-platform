import { toCsv } from './demo-metrics.ts';
import { calculateEconomics, settlementAmounts } from './economics.ts';
import { isZeroPriceRoute } from './demo-logic.ts';
import { researchImpact } from './research-impact.ts';
import type { DemoState } from './demo-types';

export function getBatchSettlement(state: DemoState, listingId: string) {
  const listing = state.listings.find(item => item.id === listingId);
  if (!listing) return null;
  const orders = state.orders.filter(item => item.listingId === listingId);
  const orderIds = new Set(orders.map(item => item.id));
  const ledger = state.ledger.filter(item => orderIds.has(item.orderId));
  const ledgerByOrder = new Map(ledger.map(item => [item.orderId, item]));
  const lines = orders.map(order => {
    const costs = state.costs?.[order.id];
    const operationalNet = order.status === 'confirmed' && costs
      ? calculateEconomics(order.quantity, order.price, costs, !isZeroPriceRoute(order.route)).net
      : null;
    const disputedGross = order.status === 'disputed' && !isZeroPriceRoute(order.route)
      ? settlementAmounts(order.quantity, order.price).grossCents / 100 : null;
    return { order, ledger: ledgerByOrder.get(order.id), operationalNet, disputedGross };
  });
  const impact = researchImpact({
    ...state, listings: [listing], orders, ledger,
    offers: state.offers.filter(offer => offer.listingId === listingId),
  });
  return { listing, lines, impact };
}

export function exportBatchSettlement(report: NonNullable<ReturnType<typeof getBatchSettlement>>) {
  return toCsv(
    ['الدفعة', 'المزرعة', 'الطلب', 'الحالة', 'الكمية المطلوبة', 'الكمية المرصودة', 'الكمية المطابقة', 'الإجمالي', 'العمولة', 'صافي القيد', 'الصافي بعد التكاليف', 'إجمالي محل النزاع', 'النمط'],
    report.lines.map(({ order, ledger, operationalNet, disputedGross }) => [
      report.listing.id, report.listing.farm, order.id, order.status, order.quantity,
      order.receipt?.observedQuantity, order.receipt?.acceptedQuantity,
      ledger?.gross, ledger?.commission, ledger?.net, operationalNet, disputedGross, 'محاكاة',
    ]),
  );
}
