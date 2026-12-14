'use client';

import { useMemo, useState } from 'react';
import {
  cashCalc,
  forwardCalc,
  fxPositionCalc,
  fxSpreadCalc,
  lcrCalc,
  optionResult,
  swapCalc,
  type CashInput,
  type CashResult,
  type ForwardDirection,
  type ForwardInput,
  type FxPositionInput,
  type FxSpreadInput,
  type LcrInput,
  type OptionInput,
  type OptionStrategy,
  type SwapInput,
} from '@derivative/core';
import { Card, Metric, NumField, fmt, money, pct, t, type Lang } from './ui';
import s from './tools.module.css';

/* ───────────────────────── shared chart helpers ───────────────────────── */

const W = 640;
const H = 240;
const L = 56;
const R = 16;
const T = 18;
const B = 34;

function CashChart({ input, result, lang }: { input: CashInput; result: CashResult; lang: Lang }) {
  const d = input.dailyWithdrawals;
  if (!(d > 0)) return null;
  const tmax = Math.max(14, Math.ceil(Math.max(result.orderQty / d, input.currentIntervalDays) * 1.6));
  const costAt = (x: number) => {
    const q = d * x;
    return ((d * 365) / q) * input.costPerDelivery + (q / 2 + d * input.safetyDays) * (input.opportunityPct / 100);
  };
  const pts = Array.from({ length: 81 }, (_, i) => {
    const x = 0.5 + ((tmax - 0.5) * i) / 80;
    return [x, costAt(x)] as const;
  });
  const ymax = Math.max(...pts.map((p) => p[1]), result.cost) * 1.12;
  const sx = (x: number) => L + ((x - 0.5) / (tmax - 0.5)) * (W - L - R);
  const sy = (y: number) => T + (1 - y / ymax) * (H - T - B);
  const path = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${sx(x).toFixed(1)} ${sy(y).toFixed(1)}`).join(' ');

  return (
    <svg className={s.chart} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t(lang, 'ხარჯის გრაფიკი', 'Cost chart')}>
      {[0.25, 0.5, 0.75, 1].map((g) => (
        <g key={g}>
          <line x1={L} x2={W - R} y1={sy(ymax * g)} y2={sy(ymax * g)} className={s.chartGrid} />
          <text x={L - 8} y={sy(ymax * g) + 4} textAnchor="end" className={s.axis}>
            {fmt(ymax * g, 0)}
          </text>
        </g>
      ))}
      <path d={path} className={s.line} />
      <line x1={sx(result.days)} x2={sx(result.days)} y1={T} y2={H - B} className={s.markAccent} />
      <circle cx={sx(result.days)} cy={sy(result.cost)} r={5} className={s.dotAccent} />
      <text x={sx(result.days) + 8} y={T + 12} className={s.tagAccent}>
        {t(lang, 'ოპტიმუმი', 'optimum')}
      </text>
      {input.currentIntervalDays > 0 && input.currentIntervalDays <= tmax && (
        <>
          <line x1={sx(input.currentIntervalDays)} x2={sx(input.currentIntervalDays)} y1={T} y2={H - B} className={s.mark} />
          <text x={sx(input.currentIntervalDays) + 8} y={T + 30} className={s.tag}>
            {t(lang, 'ამჟამად', 'current')}
          </text>
        </>
      )}
      <text x={W - R} y={H - 4} textAnchor="end" className={s.axis}>
        {t(lang, 'შევსების ინტერვალი, დღე', 'Replenishment interval, days')}
      </text>
    </svg>
  );
}

function FxLadder({ result, lang }: { result: NonNullable<ReturnType<typeof fxSpreadCalc>>; lang: Lang }) {
  const { spread, mid, bid, ask } = result;
  const lo = Math.min(bid, mid) - spread * 0.6;
  const hi = Math.max(ask, mid) + spread * 0.6;
  const sx = (v: number) => 40 + ((v - lo) / (hi - lo)) * 560;
  return (
    <svg className={s.chartSmall} viewBox="0 0 640 160" role="img" aria-label={t(lang, 'სპრედის სქემა', 'Spread ladder')}>
      <line x1={40} x2={600} y1={80} y2={80} className={s.chartGrid} />
      <rect x={sx(bid)} y={68} width={sx(ask) - sx(bid)} height={24} className={s.band} />
      {[
        [bid, t(lang, 'ყიდვა', 'Bid'), false],
        [mid, 'Mid', true],
        [ask, t(lang, 'გაყიდვა', 'Ask'), false],
      ].map(([v, label, accent], i) => (
        <g key={i}>
          <line x1={sx(Number(v))} x2={sx(Number(v))} y1={56} y2={104} className={accent ? s.mark : s.markAccent} />
          <text x={sx(Number(v))} y={46} textAnchor="middle" className={s.axisStrong}>
            {Number(v).toFixed(4)}
          </text>
          <text x={sx(Number(v))} y={122} textAnchor="middle" className={s.axis}>
            {label}
          </text>
        </g>
      ))}
      <text x={(sx(bid) + sx(ask)) / 2} y={144} textAnchor="middle" className={s.tagAccent}>
        {t(lang, 'სპრედი', 'spread')} {spread.toFixed(4)}
      </text>
    </svg>
  );
}

function PayoffChart({ result, input, lang }: { result: NonNullable<ReturnType<typeof optionResult>>; input: OptionInput; lang: Lang }) {
  const { spot, strike } = input;
  const x0 = Math.min(spot, strike) * 0.5;
  const x1 = Math.max(spot, strike) * 1.5;
  const pts = Array.from({ length: 121 }, (_, i) => {
    const x = x0 + ((x1 - x0) * i) / 120;
    return [x, result.payoff(x)] as const;
  });
  const ys = pts.map((p) => p[1]);
  let y0 = Math.min(...ys, 0);
  let y1 = Math.max(...ys, 0);
  const pad = (y1 - y0) * 0.1 || 1;
  y0 -= pad;
  y1 += pad;
  const sx = (x: number) => L + ((x - x0) / (x1 - x0)) * (W - L - R);
  const sy = (y: number) => T + ((y1 - y) / (y1 - y0)) * (H - T - B);
  const d = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${sx(x).toFixed(1)} ${sy(y).toFixed(1)}`).join(' ');
  const area = `${d} L${sx(x1)} ${sy(0)} L${sx(x0)} ${sy(0)} Z`;

  return (
    <svg className={s.chart} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t(lang, 'მოგების/ზარალის გრაფიკი', 'Payoff chart')}>
      <defs>
        <clipPath id="payoff-gain">
          <rect x={0} y={0} width={W} height={sy(0)} />
        </clipPath>
        <clipPath id="payoff-loss">
          <rect x={0} y={sy(0)} width={W} height={H} />
        </clipPath>
      </defs>
      {[0.25, 0.5, 0.75].map((g) => (
        <line key={g} x1={L} x2={W - R} y1={T + (H - T - B) * g} y2={T + (H - T - B) * g} className={s.chartGrid} />
      ))}
      <path d={area} className={s.gainFill} clipPath="url(#payoff-gain)" />
      <path d={area} className={s.lossFill} clipPath="url(#payoff-loss)" />
      <line x1={L} x2={W - R} y1={sy(0)} y2={sy(0)} className={s.zero} />
      <line x1={sx(strike)} x2={sx(strike)} y1={T} y2={H - B} className={s.mark} />
      <text x={sx(strike) + 6} y={T + 12} className={s.tag}>
        K
      </text>
      <line x1={sx(spot)} x2={sx(spot)} y1={T} y2={H - B} className={s.markAccent} />
      <text x={sx(spot) + 6} y={T + 30} className={s.tagAccent}>
        S₀
      </text>
      <path d={d} className={s.line} />
      {result.breakeven.map((b) =>
        b > x0 && b < x1 ? <circle key={b} cx={sx(b)} cy={sy(0)} r={4} className={s.dotAccent} /> : null,
      )}
      <text x={W - R} y={H - 4} textAnchor="end" className={s.axis}>
        {t(lang, 'აქტივის ფასი ვადის ბოლოს', 'Price at expiry')} S_T
      </text>
    </svg>
  );
}

