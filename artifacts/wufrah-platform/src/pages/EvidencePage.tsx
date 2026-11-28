import { useState, type FormEvent } from 'react';
import { Link } from 'wouter';
import { EVIDENCE, FIELD_METHODOLOGY } from '../lib/evidence';
import { EMPTY_FIELD_RECORD, fieldRecordErrors, type FieldRecord } from '../lib/research-tools';
import { Button, PageHeading, SectionTitle } from '../components/demo-ui';
import ResearchRecovery from '../components/research-recovery';
import { FIELD_KEY, CONTRIB_KEY, validContribution as validContrib, type Contribution } from '../lib/research-backup';
import '../competition.css';


function load<T>(key: string, ok: (v: unknown) => boolean): { items: T[]; warn: string; blocked: boolean } {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return { items: [], warn: '', blocked: false };
    const v: unknown = JSON.parse(raw);
    if (Array.isArray(v) && v.every(ok)) return { items: v as T[], warn: '', blocked: false };
  } catch { /* fallthrough */ }
  return { items: [], warn: 'البيانات المحفوظة تالفة أو غير صالحة. لم تُحذف، والحفظ معطل حتى لا تُستبدل.', blocked: true };
}
function store(key: string, items: unknown[], previous: unknown[]): string {
  try {
    const raw = localStorage.getItem(key);
    if (JSON.stringify(raw === null ? [] : JSON.parse(raw)) !== JSON.stringify(previous))
      return 'تغير السجل في نافذة أخرى. لم يُستبدل؛ أعد تحميل الصفحة وراجع البيانات.';
    localStorage.setItem(key, JSON.stringify(items)); return '';
  } catch { return 'تعذر الحفظ في التخزين المحلي؛ لم يُطبق التغيير.'; }
}
function download(name: string, data: unknown) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  const a = document.createElement('a'); a.href = url; a.download = name; a.click(); URL.revokeObjectURL(url);
}
const NUMS = ['originalKg', 'receivedKg', 'usedKg', 'rejectedKg', 'costsSar'] as const;
const LABELS: Record<Exclude<keyof FieldRecord, 'mode'>, string> = { id: 'معرف السجل', batchId: 'معرف الدفعة', crop: 'المحصول', maturity: 'النضج', storage: 'الحفظ', originalKg: 'الوزن الأصلي (كجم)', receivedKg: 'المستلم (كجم)', usedKg: 'المستخدم (كجم)', rejectedKg: 'المرفوض (كجم)', harvestAt: 'وقت القطف', acceptedAt: 'وقت القبول', deliveredAt: 'وقت التسليم', expectedWithoutWufrah: 'المصير المتوقع دون وفرة', actualUse: 'الاستخدام الفعلي', rejectionReason: 'سبب الرفض', costsSar: 'التكلفة الفعلية (ر.س)', evidenceReference: 'مرجع الإثبات' };
const TIMES = ['harvestAt', 'acceptedAt', 'deliveredAt'];

