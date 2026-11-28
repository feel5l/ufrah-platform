import { useMemo, useState, type FormEvent } from 'react';
import { Link, useLocation } from 'wouter';
import { validListingPhoto, MAX_LISTING_PHOTO_BYTES } from '@/lib/listing-photo';
import { FarmProfilePanel } from '@/components/farm-profile';
import { farmJourneyHref } from '@/lib/farm-journey';
import { SaudiPanelPhoto } from '@/components/saudi-photos';
import { AlertCircle, CheckCircle2, Factory, HandHeart, Leaf, MapPin, Package, Plus, Sprout } from 'lucide-react';
import { Button } from '@/components/demo-ui';
import { CascadeTimeline, ChecklistFields, formatHours, StageBadge } from '@/components/cascade-ui';
import { useDemo } from '@/lib/demo-context';
import { cascadePlan, CROP_CONFIG, CROPS, EMPTY_CHECKLIST, GRADE_LETTER, gradeFromChecklist, harvestInstant, hoursLeft, isZeroPriceRoute, listingPlan, STORAGE_LABEL, validateListing } from '@/lib/demo-logic';
import type { Checklist, Crop, Destination, Listing, ListingInput, Storage } from '@/lib/demo-types';
import './FarmMarket.css';

type Notice = { kind: 'success' | 'error'; text: string } | null;
type FarmForm = { crop: Crop; checklist: Checklist; quantity: string; price: string; region: string; harvestDate: string; harvestTime: string; storage: Storage; pickupDate: string };
const freeRequestLabel = (route: Destination) => route === 'خيري' ? 'طلب تبرع تجريبي' : 'طلب استلام للتحويل الحيوي';

const routes: Destination[] = ['بيع مباشر طازج', 'تصنيع غذائي', 'خيري', 'تحويل حيوي'];
const emptyFarmForm = (): FarmForm => ({ crop: 'طماطم', checklist: { ...EMPTY_CHECKLIST }, quantity: '', price: '', region: '', harvestDate: '', harvestTime: '', storage: 'ambient', pickupDate: '' });
const numberText = (value: number) => Number.isFinite(value) ? value.toLocaleString('ar-SA', { maximumFractionDigits: 3 }) : '—';
const parseFinite = (text: string): number | null => {
  if (!text.trim()) return null;
  const value = Number(text);
  return Number.isFinite(value) ? value : null;
};

function NoticeBox({ notice, testId }: { notice: Notice; testId: string }) {
  if (!notice) return null;
  const Icon = notice.kind === 'success' ? CheckCircle2 : AlertCircle;
  return <div className={`fm-notice ${notice.kind === 'error' ? 'error' : ''}`} role={notice.kind === 'error' ? 'alert' : 'status'} data-testid={testId}><Icon size={16}/><span>{notice.text}</span></div>;
}

function DemoWarning() {
  return <div className="fm-demo"><AlertCircle size={16}/><span>بيانات محلية وتجريبية فقط؛ لا دفع أو شحن أو تواصل فعلي. قائمة الفحص والمسارات الغذائية لا تثبت سلامة المنتج أو صلاحيته، وتحتاج إلى مراجعة بشرية مستقلة.</span></div>;
}

function TimeLeft({ listing, now }: { listing: Listing; now: Date }) {
  const left = hoursLeft(listing, now);
  if (left === null) return <span data-testid={`time-left-${listing.id}`}>مرحلة نهائية</span>;
  const next = listing.stage === 'sale' ? 'التبرع' : 'التحويل الحيوي';
  return <span data-testid={`time-left-${listing.id}`}>ينتقل إلى {next} خلال <b>{formatHours(left)}</b></span>;
}

