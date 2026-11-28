import { Link } from 'wouter';
import { useDemo } from '@/lib/demo-context';
import { exportBatchSettlement, getBatchSettlement } from '@/lib/batch-settlement';
import { downloadText } from './data-safety';
import { Button } from './demo-ui';

const format = new Intl.NumberFormat('ar-SA', { maximumFractionDigits: 3 });

export function BatchSettlement({ listingId, orderId }: { listingId: string; orderId?: string }) {
  const report = getBatchSettlement(useDemo(), listingId);
  if (!report) return null;
  const { impact, lines } = report;

  return <section className="fm-section" aria-label="تقرير الدفعة والتسوية التجريبية">
    <h2>تقرير الدفعة والتسوية التجريبية</h2>
    <dl className="cp-kv">
      <div><dt>المتبقي</dt><dd>{format.format(impact.remainingTons)} طن</dd></div>
      <div><dt>الكمية المقبولة للعروض</dt><dd>{format.format(impact.acceptedTons)} طن</dd></div>
      <div><dt>الاستلام المرصود</dt><dd>{format.format(impact.receivedTons)} طن</dd></div>
      {impact.arrivalWithoutReceiptTons > 0 && <div><dt>وزن الطلبات الواصلة دون رصد</dt><dd>{format.format(impact.arrivalWithoutReceiptTons)} طن</dd></div>}
      <div><dt>الكمية المؤكدة بالمطابقة</dt><dd>{format.format(impact.confirmedTons)} طن</dd></div>
      <div><dt>كمية الطلبات محل البلاغ</dt><dd>{format.format(impact.disputedTons)} طن</dd></div>
    </dl>
    <p>مراحل الطلب متداخلة. الأوزان ناتجة عن المحاكاة ولا تمثل أثرًا ميدانيًا مثبتًا.</p>
    {lines.map(({ order, ledger, operationalNet, disputedGross }) => <article key={order.id} data-testid={`settlement-${order.id}`}>
      <h3><bdi>{order.id}</bdi>{order.id === orderId && ' · الطلب المحدد'}</h3>
      {ledger ? <dl className="cp-kv">
        <div><dt>الإجمالي</dt><dd>{format.format(ledger.gross)} ر.س</dd></div>
        <div><dt>العمولة</dt><dd>{format.format(ledger.commission)} ر.س</dd></div>
        <div><dt>صافي القيد</dt><dd>{format.format(ledger.net)} ر.س</dd></div>
      </dl> : <p>{order.status === 'disputed' ? 'تسوية معلقة بسبب البلاغ، دون قيد.' :
        order.status === 'confirmed' ? 'تسليم مجاني دون قيد.' : 'لم تُسجّل تسوية لهذا الطلب.'}</p>}
      {disputedGross !== null && <p data-testid={`held-gross-${order.id}`}>إجمالي الطلب محل النزاع · {format.format(disputedGross)} ر.س افتراضي</p>}
      {order.status === 'confirmed' && <p data-testid={`operating-net-${order.id}`}>
        الصافي بعد التكاليف · {operationalNet === null ? 'غير محسوب، التكاليف ناقصة' : `${format.format(operationalNet)} ر.س`}
      </p>}
      <Link className="text-link" href={`/economics?order=${encodeURIComponent(order.id)}`}>اقتصاديات الطلب</Link>
    </article>)}
    {lines.length > 0 && <Button variant="outline" onClick={() =>
      downloadText('wufrah-batch-settlement.csv', exportBatchSettlement(report), 'text/csv;charset=utf-8')
    }>تصدير تسوية الدفعة (CSV)</Button>}
  </section>;
}