export default function EvidencePage() {
  const [field] = useState(() => load<FieldRecord>(FIELD_KEY, v => fieldRecordErrors(v as FieldRecord).length === 0));
  const [records, setRecords] = useState(field.items);
  const [contribInit] = useState(() => load<Contribution>(CONTRIB_KEY, validContrib));
  const [contribs, setContribs] = useState(contribInit.items);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<string[]>([]);
  const [c, setC] = useState({ date: '', work: '', kind: 'student' as Contribution['kind'], reference: '' });
  const [cMsg, setCMsg] = useState('');

  const addRecord = (e: FormEvent) => {
    e.preventDefault();
    const rec = { ...EMPTY_FIELD_RECORD } as FieldRecord;
    for (const k of Object.keys(LABELS) as (keyof typeof LABELS)[]) {
      const v = draft[k] ?? '';
      if ((NUMS as readonly string[]).includes(k)) (rec as unknown as Record<string, unknown>)[k] = v.trim() === '' ? null : Number(v);
      else (rec as unknown as Record<string, unknown>)[k] = TIMES.includes(k) && v ? new Date(v).toISOString() : v;
    }
    const errs = fieldRecordErrors(rec);
    if (records.some(r => r.id === rec.id)) errs.push('معرف السجل مستخدم');
    if (field.blocked) errs.push(field.warn);
    if (errs.length) { setErrors(errs); return; }
    const next = [...records, rec]; const fail = store(FIELD_KEY, next, records);
    if (fail) { setErrors([fail]); return; }
    setRecords(next); setDraft({}); setErrors([]);
  };
  const addContrib = (e: FormEvent) => {
    e.preventDefault();
    if (contribInit.blocked) { setCMsg(contribInit.warn); return; }
    if (!validContrib({ id: 'candidate', ...c })) { setCMsg('التاريخ ووصف العمل والمرجع مطلوبة وبقيم صالحة.'); return; }
    const next = [...contribs, { id: `ct-${Date.now()}`, ...c, work: c.work.trim(), reference: c.reference.trim() }];
    const fail = store(CONTRIB_KEY, next, contribs); if (fail) { setCMsg(fail); return; }
    setContribs(next); setC({ date: '', work: '', kind: 'student', reference: '' }); setCMsg('');
  };
  const removeContrib = (id: string) => {
    if (contribInit.blocked) { setCMsg(contribInit.warn); return; }
    if (!window.confirm('حذف هذه المساهمة من هذا المتصفح نهائيًا؟')) return;
    const next = contribs.filter(x => x.id !== id); const fail = store(CONTRIB_KEY, next, contribs); if (fail) setCMsg(fail); else setContribs(next); };

  return <div className="cp evidence-page">
    <PageHeading eyebrow="المنهجية والأدلة" title="ما نعرفه وما لم نتحقق منه"/>
    <section className="panel">
      <SectionTitle title="المشكلة والفرضية والأهداف"/>
      <ul>{FIELD_METHODOLOGY.map(m => <li key={m}>{m}</li>)}</ul>
      <h3>الابتكار</h3>
      <p style={{ fontSize: 12, lineHeight: 1.9 }}>شلال زمني احترازي يبدأ من وقت القطف لا النشر، ينقل الفائض من البيع إلى التبرع إلى التحويل الحيوي، مع جواز دفعة يُظهر النواقص بدل افتراضها.</p>
      <h3>المعادلات</h3>
      <ul><li>الإجمالي = الكمية × السعر</li><li>العمولة = 5% من الإجمالي (للمسارات التجارية فقط)</li><li>الصافي = الإجمالي − العمولة − مجموع التكاليف، ولا يُحسب إن نقصت أي تكلفة</li><li>سعر التعادل للطن = التكاليف ÷ (0.95 × الكمية)</li></ul>
      <h3>القيود</h3>
      <ul><li>القرار قواعد احترازية وليس شهادة سلامة غذائية.</li><li>البيانات محلية في هذا المتصفح، وليست سوقًا متصلًا.</li><li>لا هدر متجنب أو مياه أو انبعاثات دون خط أساس.</li></ul>
    </section>
    <section className="panel">
      <SectionTitle title="الفحص البصري" subtitle="نموذج رؤية حاسوبية غير متوفر."/>
      <p style={{ fontSize: 12, lineHeight: 1.9 }}>الفحص يدوي بقائمة العيوب الخماسية. لا يحلل التطبيق الصور ولا يستنتج منها الجودة أو السلامة. أي نموذج مستقبلي مشروط ببيانات موسومة ومراجعة مختص.</p>
    </section>
    <section className="panel">
      <SectionTitle title="المراجع" subtitle="جميعها قيد المراجعة؛ لم يُسجل تاريخ اطلاع."/>
      <div className="table-wrap"><table><thead><tr><th>المرجع</th><th>الغرض</th><th>الحالة</th></tr></thead><tbody>
        {EVIDENCE.map(e => <tr key={e.id}><td><a href={e.url} target="_blank" rel="noreferrer" className="text-link" data-testid={`link-ref-${e.id}`}>{e.title}</a></td><td style={{ whiteSpace: 'normal' }}>{e.purpose}</td><td style={{ whiteSpace: 'normal' }}>{e.status}</td></tr>)}
      </tbody></table></div>
    </section>
    <section className="panel">
      <SectionTitle title="سجلات ميدانية حقيقية" subtitle="أدخل فقط ما جُمع فعلًا. تُحفظ محليًا، وهي إقرار وليست تحققًا مستقلًا." action={<div className="cp-links">
        <Button variant="outline" testId="button-export-template" onClick={() => download('wufrah-field-template.json', { mode: 'field', template: EMPTY_FIELD_RECORD, units: 'kg, SAR, ISO time' })}>قالب فارغ</Button>
        <Button variant="outline" testId="button-export-records" disabled={!records.length} onClick={() => download('wufrah-field-records.json', { product: 'WUFRAH', schema: 1, kind: 'field', records })}>تصدير السجلات</Button></div>}/>
      {field.warn && <div className="cp-msg err" role="alert">{field.warn}</div>}
      <form className="cp-form" onSubmit={addRecord}>
        {(Object.keys(LABELS) as (keyof typeof LABELS)[]).map(k => <label key={k} className={['expectedWithoutWufrah', 'actualUse', 'evidenceReference', 'rejectionReason'].includes(k) ? 'wide' : ''}>{LABELS[k]}
          <input data-testid={`input-field-${k}`} type={(NUMS as readonly string[]).includes(k) ? 'number' : TIMES.includes(k) ? 'datetime-local' : 'text'} min={0} step="any" value={draft[k] ?? ''} onChange={e => setDraft(d => ({ ...d, [k]: e.target.value }))}/></label>)}
        <div className="wide"><Button type="submit" testId="button-add-record">حفظ السجل</Button></div>
        {errors.length > 0 && <ul className="wide cp-msg err" role="alert">{errors.map(x => <li key={x}>{x}</li>)}</ul>}
      </form>
      {!records.length ? <p style={{ fontSize: 12 }}>لا سجلات ميدانية.</p> : <div className="table-wrap"><table><thead><tr><th>السجل</th><th>الدفعة</th><th>أصلي/مستلم/مستخدم/مرفوض</th><th>التكلفة</th><th>المرجع</th></tr></thead><tbody>
        {records.map(r => <tr key={r.id}><td>{r.id}</td><td>{r.batchId} — {r.crop}</td><td>{r.originalKg} / {r.receivedKg} / {r.usedKg} / {r.rejectedKg}</td><td>{r.costsSar} ر.س</td><td>{r.evidenceReference}</td></tr>)}
      </tbody></table></div>}
    </section>
    <section className="panel">
      <SectionTitle title="سجل المساهمات" subtitle="لا تُدخل أسماء أو بيانات شخصية؛ صف العمل ومرجعه فقط."/>
      {contribInit.warn && <div className="cp-msg err">{contribInit.warn}</div>}
      <form className="cp-form" onSubmit={addContrib}>
        <label>التاريخ<input type="date" required data-testid="input-contrib-date" value={c.date} onChange={e => setC({ ...c, date: e.target.value })}/></label>
        <label>النوع<select data-testid="input-contrib-kind" value={c.kind} onChange={e => setC({ ...c, kind: e.target.value as Contribution['kind'] })}><option value="student">عمل طالب</option><option value="ai">مساعدة AI</option></select></label>
        <label className="wide">وصف العمل<textarea required maxLength={1000} data-testid="input-contrib-work" value={c.work} onChange={e => setC({ ...c, work: e.target.value })}/></label>
        <label className="wide">المرجع<input required maxLength={500} data-testid="input-contrib-ref" value={c.reference} onChange={e => setC({ ...c, reference: e.target.value })}/></label>
        <div className="wide"><Button type="submit" testId="button-add-contrib">إضافة</Button></div>
        {cMsg && <div className="wide cp-msg err" role="alert">{cMsg}</div>}
      </form>
      {!contribs.length ? <p style={{ fontSize: 12 }}>السجل فارغ.</p> : <ul>{contribs.map(x => <li key={x.id}>{x.date} — {x.kind === 'ai' ? 'مساعدة AI' : 'طالب'} — {x.work} — {x.reference} <button type="button" className="text-link" style={{ minHeight: 44 }} onClick={() => removeContrib(x.id)} data-testid={`button-remove-contrib-${x.id}`}>حذف</button></li>)}</ul>}
    </section>
    <Button variant="outline" onClick={() => download('wufrah-contributions.json', { product: 'WUFRAH', schema: 1, kind: 'contributions', records: contribs })}>تصدير نسخة المساهمات</Button>
    <ResearchRecovery/>
    <div className="cp-links"><Link href="/research">التقرير البحثي</Link><Link href="/impact">الأثر</Link><Link href="/data-safety">سلامة البيانات</Link><Link href="/farm">المزرعة</Link></div>
  </div>;
}
