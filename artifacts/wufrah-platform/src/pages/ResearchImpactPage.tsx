import { Link } from 'wouter';
import { useDemo } from '../lib/demo-context';
import { researchImpact } from '../lib/research-impact';
import { FIELD_METHODOLOGY } from '../lib/evidence';
import { Button, PageHeading, SectionTitle } from '../components/demo-ui';
import '../competition.css';

const n = (v: number | null, unit = '') => (v === null ? 'غير متاح' : `${v.toLocaleString('ar-SA', { maximumFractionDigits: 2 })}${unit}`);
const pct = (v: number | null) => (v === null ? 'غير متاح' : `${(v * 100).toFixed(1)}%`);

export default function ResearchImpactPage() {
  const demo = useDemo();
  const r = researchImpact(demo);
  const simulated = demo.listings.length - r.fieldRecords;
  const axes: { title: string; note: string; rows: [string, string][] }[] = [
    { title: 'زراعي', note: 'مراحل لنفس الكمية؛ لا تُجمع.', rows: [['مدرج متبقٍ', n(r.remainingTons, ' طن')], ['مقبول', n(r.acceptedTons, ' طن')], ['استلام مرصود', n(r.receivedTons, ' طن')], ['وزن الطلبات الواصلة دون رصد', n(r.arrivalWithoutReceiptTons, ' طن')], ['رفض مرصود', n(r.rejectedTons, ' طن')], ['مؤكد', n(r.confirmedTons, ' طن')], ['محل بلاغ', n(r.disputedTons, ' طن')], ['وصل للتبرع / الحيوي', `${r.reachedDonation} / ${r.reachedBio}`]] },
    { title: 'اقتصادي', note: 'الصافي بعد التكاليف يظهر فقط إذا اكتملت تكاليف كل طلب مؤكد.', rows: [['صافي بعد التكاليف', n(r.netAfterCosts, ' ر.س')], ['صافي للطن (قبل النقل)', n(r.netPerTon, ' ر.س')], ['استخدام سعة النقل', pct(r.capacityUse)], ['متوسط / وسيط زمن المطابقة', `${n(r.matchHoursAverage, ' س')} / ${n(r.matchHoursMedian, ' س')}`]] },
    { title: 'اجتماعي', note: 'حالات تنسيق محلية، لا عدد مستفيدين.', rows: [['حصة الاستخدام البشري', pct(r.humanShare)], ['دفعات طوبقت', pct(r.matchedListingRate)], ['نسبة البلاغات', pct(r.disputeRate)], ['تسليمات مغلقة', String(r.closedDeliveries)]] },
    { title: 'بيئي', note: 'غير متاح دون خط أساس واستخدام فعلي ومعاملات موثقة.', rows: [['هدر متجنب', n(r.avoidedWaste)], ['مياه موفرة', n(r.savedWater)], ['انبعاثات متجنبة', n(r.avoidedEmissions)]] },
  ];
  const exportJson = () => {
    const subset = (field: boolean) => {
      const listings = demo.listings.filter(l => (l.passport?.mode === 'field') === field);
      const ids = new Set(listings.map(l => l.id));
      const orders = demo.orders.filter(o => ids.has(o.listingId));
      return researchImpact({ ...demo, listings, offers: demo.offers.filter(o => ids.has(o.listingId)), orders, ledger: demo.ledger.filter(e => orders.some(o => o.id === e.orderId)) });
    };
    const data = { generatedAt: demo.now.toISOString(), mode: r.fieldRecords ? 'mixed-simulation-and-declared-field' : 'simulation', records: { simulation: simulated, declaredField: r.fieldRecords }, metricsByMode: { simulation: subset(false), declaredField: subset(true) }, limitations: [r.limitation, ...FIELD_METHODOLOGY] };
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a'); a.href = url; a.download = 'wufrah-research-impact.json'; a.click(); URL.revokeObjectURL(url);
  };
  return <div className="cp">
    <PageHeading eyebrow="تقرير بحثي محلي" title="الأثر وحدوده"><Button testId="button-export-research" onClick={exportJson}>تصدير JSON</Button></PageHeading>
    <p className="cp-note">{r.limitation}</p>
    <section className="panel"><SectionTitle title="توزيع الأوزان المؤكدة حسب المسار" subtitle="الرفض المرصود يُحسب من سجل الاستلام التجريبي. لا يفترض البلاغ رفض كامل الحمولة."/><dl className="cp-kv">{Object.entries(r.confirmedRoutes).map(([route, tons]) => <div key={route}><dt>{route}</dt><dd>{n(tons, ' طن')}</dd></div>)}</dl></section>
    <section className="panel">
      <SectionTitle title="تصنيف السجلات"/>
      <dl className="cp-kv"><div><dt>دفعات محاكاة</dt><dd>{simulated}</dd></div><div><dt>دفعات بإقرار ميداني</dt><dd>{r.fieldRecords}</dd></div></dl>
      {!r.fieldRecords && <p style={{ fontSize: 12 }}>لا توجد نتائج ميدانية؛ كل الأرقام من بيانات المحاكاة المحلية.</p>}
    </section>
    {axes.map(a => <section className="panel" key={a.title}>
      <SectionTitle title={`المحور ${a.title}`} subtitle={a.note}/>
      <dl className="cp-kv">{a.rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
    </section>)}
    <div className="cp-links"><Link href="/impact">لوحة الأثر الأصلية</Link><Link href="/economics">الاقتصاديات</Link><Link href="/evidence">المنهجية والأدلة</Link></div>
  </div>;
}
