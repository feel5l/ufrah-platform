import { cascadePlan, CROP_CONFIG, hoursLeft, listingPlan } from './demo-logic.ts';
import type { Decision, PassportData } from './competition-types';
import type { Listing } from './demo-types';

export function referenceCascade(crop: Listing['crop'], quality: Listing['quality'], price: number, at: string, storage: Listing['storage'], maturity = 'unknown') {
  if (quality === 'تالف / مخلفات حصاد') throw new Error('عزل وإيقاف للتحقق المتخصص. لا توجيه تلقائي للغذاء أو العلف أو التحويل الحيوي من الاشتباه وحده.');
  if (crop === 'تمور' && maturity !== 'tamr') throw new Error('يتطلب الخلال والرطب وغير محدد النضج تحققًا متخصصًا؛ لا تعمم مدد التمر.');
  return cascadePlan(crop, quality, price, at, storage);
}

export const EMPTY_PASSPORT: PassportData = {
  maturity: 'unknown', temperatureC: null, temperatureSource: 'unknown', storageEvidence: '',
  transportHours: null, recipientEligible: false, recipientEvidence: '', bioFacilityAccepted: false,
  source: '', evidence: '', mode: 'simulation', checkedAt: '',
};

export function validPassport(value: unknown): value is PassportData {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const p = value as PassportData;
  return (p.storageChanged === undefined || typeof p.storageChanged === 'boolean') &&
    ['unknown', 'crop-appropriate', 'khalal', 'rutab', 'tamr'].includes(p.maturity) &&
    ['measured', 'declared', 'assumed', 'unknown'].includes(p.temperatureSource) &&
    (p.temperatureC === null || (Number.isFinite(p.temperatureC) && p.temperatureC >= -50 && p.temperatureC <= 80)) &&
    (p.transportHours === null || (Number.isFinite(p.transportHours) && p.transportHours >= 0 && p.transportHours <= 720)) &&
    typeof p.recipientEligible === 'boolean' && typeof p.bioFacilityAccepted === 'boolean' &&
    ['source', 'storageEvidence', 'recipientEvidence', 'evidence', 'checkedAt'].every(key => typeof p[key as keyof PassportData] === 'string' && String(p[key as keyof PassportData]).length <= 2000) &&
    ['simulation', 'field'].includes(p.mode) && Number.isFinite(Date.parse(p.checkedAt));
}

