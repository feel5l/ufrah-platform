import { useState } from 'react';
import { Link as PassportLink } from 'wouter';
import { SaudiPanelPhoto } from '@/components/saudi-photos';
import { ArrowLeft, Check, CircleDollarSign, ClipboardList, Package, Truck, Wallet } from 'lucide-react';
import { Link, useSearch } from 'wouter';
import { farmJourneyHref } from '@/lib/farm-journey';
import { ReceiptForm } from '@/components/receipt-form';
import { Button, Metric, PageHeading, SectionTitle } from '@/components/demo-ui';
import { useDemo } from '@/lib/demo-context';
import { remainingCapacity } from '@/lib/demo-logic';
import type { DemoAction, Order } from '@/lib/demo-types';
import '@/cascade.css';
import './LogisticsWallet.css';

const number = new Intl.NumberFormat('ar-SA', { maximumFractionDigits: 2 });
const quantity = new Intl.NumberFormat('ar-SA', { maximumFractionDigits: 3 });

function displayDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'تاريخ غير متاح' : date.toLocaleDateString('ar-SA-u-ca-gregory', { year: 'numeric', month: 'short', day: 'numeric' });
}

function orderStatus(order: Order) {
  if (order.status === 'cancelled') return 'أُلغي قبل النقل';
  if (order.status === 'accepted') return order.truckId ? 'تم الحجز' : 'بانتظار الحجز';
  if (order.status === 'in_transit') return 'قيد النقل';
  if (order.status === 'delivered') return 'تم الوصول';
  if (order.status === 'disputed') return 'بلاغ عدم مطابقة';
  return 'تمت المطابقة';
}

