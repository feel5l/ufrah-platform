import { useMemo, useState, type FormEvent } from 'react';
import { referenceCascade } from '@/lib/cascade-engine';
import { SaudiPanelPhoto } from '@/components/saudi-photos';
import {
  ArrowDownUp,
  Check,
  CircleDollarSign,
  Clock3,
  Download,
  Factory,
  FlagTriangleRight,
  HandHeart,
  Info,
  Leaf,
  Package,
  ShoppingBasket,
  SlidersHorizontal,
} from 'lucide-react';
import { Button, Metric, PageHeading, SectionTitle } from '@/components/demo-ui';
import { ChecklistFields, formatStamp } from '@/components/cascade-ui';
import { useDemo } from '@/lib/demo-context';
import { cascadePlan, CROP_CONFIG, CROPS, EMPTY_CHECKLIST, GRADE_LETTER, gradeFromChecklist, STAGE_LABEL, STORAGE_LABEL, type CascadeStep } from '@/lib/demo-logic';
import { computeKpis, exportCsv } from '@/lib/demo-metrics';
import type { Checklist, Crop, Destination, Quality, Storage } from '@/lib/demo-types';
import './RoutingImpact.css';

const routes: { route: Destination; icon: typeof Leaf; color: string; english: string }[] = [
  { route: 'بيع مباشر طازج', icon: ShoppingBasket, color: 'green', english: 'DIRECT' },
  { route: 'تصنيع غذائي', icon: Factory, color: 'blue', english: 'PROCESSING' },
  { route: 'خيري', icon: HandHeart, color: 'gold', english: 'CHARITY' },
  { route: 'تحويل حيوي', icon: Leaf, color: 'earth', english: 'BIO-CONVERSION' },
];
const routeMeta = (route: Destination) => routes.find(item => item.route === route)!;

const numberFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
const preciseFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits: 4 });
const format = (value: number) => numberFormat.format(value);
const formatQuantity = (value: number) => preciseFormat.format(value);
const percent = (value: number | null) => value === null ? '—' : `${format(value * 100)}%`;
const hours = (value: number | null) => value === null ? '—' : format(value);

interface Simulation {
  crop: Crop;
  quality: Quality;
  storage: Storage;
  quantity: number;
  steps: CascadeStep[];
}

