import { useState } from 'react';
import { CONTRIB_KEY, FIELD_KEY, parseResearchBackup, type ResearchBackup } from '@/lib/research-backup';
export default function ResearchRecovery() {
  const [pending, setPending] = useState<ResearchBackup | null>(null);
  const [approved, setApproved] = useState(false);
  const [message, setMessage] = useState('');
  const [original, setOriginal] = useState<string | null>(null);
  return <details className="panel"><summary>استيراد واستعادة سجلات الميدان أو المساهمات</summary>
    <p>استيراد نسخة واحدة يفحص السجلات والإصدار والمعرفات. لا يغير معاملات التشغيل. يتطلب موافقة قبل استبدال السجل المعني، مع حفظ البايتات السابقة محليًا.</p>
    <input aria-label="نسخة بحثية للاستيراد" type="file" accept=".json" onChange={async e => {
      setPending(null); setApproved(false);
      const file = e.target.files?.[0]; if (!file) return;
      if (file.size > 5 * 1024 * 1024) { setMessage('الحد الأقصى 5 ميجابايت.'); return; }
      try { const b = parseResearchBackup(await file.text()); setOriginal(localStorage.getItem(b.kind === 'field' ? FIELD_KEY : CONTRIB_KEY)); setPending(b); setMessage(`نسخة ${b.kind === 'field' ? 'ميدان' : 'مساهمات'} متسقة: ${b.records.length} سجل. لم تستعد بعد.`); }
      catch (error) { setMessage(error instanceof Error ? error.message : 'تعذر قراءة النسخة.'); }
    }}/>
    {pending && <><label><input type="checkbox" checked={approved} onChange={e => setApproved(e.target.checked)}/> أوافق على استبدال هذا السجل بعد حفظ النسخة السابقة.</label>
      <button className="btn primary" disabled={!approved} onClick={() => {
        try {
          const key = pending.kind === 'field' ? FIELD_KEY : CONTRIB_KEY;
          if (localStorage.getItem(key) !== original) throw new Error('تغير السجل في نافذة أخرى؛ أعد اختيار الملف بعد مراجعة الحالة.');
          if (original !== null) localStorage.setItem(`${key}.before-restore.${Date.now()}.${crypto.randomUUID()}`, original);
          localStorage.setItem(key, JSON.stringify(pending.records));
          window.location.reload();
        } catch (error) { setMessage(error instanceof Error ? error.message : 'تعذر الحفظ ولم يتم حذف الأصل.'); }
      }}>تأكيد استعادة السجل البحثي</button></>}
    <p role="status">{message}</p>
  </details>;
}
