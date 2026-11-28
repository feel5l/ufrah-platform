import { applyAction, EMPTY_CHECKLIST, initialState } from './demo-logic.ts';
import { evaluateCascade } from './cascade-engine.ts';
import { calculateEconomics } from './economics.ts';
import type { CostInput, PassportData } from './competition-types';
import type { ListingInput } from './demo-types';

export interface SimulationInput { listing: ListingInput; passport: PassportData; costs: CostInput; advanceHours: number; }
export function simulationExampleAt(at: Date): ListingInput {
  if (!Number.isFinite(at.getTime())) throw new Error('اختر ساعة محاكاة صالحة أولًا.');
  const harvest = new Date(at.getTime() + 2 * 3_600_000).toISOString(); // at - 1h, expressed in Riyadh UTC+3
  const today = new Date(at.getTime() + 3 * 3_600_000).toISOString().slice(0, 10);
  return { crop: 'طماطم', checklist: { ...EMPTY_CHECKLIST }, quantity: 4, price: 1200,
    region: 'منطقة سيناريو', harvestDate: harvest.slice(0, 10), harvestTime: harvest.slice(11, 16), storage: 'ambient', pickupDate: today };
}
export function simulateScenario(input: SimulationInput, at: Date) {
  if (!Number.isFinite(at.getTime()) || !Number.isFinite(input.advanceHours) || input.advanceHours < 0 || input.advanceHours > 24 * 365) throw new Error('أفق المحاكاة غير صالح.');
  const empty = { ...initialState(at), listings: [], offers: [], orders: [], ledger: [] };
  const published = applyAction(empty, { type: 'publish', input: structuredClone(input.listing) }, at);
  if (!published.result.ok) throw new Error(published.result.error);
  const listing = { ...published.state.listings[0], passport: structuredClone(input.passport) };
  const future = new Date(at.getTime() + input.advanceHours * 3_600_000);
  const current = evaluateCascade(listing, at);
  const decision = evaluateCascade(listing, future);
  const plan = listing.history;
  const economics = decision.route ? calculateEconomics(listing.quantity,
    decision.route === 'تصنيع غذائي' ? listing.price : input.listing.price, input.costs,
    decision.route !== 'خيري' && decision.route !== 'تحويل حيوي') : null;
  return { mode: 'simulation' as const, at: at.toISOString(), future: future.toISOString(), input: structuredClone(input), current, decision, economics, plan,
    limitation: 'تمثيل رقمي مبسط قائم على قواعد معلنة، وليس منحنى تدهور أو نموذج تنبؤ معتمدًا. لا يغيّر مخزونك أو طلباتك أو محفظتك.' };
}

export interface FieldRecord {
  id: string; batchId: string; crop: string; maturity: string; storage: string;
  originalKg: number | null; receivedKg: number | null; usedKg: number | null; rejectedKg: number | null;
  harvestAt: string; acceptedAt: string; deliveredAt: string;
  expectedWithoutWufrah: string; actualUse: string; rejectionReason: string;
  costsSar: number | null; evidenceReference: string; mode: 'field';
}
export const EMPTY_FIELD_RECORD: FieldRecord = {
  id: '', batchId: '', crop: '', maturity: '', storage: '', originalKg: null, receivedKg: null, usedKg: null, rejectedKg: null,
  harvestAt: '', acceptedAt: '', deliveredAt: '', expectedWithoutWufrah: '', actualUse: '', rejectionReason: '', costsSar: null, evidenceReference: '', mode: 'field',
};
export function fieldRecordErrors(r: FieldRecord): string[] {
  const errors: string[] = [];
  if (!r || typeof r !== 'object') return ['سجل غير صالح'];
  if (r.mode !== 'field') errors.push('السجل الميداني لا يقبل بيانات محاكاة');
  for (const key of ['id','batchId','crop','maturity','storage','expectedWithoutWufrah','actualUse','evidenceReference'] as const)
    if (typeof r[key] !== 'string' || !r[key].trim() || r[key].length > 2000) errors.push(`حقل مطلوب أو غير صالح: ${key}`);
  const weights = [r.originalKg, r.receivedKg, r.usedKg, r.rejectedKg];
  if (weights.some(n => typeof n !== 'number' || !Number.isFinite(n) || n < 0) || !r.originalKg) errors.push('الأوزان الأربعة مطلوبة وبالكيلوجرام، والوزن الأصلي موجب');
  if ((r.receivedKg ?? 0) > (r.originalKg ?? 0) || (r.usedKg ?? 0) + (r.rejectedKg ?? 0) > (r.receivedKg ?? 0)) errors.push('الأوزان لا تتسق؛ الاستخدام والرفض لا يتجاوزان الاستلام');
  const stamps = [r.harvestAt, r.acceptedAt, r.deliveredAt].map(Date.parse);
  if (stamps.some(n => !Number.isFinite(n)) || stamps[0] > stamps[1] || stamps[1] > stamps[2]) errors.push('أوقات القطف والقبول والتسليم مطلوبة ومتسلسلة');
  if (r.costsSar === null || !Number.isFinite(r.costsSar) || r.costsSar < 0) errors.push('التكلفة الفعلية مطلوبة، والصفر إقرار صريح');
  if ((r.rejectedKg ?? 0) > 0 && !r.rejectionReason?.trim()) errors.push('سبب الرفض مطلوب');
  return errors;
}
