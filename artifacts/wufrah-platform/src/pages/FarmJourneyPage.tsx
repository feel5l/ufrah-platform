import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useSearch } from 'wouter';
import { BatchSettlement } from '@/components/batch-settlement';
import { Button } from '@/components/demo-ui';
import type { Offer } from '@/lib/demo-types';
import { useDemo } from '@/lib/demo-context';
import { farmJourneyHref, getFarmJourney, nextOrderAction } from '@/lib/farm-journey';
import './FarmMarket.css';

const tons = new Intl.NumberFormat('ar-SA', { maximumFractionDigits: 3 });

function OfferDecision({ offer }: { offer: Offer }) {
  const { dispatch } = useDemo();
  const [weight, setWeight] = useState(String(offer.quantity));
  const [error, setError] = useState('');

  function decide(decision: 'accept' | 'reject') {
    const result = dispatch({
      type: 'decide', offerId: offer.id, decision,
      ...(decision === 'accept' ? { acceptQuantity: Number(weight) } : {}),
    });
    setError(result.ok ? '' : result.error);
  }

  return <form className="fm-form" onSubmit={(event: FormEvent) => { event.preventDefault(); decide('accept'); }}>
    <label className="fm-field">الكمية المقبولة (طن)
      <input required type="number" min="0.001" max={offer.quantity} step="0.001" value={weight} onChange={event => setWeight(event.target.value)}/>
    </label>
    <div className="fm-form-actions fm-wide">
      <Button type="submit">قبول العرض</Button>
      <Button variant="outline" onClick={() => decide('reject')}>رفض العرض</Button>
    </div>
    {error && <p className="fm-wide" role="alert">{error}</p>}
  </form>;
}

export default function FarmJourneyPage() {
  const state = useDemo();
  const query = new URLSearchParams(useSearch());
  const listingId = query.get('id') ?? '';
  const orderId = query.get('order');
  const journey = getFarmJourney(state, listingId, state.now);
  const order = journey?.orders.find(item => item.id === orderId);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus(); }, [listingId, orderId]);

  return <div className="fm" data-testid="farm-journey">
    <h1 ref={heading} tabIndex={-1}>رحلة الدفعة</h1>
    <Link href="/farm" className="text-link">العودة إلى لوحة المزارع</Link>
    {!journey ? <p role="status">الدفعة المطلوبة غير موجودة في بيانات هذا المتصفح.</p> : <>
      {orderId && !order && <p role="status">الطلب المحدد غير مرتبط بهذه الدفعة. يُعرض ملخص الدفعة.</p>}
      <section className="fm-section">
        <h2>{journey.listing.crop} · <bdi>{journey.listing.id}</bdi></h2>
        <p>{journey.listing.farm} · {journey.listing.region}</p>
        <p>الكمية الأصلية {tons.format(journey.listing.originalQuantity)} طن · المتبقي {tons.format(journey.listing.quantity)} طن</p>
        <p data-testid="disposition-priority">
          <strong>أولوية التصريف التجريبية — {journey.priority.label}</strong> · {journey.priority.explanation}
        </p>
        <p>الترتيب للتنسيق داخل المحاكاة ولم يُعتمد علميًا. تحسب الأولوية على الكمية المتبقية.</p>
        <h3>الإجراء التالي</h3>
        {journey.priority.level === 'empty' ? <p>راجع الطلبات المرتبطة بالدفعة.</p> : journey.decision.status !== 'eligible' ? <>
          <p>{[...journey.decision.reasons, ...journey.decision.missing].join('؛ ')}</p>
          <Link className="btn primary" href={`/passport?id=${encodeURIComponent(listingId)}`}>مراجعة جواز الدفعة</Link>
        </> : <Link className="btn primary" href={`/smart-match?id=${encodeURIComponent(listingId)}`}>مراجعة المطابقة والعروض</Link>}
      </section>
      <section className="fm-section" aria-label="عروض الدفعة">
        <h2>عروض الدفعة</h2>
        {!journey.offers.length && <p>لا توجد عروض لهذه الدفعة.</p>}
        {journey.offers.map(offer => <article key={offer.id} data-testid={`journey-offer-${offer.id}`}>
          <h3><bdi>{offer.id}</bdi>{offer.origin && ` · ${offer.origin.name}`}</h3>
          <p>{tons.format(offer.quantity)} طن معروضة · {tons.format(offer.price)} ر.س للطن</p>
          {offer.origin && <p>مصدر العرض: {offer.origin.source === 'scenario' ? 'سيناريو محلي' : 'إدخال يدوي'} · {offer.origin.reference}</p>}
          {offer.status === 'accepted' && <p>مقبول · {tons.format(offer.acceptedQuantity ?? offer.quantity)} طن</p>}
          {offer.status === 'expired' && <p>انتهى العرض</p>}
          {offer.status === 'rejected' && <p>رُفض العرض</p>}
          {offer.status === 'pending' && <OfferDecision offer={offer}/>}
        </article>)}
      </section>
      <section className="fm-section">
        <h2>الطلبات المرتبطة</h2>
        {journey.orders.length ? <ul>{journey.orders.map(item => <li key={item.id}>
          <Link href={farmJourneyHref(listingId, item.id)} aria-current={item.id === order?.id ? 'page' : undefined}>
            <bdi>{item.id}</bdi> · {tons.format(item.quantity)} طن
          </Link>
          <p>{state.reviews?.[item.id]?.reason ?? nextOrderAction(item)}</p>
        </li>)}</ul> : <p>تظهر الطلبات هنا بعد قبول العروض.</p>}
        {order && <Link className="btn outline" href={`/logistics?order=${encodeURIComponent(order.id)}`}>متابعة الطلب <bdi>{order.id}</bdi></Link>}
      </section>
      <BatchSettlement listingId={listingId} orderId={order?.id}/>
    </>}
  </div>;
}
