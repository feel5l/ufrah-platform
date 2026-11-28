import { AlertCircle } from 'lucide-react';
import { Link } from 'wouter';
import '@/cascade.css';

export default function NotFound() {
  return <div className="notfound" dir="rtl" data-testid="not-found">
    <AlertCircle size={32} color="#b5473a" aria-hidden="true" />
    <h1>الصفحة غير موجودة</h1>
    <p>الرابط الذي فتحته ليس ضمن صفحات النموذج التجريبي.</p>
    <Link href="/" className="btn primary">العودة إلى الرئيسية</Link>
  </div>;
}
