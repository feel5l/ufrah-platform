import { validReceiptInput } from './receipt.ts';
import { validListingPhoto } from './listing-photo.ts';
import type {
  ActionResult, Checklist, Crop, DemoAction, DemoState, Destination,
  Listing, ListingInput, Offer, Order, Quality, RouteChange, Stage, Storage,
} from './demo-types';

/** نافذتا البيع ونهاية التبرع بالساعات محسوبتين من لحظة القطف. */
export interface Windows { saleHours: number; donationHours: number; }
export interface CropConfig {
  /** سعر المزرعة التقديري للطن الطازج (ريال). */
  price: number;
  /** نسبة سعر التصنيع إلى السعر الطازج. */
  processingFactor: number;
  windows: Record<Storage, Windows>;
  /** مصدر النوافذ ومستوى اليقين. */
  windowEvidence: string;
  /** مصدر السعر ومستوى اليقين. */
  priceEvidence: string;
}

/**
 * قيم مشتقة من مصادر موثقة (التفاصيل والروابط في تقرير_الإصدار_3.md):
 * - النوافذ: مدة الحفظ القصوى الموثقة لكل محصول وظرف حفظ، مع هامش أمان:
 *   نهاية التبرع ≤ نحو 60–70% من أقصر مدة موثقة، ونهاية البيع ≈ نصفها لتبقى للتبرع مهلة تنسيق ونقل.
 * - السعر: متوسط سعر المستهلك الوطني (الهيئة العامة للإحصاء عبر CEIC، سبتمبر 2026) × حصة المزارع من سعر التجزئة
 *   (USDA ERS: نحو 37% للطماطم الطازجة و25% لسلة الخضار الطازجة). الحصة أمريكية؛ تطبيقها على السوق السعودي افتراض.
 * هذه قيم إسناد للنموذج، لا شهادة سلامة؛ يعتمدها مختص سلامة غذاء معتمد قبل أي تجربة ميدانية.
 */
export const CROP_CONFIG: Record<Crop, CropConfig> = {
  'طماطم': {
    price: 2120, processingFactor: 0.2,
    windows: { ambient: { saleHours: 24, donationHours: 48 }, cold: { saleHours: 48, donationHours: 96 } },
    windowEvidence: 'الطماطم الناضجة: 3–5 أيام عند 7–10°م، ويُعد حفظها أطول من ذلك خطراً (WFLO 2018)؛ وارتفاع الحرارة من 18–20 إلى 26°م يقصّر العمر نحو 4 أيام ويرفع القابلية الفطرية (Thole et al. 2021). يقين متوسط.',
    priceEvidence: 'تجزئة 5.73 ر.س/كجم (سبتمبر 2026) × حصة مزارع 37% ≈ 2.12 ر.س/كجم. التصنيع: سعر عقد كاليفورنيا 2026 نحو 432 ر.س/طن ≈ 20% من الطازج. يقين متوسط إلى منخفض.',
  },
  'خيار': {
    price: 1390, processingFactor: 0.5,
    windows: { ambient: { saleHours: 24, donationHours: 48 }, cold: { saleHours: 120, donationHours: 216 } },
    windowEvidence: 'أقل من 14 يوماً عند 10–12.5°م (UC Davis؛ USDA HB66). دون تبريد: 2–3 أيام في الأسواق بحسب مراجعة ثانوية، وفقد وزن 3–5% يُفقده قابلية التسويق (Hort Innovation). يقين متوسط للتبريد ومنخفض لغير المبرد.',
    priceEvidence: 'تجزئة 5.57 ر.س/كجم (سبتمبر 2026) × حصة مزارع 25% ≈ 1.39 ر.س/كجم. نسبة التصنيع 50% افتراض بلا مصدر. يقين منخفض.',
  },
  'ورقيات': {
    price: 1710, processingFactor: 0.5,
    windows: { ambient: { saleHours: 12, donationHours: 24 }, cold: { saleHours: 96, donationHours: 192 } },
    windowEvidence: 'الخس: نحو 14 يوماً عند 5°م و21 يوماً عند 0°م، ويبدأ الاصفرار خلال 1–2 يوم في حرارة الغرفة (UC Davis). يقين متوسط.',
    priceEvidence: 'تجزئة الخس المحلي 6.84 ر.س/كجم (سبتمبر 2026) × حصة مزارع 25% ≈ 1.71 ر.س/كجم. نسبة التصنيع افتراض. يقين منخفض.',
  },
  'بطاطس': {
    price: 1300, processingFactor: 0.5,
    windows: { ambient: { saleHours: 336, donationHours: 672 }, cold: { saleHours: 720, donationHours: 1440 } },
    windowEvidence: 'نحو شهرين عند 25°م وشهر عند 30°م (جدول ثانوي عن Rastovsky 1987)، و4–8 أشهر عند 4–7°م (USDA HB66 عبر Utah State). التزريع يتسارع فوق 4–5°م. يقين متوسط إلى منخفض.',
    priceEvidence: 'تجزئة 5.21 ر.س/كجم (سبتمبر 2026) × حصة مزارع 25% ≈ 1.30 ر.س/كجم. نسبة التصنيع افتراض. يقين منخفض.',
  },
  'تمور': {
    price: 4000, processingFactor: 0.5,
    windows: { ambient: { saleHours: 720, donationHours: 1440 }, cold: { saleHours: 2160, donationHours: 4320 } },
    windowEvidence: 'التمر في مرحلة التمر حافظ لنفسه لانخفاض رطوبته، و6–12 شهراً عند 0°م (UC Davis). الرطب والخلال سريعا التلف ولا تنطبق عليهما هذه القيم. يقين متوسط للتمر فقط.',
    priceEvidence: 'متوسط الكيلو في سوق تمور الأحساء نحو 4 ر.س بحسب رئيس السوق (الوطن)، والرقم نفسه موضع شك. لا متوسط رسمي متاح. يقين منخفض.',
  },
};
export const CROPS = Object.keys(CROP_CONFIG) as Crop[];
export const QUALITIES: Quality[] = ['درجة أولى ممتازة', 'درجة ثانية تصنيعية', 'تالف / مخلفات حصاد'];

