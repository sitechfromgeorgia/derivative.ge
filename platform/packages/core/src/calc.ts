/**
 * Educational treasury calculators ported 1:1 from the public landing page.
 * Formulas are intentionally identical to the static site; display rounding
 * happens in the UI, not here.
 */

export type OptionStrategy = 'lc' | 'lp' | 'sc' | 'sp' | 'lf' | 'sf';

export interface OptionInput {
  spot: number;
  strike: number;
  days: number;
  ratePct: number;
  volPct: number;
}

export interface OptionResult {
  premium: number;
  breakeven: number[];
  max: number;
  min: number;
  delta: number;
  forward?: number;
  payoff: (price: number) => number;
}

export function normCdf(x: number): number {
  // Abramowitz–Stegun 7.1.26 via erf, same approximation as the site.
  // N(x) = 0.5 * (1 + erf(x / sqrt(2))).
  const z = x / Math.SQRT2;
  const sign = z < 0 ? -1 : 1;
  const ax = Math.abs(z);
  const t = 1 / (1 + 0.3275911 * ax);
  const y =
    1 -
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t +
      0.254829592) *
      t *
      Math.exp(-ax * ax);
  return 0.5 * (1 + sign * y);
}

export function blackScholes(S: number, K: number, T: number, r: number, v: number) {
  const sq = v * Math.sqrt(T);
  const d1 = (Math.log(S / K) + (r + (v * v) / 2) * T) / sq;
  const d2 = d1 - sq;
  const df = Math.exp(-r * T);
  return {
    call: S * normCdf(d1) - K * df * normCdf(d2),
    put: K * df * normCdf(-d2) - S * normCdf(-d1),
    nd1: normCdf(d1),
  };
}

export function optionResult(input: OptionInput, strategy: OptionStrategy): OptionResult | null {
  const { spot: S, strike: K, days, ratePct, volPct } = input;
  const T = days / 365;
  const r = ratePct / 100;
  const v = volPct / 100;
  if (!(S > 0 && K > 0 && T > 0 && v > 0)) return null;

  const p = blackScholes(S, K, T, r, v);
  const inf = Infinity;

  switch (strategy) {
    case 'lc': {
      const premium = p.call;
      return {
        premium,
        breakeven: [K + premium],
        max: inf,
        min: -premium,
        delta: p.nd1,
        payoff: (x) => Math.max(x - K, 0) - premium,
      };
    }
    case 'sc': {
      const premium = p.call;
      return {
        premium,
        breakeven: [K + premium],
        max: premium,
        min: -inf,
        delta: -p.nd1,
        payoff: (x) => premium - Math.max(x - K, 0),
      };
    }
    case 'lp': {
      const premium = p.put;
      return {
        premium,
        breakeven: [K - premium],
        max: K - premium,
        min: -premium,
        delta: p.nd1 - 1,
        payoff: (x) => Math.max(K - x, 0) - premium,
      };
    }
    case 'sp': {
      const premium = p.put;
      return {
        premium,
        breakeven: [K - premium],
        max: premium,
        min: -(K - premium),
        delta: 1 - p.nd1,
        payoff: (x) => premium - Math.max(K - x, 0),
      };
    }
    case 'lf': {
      const forward = S * Math.exp(r * T);
      return {
        premium: 0,
        breakeven: [K],
        max: inf,
        min: -K,
        delta: 1,
        forward,
        payoff: (x) => x - K,
      };
    }
    case 'sf': {
      const forward = S * Math.exp(r * T);
      return {
        premium: 0,
        breakeven: [K],
        max: K,
        min: -inf,
        delta: -1,
        forward,
        payoff: (x) => K - x,
      };
    }
  }
}

export interface LcrInput {
  level1: number;
  level2a: number;
  level2b: number;
  inflows: number;
  stableRetail: number;
  lessStableRetail: number;
  operational: number;
  nonOperational: number;
  financialInstitutions: number;
  otherOutflows: number;
}

export interface LcrResult {
  hqla: number;
  outflows: number;
  inflows: number;
  net: number;
  ratio: number;
  meets: boolean;
}

