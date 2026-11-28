import { useState, type FormEvent } from 'react';
import { useDemo } from '@/lib/demo-context';
import { Button, SectionTitle } from './demo-ui';

export function FarmProfilePanel() {
  const { farmProfile, dispatch } = useDemo();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const [region, setRegion] = useState('');
  const [message, setMessage] = useState<{ text: string; error: boolean }>();

  function open() {
    setName(farmProfile?.name ?? '');
    setRegion(farmProfile?.region ?? '');
    setMessage(undefined);
    setEditing(true);
  }

  function save(event: FormEvent) {
    event.preventDefault();
    const result = dispatch({ type: 'saveFarmProfile', name, region });
    if (result.ok) setEditing(false);
    setMessage({ text: result.ok ? 'حُفظ ملف المزرعة على هذا المتصفح.' : result.error, error: !result.ok });
  }

  return <section className="fm-section" aria-label="ملف المزرعة التجريبي">
    <SectionTitle title="ملف المزرعة التجريبي" subtitle={farmProfile ? `${farmProfile.name} · ${farmProfile.region}` : 'أضف اسمًا تجريبيًا للمزرعة ومنطقة الاستلام لبدء الرحلة.'}/>
    {!editing && <Button variant="outline" onClick={open}>{farmProfile ? 'تعديل بيانات المزرعة' : 'بدء تجربة المزارع'}</Button>}
    {editing && <form className="fm-form" onSubmit={save}>
      <label className="fm-field">اسم المزرعة<input required maxLength={80} value={name} onChange={event => setName(event.target.value)}/></label>
      <label className="fm-field">منطقة المزرعة<input required maxLength={80} value={region} onChange={event => setRegion(event.target.value)}/></label>
      <div className="fm-form-actions fm-wide">
        <Button type="submit">حفظ ملف المزرعة</Button>
        <Button variant="outline" onClick={() => { setEditing(false); setMessage(undefined); }}>إلغاء</Button>
      </div>
    </form>}
    {message && <p role={message.error ? 'alert' : 'status'}>{message.text}</p>}
  </section>;
}