/** بنود الفحص البصري. safety: عيب يمنع المسار البشري. cosmetic: عيب شكلي أو نضج ينقل للفرز الثاني. */
export const CHECKLIST_ITEMS: ReadonlyArray<{ key: keyof Checklist; label: string; kind: 'safety' | 'cosmetic' }> = [
  { key: 'cracks', label: 'تشققات ظاهرة', kind: 'cosmetic' },
  { key: 'mold', label: 'عفن ظاهر', kind: 'safety' },
  { key: 'softness', label: 'لين زائد', kind: 'cosmetic' },
  { key: 'color', label: 'لون غير منتظم', kind: 'cosmetic' },
  { key: 'insects', label: 'إصابة حشرية', kind: 'safety' },
];
export const EMPTY_CHECKLIST: Checklist = { cracks: false, mold: false, softness: false, color: false, insects: false };

/**
 * قاعدة مكتوبة شفافة (فرضية تحتاج مراجعة مختص علوم الأغذية):
 * عفن أو إصابة حشرية ⇒ (ج) غير صالح للإنسان. أي عيب شكلي ⇒ (ب) فرز ثانٍ. لا عيوب ⇒ (أ).
 */
export function gradeFromChecklist(checklist: Checklist): Quality {
  if (checklist.mold || checklist.insects) return 'تالف / مخلفات حصاد';
  if (checklist.cracks || checklist.softness || checklist.color) return 'درجة ثانية تصنيعية';
  return 'درجة أولى ممتازة';
}
export const GRADE_LETTER: Record<Quality, string> = {
  'درجة أولى ممتازة': 'أ',
  'درجة ثانية تصنيعية': 'ب',
  'تالف / مخلفات حصاد': 'ج',
};
export const STAGE_LABEL: Record<Stage, string> = { sale: 'نافذة البيع', donation: 'نافذة التبرع', bio: 'تحويل حيوي' };

const PRIMARY_ROUTE: Record<Quality, Destination> = {
  'درجة أولى ممتازة': 'بيع مباشر طازج',
  'درجة ثانية تصنيعية': 'تصنيع غذائي',
  'تالف / مخلفات حصاد': 'تحويل حيوي',
};
/**
 * مسارات بلا ثمن: التبرع، والتحويل الحيوي (تسليم دون مقابل). الأدلة تشير إلى أن قيمة مخلفات الخضار
 * كأعلاف أو سماد منخفضة أو سالبة؛ مرافق التسميد تتقاضى غالباً رسماً لاستقبال المواد (UC ANR).
 */
export const ZERO_PRICE_ROUTES: ReadonlySet<Destination> = new Set<Destination>(['خيري', 'تحويل حيوي']);
export const isZeroPriceRoute = (route: Destination) => ZERO_PRICE_ROUTES.has(route);
export const STORAGE_LABEL: Record<Storage, string> = { cold: 'مبرد منذ القطف', ambient: 'دون تبريد' };
const isStorage = (value: unknown): value is Storage => value === 'cold' || value === 'ambient';
export const HUMAN_ROUTES: ReadonlySet<Destination> = new Set<Destination>(['بيع مباشر طازج', 'تصنيع غذائي', 'خيري']);

const MIN_QUANTITY = 0.1;
const MIN_OFFER_QUANTITY = 0.001;
const MAX_QUANTITY = 200;
// سقف احترازي خيالي ليبقى حساب إجمالي الهللات داخل نطاق الأعداد الصحيحة الآمنة.
const MAX_PRICE = 1_000_000_000;
const TRUCK_LIMIT = 20;
export const MAX_CLOCK_STEP_HOURS = 72;
export const MAX_CLOCK_OFFSET_MINUTES = 60 * 24 * 60; // 60 يوماً تجريبياً كحد أقصى.
const HOUR = 3_600_000;

const isCrop = (value: unknown): value is Crop =>
  typeof value === 'string' && Object.prototype.hasOwnProperty.call(CROP_CONFIG, value);
const isChecklist = (value: unknown): value is Checklist => {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  return CHECKLIST_ITEMS.every(item => typeof record[item.key] === 'boolean');
};
const validQuantity = (value: unknown, minimum: number = MIN_QUANTITY): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= minimum && value <= MAX_QUANTITY &&
  Math.abs(value - Math.round(value * 1000) / 1000) <= Number.EPSILON * Math.max(1, Math.abs(value)) * 2;
