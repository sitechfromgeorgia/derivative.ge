import { Decimal } from 'decimal.js';

export const NBG_CODES = ['USD', 'EUR', 'GBP', 'TRY', 'RUB', 'CHF'] as const;
export type NbgCode = (typeof NBG_CODES)[number];

export type Rate = {
  code: string;
  quantity: number;
  rate: number;
  diff: number | null;
};

export type RatesPayload = {
  date: string;
  source: 'nbg.gov.ge';
  items: Rate[];
};

const CODE_SET = new Set<string>(NBG_CODES);

function isIsoDate(s: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(s);
}

/** Parse the NBG JSON endpoint (array with one block). */
export function parseNbgJson(text: string): RatesPayload {
  const data = JSON.parse(text) as Array<{ date?: string; currencies?: Array<Record<string, unknown>> }>;
  const block = Array.isArray(data) ? data[0] : undefined;
  const list = block?.currencies ?? [];
  const items: Rate[] = list
    .map((c) => ({
      code: String(c.code ?? '').toUpperCase(),
      quantity: Number(c.quantity ?? 1) || 1,
      rate: Number(c.rate),
      diff: c.diff === undefined || c.diff === null ? null : Number(c.diff),
    }))
    .filter((r) => CODE_SET.has(r.code) && Number.isFinite(r.rate) && r.rate > 0);
  if (!items.length) throw new Error('NBG JSON returned no supported rates');
  items.sort((a, b) => NBG_CODES.indexOf(a.code as NbgCode) - NBG_CODES.indexOf(b.code as NbgCode));
  const rawDate = String((list[0]?.validFromDate as string) || block?.date || '');
  const date = rawDate.slice(0, 10);
  if (!isIsoDate(date)) throw new Error(`NBG JSON returned an invalid date: ${rawDate}`);
  return { date, source: 'nbg.gov.ge', items };
}

const tag = (block: string, name: string): string => {
  const m = block.match(new RegExp(`<${name}>([^<]*)</${name}>`));
  return m ? m[1]! : '';
};

/** Parse the NBG SOAP fallback (services.nbg.gov.ge GetCurrentRates). */
export function parseNbgSoap(xml: string): RatesPayload {
  const items: Rate[] = [];
  let date = '';
  const re = /<CurrencyRate>([\s\S]*?)<\/CurrencyRate>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml))) {
    const block = m[1]!;
    const code = tag(block, 'Code').toUpperCase();
    const quantity = Number(tag(block, 'Quantity') || 1) || 1;
    const rate = Number(tag(block, 'Rate'));
    const diffRaw = tag(block, 'Diff');
    const diff = diffRaw === '' ? null : Number(diffRaw);
    const valid = tag(block, 'ValidFromDate') || tag(block, 'Date');
    if (valid && !date) date = valid.slice(0, 10);
    if (CODE_SET.has(code) && Number.isFinite(rate) && rate > 0) {
      items.push({ code, quantity, rate, diff: Number.isFinite(diff as number) ? diff : null });
    }
  }
  if (!items.length) throw new Error('NBG SOAP returned no supported rates');
  items.sort((a, b) => NBG_CODES.indexOf(a.code as NbgCode) - NBG_CODES.indexOf(b.code as NbgCode));
  if (!isIsoDate(date)) throw new Error(`NBG SOAP returned an invalid date: ${date}`);
  return { date, source: 'nbg.gov.ge', items };
}

/**
 * Validate a fresh payload before it is stored or shown.
 * - all requested codes present
 * - positive rates
 * - date not in the future and not older than `maxAgeDays`
 * - move versus the previous payload within `maxMove` (15% default)
 */
export function validateRates(
  payload: RatesPayload,
  previous: RatesPayload | null,
  opts: { maxAgeDays?: number; maxMove?: number; now?: Date } = {},
): { ok: boolean; errors: string[] } {
  const errors: string[] = [];
  const maxAgeDays = opts.maxAgeDays ?? 7;
  const maxMove = opts.maxMove ?? 0.15;
  const now = opts.now ?? new Date();

  if (!isIsoDate(payload.date)) errors.push('INVALID_DATE');
  const d = new Date(`${payload.date}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) errors.push('INVALID_DATE');
  else {
    if (d.getTime() > now.getTime() + 24 * 3600 * 1000) errors.push('DATE_IN_FUTURE');
    if (now.getTime() - d.getTime() > maxAgeDays * 24 * 3600 * 1000) errors.push('DATE_TOO_OLD');
  }

  const codes = new Set(payload.items.map((i) => i.code));
  for (const c of NBG_CODES) if (!codes.has(c)) errors.push(`MISSING_${c}`);
  for (const i of payload.items) {
    if (!(i.rate > 0) || !Number.isFinite(i.rate)) errors.push(`BAD_RATE_${i.code}`);
    if (!Number.isFinite(i.quantity) || i.quantity <= 0) errors.push(`BAD_QUANTITY_${i.code}`);
    if (previous) {
      const prev = previous.items.find((p) => p.code === i.code);
      if (prev && prev.rate > 0) {
        const move = Math.abs(new Decimal(i.rate).div(prev.rate).minus(1).toNumber());
        if (move > maxMove) errors.push(`MOVE_${i.code}_${(move * 100).toFixed(1)}%`);
      }
    }
  }
  return { ok: errors.length === 0, errors };
}

/** GEL per one unit, regardless of NBG's quantity (e.g. RUB per 100). */
export function perUnit(rate: Rate): Decimal {
  return new Decimal(rate.rate).div(rate.quantity || 1);
}