/** Precautionary workflow, not a food-safety certificate or a deterioration model. */
export function evaluateCascade(listing: Listing, now: Date, passport: PassportData | undefined = listing.passport): Decision {
  const missing: string[] = [], reasons: string[] = [];
  const warnings = ['قواعد احترازية للفرز والتنسيق، وليست شهادة سلامة غذائية.', 'القياس أو الإقرار يحتاج تحققًا بشريًا؛ لا إثبات سلامة من الصور.', 'نصوص الإسناد ودرجات يقينها موروثة وتحتاج مراجعة متخصصة؛ لم نتحقق من المصادر خارجيًا.'];
  const reference = `${CROP_CONFIG[listing.crop].windowEvidence} ${CROP_CONFIG[listing.crop].priceEvidence}`;
  const steps = listingPlan(listing);
  const step = [...steps].reverse().find(s => Date.parse(s.from) <= now.getTime());
  const remainingHours = step?.until ? Math.max(0, (Date.parse(step.until) - now.getTime()) / 3_600_000) : null;
  const done = (status: Decision['status'], route: Decision['route']): Decision =>
    ({ status, route, missing, reasons, warnings, reference, remainingHours, completeness: missing.length ? `تنقص ${missing.length} بيانات مطلوبة` : 'اكتملت الحقول المطلوبة، وليس اعتمادًا للسلامة' });
  if (!Number.isFinite(now.getTime()) || !step) {
    reasons.push('الوقت أو خطة المحصول غير صالحين.'); return done('review', null);
  }
  if (listing.checklist.mold || listing.checklist.insects || listing.quality === 'تالف / مخلفات حصاد') {
    reasons.push('اشتباه تلف أو إصابة: إيقاف وعزل للتحقق المتخصص؛ لا توجيه بشري أو علف تلقائي.');
    return done('quarantine', null);
  }
  if (!passport || !validPassport(passport)) {
    missing.push('جواز الدفعة والفحص التكميلي');
    reasons.push('السجلات القديمة محفوظة كما هي، لكنها تتطلب استكمال بيانات التحقق.');
    return done('review', null);
  }
  if (Date.parse(passport.checkedAt) > now.getTime()) missing.push('وقت فحص غير مستقبلي');
  if (Date.parse(passport.checkedAt) < Date.parse(listing.harvestAt)) missing.push('فحص بعد القطف');
  if (passport.storageChanged) missing.push('تغيرت ظروف الحفظ؛ يلزم فحص محدث والتحقق المتخصص قبل المتابعة');
  if (passport.maturity === 'unknown') missing.push('مرحلة النضج');
  if (listing.crop === 'تمور' && passport.maturity !== 'tamr') {
    reasons.push('الخلال والرطب ليسا تمرًا جافًا؛ لا توجد نوافذ معتمدة لهما في هذا النموذج.');
    return done('review', null);
  }
  if (listing.crop !== 'تمور' && passport.maturity !== 'crop-appropriate') missing.push('مرحلة نضج مناسبة للمحصول');
  if (passport.temperatureC === null || passport.temperatureSource === 'unknown' || passport.temperatureSource === 'assumed') missing.push('حرارة بمصدر قياس أو إقرار صريح');
  if (!passport.source.trim()) missing.push('مصدر الدفعة');
  if (passport.transportHours === null) missing.push('وقت النقل المتوقع');
  if (!passport.recipientEligible || !passport.recipientEvidence.trim()) missing.push('أهلية جهة الاستلام ومرجعها');
  if (listing.storage === 'cold' && !passport.storageEvidence.trim()) missing.push('توثيق الحفظ المبرد المستمر');
  if (passport.mode === 'field' && !passport.evidence.trim()) missing.push('مرجع إثبات ميداني');
  if (passport.temperatureSource === 'declared') warnings.push('درجة الحرارة إقرار وليست قراءة جهاز متحققًا منها.');
  // These are contexts cited by the inherited tomato rules, not approved safety limits.
  // Values outside them need specialist review rather than extrapolating the time window.
  if (listing.crop === 'طماطم' && passport.temperatureC !== null) {
    const [low, high] = listing.storage === 'cold' ? [7, 10] : [18, 26];
    if (passport.temperatureC < low || passport.temperatureC > high) missing.push(`تحقق متخصص: الحرارة خارج سياق إسناد نافذة الطماطم (${low}–${high}°م)، وليس حد صلاحية معتمدًا`);
  }
  if (listing.crop !== 'طماطم' && !passport.storageEvidence.trim()) missing.push('مرجع مختص لملاءمة الحرارة والحفظ للمحصول؛ لا نستنتجها من الرقم وحده');
  if (missing.length) { reasons.push('البيانات غير مكتملة؛ الأولوية للتحقق قبل المطابقة أو الشحن.'); return done('review', null); }
  const eta = now.getTime() + (passport.transportHours ?? 0) * 3_600_000;
  if (remainingHours !== null && (passport.transportHours ?? 0) >= remainingHours) {
    reasons.push('الوصول المتوقع يتجاوز نافذة المسار الحالي؛ أعد التنسيق والتقييم قبل القبول.'); return done('review', null);
  }
  const humanEnd = steps.find(s => s.stage === 'donation')?.until;
  if (humanEnd && step.stage !== 'bio' && eta >= Date.parse(humanEnd)) {
    reasons.push('الوصول المتوقع يتجاوز نهاية نافذة الاستخدام البشري الافتراضية.'); return done('review', null);
  }
  if (step.stage === 'bio' && !passport.bioFacilityAccepted) {
    missing.push('قبول منشأة تحويل حيوي مناسبة');
    reasons.push('التحويل الحيوي مشروط بقبول المنشأة؛ لا ترخيص علف تلقائي.'); return done('review', null);
  }
  reasons.push(`المسار ${step.route} وفق وقت القطف والحفظ ونافذة المحصول، مع أولوية التحقق الاحترازي.`);
  warnings.push(`الوقت المتبقي المعروض تقدير تنسيقي؛ آخر فحص: ${passport.checkedAt}.`);
  return done('eligible', step.route);
}
