// Shared contract for Wufrah's local, illustrative prototype. Not a real transaction system.
import type { AuditEvent, CostInput, MatchCandidate, OrderReview, PassportData } from './competition-types';
export type Crop = 'طماطم' | 'تمور' | 'خيار' | 'بطاطس' | 'ورقيات';
export type Quality = 'درجة أولى ممتازة' | 'درجة ثانية تصنيعية' | 'تالف / مخلفات حصاد';
export type Destination = 'بيع مباشر طازج' | 'تصنيع غذائي' | 'خيري' | 'تحويل حيوي';
/** مراحل الشلال الزمني: بيع تجاري، ثم تبرع، ثم تحويل حيوي. */
export type Stage = 'sale' | 'donation' | 'bio';
/** ظروف الحفظ منذ القطف: cold = سلسلة تبريد مستمرة بالحرارة الموصى بها للمحصول؛ ambient = دون تبريد. */
export type Storage = 'cold' | 'ambient';

/** قائمة الفحص البصري الخماسية؛ true تعني أن العيب ظاهر في الشحنة. */
export interface Checklist {
  cracks: boolean;
  mold: boolean;
  softness: boolean;
  color: boolean;
  insects: boolean;
}

export interface ListingInput {
  farmId?: string;
  photo?: string;
  crop: Crop;
  checklist: Checklist;
  quantity: number;
  /** السعر الإرشادي للطن الطازج؛ تُشتق منه أسعار المسارات الأخرى. */
  price: number;
  region: string;
  harvestDate: string;
  /** وقت القطف بتوقيت الرياض HH:MM؛ تبدأ نوافذ الصلاحية منه لا من النشر. */
  harvestTime: string;
  storage: Storage;
  pickupDate: string;
}

/** سجل انتقال مسار الإدراج. العنصر الأول هو النشر نفسه. */
export interface RouteChange { route: Destination; stage: Stage; price: number; at: string; reason: string; }

export interface Listing {
  passport?: PassportData;
  farmId?: string;
  photo?: string;
  id: string;
  crop: Crop;
  quality: Quality;
  checklist: Checklist;
  farm: string;
  region: string;
  quantity: number;
  originalQuantity: number;
  basePrice: number;
  price: number;
  route: Destination;
  stage: Stage;
  harvestDate: string;
  harvestTime: string;
  /** لحظة القطف (ISO). بداية الشلال الزمني. */
  harvestAt: string;
  storage: Storage;
  pickupDate: string;
  createdAt: string;
  history: RouteChange[];
}
export interface Offer {
  acceptedQuantity?: number;
  origin?: Pick<MatchCandidate, 'id' | 'name' | 'source' | 'reference' | 'transportHours'>;
  id: string;
  listingId: string;
  crop: Crop;
  route: Destination;
  quantity: number;
  price: number;
  kind: 'offer' | 'purchase';
  status: 'pending' | 'accepted' | 'rejected' | 'expired';
  createdAt: string;
  decidedAt?: string;
}
export type OrderStatus = 'accepted' | 'in_transit' | 'delivered' | 'confirmed' | 'disputed' | 'cancelled';
export interface ReceiptInput {
  outcome: 'match' | 'dispute';
  observedQuantity: number;
  acceptedQuantity: number;
  note: string;
}
export interface Receipt extends ReceiptInput { recordedAt: string; mode: 'simulation'; }
export interface Order {
  receipt?: Receipt;
  guided?: true;
  preparedAt?: string;
  id: string;
  offerId: string;
  listingId: string;
  crop: Crop;
  route: Destination;
  quantity: number;
  price: number;
  status: OrderStatus;
  truckId?: string;
  createdAt: string;
  startedAt?: string;
  deliveredAt?: string;
  closedAt?: string;
  /** نص بلاغ عدم المطابقة عند الحالة disputed. */
  issue?: string;
}
export interface Truck { id: string; name: string; capacity: number; }
export interface LedgerEntry { id: string; orderId: string; gross: number; commission: number; net: number; at: string; }
export interface FarmProfile { id: string; name: string; region: string; }
export interface DemoState {
  farmProfile?: FarmProfile;
  costs?: Record<string, CostInput>;
  reviews?: Record<string, OrderReview>;
  audit?: AuditEvent[];
  version: 3;
  /** إزاحة الساعة التجريبية بالدقائق؛ تسمح بعرض الشلال الزمني دون انتظار فعلي. */
  clockOffsetMinutes: number;
  listings: Listing[];
  offers: Offer[];
  orders: Order[];
  trucks: Truck[];
  ledger: LedgerEntry[];
}
export type DemoAction =
  | { type: 'saveFarmProfile'; name: string; region: string }
  | { type: 'passport'; listingId: string; data: PassportData }
  | { type: 'costs'; orderId: string; data: CostInput }
  | { type: 'publish'; input: ListingInput }
  | { type: 'offer'; listingId: string; quantity: number; price: number; kind: 'offer' | 'purchase'; candidate?: MatchCandidate }
  | { type: 'decide'; offerId: string; decision: 'accept' | 'reject'; acceptQuantity?: number }
  | { type: 'prepare'; orderId: string }
  | { type: 'book'; orderId: string; truckId: string }
  | { type: 'cancel'; orderId: string }
  | { type: 'advance'; orderId: string; event: 'start' | 'arrive' | 'confirm' }
  | { type: 'recordReceipt'; orderId: string; input: ReceiptInput }
  | { type: 'dispute'; orderId: string; issue: string }
  | { type: 'advanceClock'; hours: number }
  | { type: 'reset' };
export type ActionResult = { ok: true; listingId?: string } | { ok: false; error: string };
export interface DemoContext extends DemoState {
  dispatch: (action: DemoAction) => ActionResult;
  /** الوقت التجريبي الحالي (الوقت الفعلي + الإزاحة). */
  now: Date;
}
