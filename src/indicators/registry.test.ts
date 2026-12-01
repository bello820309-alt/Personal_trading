import { describe, expect, it } from 'vitest';
import type { Candle } from '../data/types';
import { computeIndicator, describeOf, getIndicator } from './registry';
import type { IndicatorDef } from './types';

const day = (i: number) => new Date(Date.UTC(2025, 0, 1) + i * 86400000).toISOString().slice(0, 10);

describe('每個有回測規則的指標，都寫出最近一次訊號', () => {
  it('MACD：最近一次訊號是哪天、第幾根（訊號那天算第 1 根）、回測裡是不是還沒賣出', () => {
    // 先跌後漲：最後出現黃金交叉（買進）之後一路漲，沒有再死亡交叉
    const closes = [...Array.from({ length: 80 }, (_, i) => 200 - i), ...Array.from({ length: 30 }, (_, i) => 121 + i * 2)];
    const candles: Candle[] = closes.map((close, i) => ({ time: day(i), open: close, high: close + 1, low: close - 1, close, volume: 1 }));
    const d = describeOf(computeIndicator(getIndicator('macd')!, candles, 'us', null), candles)!;
    const note = d.notes!.find((x) => x.title === '最近一次回測訊號')!;
    expect(note.text).toMatch(/^\d+\/\d+ 出現買進訊號（MACD 黃金交叉），算到最後一根 K 棒是第 \d+ 根（訊號那天算第 1 根）。/);
    expect(note.text).toContain('這一筆現在還沒賣出');
  });
});

describe('訊號日期不在今年時寫年份', () => {
  it('fmtMd：和最後一根 K 棒同年只寫月/日，不同年寫年/月/日', async () => {
    const { fmtMd } = await import('../data/format');
    expect(fmtMd('2026-11-06', '2026-11-27')).toBe('11/6');
    expect(fmtMd('2022-11-06', '2026-11-27')).toBe('2022/11/6');
  });
});

describe('最近一次回測訊號用還原權息的價格算（和回測一致）', () => {
  // 假的指標：收盤第一次超過 100 就是買進訊號
  const fake = {
    id: 'fake-adj',
    shortName: 'F',
    name: '測試',
    enName: 'Test',
    category: 'trend',
    placement: 'overlay',
    params: [],
    defaults: {},
    compute: (c: Candle[]) => ({ lines: [{ key: 'c', label: 'c', values: c.map((x) => x.close), kind: 'line', color: 's0' }] }),
    signals: (c: Candle[]) => {
      const i = c.findIndex((x) => x.close > 100);
      return i < 0 ? [] : [{ index: i, side: 'buy' as const, label: '超過 100' }];
    },
    describe: () => ({ tone: 'neutral' as const, headline: 'h', detail: 'd' }),
  } as unknown as IndicatorDef;
  const closes = [90, 95, 98, 101, 103, 104];
  const candles: Candle[] = closes.map((close, i) => ({ time: day(i), open: close, high: close, low: close, close, volume: 1 }));

  it('兩組價格的訊號日期不同：照回測用的價格寫，並說出圖上箭頭（一般價格）在哪天', () => {
    // 還原權息之後，第 3 根（1/3）就超過 100；一般價格要到第 4 根（1/4）
    const adjClose = [90, 95, 101, 101, 103, 104];
    const d = describeOf(computeIndicator(fake, candles, 'us', null, { adjClose }), candles)!;
    const text = d.notes!.find((x) => x.title === '最近一次回測訊號')!.text;
    expect(text).toContain('用一般價格算，最近一次是 1/4 的買進訊號，也就是圖上箭頭的位置');
    expect(text).toContain('1/3 出現買進訊號（超過 100）');
  });

  it('還原權息的價格和一般價格一樣（例如比特幣）時，不多寫', () => {
    const d = describeOf(computeIndicator(fake, candles, 'us', null, { adjClose: closes }), candles)!;
    const text = d.notes!.find((x) => x.title === '最近一次回測訊號')!.text;
    expect(text).not.toContain('還原權息');
    expect(text).toContain('1/4 出現買進訊號');
  });
});