/* ───────────────────────── 1. cash ───────────────────────── */

export function CashCalculator({ lang }: { lang: Lang }) {
  const [input, setInput] = useState<CashInput>({
    dailyWithdrawals: 40000,
    costPerDelivery: 150,
    opportunityPct: 10,
    capacity: 400000,
    safetyDays: 1,
    currentIntervalDays: 7,
    units: 200,
  });
  const result = useMemo(() => cashCalc(input), [input]);

  return (
    <Card
      id="cash"
      no="01"
      span={6}
      title={t(lang, 'ბანკომატებისა და სალაროების ნაღდი ფული', 'Cash in ATMs and branch vaults')}
      desc={t(
        lang,
        'ბაუმოლის მოდელი: ოპტიმალური შევსება აბალანსებს ინკასაციის ხარჯს და უმოქმედო ფულის ალტერნატიულ ღირებულებას.',
        'The Baumol model: optimal replenishment balances delivery cost against the opportunity cost of idle cash.',
      )}
    >
      <div className={s.fields}>
        <NumField id="c-d" label={t(lang, 'საშუალო დღიური გატანა, ₾', 'Avg daily withdrawals, ₾')} value={input.dailyWithdrawals} onChange={(n) => setInput({ ...input, dailyWithdrawals: n })} step={1000} />
        <NumField id="c-f" label={t(lang, 'ერთი ინკასაციის ხარჯი, ₾', 'Cost per cash delivery, ₾')} value={input.costPerDelivery} onChange={(n) => setInput({ ...input, costPerDelivery: n })} step={10} />
        <NumField id="c-i" label={t(lang, 'ალტერნატიული შემოსავალი, % წლიური', 'Opportunity cost, % a year')} value={input.opportunityPct} onChange={(n) => setInput({ ...input, opportunityPct: n })} step={0.5} suffix="%" />
        <NumField id="c-cap" label={t(lang, 'მაქს. ტევადობა / ლიმიტი, ₾', 'Max capacity / limit, ₾')} value={input.capacity} onChange={(n) => setInput({ ...input, capacity: n })} step={10000} />
        <NumField id="c-b" label={t(lang, 'სარეზერვო მარაგი, დღე', 'Safety stock, days')} value={input.safetyDays} onChange={(n) => setInput({ ...input, safetyDays: n })} step={0.5} />
        <NumField id="c-n" label={t(lang, 'ამჟამინდელი ინტერვალი, დღე', 'Current interval, days')} value={input.currentIntervalDays} onChange={(n) => setInput({ ...input, currentIntervalDays: n })} step={0.5} />
        <NumField id="c-k" label={t(lang, 'ერთეულების რაოდენობა', 'Number of units')} value={input.units} onChange={(n) => setInput({ ...input, units: n })} step={1} />
      </div>

      <dl className={s.metrics}>
        <Metric label={t(lang, 'ოპტიმალური შევსება', 'Optimal load')} value={result ? money(result.orderQty) : '–'} />
        <Metric label={t(lang, 'ინტერვალი', 'Interval')} value={result ? `${result.days.toFixed(1)} ${t(lang, 'დღე', 'days')}` : '–'} />
        <Metric label={t(lang, 'ხარჯი / ერთეული / წელი', 'Cost / unit / year')} value={result ? money(result.cost) : '–'} />
        <Metric label={t(lang, 'ამჟამინდელი ხარჯი', 'Current cost')} value={result?.currentCost != null ? money(result.currentCost) : '–'} />
        <Metric label={t(lang, 'დაზოგვა / წელი (ყველა)', 'Saving / year (all)')} value={result?.saving != null ? money(result.saving) : '–'} tone="pos" />
      </dl>

      {result ? <CashChart input={input} result={result} lang={lang} /> : null}
    </Card>
  );
}

