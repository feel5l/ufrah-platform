import { useState, type FormEvent } from 'react';
import { Link } from 'wouter';
import { simulateScenario, simulationExampleAt, type SimulationInput } from '../lib/research-tools';
import { CHECKLIST_ITEMS, CROPS } from '../lib/demo-logic';
import { COST_KEYS, EMPTY_COSTS, type DataSource, type Maturity } from '../lib/competition-types';
import { EMPTY_PASSPORT } from '../lib/cascade-engine';
import type { Crop, Storage } from '../lib/demo-types';
import { Button, PageHeading, SectionTitle } from '../components/demo-ui';
import '../competition.css';

type Result = ReturnType<typeof simulateScenario> & { label: string };
const STATUS = { eligible: 'مستوفٍ', review: 'مراجعة', quarantine: 'عزل' };
const localIso = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
const blank = { crop: CROPS[0] as Crop, quantity: '', price: '', region: '', harvestDate: '', harvestTime: '', storage: 'ambient' as Storage, pickupDate: '',
  checklist: { cracks: false, mold: false, softness: false, color: false, insects: false },
  maturity: 'unknown' as Maturity, temperatureC: '', temperatureSource: 'unknown' as DataSource, storageEvidence: '', transportHours: '',
  recipientEligible: false, recipientEvidence: '', bioFacilityAccepted: false, source: '', evidence: '',
  costs: Object.fromEntries(COST_KEYS.map(k => [k, ''])) as Record<typeof COST_KEYS[number], string>, costReference: '', advanceHours: '24', label: '' };

