import { useState } from 'react';
import { useDemo } from '@/lib/demo-context';
import { makeBackup, MAX_BACKUP_BYTES, parseBackup } from '@/lib/backup';

export function downloadText(name: string, text: string, mime = 'application/json;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const anchor = document.createElement('a');
  anchor.href = url; anchor.download = name; anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function DataSafety() {
  const state = useDemo();
  const [pending, setPending] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [message, setMessage] = useState('');
  return <section className="panel" style={{ padding: 24 }} aria-labelledby="data-safety-title">
    <h1 id="data-safety-title">حماية البيانات والاستعادة</h1>
    <p>بيانات هذه النسخة محلية في هذا المتصفح فقط. لا حسابات مستخدمين أو أمان متعدد المستخدمين. استخدم نافذة تشغيل واحدة.</p>
    <p>صدّر نسخة JSON قبل التجربة. تُفحص النسخة والإصدار والمخزون وترابط الطلبات قبل الاستعادة، وتُحفظ البايتات السابقة محليًا قبل الاستبدال. الملفات المصدّرة قد تحتوي نصوصك المدخلة؛ احفظها في مكان خاص.</p>
    {state.storageWarning && <p role="alert">{state.storageWarning}</p>}
    <div className="hero-actions">
      <button className="btn primary" onClick={() => { try { downloadText('wufrah-backup.json', JSON.stringify(makeBackup(state), null, 2)); setMessage('صُدّرت نسخة JSON قابلة للاستعادة.'); } catch (e) { setMessage(String(e)); } }}>تصدير نسخة احتياطية</button>
      <button className="btn outline" onClick={() => { const raw = state.exportRaw(); if (raw !== null) downloadText('wufrah-original-raw.txt', raw, 'text/plain;charset=utf-8'); else setMessage('لا توجد بيانات محفوظة على هذا المتصفح.'); }}>تنزيل البيانات الأصلية كما هي</button>
    </div>
    <label style={{ display: 'block', marginTop: 20 }}>اختيار نسخة للاستعادة
      <input type="file" accept=".json,application/json" data-testid="backup-file" onChange={async e => {
        setPending(''); setConfirmed(false);
        const file = e.target.files?.[0]; if (!file) return;
        if (file.size > MAX_BACKUP_BYTES) { setMessage('الحد الأقصى 5 ميجابايت.'); return; }
        try { const raw = await file.text(); const backup = parseBackup(raw); setPending(raw); setMessage(`نسخة متسقة: ${backup.state.listings.length} إدراج، ${backup.state.orders.length} طلب. تاريخ التصدير: ${backup.exportedAt}. لم تُستعد بعد.`); }
        catch (error) { setMessage(error instanceof Error ? error.message : 'ملف غير صالح.'); }
      }} />
    </label>
    {pending && <div style={{ marginTop: 16 }}>
      <label><input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} /> أفهم أن الاستعادة تستبدل الحالة الحالية بعد حفظ نسخة سابقة منها، وأوافق.</label>
      <button className="btn primary" disabled={!confirmed} onClick={() => { const result = state.restore(pending, confirmed); setMessage(result.ok ? 'تمت الاستعادة بنجاح مع الاحتفاظ بالبيانات السابقة محليًا.' : result.error); if (result.ok) { setPending(''); setConfirmed(false); } }}>تأكيد الاستعادة</button>
    </div>}
    <p role="status" data-testid="backup-status">{message}</p>
    <p>النسخ المحلية السابقة تحمل بادئة مفتاح التخزين متبوعة بـ before-restore. لا تُحذف تلقائيًا؛ تعذر حفظ النسخة السابقة يمنع الاستبدال.</p>
  </section>;
}
