'use client';

import type { ReactNode } from 'react';
import s from './tools.module.css';

export type Lang = 'ka' | 'en';

export const t = (lang: Lang, ka: string, en: string) => (lang === 'ka' ? ka : en);

const nf2 = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const nf0 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });

export const fmt = (n: number, digits = 2) =>
  digits === 0 ? nf0.format(n) : new Intl.NumberFormat('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(n);

export const money = (n: number) => `${fmt(n, 2)} ₾`;
export const pct = (n: number, digits = 0) => `${n.toFixed(digits)}%`;

export function Card({
  id,
  no,
  title,
  desc,
  wide,
  span,
  children,
}: {
  id?: string;
  no: string;
  title: string;
  desc: string;
  wide?: boolean;
  span?: number;
  children: ReactNode;
}) {
  return (
    <section id={id} className={s.card} style={{ gridColumn: `span ${span ?? (wide ? 12 : 6)}` }}>
      <header className={s.cardHead}>
        <span className={`${s.no} mono`}>{no}</span>
        <h2>{title}</h2>
        <p>{desc}</p>
      </header>
      {children}
    </section>
  );
}

export function Metric({
  label,
  value,
  tone = '',
  hint,
}: {
  label: string;
  value: string;
  tone?: 'pos' | 'neg' | 'accent' | '';
  hint?: string;
}) {
  return (
    <div className={s.metric}>
      <dt>{label}</dt>
      <dd className={tone ? s[tone] : undefined}>{value}</dd>
      {hint ? <small>{hint}</small> : null}
    </div>
  );
}

export function NumField({
  id,
  label,
  value,
  onChange,
  step = 1,
  suffix,
}: {
  id: string;
  label: string;
  value: number;
  onChange: (n: number) => void;
  step?: number | 'any';
  suffix?: string;
}) {
  return (
    <label className={s.field} htmlFor={id}>
      <span>{label}</span>
      <span className={s.inputWrap}>
        <input
          id={id}
          type="number"
          inputMode="decimal"
          step={step}
          value={Number.isFinite(value) ? value : 0}
          onChange={(e) => onChange(e.target.value === '' ? 0 : Number(e.target.value))}
        />
        {suffix ? <b>{suffix}</b> : null}
      </span>
    </label>
  );
}

export function Row({ children }: { children: ReactNode }) {
  return <div className={s.row}>{children}</div>;
}
