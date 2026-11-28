import { useEffect, useRef, useState, type ReactNode } from 'react';
import DataSafety from '@/components/data-safety';
import FarmJourneyPage from '@/pages/FarmJourneyPage';
import PassportPage from '@/pages/PassportPage';
import SmartMatchPage from '@/pages/SmartMatchPage';
import EconomicsPage from '@/pages/EconomicsPage';
import ResearchImpactPage from '@/pages/ResearchImpactPage';
import SimulationLabPage from '@/pages/SimulationLabPage';
import EvidencePage from '@/pages/EvidencePage';
import JudgePage from '@/pages/JudgePage';
import { SaudiFarmPhoto, SaudiPhotos } from '@/components/saudi-photos';
import './saudi-photos.css';
import { Link, Route, Switch, Router as WouterRouter, useLocation } from 'wouter';
import { ArrowLeft, Factory, HandHeart, Leaf, Menu, Package, RotateCcw, ShoppingBasket, Sprout, Truck, Wallet, Waves, X, Zap } from 'lucide-react';
import { ErrorBoundary } from '@/components/error-boundary';
import { ClockBar } from '@/components/cascade-ui';
import { DemoProvider, useDemo } from '@/lib/demo-context';
import { FarmPage, MarketplacePage } from '@/pages/FarmMarket';
import { RoutingPage, ImpactPage } from '@/pages/RoutingImpact';
import { LogisticsPage, WalletPage } from '@/pages/LogisticsWallet';
import NotFound from '@/pages/not-found';
import './demo-base.css';

const navItems = [
  { href: '/', label: 'الرئيسية', icon: Sprout },
  { href: '/farm', label: 'لوحة المزارع', icon: Package },
  { href: '/passport', label: 'جواز الدفعة والتحقق', icon: Leaf },
  { href: '/smart-match', label: 'المطابقة المفسّرة', icon: Factory },
  { href: '/marketplace', label: 'سوق الفائض', icon: ShoppingBasket },
  { href: '/routing', label: 'محاكي الشلال الزمني', icon: Zap },
  { href: '/logistics', label: 'النقل التجريبي', icon: Truck },
  { href: '/impact', label: 'الأثر التجريبي', icon: Waves },
  { href: '/wallet', label: 'المحفظة التجريبية', icon: Wallet },
  { href: '/economics', label: 'اقتصاديات الدفعة', icon: Wallet },
  { href: '/research', label: 'مركز الأثر البحثي', icon: Waves },
  { href: '/simulation', label: 'مختبر المحاكاة', icon: Zap },
  { href: '/evidence', label: 'الأدلة والعمل الميداني', icon: Leaf },
  { href: '/data-safety', label: 'النسخ والاستعادة', icon: Package },
  { href: '/judge', label: 'وضع التحكيم المعزول', icon: Sprout },
];

function Logo({ small = false }: { small?: boolean }) {
  return <div className="brand-lockup" data-testid="brand-logo">
    <svg className={small ? 'brand-mark small' : 'brand-mark'} viewBox="0 0 54 54" aria-label="شعار وفرة" role="img">
      <path d="M9 27c0-10.1 7.4-18 17.3-18 6.9 0 12.2 4.2 14.3 10.2-5.1-2.2-10.7-.1-12.5 5.3-1.4 4.2.5 8.9 4.3 11.1-2.2 3.8-6.4 6.4-11.5 6.4C14.1 42 9 35.9 9 27Z" fill="#2E7D32"/>
      <path d="M31 11.1c8.6 3.3 14 10.9 14 19.8 0 7.6-4.1 13.4-10.3 13.4-5.1 0-8.5-4.2-8.5-9.3 0-5.5 4.8-8.2 8.6-11.7 2.2-2 2.6-6.9-3.8-12.2Z" fill="#0288D1"/>
      <path d="M13 27c3.8 4 8.7 6.2 14.5 6.5M17 20c2.8 2.4 6.1 3.8 10.2 4" fill="none" stroke="#FAFAF4" strokeWidth="1.8" strokeLinecap="round"/>
    </svg>
    <span className="brand-text"><b>وفرة</b>{!small && <small>WUFRAH · نموذج تجريبي</small>}</span>
  </div>;
}

