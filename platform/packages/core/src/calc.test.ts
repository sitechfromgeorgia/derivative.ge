import { describe, expect, it } from 'vitest';
import {
  cashCalc,
  forwardCalc,
  fxPositionCalc,
  fxSpreadCalc,
  lcrCalc,
  optionResult,
  swapCalc,
} from './calc';

const close = (actual: number, expected: number, digits = 4) =>
  expect(actual).toBeCloseTo(expected, digits);

describe('LCR calculator', () => {
  const r = lcrCalc({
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

  it('caps level 2 assets and applies runoff weights', () => {
    close(r.hqla, 498);
    close(r.outflows, 540);
    close(r.inflows, 260);
    close(r.net, 280);
    close(r.ratio, 177.8571);
    expect(r.meets).toBe(true);
  });

  it('caps inflows at 75% of outflows', () => {
    const x = lcrCalc({
      level1: 100,
      level2a: 0,
      level2b: 0,
      inflows: 1000,
      stableRetail: 100,
      lessStableRetail: 0,
      operational: 0,
      nonOperational: 0,
      financialInstitutions: 0,
      otherOutflows: 0,
    });
    close(x.inflows, 3.75);
    close(x.net, 1.25);
  });
});

describe('cash optimizer', () => {
  const r = cashCalc({
    dailyWithdrawals: 40000,
    costPerDelivery: 150,
    opportunityPct: 10,
    capacity: 400000,
    safetyDays: 1,
    currentIntervalDays: 7,
    units: 200,
  })!;

  it('finds the EOQ constrained by vault capacity', () => {
    close(r.orderQty, 209284.4954, 3);
    close(r.days, 5.2321, 3);
    close(r.cost, 24928.4495, 3);
  });

  it('compares against the current interval', () => {
    close(r.currentCost!, 25821.4286, 3);
    close(r.saving!, 178595.807, 2);
  });

  it('returns null without positive inputs', () => {
    expect(
      cashCalc({
        dailyWithdrawals: 0,
        costPerDelivery: 150,
        opportunityPct: 10,
        capacity: 400000,
        safetyDays: 1,
        currentIntervalDays: 7,
        units: 1,
      }),
    ).toBeNull();
  });
});

describe('FX position and limits', () => {
  const r = fxPositionCalc({
    capitalMln: 250,
    totalLimitPct: 20,
    shockPct: 10,
    rows: [
      { assets: 420, liabilities: 395, offBalance: -10, limitPct: 8 },
      { assets: 85, liabilities: 92, offBalance: 0, limitPct: 5 },
      { assets: 12, liabilities: 8, offBalance: 0, limitPct: 2 },
    ],
  });

  it('nets each currency and flags limit breaches', () => {
    expect(r.rows.map((x) => x.net)).toEqual([15, -7, 4]);
    close(r.rows[0]!.pctOfCapital, 6);
    close(r.rows[1]!.pctOfCapital, -2.8);
    close(r.rows[2]!.pctOfCapital, 1.6);
    expect(r.rows.map((x) => x.withinLimit)).toEqual([true, true, true]);
  });

  it('aggregates long/short and shock impact', () => {
    close(r.long, 19);
    close(r.short, 7);
    close(r.total, 19);
    close(r.totalPct, 7.6);
    close(r.limitUsePct, 38);
    close(r.impact, 1.2);
    close(r.limitAmount, 50);
  });
});

describe('FX spread', () => {
  const r = fxSpreadCalc({
    mid: 2.7,
    bid: 2.68,
    ask: 2.725,
    amount: 10000,
    monthlyVolumeMln: 50,
  })!;

  it('computes spread, bps and conversion cost', () => {
    close(r.spread, 0.045);
    close(r.spreadPct, 1.6667);
    expect(r.bps).toBe(167);
    close(r.conversionCost, 250);
    close(r.bankIncome, 1_125_000);
  });

  it('rejects crossed quotes', () => {
    expect(fxSpreadCalc({ mid: 2.7, bid: 2.8, ask: 2.6, amount: 1, monthlyVolumeMln: 1 })).toBeNull();
  });
});

describe('forward pricing', () => {
  const r = forwardCalc({
    spot: 2.7,
    gelRatePct: 8,
    usdRatePct: 4.5,
    days: 180,
    amount: 100000,
    bankQuote: 2.77,
    direction: 'buy',
  })!;

  it('uses ACT/365 for GEL and ACT/360 for USD', () => {
    close(r.gelFactor, 1.0394521);
    close(r.usdFactor, 1.0225);
    close(r.forward, 2.7447634);
    close(r.points, 447.6337, 2);
    close(r.annualPct, 3.3619, 3);
    close(r.gelAmount, 274476.337, 2);
  });

  it('measures the bank margin in the bank’s favour', () => {
    close(r.bankMargin!, 0.0252366);
    expect(r.bankBp).toBe(92);
    close(r.overpayment!, 2523.6628, 2);
  });

  it('flips the margin when selling', () => {
    const s = forwardCalc({
      spot: 2.7,
      gelRatePct: 8,
      usdRatePct: 4.5,
      days: 180,
      amount: 100000,
      bankQuote: 2.77,
      direction: 'sell',
    })!;
    close(s.bankMargin!, -0.0252366);
  });
});

describe('interest rate swap', () => {
  const r = swapCalc({
    tenorYears: 5,
    notional: 10_000_000,
    fixedRatePct: 7,
    zeroRates: [8, 7.8, 7.6, 7.5, 7.4],
  });

  it('bootstraps discount factors and the par swap rate', () => {
    close(r.discountFactors[0]!, 0.925926, 5);
    close(r.annuity, 4.037775, 5);
    close(r.swapRate, 0.074346, 5);
  });

  it('marks the contract to market', () => {
    close(r.mtm, 175482.2885, 2);
  });

  it('clamps the tenor to 1..5', () => {
    const x = swapCalc({ tenorYears: 9, notional: 1, fixedRatePct: 7, zeroRates: [8, 7.8, 7.6, 7.5, 7.4] });
    expect(x.tenor).toBe(5);
  });
});

describe('option payoff', () => {
  const input = { spot: 100, strike: 105, days: 180, ratePct: 8, volPct: 25 };

  it('prices a long call and finds its breakeven', () => {
    const r = optionResult(input, 'lc')!;
    close(r.premium, 6.568557, 5);
    close(r.breakeven[0]!, 111.568557, 4);
    close(r.delta, 0.513797, 5);
    close(r.payoff(120), 8.431443, 5);
  });

  it('prices a long put', () => {
    const r = optionResult(input, 'lp')!;
    close(r.premium, 7.506742, 5);
    close(r.breakeven[0]!, 97.493258, 4);
    close(r.max, 97.493258, 4);
  });

  it('symmetric short call mirrors the long call', () => {
    const lc = optionResult(input, 'lc')!;
    const sc = optionResult(input, 'sc')!;
    close(sc.payoff(120), -lc.payoff(120));
  });

  it('returns null for zero volatility', () => {
    expect(optionResult({ ...input, volPct: 0 }, 'lc')).toBeNull();
  });
});
