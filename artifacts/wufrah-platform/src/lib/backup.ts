import { isValidStoredState } from './demo-validation.ts';
import type { DemoState } from './demo-types';

export const MAX_BACKUP_BYTES = 5 * 1024 * 1024;
export interface Backup { product: 'WUFRAH'; schema: 1; exportedAt: string; mode: 'simulation'; state: DemoState; }
export function makeBackup(state: DemoState, now: Date = new Date()): Backup {
  if (!isValidStoredState(state) || !Number.isFinite(now.getTime())) throw new Error('لا يمكن تصدير حالة غير متسقة.');
  return { product: 'WUFRAH', schema: 1, exportedAt: now.toISOString(), mode: 'simulation', state };
}
export function parseBackup(raw: string): Backup {
  if (new TextEncoder().encode(raw).length > MAX_BACKUP_BYTES) throw new Error('الملف أكبر من الحد المسموح: 5 ميجابايت.');
  let data: unknown;
  try { data = JSON.parse(raw); } catch { throw new Error('ملف JSON غير صالح. لم تتغير البيانات.'); }
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('بنية النسخة غير صحيحة.');
  const value = data as Partial<Backup>;
  if (value.product !== 'WUFRAH' || value.schema !== 1 || value.mode !== 'simulation' ||
      typeof value.exportedAt !== 'string' || !Number.isFinite(Date.parse(value.exportedAt)) ||
      !isValidStoredState(value.state)) throw new Error('نسخة غير متوافقة أو بيانات غير مترابطة. لم تتغير البيانات.');
  return value as Backup;
}