export function FarmPage() {
  const { listings, offers, now, dispatch, farmProfile } = useDemo();
  const [, navigate] = useLocation();
  const [photo, setPhoto] = useState<File>();
  const [publishing, setPublishing] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<FarmForm>(emptyFarmForm);
  const [attempted, setAttempted] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const update = <K extends keyof FarmForm>(key: K, value: FarmForm[K]) => setForm(current => ({ ...current, [key]: value }));
  const quantity = parseFinite(form.quantity);
  const price = parseFinite(form.price);
  const grade = gradeFromChecklist(form.checklist);
  const draft: ListingInput = { crop: form.crop, checklist: form.checklist, quantity: quantity ?? NaN, price: price ?? NaN, region: form.region.trim(), harvestDate: form.harvestDate, harvestTime: form.harvestTime, storage: form.storage, pickupDate: form.pickupDate };
  const errors: string[] = [];
  if (quantity === null || quantity <= 0) errors.push('أدخل كمية محدودة وأكبر من صفر.');
  if (price === null || price <= 0) errors.push('أدخل سعراً إرشادياً محدوداً وأكبر من صفر.');
  if (quantity !== null && Math.abs(quantity * 1000 - Math.round(quantity * 1000)) > 1e-7) errors.push('استخدم حتى ثلاث منازل عشرية للكمية بالطن.');
  if (quantity !== null && price !== null && quantity > 0 && price > 0) {
    errors.push(...Object.values(validateListing(draft, now)).filter((item): item is string => Boolean(item)));
  } else {
    if (!draft.region) errors.push('أدخل منطقة الاستلام.');
    if (!draft.harvestDate || !draft.harvestTime || !draft.pickupDate) errors.push('أدخل تاريخ القطف ووقته وتاريخ الاستلام.');
  }
  const uniqueErrors = [...new Set(errors)];
  const harvestAt = harvestInstant(draft.harvestDate, draft.harvestTime);
  const plan = uniqueErrors.length === 0 && harvestAt ? cascadePlan(draft.crop, grade, draft.price, harvestAt, draft.storage) : [];
  const currentIndex = plan.reduce((found, step, index) => Date.parse(step.from) <= now.getTime() ? index : found, 0);
  const pending = offers.filter(offer => offer.status === 'pending');

  const publish = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAttempted(true);
    setNotice(null);
    if (publishing || uniqueErrors.length) return;
    setPublishing(true);
    let localPhoto: string | undefined;
    try {
      if (photo) {
        if (photo.size > MAX_LISTING_PHOTO_BYTES) throw new Error('حجم الصورة يتجاوز 256 كيلوبايت.');
        localPhoto = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject();
          reader.onerror = () => reject();
          reader.readAsDataURL(photo);
        });
        if (!validListingPhoto(localPhoto)) throw new Error('اختر صورة JPEG أو PNG أو WebP صالحة.');
      }
    } catch (error) {
      setNotice({ kind: 'error', text: error instanceof Error ? error.message : 'تعذرت قراءة الصورة المحلية.' });
      setPublishing(false);
      return;
    }
    const result = dispatch({ type: 'publish', input: { ...draft, farmId: farmProfile?.id, photo: localPhoto } });
    setPublishing(false);
    if (!result.ok) {
      setNotice({ kind: 'error', text: result.error });
      return;
    }
    setNotice({ kind: 'success', text: 'نُشر الإدراج محليًا. استكمل الفحص في جواز الدفعة قبل التداول.' });
    setPhoto(undefined);
    setForm(emptyFarmForm());
    setShowForm(false);
    setAttempted(false);
    if (farmProfile && result.listingId) navigate(`/passport?id=${encodeURIComponent(result.listingId)}`);
  };
  const decide = (offerId: string, decision: 'accept' | 'reject') => {
    const result = dispatch({ type: 'decide', offerId, decision });
    setNotice(result.ok
      ? { kind: 'success', text: decision === 'accept' ? 'قُبل الطلب في النموذج المحلي فقط؛ لا تتم معاملة أو شحنة فعلية.' : 'رُفض العرض في النموذج المحلي فقط.' }
      : { kind: 'error', text: result.error });
  };

  return <div className="fm" dir="rtl" data-testid="farm-page">
    <header className="fm-head"><div><div className="fm-eyebrow">إدارة الفائض من المصدر</div><h1>مساحة المزارع</h1><p>أدرج محصولك بقائمة فحص بصري، وتابع انتقاله الزمني والطلبات الواردة في مكان واحد.</p></div><Button type="button" className="fm-btn" disabled={publishing} onClick={() => {
      if (!showForm && farmProfile && !form.region.trim()) update('region', farmProfile.region);
      if (showForm) setPhoto(undefined);
      setShowForm(current => !current);
    }} data-testid="add-surplus-open"><Plus size={16}/>{showForm ? 'إغلاق نموذج الإدراج' : 'إضافة فائض محصول'}</Button></header>
    <SaudiPanelPhoto panel="farm" />
    <DemoWarning/>
    <FarmProfilePanel/>
    <section className="fm-section" aria-label="متابعة الدفعات">
      <h2>متابعة الدفعات</h2>
      {listings.length ? <ul>{[...listings].reverse().map(item => <li key={item.id}>
        <Link className="text-link" href={farmJourneyHref(item.id)} data-testid={`farm-journey-${item.id}`}>
          {item.crop} · <bdi>{item.id}</bdi> · {numberText(item.quantity)} طن متبقية
        </Link>
      </li>)}</ul> : <p>أدرج دفعتك الأولى للبدء.</p>}
    </section>
    <NoticeBox notice={notice} testId="status-farm"/>
    <div className="fm-banner"><div className="fm-banner-icon"><Sprout size={23}/></div><div><b>الشلال الزمني</b><span>يُعرض الفائض للبيع أولاً، ثم ينتقل تلقائياً إلى التبرع قبل نهاية مدته، ثم إلى التحويل الحيوي.</span></div><div className="fm-banner-side">مساحة تجريبية · محفوظة محلياً</div></div>
    {showForm && <section className="fm-section" data-testid="surplus-form"><div className="fm-section-head"><div><h2>إضافة فائض محصول</h2><p>الصورة اختيارية. راجع خطة الانتقال الزمني قبل النشر.</p></div><span className="fm-count">خطوة ١ / ٢</span></div>
      <form className="fm-form" onSubmit={publish} noValidate>
        <label className="fm-field">نوع المحصول<select value={form.crop} onChange={e => update('crop', e.target.value as Crop)} data-testid="surplus-crop">{CROPS.map(crop => <option key={crop} value={crop}>{crop}</option>)}</select><small>{STORAGE_LABEL[form.storage]}: البيع حتى {CROP_CONFIG[form.crop].windows[form.storage].saleHours} ساعة والتبرع حتى {CROP_CONFIG[form.crop].windows[form.storage].donationHours} ساعة من القطف.</small></label>
        <label className="fm-field">الكمية المتاحة (طن)<input type="number" min="0.1" max="200" step="0.001" inputMode="decimal" value={form.quantity} onChange={e => update('quantity', e.target.value)} placeholder="مثال: 10" data-testid="surplus-quantity"/><small>من 0.1 إلى 200 طن، حتى ثلاث منازل عشرية.</small></label>
        <div className="fm-field fm-wide"><ChecklistFields value={form.checklist} onChange={next => update('checklist', next)} prefix="surplus"/></div>
        <label className="fm-field">السعر الإرشادي للطن الطازج (ريال)<input type="number" min="0.01" step="0.01" inputMode="decimal" value={form.price} onChange={e => update('price', e.target.value)} placeholder={`مثال افتراضي: ${CROP_CONFIG[form.crop].price}`} data-testid="surplus-price"/><small>حتى منزلتين عشريتين. سعر المزرعة التقديري لـ{form.crop}: {numberText(CROP_CONFIG[form.crop].price)} ر.س/طن. التصنيع {Math.round(CROP_CONFIG[form.crop].processingFactor * 100)}% منه، والتبرع والتحويل الحيوي دون مقابل.</small></label>
        <label className="fm-field">منطقة الاستلام<input value={form.region} maxLength={80} onChange={e => update('region', e.target.value)} placeholder="مثال: القصيم" data-testid="surplus-location"/></label>
        <label className="fm-field">تاريخ القطف<input type="date" value={form.harvestDate} onChange={e => update('harvestDate', e.target.value)} data-testid="surplus-harvest"/></label>
        <label className="fm-field">وقت القطف (توقيت الرياض)<input type="time" value={form.harvestTime} onChange={e => update('harvestTime', e.target.value)} data-testid="surplus-harvest-time"/><small>تبدأ نوافذ الصلاحية من القطف لا من النشر.</small></label>
        <label className="fm-field">ظروف الحفظ منذ القطف<select value={form.storage} onChange={e => update('storage', e.target.value as Storage)} data-testid="surplus-storage"><option value="ambient">دون تبريد</option><option value="cold">مبرد باستمرار بالحرارة الموصى بها</option></select><small>اختر «مبرد» فقط إن لم ينقطع التبريد منذ القطف.</small></label>
        <label className="fm-field">تاريخ الاستلام<input type="date" value={form.pickupDate} onChange={e => update('pickupDate', e.target.value)} data-testid="surplus-pickup"/></label>
        <label className="fm-field fm-wide">صورة الدفعة (اختيارية)
          <input type="file" accept="image/jpeg,image/png,image/webp" onChange={event => setPhoto(event.target.files?.[0])}/>
          <small>تُحفظ محليًا. الحد 256 كيلوبايت. الصورة توثيق بصري ولا تثبت سلامة الغذاء.</small>
        </label>
        {attempted && uniqueErrors.length > 0 && <ul className="fm-errors fm-wide" role="alert" data-testid="surplus-errors">{uniqueErrors.map((error, index) => <li key={`${error}-${index}`}>{error}</li>)}</ul>}
        <div className="fm-plan fm-wide" data-testid="allocation-preview"><div className="fm-plan-head"><b>خطة الانتقال الزمني قبل النشر · درجة ({GRADE_LETTER[grade]})</b><span>قواعد مكتوبة · لا ذكاء اصطناعي</span></div>{plan.length ? <><CascadeTimeline steps={plan} current={plan[currentIndex].stage} testId="cascade-preview"/>{currentIndex > 0 && <p className="fm-hint" data-testid="late-listing-note">مضى على القطف أكثر من نافذة البيع؛ سيُنشر الإدراج مباشرة في {plan[currentIndex].route}.</p>}</> : <p className="fm-hint">أكمل البيانات الصحيحة لعرض خطة الانتقال قبل النشر.</p>}<p className="fm-hint">الكمية كلها تبدأ في المرحلة الأولى، وينتقل غير المبيع فقط. الخطة ليست فحصاً للسلامة؛ يلزم تقييم بشري لكل مسار غذائي.</p></div>
        <div className="fm-form-actions fm-wide"><Button type="submit" className="fm-btn" data-testid="surplus-submit" disabled={publishing}><Plus size={16}/>نشر الفائض تجريبياً</Button><p className="fm-hint">سيظهر الإدراج في السوق داخل هذا النموذج.</p></div>
      </form>
    </section>}
    <div className="fm-columns"><section className="fm-section"><div className="fm-section-head"><div><h2>الفوائض المعروضة</h2><p>المرحلة الحالية لكل إدراج والوقت المتبقي قبل انتقاله.</p></div><span className="fm-count">{listings.length} إدراج</span></div>{listings.length ? <div className="fm-list">{listings.map(listing => <article className="fm-listing" key={listing.id} data-testid={`farm-listing-${listing.id}`}><div className="fm-row"><div><h3>{listing.crop} · درجة ({GRADE_LETTER[listing.quality]})</h3><p>#{listing.id} · {listing.quality}</p></div><span className={`fm-pill ${listing.route === 'خيري' ? 'charity' : ''}`} data-testid={`farm-route-${listing.id}`}>{listing.route}</span></div><div className="fm-listing-meta"><span><b>{numberText(listing.quantity)} طن</b> متاح من {numberText(listing.originalQuantity)}</span><StageBadge stage={listing.stage}/><TimeLeft listing={listing} now={now}/>{!isZeroPriceRoute(listing.route) && <span><b>{numberText(listing.price)}</b> ر.س / طن</span>}</div></article>)}</div> : <div className="fm-empty">لا توجد إدراجات حتى الآن. أضف فائضاً لبدء التجربة.</div>}</section>
      <section className="fm-section"><div className="fm-section-head"><div><h2>الطلبات والعروض المعلّقة</h2><p>القبول والرفض يغيّران حالة الطلب التجريبي فقط. ينتهي العرض تلقائياً إذا انتقل الإدراج إلى مسار آخر.</p></div><span className="fm-count">{pending.length} معلّق</span></div>{pending.length ? <div className="fm-list">{pending.map(offer => <article className="fm-offer" key={offer.id} data-testid={`pending-offer-${offer.id}`}><div className="fm-row"><div><h3>{isZeroPriceRoute(offer.route) ? freeRequestLabel(offer.route) : offer.kind === 'offer' ? 'عرض سعر تجريبي' : 'طلب شراء تجريبي'}</h3><p>{offer.crop} · #{offer.listingId}</p></div><span className={`fm-pill ${offer.route === 'خيري' ? 'charity' : ''}`}>{offer.route}</span></div><div className="fm-offer-meta"><span><b>{numberText(offer.quantity)} طن</b></span>{!isZeroPriceRoute(offer.route) && <span><b>{numberText(offer.price)}</b> ر.س / طن</span>}</div><div className="fm-offer-actions"><Button type="button" className="fm-btn" onClick={() => decide(offer.id, 'accept')} data-testid={`accept-${offer.id}`}>قبول تجريبي</Button><Button type="button" className="fm-btn fm-btn--danger" onClick={() => decide(offer.id, 'reject')} data-testid={`reject-${offer.id}`}>رفض</Button></div></article>)}</div> : <div className="fm-empty">لا توجد عروض أو طلبات معلّقة حالياً.</div>}</section></div>
  </div>;
}

export function MarketplacePage() {
  const { listings, trucks, now, dispatch } = useDemo();
  const maxTruck = Math.max(0, ...trucks.map(truck => Math.min(20, truck.capacity)));
  const [query, setQuery] = useState('');
  const [route, setRoute] = useState<'الكل' | Destination>('الكل');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [kind, setKind] = useState<'offer' | 'purchase'>('purchase');
  const [quantity, setQuantity] = useState('');
  const [price, setPrice] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  const [notice, setNotice] = useState<Notice>(null);
  const filtered = useMemo(() => listings.filter(listing => (route === 'الكل' || listing.route === route) && `${listing.crop} ${listing.farm} ${listing.region} ${listing.quality}`.includes(query.trim())), [listings, route, query]);
  const selected = listings.find(listing => listing.id === selectedId);
  const open = (id: string) => {
    const listing = listings.find(item => item.id === id);
    if (!listing) return;
    setSelectedId(id); setKind('purchase'); setQuantity(''); setPrice(isZeroPriceRoute(listing.route) ? '0' : String(listing.price)); setErrors([]); setNotice(null);
  };
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const issues: string[] = [];
    if (!selected) { setErrors(['لم يعد الإدراج متاحاً؛ اختر إدراجاً آخر.']); return; }
    if (!Number.isFinite(selected.quantity) || selected.quantity <= 0) { setErrors(['نفدت الكمية المتاحة لهذا الإدراج.']); return; }
    const amount = parseFinite(quantity);
    const priceValue = isZeroPriceRoute(selected.route) ? 0 : parseFinite(price);
    if (amount === null || amount <= 0) issues.push('أدخل كمية محدودة وأكبر من صفر.');
    else if (amount < 0.001 || amount > 200) issues.push('يجب أن تكون الكمية بين 0.001 و200 طن.');
    else if (Math.abs(amount * 1000 - Math.round(amount * 1000)) > 1e-7) issues.push('استخدم حتى ثلاث منازل عشرية للكمية بالطن.');
    else if (!Number.isFinite(selected.quantity) || amount > selected.quantity) issues.push('الكمية المطلوبة تتجاوز الكمية المتاحة.');
    else if (amount > maxTruck) issues.push(`الطلب الواحد لا يتجاوز سعة الشاحنة الافتراضية (${numberText(maxTruck)} طن). جزّئ الكمية إلى طلبات أصغر.`);
    if (priceValue === null || priceValue < 0 || (!isZeroPriceRoute(selected.route) && priceValue === 0)) issues.push('أدخل سعراً محدوداً وأكبر من صفر للطن.');
    else if (priceValue > 1_000_000_000) issues.push('الحد الأعلى للسعر التجريبي هو مليار ريال للطن.');
    else if (Math.abs(priceValue * 100 - Math.round(priceValue * 100)) > 1e-7) issues.push('السعر يقبل منزلتين عشريتين كحد أقصى.');
    if (amount !== null && priceValue !== null && !Number.isFinite(amount * priceValue)) issues.push('القيمة الناتجة كبيرة جداً؛ أدخل أرقاماً أصغر.');
    if (issues.length) { setErrors(issues); return; }
    // The charity path is a donation request only: price zero and no price offer.
    const result = dispatch({ type: 'offer', listingId: selected.id, quantity: amount!, price: priceValue!, kind: isZeroPriceRoute(selected.route) ? 'purchase' : kind });
    if (!result.ok) { setErrors([result.error]); return; }
    setErrors([]); setSelectedId(null);
    setNotice({ kind: 'success', text: isZeroPriceRoute(selected.route) ? `سُجّل ${freeRequestLabel(selected.route)} في النموذج المحلي وينتظر القرار؛ لم تُخطر أي جهة.` : kind === 'offer' ? 'سُجّل عرض السعر محلياً وينتظر قرار المزارع؛ لا توجد معاملة فعلية.' : 'سُجّل طلب الشراء محلياً وينتظر قرار المزارع؛ لا دفع أو شحن فعلي.' });
  };

  return <div className="fm" dir="rtl" data-testid="marketplace-page">
    <header className="fm-head"><div><div className="fm-eyebrow">من فائض الحقل إلى فرص جديدة</div><h1>سوق الفوائض بالجملة</h1><p>تظهر الإدراجات في مسارها الحالي. ما لم يُبع ينتقل تلقائياً إلى التبرع ثم التحويل الحيوي.</p></div></header>
    <SaudiPanelPhoto panel="market" />
    <DemoWarning/>
    <NoticeBox notice={notice} testId="status-marketplace"/>
    <div className="fm-banner"><div className="fm-banner-icon"><Factory size={22}/></div><div><b>سوق توضيحي للفوائض</b><span>عروض ومسارات مشتركة ضمن بياناتك المحلية فقط.</span></div><div className="fm-banner-side">{listings.length} إدراج في النموذج</div></div>
    <div className="fm-filter-bar"><label className="fm-field"><span>البحث في الإدراجات</span><input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="ابحث عن المحصول أو المنطقة" data-testid="market-search"/></label><label className="fm-field"><span>تصفية حسب المسار الحالي</span><select value={route} onChange={e => setRoute(e.target.value as 'الكل' | Destination)} data-testid="filter-route"><option value="الكل">كل المسارات</option>{routes.map(item => <option key={item} value={item}>{item}</option>)}</select></label></div>
    {selected && <section className="fm-section fm-detail" data-testid="market-details"><div className="fm-section-head"><div><h2>تفاصيل {selected.crop}</h2><p>#{selected.id} · {selected.farm} · درجة ({GRADE_LETTER[selected.quality]})</p></div><Button type="button" className="fm-btn fm-btn--outline" onClick={() => { setSelectedId(null); setErrors([]); }} data-testid="close-market-details">إغلاق</Button></div>
      <div className="fm-detail-grid"><div><span>المسار الحالي</span><b>{selected.route}</b></div><div><span>الكمية المتاحة</span><b>{numberText(selected.quantity)} طن</b></div><div><span>المنطقة</span><b>{selected.region}</b></div><div><span>تاريخ الحصاد</span><b>{selected.harvestDate || 'غير محدد'}</b></div><div><span>تاريخ الاستلام</span><b>{selected.pickupDate || 'غير محدد'}</b></div>{!isZeroPriceRoute(selected.route) && <div><span>السعر الإرشادي</span><b>{numberText(selected.price)} ر.س / طن</b></div>}</div>
      <CascadeTimeline steps={listingPlan(selected)} current={selected.stage} testId="market-cascade"/>
      <p className="fm-hint">الجودة من قائمة فحص يملؤها المزارع، ولا تُثبت السلامة أو صلاحية الاستهلاك؛ يلزم فحص ومراجعة بشرية قبل أي استخدام غذائي.</p>
      <form onSubmit={submit} noValidate>
        {!isZeroPriceRoute(selected.route) ? <div className="fm-choice"><label><input type="radio" name="market-kind" value="purchase" checked={kind === 'purchase'} onChange={() => setKind('purchase')} data-testid="market-kind-purchase"/>طلب شراء تجريبي</label><label><input type="radio" name="market-kind" value="offer" checked={kind === 'offer'} onChange={() => setKind('offer')} data-testid="market-kind-offer"/>عرض سعر تجريبي</label></div> : <div className="fm-demo"><HandHeart size={16}/><span>{selected.route === 'خيري' ? 'هذا المسار لطلب تبرع تجريبي دون سعر بيع؛ لا يعني الطلب قبول جمعية أو إخطارها.' : 'التحويل الحيوي تسليم دون مقابل لمستقبل أعلاف أو سماد؛ قيمة المخلفات منخفضة أو سالبة غالباً.'}</span></div>}
        <div className="fm-form"><label className="fm-field">الكمية المطلوبة (طن)<input type="number" min="0.001" max={Math.min(selected.quantity, maxTruck)} step="0.001" inputMode="decimal" value={quantity} onChange={e => setQuantity(e.target.value)} placeholder="أدخل الكمية" data-testid={kind === 'offer' && !isZeroPriceRoute(selected.route) ? 'offer-quantity' : 'purchase-quantity'}/><small>المتاح: {numberText(selected.quantity)} طن؛ الطلب الواحد حتى {numberText(maxTruck)} طن حسب سعة الشاحنة الافتراضية.</small></label>{!isZeroPriceRoute(selected.route) && <label className="fm-field">السعر المقترح (ريال / طن)<input type="number" min="0.01" step="0.01" inputMode="decimal" value={price} onChange={e => setPrice(e.target.value)} data-testid="offer-price"/><small>حتى منزلتين عشريتين؛ الإرسال لا يعني موافقة البائع.</small></label>}
          {errors.length > 0 && <ul className="fm-errors fm-wide" role="alert" data-testid="market-errors">{errors.map((error, index) => <li key={`${error}-${index}`}>{error}</li>)}</ul>}
          <div className="fm-form-actions fm-wide"><Button type="submit" className="fm-btn" disabled={!Number.isFinite(selected.quantity) || selected.quantity <= 0} data-testid="confirm-purchase">{selected.quantity <= 0 ? 'نفدت الكمية' : isZeroPriceRoute(selected.route) ? `إرسال ${freeRequestLabel(selected.route)}` : kind === 'offer' ? 'إرسال عرض سعر تجريبي' : 'إرسال طلب شراء تجريبي'}</Button></div></div>
        <p className="fm-submit-note">الطلب معلّق حتى قرار المزارع في النموذج فقط؛ لا دفع حقيقي أو شحن أو ضمان.</p>
      </form>
    </section>}
    <div className="fm-results"><span><b>{filtered.length}</b> إدراج مطابق</span><span>الكميات والأسعار توضيحية</span></div>
    {filtered.length ? <div className="fm-product-grid">{filtered.map(listing => <article className="fm-product" key={listing.id} data-testid={`product-card-${listing.id}`}><div className="fm-product-art"><span className={`fm-pill ${listing.route === 'خيري' ? 'charity' : ''}`}>{listing.route}</span>{listing.route === 'خيري' ? <HandHeart size={39} strokeWidth={1.4}/> : <Leaf size={39} strokeWidth={1.4}/>}</div><div className="fm-product-body"><h3>{listing.crop}</h3><p className="fm-quality">درجة ({GRADE_LETTER[listing.quality]}) · <StageBadge stage={listing.stage}/></p><div className="fm-product-location"><MapPin size={13}/>{listing.farm} · {listing.region}</div><p className="fm-quality"><TimeLeft listing={listing} now={now}/></p><div className="fm-facts"><div><span>الكمية المتاحة</span><b>{numberText(listing.quantity)} طن</b></div><div><span>{isZeroPriceRoute(listing.route) ? 'نوع المسار' : 'السعر / طن'}</span><b>{isZeroPriceRoute(listing.route) ? (listing.route === 'خيري' ? 'تبرع تجريبي' : 'تسليم دون مقابل') : `${numberText(listing.price)} ر.س`}</b></div></div><Button type="button" className="fm-btn fm-btn--outline" disabled={!Number.isFinite(listing.quantity) || listing.quantity <= 0} onClick={() => open(listing.id)} data-testid={`buy-${listing.id}`}><Package size={15}/>{!Number.isFinite(listing.quantity) || listing.quantity <= 0 ? 'نفدت الكمية' : isZeroPriceRoute(listing.route) ? `تفاصيل و${freeRequestLabel(listing.route)}` : 'التفاصيل وتقديم طلب'}</Button></div></article>)}</div> : <div className="fm-empty">لا توجد إدراجات مطابقة. جرّب تغيير البحث أو المسار.</div>}
  </div>;
}
