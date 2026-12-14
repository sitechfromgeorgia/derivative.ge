import { describe, expect, it } from 'vitest';
import { Decimal } from 'decimal.js';
import { allocateProRata, formatMoney, parseMoney, sumMoney } from './money';

describe('parseMoney', () => {
  it('parses dot decimals', () => {
    expect(parseMoney('12400.50')?.toFixed(2)).toBe('12400.50');
  });
  it('parses comma decimals', () => {
    expect(parseMoney('12 400,50')?.toFixed(2)).toBe('12400.50');
  });
  it('parses mixed separators', () => {
    expect(parseMoney('1.234.567,89')?.toFixed(2)).toBe('1234567.89');
    expect(parseMoney('1,234,567.89')?.toFixed(2)).toBe('1234567.89');
  });
  it('parses parentheses as negative', () => {
    expect(parseMoney('(1 200,00)')?.toFixed(2)).toBe('-1200.00');
  });
  it('treats 3+ digits after a single separator as thousands', () => {
    expect(parseMoney('1,234')?.toFixed(2)).toBe('1234.00');
  });
  it('rejects garbage', () => {
    expect(parseMoney('abc')).toBeNull();
    expect(parseMoney('')).toBeNull();
  });
});

describe('money arithmetic', () => {
  it('does not use floating point', () => {
    const s = new Decimal('0.1').plus('0.2');
    expect(s.toFixed(2)).toBe('0.30');
    expect(sumMoney(['0.1', '0.2']).toFixed(2)).toBe('0.30');
  });
  it('formats with the currency code and grouping', () => {
    expect(formatMoney('1250000', 'USD')).toContain('1\u202F250\u202F000.00');
    expect(formatMoney('1250000', 'GEL').startsWith('GEL ')).toBe(true);
  });
});

describe('allocateProRata', () => {
  it('splits 10,000.00 into three equal parts with largest remainder', () => {
    const parts = allocateProRata('10000.00', [1, 1, 1]);
    expect(parts.map((p) => p.toFixed(2))).toEqual(['3333.34', '3333.33', '3333.33']);
    expect(sumMoney(parts).toFixed(2)).toBe('10000.00');
  });
  it('respects weights and never exceeds the total', () => {
    const parts = allocateProRata('1000.00', [1, 2, 3]);
    expect(sumMoney(parts).toFixed(2)).toBe('1000.00');
    expect(parts[2]!.greaterThan(parts[1]!)).toBe(true);
    expect(parts[1]!.greaterThan(parts[0]!)).toBe(true);
  });
  it('handles zero weights as an error', () => {
    expect(() => allocateProRata('100', [0, 0])).toThrow();
  });
});