const validPrice = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= MAX_PRICE &&
  Math.abs(value * 100 - Math.round(value * 100)) <= Number.EPSILON * Math.max(1, Math.abs(value * 100)) * 2;
const validOfferPrice = (route: Destination, value: unknown): value is number =>
  validPrice(value) && (isZeroPriceRoute(route) ? value === 0 : value > 0);
// الحساب بالملي طن يمنع طرح كسور عائمة ينتج عنها مخزون سالب ضئيل.
const toMilli = (quantity: number) => Math.round(quantity * 1000 + Number.EPSILON * Math.abs(quantity * 1000));
const fromMilli = (quantity: number) => quantity / 1000;
const roundMoney = (value: number) => Math.round(value * 100 + Number.EPSILON * Math.abs(value * 100)) / 100;

/** سعر الطن في مسار معيّن مشتقاً من السعر الطازج ونسبة التصنيع الخاصة بالمحصول. */
export function routePrice(route: Destination, basePrice: number, crop: Crop): number {
  if (isZeroPriceRoute(route)) return 0;
  const factor = route === 'تصنيع غذائي' ? CROP_CONFIG[crop].processingFactor : 1;
  return Math.max(0.01, roundMoney(basePrice * factor));
}

export interface CascadeStep { stage: Stage; route: Destination; price: number; from: string; until: string | null; }

/**
 * خطة الشلال الزمني لإدراج: البيع ← التبرع ← التحويل الحيوي، بحدود زمنية محسوبة من لحظة القطف
 * وبحسب ظروف الحفظ. الدرجة (ج) تبدأ وتبقى في التحويل الحيوي.
 */
export function cascadePlan(crop: Crop, quality: Quality, basePrice: number, harvestIso: string, storage: Storage): CascadeStep[] {
  const start = Date.parse(harvestIso);
  if (!isCrop(crop) || !QUALITIES.includes(quality) || !Number.isFinite(start) || !isStorage(storage)) return [];
  const iso = (ms: number) => new Date(ms).toISOString();
  if (quality === 'تالف / مخلفات حصاد') {
    return [{ stage: 'bio', route: 'تحويل حيوي', price: 0, from: iso(start), until: null }];
  }
  const { saleHours, donationHours } = CROP_CONFIG[crop].windows[storage];
  const saleEnd = start + saleHours * HOUR;
  const donationEnd = start + donationHours * HOUR;
  const primary = PRIMARY_ROUTE[quality];
  return [
    { stage: 'sale', route: primary, price: routePrice(primary, basePrice, crop), from: iso(start), until: iso(saleEnd) },
    { stage: 'donation', route: 'خيري', price: 0, from: iso(saleEnd), until: iso(donationEnd) },
    { stage: 'bio', route: 'تحويل حيوي', price: 0, from: iso(donationEnd), until: null },
  ];
}

const TRANSITION_REASON: Record<Stage, string> = {
  sale: 'بداية نافذة البيع التجاري من لحظة القطف.',
  donation: 'انتهت نافذة البيع دون بيع الكمية المتبقية؛ انتقلت تلقائياً إلى التبرع قبل نهاية المدة الافتراضية.',
  bio: 'انتهت نافذة التبرع؛ انتقلت الكمية المتبقية تلقائياً إلى التحويل الحيوي (أعلاف أو سماد عند توفر مستقبل)، بتسليم دون مقابل.',
};

export const listingPlan = (listing: Pick<Listing, 'crop' | 'quality' | 'basePrice' | 'harvestAt' | 'storage'>) =>
  cascadePlan(listing.crop, listing.quality, listing.basePrice, listing.harvestAt, listing.storage);

/** الساعات المتبقية حتى نهاية المرحلة الحالية، أو null إن كانت المرحلة نهائية. */
export function hoursLeft(listing: Listing, now: Date): number | null {
  const step = listingPlan(listing).find(item => item.stage === listing.stage);
  if (!step || step.until === null) return null;
  return Math.max(0, (Date.parse(step.until) - now.getTime()) / HOUR);
}

/**
 * يطبّق انتقالات الشلال الزمني المستحقة حتى الوقت now. دالة نقية وحتمية: وقت كل انتقال هو حد النافذة،
 * لا لحظة تشغيل الدالة. العروض المعلقة على المسار السابق تنتهي. الطلبات المقبولة سابقاً لا تتأثر.
 * تعيد الكائن نفسه إذا لم يستحق أي انتقال.
 */
export function sweep(state: DemoState, now: Date): DemoState {
  if (!validNow(now)) return state;
  const at = now.getTime();
  let changed = false;
  const expiries = new Map<string, { route: Destination; at: string }>();
  const listings = state.listings.map(listing => {
    const plan = listingPlan(listing);
    const current = plan.findIndex(step => step.stage === listing.stage);
    if (current < 0) return listing;
    let target = current;
    while (target + 1 < plan.length && Date.parse(plan[target + 1].from) <= at) target++;
    if (target === current) return listing;
    changed = true;
    const history: RouteChange[] = [...listing.history];
    for (let index = current + 1; index <= target; index++) {
      const step = plan[index];
      history.push({ route: step.route, stage: step.stage, price: step.price, at: step.from, reason: TRANSITION_REASON[step.stage] });
    }
    const last = plan[target];
    expiries.set(listing.id, { route: last.route, at: plan[current + 1].from });
    return { ...listing, route: last.route, stage: last.stage, price: last.price, history };
  });
  if (!changed) return state;
  const offers = state.offers.map(offer => {
    const expiry = expiries.get(offer.listingId);
    if (!expiry || offer.status !== 'pending' || offer.route === expiry.route) return offer;
    return { ...offer, status: 'expired' as const, decidedAt: expiry.at };
  });
  return { ...state, listings, offers };
}

