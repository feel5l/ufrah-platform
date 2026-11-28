import { HUMAN_ROUTES, isZeroPriceRoute } from './demo-logic.ts';
import type { DemoState } from './demo-types';

/**
 * مؤشرات السؤال البحثي في وثيقة المخرج الثاني، محسوبة من سجل المحاكاة فقط.
 * لا تمثل نتائج ميدانية؛ في التجربة الحقيقية تُحسب بالمعادلات نفسها من سجل الإدراجات الفعلي.
 */
export interface Kpis {
  listedTons: number;
  humanTons: number;
  bioTons: number;
  /** أطنان مبيعة أو متبرع بها ومؤكدة ÷ أطنان الفائض المدرج. null عند غياب الإدراجات. */
  humanShare: number | null;
  /** الساعات بين إدراج الفائض وأول قبول لعرض عليه. */
  matchHoursAverage: number | null;
  matchHoursMedian: number | null;
  matchedListings: number;
  /** صافي المدفوعات للمزارع ÷ الأطنان المبيعة تجارياً والمؤكدة. لا يشمل حصة النقل لأنها غير ممثلة في النموذج. */
  netPerTon: number | null;
  disputes: number;
  closedDeliveries: number;
  /** بلاغات عدم المطابقة ÷ (المؤكد + المبلّغ عنه). */
  disputeRate: number | null;
  reachedDonation: number;
  reachedBio: number;
}

const milli = (value: number) => Math.round(value * 1000);
const HOUR = 3_600_000;

export function computeKpis(state: DemoState): Kpis {
  const listedMilli = state.listings.reduce((sum, item) => sum + milli(item.originalQuantity), 0);
  const confirmed = state.orders.filter(order => order.status === 'confirmed');
  const humanMilli = confirmed.filter(order => HUMAN_ROUTES.has(order.route)).reduce((sum, order) => sum + milli(order.quantity), 0);
  const bioMilli = confirmed.filter(order => !HUMAN_ROUTES.has(order.route)).reduce((sum, order) => sum + milli(order.quantity), 0);

  const matchHours: number[] = [];
  for (const listing of state.listings) {
    const accepted = state.offers
      .filter(offer => offer.listingId === listing.id && offer.status === 'accepted' && offer.decidedAt)
      .map(offer => Date.parse(offer.decidedAt!))
      .filter(Number.isFinite);
    const created = Date.parse(listing.createdAt);
    if (!accepted.length || !Number.isFinite(created)) continue;
    matchHours.push(Math.max(0, (Math.min(...accepted) - created) / HOUR));
  }
  matchHours.sort((a, b) => a - b);
  const median = matchHours.length === 0 ? null
    : matchHours.length % 2 ? matchHours[(matchHours.length - 1) / 2]
      : (matchHours[matchHours.length / 2 - 1] + matchHours[matchHours.length / 2]) / 2;

  const commercialIds = new Set(confirmed.filter(order => !isZeroPriceRoute(order.route)).map(order => order.id));
  const commercialMilli = confirmed.filter(order => commercialIds.has(order.id)).reduce((sum, order) => sum + milli(order.quantity), 0);
  const netCents = state.ledger.filter(entry => commercialIds.has(entry.orderId)).reduce((sum, entry) => sum + Math.round(entry.net * 100), 0);

  const disputes = state.orders.filter(order => order.status === 'disputed').length;
  const closedDeliveries = confirmed.length + disputes;
  return {
    listedTons: listedMilli / 1000,
    humanTons: humanMilli / 1000,
    bioTons: bioMilli / 1000,
    humanShare: listedMilli ? humanMilli / listedMilli : null,
    matchHoursAverage: matchHours.length ? matchHours.reduce((a, b) => a + b, 0) / matchHours.length : null,
    matchHoursMedian: median,
    matchedListings: matchHours.length,
    netPerTon: commercialMilli ? (netCents / 100) / (commercialMilli / 1000) : null,
    disputes,
    closedDeliveries,
    disputeRate: closedDeliveries ? disputes / closedDeliveries : null,
    reachedDonation: state.listings.filter(item => item.history.some(change => change.stage === 'donation')).length,
    reachedBio: state.listings.filter(item => item.stage === 'bio' && item.history.length > 1).length,
  };
}

