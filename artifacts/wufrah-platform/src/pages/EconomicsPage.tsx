import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useSearch } from 'wouter';
import { farmJourneyHref } from '@/lib/farm-journey';
import { useDemo } from '../lib/demo-context';
import { calculateEconomics } from '../lib/economics';
import { COST_KEYS, EMPTY_COSTS, type CostInput } from '../lib/competition-types';
import { Button, PageHeading, SectionTitle } from '../components/demo-ui';
import '../competition.css';

type Key = typeof COST_KEYS[number];
const LABEL: Record<Key, string> = { transport: 'النقل', sorting: 'الفرز', packaging: 'التعبئة', cooling: 'التبريد', storage: 'التخزين', fees: 'الرسوم', other: 'أخرى' };
const SRC: Record<CostInput['source'], string> = { entered: 'مدخل يدويًا', reference: 'مرجع منشور', field: 'سجل ميداني' };
const money = (n: number | null) => (n === null ? 'مجهول' : `${n.toLocaleString('ar-SA', { maximumFractionDigits: 2 })} ر.س`);
const toNum = (s: string) => (s.trim() === '' ? null : Number(s));
type Strs = Record<Key, string>;
const toStrs = (c: CostInput): Strs => Object.fromEntries(COST_KEYS.map(k => [k, c[k] === null ? '' : String(c[k])])) as Strs;

