import { useState, type FormEvent } from 'react';
import { farmJourneyHref } from '@/lib/farm-journey';
import { isZeroPriceRoute } from '@/lib/demo-logic';
import { Link, useLocation, useSearch } from 'wouter';
import { useDemo } from '../lib/demo-context';
import { evaluateCascade } from '../lib/cascade-engine';
import { rankMatches } from '../lib/smart-match';
import type { MatchCandidate } from '../lib/competition-types';
import { Button, PageHeading, SectionTitle } from '../components/demo-ui';
import '../competition.css';

const blank = { name: '', quantity: '', capacity: '', transportHours: '', distanceKm: '', totalCost: '', offeredPrice: '', eligible: false, storageSuitable: false, source: 'manual' as MatchCandidate['source'], reference: '' };

export default function SmartMatchPage() {
  const demo = useDemo();
  const search = useSearch();
  const [, navigate] = useLocation();
  const id = new URLSearchParams(search).get('id') ?? demo.listings[0]?.id ?? '';
  const listing = demo.listings.find(l => l.id === id);
  const [list, setList] = useState<MatchCandidate[]>([]);
  const [f, setF] = useState(blank);
  const [offerQty, setOfferQty] = useState('');
  const [offerPrice, setOfferPrice] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const set = <K extends keyof typeof blank>(k: K, v: (typeof blank)[K]) => setF(x => ({ ...x, [k]: v }));

  const add = (e: FormEvent) => {
    e.preventDefault();
    setList(l => [...l, { id: crypto.randomUUID(), name: f.name.trim(), quantity: Number(f.quantity), capacity: Number(f.capacity), transportHours: Number(f.transportHours), distanceKm: f.distanceKm.trim() === '' ? null : Number(f.distanceKm), totalCost: Number(f.totalCost), offeredPrice: Number(f.offeredPrice), eligible: f.eligible, storageSuitable: f.storageSuitable, source: f.source, reference: f.reference.trim() }]);
    setF(blank);
  };
  const sendOffer = (e: FormEvent) => {
    e.preventDefault();
    if (!listing) return;
    const r = demo.dispatch({ type: 'offer', listingId: listing.id, quantity: Number(offerQty), price: isZeroPriceRoute(listing.route) ? 0 : Number(offerPrice), kind: isZeroPriceRoute(listing.route) ? 'purchase' : 'offer' });
    setMsg(r.ok ? { ok: true, text: 'سُجل العرض كمعلّق. يقرر المزارع قبوله أو رفضه من مساره الأصلي.' } : { ok: false, text: r.error });
  };

  function sendCandidate(candidate: MatchCandidate) {
    if (!listing) return;
    const free = isZeroPriceRoute(listing.route);
    const result = demo.dispatch({
      type: 'offer', listingId: listing.id, quantity: candidate.quantity,
      price: free ? 0 : candidate.offeredPrice, kind: free ? 'purchase' : 'offer', candidate,
    });
    setMsg(result.ok ? { ok: true, text: 'سُجل عرض الجهة كمعلّق للمراجعة في رحلة الدفعة.' } : { ok: false, text: result.error });
  }

  const ranked = listing ? rankMatches(listing, list, demo.now) : [];
  const d = listing ? evaluateCascade(listing, demo.now) : null;
  const reviews = Object.entries(demo.reviews ?? {}).filter(([oid]) => demo.orders.some(o => o.id === oid && o.listingId === id));

  return <div className="cp">
    <PageHeading eyebrow="ترشيح محلي" title="مقارنة جهات الاستلام"/>
    <p className="cp-note">أدخل الجهات يدويًا من مصدر تعرفه. الترشيح لا يعني حجزًا ولا إرسالًا لأي جهة، ولا يُحفظ بعد مغادرة الصفحة. العروض الأصلية تبقى في سوق الفوائض.</p>
    <div className="panel cp-pick">
      <label htmlFor="sm-listing">الدفعة
        <select id="sm-listing" data-testid="select-listing" value={id} onChange={e => navigate(`/smart-match?id=${encodeURIComponent(e.target.value)}`)}>
          {demo.listings.map(l => <option key={l.id} value={l.id}>{l.crop} — {l.quantity} طن — {l.id}</option>)}
        </select>
      </label>
      <div className="cp-links"><Link href={`/passport?id=${encodeURIComponent(id)}`}>جواز الدفعة</Link><Link href="/marketplace">سوق الفوائض</Link><Link href={farmJourneyHref(id)}>رحلة الدفعة وقرارات المزارع</Link><Link href="/logistics">النقل</Link></div>
      {d && <span className={`cp-status ${d.status}`}>{d.status === 'eligible' ? `مسار: ${d.route}` : d.completeness}</span>}
    </div>
    {!listing ? <div className="panel">لا توجد دفعة مختارة. انشر من <Link href="/farm" className="text-link">المزرعة</Link>.</div> : <>
      <section className="panel">
        <SectionTitle title="إضافة جهة يدويًا"/>
        <form className="cp-form" onSubmit={add}>
          <label>اسم الجهة<input required data-testid="input-name" value={f.name} onChange={e => set('name', e.target.value)}/></label>
          <label>المصدر<select data-testid="input-source" value={f.source} onChange={e => set('source', e.target.value as MatchCandidate['source'])}><option value="manual">إدخال يدوي</option><option value="scenario">سيناريو معلن</option></select></label>
          <label>الكمية المطلوبة (طن)<input required type="number" min={0} step="0.1" data-testid="input-quantity" value={f.quantity} onChange={e => set('quantity', e.target.value)}/></label>
          <label>السعة (طن)<input required type="number" min={0} step="0.1" data-testid="input-capacity" value={f.capacity} onChange={e => set('capacity', e.target.value)}/></label>
          <label>زمن النقل (ساعة)<input required type="number" min={0} step="0.5" data-testid="input-hours" value={f.transportHours} onChange={e => set('transportHours', e.target.value)}/></label>
          <label>المسافة (كم، اختياري)<input type="number" min={0} data-testid="input-distance" value={f.distanceKm} onChange={e => set('distanceKm', e.target.value)} placeholder="فارغ = مجهولة"/></label>
          <label>التكلفة الإجمالية (ر.س)<input required type="number" min={0} data-testid="input-cost" value={f.totalCost} onChange={e => set('totalCost', e.target.value)}/></label>
          <label>السعر المعروض (ر.س/طن)<input required type="number" min={0} data-testid="input-price" value={f.offeredPrice} onChange={e => set('offeredPrice', e.target.value)}/></label>
          <label className="cp-check"><input type="checkbox" data-testid="input-eligible" checked={f.eligible} onChange={e => set('eligible', e.target.checked)}/>أُقرت أهلية الجهة</label>
          <label className="cp-check"><input type="checkbox" data-testid="input-storage" checked={f.storageSuitable} onChange={e => set('storageSuitable', e.target.checked)}/>ظروف النقل ملائمة</label>
          <label className="wide">المرجع<input required data-testid="input-reference" value={f.reference} onChange={e => set('reference', e.target.value)}/></label>
          <div className="wide"><Button type="submit" testId="button-add-candidate">إضافة للمقارنة</Button></div>
        </form>
      </section>
      <section className="panel">
        <SectionTitle title="الترتيب" subtitle="بصافي العائد ثم زمن النقل ثم المسافة إن عُرفت."/>
        {!ranked.length ? <p style={{ fontSize: 12 }}>لم تُضف جهات بعد.</p> : <ol className="cp-rank">{ranked.map((c, i) => <li key={c.id} className={c.eligibleForMatch ? 'ok' : ''} data-testid={`row-candidate-${c.id}`}>
          <header><b>{i + 1}. {c.name}</b><span>{c.source === 'manual' ? 'يدوي' : 'سيناريو'} — {c.reference}</span></header>
          <dl className="cp-kv" style={{ marginTop: 8 }}>
            <div><dt>صافي العائد</dt><dd>{c.net === null ? 'غير محسوب' : `${c.net.toFixed(2)} ر.س`}</dd></div>
            <div><dt>زمن النقل</dt><dd>{c.transportHours} ساعة</dd></div>
            <div><dt>المسافة</dt><dd>{c.distanceKm === null ? 'مجهولة' : `${c.distanceKm} كم`}</dd></div>
            <div><dt>الكمية / السعة</dt><dd>{c.quantity} / {c.capacity} طن</dd></div>
          </dl>
          <h3>{c.eligibleForMatch ? 'السبب' : 'أسباب الاستبعاد'}</h3><ul>{c.reasons.map(r => <li key={r}>{r}</li>)}</ul>
          {c.eligibleForMatch && <Button onClick={() => sendCandidate(c)} disabled={demo.offers.some(offer => offer.listingId === id && offer.origin?.id === c.id)}>تسجيل عرض الجهة</Button>}
          <Button variant="outline" testId={`button-remove-${c.id}`} onClick={() => setList(l => l.filter(x => x.id !== c.id))}>إزالة</Button>
        </li>)}</ol>}
      </section>
      <section className="panel">
        <SectionTitle title="تسجيل عرض للدفعة المختارة" subtitle="يُضاف عرض معلّق فقط؛ القبول يبقى قرار المزارع."/>
        <form className="cp-form" onSubmit={sendOffer}>
          <label>الكمية (طن)<input required type="number" min={0} step="0.1" max={listing.quantity} data-testid="input-offer-qty" value={offerQty} onChange={e => setOfferQty(e.target.value)}/></label>
          <label>السعر (ر.س/طن)<input required type="number" min={0} data-testid="input-offer-price" value={offerPrice} onChange={e => setOfferPrice(e.target.value)}/></label>
          <div className="wide"><Button type="submit" testId="button-create-offer">تسجيل العرض</Button></div>
          {msg && <div className={`wide cp-msg ${msg.ok ? '' : 'err'}`} role="status">{msg.text} {msg.ok && <Link href={farmJourneyHref(id)} className="text-link">راجع العرض في رحلة الدفعة</Link>}</div>}
        </form>
      </section>
      {reviews.length > 0 && <section className="panel"><SectionTitle title="مراجعات الطلبات"/><ul>{reviews.map(([oid, r]) => <li key={oid}>{oid}: {r.reason} — {new Date(r.at).toLocaleString('ar-SA')}</li>)}</ul></section>}
    </>}
  </div>;
}
