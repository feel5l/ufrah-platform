import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'wouter';
import { JUDGE_NOW, JUDGE_STEPS, judgeSnapshot } from '../lib/judge-scenario';
import { effectiveNow } from '../lib/demo-logic';
import { evaluateCascade } from '../lib/cascade-engine';
import { calculateEconomics } from '../lib/economics';
import { researchImpact } from '../lib/research-impact';
import { downloadText } from '../components/data-safety';
import '../competition.css';

const TOTAL = JUDGE_STEPS.reduce((n, s) => n + s.seconds, 0);
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const sar = (n: number | null) => (n === null ? 'مجهول' : `${n.toLocaleString('ar-SA', { maximumFractionDigits: 2 })} ر.س`);
const STATUS = { eligible: 'مستوفٍ للقواعد', review: 'يحتاج مراجعة', quarantine: 'عزل وتحقق' };
const ORDER: Record<string, string> = { accepted: 'مقبول', in_transit: 'قيد النقل', delivered: 'وصل', confirmed: 'مؤكد الاستلام', disputed: 'عدم مطابقة', cancelled: 'ملغى' };
const QA: [string, string][] = [
  ['هل تثبت وفرة سلامة الغذاء؟', 'لا. القرار قواعد احترازية للفرز والتنسيق، وليس شهادة سلامة؛ يلزم مختص.'],
  ['كيف تثبتون الأثر؟', 'بخط أساس لمصير مماثل دون وفرة، واستخدام فعلي موثق. لا يوجد ذلك بعد.'],
  ['هل الذكاء الاصطناعي حقيقي؟', 'لا. الفحص يدوي بقائمة عيوب؛ لا تحليل صور.'],
  ['هل المستخدمون حقيقيون؟', 'لا. نموذج محلي في المتصفح بلا مستخدمين أو جهات فعلية.'],
  ['هل المال حقيقي؟', 'لا. القيود والمحفظة افتراضية بلا دفع أو تسوية.'],
  ['ماذا يلزم للتوسع؟', 'خادم ومصادقة وصلاحيات ومعاملات متسقة وسجل تدقيق محمي.'],
  ['هل راجعتم المراجع الرسمية؟', 'دليل المسابقة الرسمي غير متحقق منه لدينا، والمراجع العلمية قيد المراجعة.'],
  ['هل يرث الرطب نوافذ التمر؟', 'لا. الخلال والرطب يحالان إلى المراجعة ولا يرثان نوافذ التمر.'],
  ['ماذا لو تغيرت حال الطلب؟', 'يُعاد التقييم قبل كل خطوة، ويوقف الطلب للمراجعة عند تغير المسار أو نقص البيانات.'],
];

