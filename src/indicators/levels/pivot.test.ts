import { describe, expect, it } from 'vitest';
import type { Candle } from '../../data/types';
import { monthKey } from '../../data/resample';
import { nextPeriodLevels, pivotIndicator } from './pivot';

const bar = (time: string, high: number, low: number, close: number): Candle => ({ time, open: close, high, low, close, volume: 1 });

describe('樞軸點：這個月結束了就先列出下個月的價位', () => {
  it('比特幣最後一根是 11/30：11 月已經結束，用 11 月的高低收算 12 月的價位', () => {
    const c = [bar('2026-11-29', 110, 90, 100), bar('2026-11-30', 120, 80, 100)];
    const r = nextPeriodLevels(c, 0, 'month', monthKey, 'crypto');
    expect(r.title).toBe('12 月要用的價位（11 月已經結束）');
    // P = (120 + 80 + 100) / 3 = 100；R1 = 2P − L = 120；S1 = 2P − H = 80
    expect(r.text).toContain('R1 120.00、P 100.00、S1 80.00');
    expect(r.text).toContain('等 12 月的第一根 K 棒收盤');
  });
  it('股票最後一根是 11/27（週五），下一個交易日 11/30 還在 11 月：不列', () => {
    const c = [bar('2026-11-26', 110, 90, 100), bar('2026-11-27', 120, 80, 100)];
    expect(nextPeriodLevels(c, 0, 'month', monthKey, 'us').text).toBe('');
  });
  it('股票最後一根是週五、下個交易日（跳過週末）已經是下個月：列出來', () => {
    // 2026-07-31 是週五，下一個交易日是 8/3
    const c = [bar('2026-07-30', 110, 90, 100), bar('2026-07-31', 120, 80, 100)];
    expect(nextPeriodLevels(c, 0, 'month', monthKey, 'tw').title).toBe('8 月要用的價位（7 月已經結束）');
  });
  it('卡片寫出為什麼標中性', () => {
    const c = [bar('2026-10-30', 110, 90, 100), bar('2026-11-02', 105, 95, 101), bar('2026-11-03', 106, 96, 102)];
    const d = pivotIndicator.describe!(c, pivotIndicator.compute(c, pivotIndicator.defaults), pivotIndicator.defaults)!;
    expect(d.tone).toBe('neutral');
    expect(d.notes!.some((x) => x.title === '為什麼標「中性」')).toBe(true);
  });
});
