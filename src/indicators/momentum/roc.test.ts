import { describe, expect, it } from 'vitest';
import type { Candle } from '../../data/types';
import type { IndicatorResult } from '../types';
import { rocIndicator } from './roc';

const candles: Candle[] = [0, 1].map((i) => ({ time: `2026-11-0${i + 1}`, open: 1, high: 1, low: 1, close: 1, volume: 1 }));
const res = (prev: number, v: number): IndicatorResult => ({ lines: [{ key: 'roc', label: 'ROC', values: [prev, v], kind: 'line', color: 's0' }] });
const detail = (prev: number, v: number) => rocIndicator.describe!(candles, res(prev, v), rocIndicator.defaults)!.detail;

describe('ROC 和昨天比：直接說漲幅、跌幅變大還是變小', () => {
  it('都在下跌：跌得更多 → 跌幅比昨天大；跌得少 → 跌幅比昨天小', () => {
    expect(detail(-6.87, -10.47)).toContain('昨天是 -6.87%，跌幅比昨天大');
    expect(detail(-10.47, -6.87)).toContain('跌幅比昨天小');
  });
  it('都在上漲；從跌翻成漲', () => {
    expect(detail(3, 5)).toContain('漲幅比昨天大');
    expect(detail(5, 3)).toContain('漲幅比昨天小');
    expect(detail(-2, 1)).toContain('今天從跌翻成漲');
  });
  it('不再用「強／弱」這種分不出方向的說法', () => {
    expect(detail(-6.87, -10.47)).not.toMatch(/比昨天(更強|弱一些)/);
  });
});

const day = (i: number) => new Date(Date.UTC(2026, 0, 1) + i * 86400000).toISOString().slice(0, 10);
const mk = (closes: number[]): Candle[] => closes.map((close, i) => ({ time: day(i), open: close, high: close, low: close, close, volume: 1 }));

describe('ROC 寫出比的是哪一天；今天漲了 ROC 卻變低時說明原因', () => {
  const p = { period: 3, signalPeriod: 0 };
  it('寫出比的是哪一天、那天收盤多少', () => {
    const c = mk([100, 110, 105, 104, 103]);
    const d = rocIndicator.describe!(c, rocIndicator.compute(c, p), p)!;
    expect(d.detail).toContain('和 3 根 K 棒前（1/2，收 110.00）相比下跌');
  });
  it('今天漲了 ROC 卻變低：比較的那一天往後移、那天價格比較高', () => {
    // 前一根比的是 1/2（100），今天比的是 1/3（120）；今天從 101 漲到 102，ROC 從 +1% 變成 -15%
    const c = mk([90, 100, 120, 95, 101, 102]);
    const d = rocIndicator.describe!(c, rocIndicator.compute(c, p), p)!;
    const note = d.notes!.find((x) => x.title.startsWith('今天漲了'))!;
    expect(note.text).toContain('前一根比的是 1/2（收 100.00），今天比的是 1/3（收 120.00）');
    expect(note.text).toContain('ROC 反而變低');
  });
  it('今天漲、ROC 也變高時不多寫', () => {
    const c = mk([100, 100, 100, 100, 101, 102]);
    const d = rocIndicator.describe!(c, rocIndicator.compute(c, p), p)!;
    expect(d.notes ?? []).toHaveLength(0);
  });
});