/**
 * خلية CSV آمنة: تُحاط بعلامتي تنصيص، ويُضاعف التنصيص الداخلي، وتُسبق القيم التي تبدأ بـ = + - @ أو
 * محرف تحكم بعلامة ' لمنع حقن الصيغ عند فتح الملف في Excel أو Google Sheets.
 */
export function csvCell(value: unknown): string {
  if (value === undefined || value === null) return '""';
  let text = typeof value === 'number' ? (Number.isFinite(value) ? String(value) : '') : String(value);
  if (typeof value !== 'number' && /^(?:[=+\-@\t\r\n]|[\s\uFEFF]+[=+\-@])/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}
export function toCsv(header: string[], rows: unknown[][]): string {
  // BOM لضمان عرض العربية بشكل صحيح في Excel.
  return '\uFEFF' + [header, ...rows].map(row => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

export interface CsvFile { name: string; label: string; content: string; }

/** تصدير سجلات التجربة لأداة جمع البيانات المذكورة في منهجية الدراسة. */
export function exportCsv(state: DemoState): CsvFile[] {
  const source = (id: string) => state.listings.find(l => l.id === id)?.passport?.mode ?? 'simulation';
  return [
    {
      name: 'wufrah-listings.csv', label: 'الإدراجات وانتقالاتها',
      content: toCsv(
        ['listing_id', 'crop', 'grade', 'checklist_defects', 'storage', 'region', 'original_t', 'remaining_t', 'base_price_sar_t', 'current_route', 'current_stage', 'harvest_at', 'pickup_date', 'created_at', 'route_history', 'data_mode_unverified'],
        state.listings.map(item => [
          item.id, item.crop, item.quality,
          Object.entries(item.checklist).filter(([, defect]) => defect).map(([key]) => key).join('|'),
          item.storage, item.region, item.originalQuantity, item.quantity, item.basePrice, item.route, item.stage,
          item.harvestAt, item.pickupDate, item.createdAt,
          item.history.map(change => `${change.stage}@${change.at}`).join(' > '), source(item.id),
        ]),
      ),
    },
    {
      name: 'wufrah-offers.csv', label: 'العروض والقرارات',
      content: toCsv(
        ['offer_id', 'listing_id', 'crop', 'route', 'kind', 'quantity_t', 'price_sar_t', 'status', 'created_at', 'decided_at', 'data_mode_unverified'],
        state.offers.map(item => [item.id, item.listingId, item.crop, item.route, item.kind, item.quantity, item.price, item.status, item.createdAt, item.decidedAt, source(item.listingId)]),
      ),
    },
    {
      name: 'wufrah-orders.csv', label: 'الطلبات والنقل والبلاغات',
      content: toCsv(
        ['order_id', 'offer_id', 'listing_id', 'crop', 'route', 'quantity_t', 'price_sar_t', 'status', 'truck_id', 'accepted_at', 'started_at', 'delivered_at', 'closed_at', 'issue', 'data_mode_unverified'],
        state.orders.map(item => [item.id, item.offerId, item.listingId, item.crop, item.route, item.quantity, item.price, item.status, item.truckId, item.createdAt, item.startedAt, item.deliveredAt, item.closedAt, item.issue, source(item.listingId)]),
      ),
    },
    {
      name: 'wufrah-ledger.csv', label: 'القيود التجريبية',
      content: toCsv(
        ['entry_id', 'order_id', 'gross_sar', 'commission_sar', 'net_sar', 'at', 'data_mode_unverified'],
        state.ledger.map(item => [item.id, item.orderId, item.gross, item.commission, item.net, item.at, source(state.orders.find(o => o.id === item.orderId)?.listingId ?? '')]),
      ),
    },
  ];
}