export default function JudgePage() {
  const [step, setStep] = useState(0);
  const [fsNote, setFsNote] = useState('');
  const headRef = useRef<HTMLHeadingElement>(null);
  const first = useRef(true);
  const snap = useMemo(() => judgeSnapshot(step), [step]);
  const now = effectiveNow(snap, new Date(JUDGE_NOW));
  const listing = snap.listings[0];
  const order = snap.orders[0];
  const decision = listing ? evaluateCascade(listing, now) : null;
  const costs = order ? snap.costs?.[order.id] : undefined;
  let econ: ReturnType<typeof calculateEconomics> | null = null;
  if (order && costs) { try { econ = calculateEconomics(order.quantity, order.price, costs, order.route !== 'خيري' && order.route !== 'تحويل حيوي'); } catch { econ = null; } }
  const impact = researchImpact(snap);
  const s = JUDGE_STEPS[step];
  const remaining = JUDGE_STEPS.slice(step).reduce((n, x) => n + x.seconds, 0);
  const last = JUDGE_STEPS.length - 1;

  useEffect(() => { if (first.current) { first.current = false; return; } headRef.current?.focus(); }, [step]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName))) return;
      if (e.key === 'ArrowLeft') setStep(x => Math.min(last, x + 1));
      if (e.key === 'ArrowRight') setStep(x => Math.max(0, x - 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [last]);

  const fullscreen = () => {
    const el = document.documentElement;
    if (!el.requestFullscreen) { setFsNote('ملء الشاشة غير مدعوم في هذا المتصفح.'); return; }
    el.requestFullscreen().then(() => setFsNote('')).catch(() => setFsNote('رفض المتصفح ملء الشاشة؛ العرض مستمر بالحجم الحالي.'));
  };
  const exportSnap = () => downloadText(`wufrah-judge-step-${step + 1}.json`, JSON.stringify({ mode: 'simulation', scenario: 'judge-fixed', step: step + 1, title: s.title, at: now.toISOString(), decision, economics: econ, impact, state: snap }, null, 2));

  return <div className="jg" dir="rtl">
    <div className="jg-bar" role="note">سيناريو تحكيم معزول بساعة ثابتة ({new Date(JUDGE_NOW).toLocaleString('ar-SA')}). لا يقرأ بياناتك ولا يغيّرها، ولا يتأثر بالوقت الحقيقي.</div>
    <header className="jg-head">
      <div>
        <span className="jg-count" data-testid="judge-step">اللقطة {step + 1} من {JUDGE_STEPS.length}</span>
        <h1 ref={headRef} tabIndex={-1} aria-live="polite">{s.title}</h1>
      </div>
      <div className="jg-time"><span>مدة اللقطة {mmss(s.seconds)}</span><b data-testid="judge-remaining">المتبقي {mmss(remaining)} من {mmss(TOTAL)}</b></div>
    </header>
    <div className="jg-progress" aria-hidden="true">{JUDGE_STEPS.map((x, i) => <i key={x.title} className={i <= step ? 'on' : ''} style={{ flexGrow: x.seconds }}/>)}</div>
    <p className="jg-lead">{s.text}</p>

    <section className="jg-stage" aria-label={`محتوى اللقطة: ${s.title}`}>
      {step === 0 && <div className="jg-split">
        <dl className="jg-kv">
          <div><dt>ملف المزرعة التجريبي</dt><dd>{snap.farmProfile?.name} · {snap.farmProfile?.region}</dd></div>
          <div><dt>المشكلة</dt><dd>تأخر إيجاد جهة مناسبة قد يُفقد الفائض قيمته.</dd></div>
          <div><dt>الفرضية</dt><dd>التنسيق المفسّر قد يقلل زمن المطابقة ويحسن العائد والاستفادة الفعلية؛ غير مثبت ميدانيًا.</dd></div>
          <div><dt>الابتكار</dt><dd>شلال زمني يبدأ من القطف، وجواز دفعة يُظهر النواقص بدل افتراضها، وإعادة تقييم قبل كل خطوة.</dd></div>
        </dl>
        <figure className="jg-photo"><img src={`${import.meta.env.BASE_URL}images/saudi-date-farm.jpg`} alt="نخيل مثمر في مزارع هضيم بالسعودية" width="1024" height="1024"/>
          <figcaption>تصوير: سليمان الجربوع · <a href={`https://commons.wikimedia.org/wiki/File:${encodeURIComponent('مزرعة-هضيم-.jpg')}`} target="_blank" rel="noreferrer">ويكيميديا كومنز</a> · <span lang="en">CC BY 4.0</span> · صورة سياقية</figcaption></figure>
      </div>}

      {step === 1 && listing && <dl className="jg-kv">
        <div><dt>الدفعة</dt><dd>{listing.crop} · {listing.originalQuantity} طن · {listing.region}</dd></div>
        <div><dt>القطف والحفظ</dt><dd>{new Date(listing.harvestAt).toLocaleString('ar-SA')} · {listing.storage === 'cold' ? 'مبرد' : 'دون تبريد'}</dd></div>
        <div><dt>الحرارة</dt><dd>{listing.passport?.temperatureC ?? 'مجهولة'} °م (إقرار سيناريو)</dd></div>
        <div><dt>المصدر</dt><dd>{listing.passport?.source}</dd></div>
        <div><dt>القرار</dt><dd>{decision ? `${STATUS[decision.status]} · ${decision.route ?? 'لا مسار'}` : '—'}</dd></div>
        <div className="wide"><dt>سبب القرار</dt><dd>{decision?.reasons.join(' ')}</dd></div>
      </dl>}

      {step === 2 && listing && <div className="jg-qty">
        <div><span>الأصل</span><b>{listing.originalQuantity}</b><small>طن</small></div>
        <div className="on"><span>مقبول</span><b>{order?.quantity ?? 0}</b><small>طن</small></div>
        <div><span>الباقي</span><b>{listing.quantity}</b><small>طن</small></div>
        <p>العروض: {snap.offers.map(o => `${o.quantity} طن (${o.status === 'accepted' ? `مقبول ${o.acceptedQuantity ?? o.quantity} طن` : o.status === 'expired' ? 'منتهٍ' : o.status === 'rejected' ? 'مرفوض' : 'معلّق'})`).join('، ')}</p>
      </div>}

      {(step === 3 || step === 4) && order && <dl className="jg-kv">
        <div><dt>تجهيز الشحنة</dt><dd>{order.preparedAt ? 'تم التجهيز' : 'بانتظار التجهيز'}</dd></div>
        {order.receipt && <div><dt>الاستلام التجريبي</dt><dd data-testid="judge-receipt">{order.receipt.observedQuantity} طن مرصودة · {order.receipt.acceptedQuantity} طن مطابقة</dd></div>}
        <div><dt>حالة الطلب</dt><dd>{ORDER[order.status]}</dd></div>
        <div><dt>الشاحنة</dt><dd>{snap.trucks.find(t => t.id === order.truckId)?.name ?? 'غير محجوزة'}</dd></div>
        <div><dt>مراجعة</dt><dd>{snap.reviews?.[order.id]?.reason ?? 'لا مراجعة معلقة'}</dd></div>
        <div><dt>قيود افتراضية</dt><dd data-testid="judge-ledger">{snap.ledger.length} قيد{snap.ledger[0] ? ` · صافي ${sar(snap.ledger[0].net)}` : ''}</dd></div>
      </dl>}

      {(step === 5 || step === 6) && listing && <dl className="jg-kv">
        <div><dt>ساعة السيناريو</dt><dd>{now.toLocaleString('ar-SA')}</dd></div>
        <div><dt>الباقي</dt><dd>{listing.quantity} طن · {listing.route}</dd></div>
        <div><dt>القرار</dt><dd>{decision ? `${STATUS[decision.status]} · ${decision.route ?? 'لا مسار حتى المراجعة'}` : '—'}</dd></div>
        <div className="wide"><dt>الأسباب والنواقص</dt><dd>{[...(decision?.reasons ?? []), ...(decision?.missing ?? [])].join(' · ')}</dd></div>
        <div className="wide"><dt>سجل المسار</dt><dd>{listing.history.map(h => h.route).join(' ← ')}</dd></div>
      </dl>}

      {step === 7 && <dl className="jg-kv">
        {econ ? <>
          <div><dt>الإجمالي</dt><dd>{sar(econ.gross)}</dd></div>
          <div><dt>العمولة 5%</dt><dd>{sar(econ.commission)}</dd></div>
          <div><dt>التكاليف المفترضة</dt><dd>{sar(econ.knownCosts)}</dd></div>
          <div><dt>الصافي</dt><dd>{econ.complete ? sar(econ.net) : 'غير محسوب'}</dd></div>
          <div><dt>سعر التعادل للطن</dt><dd>{sar(econ.breakEvenPerTon)}</dd></div>
          <div className="wide"><dt>مرجع التكاليف</dt><dd>{costs?.reference}</dd></div>
        </> : <div className="wide"><dt>الاقتصاد</dt><dd>لا تكاليف مسجلة لهذا الطلب.</dd></div>}
      </dl>}

      {step === 8 && <>
        <span className="jg-tag">simulation</span>
        <dl className="jg-kv">
          <div><dt>مقبول</dt><dd>{impact.acceptedTons} طن</dd></div>
          <div><dt>مستلم</dt><dd>{impact.receivedTons} طن</dd></div>
          <div><dt>مؤكد</dt><dd>{impact.confirmedTons} طن</dd></div>
          <div><dt>متبقٍ</dt><dd>{impact.remainingTons} طن</dd></div>
          <div><dt>هدر / مياه / انبعاثات</dt><dd>غير متاحة</dd></div>
          <div><dt>سجلات ميدانية</dt><dd>{impact.fieldRecords}</dd></div>
        </dl>
        <p className="jg-small">{impact.limitation}</p>
      </>}

      {step === 9 && <>
        <div className="jg-qa">{QA.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}</div>
        <p className="jg-small">الروابط التالية تخرج من السيناريو إلى نسختك المحلية الأصلية وبياناتها، ولا تعرض هذا السيناريو:</p>
        <div className="cp-links"><Link href="/passport">جواز الدفعة (النسخة الأصلية)</Link><Link href="/simulation">المختبر (النسخة الأصلية)</Link><Link href="/evidence">الأدلة (النسخة الأصلية)</Link></div>
      </>}
    </section>

    {decision && <details className="jg-details"><summary>المرجع والتحذيرات</summary><p>{decision.reference}</p><ul>{decision.warnings.map(w => <li key={w}>{w}</li>)}</ul></details>}

    <nav className="jg-nav" aria-label="تنقل العرض">
      <button type="button" className="btn outline" data-testid="judge-prev" disabled={step === 0} onClick={() => setStep(x => Math.max(0, x - 1))}>السابق</button>
      <button type="button" className="btn primary" data-testid="judge-next" disabled={step === last} onClick={() => setStep(x => Math.min(last, x + 1))}>التالي</button>
      <button type="button" className="btn light" data-testid="judge-reset" onClick={() => setStep(0)}>إعادة</button>
      <button type="button" className="btn light" data-testid="judge-fullscreen" onClick={fullscreen}>ملء الشاشة</button>
      <button type="button" className="btn light" data-testid="judge-export" onClick={exportSnap}>تصدير اللقطة JSON</button>
      <Link href="/" className="btn outline" data-testid="judge-exit">خروج</Link>
    </nav>
    {fsNote && <p className="jg-small" role="status">{fsNote}</p>}
    <p className="jg-small">الأسهم: اليسار للتالي واليمين للسابق.</p>
  </div>;
}