export default function EconomicsPage() {
  const demo = useDemo();
  const orderId = new URLSearchParams(useSearch()).get('order') ?? demo.orders[0]?.id ?? '';
  const [, navigate] = useLocation();
  const order = demo.orders.find(o => o.id === orderId);
  const [vals, setVals] = useState<Strs>(toStrs(EMPTY_COSTS));
  const [source, setSource] = useState<CostInput['source']>('entered');
  const [reference, setReference] = useState('');
  const [tradPrice, setTradPrice] = useState('');
  const [tradCosts, setTradCosts] = useState('');
  const [sunk, setSunk] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    const c = (orderId && demo.costs?.[orderId]) || EMPTY_COSTS;
    setVals(toStrs(c)); setSource(c.source); setReference(c.reference); setMsg(null);
  }, [orderId]); // eslint-disable-line react-hooks/exhaustive-deps

  const costs: CostInput = { ...(Object.fromEntries(COST_KEYS.map(k => [k, toNum(vals[k])])) as Record<Key, number | null>), source, reference };
  const commercial = order ? order.route !== 'خيري' && order.route !== 'تحويل حيوي' : true;
  let econ: ReturnType<typeof calculateEconomics> | null = null; let err = '';
  if (order) { try { econ = calculateEconomics(order.quantity, order.price, costs, commercial); } catch (e) { err = e instanceof Error ? e.message : 'مدخلات غير صالحة'; } }
  const tp = toNum(tradPrice), tc = toNum(tradCosts), sk = toNum(sunk);
  const validMoney = (n: number | null): n is number => n !== null && Number.isFinite(n) && n >= 0 && n <= 1e9 && Math.abs(n * 100 - Math.round(n * 100)) < 0.00001;
  const tradNet = order && validMoney(tp) && validMoney(tc) ? Math.round((order.quantity * tp - tc) * 100) / 100 : null;
  const unsold = validMoney(sk) ? -sk : null;

  const save = (e: FormEvent) => {
    e.preventDefault(); if (!order) return;
    const r = demo.dispatch({ type: 'costs', orderId: order.id, data: costs });
    setMsg(r.ok ? { ok: true, text: 'حُفظت التكاليف محليًا.' } : { ok: false, text: r.error });
  };

  return <div className="cp">
    <PageHeading eyebrow="اقتصاديات الطلب" title="العائد بعد التكاليف المدخلة"/>
    <p className="cp-note">الحقل الفارغ يعني تكلفة مجهولة وليس صفرًا. لا يُحسب صافٍ ولا يُدعى ربح ما لم تكتمل كل التكاليف. أدخل صفرًا فقط إذا كانت التكلفة فعلًا صفرًا.</p>
    <div className="panel cp-pick">
      <label htmlFor="ec-order">الطلب
        <select id="ec-order" data-testid="select-order" value={orderId} onChange={e => navigate(`/economics?order=${encodeURIComponent(e.target.value)}`)}>
          {!order && <option value={orderId}>لا يوجد طلب مطابق</option>}
          {demo.orders.map(o => <option key={o.id} value={o.id}>{o.crop} — {o.quantity} طن — {o.status} — {o.id}</option>)}
        </select>
      </label>
      <div className="cp-links">{order && <Link href={farmJourneyHref(order.listingId, order.id)}>العودة إلى تسوية الدفعة</Link>}<Link href="/wallet">المحفظة</Link><Link href="/logistics">النقل</Link><Link href="/marketplace">سوق الفوائض</Link><Link href="/impact">الأثر</Link></div>
    </div>
    {!order ? <div className="panel">لا يوجد طلب. تنشأ الطلبات عند قبول المزارع لعرض من <Link href="/farm" className="text-link">المزرعة</Link>.</div> : <>
      {order.status !== 'confirmed' && <p className="cp-note">
        تقدير افتراضي لقيمة الطلب وتكاليفه. الطلب غير مؤكد ولم يُنشأ له قيد مالي.
      </p>}
      <div className="cp-grid">
        <section className="panel">
          <SectionTitle title="تكاليف الطلب" subtitle={`${order.quantity} طن × ${order.price} ر.س — ${order.route}`}/>
          <form className="cp-form" onSubmit={save}>
            {COST_KEYS.map(k => <label key={k}>{LABEL[k]} (ر.س)<input type="number" min={0} step="0.01" data-testid={`input-cost-${k}`} value={vals[k]} placeholder="مجهول" onChange={e => setVals(v => ({ ...v, [k]: e.target.value }))}/></label>)}
            <label>مصدر البيانات<select data-testid="input-cost-source" value={source} onChange={e => setSource(e.target.value as CostInput['source'])}>{Object.entries(SRC).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
            <label className="wide">المرجع{source === 'field' && ' (مطلوب للسجل الميداني)'}<input data-testid="input-cost-reference" maxLength={2000} value={reference} onChange={e => setReference(e.target.value)}/></label>
            <div className="wide"><Button type="submit" testId="button-save-costs" disabled={!!err}>حفظ التكاليف</Button></div>
            {err && <div className="wide cp-msg err">{err}</div>}
            {msg && <div className={`wide cp-msg ${msg.ok ? '' : 'err'}`} role="status">{msg.text}</div>}
          </form>
        </section>
        <section className="panel">
          <SectionTitle title="الحساب عبر وفرة" subtitle={commercial ? 'عمولة 5% من الإجمالي' : 'مسار غير تجاري: لا إيراد ولا عمولة'}/>
          {econ && <dl className="cp-kv">
            <div><dt>الإجمالي</dt><dd>{money(econ.gross)}</dd></div>
            <div><dt>العمولة</dt><dd>{money(econ.commission)}</dd></div>
            <div><dt>التكاليف المعروفة</dt><dd>{money(econ.knownCosts)}</dd></div>
            <div><dt>اكتمال التكاليف</dt><dd>{econ.complete ? 'مكتملة' : 'ناقصة'}</dd></div>
            <div><dt>الصافي</dt><dd data-testid="text-net">{econ.complete ? money(econ.net) : 'غير محسوب — تكاليف مجهولة'}</dd></div>
            <div><dt>الصافي للطن</dt><dd>{money(econ.netPerTon)}</dd></div>
            <div><dt>سعر التعادل للطن</dt><dd>{money(econ.breakEvenPerTon)}</dd></div>
          </dl>}
        </section>
      </div>
      <section className="panel">
        <SectionTitle title="مقارنة يدوية" subtitle="المسار التقليدي بلا عمولة، وعدم البيع، بأرقام تدخلها أنت فقط."/>
        <div className="cp-form">
          <label>السعر التقليدي (ر.س/طن)<input type="number" min={0} data-testid="input-trad-price" value={tradPrice} onChange={e => setTradPrice(e.target.value)} placeholder="مجهول"/></label>
          <label>إجمالي التكاليف التقليدية (ر.س)<input type="number" min={0} data-testid="input-trad-costs" value={tradCosts} onChange={e => setTradCosts(e.target.value)} placeholder="مجهول"/></label>
          <label className="wide">تكاليف متكبدة إن لم يُبع (ر.س)<input type="number" min={0} data-testid="input-sunk" value={sunk} onChange={e => setSunk(e.target.value)} placeholder="مجهول"/></label>
        </div>
        <div className="table-wrap"><table><thead><tr><th>المسار</th><th>الصافي</th><th>ملاحظة</th></tr></thead><tbody>
          <tr><td>وفرة</td><td>{econ?.complete ? money(econ.net) : 'مجهول'}</td><td>بعد عمولة 5% والتكاليف المسجلة</td></tr>
          <tr><td>تقليدي</td><td>{money(tradNet)}</td><td>بلا عمولة؛ يلزم السعر والتكاليف</td></tr>
          <tr><td>عدم البيع</td><td>{money(unsold)}</td><td>خسارة التكاليف المدخلة فقط، لا قيمة مصطنعة</td></tr>
        </tbody></table></div>
        {econ?.complete && tradNet !== null && econ.net !== null && <p className="cp-msg">الفرق المحسوب (وفرة ناقص التقليدي): {money(Math.round((econ.net - tradNet) * 100) / 100)}. يعكس الأرقام المدخلة فقط.</p>}
      </section>
    </>}
  </div>;
}
