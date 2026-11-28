import { COST_KEYS, type CostInput } from './competition-types.ts';
export function settlementAmounts(quantity: number, price: number) {
  const rawCents = quantity * price * 100;
  const grossCents = Math.round(rawCents + Number.EPSILON * Math.abs(rawCents));
  const commissionCents = Math.round(grossCents / 20);
  return { grossCents, commissionCents };
}

export function validCosts(value: unknown): value is CostInput {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const c = value as CostInput;
  return COST_KEYS.every(k => c[k] === null || (Number.isFinite(c[k]) && c[k]! >= 0 && c[k]! <= 1e9 && Math.abs(c[k]! * 100 - Math.round(c[k]! * 100)) < 0.00001)) &&
    ['entered', 'reference', 'field'].includes(c.source) && typeof c.reference === 'string' && c.reference.length <= 2000 &&
    (c.source !== 'field' || c.reference.trim().length > 0);
}
export function calculateEconomics(quantity: number, price: number, costs: CostInput, commercial = true) {
  if (!Number.isFinite(quantity) || quantity <= 0 || quantity > 200 || !Number.isFinite(price) || price < 0 || price > 1e9 || !validCosts(costs)) throw new Error('مدخلات الاقتصاد غير صالحة.');
  const { grossCents, commissionCents } = settlementAmounts(quantity, commercial ? price : 0);
  const complete = COST_KEYS.every(k => costs[k] !== null);
  const costCents = COST_KEYS.reduce((sum, k) => sum + Math.round((costs[k] ?? 0) * 100), 0);
  const net = complete ? (grossCents - commissionCents - costCents) / 100 : null;
  return { gross: grossCents / 100, commission: commissionCents / 100, knownCosts: costCents / 100, complete, net,
    netPerTon: net === null ? null : net / quantity,
    breakEvenPerTon: complete && commercial ? Math.ceil((costCents / 100) / (0.95 * quantity) * 100) / 100 : null };
}