function ResetDemo() {
  const { dispatch } = useDemo();
  const reset = () => {
    if (!window.confirm('إعادة الضبط تستبدل الإعلانات والعروض والطلبات والقيود المحلية بالأمثلة الأولية بعد حفظ نسخة خام سابقة في المتصفح. ننصح بتصدير نسخة JSON أولًا. هل تريد المتابعة؟')) return;
    const result = dispatch({ type: 'reset' });
    window.alert(result.ok ? 'أُعيد ضبط بيانات هذا النموذج التجريبي فقط.' : result.error);
  };
  return <button type="button" className="reset-demo" data-testid="reset-demo" onClick={reset}><RotateCcw size={16}/> إعادة ضبط التجربة</button>;
}

function Shell({ children }: { children: ReactNode }) {
  const [path] = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const sidebarRef = useRef<HTMLElement>(null);
  const openerRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!mobileOpen) return;
    const side = sidebarRef.current;
    const focusable = () => [...(side?.querySelectorAll<HTMLElement>('a,button,input,select,textarea,[tabindex="0"]') ?? [])].filter(el => el.getClientRects().length > 0 && !el.hasAttribute('disabled'));
    focusable()[0]?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setMobileOpen(false); openerRef.current?.focus(); }
      if (e.key !== 'Tab') return;
      const nodes = focusable(), first = nodes[0], last = nodes.at(-1);
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [mobileOpen]);
  const { storageWarning } = useDemo();
  const currentPage = navItems.find(item => item.href === path)?.label || 'وفرة';
  return <div className="app-shell" dir="rtl">
    <aside ref={sidebarRef} className={`sidebar ${mobileOpen ? 'open' : ''}`} data-testid="navigation-sidebar" id="main-sidebar" aria-label="قائمة وفرة">
      <div className="side-top"><Link href="/" className="logo-link" onClick={() => setMobileOpen(false)}><Logo /></Link><button type="button" className="mobile-close icon-button" onClick={() => setMobileOpen(false)} aria-label="إغلاق القائمة"><X /></button></div>
      <div className="side-caption">مساحة التجربة</div>
      <nav className="side-nav" aria-label="التنقل الرئيسي">{navItems.map(({ href, label, icon: Icon }) => <Link key={href} href={href} data-testid={`nav-${href.replace('/', '') || 'home'}`} className={`nav-link ${path === href ? 'active' : ''}`} onClick={() => setMobileOpen(false)}><Icon size={19}/><span>{label}</span>{path === href && <i/>}</Link>)}</nav>
      <div className="side-bottom"><div className="demo-note"><span className="demo-dot"/><div><b>بيئة تجريبية محلية</b><small>لا مدفوعات أو شحن حقيقي</small></div></div><ResetDemo/></div>
    </aside>
    <div className="main-area">
      <header className="topbar"><button ref={openerRef} type="button" className="icon-button menu-toggle" onClick={() => setMobileOpen(true)} aria-label="فتح القائمة" aria-expanded={mobileOpen} aria-controls="main-sidebar"><Menu/></button><div className="crumb"><span>وفرة</span><span className="crumb-slash">/</span><strong>{currentPage}</strong></div><div className="top-actions"><span className="sample-tag"><span/> نموذج محلي</span></div></header>
      <main className="main-content"><div className="prototype-banner"><b>نموذج تجريبي:</b> البيانات على هذا المتصفح فقط، وليست دفعاً أو نقلاً أو تحققاً فعلياً. استخدم نافذة واحدة فقط.</div>{storageWarning && <div className="storage-warning" role="alert">{storageWarning}</div>}<ClockBar/>{children}</main>
      <footer className="app-footer"><span>وفرة — من كل محصول، قيمة تبقى</span><Link href="/data-safety">حماية البيانات والاستعادة</Link><span>نموذج أولي محلي · بيانات توضيحية</span></footer>
    </div>
    {mobileOpen && <button type="button" className="scrim" onClick={() => setMobileOpen(false)} aria-label="إغلاق القائمة"/>}
  </div>;
}

