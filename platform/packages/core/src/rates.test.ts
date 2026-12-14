import { describe, expect, it } from 'vitest';
import { parseNbgJson, parseNbgSoap, perUnit, validateRates } from './rates';

const SOAP = `<?xml version="1.0" encoding="utf-8"?><soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Body><GetCurrentRatesResponse xmlns="http://www.nbg.ge/"><GetCurrentRatesResult>
<CurrencyRate><Code>USD</Code><Quantity>1</Quantity><Rate>2.5876</Rate><Name>US Dollar</Name><Diff>-0.0004</Diff><Date>2026-12-14T00:00:00</Date><ValidFromDate>2026-12-12T00:00:00</ValidFromDate></CurrencyRate>
<CurrencyRate><Code>EUR</Code><Quantity>1</Quantity><Rate>2.8029</Rate><Name>Euro</Name><Diff>-0.0108</Diff><Date>2026-12-14T00:00:00</Date><ValidFromDate>2026-12-12T00:00:00</ValidFromDate></CurrencyRate>
<CurrencyRate><Code>GBP</Code><Quantity>1</Quantity><Rate>3.3543</Rate><Name>Pound</Name><Diff>-0.0189</Diff><Date>2026-12-14T00:00:00</Date><ValidFromDate>2026-12-12T00:00:00</ValidFromDate></CurrencyRate>
<CurrencyRate><Code>CHF</Code><Quantity>1</Quantity><Rate>3.0197</Rate><Name>Franc</Name><Diff>0.0037</Diff><Date>2026-12-14T00:00:00</Date><ValidFromDate>2026-12-12T00:00:00</ValidFromDate></CurrencyRate>
<CurrencyRate><Code>TRY</Code><Quantity>1</Quantity><Rate>0.0505</Rate><Name>Lira</Name><Diff>-0.0001</Diff><Date>2026-12-14T00:00:00</Date><ValidFromDate>2026-12-12T00:00:00</ValidFromDate></CurrencyRate>
<CurrencyRate><Code>RUB</Code><Quantity>100</Quantity><Rate>3.1302</Rate><Name>Ruble</Name><Diff>-0.0068</Diff><Date>2026-12-14T00:00:00</Date><ValidFromDate>2026-12-12T00:00:00</ValidFromDate></CurrencyRate>
</GetCurrentRatesResult></GetCurrentRatesResponse></soap:Body></soap:Envelope>`;

describe('parseNbgSoap', () => {
  it('parses the SOAP fallback into the canonical payload', () => {
    const p = parseNbgSoap(SOAP);
    expect(p.date).toBe('2026-12-12');
    expect(p.items.map((i) => i.code)).toEqual(['USD', 'EUR', 'GBP', 'TRY', 'RUB', 'CHF']);
    expect(p.items.find((i) => i.code === 'USD')!.rate).toBe(2.5876);
  });
  it('converts quantity-based quotes to per-unit', () => {
    const p = parseNbgSoap(SOAP);
    const rub = p.items.find((i) => i.code === 'RUB')!;
    expect(perUnit(rub).toFixed(4)).toBe('0.0313');
  });
});

describe('parseNbgJson', () => {
  it('prefers validFromDate and filters unsupported codes', () => {
    const p = parseNbgJson(JSON.stringify([{ date: '2026-12-12T00:00:00.000Z', currencies: [
      { code: 'USD', quantity: 1, rate: 2.5876, diff: -0.0004, validFromDate: '2026-12-12T00:00:00.000Z' },
      { code: 'AED', quantity: 10, rate: 7.0449, diff: 0.0011, validFromDate: '2026-12-12T00:00:00.000Z' },
    ] }]));
    expect(p.date).toBe('2026-12-12');
    expect(p.items).toHaveLength(1);
    expect(p.items[0]!.code).toBe('USD');
  });
});

describe('validateRates', () => {
  const p = parseNbgSoap(SOAP);
  it('accepts a healthy payload', () => {
    expect(validateRates(p, null, { now: new Date('2026-12-14T12:00:00Z') }).ok).toBe(true);
  });
  it('rejects an implausible move', () => {
    const prev = parseNbgSoap(SOAP.replace('2.5876', '3.5000'));
    const res = validateRates(p, prev, { now: new Date('2026-12-14T12:00:00Z') });
    expect(res.ok).toBe(false);
    expect(res.errors.some((e) => e.startsWith('MOVE_USD'))).toBe(true);
  });
});