export function RoutingPage() {
  const [crop, setCrop] = useState<Crop>('طماطم');
  const [checklist, setChecklist] = useState<Checklist>({ ...EMPTY_CHECKLIST });
  const [storage, setStorage] = useState<Storage>('ambient');
  const [quantity, setQuantity] = useState('10');
  const [result, setResult] = useState<Simulation | null>(null);
  const [dateMaturity, setDateMaturity] = useState('unknown');
  const [error, setError] = useState('');
  const grade = gradeFromChecklist(checklist);

  const invalidate = () => {
    setResult(null);
    setError('');
  };

  function runSimulation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const amount = Number(quantity);
    if (!quantity.trim() || !Number.isFinite(amount) || amount < 0.1 || amount > 200) {
      setResult(null);
      setError('أدخل كمية بين 0.1 و200 طن.');
      return;
    }
    if (Math.abs(amount * 1000 - Math.round(amount * 1000)) > 1e-7) {
      setResult(null);
      setError('استخدم حتى ثلاث منازل عشرية للكمية بالطن.');
      return;
    }
    setError('');
    // الساعة صفر في المحاكي = لحظة القطف.
    try { setResult({ crop, quality: grade, storage, quantity: amount, steps: referenceCascade(crop, grade, CROP_CONFIG[crop].price, new Date(0).toISOString(), storage, dateMaturity) }); }
    catch (error) { setResult(null); setError(error instanceof Error ? error.message : 'تعذر التحقق من الخطة.'); }
  }

  const start = 0;
  const hoursFrom = (iso: string) => (Date.parse(iso) - start) / 3_600_000;

  return (
    <div className="ri-page" dir="rtl" data-testid="routing-page">
      <PageHeading eyebrow="من المحصول إلى الوجهة عبر الزمن" title="محاكي الشلال الزمني" />
      <SaudiPanelPhoto panel="routing" />

      <div className="ri-intro" data-testid="routing-disclaimer">
        <span className="ri-intro-icon"><Info size={18} /></span>
        <div><b>هذه محاكاة توضيحية وليست قرار فرز فعلياً</b><p>الدرجة ناتجة عن قائمة فحص بصري بقاعدة مكتوبة، والمدد مشتقة من مراجع منشورة لكل محصول وظرف حفظ، مع هامش أمان، وتحتاج اعتماد مختص سلامة غذاء معتمد. لا تثبت المحاكاة سلامة الغذاء أو صلاحيته، ولا تنشئ شحنة أو طلباً.</p></div>
      </div>

      <div className="ri-simulation-layout">
        <section className="panel ri-form-panel">
          <div className="ri-section-heading"><span className="ri-heading-icon"><SlidersHorizontal size={19} /></span><div><span className="ri-kicker">الخطوة 01</span><h2>أدخل بيانات المحصول</h2></div></div>
          <p className="ri-description">تصور لنوافذ النموذج فقط، لا أهلية غذائية. القرار التشغيلي يمر بجواز الدفعة والتحقق من البيانات والجهة والنقل.</p>
          <form onSubmit={runSimulation} noValidate>
            <div className="ri-form-grid">
              <label htmlFor="routing-crop">المحصول
                <select id="routing-crop" data-testid="routing-crop" value={crop} onChange={(event) => { setCrop(event.target.value as Crop); invalidate(); }}>
                  {CROPS.map((item) => <option key={item} value={item}>{item}</option>)}
                </select>
              </label>
              <label htmlFor="routing-storage">ظروف الحفظ منذ القطف
                <select id="routing-storage" data-testid="routing-storage" value={storage} onChange={(event) => { setStorage(event.target.value as Storage); invalidate(); }}>
                  <option value="ambient">دون تبريد</option>
                  <option value="cold">مبرد باستمرار</option>
                </select>
              </label>
              {crop === 'تمور' && <label>مرحلة التمور<select data-testid="routing-maturity" value={dateMaturity} onChange={e => { setDateMaturity(e.target.value); invalidate(); }}><option value="unknown">غير محدد</option><option value="khalal">خلال</option><option value="rutab">رطب</option><option value="tamr">تمر</option></select></label>}
              <label htmlFor="routing-quantity" className="ri-quantity-label">الكمية <span>بالطن</span>
                <input id="routing-quantity" data-testid="routing-quantity" type="number" min="0.1" max="200" step="0.001" inputMode="decimal" value={quantity} onChange={(event) => { setQuantity(event.target.value); invalidate(); }} aria-describedby="routing-quantity-hint" aria-invalid={!!error} />
                <small id="routing-quantity-hint">من 0.1 إلى 200 طن، حتى ثلاث منازل عشرية.</small>
              </label>
            </div>
            <ChecklistFields value={checklist} onChange={next => { setChecklist(next); invalidate(); }} prefix="routing"/>
            <p className="ri-form-note">سعر المزرعة التقديري للطن الطازج: {format(CROP_CONFIG[crop].price)} ر.س · {STORAGE_LABEL[storage]}: البيع حتى {CROP_CONFIG[crop].windows[storage].saleHours} ساعة والتبرع حتى {CROP_CONFIG[crop].windows[storage].donationHours} ساعة من القطف.</p>
            <details className="evidence" data-testid="routing-evidence"><summary>مصدر القيم ودرجة اليقين لمحصول {crop}</summary><p><b>النوافذ:</b> {CROP_CONFIG[crop].windowEvidence}</p><p><b>السعر:</b> {CROP_CONFIG[crop].priceEvidence}</p></details>
            {error && <p className="ri-error" role="alert" data-testid="routing-error">{error}</p>}
            <Button type="submit" className="ri-run-button"><span data-testid="run-routing"><ArrowDownUp size={16} /> احسب الخطة الزمنية</span></Button>
          </form>
        </section>
        <aside className="ri-explainer">
          <div className="ri-orbit" aria-hidden="true"><span className="ri-orbit-inner"><Clock3 size={26} /></span><i /><i /><i /></div>
          <span className="ri-kicker">قاعدة النموذج</span>
          <h2>بيع، ثم تبرع، ثم تحويل حيوي</h2>
          <p>الكمية كلها تُعرض أولاً في مسارها التجاري. ما لم يُبع قبل نهاية النافذة ينتقل تلقائياً إلى التبرع قبل نهاية مدته، ثم إلى الأعلاف أو السماد. الترتيب يتبع أولوية إطعام البشر قبل الاستخدامات الأخرى.</p>
          <div className="ri-explainer-note"><Info size={16} /><span>المدد من مراجع منشورة (UC Davis، USDA، WFLO) مع هامش أمان؛ يعتمدها مختص سلامة غذاء معتمد قبل التجربة الميدانية. افتح «مصدر القيم» تحت النموذج.</span></div>
        </aside>
      </div>

      <section className="ri-results" aria-live="polite">
        <SectionTitle title="الخطة الزمنية" subtitle={result ? `${result.crop} · درجة (${GRADE_LETTER[result.quality]}) ${result.quality} · ${STORAGE_LABEL[result.storage]} · ${formatQuantity(result.quantity)} طن` : 'تظهر مراحل الإدراج بعد تشغيل المحاكاة'} action={<span className="ri-status" data-testid="routing-grade-result">{result ? `درجة (${GRADE_LETTER[result.quality]})` : 'بانتظار الإدخال'}</span>} />
        {result ? <>
          <div className="ri-route-grid">
            {result.steps.map((step, index) => {
              const meta = routeMeta(step.route);
              const Icon = meta.icon;
              const window = step.until ? `من الساعة ${format(hoursFrom(step.from))} إلى ${format(hoursFrom(step.until))} بعد القطف` : `من الساعة ${format(hoursFrom(step.from))} بعد القطف · مرحلة نهائية`;
              return <article className={`ri-route-card ${meta.color}`} key={step.stage} data-testid={`routing-stage-${index + 1}`}>
                <div className="ri-route-top"><span className="ri-route-icon"><Icon size={18} /></span><span className="ri-route-number">مرحلة 0{index + 1}</span><span className="ri-route-en">{meta.english}</span></div>
                <h3>{STAGE_LABEL[step.stage]} · {step.route}</h3>
                <div className="ri-route-quantity ri-stage-window" data-testid={`routing-stage-window-${index + 1}`}>{window}</div>
                <div className="ri-route-detail"><small>متى يدخل الغذاء هذه المرحلة؟</small><p>{index === 0 ? 'تبدأ الكمية كلها هنا منذ القطف.' : 'الكمية غير المبيعة فقط عند انتهاء المرحلة السابقة. العروض المعلقة على المسار السابق تنتهي.'}</p></div>
                <div className="ri-route-detail ri-route-price"><small>السعر التجريبي / طن</small><b data-testid={`routing-stage-price-${index + 1}`}>{step.route === 'خيري' ? 'تبرع (0)' : step.price === 0 ? 'تسليم دون مقابل (0)' : `${format(step.price)} ر.س`}</b></div>
              </article>;
            })}
          </div>
          <div className="ri-value-strip" data-testid="routing-value"><div><span className="ri-heading-icon gold"><CircleDollarSign size={20} /></span><div><b>القيمة التجريبية إن بيعت الكمية كلها في المرحلة الأولى</b><p>{result.steps[0].price === 0 ? 'لا قيمة بيع.' : `${format(result.quantity * result.steps[0].price)} ر.س قبل العمولة (افتراض محاكاة، ليس توقعاً).`}</p></div></div></div>
        </> : <div className="ri-empty" data-testid="routing-empty"><ArrowDownUp size={24} /><b>جاهز لتجربة سيناريو</b><p>اختر المحصول وحدّد العيوب والكمية، ثم احسب الخطة الزمنية.</p></div>}
      </section>
    </div>
  );
}

