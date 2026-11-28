import type { ButtonHTMLAttributes, ComponentType, ReactNode } from 'react';
import { ChartNoAxesCombined, X } from 'lucide-react';

type IconType = ComponentType<{ size?: number; className?: string }>;

export function PageHeading({ eyebrow, title, children }: { eyebrow?: string; title: string; children?: ReactNode }) {
  return <div className="page-heading"><div>{eyebrow && <div className="eyebrow">{eyebrow}</div>}<h1>{title}</h1></div>{children && <div className="heading-actions">{children}</div>}</div>;
}

export function Button({ children, variant = 'primary', icon: Icon, testId, className = '', type = 'button', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: string; icon?: IconType; testId?: string }) {
  return <button type={type} data-testid={testId} className={`btn ${variant} ${className}`} {...props}>{Icon && <Icon size={17}/>}<span>{children}</span></button>;
}

export function Metric({ label, value, unit, icon: Icon = ChartNoAxesCombined, tone = 'green', note }: { label: string; value: ReactNode; unit?: string; icon?: IconType; tone?: string; note?: ReactNode }) {
  return <div className={`metric-card ${tone}`}><div className="metric-top"><span>{label}</span><span className="metric-icon"><Icon size={19}/></span></div><strong>{value}{unit && <small> {unit}</small>}</strong>{note && <div className="metric-note">{note}</div>}</div>;
}

export function SectionTitle({ title, subtitle, action }: { title: string; subtitle?: ReactNode; action?: ReactNode }) {
  return <div className="section-title"><div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div>{action}</div>;
}

export function Modal({ title, children, close }: { title: string; children: ReactNode; close: () => void }) {
  return <div className="modal-backdrop" role="presentation" onMouseDown={close}><section className="modal" role="dialog" aria-modal="true" aria-label={title} onMouseDown={event => event.stopPropagation()}><div className="modal-head"><h2>{title}</h2><button type="button" className="icon-button" onClick={close} aria-label="إغلاق"><X/></button></div>{children}</section></div>;
}
