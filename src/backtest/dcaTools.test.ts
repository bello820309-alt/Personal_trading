import { describe, expect, it } from 'vitest';
import type { Candle } from '../data/types';
import type { DcaPlan } from './dca';
import { barOnOrAfter, compareBuys, maxBuyMultiple, scalePlan, splitFunds } from './dcaTools';

const plan: DcaPlan = {
  basePrice: 100,
  baseAmount: 100,
  cadence: 'weekly',
  sellMode: 'every',
  rules: [
    { price: 120, action: { kind: 'sell', pct: 10 } },
    { price: 110, action: { kind: 'buy', amount: 50 } },
    { price: 90, action: { kind: 'buy', amount: 120 } },
    { price: 80, action: { kind: 'buy', amount: 150 } },
  ],
};

const bar = (time: string, open: number, close: number): Candle => ({ time, open, high: Math.max(open, close), low: Math.min(open, close), close, volume: 1 });

describe('動態定投的小工具', () => {
  it('總資金 ÷ 期數；保守的算法用最多買的那一階', () => {
    expect(maxBuyMultiple(plan)).toBe(1.5);
    const s = splitFunds(1_000_000, 4, plan)!;
    expect(s.even).toBe(250_000);
    expect(s.safe).toBeCloseTo(166_666.67, 1);
    expect(splitFunds(0, 4, plan)).toBeNull();
  });

  it('套用新的基本金額：每一階照原本的倍數，賣出的百分比不變', () => {
    const p = scalePlan(plan, 250_000);
    expect(p.baseAmount).toBe(250_000);
    expect(p.rules.map((r) => (r.action.kind === 'buy' ? r.action.amount : r.action.kind === 'sell' ? `賣${r.action.pct}` : 0))).toEqual(['賣10', 125_000, 300_000, 375_000]);
  });

  it('找那天或之後最近一個開盤日', () => {
    const c = [bar('2026-11-03', 10, 11), bar('2026-11-05', 12, 13)];
    expect(barOnOrAfter(c, '2026-11-04')?.time).toBe('2026-11-05');
    expect(barOnOrAfter(c, '2026-11-06')).toBeNull();
  });

  it('我的平均成本 vs 一次買進 vs 平均分批', () => {
    const c = [bar('2026-11-03', 100, 100), bar('2026-11-10', 80, 80), bar('2026-11-17', 50, 50)];
    // 跌越多買越多：100、200、400
    const r = compareBuys(
      [
        { date: '2026-11-03', amount: 100 },
        { date: '2026-11-10', amount: 200 },
        { date: '2026-11-17', amount: 400 },
      ],
      c,
      'close',
      60,
    )!;
    expect(r.mine.invested).toBe(700);
    expect(r.mine.units).toBeCloseTo(1 + 2.5 + 8, 6);
    expect(r.lump.avgCost).toBe(100);
    // 平均分批：每筆 233.33
    expect(r.split.units).toBeCloseTo(700 / 3 / 100 + 700 / 3 / 80 + 700 / 3 / 50, 6);
    expect(r.mine.avgCost).toBeLessThan(r.split.avgCost);
    expect(r.split.avgCost).toBeLessThan(r.lump.avgCost);
    // 有填實際成交價就用成交價
    const r2 = compareBuys([{ date: '2026-11-03', amount: 100, price: 50 }], c, 'close', 60)!;
    expect(r2.mine.units).toBe(2);
    expect(r2.lump.units).toBe(1);
  });
});