export function lcrCalc(i: LcrInput): LcrResult {
  const l1 = Math.max(0, i.level1);
  const l2aRaw = Math.max(0, i.level2a) * 0.85;
  let l2b = Math.max(0, i.level2b) * 0.5;
  l2b = Math.min(l2b, (15 / 85) * (l1 + l2aRaw));
  const l2 = Math.min(l2aRaw + l2b, (2 / 3) * l1);
  const hqla = l1 + l2;

  const outflows =
    Math.max(0, i.stableRetail) * 0.05 +
    Math.max(0, i.lessStableRetail) * 0.1 +
    Math.max(0, i.operational) * 0.25 +
    Math.max(0, i.nonOperational) * 0.4 +
    Math.max(0, i.financialInstitutions) +
    Math.max(0, i.otherOutflows);

  const inflows = Math.min(Math.max(0, i.inflows), 0.75 * outflows);
  const net = outflows - inflows;
  const ratio = net > 0 ? (hqla / net) * 100 : Infinity;
  return { hqla, outflows, inflows, net, ratio, meets: ratio >= 100 };
}

export interface CashInput {
  dailyWithdrawals: number;
  costPerDelivery: number;
  opportunityPct: number;
  capacity: number;
  safetyDays: number;
  currentIntervalDays: number;
  units: number;
}

export interface CashResult {
  orderQty: number;
  days: number;
  cost: number;
  currentCost: number | null;
  saving: number | null;
}

export function cashCalc(i: CashInput): CashResult | null {
  const d = Math.max(0, i.dailyWithdrawals);
  const f = Math.max(0, i.costPerDelivery);
  const rate = Math.max(0, i.opportunityPct) / 100;
  const cap = Math.max(0, i.capacity);
  const safetyDays = Math.max(0, i.safetyDays);
  const n = Math.max(0, i.currentIntervalDays);
  const k = i.units || 1;
  if (!(d > 0 && f > 0 && rate > 0)) return null;

  const annual = d * 365;
  const safety = d * safetyDays;
  const cost = (q: number) => (annual / q) * f + (q / 2 + safety) * rate;

  const eoq = Math.sqrt((2 * annual * f) / rate);
  const maxQ = cap > safety ? cap - safety : eoq;
  const q = Math.min(eoq, maxQ);
  const qc = Math.min(d * n, maxQ);
  const current = n > 0 ? cost(qc) : null;
  const saving = current === null ? null : Math.max(0, (current - cost(q)) * k);

  return {
    orderQty: q,
    days: q / d,
    cost: cost(q),
    currentCost: current,
    saving,
  };
}

export interface FxPositionRow {
  assets: number;
  liabilities: number;
  offBalance: number;
  limitPct: number;
}

export interface FxPositionInput {
  capitalMln: number;
  totalLimitPct: number;
  shockPct: number;
  rows: FxPositionRow[];
}

export interface FxPositionRowResult extends FxPositionRow {
  net: number;
  pctOfCapital: number;
  withinLimit: boolean;
}

export interface FxPositionResult {
  rows: FxPositionRowResult[];
  long: number;
  short: number;
  total: number;
  totalPct: number;
  limitUsePct: number;
  impact: number;
  limitAmount: number;
}

export function fxPositionCalc(i: FxPositionInput): FxPositionResult {
  const cap = Math.max(0, i.capitalMln);
  const shock = i.shockPct / 100;
  let long = 0;
  let short = 0;
  let impact = 0;

  const rows = i.rows.map((r) => {
    const net = r.assets - r.liabilities + r.offBalance;
    const pct = cap > 0 ? (net / cap) * 100 : 0;
    if (net > 0) long += net;
    else short += -net;
    impact += net * shock;
    return {
      ...r,
      net,
      pctOfCapital: pct,
      withinLimit: Math.abs(pct) <= r.limitPct,
    };
  });

  const total = Math.max(long, short);
  const totalPct = cap > 0 ? (total / cap) * 100 : 0;
  const limitUsePct = i.totalLimitPct > 0 ? (totalPct / i.totalLimitPct) * 100 : 0;
  return {
    rows,
    long,
    short,
    total,
    totalPct,
    limitUsePct,
    impact,
    limitAmount: (cap * i.totalLimitPct) / 100,
  };
}

