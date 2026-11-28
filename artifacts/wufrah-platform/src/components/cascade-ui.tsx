import { Clock3, FastForward } from 'lucide-react';
import { useState } from 'react';
import { useDemo } from '@/lib/demo-context';
import { CHECKLIST_ITEMS, GRADE_LETTER, gradeFromChecklist, STAGE_LABEL, type CascadeStep } from '@/lib/demo-logic';
import type { Checklist, Stage } from '@/lib/demo-types';
import '@/cascade.css';

const money = new Intl.NumberFormat('ar-SA', { maximumFractionDigits: 2 });
const hoursFormat = new Intl.NumberFormat('ar-SA', { maximumFractionDigits: 1 });

export function formatStamp(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString('ar-SA-u-ca-gregory', {
    timeZone: 'Asia/Riyadh', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
  });
}
export function formatHours(hours: number): string {
  return `${hoursFormat.format(hours)} ساعة`;
}

/** شريط الساعة التجريبية: يعرض الوقت المحاكى ويسمح بتقديمه لعرض الشلال الزمني دون انتظار. */
export function ClockBar() {
  const { now, clockOffsetMinutes, dispatch } = useDemo();
  const [message, setMessage] = useState<string | null>(null);
  const advance = (hours: number) => {
    const result = dispatch({ type: 'advanceClock', hours });
    setMessage(result.ok ? `قُدّمت الساعة التجريبية ${hours} ساعات؛ طُبّقت الانتقالات المستحقة.` : result.error);
  };
  return <div className="clock-bar" data-testid="clock-bar">
    <span className="clock-now"><Clock3 size={15}/> الوقت التجريبي: <b data-testid="clock-now">{formatStamp(now.toISOString())}</b>{clockOffsetMinutes > 0 && <small data-testid="clock-offset"> (+{hoursFormat.format(clockOffsetMinutes / 60)} ساعة عن الوقت الفعلي)</small>}</span>
    <span className="clock-actions">
      <button type="button" className="clock-btn" onClick={() => advance(6)} data-testid="clock-advance-6"><FastForward size={14}/> +6 ساعات</button>
      <button type="button" className="clock-btn" onClick={() => advance(24)} data-testid="clock-advance-24"><FastForward size={14}/> +24 ساعة</button>
    </span>
    {message && <span className="clock-message" role="status" data-testid="clock-message">{message}</span>}
  </div>;
}

export function StageBadge({ stage }: { stage: Stage }) {
  return <span className={`stage-badge ${stage}`} data-testid="stage-badge">{STAGE_LABEL[stage]}</span>;
}

/** خط زمني لمراحل الإدراج، مع تمييز المرحلة الحالية. */
export function CascadeTimeline({ steps, current, testId }: { steps: CascadeStep[]; current?: Stage; testId?: string }) {
  if (!steps.length) return null;
  const currentIndex = current ? steps.findIndex(step => step.stage === current) : -1;
  return <ol className="cascade" data-testid={testId}>
    {steps.map((step, index) => <li key={step.stage} className={`cascade-step ${step.stage} ${index === currentIndex ? 'is-current' : ''} ${currentIndex > index ? 'is-past' : ''}`} data-testid={testId ? `${testId}-${index + 1}` : undefined}>
      <span className="cascade-dot">{index + 1}</span>
      <div>
        <b>{STAGE_LABEL[step.stage]} · {step.route}</b>
        <small>{step.route === 'خيري' ? 'تبرع بسعر صفر' : step.price === 0 ? 'تسليم دون مقابل' : `${money.format(step.price)} ر.س / طن`}</small>
        <small>{step.until ? `من ${formatStamp(step.from)} حتى ${formatStamp(step.until)}` : `من ${formatStamp(step.from)} · مرحلة نهائية`}</small>
      </div>
    </li>)}
  </ol>;
}

/** قائمة الفحص البصري الخماسية مع الدرجة الناتجة عنها. */
export function ChecklistFields({ value, onChange, prefix }: { value: Checklist; onChange: (next: Checklist) => void; prefix: string }) {
  const grade = gradeFromChecklist(value);
  return <fieldset className="checklist">
    <legend>قائمة الفحص البصري (حدّد العيوب الظاهرة)</legend>
    <div className="checklist-grid">
      {CHECKLIST_ITEMS.map(item => <label key={item.key} className={`checklist-item ${item.kind}`}>
        <input type="checkbox" checked={value[item.key]} onChange={event => onChange({ ...value, [item.key]: event.target.checked })} data-testid={`${prefix}-check-${item.key}`}/>
        <span>{item.label}</span>{item.kind === 'safety' && <small>يمنع المسار البشري</small>}
      </label>)}
    </div>
    <p className="checklist-grade" data-testid={`${prefix}-grade`}>الدرجة الناتجة: <b>({GRADE_LETTER[grade]}) {grade}</b></p>
    <small className="checklist-note">قاعدة مكتوبة: عفن أو إصابة حشرية ⇒ (ج)، أي عيب شكلي ⇒ (ب)، بلا عيوب ⇒ (أ). القاعدة فرضية تحتاج مراجعة مختص علوم الأغذية، ولا تثبت سلامة الغذاء.</small>
  </fieldset>;
}
