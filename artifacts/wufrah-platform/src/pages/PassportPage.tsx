import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useSearch } from 'wouter';
import QRCode from 'qrcode';
import { dispositionPriority, farmJourneyHref } from '@/lib/farm-journey';
import { useDemo } from '../lib/demo-context';
import { EMPTY_PASSPORT, evaluateCascade } from '../lib/cascade-engine';
import type { DataSource, Maturity, PassportData } from '../lib/competition-types';
import { Button, PageHeading, SectionTitle } from '../components/demo-ui';
import '../competition.css';

const MATURITY: Record<Maturity, string> = { unknown: 'غير معروف', 'crop-appropriate': 'مناسب للمحصول', khalal: 'خلال', rutab: 'رطب', tamr: 'تمر' };
const SOURCE: Record<DataSource, string> = { measured: 'قياس', declared: 'إقرار', assumed: 'افتراض', unknown: 'غير معروف' };
const STATUS = { eligible: 'مستوفٍ للقواعد', review: 'يحتاج مراجعة', quarantine: 'عزل وتحقق' };
const fmt = (s?: string) => (s ? new Date(s).toLocaleString('ar-SA') : '—');

export default function PassportPage() {
  const demo = useDemo();
  const search = useSearch();
  const [, navigate] = useLocation();
  const query = new URLSearchParams(search);
  const id = query.get('id') ?? demo.listings[0]?.id ?? '';
  const listing = demo.listings.find(l => l.id === id);
  const [form, setForm] = useState<PassportData>(EMPTY_PASSPORT);
  const [temp, setTemp] = useState('');
  const [hours, setHours] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [qr, setQr] = useState('');
  const link = `${window.location.origin}${import.meta.env.BASE_URL.replace(/\/$/, '')}/passport?id=${encodeURIComponent(id)}`;

  useEffect(() => {
    const p = listing?.passport ?? EMPTY_PASSPORT;
    setForm(p); setTemp(p.temperatureC === null ? '' : String(p.temperatureC)); setHours(p.transportHours === null ? '' : String(p.transportHours)); setMsg(null);
  }, [listing?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!id) { setQr(''); return; }
    QRCode.toDataURL(link, { margin: 1, width: 360 }).then(setQr).catch(() => setQr(''));
  }, [link, id]);

  const set = <K extends keyof PassportData>(k: K, v: PassportData[K]) => setForm(f => ({ ...f, [k]: v }));

  const save = (e: FormEvent) => {
    e.preventDefault();
    if (!listing) return;
    const data: PassportData = { ...form, temperatureC: temp.trim() === '' ? null : Number(temp), transportHours: hours.trim() === '' ? null : Number(hours), checkedAt: demo.now.toISOString() };
    const r = demo.dispatch({ type: 'passport', listingId: listing.id, data });
    setMsg(r.ok ? { ok: true, text: 'حُفظ الجواز محليًا في هذا المتصفح. الحفظ ليس اعتماد سلامة.' } : { ok: false, text: r.error });
  };

  if (!demo.listings.length) return <div className="cp"><PageHeading eyebrow="جواز الدفعة" title="لا توجد دفعات بعد"/><div className="panel">انشر دفعة فائض أولًا من <Link href="/farm" className="text-link">صفحة المزرعة</Link>.</div></div>;

  const d = listing ? evaluateCascade(listing, demo.now) : null;
  const offers = demo.offers.filter(o => o.listingId === id);
  const orders = demo.orders.filter(o => o.listingId === id);
  const audit = (demo.audit ?? []).filter(a => a.entityId === id || orders.some(o => o.id === a.entityId) || offers.some(o => o.id === a.entityId));
  const selectedOrder = orders.find(order => order.id === query.get('order'));
  const p = listing?.passport;

  return <div className="cp">
    <PageHeading eyebrow="جواز الدفعة" title="تفسير قرار الفائض"/>
    <p className="cp-note">مساحة محلية لتفسير القرار وتوثيق الفحص يدويًا. ليست اعتماد سلامة غذائية ولا سوقًا متصلًا. لا يُفترض أي بيانات أهلية أو حرارة أو دليل ميداني.</p>
    <div className="panel cp-pick">
      <label htmlFor="pp-listing">الدفعة
        <select id="pp-listing" data-testid="select-listing" value={id} onChange={e => navigate(`/passport?id=${encodeURIComponent(e.target.value)}`)}>
          {demo.listings.map(l => <option key={l.id} value={l.id}>{l.crop} — {l.farm} — {l.id}</option>)}
        </select>
      </label>
      <div className="cp-links"><Link href="/farm">المزرعة</Link>{listing && <Link href={farmJourneyHref(id, selectedOrder?.id)}>متابعة رحلة الدفعة</Link>}<Link href="/marketplace">سوق الفوائض</Link><Link href="/routing">التوجيه</Link><Link href="/logistics">النقل</Link><Link href={`/smart-match?id=${encodeURIComponent(id)}`}>الترشيح</Link></div>
    </div>
    {!listing || !d ? <div className="panel">لم تُعثر على الدفعة {id}.</div> : <>
      <div className="cp-grid">
        <section className="panel">
          <SectionTitle title="القرار الحالي" subtitle={d.completeness}/>
          <span className={`cp-status ${d.status}`} data-testid="status-decision">{STATUS[d.status]}</span>
          <dl className="cp-kv" style={{ marginTop: 10 }}>
            <div><dt>المسار المقترح</dt><dd>{d.route ?? 'لا مسار حتى التحقق'}</dd></div>
            <div><dt>الوقت المتبقي (تقدير)</dt><dd>{d.remainingHours === null ? 'غير معروف' : `${d.remainingHours.toFixed(1)} ساعة`}</dd></div>
          </dl>
          <p>مؤشر تصريف تجريبي للمتبقي — {dispositionPriority(d, listing.quantity).label}. مؤشر تنسيقي غير معتمد علميًا.</p>
          <h3>الأسباب</h3><ul>{d.reasons.map(r => <li key={r}>{r}</li>)}</ul>
          {d.missing.length > 0 && <><h3>بيانات ناقصة</h3><ul>{d.missing.map(r => <li key={r}>{r}</li>)}</ul></>}
          <h3>تحذيرات</h3><ul>{d.warnings.map(r => <li key={r}>{r}</li>)}</ul>
          <h3>المرجع</h3><p style={{ fontSize: 12, lineHeight: 1.9 }}>{d.reference}</p>
        </section>
        <aside className="panel cp-qr">
          <SectionTitle title="رمز QR للمعاينة"/>
          {qr ? <img src={qr} alt={`رمز QR لرابط جواز الدفعة ${id}`} data-testid="img-qr"/> : <span>تعذر إنشاء الرمز.</span>}
          <code>{link}</code>
          <span>يحتوي الرابط ومعرّف الدفعة فقط. هو رابط معاينة في هذا المتصفح؛ البيانات محلية ولن تظهر على جهاز آخر، والرمز لا يوثّق شيئًا.</span>
        </aside>
      </div>
      <section className="panel">
        <SectionTitle title="بيانات الدفعة"/>
        <dl className="cp-kv">
          {([['المحصول', listing.crop], ['الجودة', listing.quality], ['المزرعة', listing.farm], ['المنطقة', listing.region], ['الكمية', `${listing.quantity} / ${listing.originalQuantity} طن`], ['السعر', `${listing.price} ر.س/طن`], ['المسار', listing.route], ['الحفظ', listing.storage === 'cold' ? 'مبرد' : 'دون تبريد'], ['القطف', fmt(listing.harvestAt)], ['الاستلام', listing.pickupDate], ['النشر', fmt(listing.createdAt)], ['عيوب ظاهرة', Object.entries(listing.checklist).filter(([, v]) => v).map(([k]) => k).join('، ') || 'لا شيء مسجل']] as const).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
        </dl>
        {listing.photo && <figure>
          <img className="w-full max-w-xs rounded-lg" src={listing.photo} alt="صورة محلية للدفعة"/>
          <figcaption>صورة توثيقية محفوظة في المتصفح.</figcaption>
        </figure>}
        <h3>الجواز المحفوظ</h3>
        {p ? <dl className="cp-kv">
          {([['النضج', MATURITY[p.maturity]], ['الحرارة', p.temperatureC === null ? 'غير مسجلة' : `${p.temperatureC} °م`], ['مصدر الحرارة', SOURCE[p.temperatureSource]], ['توثيق الحفظ', p.storageEvidence || '—'], ['ساعات النقل', p.transportHours ?? '—'], ['أهلية الجهة', p.recipientEligible ? 'مُقرة' : 'غير مُقرة'], ['مرجع الأهلية', p.recipientEvidence || '—'], ['قبول منشأة حيوية', p.bioFacilityAccepted ? 'نعم' : 'لا'], ['المصدر', p.source || '—'], ['الدليل', p.evidence || '—'], ['النمط', p.mode === 'field' ? 'ميداني' : 'محاكاة'], ['وقت الفحص', fmt(p.checkedAt)]] as const).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
        </dl> : <p style={{ fontSize: 12 }}>لا يوجد جواز محفوظ لهذه الدفعة.</p>}
        <h3>سجل المسارات</h3>
        <ul>{listing.history.map(h => <li key={h.at + h.route}>{fmt(h.at)} — {h.route} ({h.price} ر.س): {h.reason}</li>)}</ul>
      </section>
      <section className="panel">
        <SectionTitle title="فحص تكميلي يدوي" subtitle="يُسجَّل وقت الفحص تلقائيًا بالوقت التجريبي الحالي عند الحفظ."/>
        <form className="cp-form" onSubmit={save}>
          <label>مرحلة النضج<select data-testid="input-maturity" value={form.maturity} onChange={e => set('maturity', e.target.value as Maturity)}>{Object.entries(MATURITY).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          <label>درجة الحرارة (°م)<input data-testid="input-temperature" type="number" step="0.1" min={-50} max={80} value={temp} onChange={e => setTemp(e.target.value)} placeholder="اتركه فارغًا إن لم يُقس"/></label>
          <label>مصدر الحرارة<select data-testid="input-temp-source" value={form.temperatureSource} onChange={e => set('temperatureSource', e.target.value as DataSource)}>{Object.entries(SOURCE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          <label>ساعات النقل المتوقعة<input data-testid="input-transport-hours" type="number" step="0.5" min={0} max={720} value={hours} onChange={e => setHours(e.target.value)}/></label>
          <label className="cp-check wide"><input type="checkbox" checked={form.storageChanged ?? false} onChange={e => set('storageChanged', e.target.checked || undefined)}/>تغيّرت ظروف الحفظ وتحتاج إلى مراجعة</label>
          <label className="wide">توثيق الحفظ المبرد<textarea data-testid="input-storage-evidence" maxLength={2000} value={form.storageEvidence} onChange={e => set('storageEvidence', e.target.value)}/></label>
          <label className="cp-check"><input data-testid="input-recipient-eligible" type="checkbox" checked={form.recipientEligible} onChange={e => set('recipientEligible', e.target.checked)}/>أقر بأهلية جهة الاستلام</label>
          <label className="cp-check"><input data-testid="input-bio-accepted" type="checkbox" checked={form.bioFacilityAccepted} onChange={e => set('bioFacilityAccepted', e.target.checked)}/>قبول منشأة تحويل حيوي</label>
          <label className="wide">مرجع أهلية الجهة<textarea data-testid="input-recipient-evidence" maxLength={2000} value={form.recipientEvidence} onChange={e => set('recipientEvidence', e.target.value)}/></label>
          <label>مصدر الدفعة<input data-testid="input-source" maxLength={2000} value={form.source} onChange={e => set('source', e.target.value)}/></label>
          <label>النمط<select data-testid="input-mode" value={form.mode} onChange={e => set('mode', e.target.value as PassportData['mode'])}><option value="simulation">محاكاة</option><option value="field">ميداني</option></select></label>
          <label className="wide">مرجع الإثبات<textarea data-testid="input-evidence" maxLength={2000} value={form.evidence} onChange={e => set('evidence', e.target.value)}/></label>
          <div className="wide"><Button type="submit" testId="button-save-passport">حفظ الجواز محليًا</Button></div>
          {msg && <div className={`wide cp-msg ${msg.ok ? '' : 'err'}`} role="status">{msg.text}</div>}
        </form>
      </section>
      <section className="panel">
        <SectionTitle title="العروض والطلبات والنقل"/>
        <h3>العروض ({offers.length})</h3>
        <ul>{offers.map(o => <li key={o.id}>{o.id}: {o.quantity} طن × {o.price} ر.س — {o.route} — {o.status} — {fmt(o.createdAt)}</li>)}{!offers.length && <li>لا عروض.</li>}</ul>
        <h3>الطلبات ({orders.length})</h3>
        <ul>{orders.map(o => { const t = demo.trucks.find(x => x.id === o.truckId); const rv = demo.reviews?.[o.id]; return <li key={o.id}>{o.id}: {o.quantity} طن — {o.status} — النقل: {t ? `${t.name} (${t.capacity} طن)` : 'غير محجوز'}{o.issue && ` — بلاغ: ${o.issue}`}{rv && ` — مراجعة: ${rv.reason} (${fmt(rv.at)})`}</li>; })}{!orders.length && <li>لا طلبات.</li>}</ul>
        <h3>سجل التدقيق</h3>
        <ul>{audit.map(a => <li key={a.id}>{fmt(a.at)} — {a.action} — {a.result}</li>)}{!audit.length && <li>لا أحداث مسجلة.</li>}</ul>
      </section>
    </>}
  </div>;
}