export default function SimulationLabPage() {
  const [at, setAt] = useState(() => localIso(new Date()));
  const [f, setF] = useState(blank);
  const [results, setResults] = useState<Result[]>([]);
  const [err, setErr] = useState('');
  const set = <K extends keyof typeof blank>(k: K, v: (typeof blank)[K]) => setF(x => ({ ...x, [k]: v }));
  const num = (s: string) => (s.trim() === '' ? null : Number(s));

  const example = () => {
    try {
      const sample = simulationExampleAt(new Date(at));
      setF({ ...blank, ...sample, quantity: String(sample.quantity), price: String(sample.price),
        maturity: 'crop-appropriate', temperatureC: '24', temperatureSource: 'declared', transportHours: '3', source: 'سيناريو تجريبي معلن', label: 'مثال تجريبي غير ميداني' });
      setErr('');
    } catch (error) { setErr(error instanceof Error ? error.message : 'تعذر تعبئة المثال.'); }
  };
  const run = (e: FormEvent) => {
    e.preventDefault(); setErr('');
    try {
    const input: SimulationInput = {
      listing: { crop: f.crop, checklist: f.checklist, quantity: Number(f.quantity), price: Number(f.price), region: f.region, harvestDate: f.harvestDate, harvestTime: f.harvestTime, storage: f.storage, pickupDate: f.pickupDate },
      passport: { ...EMPTY_PASSPORT, maturity: f.maturity, temperatureC: num(f.temperatureC), temperatureSource: f.temperatureSource, storageEvidence: f.storageEvidence, transportHours: num(f.transportHours), recipientEligible: f.recipientEligible, recipientEvidence: f.recipientEvidence, bioFacilityAccepted: f.bioFacilityAccepted, source: f.source, evidence: f.evidence, mode: 'simulation', checkedAt: new Date(at).toISOString() },
      costs: { ...EMPTY_COSTS, ...Object.fromEntries(COST_KEYS.map(k => [k, num(f.costs[k])])), reference: f.costReference },
      advanceHours: Number(f.advanceHours),
    };
    setResults(r => [...r, { ...simulateScenario(input, new Date(at)), label: f.label.trim() || `سيناريو ${r.length + 1}` }]);
    }
    catch (x) { setErr(x instanceof Error ? x.message : 'تعذرت المحاكاة'); }
  };
  const exportJson = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify({ mode: 'simulation', results }, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a'); a.href = url; a.download = 'wufrah-simulations.json'; a.click(); URL.revokeObjectURL(url);
  };

  return <div className="cp">
    <PageHeading eyebrow="مختبر مستقل" title="محاكاة سيناريو"><Button variant="outline" testId="button-example" onClick={example}>تعبئة مثال معلن</Button></PageHeading>
    <p className="cp-note">لا يغيّر هذا المختبر مخزونك أو طلباتك ولا يحفظ شيئًا؛ النتائج في ذاكرة الصفحة فقط. تمثيل رقمي مبسط بقواعد معلنة، وليس منحنى تدهور أو نموذج توقع. الأهلية غير مفترضة.</p>
    <form className="panel cp-form" onSubmit={run}>
      <label>ساعة المحاكاة الثابتة<input type="datetime-local" required data-testid="input-at" value={at} onChange={e => setAt(e.target.value)}/></label>
      <label>الأفق (ساعات)<input type="number" min={0} max={8760} required data-testid="input-horizon" value={f.advanceHours} onChange={e => set('advanceHours', e.target.value)}/></label>
      <label>المحصول<select data-testid="input-crop" value={f.crop} onChange={e => set('crop', e.target.value as Crop)}>{CROPS.map(c => <option key={c}>{c}</option>)}</select></label>
      <label>الوزن (طن)<input type="number" min={0} step="0.1" required data-testid="input-quantity" value={f.quantity} onChange={e => set('quantity', e.target.value)}/></label>
      <label>السعر (ر.س/طن)<input type="number" min={0} required data-testid="input-price" value={f.price} onChange={e => set('price', e.target.value)}/></label>
      <label>المنطقة<input required data-testid="input-region" value={f.region} onChange={e => set('region', e.target.value)}/></label>
      <label>تاريخ القطف<input type="date" required data-testid="input-harvest-date" value={f.harvestDate} onChange={e => set('harvestDate', e.target.value)}/></label>
      <label>وقت القطف (الرياض)<input type="time" required data-testid="input-harvest-time" value={f.harvestTime} onChange={e => set('harvestTime', e.target.value)}/></label>
      <label>الحفظ<select data-testid="input-storage" value={f.storage} onChange={e => set('storage', e.target.value as Storage)}><option value="ambient">دون تبريد</option><option value="cold">مبرد منذ القطف</option></select></label>
      <label>تاريخ الاستلام<input type="date" required data-testid="input-pickup" value={f.pickupDate} onChange={e => set('pickupDate', e.target.value)}/></label>
      <fieldset className="wide" style={{ border: '1px solid #e4e9df', borderRadius: 6, display: 'flex', flexWrap: 'wrap', gap: 12 }}><legend style={{ fontSize: 12 }}>عيوب ظاهرة</legend>
        {CHECKLIST_ITEMS.map(c => <label key={c.key} className="cp-check"><input type="checkbox" data-testid={`input-check-${c.key}`} checked={f.checklist[c.key]} onChange={e => set('checklist', { ...f.checklist, [c.key]: e.target.checked })}/>{c.label}</label>)}
      </fieldset>
      <label>النضج<select data-testid="input-maturity" value={f.maturity} onChange={e => set('maturity', e.target.value as Maturity)}><option value="unknown">غير معروف</option><option value="crop-appropriate">مناسب للمحصول</option><option value="khalal">خلال</option><option value="rutab">رطب</option><option value="tamr">تمر</option></select></label>
      <label>الحرارة (°م)<input type="number" step="0.1" data-testid="input-temp" value={f.temperatureC} onChange={e => set('temperatureC', e.target.value)} placeholder="مجهولة"/></label>
      <label>مصدر الحرارة<select data-testid="input-temp-source" value={f.temperatureSource} onChange={e => set('temperatureSource', e.target.value as DataSource)}><option value="unknown">غير معروف</option><option value="measured">قياس</option><option value="declared">إقرار</option><option value="assumed">افتراض</option></select></label>
      <label>ساعات النقل<input type="number" min={0} data-testid="input-transport" value={f.transportHours} onChange={e => set('transportHours', e.target.value)} placeholder="مجهولة"/></label>
      <label className="wide">توثيق الحفظ<input data-testid="input-storage-evidence" value={f.storageEvidence} onChange={e => set('storageEvidence', e.target.value)}/></label>
      <label className="cp-check"><input type="checkbox" data-testid="input-eligible" checked={f.recipientEligible} onChange={e => set('recipientEligible', e.target.checked)}/>أهلية جهة الاستلام مُقرة</label>
      <label className="cp-check"><input type="checkbox" data-testid="input-bio" checked={f.bioFacilityAccepted} onChange={e => set('bioFacilityAccepted', e.target.checked)}/>قبول منشأة حيوية</label>
      <label>مرجع الأهلية<input data-testid="input-recipient-evidence" value={f.recipientEvidence} onChange={e => set('recipientEvidence', e.target.value)}/></label>
      <label>مصدر الدفعة<input data-testid="input-source" value={f.source} onChange={e => set('source', e.target.value)}/></label>
      <label className="wide">مرجع الإثبات<input data-testid="input-evidence" value={f.evidence} onChange={e => set('evidence', e.target.value)}/></label>
      {COST_KEYS.map(k => <label key={k}>تكلفة {k} (ر.س)<input type="number" min={0} step="0.01" data-testid={`input-cost-${k}`} value={f.costs[k]} placeholder="مجهولة" onChange={e => set('costs', { ...f.costs, [k]: e.target.value })}/></label>)}
      <label>مرجع التكاليف<input data-testid="input-cost-reference" value={f.costReference} onChange={e => set('costReference', e.target.value)}/></label>
      <label className="wide">اسم السيناريو<input data-testid="input-label" value={f.label} onChange={e => set('label', e.target.value)}/></label>
      <div className="wide cp-links"><Button type="submit" testId="button-run">تشغيل المحاكاة</Button><Button variant="outline" testId="button-clear" onClick={() => setF(blank)}>تفريغ النموذج</Button></div>
      {err && <div className="wide cp-msg err" role="alert">{err}</div>}
    </form>
    <section className="panel">
      <SectionTitle title="مقارنة السيناريوهات" action={results.length ? <div className="cp-links"><Button variant="outline" testId="button-export" onClick={exportJson}>تصدير JSON</Button><Button variant="light" testId="button-clear-results" onClick={() => setResults([])}>مسح</Button></div> : undefined}/>
      {!results.length ? <p style={{ fontSize: 12 }}>لم تُشغل سيناريوهات بعد.</p> : <div className="table-wrap"><table><thead><tr><th>السيناريو</th><th>الآن</th><th>عند الأفق</th><th>المسار عند الأفق</th><th>المتبقي (س)</th><th>الصافي</th><th>نواقص</th></tr></thead><tbody>
        {results.map((r, i) => <tr key={i}><td><b>{r.label}</b><small>{new Date(r.at).toLocaleString('ar-SA')} ← {new Date(r.future).toLocaleString('ar-SA')}</small></td>
          <td>{STATUS[r.current.status]} {r.current.route ?? ''}</td><td>{STATUS[r.decision.status]}</td><td>{r.decision.route ?? 'لا مسار'}</td>
          <td>{r.decision.remainingHours === null ? 'مجهول' : r.decision.remainingHours.toFixed(1)}</td>
          <td>{!r.economics ? '—' : r.economics.net === null ? 'مجهول' : `${r.economics.net} ر.س`}</td>
          <td style={{ whiteSpace: 'normal', minWidth: 200 }}>{[...r.decision.missing, ...r.decision.reasons].join('، ')}</td></tr>)}
      </tbody></table></div>}
    </section>
    <div className="cp-links"><Link href="/farm">المزرعة</Link><Link href="/routing">التوجيه</Link><Link href="/passport">جواز الدفعة</Link></div>
  </div>;
}
