import type { ReceiptInput } from './demo-types';

function receiptWeight(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 200 &&
    Math.abs(value * 1000 - Math.round(value * 1000)) < 1e-7;
}

export function validReceiptInput(value: unknown, orderedQuantity: number): value is ReceiptInput {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const { outcome, observedQuantity, acceptedQuantity, note } = value as ReceiptInput;
  if (!receiptWeight(observedQuantity) || !receiptWeight(acceptedQuantity) ||
      acceptedQuantity > observedQuantity || acceptedQuantity > orderedQuantity ||
      typeof note !== 'string' || note.trim().length > 300) return false;
  const full = observedQuantity === orderedQuantity && acceptedQuantity === orderedQuantity;
  return outcome === 'match' ? full : outcome === 'dispute' && !full && note.trim().length >= 3;
}
