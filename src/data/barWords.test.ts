import { describe, expect, it } from 'vitest';
import { ASSETS, getAsset } from '../config/assets';
import { headline, inputRows } from '../reading/text';
import { currentReading, prepare, validateRule } from '../reading/rule';
import type { Candle } from './types';
import {
  asOfCompletedBar,
  isCryptoMarket,
  BTC_NO_CLOSE_NOTE,
  completedBarsWord,
  completedPriceWord,
  noNewBarData,
  ohlcCloseColumn,
  priceKindLabel,
  rangeEndWord,
  signalTimingNote,
} from './barWords';
import type { AssetSeries } from './types';

/** 允許說明「沒有／不是收盤」；不允許把比特幣的價格說成收盤價 */
export function claimsBtcClose(text: string): boolean {
  const stripped = text.replace(/沒有真正的收盤|沒有收盤|不是收盤價|不是收盤/g, '');
  return /收盤/.test(stripped);
}

function randomWalk(n: number, seed = 11): Candle[] {
  let s = seed >>> 0;
  const rand = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  let p = 100;
  const t0 = Date.UTC(2015, 0, 1);
  return Array.from({ length: n }, (_, i) => {
    p *= Math.exp((rand() - 0.5) * 0.06);
    return { time: new Date(t0 + i * 86400000).toISOString().slice(0, 10), open: p, high: p, low: p, close: p, volume: 1 };
  });
}

describe('依市場區分「收盤」和比特幣的日 K 結束價', () => {
  it('0050、VOO 維持收盤；比特幣不把結束價叫收盤', () => {
    expect(completedPriceWord('tw')).toBe('收盤價');
    expect(completedPriceWord('us')).toBe('收盤價');
    expect(asOfCompletedBar('2026-12-04', 'tw')).toBe('2026/12/04 收盤');
    expect(completedBarsWord('tw')).toBe('已收盤的 K 棒');
    expect(ohlcCloseColumn('us')).toBe('收盤');
    expect(rangeEndWord('tw', false)).toBe('收盤');
    expect(noNewBarData('tw')).toBe('還沒有新的收盤資料');

    expect(isCryptoMarket('crypto')).toBe(true);
    expect(isCryptoMarket('BTC')).toBe(true);
    expect(isCryptoMarket('0050')).toBe(false);
    expect(completedPriceWord('crypto', true)).toBe('日 K 結束價');
    expect(completedPriceWord('BTC', true)).toBe('日 K 結束價');
    expect(asOfCompletedBar('2026-12-04', 'crypto')).toBe('2026/12/04 日 K 結束價（台北時間隔天 08:00）');
    expect(asOfCompletedBar('2026-12-04', 'crypto', true)).toBe('2026/12/04 日 K 結束價');
    expect(completedBarsWord('crypto')).toBe('已結束的日 K');
    expect(ohlcCloseColumn('crypto')).toBe('結束價');
    expect(rangeEndWord('crypto', false)).toBe('結束價');
    expect(rangeEndWord('crypto', true)).toBe('目前');
    expect(noNewBarData('crypto')).toBe('還沒有新的已結束日 K');

    expect(claimsBtcClose(completedPriceWord('crypto'))).toBe(false);
    expect(claimsBtcClose(asOfCompletedBar('2026-12-04', 'crypto'))).toBe(false);
    expect(claimsBtcClose(completedBarsWord('crypto'))).toBe(false);
    expect(claimsBtcClose(noNewBarData('crypto'))).toBe(false);
    expect(BTC_NO_CLOSE_NOTE).toContain('沒有收盤');
    expect(claimsBtcClose(BTC_NO_CLOSE_NOTE)).toBe(false);
    expect(BTC_NO_CLOSE_NOTE).toContain('交易所');
    expect(BTC_NO_CLOSE_NOTE).toContain('08:00');
  });

  it('價格卡：最後一根還沒走完叫目前價格；走完後比特幣是日 K 結束價，股票是收盤價', () => {
    const candles: Candle[] = [{ time: '2026-12-04', open: 1, high: 1, low: 1, close: 1, volume: 1 }];
    const base = (id: string, done: boolean): AssetSeries => ({
      id,
      meta: { lastBarComplete: done } as AssetSeries['meta'],
      candles,
      adjClose: [1],
    });
    expect(priceKindLabel(base('BTC', false))).toBe('目前價格');
    expect(priceKindLabel(base('BTC', true))).toBe('日 K 結束價');
    expect(priceKindLabel(base('0050', true))).toBe('收盤價');
  });

  it('回測說明有比特幣在場時，會寫不是收盤、而是台北 08:00 切日 K', () => {
    expect(signalTimingNote(false)).toBe('訊號在收盤確定，隔天開盤成交');
    const mixed = signalTimingNote(true);
    expect(mixed).toContain('台北 08:00');
    expect(mixed).toContain('沒有收盤');
    expect(mixed).toContain('股票是收盤');
    expect(mixed).not.toMatch(/比特幣是收盤|比特幣的收盤/);
  });

  it('比特幣綜合判讀的顯示文字不把價格稱為收盤', () => {
    const asset = getAsset('BTC')!;
    const candles = randomWalk(2600);
    const p = prepare(candles, { tradesOnWeekends: true });
    const reading = currentReading(p);
    expect(reading).not.toBeNull();
    const rows = inputRows(reading!, asset);
    const h = headline(reading!, validateRule(candles, { tradesOnWeekends: true }), asset.name, asset.market);
    const blob = [h.main, h.check, ...rows.map((r) => [r.value, r.says, r.why, r.flip].filter(Boolean).join('\n'))].join('\n');
    expect(claimsBtcClose(blob)).toBe(false);
    expect(h.main).toContain('日 K 結束價');
    expect(ASSETS.some((a) => a.id === 'BTC')).toBe(true);
  });
});