// مقارنة تواريخ مدنية، لا تحليل YYYY-MM-DD بواسطة Date ولا تحويلها عبر UTC.
function validCivilDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const year = Number(value.slice(0, 4));
  const month = Number(value.slice(5, 7));
  const day = Number(value.slice(8, 10));
  if (year < 1 || month < 1 || month > 12 || day < 1) return false;
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const monthDays = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return day <= monthDays[month - 1];
}
function validNow(now: Date): boolean {
  return now instanceof Date && Number.isFinite(now.getTime());
}
export function civilToday(now: Date): string {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Riyadh', calendar: 'gregory', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
  const part = (name: string) => parts.find(item => item.type === name)?.value ?? '';
  return `${part('year').padStart(4, '0')}-${part('month')}-${part('day')}`;
}

/** تاريخ ووقت بتوقيت الرياض (UTC+3 دون توقيت صيفي) لِلحظة معينة. */
export function riyadhParts(instant: Date): { date: string; time: string } {
  const shifted = new Date(instant.getTime() + 3 * HOUR);
  const year = shifted.getUTCFullYear();
  const pad = (value: number, size = 2) => String(value).padStart(size, '0');
  return {
    date: `${pad(year, 4)}-${pad(shifted.getUTCMonth() + 1)}-${pad(shifted.getUTCDate())}`,
    time: `${pad(shifted.getUTCHours())}:${pad(shifted.getUTCMinutes())}`,
  };
}
/** لحظة القطف (ISO) من تاريخ ووقت بتوقيت الرياض، أو null إن كانت المدخلات غير صالحة. */
export function harvestInstant(date: string, time: string): string | null {
  if (!validCivilDate(date) || typeof time !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return null;
  const [year, month, day] = date.split('-').map(Number);
  const [hours, minutes] = time.split(':').map(Number);
  const utc = new Date(0);
  utc.setUTCFullYear(year, month - 1, day);
  utc.setUTCHours(hours - 3, minutes, 0, 0);
  return Number.isFinite(utc.getTime()) ? utc.toISOString() : null;
}

/** الوقت التجريبي = الوقت الفعلي + إزاحة الساعة المحفوظة في الحالة. */
export function effectiveNow(state: Pick<DemoState, 'clockOffsetMinutes'>, realNow: Date = new Date()): Date {
  const offset = Number.isInteger(state.clockOffsetMinutes) && state.clockOffsetMinutes >= 0 ? state.clockOffsetMinutes : 0;
  return new Date(realNow.getTime() + offset * 60_000);
}

export function validateListing(input: ListingInput, today: Date = new Date()): Partial<Record<keyof ListingInput, string>> {
  const errors: Partial<Record<keyof ListingInput, string>> = {};
  if (input.photo !== undefined && !validListingPhoto(input.photo)) errors.photo = 'صورة الدفعة غير مدعومة أو تتجاوز 256 كيلوبايت.';
  if (!isCrop(input.crop)) errors.crop = 'اختر محصولاً من قائمة المحاكاة.';
  if (!isChecklist(input.checklist)) errors.checklist = 'أكمل قائمة الفحص البصري الخماسية.';
  if (!validQuantity(input.quantity)) errors.quantity = 'يجب أن تكون الكمية رقماً محدوداً بين 0.1 و200 طن وبدقة لا تتجاوز 0.001 طن.';
  if (!validPrice(input.price) || input.price === 0) errors.price = 'السعر الإرشادي للطن موجب، حتى منزلتين عشريتين، ولا يزيد على مليار؛ التبرع يُحسب تلقائياً بسعر صفر.';
  if (typeof input.region !== 'string' || !input.region.trim()) errors.region = 'أدخل منطقة الاستلام.';
  else if (input.region.trim().length > 80) errors.region = 'اسم المنطقة لا يتجاوز 80 حرفاً.';
  const harvestValid = validCivilDate(input.harvestDate);
  const pickupValid = validCivilDate(input.pickupDate);
  if (!harvestValid) errors.harvestDate = 'أدخل تاريخ حصاد حقيقياً بالتنسيق YYYY-MM-DD.';
  if (!pickupValid) errors.pickupDate = 'أدخل تاريخ استلام حقيقياً بالتنسيق YYYY-MM-DD.';
  if (typeof input.harvestTime !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(input.harvestTime)) errors.harvestTime = 'أدخل وقت القطف بالتنسيق HH:MM بتوقيت الرياض.';
  if (!isStorage(input.storage)) errors.storage = 'حدّد ظروف الحفظ منذ القطف: مبرد أو دون تبريد.';
  if (!validNow(today)) {
    if (!errors.harvestDate) errors.harvestDate = 'تاريخ اليوم للمحاكاة غير صالح.';
    if (!errors.pickupDate) errors.pickupDate = 'تاريخ اليوم للمحاكاة غير صالح.';
    return errors;
  }
  const todayString = civilToday(today);
  if (harvestValid && input.harvestDate > todayString) errors.harvestDate = 'لا يمكن أن يكون الحصاد في المستقبل.';
  else if (harvestValid && !errors.harvestTime) {
    const harvestAt = harvestInstant(input.harvestDate, input.harvestTime);
    if (harvestAt && Date.parse(harvestAt) > today.getTime()) errors.harvestTime = 'لا يمكن أن يكون وقت القطف في المستقبل.';
  }
  if (pickupValid && input.pickupDate < todayString) errors.pickupDate = 'لا يمكن أن يكون الاستلام في الماضي.';
  if (pickupValid && harvestValid && input.pickupDate < input.harvestDate) errors.pickupDate = 'لا يمكن أن يسبق الاستلام الحصاد.';
  return errors;
}

/** تُحسب سعة رحلة الشاحنة كاملة، بما فيها الطلبات المنقولة أو المؤكدة أو المبلغ عنها؛ لا يعاد استخدامها تلقائياً. */
export function remainingCapacity(state: DemoState, truckId: string): number {
  const truck = state.trucks.find(item => item.id === truckId);
  if (!truck || !Number.isFinite(truck.capacity) || truck.capacity < 0) return 0;
  const capacity = toMilli(Math.min(TRUCK_LIMIT, truck.capacity));
  let reserved = 0;
  for (const order of state.orders) {
    if (order.truckId !== truckId || order.status === 'cancelled') continue;
    // في حالة بيانات تالفة نفشل بأمان بدلاً من إتاحة حجز زائد.
    if (!Number.isFinite(order.quantity) || order.quantity < 0) return 0;
    reserved += toMilli(order.quantity);
  }
  return fromMilli(Math.max(0, capacity - reserved));
}

function issueId(prefix: string, used: Set<string>): string {
  let number = 1;
  let id = `${prefix}-${String(number).padStart(4, '0')}`;
  while (used.has(id)) id = `${prefix}-${String(++number).padStart(4, '0')}`;
  used.add(id);
  return id;
}

/** يبني الإدراج مع كل المراحل التي بدأت حتى لحظة النشر؛ قد يُنشر مباشرة في التبرع إن تأخر الإدراج بعد القطف. */
function buildListing(id: string, input: ListingInput, createdAt: string): Listing {
  const quality = gradeFromChecklist(input.checklist);
  const harvestAt = harvestInstant(input.harvestDate, input.harvestTime)!;
  const plan = cascadePlan(input.crop, quality, input.price, harvestAt, input.storage);
  const created = Date.parse(createdAt);
  const started = plan.filter((step, index) => index === 0 || Date.parse(step.from) <= created);
  const current = started[started.length - 1];
  return {
    id, crop: input.crop, quality, checklist: { ...input.checklist }, farm: 'مزرعة افتراضية', region: input.region.trim(),
    quantity: input.quantity, originalQuantity: input.quantity, basePrice: input.price, price: current.price,
    route: current.route, stage: current.stage, harvestDate: input.harvestDate, harvestTime: input.harvestTime, harvestAt,
    storage: input.storage, pickupDate: input.pickupDate, createdAt,
    history: started.map(step => ({ route: step.route, stage: step.stage, price: step.price, at: step.from, reason: TRANSITION_REASON[step.stage] })),
  };
}

function seed(now: Date): DemoState {
  const day = civilToday(now);
  const stamp = now.toISOString();
  // مثال: قُطف قبل ساعة تقريباً، دون تبريد.
  const harvest = riyadhParts(new Date(now.getTime() - HOUR));
  const input: ListingInput = {
    crop: 'طماطم', checklist: { ...EMPTY_CHECKLIST, cracks: true }, quantity: 7,
    price: CROP_CONFIG['طماطم'].price, region: 'القصيم — مثال محلي', harvestDate: harvest.date, harvestTime: harvest.time,
    storage: 'ambient', pickupDate: day > harvest.date ? day : harvest.date,
  };
  const listing = buildListing('DEMO-LST-0001', input, stamp);
  // عرضان محليان متنافسان: لا يخصمان أي كمية قبل قرار المزارع.
  const offers: Offer[] = [
    { id: 'DEMO-OFFER-0001', listingId: listing.id, crop: listing.crop, route: listing.route, quantity: 4, price: listing.price, kind: 'offer', status: 'pending', createdAt: stamp },
    { id: 'DEMO-OFFER-0002', listingId: listing.id, crop: listing.crop, route: listing.route, quantity: 5, price: listing.price, kind: 'purchase', status: 'pending', createdAt: stamp },
  ];
  return { version: 3, clockOffsetMinutes: 0, listings: [listing], offers, orders: [], trucks: [{ id: 'DEMO-TRUCK-0001', name: 'شاحنة افتراضية — رحلة واحدة', capacity: 20 }], ledger: [] };
}

/** تنشئ حالة محلية جديدة ببيانات وأوقات توضيحية، دون اتصال أو معاملات حقيقية. */
export function initialState(now: Date = new Date()): DemoState {
  return seed(now);
}

const failure = (state: DemoState, error: string): { state: DemoState; result: ActionResult } =>
  ({ state, result: { ok: false, error } });
const success = (state: DemoState): { state: DemoState; result: ActionResult } =>
  ({ state, result: { ok: true } });
const largestTruck = (state: DemoState) =>
  Math.max(0, ...state.trucks.map(truck => Number.isFinite(truck.capacity) ? Math.min(TRUCK_LIMIT, truck.capacity) : 0));
const replaceOrder = (state: DemoState, id: string, change: Partial<Order>): DemoState =>
  ({ ...state, orders: state.orders.map(item => item.id === id ? { ...item, ...change } : item) });

/**
 * مخفّض محلي غير مطفّر للحالة. realNow هو الوقت الفعلي؛ تُضاف إليه إزاحة الساعة التجريبية،
 * ثم تُطبَّق انتقالات الشلال الزمني المستحقة قبل الإجراء.
 */
export function applyAction(state: DemoState, action: DemoAction, realNow: Date = new Date()): { state: DemoState; result: ActionResult } {
  if (!validNow(realNow)) return failure(state, 'وقت المحاكاة غير صالح.');
  if (action.type === 'reset') return success(seed(realNow));
  if (action.type === 'advanceClock') {
    if (!Number.isInteger(action.hours) || action.hours < 1 || action.hours > MAX_CLOCK_STEP_HOURS) {
      return failure(state, `تقديم الساعة التجريبية يكون بعدد صحيح من 1 إلى ${MAX_CLOCK_STEP_HOURS} ساعة.`);
    }
    const offset = state.clockOffsetMinutes + action.hours * 60;
    if (offset > MAX_CLOCK_OFFSET_MINUTES) return failure(state, 'بلغت الساعة التجريبية حدها الأقصى (60 يوماً). أعد ضبط التجربة للبدء من جديد.');
    const next = { ...state, clockOffsetMinutes: offset };
    return success(sweep(next, effectiveNow(next, realNow)));
  }
  const now = effectiveNow(state, realNow);
  const stamp = now.toISOString();
  const base = sweep(state, now);
  switch (action.type) {
    case 'publish': {
      const errors = validateListing(action.input, now);
      if (Object.keys(errors).length) return failure(base, Object.values(errors).join(' '));
      const id = issueId('DEMO-LST', new Set(base.listings.map(item => item.id)));
      if (action.input.farmId !== undefined && action.input.farmId !== base.farmProfile?.id)
        return failure(base, 'ملف المزرعة المحدد غير متاح.');
      const listing = buildListing(id, action.input, stamp);
      if (action.input.farmId && base.farmProfile) {
        listing.farmId = base.farmProfile.id;
        listing.farm = base.farmProfile.name;
      }
      if (action.input.photo !== undefined) listing.photo = action.input.photo;
      return { state: { ...base, listings: [...base.listings, listing] }, result: { ok: true, listingId: id } };
    }
    case 'offer': {
      const listing = base.listings.find(item => item.id === action.listingId);
      if (!listing) return failure(base, 'سجل النشر غير موجود.');
      if (!validQuantity(action.quantity, MIN_OFFER_QUANTITY)) return failure(base, 'يجب أن تكون كمية العرض رقماً محدوداً بين 0.001 و200 طن وبدقة لا تتجاوز 0.001 طن.');
      if (!Number.isFinite(listing.quantity) || listing.quantity < 0 || toMilli(action.quantity) > toMilli(listing.quantity)) {
        return failure(base, 'الكمية المطلوبة أكبر من المخزون المتاح حالياً.');
      }
      const largest = largestTruck(base);
      if (action.quantity > largest) return failure(base, `الطلب الواحد يجب ألا يتجاوز سعة أكبر شاحنة افتراضية (${largest} طن). جزّئ الكمية إلى طلبات أصغر.`);
      if (!validOfferPrice(listing.route, action.price)) return failure(base, isZeroPriceRoute(listing.route)
        ? (listing.route === 'خيري' ? 'المسار الخيري تبرع تجريبي فقط، وسعره صفر.' : 'التحويل الحيوي تسليم دون مقابل في النموذج؛ السعر صفر.')
        : 'السعر موجب وبحد أقصى منزلتان عشريتان ومليار ريال للطن؛ الصفر للتبرع والتحويل الحيوي فقط.');
      if (action.kind !== 'offer' && action.kind !== 'purchase') return failure(base, 'نوع العرض غير صالح.');
      if (isZeroPriceRoute(listing.route) && action.kind !== 'purchase') return failure(base, 'المسارات بلا ثمن (التبرع والتحويل الحيوي) تقبل طلب استلام فقط، وليس عرض سعر.');
      // التأكد الآن لا يحجز المخزون؛ يُعاد التحقق وتُحسم الكمية عند القبول فقط.
      const offer: Offer = {
        id: issueId('DEMO-OFFER', new Set(base.offers.map(item => item.id))),
        listingId: listing.id, crop: listing.crop, route: listing.route,
        quantity: fromMilli(toMilli(action.quantity)), price: action.price,
        kind: action.kind, status: 'pending', createdAt: stamp,
      };
      return success({ ...base, offers: [...base.offers, offer] });
    }
    case 'decide': {
      const offer = base.offers.find(item => item.id === action.offerId);
      if (!offer) return failure(base, 'العرض غير موجود.');
      if (offer.status === 'expired') return failure(base, 'انتهت صلاحية العرض لأن الإدراج انتقل إلى مسار آخر أو لم تعد كميته تكفي.');
      if (offer.status !== 'pending') return failure(base, 'العرض لم يعد معلّقاً.');
      if (action.decision === 'reject') {
        return success({ ...base, offers: base.offers.map(item => item.id === offer.id ? { ...item, status: 'rejected', decidedAt: stamp } : item) });
      }
      if (action.decision !== 'accept') return failure(base, 'قرار العرض غير صالح.');
      const listing = base.listings.find(item => item.id === offer.listingId);
      if (!listing || !Number.isFinite(listing.quantity) || listing.quantity < 0 || !validQuantity(offer.quantity, MIN_OFFER_QUANTITY) ||
          offer.route !== listing.route || offer.crop !== listing.crop || !validOfferPrice(listing.route, offer.price)) {
        return failure(base, 'بيانات العرض أو المخزون غير صالحة.');
      }
      if (base.orders.some(order => order.offerId === offer.id)) return failure(base, 'سبق إنشاء طلب لهذا العرض.');
      if (offer.quantity > largestTruck(base)) return failure(base, 'العرض أكبر من سعة الشاحنة الافتراضية؛ اطلب تقسيمه إلى طلبات أصغر.');
      const selected = action.acceptQuantity === undefined ? offer.quantity : action.acceptQuantity;
      if (!validQuantity(selected, MIN_OFFER_QUANTITY) || toMilli(selected) > toMilli(offer.quantity))
        return failure(base, 'الكمية المقبولة يجب أن تكون موجبة ولا تتجاوز الكمية المعروضة، بدقة 0.001 طن.');
      const quantity = toMilli(selected);
      const available = toMilli(listing.quantity);
      if (quantity > available) {
        // عند محاولة قبول عرض قديم، يُعلّم منتهياً دون خصم أو إنشاء طلب.
        const next = { ...base, offers: base.offers.map(item => item.id === offer.id ? { ...item, status: 'expired' as const, decidedAt: stamp } : item) };
        return failure(next, 'الكمية المتبقية لا تكفي لهذا العرض؛ انتهت صلاحيته في المحاكاة.');
      }
      const remainder = available - quantity;
      const order: Order = {
        ...(listing.farmId ? { guided: true as const } : {}),
        id: issueId('DEMO-ORDER', new Set(base.orders.map(item => item.id))),
        offerId: offer.id, listingId: listing.id, crop: offer.crop, route: offer.route,
        quantity: fromMilli(quantity), price: offer.price, status: 'accepted', createdAt: stamp,
      };
      const offers: Offer[] = base.offers.map(item => {
        if (item.id === offer.id) return { ...item, ...(quantity < toMilli(offer.quantity) ? { acceptedQuantity: fromMilli(quantity) } : {}), status: 'accepted', decidedAt: stamp };
        if (item.listingId === listing.id && item.status === 'pending' && toMilli(item.quantity) > remainder) return { ...item, status: 'expired', decidedAt: stamp };
        return item;
      });
      return success({ ...base, listings: base.listings.map(item => item.id === listing.id ? { ...item, quantity: fromMilli(remainder) } : item), offers, orders: [...base.orders, order] });
    }
    case 'book': {
      const order = base.orders.find(item => item.id === action.orderId);
      if (!order) return failure(base, 'الطلب غير موجود.');
      if (order.status !== 'accepted') return failure(base, 'يمكن حجز شاحنة للطلب المقبول فقط قبل الشحن.');
      if (order.truckId) return failure(base, 'الطلب محجوز في شاحنة مسبقاً.');
      if (!base.trucks.some(item => item.id === action.truckId)) return failure(base, 'الشاحنة غير موجودة.');
      if (!Number.isFinite(order.quantity) || order.quantity <= 0 || toMilli(order.quantity) > toMilli(remainingCapacity(base, action.truckId))) {
        return failure(base, 'سعة الشاحنة المتبقية لا تكفي للطلب.');
      }
      return success(replaceOrder(base, order.id, { truckId: action.truckId }));
    }
    case 'prepare': {
      const order = base.orders.find(item => item.id === action.orderId);
      if (!order || order.status !== 'accepted' || order.preparedAt || !base.trucks.some(truck => truck.id === order.truckId))
        return failure(base, 'يُسجل تجهيز الشحنة مرة واحدة بعد حجز سعتها وقبل بدء النقل.');
      return success(replaceOrder(base, order.id, { preparedAt: stamp }));
    }
    case 'cancel': {
      const order = base.orders.find(item => item.id === action.orderId);
      if (!order || order.status !== 'accepted') return failure(base, 'يمكن إلغاء الطلب المقبول مرة واحدة قبل بدء النقل فقط.');
      const listing = base.listings.find(item => item.id === order.listingId);
      if (!listing || !validQuantity(order.quantity, MIN_OFFER_QUANTITY) || !Number.isFinite(listing.quantity) ||
          toMilli(listing.quantity) + toMilli(order.quantity) > toMilli(listing.originalQuantity)) {
        return failure(base, 'تعذر إعادة الكمية إلى المخزون بسبب عدم تطابق البيانات.');
      }
      // تعود الكمية إلى الإدراج في مرحلته الحالية؛ إن انتهت نافذة البيع فهي الآن في التبرع أو التحويل الحيوي.
      return success({
        ...replaceOrder(base, order.id, { status: 'cancelled', closedAt: stamp }),
        listings: base.listings.map(item => item.id === listing.id ? { ...item, quantity: fromMilli(toMilli(item.quantity) + toMilli(order.quantity)) } : item),
      });
    }
    case 'recordReceipt': {
      const order = base.orders.find(item => item.id === action.orderId);
      if (!order || order.status !== 'delivered' || order.receipt)
        return failure(base, 'يُسجل الاستلام مرة واحدة بعد الوصول.');
      if (!validReceiptInput(action.input, order.quantity))
        return failure(base, 'راجع الكمية المقاسة والمقبولة وسبب البلاغ. المطابقة الكاملة تتطلب تطابق الكميات.');
      const receipt = {
        outcome: action.input.outcome, observedQuantity: action.input.observedQuantity,
        acceptedQuantity: action.input.acceptedQuantity, note: action.input.note.trim(),
        mode: 'simulation' as const, recordedAt: stamp,
      };
      const carryingReceipt = replaceOrder(base, order.id, { receipt });
      const outcome = applyAction(carryingReceipt, receipt.outcome === 'match'
        ? { type: 'advance', orderId: order.id, event: 'confirm' }
        : { type: 'dispute', orderId: order.id, issue: receipt.note }, realNow);
      return outcome.result.ok ? outcome : failure(base, outcome.result.error);
    }
    case 'advance': {
      const order = base.orders.find(item => item.id === action.orderId);
      if (!order) return failure(base, 'الطلب غير موجود.');
      const truckOk = Boolean(order.truckId) && base.trucks.some(truck => truck.id === order.truckId);
      if (action.event === 'start') {
        if (order.status !== 'accepted' || !truckOk) return failure(base, 'يجب قبول الطلب وحجز شاحنة قبل الشحن.');
        if (order.guided && !order.preparedAt) return failure(base, 'سجّل تجهيز الشحنة قبل بدء النقل.');
        return success(replaceOrder(base, order.id, { status: 'in_transit', startedAt: stamp }));
      }
      if (action.event === 'arrive') {
        if (order.status !== 'in_transit' || !truckOk) return failure(base, 'لا يمكن تسجيل الوصول قبل بدء الشحن وحجز الشاحنة.');
        return success(replaceOrder(base, order.id, { status: 'delivered', deliveredAt: stamp }));
      }
      if (action.event === 'confirm') {
        if (order.guided && order.receipt?.outcome !== 'match') return failure(base, 'سجّل الاستلام والكمية الفعلية قبل المطابقة.');
        if (order.status !== 'delivered' || !truckOk) return failure(base, 'لا يمكن تأكيد المطابقة قبل تسجيل الوصول وحجز الشاحنة أو تكرارها.');
        if (base.ledger.some(entry => entry.orderId === order.id)) return failure(base, 'سبق تسجيل عمولة لهذا الطلب.');
        if (!validQuantity(order.quantity, MIN_OFFER_QUANTITY) || !validOfferPrice(order.route, order.price)) return failure(base, 'بيانات قيمة الطلب غير صالحة.');
        const closed = replaceOrder(base, order.id, { status: 'confirmed', closedAt: stamp });
        // التبرع والتحويل الحيوي تسليم دون مقابل: لا حركة مالية ولا عمولة حتى بقيمة صفر.
        if (isZeroPriceRoute(order.route)) return success(closed);
        const grossCents = Math.round(order.quantity * order.price * 100 + Number.EPSILON * Math.abs(order.quantity * order.price * 100));
        const commissionCents = Math.round(grossCents / 20); // 5٪ من الإجمالي بعد تقريبه للهللة.
        const entry = {
          id: issueId('DEMO-LEDGER', new Set(base.ledger.map(item => item.id))),
          orderId: order.id, gross: grossCents / 100, commission: commissionCents / 100,
          net: (grossCents - commissionCents) / 100, at: stamp,
        };
        return success({ ...closed, ledger: [...closed.ledger, entry] });
      }
      return failure(base, 'حدث الطلب غير صالح.');
    }
    case 'dispute': {
      const order = base.orders.find(item => item.id === action.orderId);
      if (!order) return failure(base, 'الطلب غير موجود.');
      if (order.status !== 'delivered') return failure(base, 'بلاغ عدم المطابقة يُسجَّل بعد الوصول وقبل تأكيد المطابقة فقط.');
      if (order.guided && order.receipt?.outcome !== 'dispute') return failure(base, 'سجّل وزن الاستلام والكمية المرفوضة مع البلاغ.');
      const issue = typeof action.issue === 'string' ? action.issue.trim() : '';
      if (issue.length < 3 || issue.length > 300) return failure(base, 'اكتب وصفاً لعدم المطابقة من 3 إلى 300 حرف.');
      // لا يُنشأ قيد مالي؛ حل النزاع يتم خارج النموذج.
      return success(replaceOrder(base, order.id, { status: 'disputed', closedAt: stamp, issue }));
    }
    default:
      return failure(base, 'الإجراء غير معروف في المحاكاة.');
  }
}