/* ───────────────────────── 2. LCR ───────────────────────── */

export function LcrCalculator({ lang }: { lang: Lang }) {
  const [input, setInput] = useState<LcrInput>({
    level1: 420,
    level2a: 80,
    level2b: 20,
    inflows: 260,
    stableRetail: 900,
    lessStableRetail: 600,
    operational: 300,
    nonOperational: 400,
    financialInstitutions: 150,
    otherOutflows: 50,
  });
  const result = useMemo(() => lcrCalc(input), [input]);
  const barWidth = Math.min(100, (Number.isFinite(result.ratio) ? result.ratio : 250) / 250 * 100);

  return (
    <Card
      id="lcr"
      no="02"
      span={6}
      title={t(lang, 'LCR კალკულატორი', 'LCR calculator')}
      desc={t(
        lang,
        'გამარტივებული გაანგარიშება ბაზელ III-ის კოეფიციენტებით. ეროვნული ბანკის მოთხოვნები და კოეფიციენტები შეიძლება განსხვავდებოდეს.',
        'A simplified calculation with Basel III factors. National Bank of Georgia requirements and factors may differ.',
      )}
    >
      <div className={s.fields}>
        <NumField id="l-l1" label={t(lang, 'დონე 1 (ნაღდი, ცენტრალური ბანკი, სახელმწიფო ფასიანი ქაღალდები)', 'Level 1 (cash, central bank, government securities)')} value={input.level1} onChange={(n) => setInput({ ...input, level1: n })} />
        <NumField id="l-l2a" label={t(lang, 'დონე 2A', 'Level 2A')} value={input.level2a} onChange={(n) => setInput({ ...input, level2a: n })} />
        <NumField id="l-l2b" label={t(lang, 'დონე 2B', 'Level 2B')} value={input.level2b} onChange={(n) => setInput({ ...input, level2b: n })} />
        <NumField id="i-in" label={t(lang, 'მოსალოდნელი შემოდინება (30 დღე)', 'Expected inflows (30 days)')} value={input.inflows} onChange={(n) => setInput({ ...input, inflows: n })} />
        <NumField id="o-rs" label={t(lang, 'სტაბილური საცალო დეპოზიტები', 'Stable retail deposits')} value={input.stableRetail} onChange={(n) => setInput({ ...input, stableRetail: n })} />
        <NumField id="o-rl" label={t(lang, 'ნაკლებად სტაბილური საცალო', 'Less stable retail')} value={input.lessStableRetail} onChange={(n) => setInput({ ...input, lessStableRetail: n })} />
        <NumField id="o-op" label={t(lang, 'ოპერაციული (კორპორაციული)', 'Operational (corporate)')} value={input.operational} onChange={(n) => setInput({ ...input, operational: n })} />
        <NumField id="o-nc" label={t(lang, 'არაოპერაციული კორპორაციული', 'Non-operational corporate')} value={input.nonOperational} onChange={(n) => setInput({ ...input, nonOperational: n })} />
        <NumField id="o-fi" label={t(lang, 'ფინანსური ინსტიტუტები', 'Financial institutions')} value={input.financialInstitutions} onChange={(n) => setInput({ ...input, financialInstitutions: n })} />
        <NumField id="o-ot" label={t(lang, 'სხვა გადინება', 'Other outflows')} value={input.otherOutflows} onChange={(n) => setInput({ ...input, otherOutflows: n })} />
      </div>

      <div className={s.ratioRow}>
        <div>
          <span className={s.ratioLabel}>LCR</span>
          <strong className={s.ratioValue}>{Number.isFinite(result.ratio) ? pct(result.ratio, 0) : '∞'}</strong>
        </div>
        <span className={`${s.pill} ${result.meets ? s.pillOk : s.pillNo}`}>
          {result.meets ? t(lang, 'მოთხოვნა დაკმაყოფილებულია', 'Meets 100%') : t(lang, '100%-ზე ნაკლები', 'Below 100%')}
        </span>
      </div>
      <div className={s.barTrack} aria-hidden="true">
        <div className={`${s.barFill} ${result.meets ? s.barOk : s.barNo}`} style={{ width: `${barWidth}%` }} />
        <span className={s.barMark} style={{ left: '40%' }} />
      </div>
      <p className={s.barNote}>{t(lang, 'მარკერი — 100% მოთხოვნა', 'Marker — 100% requirement')}</p>

      <dl className={s.metrics}>
        <Metric label="HQLA" value={fmt(result.hqla, 1)} />
        <Metric label={t(lang, 'გადინება', 'Outflows')} value={fmt(result.outflows, 1)} />
        <Metric label={t(lang, 'შემოდინება', 'Inflows')} value={fmt(result.inflows, 1)} />
        <Metric label={t(lang, 'წმინდა გადინება', 'Net outflows')} value={fmt(result.net, 1)} />
      </dl>
    </Card>
  );
}

