import { useState, type FormEvent } from 'react';
import { useDemo } from '@/lib/demo-context';
import type { Order, ReceiptInput } from '@/lib/demo-types';
import { Button } from './demo-ui';

export function ReceiptForm({ order, held }: { order: Order; held: boolean }) {
  const { dispatch } = useDemo();
  const [outcome, setOutcome] = useState<ReceiptInput['outcome']>(held ? 'dispute' : 'match');
  const [observed, setObserved] = useState('');
  const [accepted, setAccepted] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const matching = outcome === 'match';

  function save(event: FormEvent) {
    event.preventDefault();
    const result = dispatch({
      type: 'recordReceipt', orderId: order.id,
      input: { outcome, observedQuantity: Number(observed), acceptedQuantity: matching ? order.quantity : Number(accepted), note },
    });
    if (!result.ok) setError(result.error);
  }

  return <form className="cp-form" aria-label="سجل الاستلام التجريبي" onSubmit={save}>
    <label>نتيجة الاستلام
      <select value={outcome} onChange={event => { setOutcome(event.target.value as ReceiptInput['outcome']); setError(''); }}>
        <option value="match" disabled={held}>مطابقة كاملة</option>
        <option value="dispute">رفض جزئي أو بلاغ عدم مطابقة</option>
      </select>
    </label>
    <label>الكمية الفعلية المرصودة (طن)
      <input required type="number" min="0" max="200" step="0.001" value={observed} onChange={event => setObserved(event.target.value)}/>
    </label>
    {!matching && <>
      <label>الكمية المطابقة (طن)
        <input required type="number" min="0" max={order.quantity} step="0.001" value={accepted} onChange={event => setAccepted(event.target.value)}/>
      </label>
      <label className="wide">سبب عدم المطابقة
        <textarea required minLength={3} maxLength={300} value={note} onChange={event => setNote(event.target.value)}/>
      </label>
    </>}
    <div className="wide"><Button type="submit" disabled={matching && held}>تسجيل الاستلام التجريبي</Button></div>
    {error && <p className="wide" role="alert">{error}</p>}
  </form>;
}