export interface FxSpreadInput {
  mid: number;
  bid: number;
  ask: number;
  amount: number;
  monthlyVolumeMln: number;
}

export interface FxSpreadResult {
  mid: number;
  bid: number;
  ask: number;
  spread: number;
  spreadPct: number;
  bps: number;
  conversionCost: number;
  bankIncome: number;
  buyPay: number;
  buyMid: number;
  sellReceive: number;
  sellMid: number;
}

export function fxSpreadCalc(i: FxSpreadInput): FxSpreadResult | null {
  const { mid, bid, ask } = i;
  if (!(mid > 0 && bid > 0 && ask > 0) || bid > ask) return null;
  const amount = Math.max(0, i.amount);
  const spread = ask - bid;
  const spreadPct = (spread / mid) * 100;
  return {
    mid,
    bid,
    ask,
    spread,
    spreadPct,
    bps: Math.round(spreadPct * 100),
    conversionCost: amount * (ask - mid),
    bankIncome: Math.max(0, i.monthlyVolumeMln) * 1e6 * (spread / 2),
    buyPay: amount * ask,
    buyMid: amount * mid,
    sellReceive: amount * bid,
    sellMid: amount * mid,
  };
}

export type ForwardDirection = 'buy' | 'sell';

export interface ForwardInput {
  spot: number;
  gelRatePct: number;
  usdRatePct: number;
  days: number;
  amount: number;
  bankQuote?: number;
  direction: ForwardDirection;
}

export interface ForwardResult {
  gelFactor: number;
  usdFactor: number;
  forward: number;
  points: number;
  annualPct: number;
  gelAmount: number;
  bankMargin: number | null;
  bankBp: number | null;
  overpayment: number | null;
}

export function forwardCalc(i: ForwardInput): ForwardResult | null {
  const { spot: S, days: d } = i;
  if (!(S > 0 && d > 0)) return null;
  const rd = i.gelRatePct / 100;
  const rf = i.usdRatePct / 100;
  const gd = 1 + (rd * d) / 365;
  const gf = 1 + (rf * d) / 360;
  const F = (S * gd) / gf;
  const points = (F - S) * 1e4;
  const annualPct = (F / S - 1) * (365 / d) * 100;
  const n = Math.max(0, i.amount);
  const bq = i.bankQuote ?? 0;
  const margin = bq > 0 ? (i.direction === 'buy' ? bq - F : F - bq) : null;
  return {
    gelFactor: gd,
    usdFactor: gf,
    forward: F,
    points,
    annualPct,
    gelAmount: n * F,
    bankMargin: margin,
    bankBp: margin === null ? null : Math.round((margin / F) * 1e4),
    overpayment: margin === null ? null : margin * n,
  };
}

export interface SwapInput {
  tenorYears: number;
  notional: number;
  fixedRatePct: number;
  zeroRates: number[];
}

export interface SwapResult {
  tenor: number;
  discountFactors: number[];
  annuity: number;
  swapRate: number;
  mtm: number;
}

export function swapCalc(i: SwapInput): SwapResult {
  const T = Math.max(1, Math.min(5, Math.round(i.tenorYears)));
  const N = i.notional;
  const K = i.fixedRatePct / 100;
  const discountFactors: number[] = [];
  let annuity = 0;
  let dfT = 1;

  for (let y = 1; y <= 5; y++) {
    const z = (i.zeroRates[y - 1] ?? 0) / 100;
    const df = 1 / Math.pow(1 + z, y);
    discountFactors.push(df);
    if (y <= T) {
      annuity += df;
      dfT = df;
    }
  }

  const swapRate = (1 - dfT) / annuity;
  return {
    tenor: T,
    discountFactors,
    annuity,
    swapRate,
    mtm: (swapRate - K) * annuity * N,
  };
}