function downloadCsv(name: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function ImpactPage() {
  const state = useDemo();
  const { orders, ledger } = state;
  const kpis = useMemo(() => computeKpis(state), [state]);
  const figures = useMemo(() => {
    const confirmed = orders.filter((order) => order.status === 'confirmed');
    const confirmedIds = new Set(confirmed.map((order) => order.id));
    const byRoute = routes.map((item) => ({
      ...item,
      quantity: confirmed.filter((order) => order.route === item.route).reduce((sum, order) => sum + order.quantity, 0),
    }));
    const net = ledger.filter((entry) => confirmedIds.has(entry.orderId)).reduce((sum, entry) => sum + entry.net, 0);
    return { confirmed, byRoute, net };
  }, [orders, ledger]);
  const total = kpis.humanTons + kpis.bioTons;
  const humanShareOfConfirmed = total ? (kpis.humanTons / total) * 100 : 0;
  const bioShareOfConfirmed = total ? (kpis.bioTons / total) * 100 : 0;

  return (
    <div className="ri-page" dir="rtl" data-testid="impact-page">
      <PageHeading eyebrow="بيانات قابلة للتتبع داخل النموذج" title="لوحة الأثر ومؤشرات التجربة" />
      <SaudiPanelPhoto panel="impact" />
      <div className="ri-intro ri-impact-notice" data-testid="impact-disclaimer"><span className="ri-intro-icon"><Info size={18} /></span><div><b>ما الذي تعنيه الأرقام؟</b><p>البيانات محاكاة؛ ليست غذاءً تم تسليمه فعلياً ولا نتائج ميدانية. المؤشرات الأربعة أدناه هي مؤشرات السؤال البحثي، محسوبة بالمعادلات نفسها التي ستُطبق على سجل التجربة الحقيقي.</p></div></div>

      <section className="panel" data-testid="kpi-section">
        <SectionTitle title="مؤشرات السؤال البحثي" subtitle={`آخر تحديث: ${formatStamp(state.now.toISOString())} (الوقت التجريبي)`} />
        <div className="kpi-grid">
          <div data-testid="kpi-human-share"><Metric label="نسبة الفائض المستفاد منه بشرياً" value={percent(kpis.humanShare)} icon={ShoppingBasket} note={`${formatQuantity(kpis.humanTons)} طن مؤكد في مسارات بشرية ÷ ${formatQuantity(kpis.listedTons)} طن مدرج`} /></div>
          <div data-testid="kpi-match-time"><Metric label="زمن المطابقة (الوسيط)" value={hours(kpis.matchHoursMedian)} unit=" ساعة" icon={Clock3} tone="blue" note={`من الإدراج إلى أول قبول · المتوسط ${hours(kpis.matchHoursAverage)} ساعة · ${kpis.matchedListings} إدراج`} /></div>
          <div data-testid="kpi-net-per-ton"><Metric label="صافي عائد المزارع للطن" value={kpis.netPerTon === null ? '—' : format(kpis.netPerTon)} unit=" ر.س" icon={CircleDollarSign} tone="gold" note="سعر البيع − العمولة 5%؛ حصة النقل غير ممثلة في النموذج" /></div>
          <div data-testid="kpi-dispute-rate"><Metric label="نسبة بلاغات عدم المطابقة" value={percent(kpis.disputeRate)} icon={FlagTriangleRight} tone="aqua" note={`${kpis.disputes} بلاغ من ${kpis.closedDeliveries} تسليم مغلق`} /></div>
        </div>
        <p className="ri-share-note" data-testid="kpi-cascade">انتقل {kpis.reachedDonation} إدراج إلى التبرع، و{kpis.reachedBio} إدراج إلى التحويل الحيوي بعد انتهاء نوافذه.</p>
        <div className="export-row">
          {exportCsv(state).map(file => <Button key={file.name} variant="outline" icon={Download} testId={`export-${file.name.replace('wufrah-', '').replace('.csv', '')}`} onClick={() => downloadCsv(file.name, file.content)}>تصدير {file.label} (CSV)</Button>)}
        </div>
        <p className="ri-share-note">ملفات CSV بترميز UTF-8 وتفتح في Excel؛ تُعالج الخلايا التي تبدأ بـ = أو + أو - أو @ لمنع حقن الصيغ.</p>
      </section>

      <div className="metrics-grid four ri-impact-metrics">
        <div data-testid="impact-confirmed-total"><Metric label="إجمالي الكمية المؤكدة" value={formatQuantity(total)} unit=" طن" icon={Package} note={`${figures.confirmed.length} طلب مؤكد في المحاكاة`} /></div>
        <div data-testid="impact-human-quantity"><Metric label="الموجه للمسارات البشرية" value={formatQuantity(kpis.humanTons)} unit=" طن" icon={ShoppingBasket} tone="blue" note="طازج + تصنيع + خيري" /></div>
        <div data-testid="impact-bio-quantity"><Metric label="الموجه للتحويل الحيوي" value={formatQuantity(kpis.bioTons)} unit=" طن" icon={Leaf} tone="aqua" note="مسار منفصل عن الاستخدام البشري" /></div>
        <div data-testid="impact-net-value"><Metric label="صافي القيمة التجريبية" value={format(figures.net)} unit=" ر.س" icon={CircleDollarSign} tone="gold" note="من دفتر الطلبات المؤكدة فقط" /></div>
      </div>

      <div className="ri-impact-columns">
        <section className="panel ri-breakdown">
          <SectionTitle title="الحصص حسب الوجهة" subtitle="من الكمية في الطلبات المؤكدة فقط" />
          <div className="ri-split-card"><div><span>المسارات البشرية</span><strong data-testid="impact-human-share">{format(humanShareOfConfirmed)}%</strong><small>{formatQuantity(kpis.humanTons)} طن</small></div><div><span>التحويل الحيوي</span><strong data-testid="impact-bio-share">{format(bioShareOfConfirmed)}%</strong><small>{formatQuantity(kpis.bioTons)} طن</small></div></div>
          <div className="ri-bar ri-impact-bar" aria-hidden="true"><span className="green" style={{ width: `${humanShareOfConfirmed}%` }} /><span className="earth" style={{ width: `${bioShareOfConfirmed}%` }} /></div>
          <p className="ri-share-note">النسب من إجمالي الكمية المؤكدة، وليست نسبة غذاء آمن. {total === 0 ? 'لا توجد كمية مؤكدة حتى الآن.' : ''}</p>
          <div className="ri-route-list">{figures.byRoute.map((item, index) => <div className="ri-route-row" key={item.route} data-testid={`impact-route-0${index + 1}`}><i className={item.color} /><span>{item.route}</span><b>{formatQuantity(item.quantity)} <small>طن</small></b></div>)}</div>
        </section>
        <aside className="panel ri-method">
          <SectionTitle title="كيف تُقرأ اللوحة؟" subtitle="حدود الحساب ومصدره" />
          <div className="ri-method-step"><span>01</span><div><b>حالات مؤكدة فقط</b><p>نستبعد الطلبات المقبولة أو قيد النقل أو المسلّمة أو المبلّغ عنها ما لم تصبح حالتها «مؤكد».</p></div></div>
          <div className="ri-method-step"><span>02</span><div><b>صافي القيمة من الدفتر</b><p>نجمع صافي قيود الدفتر المرتبطة بالطلبات المؤكدة، وليس القيمة النظرية للتوجيه.</p></div></div>
          <div className="ri-method-step"><span>03</span><div><b>لا ادعاء بأثر بيئي</b><p>لا نحتسب ماءً أو كربوناً متجنباً دون معاملات لكل محصول ومنهجية موثقة وخط أساس؛ ولا تعرض هذه اللوحة وفراً مائياً أو نتائج بيئية محققة.</p></div></div>
          <div className="ri-method-step"><span>04</span><div><b><Check size={13} /> قابلة للتدقيق</b><p>كل رقم هنا يمكن إعادة حسابه من ملفات CSV المصدّرة.</p></div></div>
        </aside>
      </div>
    </div>
  );
}
