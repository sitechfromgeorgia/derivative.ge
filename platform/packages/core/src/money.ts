import { Decimal } from 'decimal.js';

/** ISO 4217 minor-unit precision. Extend as new currencies are enabled. */
export const CURRENCY_PRECISION: Record<string, number> = {
  GEL: 2,
  USD: 2,
  EUR: 2,
  GBP: 2,
  CHF: 2,
  TRY: 2,
  CNY: 2,
  RUB: 2,
  JPY: 0,
  KWD: 3,
  BHD: 3,
  OMR: 3,
};

export function currencyPrecision(code: string): number {
  return CURRENCY_PRECISION[code.toUpperCase()] ?? 2;
}

/**
 * Parse a human-entered amount. Handles:
 *   12 400,50 · 12,400.50 · 1.234.567,89 · (1 200,00) · -1 200,00 · 1 200.00 USD
 * Rules: the last separator wins as decimal separator when both are present;
 * a single separator followed by 1–2 digits is decimal, otherwise thousands.
 */
export function parseMoney(input: string, currency = 'GEL'): Decimal | null {
  let s = String(input).trim();
  if (!s) return null;
  let negative = false;
  if (/^\(.*\)$/.test(s)) {
    negative = true;
    s = s.slice(1, -1).trim();
  }
  s = s.replace(/[\s\u00A0\u202F]/g, '');
  s = s.replace(/[^\d.,\-+]/g, '');
  if (s.startsWith('-')) {
    negative = true;
    s = s.slice(1);
  }
  if (s.startsWith('+')) s = s.slice(1);
  if (!/^\d[\d.,]*$/.test(s)) return null;

  const lastComma = s.lastIndexOf(',');
  const lastDot = s.lastIndexOf('.');
  let normalized: string;

  if (lastComma === -1 && lastDot === -1) {
    normalized = s;
  } else if (lastComma !== -1 && lastDot !== -1) {
    const decimalSep = lastComma > lastDot ? ',' : '.';
    const thousandsSep = decimalSep === ',' ? '.' : ',';
    normalized = s.split(thousandsSep).join('').replace(decimalSep, '.');
  } else {
    const sep = lastComma !== -1 ? ',' : '.';
    const idx = s.lastIndexOf(sep);
    const digitsAfter = s.length - idx - 1;
    const occurrences = s.split(sep).length - 1;
    if (digitsAfter >= 1 && digitsAfter <= 2 && occurrences >= 1) {
      // Decimal separator (allow 0–2 decimals; 3+ is treated as thousands).
      normalized = s.split(sep).join('.').replace(/\.(?=.*\.)/g, '');
    } else {
      // Thousands separator.
      normalized = s.split(sep).join('');
    }
  }

  // Normalize a possible decimal comma left from the mixed branch.
  normalized = normalized.replace(/,/g, '.');
  try {
    const d = new Decimal(normalized);
    if (!d.isFinite()) return null;
    const rounded = d.toDecimalPlaces(currencyPrecision(currency), Decimal.ROUND_HALF_UP);
    return negative ? rounded.negated() : rounded;
  } catch {
    return null;
  }
}

/** Format with thin spaces and the currency code before the amount. */
export function formatMoney(value: Decimal.Value, currency = 'GEL'): string {
  const p = currencyPrecision(currency);
  const d = new Decimal(value).toDecimalPlaces(p, Decimal.ROUND_HALF_UP);
  const fixed = d.toFixed(p);
  const [intPart = '0', frac] = fixed.split('.');
  const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, '\u202F');
  return `${currency} ${d.isNegative() ? '-' : ''}${grouped}${frac ? '.' + frac : ''}`;
}

export function money(value: Decimal.Value): Decimal {
  return new Decimal(value);
}

export function sumMoney(values: Decimal.Value[]): Decimal {
  return values.reduce<Decimal>((acc, v) => acc.plus(v), new Decimal(0));
}

/**
 * Pro-rata allocation with largest-remainder rounding to `precision` decimals.
 * Guarantees Σ allocations === total exactly (in minor units).
 */
export function allocateProRata(
  total: Decimal.Value,
  weights: Decimal.Value[],
  precision = 2,
): Decimal[] {
  const t = new Decimal(total).toDecimalPlaces(precision, Decimal.ROUND_HALF_UP);
  if (weights.length === 0) return [];
  const w = weights.map((x) => new Decimal(x));
  const wSum = w.reduce<Decimal>((a, b) => a.plus(b), new Decimal(0));
  if (wSum.isZero() || wSum.isNegative()) throw new Error('weights must sum to a positive number');

  const unit = new Decimal(10).pow(-precision);
  const totalUnits = t.div(unit).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber();
  const raw = w.map((x) => x.div(wSum).times(totalUnits));
  const floors = raw.map((x) => Math.floor(x.toNumber()));
  let residual = totalUnits - floors.reduce((a, b) => a + b, 0);

  const order = raw
    .map((x, i) => ({ i, frac: x.minus(Math.floor(x.toNumber())).toNumber() }))
    .sort((a, b) => b.frac - a.frac || a.i - b.i);

  for (let k = 0; residual > 0; k = (k + 1) % order.length, residual--) {
    floors[order[k]!.i]! += 1;
  }

  return floors.map((units) => new Decimal(units).times(unit).toDecimalPlaces(precision));
}