function HomePage() {
  const roles = [
    { title: 'المزارع', desc: 'أدخل بيانات الفائض وراجع العروض المقترحة.', href: '/farm', icon: Sprout, color: 'green' },
    { title: 'المشتري', desc: 'استكشف الحصص وأنشئ عرضاً تجريبياً.', href: '/marketplace', icon: Factory, color: 'blue' },
    { title: 'الجمعيات', desc: 'استعرض مسار التبرع التوضيحي دون إشعار أو ارتباط حقيقي.', href: '/marketplace', icon: HandHeart, color: 'gold' },
    { title: 'المقيّم', desc: 'اطّلع على رحلة الطلب ونتائجها التجريبية.', href: '/impact', icon: Waves, color: 'blue' },
  ];
  return <div className="home-page">
    <section className="hero demo-hero">
      <div className="hero-copy"><div className="hero-kicker"><span className="kicker-mark"><Leaf size={14}/></span> من فائض مهدد بالهدر إلى قيمة مستدامة</div><h1>من المزرعة..<br/><span>فرص أكثر</span><br/>وفائض أقل.</h1><p>وفرة نموذج لشلال زمني يعيد تقييم الدفعة عند تغير الوقت والبيانات. يقترح بيعًا أو تصنيعًا أو تبرعًا أو تحويلًا حيويًا مشروطًا، ويتوقف للعزل والتحقق عند المخاطر أو نقص المعلومات. القواعد مفسّرة، وليست تشخيصًا بالذكاء الاصطناعي.</p><div className="hero-actions"><Link href="/judge" className="btn primary">عرض التحكيم المعزول <ArrowLeft size={17}/></Link><Link href="/farm" className="btn outline">ابدأ من المزرعة <ArrowLeft size={17}/></Link></div><p className="demo-hero-note">لا تثبت المحاكاة سلامة الغذاء أو شراكة الجهات أو تحقق أثر بيئي. يلزم تقييم مختص قبل أي تطبيق واقعي.</p></div>
      <SaudiFarmPhoto />
    </section>
    <section className="roles-section"><div className="roles-intro"><div className="eyebrow">تجربة واحدة، أدوار متعددة</div><h2>ابدأ من موقعك<br/>في سلسلة القيمة.</h2><p>تنتقل البيانات التجريبية بين صفحات النموذج داخل المتصفح نفسه.</p><div className="roles-index">المسارات <span>01 — 04</span></div></div><div className="role-grid">{roles.map((role, index) => <Link href={role.href} key={role.title} className={`role-card ${role.color}`}><div className="role-top"><span className="role-icon"><role.icon size={21}/></span><span className="role-number">0{index + 1}</span></div><h3>{role.title}</h3><p>{role.desc}</p><span className="role-link">استكشف المساحة <ArrowLeft size={16}/></span></Link>)}</div></section>
    <SaudiPhotos />
    <section className="promise-band"><div><span className="eyebrow">رحلة قابلة للتجربة</span><h2>من الإدراج إلى المطابقة.</h2></div><div className="promise-steps"><span><b>١</b> إدراج</span><i/><span><b>٢</b> عرض وقبول</span><i/><span><b>٣</b> نقل ومطابقة</span></div><Link href="/marketplace" className="text-link">ابدأ التجربة <ArrowLeft size={16}/></Link></section>
  </div>;
}

function Router() {
  return <Shell><RoutedErrorBoundary><Switch><Route path="/economics" component={EconomicsPage}/><Route path="/research" component={ResearchImpactPage}/><Route path="/simulation" component={SimulationLabPage}/><Route path="/evidence" component={EvidencePage}/><Route path="/passport" component={PassportPage}/><Route path="/smart-match" component={SmartMatchPage}/><Route path="/data-safety" component={DataSafety}/><Route path="/" component={HomePage}/><Route path="/farm" component={FarmPage}/><Route path="/farm/journey" component={FarmJourneyPage}/><Route path="/marketplace" component={MarketplacePage}/><Route path="/routing" component={RoutingPage}/><Route path="/logistics" component={LogisticsPage}/><Route path="/impact" component={ImpactPage}/><Route path="/wallet" component={WalletPage}/><Route component={NotFound}/></Switch></RoutedErrorBoundary></Shell>;
}

function RoutedErrorBoundary({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  return <ErrorBoundary resetKey={location}>{children}</ErrorBoundary>;
}

export default function App() {
  return <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}><ProductRouter/></WouterRouter>;
}

function ProductRouter() {
  const [path] = useLocation();
  return path === '/judge' ? <RoutedErrorBoundary><JudgePage/></RoutedErrorBoundary> : <DemoProvider><Router/></DemoProvider>;
}
