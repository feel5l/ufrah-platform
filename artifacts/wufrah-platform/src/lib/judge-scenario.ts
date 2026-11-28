import { EMPTY_CHECKLIST, initialState, riyadhParts } from './demo-logic.ts';
import { EMPTY_PASSPORT } from './cascade-engine.ts';
import { EMPTY_COSTS } from './competition-types.ts';
import { safeApplyAction } from './safe-actions.ts';
import type { DemoAction } from './demo-types';

export const JUDGE_NOW = '2026-11-27T09:00:00.000Z';
export const JUDGE_STEPS = [
  { title: 'المشكلة والفرضية', seconds: 30, text: 'قد يفقد الفائض قيمته مع تأخر التنسيق. نختبر هل يحسن التنسيق المفسّر زمن المطابقة والعائد والاستفادة الفعلية. لا نتائج ميدانية مثبتة بعد.' },
  { title: 'جواز دفعة الطماطم', seconds: 35, text: '٧ أطنان في سيناريو ثابت. الجواز يربط القطف والحفظ والفحص ومصدر البيانات بتاريخ الدفعة. هذه مدخلات اختبار معلنة وليست قياسات مزرعة أو إثبات صلاحية.' },
  { title: 'مطابقة وقبول ٤ أطنان', seconds: 40, text: 'قُبلت ٤ أطنان من عرض ٥ ضمن المخزون والسعة. يتبقى ٣ أطنان، وتنتهي العروض المنافسة التي تتجاوز الباقي. لا مال قبل المطابقة النهائية.' },
  { title: 'حجز وتحميل مع إعادة التقييم', seconds: 35, text: 'حُجز النقل وسُجل تجهيز الشحنة ثم أُعيد التحقق عند التحميل. تغير المسار أو نقص البيانات يوقف الطلب للمراجعة، ولا يخصم المخزون مرة أخرى.' },
  { title: 'وصول ومطابقة الاستلام', seconds: 40, text: 'أُعيد التحقق عند الوصول ثم التأكيد. أُنشئ قيد افتراضي واحد فقط. في التطبيق يمكن تسجيل عدم مطابقة بدل التأكيد، دون تسوية مالية.' },
  { title: 'الشلال الزمني للباقي', seconds: 40, text: 'تقدمت ساعة السيناريو ٢٤ ساعة: انتقلت الأطنان الثلاثة المتبقية إلى نافذة تنسيق التبرع. هذا ليس تصريح سلامة أو إثبات قبول خيرية.' },
  { title: 'ما بعد النافذة البشرية', seconds: 35, text: 'بعد ٢٤ ساعة أخرى، يصبح مسار الباقي مرشحًا للتحويل الحيوي المشروط. قبول المنشأة غير مسجل؛ لذلك يحتاج مراجعة، ولا يتحول إلى علف تلقائيًا.' },
  { title: 'الجدوى والتوأم المبسط', seconds: 35, text: 'الحساب بالهللات، مع فصل العمولة عن النقل والفرز والتعبئة. يقارن المختبر ماذا لو تغير الوقت والحفظ والسعر، بقواعد معلنة لا بتنبؤ علمي معتمد.' },
  { title: 'الأثر وحدود الإثبات', seconds: 35, text: '٤ أطنان مؤكدة الاستلام في المحاكاة، وليست ٤ أطنان هدر متجنب. لا معاملات بيئية أو نتائج ميدانية مختلقة. إثبات الأثر يتطلب مصيرًا مرجعيًا واستخدامًا فعليًا موثقًا.' },
  { title: 'الأدلة والأسئلة والخطوة التالية', seconds: 35, text: 'النسخة محلية دون مصادقة أو دفع أو رؤية حاسوبية معتمدة. الخطوة التالية تجربة ميدانية محدودة بإشراف مختص وموافقة الجهات ومراجعة شروط المسابقة الرسمية عند توفرها.' },
] as const;

/** Replays from an immutable fixture, never reads/writes user storage or the wall clock. */
export function judgeSnapshot(step: number) {
  if (!Number.isInteger(step) || step < 0 || step >= JUDGE_STEPS.length) throw new Error('خطوة تحكيم غير صالحة.');
  const now = new Date(JUDGE_NOW);
  let state: ReturnType<typeof initialState> = { ...initialState(now), listings: [], offers: [] };
  const run = (action: DemoAction) => {
    const r = safeApplyAction(state, action, now);
    if (!r.result.ok) throw new Error(`فشل السيناريو: ${r.result.error}`);
    state = r.state;
  };
  run({ type: 'saveFarmProfile', name: 'مزرعة التحكيم الافتراضية', region: 'القصيم' });
  const harvest = riyadhParts(new Date(now.getTime() - 3_600_000));
  run({ type: 'publish', input: {
    crop: 'طماطم', checklist: { ...EMPTY_CHECKLIST }, quantity: 7, price: 225,
    region: 'القصيم', harvestDate: harvest.date, harvestTime: harvest.time, storage: 'ambient',
    pickupDate: harvest.date, farmId: state.farmProfile!.id,
  } });
  const listingId = state.listings[0].id;
  if (step >= 1) {
    run({ type: 'passport', listingId, data: {
      ...EMPTY_PASSPORT, maturity: 'crop-appropriate', temperatureC: 22, temperatureSource: 'declared',
      transportHours: 1, source: 'سيناريو تحكيم ثابت تجريبي', recipientEligible: true,
      recipientEvidence: 'أهلية مفترضة للسيناريو فقط؛ لا جهة فعلية', checkedAt: JUDGE_NOW,
    } });
  }
  if (step >= 2) {
    run({ type: 'offer', listingId, quantity: 5, price: 225, kind: 'offer' });
    run({ type: 'offer', listingId, quantity: 5, price: 224, kind: 'offer' });
    run({ type: 'decide', offerId: state.offers[0].id, decision: 'accept', acceptQuantity: 4 });
  }
  const order = state.orders[0];
  if (step >= 3) {
    run({ type: 'book', orderId: order.id, truckId: state.trucks[0].id });
    run({ type: 'prepare', orderId: order.id });
    run({ type: 'advance', orderId: order.id, event: 'start' });
  }
  if (step >= 4) {
    run({ type: 'advance', orderId: order.id, event: 'arrive' });
    run({ type: 'recordReceipt', orderId: order.id, input: {
      outcome: 'match', observedQuantity: 4, acceptedQuantity: 4, note: '',
    } });
    run({ type: 'costs', orderId: order.id, data: { ...EMPTY_COSTS, transport: 100, sorting: 0, packaging: 0, cooling: 0, storage: 0, fees: 0, other: 0, reference: 'تكاليف مفترضة لشرح المعادلة، لا قياس ميداني' } });
  }
  if (step >= 5) run({ type: 'advanceClock', hours: 24 });
  if (step >= 6) run({ type: 'advanceClock', hours: 24 });
  return state;
}
