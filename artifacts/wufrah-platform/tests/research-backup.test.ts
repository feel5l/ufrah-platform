import test from 'node:test';
import assert from 'node:assert/strict';
import { parseResearchBackup, validContribution } from '../src/lib/research-backup.ts';
test('نسخة مساهمات صالحة بإصدار محدد قابلة للاستعادة دون اختلاق أسماء', () => {
  const b = { product: 'WUFRAH', schema: 1, kind: 'contributions', records: [{ id: 'c1', date: '2026-11-27', kind: 'ai', work: 'سيناريو اختبار فقط', reference: 'سجل اختبار' }] };
  assert.deepEqual(parseResearchBackup(JSON.stringify(b)), b);
  assert.throws(() => parseResearchBackup(JSON.stringify({ ...b, records: [...b.records, ...b.records] })));
  assert.throws(() => parseResearchBackup(JSON.stringify({ ...b, schema: 2 })));
  assert.equal(validContribution({}), false);
});
test('نسخة الميدان لا تقبل بيانات ناقصة أو سجلات محاكاة', () => {
  assert.throws(() => parseResearchBackup('null'));
  assert.throws(() => parseResearchBackup(JSON.stringify({ product: 'WUFRAH', schema: 1, kind: 'field', records: [{ mode: 'simulation' }] })));
  assert.deepEqual(parseResearchBackup(JSON.stringify({ product: 'WUFRAH', schema: 1, kind: 'field', records: [] })).records, []);
});