/* ───────────────────────── 3. FX position ───────────────────────── */

const POS_CURRENCIES = ['USD', 'EUR'];

export function FxPositionCalculator({ lang }: { lang: Lang }) {
  const [input, setInput] = useState<FxPositionInput>({
    capitalMln: 250,
    totalLimitPct: 20,
    shockPct: 10,
    rows: [
      { assets: 420, liabilities: 395, offBalance: -10, limitPct: 8 },
      { assets: 85, liabilities: 92, offBalance: 0, limitPct: 5 },
      { assets: 12, liabilities: 8, offBalance: 0, limitPct: 2 },
    ],
  });
  const result = useMemo(() => fxPositionCalc(input), [input]);
  const currency = (i: number) => (i < 2 ? POS_CURRENCIES[i] : t(lang, 'სხვა', 'Other'));

  const setRow = (i: number, key: 'assets' | 'liabilities' | 'offBalance' | 'limitPct', value: number) =>
    setInput({
      ...input,
      rows: input.rows.map((r, j) => (j === i ? { ...r, [key]: value } : r)),
    });

  return (
    <Card
      id="fx-position"
      no="03"
      span={7}
      title={t(lang, 'სავალუტო პოზიციის მართვა და ლიმიტები', 'Currency position and limits')}
      desc={t(
        lang,
        'ყოველი კლიენტური კონვერტაცია ცვლის ბანკის პოზიციას. ხაზინა მას აკონტროლებს ლიმიტებით და ხურავს ბანკთაშორის ბაზარზე.',
        'Every customer conversion moves the bank’s position. Treasury controls it with limits and covers it in the interbank market.',
      )}
    >
      <div className={s.fields3}>
        <NumField id="p-cap" label={t(lang, 'რეგულაციური კაპიტალი, მლნ ₾', 'Regulatory capital, GEL m')} value={input.capitalMln} onChange={(n) => setInput({ ...input, capitalMln: n })} step={10} />
        <NumField id="p-tl" label={t(lang, 'ჯამური ლიმიტი, % კაპიტალის', 'Total limit, % of capital')} value={input.totalLimitPct} onChange={(n) => setInput({ ...input, totalLimitPct: n })} step={1} suffix="%" />
        <NumField id="p-sh" label={t(lang, 'კურსის შოკი, %', 'Rate shock, %')} value={input.shockPct} onChange={(n) => setInput({ ...input, shockPct: n })} step={1} suffix="%" />
      </div>

      <div className={s.posTable}>
        <div className={`${s.posHead} ${s.posGrid}`}>
          <span>{t(lang, 'ვალუტა', 'Currency')}</span>
          <span>{t(lang, 'აქტივები', 'Assets')}</span>
          <span>{t(lang, 'ვალდებულებები', 'Liabilities')}</span>
          <span>{t(lang, 'ბალანსგარეშე', 'Off-balance')}</span>
          <span>{t(lang, 'ღია პოზიცია', 'Net')}</span>
          <span>{t(lang, '% კაპიტალის', '% capital')}</span>
          <span>{t(lang, 'ლიმიტი', 'Limit')}</span>
          <span>{t(lang, 'სტატუსი', 'Status')}</span>
        </div>
        {result.rows.map((row, i) => {
          const bar = Math.min(50, Math.abs(row.pctOfCapital) / (input.rows[i]?.limitPct || 1) * 25);
          return (
            <div key={i} className={`${s.posRow} ${s.posGrid}`}>
              <b>{currency(i)}</b>
              <input id={`p-a${i}`} name={`p-a${i}`} aria-label={`${currency(i)} assets`} type="number" step={1} value={input.rows[i]?.assets ?? 0} onChange={(e) => setRow(i, 'assets', Number(e.target.value) || 0)} />
              <input id={`p-l${i}`} name={`p-l${i}`} aria-label={`${currency(i)} liabilities`} type="number" step={1} value={input.rows[i]?.liabilities ?? 0} onChange={(e) => setRow(i, 'liabilities', Number(e.target.value) || 0)} />
              <input id={`p-o${i}`} name={`p-o${i}`} aria-label={`${currency(i)} off-balance`} type="number" step={1} value={input.rows[i]?.offBalance ?? 0} onChange={(e) => setRow(i, 'offBalance', Number(e.target.value) || 0)} />
              <span className="mono">{row.net > 0 ? '+' : row.net < 0 ? '−' : ''}{Math.abs(row.net).toFixed(1)}</span>
              <span className="mono">{row.pctOfCapital.toFixed(1)}%</span>
              <span className="mono">
                <input id={`p-lim${i}`} name={`p-lim${i}`} aria-label={`${currency(i)} limit`} type="number" step={1} value={input.rows[i]?.limitPct ?? 0} onChange={(e) => setRow(i, 'limitPct', Number(e.target.value) || 0)} />
                %
              </span>
              <span className={`${s.pill} ${row.withinLimit ? s.pillOk : s.pillNo}`}>
                {row.withinLimit ? t(lang, 'ლიმიტში', 'Within') : t(lang, 'დარღვევა', 'Breach')}
              </span>
              <div className={s.posBarTrack} aria-hidden="true">
                <span className={s.posBarCenter} />
                <span
                  className={`${s.posBar} ${row.withinLimit ? s.posBarOk : s.posBarNo}`}
                  style={{ width: `${bar}%`, left: row.net >= 0 ? '50%' : `${50 - bar}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>

      <dl className={s.metrics}>
        <Metric label={t(lang, 'ჯამური ღია პოზიცია', 'Total open position')} value={`${fmt(result.total, 1)}${result.total === 0 ? '' : result.long >= result.short ? ' long' : ' short'}`} />
        <Metric label={t(lang, '% კაპიტალის', '% of capital')} value={pct(result.totalPct, 1)} />
        <Metric label={t(lang, 'ლიმიტის ათვისება', 'Limit usage')} value={pct(result.limitUsePct, 0)} tone={result.limitUsePct > 100 ? 'neg' : 'pos'} />
        <Metric label={t(lang, 'შოკის შედეგი, მლნ ₾', 'Shock impact, GEL m')} value={`${result.impact >= 0 ? '+' : '−'}${fmt(Math.abs(result.impact), 2)}`} tone={result.impact >= 0 ? 'pos' : 'neg'} />
        <Metric label={t(lang, 'ლიმიტი, მლნ ₾', 'Limit, GEL m')} value={fmt(result.limitAmount, 1)} />
      </dl>
    </Card>
  );
}

/* ───────────────────────── 4. FX spread ───────────────────────── */

export function FxSpreadCalculator({ lang }: { lang: Lang }) {
  const [input, setInput] = useState<FxSpreadInput>({
    mid: 2.7,
    bid: 2.68,
    ask: 2.725,
    amount: 10000,
    monthlyVolumeMln: 50,
  });
  const result = useMemo(() => fxSpreadCalc(input), [input]);

  return (
    <Card
      id="fx-calc"
      no="04"
      span={5}
      title={t(lang, 'სპრედის კალკულატორი', 'Spread calculator')}
      desc={t(lang, 'კურსები სამაგალითოა და არ ასახავს მიმდინარე ბაზარს.', 'Rates are examples and do not reflect the current market.')}
    >
      <div className={s.fields}>
        <NumField id="f-mid" label={t(lang, 'საშუალო საბაზრო კურსი USD/GEL', 'Mid market rate USD/GEL')} value={input.mid} onChange={(n) => setInput({ ...input, mid: n })} step={0.0001} />
        <NumField id="f-buy" label={t(lang, 'ბანკის ყიდვის კურსი (bid)', 'Bank buy rate (bid)')} value={input.bid} onChange={(n) => setInput({ ...input, bid: n })} step={0.0001} />
        <NumField id="f-sell" label={t(lang, 'ბანკის გაყიდვის კურსი (ask)', 'Bank sell rate (ask)')} value={input.ask} onChange={(n) => setInput({ ...input, ask: n })} step={0.0001} />
        <NumField id="f-amt" label={t(lang, 'კონვერტაციის თანხა, USD', 'Conversion amount, USD')} value={input.amount} onChange={(n) => setInput({ ...input, amount: n })} step={1000} />
        <NumField id="f-vol" label={t(lang, 'თვიური ბრუნვა, მლნ USD', 'Monthly volume, USD m')} value={input.monthlyVolumeMln} onChange={(n) => setInput({ ...input, monthlyVolumeMln: n })} step={1} />
      </div>

      {result ? (
        <>
          <dl className={s.metrics}>
            <Metric label={t(lang, 'სპრედი', 'Spread')} value={result.spread.toFixed(4)} />
            <Metric label={t(lang, 'სპრედი, %', 'Spread, %')} value={pct(result.spreadPct, 2)} />
            <Metric label={t(lang, 'ბაზისური პუნქტი', 'Basis points')} value={String(result.bps)} />
            <Metric label={t(lang, 'ხარჯი კლიენტს (ყიდვა)', 'Customer cost (buy)')} value={money(result.conversionCost)} tone="neg" />
            <Metric label={t(lang, 'თვიური შემოსავალი', 'Monthly income')} value={money(result.bankIncome)} tone="pos" />
          </dl>
          <FxLadder result={result} lang={lang} />
          <div className={s.twoCols}>
            <div className={s.miniTable}>
              <h3>{t(lang, 'კლიენტი ყიდულობს USD-ს', 'Customer buys USD')}</h3>
              <div><span>{t(lang, 'თანხა', 'Amount')}</span><b className="mono">${fmt(input.amount, 0)}</b></div>
              <div><span>{t(lang, 'გადაიხდის ₾ (ask)', 'Pays GEL (ask)')}</span><b className="mono">{money(result.buyPay)}</b></div>
              <div><span>{t(lang, 'mid-ით იქნებოდა', 'At mid')}</span><b className="mono">{money(result.buyMid)}</b></div>
            </div>
            <div className={s.miniTable}>
              <h3>{t(lang, 'კლიენტი ყიდის USD-ს', 'Customer sells USD')}</h3>
              <div><span>{t(lang, 'თანხა', 'Amount')}</span><b className="mono">${fmt(input.amount, 0)}</b></div>
              <div><span>{t(lang, 'მიიღებს ₾ (bid)', 'Receives GEL (bid)')}</span><b className="mono">{money(result.sellReceive)}</b></div>
              <div><span>{t(lang, 'mid-ით იქნებოდა', 'At mid')}</span><b className="mono">{money(result.sellMid)}</b></div>
            </div>
          </div>
        </>
      ) : (
        <p className={s.error}>{t(lang, 'ყიდვის კურსი გაყიდვის კურსზე დაბალი უნდა იყოს.', 'Buy rate must be below sell rate.')}</p>
      )}
    </Card>
  );
}

/* ───────────────────────── 5. option payoff ───────────────────────── */

const STRATEGIES: { id: OptionStrategy; ka: string; en: string }[] = [
  { id: 'lc', ka: 'ქოლის ყიდვა', en: 'Long call' },
  { id: 'lp', ka: 'ფუთის ყიდვა', en: 'Long put' },
  { id: 'sc', ka: 'ქოლის გაყიდვა', en: 'Short call' },
  { id: 'sp', ka: 'ფუთის გაყიდვა', en: 'Short put' },
  { id: 'lf', ka: 'ფორვარდი (ყიდვა)', en: 'Long forward' },
  { id: 'sf', ka: 'ფორვარდი (გაყიდვა)', en: 'Short forward' },
];

export function OptionCalculator({ lang }: { lang: Lang }) {
  const [input, setInput] = useState<OptionInput>({ spot: 100, strike: 105, days: 180, ratePct: 8, volPct: 25 });
  const [strategy, setStrategy] = useState<OptionStrategy>('lc');
  const result = useMemo(() => optionResult(input, strategy), [input, strategy]);

  return (
    <Card
      id="calculator"
      no="05"
      span={7}
      title={t(lang, 'შედეგის კალკულატორი', 'Payoff calculator')}
      desc={t(
        lang,
        'ოფციონის პრემია ითვლება ბლეკ-შოულზის მოდელით (ევროპული ოფციონი, დივიდენდის გარეშე).',
        'Option premiums use the Black–Scholes model (European option, no dividends).',
      )}
    >
      <div className={s.strategyGrid} role="group" aria-label={t(lang, 'სტრატეგია', 'Strategy')}>
        {STRATEGIES.map((x) => (
          <button
            key={x.id}
            type="button"
            className={`${s.strategy} ${strategy === x.id ? s.strategyOn : ''}`}
            aria-pressed={strategy === x.id}
            onClick={() => setStrategy(x.id)}
          >
            {t(lang, x.ka, x.en)}
          </button>
        ))}
      </div>

      <div className={s.fields}>
        <NumField id="in-s" label={t(lang, 'აქტივის ფასი S₀', 'Spot price S₀')} value={input.spot} onChange={(n) => setInput({ ...input, spot: n })} step={1} />
        <NumField id="in-k" label={t(lang, 'შესრულების ფასი K', 'Strike K')} value={input.strike} onChange={(n) => setInput({ ...input, strike: n })} step={1} />
        <NumField id="in-t" label={t(lang, 'ვადა, დღე', 'Term, days')} value={input.days} onChange={(n) => setInput({ ...input, days: n })} step={1} />
        <NumField id="in-r" label={t(lang, 'ურისკო განაკვეთი, %', 'Risk-free rate, %')} value={input.ratePct} onChange={(n) => setInput({ ...input, ratePct: n })} step={0.1} suffix="%" />
        <NumField id="in-v" label={t(lang, 'ვოლატილობა σ, %', 'Volatility σ, %')} value={input.volPct} onChange={(n) => setInput({ ...input, volPct: n })} step={1} suffix="%" />
      </div>

      {result ? (
        <>
          <dl className={s.metrics}>
            <Metric label={t(lang, 'პრემია', 'Premium')} value={result.forward ? `0.00 (F=${fmt(result.forward, 2)})` : fmt(result.premium, 2)} />
            <Metric label={t(lang, 'უზარალობის წერტ.', 'Breakeven')} value={result.breakeven.map((b) => b.toFixed(2)).join(' / ')} />
            <Metric label={t(lang, 'მაქს. მოგება', 'Max profit')} value={result.max === Infinity ? '∞' : `+${fmt(result.max, 2)}`} tone="pos" />
            <Metric label={t(lang, 'მაქს. ზარალი', 'Max loss')} value={result.min === -Infinity ? '−∞' : `−${fmt(result.min, 2)}`} tone="neg" />
            <Metric label={`${t(lang, 'დელტა', 'Delta')} Δ`} value={`${result.delta >= 0 ? '+' : '−'}${Math.abs(result.delta).toFixed(3)}`} />
          </dl>
          <PayoffChart result={result} input={input} lang={lang} />
        </>
      ) : (
        <p className={s.error}>{t(lang, 'შეიყვანე დადებითი S, K, ვადა და ვოლატილობა.', 'Enter positive S, K, term and volatility.')}</p>
      )}
    </Card>
  );
}

/* ───────────────────────── 6. forward ───────────────────────── */

export function ForwardCalculator({ lang }: { lang: Lang }) {
  const [direction, setDirection] = useState<ForwardDirection>('buy');
  const [input, setInput] = useState<Omit<ForwardInput, 'direction'>>({
    spot: 2.7,
    gelRatePct: 8,
    usdRatePct: 4.5,
    days: 180,
    amount: 100000,
    bankQuote: 2.77,
  });
  const result = useMemo(() => forwardCalc({ ...input, direction }), [input, direction]);
  const buy = direction === 'buy';

  return (
    <Card
      id="fwd-pricing"
      no="06"
      span={5}
      title={t(lang, 'როგორ ითვლება ფორვარდის ფასი', 'How a forward is priced')}
      desc={t(
        lang,
        'ფორვარდი პროგნოზი არ არის. მისი ფასი ორი ვალუტის საპროცენტო განაკვეთების სხვაობიდან გამოდის.',
        'A forward is not a forecast. Its price comes from the interest rate difference between two currencies.',
      )}
    >
      <div className={s.segmented} role="group" aria-label={t(lang, 'მიმართულება', 'Direction')}>
        <button type="button" className={buy ? s.segOn : ''} aria-pressed={buy} onClick={() => setDirection('buy')}>
          {t(lang, 'ვყიდულობ დოლარს', 'I buy USD')}
        </button>
        <button type="button" className={!buy ? s.segOn : ''} aria-pressed={!buy} onClick={() => setDirection('sell')}>
          {t(lang, 'ვყიდი დოლარს', 'I sell USD')}
        </button>
      </div>

      <div className={s.fields}>
        <NumField id="fw-s" label={t(lang, 'სპოტ კურსი USD/GEL', 'Spot USD/GEL')} value={input.spot} onChange={(n) => setInput({ ...input, spot: n })} step={0.0001} />
        <NumField id="fw-rd" label={t(lang, 'ლარის განაკვეთი, %', 'GEL rate, %')} value={input.gelRatePct} onChange={(n) => setInput({ ...input, gelRatePct: n })} step={0.1} suffix="%" />
        <NumField id="fw-rf" label={t(lang, 'დოლარის განაკვეთი, %', 'USD rate, %')} value={input.usdRatePct} onChange={(n) => setInput({ ...input, usdRatePct: n })} step={0.1} suffix="%" />
        <NumField id="fw-d" label={t(lang, 'ვადა, დღე', 'Term, days')} value={input.days} onChange={(n) => setInput({ ...input, days: n })} step={1} />
        <NumField id="fw-n" label={t(lang, 'თანხა, USD', 'Amount, USD')} value={input.amount} onChange={(n) => setInput({ ...input, amount: n })} step={10000} />
        <NumField id="fw-b" label={t(lang, 'ბანკის შეთავაზება (არასავალდებულო)', 'Bank quote (optional)')} value={input.bankQuote ?? 0} onChange={(n) => setInput({ ...input, bankQuote: n })} step={0.0001} />
      </div>

      {result ? (
        <>
          <dl className={s.metrics}>
            <Metric label={t(lang, 'ფორვარდული კურსი', 'Forward rate')} value={fmt(result.forward, 4)} tone="accent" />
            <Metric label={t(lang, 'ფორვარდული პუნქტები', 'Forward points')} value={String(Math.round(result.points))} />
            <Metric label={t(lang, 'პრემია, % წლიური', 'Premium, % p.a.')} value={pct(result.annualPct, 2)} />
            <Metric label={t(lang, 'ბანკის მარჟა', 'Bank margin')} value={result.bankMargin == null ? '–' : `${result.bankMargin >= 0 ? '+' : '−'}${Math.abs(result.bankMargin).toFixed(4)} (${result.bankBp ?? 0} bp)`} tone={result.bankMargin != null && result.bankMargin > 0 ? 'neg' : ''} />
            <Metric label={buy ? t(lang, 'ზედმეტი გადახდა, ₾', 'Overpayment, GEL') : t(lang, 'ნაკლებად მიღებული, ₾', 'Shortfall, GEL')} value={result.overpayment == null ? '–' : money(Math.abs(result.overpayment))} tone={result.overpayment != null && result.overpayment < 0 ? 'pos' : 'neg'} />
          </dl>

          <ol className={s.steps}>
            <li><span>{t(lang, '1. ლარის ზრდის კოეფიციენტი (1 + r × d/365)', '1. GEL growth factor (1 + r × d/365)')}</span><b className="mono">{result.gelFactor.toFixed(6)}</b></li>
            <li><span>{t(lang, '2. დოლარის ზრდის კოეფიციენტი (1 + r × d/360)', '2. USD growth factor (1 + r × d/360)')}</span><b className="mono">{result.usdFactor.toFixed(6)}</b></li>
            <li><span>3. F = S × (1) / (2)</span><b className="mono">{input.spot.toFixed(4)} × {(result.gelFactor / result.usdFactor).toFixed(6)} = {result.forward.toFixed(4)}</b></li>
            <li><span>{t(lang, '4. ფორვარდული პუნქტები (F − S) × 10 000', '4. Forward points (F − S) × 10,000')}</span><b className="mono">{Math.round(result.points)}</b></li>
            <li><span>{buy ? t(lang, '5. გადასახდელი ლარი ფორვარდით', '5. GEL you pay at the forward') : t(lang, '5. მისაღები ლარი ფორვარდით', '5. GEL you receive at the forward')}</span><b className="mono">{money(result.gelAmount)}</b></li>
            {(input.bankQuote ?? 0) > 0 ? (
              <li><span>{buy ? t(lang, '6. ბანკის კურსით გადაიხდით', '6. At the bank quote you pay') : t(lang, '6. ბანკის კურსით მიიღებთ', '6. At the bank quote you receive')}</span><b className="mono">{money((input.amount ?? 0) * (input.bankQuote ?? 0))}</b></li>
            ) : null}
          </ol>
        </>
      ) : (
        <p className={s.error}>{t(lang, 'სპოტი და ვადა დადებითი უნდა იყოს.', 'Spot and term must be positive.')}</p>
      )}
    </Card>
  );
}

/* ───────────────────────── 7. swap ───────────────────────── */

export function SwapCalculator({ lang }: { lang: Lang }) {
  const [input, setInput] = useState<SwapInput>({
    tenorYears: 5,
    notional: 10_000_000,
    fixedRatePct: 7,
    zeroRates: [8, 7.8, 7.6, 7.5, 7.4],
  });
  const result = useMemo(() => swapCalc(input), [input]);

  const setZero = (i: number, n: number) => {
    const next = [...input.zeroRates];
    next[i] = n;
    setInput({ ...input, zeroRates: next });
  };

  return (
    <Card
      id="swap-pricing"
      no="07"
      span={12}
      title={t(lang, 'როგორ ითვლება სვოპის ფასი', 'How a swap is priced')}
      desc={t(
        lang,
        'სვოპის ფასი არის ფიქსირებული განაკვეთი, რომლითაც ორივე მხარის მომავალი გადახდების დღევანდელი ღირებულება თანაბარია.',
        'A swap’s price is the fixed rate that makes the present value of both sides’ future payments equal.',
      )}
    >
      <div className={s.fields3}>
        <NumField id="sw-t" label={t(lang, 'ვადა, წელი', 'Tenor, years')} value={input.tenorYears} onChange={(n) => setInput({ ...input, tenorYears: n })} step={1} />
        <NumField id="sw-n" label={t(lang, 'ნომინალი, ₾', 'Notional, GEL')} value={input.notional} onChange={(n) => setInput({ ...input, notional: n })} step={100000} />
        <NumField id="sw-k" label={t(lang, 'ხელშეკრულების ფიქსირებული განაკვეთი, %', 'Contract fixed rate, %')} value={input.fixedRatePct} onChange={(n) => setInput({ ...input, fixedRatePct: n })} step={0.1} suffix="%" />
      </div>

      <div className={s.zeroTable}>
        <div className={s.zeroHead}><span>{t(lang, 'წელი', 'Year')}</span><span>{t(lang, 'ნულკუპონიანი განაკვეთი, %', 'Zero rate, %')}</span><span>DF</span><span className={s.muted}>{t(lang, 'წონა', 'Weight')}</span></div>
        {input.zeroRates.map((z, i) => (
          <div key={i} className={s.zeroRow}>
            <span className="mono">{i + 1}</span>
            <input id={`sw-z${i + 1}`} name={`sw-z${i + 1}`} aria-label={`zero rate ${i + 1}`} type="number" step={0.1} value={z} onChange={(e) => setZero(i, Number(e.target.value) || 0)} />
            <span className="mono">{i < result.tenor ? result.discountFactors[i]?.toFixed(4) : <span className={s.dim}>{result.discountFactors[i]?.toFixed(4)}</span>}</span>
            <span className={`${s.dfBar} ${i < result.tenor ? '' : s.dim}`} style={{ width: `${(result.discountFactors[i] ?? 0) * 100}%` }} />
          </div>
        ))}
      </div>

      <dl className={s.metrics}>
        <Metric label={t(lang, 'სვოპის განაკვეთი', 'Swap rate')} value={pct(result.swapRate * 100, 3)} tone="accent" />
        <Metric label={t(lang, 'ანუიტეტი Σ τ·DF', 'Annuity Σ τ·DF')} value={result.annuity.toFixed(4)} />
        <Metric label={t(lang, 'MTM, ფიქს. გადამხდელი', 'MTM, fixed payer')} value={`${result.mtm >= 0 ? '+' : '−'}${money(Math.abs(result.mtm))}`} tone={result.mtm >= 0 ? 'pos' : 'neg'} />
        <Metric label={t(lang, 'MTM, ფიქს. მიმღები', 'MTM, fixed receiver')} value={`${-result.mtm >= 0 ? '+' : '−'}${money(Math.abs(result.mtm))}`} tone={-result.mtm >= 0 ? 'pos' : 'neg'} />
      </dl>
    </Card>
  );
}
