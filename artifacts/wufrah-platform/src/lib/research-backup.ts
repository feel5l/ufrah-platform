import { fieldRecordErrors, type FieldRecord } from './research-tools.ts';
export interface Contribution { id: string; date: string; work: string; kind: 'student' | 'ai'; reference: string; }
export const FIELD_KEY = 'wufrah-field-records-v1';
export const CONTRIB_KEY = 'wufrah-contributions-v1';
export function validContribution(c: unknown): c is Contribution {
  if (!c || typeof c !== 'object' || Array.isArray(c)) return false;
  const v = c as Contribution;
  return ['id', 'date', 'work', 'reference'].every(k => typeof v[k as keyof Contribution] === 'string' && String(v[k as keyof Contribution]).trim().length > 0 && String(v[k as keyof Contribution]).length <= 2000) &&
    Number.isFinite(Date.parse(v.date)) && ['student', 'ai'].includes(v.kind);
}
export type ResearchBackup = { product: 'WUFRAH'; schema: 1; kind: 'field' | 'contributions'; records: FieldRecord[] | Contribution[]; };
export function parseResearchBackup(raw: string): ResearchBackup {
  if (new TextEncoder().encode(raw).length > 5 * 1024 * 1024) throw new Error('الحد الأقصى 5 ميجابايت.');
  let b: ResearchBackup;
  try { b = JSON.parse(raw); } catch { throw new Error('JSON غير صالح.'); }
  try {
    if (b?.product !== 'WUFRAH' || b.schema !== 1 || !['field','contributions'].includes(b.kind) || !Array.isArray(b.records) ||
      !b.records.every(r => b.kind === 'field' ? fieldRecordErrors(r as FieldRecord).length === 0 : validContribution(r)) ||
      new Set(b.records.map(r => r.id)).size !== b.records.length) throw new Error();
  } catch { throw new Error('نسخة بحثية غير متوافقة أو سجلات تالفة أو معرفات متكررة.'); }
  return b;
}