export function LogisticsPage() {
  const state = useDemo();
  const { orders, trucks, listings, dispatch } = state;
  const orderId = new URLSearchParams(useSearch()).get('order');
  const visibleOrders = orderId ? orders.filter(order => order.id === orderId) : orders;
  const [truckChoices, setTruckChoices] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<{ text: string; error: boolean } | null>(null);

  function act(action: DemoAction, success: string) {
    const result = dispatch(action);
    setNotice(result.ok ? { text: success, error: false } : { text: result.error, error: true });
  }

  return <div className="lw-page" dir="rtl">
    <PageHeading eyebrow="من الطلب إلى المطابقة" title="النقل المشترك" />
    <p className="lw-muted">يُعاد التحقق عند الحجز والتحميل والوصول والمطابقة. الطلب الذي تغيّرت أهليته يتوقف للمراجعة دون خصم ثانٍ أو قيد مالي. <PassportLink href="/passport">فتح جواز الدفعة</PassportLink></p>
    <SaudiPanelPhoto panel="logistics" />

    <section className="lw-intro logistics-hero" aria-label="النقل في النموذج التجريبي">
      <div>
        <div className="eyebrow">رحلة تجريبية من أربع مراحل</div>
        <h2>خطوة واضحة<br />لكل طلب.</h2>
        <p>احجز سعة للشحنة، ثم سجّل بدء النقل والوصول والمطابقة يدوياً داخل النموذج.</p>
        <span className="lw-intro-caption"><Truck size={16} /> جميع الرحلات والحجوزات محاكاة محلية فقط</span>
      </div>
      <div className="lw-intro-mark" aria-hidden="true"><div><Truck size={43} /></div><span>حجز · نقل · وصول · مطابقة</span></div>
    </section>

    <section className="lw-section" aria-label="الشاحنات التجريبية">
      <div className="lw-section-heading"><SectionTitle title="الشاحنات التجريبية" subtitle="السعة المتبقية من حجوزات رحلة المحاكاة" /></div>
      <div className="lw-truck-grid">
        {trucks.length === 0 ? <div className="empty-state lw-empty"><Truck size={25} /><h3>لا توجد شاحنات في المحاكاة</h3><p>ستظهر الشاحنات هنا عند إضافتها إلى بيانات النموذج.</p></div> : trucks.map(truck => {
          const remaining = remainingCapacity(state, truck.id);
          const reserved = Math.max(0, truck.capacity - remaining);
          const percent = truck.capacity > 0 ? Math.max(0, Math.min(100, reserved / truck.capacity * 100)) : 0;
          return <article className="panel lw-truck" key={truck.id} data-testid={`truck-${truck.id}`}>
            <div className="lw-truck-head"><span className="lw-icon"><Truck size={21} /></span><div><h3>{truck.name}</h3><p>شاحنة محاكاة · سعة {quantity.format(truck.capacity)} طن</p></div><span className="lw-demo-pill">تجريبي</span></div>
            <div className="lw-capacity"><div><span>السعة المحجوزة</span><b>{quantity.format(reserved)} طن</b></div><div><span>السعة المتبقية</span><b data-testid={`truck-remaining-${truck.id}`}>{quantity.format(remaining)} طن</b></div></div>
            <div className="lw-capacity-track" role="progressbar" aria-label={`السعة المحجوزة في ${truck.name}`} aria-valuemin={0} aria-valuemax={truck.capacity} aria-valuenow={reserved}><span style={{ width: `${percent}%` }} /></div>
            <p className="lw-muted">تخص السعة رحلة واحدة افتراضية؛ تُحتسب الحجوزات غير الملغاة حتى المكتملة، ويمكن إلغاء الحجز قبل بدء النقل.</p>
          </article>;
        })}
      </div>
    </section>

    <section className="lw-section" aria-label="الطلبات المرتبطة">
      <div className="lw-section-heading"><SectionTitle title="الطلبات المرتبطة" subtitle="كل طلب مقبول يظهر هنا وتُدار مراحله بشكل مستقل" action={<span className="count-chip">{number.format(orders.length)} طلب</span>} /></div>
      {notice && <div className={`lw-notice ${notice.error ? 'is-error' : ''}`} role={notice.error ? 'alert' : 'status'} data-testid="logistics-status">{notice.error ? null : <Check size={16} />}<span>{notice.text}</span><button type="button" onClick={() => setNotice(null)} aria-label="إغلاق الرسالة">×</button></div>}
      {visibleOrders.length === 0 ? <div className="empty-state lw-empty" data-testid="logistics-empty"><Package size={25} /><h3>{orderId ? 'الطلب المحدد غير موجود' : 'لا توجد طلبات مرتبطة بعد'}</h3>{orderId && <Link href="/logistics">عرض كل الطلبات</Link>}<p>بعد قبول عرض أو طلب شراء تجريبي، سيظهر هنا لحجز النقل.</p><Link href="/marketplace" className="text-link">استكشف السوق <ArrowLeft size={15} /></Link></div> : <div className="lw-order-grid">
        {visibleOrders.map(order => {
          const listing = listings.find(item => item.id === order.listingId);
          const truck = trucks.find(item => item.id === order.truckId);
          const suitableTrucks = !order.truckId && order.status === 'accepted'
            ? trucks.filter(item => remainingCapacity(state, item.id) >= order.quantity) : [];
          const chosenTruck = truckChoices[order.id];
          const availableTruck = chosenTruck ? suitableTrucks.find(item => item.id === chosenTruck) : suitableTrucks[0];
          const review = state.reviews?.[order.id];
          const held = Boolean(order.guided && review);
          const steps = [
            { label: 'الحجز', done: order.status !== 'cancelled' && Boolean(order.truckId) },
            ...(order.guided ? [{ label: 'التجهيز', done: Boolean(order.preparedAt) }] : []),
            { label: 'بدء النقل', done: order.status !== 'accepted' && order.status !== 'cancelled' },
            { label: 'الوصول', done: order.status === 'delivered' || order.status === 'confirmed' || order.status === 'disputed' },
            { label: order.status === 'disputed' ? 'بلاغ' : 'المطابقة', done: order.status === 'confirmed' || order.status === 'disputed' },
          ];
          return <article className="panel lw-order" key={order.id} data-testid={`logistics-order-${order.id}`}>
            <div className="lw-card-head"><div className="lw-card-title"><span className="lw-icon"><Package size={19} /></span><div><h3>{order.crop} · {quantity.format(order.quantity)} طن</h3><p>طلب <bdi>{order.id}</bdi></p></div></div><span className={`lw-status ${order.status === 'confirmed' ? 'is-done' : ''}`} data-testid={`order-status-${order.id}`}>{orderStatus(order)}</span></div>
            <div className="lw-order-details"><div><span>الوجهة</span><b>{order.route}</b></div><div><span>المصدر</span><b>{listing ? `${listing.farm} · ${listing.region}` : 'غير متاح في البيانات'}</b></div><div><span>الشاحنة</span><b>{order.status === 'cancelled' ? 'أُلغي الحجز' : truck?.name ?? (order.truckId ? 'شاحنة غير متاحة' : 'لم تُحجز بعد')}</b></div><div><span>تاريخ الطلب</span><b>{displayDate(order.createdAt)}</b></div></div>
            <div className={`lw-steps${order.guided ? " is-guided" : ""}`} aria-label={`مرحلة الطلب: ${orderStatus(order)}`}>
              {steps.map((step, index) => <div className={`lw-step ${step.done ? 'is-done' : ''}`} key={step.label}><span>{step.done ? <Check size={13} /> : index + 1}</span><small>{step.label}</small></div>)}
            </div>
            <div className="lw-order-action">
              {listing && (orderId || order.guided) && <Link className="text-link" href={farmJourneyHref(listing.id, order.id)}>العودة إلى رحلة الدفعة</Link>}
              {review && <p role="status" className="lw-action-hint">{review.reason} <Link href={`/passport?id=${encodeURIComponent(order.listingId)}&order=${encodeURIComponent(order.id)}`}>مراجعة الجواز</Link></p>}
              {order.guided && suitableTrucks.length > 0 && <label>الشاحنة التجريبية
                <select value={availableTruck?.id ?? ''} onChange={event => setTruckChoices(current => ({ ...current, [order.id]: event.target.value }))}>
                  {!availableTruck && <option value="">اختر شاحنة متاحة</option>}
                  {suitableTrucks.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
                </select>
              </label>}
              {order.status === 'accepted' && !order.truckId && availableTruck && <Button type="button" disabled={held} onClick={() => act({ type: 'book', orderId: order.id, truckId: availableTruck.id }, 'تم حجز السعة للطلب في المحاكاة.')} className="lw-action-button" testId={`book-${order.id}`}>حجز {availableTruck.name}</Button>}
              {order.status === 'accepted' && !order.truckId && !suitableTrucks.length && <p className="lw-action-hint">لا تتوفر شاحنة بسعة تكفي هذا الطلب حالياً في المحاكاة.</p>}
              {order.guided && order.status === 'accepted' && order.truckId && !order.preparedAt && <Button disabled={held} onClick={() => act({ type: 'prepare', orderId: order.id }, 'سُجّل تجهيز الشحنة.')}>تجهيز الشحنة</Button>}
              {order.status === 'accepted' && order.truckId && (!order.guided || order.preparedAt) && <Button type="button" disabled={held} onClick={() => act({ type: 'advance', orderId: order.id, event: 'start' }, 'تم تسجيل بدء النقل في المحاكاة.')} className="lw-action-button" testId={`start-${order.id}`}>بدء النقل التجريبي</Button>}
              {order.status === 'in_transit' && <Button type="button" disabled={held} onClick={() => act({ type: 'advance', orderId: order.id, event: 'arrive' }, 'تم تسجيل الوصول في المحاكاة.')} className="lw-action-button" testId={`arrive-${order.id}`}>تسجيل الوصول التجريبي</Button>}
              {order.guided && order.status === 'delivered' && <ReceiptForm order={order} held={held}/>}
              {!order.guided && order.status === 'delivered' && <Button type="button" onClick={() => act({ type: 'advance', orderId: order.id, event: 'confirm' }, order.price === 0 ? 'تم تأكيد المطابقة التجريبية لتسليم دون مقابل، دون إضافة قيد مالي.' : 'تم تأكيد المطابقة في المحاكاة.')} className="lw-action-button" testId={`confirm-${order.id}`}>تأكيد المطابقة التجريبية</Button>}
              {!order.guided && order.status === 'delivered' && <Button type="button" variant="outline" onClick={() => { const issue = window.prompt('صف عدم المطابقة باختصار (مثال: نسبة عفن أعلى من المعلن). لن يُنشأ قيد مالي، ويُحتسب البلاغ في مؤشر التجربة.'); if (issue !== null) act({ type: 'dispute', orderId: order.id, issue }, 'سُجّل بلاغ عدم المطابقة في المحاكاة دون قيد مالي.'); }} className="lw-action-button lw-cancel-button" testId={`dispute-${order.id}`}>بلاغ عدم مطابقة</Button>}
              {order.status === 'disputed' && <p className="dispute-note" data-testid={`dispute-note-${order.id}`}>بلاغ مسجّل: {order.issue}. لا قيد مالي؛ الحل خارج النموذج.</p>}
              {order.receipt && <p data-testid={`receipt-summary-${order.id}`}>
                الاستلام التجريبي: {quantity.format(order.receipt.observedQuantity)} طن مرصودة · {quantity.format(order.receipt.acceptedQuantity)} طن مقبولة · {quantity.format(order.receipt.observedQuantity - order.receipt.acceptedQuantity)} طن مرفوضة.
              </p>}
              {order.status === 'confirmed' && <p className="lw-action-complete"><Check size={16} /> اكتملت مراحل الطلب في المحاكاة.</p>}
              {order.status === 'accepted' && <Button type="button" variant="outline" onClick={() => { if (window.confirm('إلغاء هذا الطلب قبل بدء النقل سيعيد كميته إلى المخزون ويحرر حجزه إن وجد. هل تريد المتابعة؟')) act({ type: 'cancel', orderId: order.id }, 'أُلغي الطلب وعادت كميته وسعته المحجوزة في المحاكاة.'); }} className="lw-action-button lw-cancel-button" testId={`cancel-${order.id}`}>إلغاء الطلب قبل النقل</Button>}
              {order.status === 'cancelled' && <p className="lw-action-hint">أُلغي الطلب قبل النقل، وأعيدت كميته وسعة حجزه إلى المحاكاة.</p>}
            </div>
          </article>;
        })}
      </div>}
      <p className="lw-disclaimer">هذه الأزرار تغيّر حالة المحاكاة يدوياً، ولا تحجز نقلاً فعلياً أو تتصل بشاحنة حقيقية. المطابقة محاكاة بين الجهات وليست تحققاً حقيقياً.</p>
    </section>
  </div>;
}

export function WalletPage() {
  const { ledger, orders } = useDemo();
  const totalGross = ledger.reduce((sum, entry) => sum + entry.gross, 0);
  const totalCommission = ledger.reduce((sum, entry) => sum + entry.commission, 0);
  const totalNet = ledger.reduce((sum, entry) => sum + entry.net, 0);

  return <div className="lw-page" dir="rtl">
    <PageHeading eyebrow="حسابات شفافة داخل النموذج" title="المحفظة التجريبية" />
    <SaudiPanelPhoto panel="wallet" />
    <div className="wallet-top lw-wallet-top">
      <section className="balance-card lw-balance" aria-label="الرصيد الافتراضي">
        <div className="balance-card-top"><span><Wallet size={18} /> مجموع صافي القيود</span><span className="balance-demo">DEMO</span></div>
        <div className="balance-amount" data-testid="wallet-balance">{number.format(totalNet)} <small>ريال افتراضي</small></div>
        <p>قيمة محسوبة من السجل المحلي، وليست رصيداً بنكياً أو أموالاً متاحة للسحب.</p>
        <div className="balance-decoration" aria-hidden="true"><div /><div /><div /></div>
      </section>
      <div className="wallet-kpis lw-wallet-kpis">
        <Metric label="إجمالي البيع الافتراضي" value={number.format(totalGross)} unit=" ريال" icon={CircleDollarSign} tone="blue" note="مجموع إجمالي القيود" />
        <Metric label="إجمالي العمولة الافتراضية" value={number.format(totalCommission)} unit=" ريال" icon={ClipboardList} tone="gold" note="5% لكل قيد" />
      </div>
    </div>

    <section className="panel lw-equation-section">
      <SectionTitle title="كيف يُحسب الرصيد؟" subtitle="الأرقام التالية مأخوذة مباشرة من سجل المحاكاة" />
      <div className="lw-equation">
        <div><span>إجمالي البيع الافتراضي</span><b>{number.format(totalGross)} <small>ريال</small></b></div><i aria-hidden="true">−</i>
        <div><span>إجمالي العمولة 5%</span><b>{number.format(totalCommission)} <small>ريال</small></b></div><i aria-hidden="true">=</i>
        <div className="lw-equation-result"><span>مجموع صافي القيود</span><b>{number.format(totalNet)} <small>ريال افتراضي</small></b></div>
      </div>
      <p className="lw-muted">صافي كل قيد = إجمالي البيع الافتراضي − العمولة؛ والرصيد = مجموع صافي القيود.</p>
    </section>

    <section className="lw-section">
      <div className="lw-section-heading"><SectionTitle title="سجل القيود الافتراضية" subtitle="تُضاف قيود البيع الافتراضي بعد تأكيد المطابقة؛ التبرع والتحويل الحيوي تسليم دون مقابل ولا يُنشئان قيداً مالياً" action={<span className="count-chip">{number.format(ledger.length)} قيد</span>} /></div>
      {ledger.length === 0 ? <div className="empty-state lw-empty" data-testid="wallet-empty"><Wallet size={25} /><h3>لا توجد قيود بعد</h3><p>بعد تسجيل الوصول وتأكيد مطابقة طلب بيع تجريبي، يظهر قيده هنا.</p><Link href="/logistics" className="text-link">اذهب إلى النقل المشترك <ArrowLeft size={15} /></Link></div> : <div className="lw-ledger-grid">
        {ledger.map(entry => {
          const order = orders.find(item => item.id === entry.orderId);
          return <article className="panel lw-ledger-card" key={entry.id} data-testid={`ledger-${entry.id}`}>
            <div className="lw-card-head"><div className="lw-card-title"><span className="lw-icon"><ClipboardList size={19} /></span><div><h3>{order ? `${order.crop} · ${quantity.format(order.quantity)} طن` : 'قيد بيع افتراضي'}</h3><p>طلب <bdi>{entry.orderId}</bdi> · {displayDate(entry.at)}</p></div></div><span className="lw-demo-pill">افتراضي</span></div>
            <dl className="lw-ledger-values"><div><dt>إجمالي البيع الافتراضي</dt><dd>{number.format(entry.gross)} ريال</dd></div><div><dt>عمولة المحاكاة 5%</dt><dd>− {number.format(entry.commission)} ريال</dd></div><div className="lw-ledger-net"><dt>صافي المزارع الافتراضي</dt><dd>{number.format(entry.net)} ريال</dd></div></dl>
          </article>;
        })}
      </div>}
      <div className="wallet-disclaimer lw-wallet-disclaimer"><Wallet size={18} /><span><b>محاكاة محلية فقط</b><small>لا يوجد دفع أو تحويل أو سحب بنكي أو شحن رصيد فعلي، ولا تمثل هذه الأرقام معاملات مالية حقيقية.</small></span></div>
    </section>
  </div>;
}
