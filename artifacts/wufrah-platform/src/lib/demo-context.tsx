import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { effectiveNow, initialState, sweep } from './demo-logic';
import { reviewOrders, safeApplyAction } from './safe-actions';
import { isValidStoredState } from './demo-validation';
import { parseBackup } from './backup';
import type { ActionResult, DemoAction, DemoContext, DemoState } from './demo-types';

// مفتاح جديد للإصدار 2؛ لا تُمس بيانات الإصدار 1 القديمة (wufrah-source-demo-v1) ولا تُقرأ.
export const STORAGE_KEY = 'wufrah-source-demo-v3';
const TICK_MS = 30_000;
type StorageSnapshot = { state: DemoState; raw: string | null; blocked: boolean; warning?: string };
const Context = createContext<(DemoContext & { storageWarning?: string; restore: (raw: string, confirmed: boolean) => ActionResult; exportRaw: () => string | null }) | null>(null);

function readSnapshot(): StorageSnapshot {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === null) return { state: initialState(), raw, blocked: false };
    try {
      const parsed: unknown = JSON.parse(raw);
      if (isValidStoredState(parsed)) {
        return { state: parsed, raw, blocked: false };
      }
    } catch {
      // An unreadable value is kept unchanged until an explicit reset.
    }
    return { state: initialState(), raw, blocked: true, warning: 'تعذر قراءة البيانات المحفوظة أو أن إصدارها مختلف. لم تُحذف بياناتك؛ أعد الضبط فقط إن كنت موافقاً على استبدال بيانات هذا النموذج.' };
  } catch {
    return { state: initialState(), raw: null, blocked: true, warning: 'تعذر قراءة التخزين المحلي. لن تُحفظ التغييرات؛ تحقّق من إعدادات المتصفح.' };
  }
}

export function DemoProvider({ children, isolatedState, fixedNow }: { children: ReactNode; isolatedState?: DemoState; fixedNow?: string }) {
  const first = useRef<StorageSnapshot | null>(null);
  if (!first.current) first.current = isolatedState ? { state: structuredClone(isolatedState), raw: null, blocked: false } : readSnapshot();
  const snapshot = useRef(first.current);
  const [current, setCurrent] = useState(first.current);
  const [realNow, setRealNow] = useState(() => new Date(fixedNow ?? Date.now()));

  useEffect(() => {
    if (isolatedState) return;
    const sync = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEY && event.key !== null) return;
      const next = readSnapshot();
      snapshot.current = next;
      setCurrent(next);
    };
    window.addEventListener('storage', sync);
    // تحديث دوري للعرض حتى تظهر انتقالات الشلال الزمني دون إجراء من المستخدم.
    const timer = window.setInterval(() => setRealNow(new Date()), TICK_MS);
    return () => { window.removeEventListener('storage', sync); window.clearInterval(timer); };
  }, []);

  const dispatch = (action: DemoAction): ActionResult => {
    try {
      if (isolatedState) {
        const stamp = new Date(fixedNow ?? Date.now());
        const outcome = safeApplyAction(snapshot.current.state, action, stamp);
        const next = { state: outcome.state, raw: null, blocked: false };
        snapshot.current = next; setCurrent(next);
        return outcome.result;
      }
      const actual = window.localStorage.getItem(STORAGE_KEY);
      if (actual !== snapshot.current.raw) {
        const next = readSnapshot();
        snapshot.current = next;
        setCurrent(next);
        return { ok: false, error: 'تغيّرت البيانات في نافذة أخرى. حُدّثت الصفحة؛ راجع البيانات ثم أعد الإجراء.' };
      }
      if (snapshot.current.blocked && action.type !== 'reset') return { ok: false, error: snapshot.current.warning || 'التخزين المحلي غير متاح.' };
      const stamp = new Date();
      const outcome = safeApplyAction(snapshot.current.state, action, stamp);
      // A rejected stale offer or a due cascade transition may change state; persist it too.
      if (!outcome.result.ok && outcome.state === snapshot.current.state) return outcome.result;
      if (!isValidStoredState(outcome.state)) return { ok: false, error: 'تعذر اعتماد تغيير غير متسق.' };
      const raw = JSON.stringify(outcome.state);
      if (action.type === 'reset' && actual !== null)
        window.localStorage.setItem(`${STORAGE_KEY}.before-reset.${Date.now()}.${crypto.randomUUID()}`, actual);
      const previous = snapshot.current.state;
      const hasExtension = (state: DemoState) => Boolean(state.farmProfile ||
        state.listings.some(item => item.photo || item.passport?.storageChanged) ||
        state.offers.some(item => item.origin || item.acceptedQuantity !== undefined) ||
        state.orders.some(item => item.guided || item.preparedAt || item.receipt));
      const addedFirstExtension = !hasExtension(previous) && hasExtension(outcome.state);
      if (addedFirstExtension && actual !== null) {
        const prefix = `${STORAGE_KEY}.before-p3-plus.`;
        const alreadySaved = Object.keys(window.localStorage).some(
          key => key.startsWith(prefix) && window.localStorage.getItem(key) === actual,
        );
        if (!alreadySaved) window.localStorage.setItem(`${prefix}${Date.now()}.${crypto.randomUUID()}`, actual);
      }
      window.localStorage.setItem(STORAGE_KEY, raw);
      const next: StorageSnapshot = { state: outcome.state, raw, blocked: false };
      snapshot.current = next;
      setCurrent(next);
      setRealNow(stamp);
      return outcome.result;
    } catch {
      return { ok: false, error: 'تعذّر حفظ التغيير محلياً، ولم يُطبَّق. تحقق من مساحة التخزين وإعدادات المتصفح.' };
    }
  };
  const restore = (raw: string, confirmed: boolean): ActionResult => {
    if (isolatedState) return { ok: false, error: 'لا استعادة للبيانات الأصلية داخل المساحة المعزولة.' };
    if (!confirmed) return { ok: false, error: 'الاستعادة تتطلب تأكيدًا صريحًا.' };
    try {
      const backup = parseBackup(raw);
      const actual = window.localStorage.getItem(STORAGE_KEY);
      if (actual !== snapshot.current.raw) return { ok: false, error: 'تغيرت البيانات في نافذة أخرى. أعد تحميلها قبل الاستعادة.' };
      // Preserve the exact previous bytes, including corrupt data, before replacement.
      if (actual !== null) window.localStorage.setItem(`${STORAGE_KEY}.before-restore.${Date.now()}`, actual);
      const nextRaw = JSON.stringify(backup.state);
      window.localStorage.setItem(STORAGE_KEY, nextRaw);
      const next = { state: backup.state, raw: nextRaw, blocked: false };
      snapshot.current = next;
      setCurrent(next);
      setRealNow(new Date());
      return { ok: true };
    } catch (error) { return { ok: false, error: error instanceof Error ? error.message : 'تعذرت الاستعادة. لم يتم حذف البيانات.' }; }
  };
  const value = useMemo(() => {
    const now = effectiveNow(current.state, realNow);
    // العرض يطبق الانتقالات المستحقة بالدالة الحتمية نفسها؛ تُحفظ مع أول إجراء تالٍ.
    const view = current.blocked ? current.state : reviewOrders(sweep(current.state, now), now);
    return { ...view, now, dispatch, restore, exportRaw: () => isolatedState ? null : window.localStorage.getItem(STORAGE_KEY), storageWarning: current.warning };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current, realNow]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useDemo() {
  const context = useContext(Context);
  if (!context) throw new Error('DemoProvider is required');
  return context;
}
