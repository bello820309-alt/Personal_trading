import { describe, expect, it } from 'vitest';
import { getAsset } from '../config/assets';
import type { Candle } from '../data/types';
import { analogForecast } from '../forecast/analog';
import {
  analogAt,
  currentReading,
  leanOf,
  MIN_GAP,
  prepare,
  rawAt,
  RULE,
  scoreInputs,
  summarizeByLean,
  totalScore,
  validateRule,
  verdictOf,
  type Lean,
  type RawInputs,
  type Score,
} from './rule';
import { distanceText, headline, inputRows, overallVerdict } from './text';

/* 用人工產生的價格（不是真實行情）驗證規則與驗證數學 */

const crypto = { tradesOnWeekends: true };

function series(n: number, f: (i: number) => number): Candle[] {
  const t0 = Date.UTC(2015, 0, 1);
  return Array.from({ length: n }, (_, i) => {
    const close = f(i);
    return { time: new Date(t0 + i * 86400000).toISOString().slice(0, 10), open: close, high: close, low: close, close, volume: 1 };
  });
}

function randomWalk(n: number, seed = 11): Candle[] {
  let s = seed >>> 0;
  const rand = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  let p = 100;
  return series(n, () => (p *= Math.exp((rand() - 0.5) * 0.06)));
}

const base: RawInputs = {
  index: 10,
  date: '2026-01-01',
  close: 100,
  ma200: 100,
  ma200Prev: 100,
  rsi: 50,
  dif: 0,
  signal: 0,
  ath: 100,
  analog1m: { n: 30, up: 0.5, median: 0 },
  analog3m: { n: 30, up: 0.5, median: 0 },
};
const scoreOf = (r: Partial<RawInputs>, key: string) => scoreInputs({ ...base, ...r }).find((x) => x.key === key)!.score;

describe('打分規則', () => {
  it('價格和 200 日均線：±5% 為界，剛好在界線上算數', () => {
    expect(scoreOf({ close: 105 }, 'ma200')).toBe(1);
    expect(scoreOf({ close: 104.9 }, 'ma200')).toBe(0);
    expect(scoreOf({ close: 95 }, 'ma200')).toBe(-1);
    expect(scoreOf({ close: 95.1 }, 'ma200')).toBe(0);
  });

  it('均線方向：和 1 個月前比，±1% 為界', () => {
    expect(scoreOf({ ma200: 101, ma200Prev: 100 }, 'slope')).toBe(1);
    expect(scoreOf({ ma200: 100.5, ma200Prev: 100 }, 'slope')).toBe(0);
    expect(scoreOf({ ma200: 99, ma200Prev: 100 }, 'slope')).toBe(-1);
    expect(scoreOf({ ma200Prev: null }, 'slope')).toBe(0);
  });

  it('RSI：55 以上 +1、45 以下 −1', () => {
    expect(scoreOf({ rsi: 55 }, 'rsi')).toBe(1);
    expect(scoreOf({ rsi: 54.9 }, 'rsi')).toBe(0);
    expect(scoreOf({ rsi: 45 }, 'rsi')).toBe(-1);
    expect(scoreOf({ rsi: 18 }, 'rsi')).toBe(-1);
    expect(scoreOf({ rsi: null }, 'rsi')).toBe(0);
  });

  it('MACD：DIF 在訊號線上方 +1、下方 −1、相等 0', () => {
    expect(scoreOf({ dif: 2, signal: 1 }, 'macd')).toBe(1);
    expect(scoreOf({ dif: -2, signal: -1 }, 'macd')).toBe(-1);
    expect(scoreOf({ dif: 1, signal: 1 }, 'macd')).toBe(0);
  });

  it('離歷史高點：不到 20% +1、40% 以上 −1', () => {
    expect(scoreOf({ close: 100, ath: 100 }, 'drawdown')).toBe(1);
    expect(scoreOf({ close: 80, ath: 100 }, 'drawdown')).toBe(1);
    expect(scoreOf({ close: 79, ath: 100 }, 'drawdown')).toBe(0);
    expect(scoreOf({ close: 60, ath: 100 }, 'drawdown')).toBe(-1);
  });

  it('相似走勢：上漲比例和中位數要同時達標才記分', () => {
    const a = (up: number, median: number) => ({ n: 30, up, median });
    expect(scoreOf({ analog1m: a(0.6, 0.01) }, 'analog1m')).toBe(1);
    expect(scoreOf({ analog1m: a(0.9, -0.01) }, 'analog1m')).toBe(0);
    expect(scoreOf({ analog1m: a(0.4, -0.01) }, 'analog1m')).toBe(-1);
    expect(scoreOf({ analog1m: a(0.1, 0.02) }, 'analog1m')).toBe(0);
    expect(scoreOf({ analog3m: a(0.7, 0.05) }, 'analog3m')).toBe(1);
    expect(scoreOf({ analog3m: null }, 'analog3m')).toBe(0);
  });

  it('加總與門檻：≥ +3 偏多、≤ −3 偏空，其他中性', () => {
    expect(leanOf(RULE.threshold)).toBe('bull');
    expect(leanOf(RULE.threshold - 1)).toBe('neutral');
    expect(leanOf(0)).toBe('neutral');
    expect(leanOf(-RULE.threshold + 1)).toBe('neutral');
    expect(leanOf(-RULE.threshold)).toBe('bear');
    const all = (s: Score) => scoreInputs({ ...base }).map((x) => ({ key: x.key, score: s }));
    expect(totalScore(all(1))).toBe(7);
    expect(totalScore(all(-1))).toBe(-7);
  });

  it('全部指標都轉強的 raw 輸入得 +7、全轉弱得 −7', () => {
    const up: Partial<RawInputs> = {
      close: 120, ma200: 100, ma200Prev: 95, rsi: 70, dif: 2, signal: 1, ath: 125,
      analog1m: { n: 30, up: 0.8, median: 0.05 }, analog3m: { n: 30, up: 0.8, median: 0.1 },
    };
    const down: Partial<RawInputs> = {
      close: 50, ma200: 100, ma200Prev: 105, rsi: 20, dif: -2, signal: -1, ath: 125,
      analog1m: { n: 30, up: 0.2, median: -0.05 }, analog3m: { n: 30, up: 0.2, median: -0.1 },
    };
    expect(totalScore(scoreInputs({ ...base, ...up }))).toBe(7);
    expect(totalScore(scoreInputs({ ...base, ...down }))).toBe(-7);
  });
});

describe('分組統計', () => {
  const rows: { lean: Lean; ret: number }[] = [
    { lean: 'bull', ret: 0.1 },
    { lean: 'bull', ret: -0.05 },
    { lean: 'bull', ret: 0.2 },
    { lean: 'bear', ret: -0.1 },
    { lean: 'bear', ret: 0 },
    { lean: 'neutral', ret: 0.02 },
  ];

  it('每組週數、上漲週數、比例與中位數；漲跌幅剛好 0 不算上漲', () => {
    const g = summarizeByLean(rows);
    expect(g.bull).toEqual({ n: 3, ups: 2, upShare: 2 / 3, median: 0.1 });
    expect(g.bear).toEqual({ n: 2, ups: 0, upShare: 0, median: -0.05 });
    expect(g.neutral).toEqual({ n: 1, ups: 1, upShare: 1, median: 0.02 });
    expect(g.all.n).toBe(6);
    expect(g.all.ups).toBe(3);
    expect(g.all.median).toBeCloseTo(0.01, 12);
  });

  it('沒有這種週時是 null，不會算出 NaN', () => {
    const g = summarizeByLean([{ lean: 'bull', ret: 0.1 }]);
    expect(g.bear).toEqual({ n: 0, ups: 0, upShare: null, median: null });
  });
});

describe('驗證結論', () => {
  const mk = (bull: [number, number, number], bear: [number, number, number], all: [number, number]) => {
    const g = (n: number, share: number, med: number) => ({ n, ups: Math.round(n * share), upShare: share, median: med });
    return {
      bull: g(bull[0], bull[1], bull[2]),
      neutral: g(50, 0.5, 0),
      bear: g(bear[0], bear[1], bear[2]),
      all: g(200, all[0], all[1]),
    };
  };

  it('偏多高於基準、偏空低於基準各 10 個百分點以上，而且中位數偏多較高 → 分得開', () => {
    expect(verdictOf(mk([50, 0.65, 0.03], [30, 0.4, -0.02], [0.52, 0.01]))).toBe('separates');
  });

  it('差距不到 10 個百分點 → 沒有打贏基準', () => {
    expect(MIN_GAP).toBe(0.1);
    expect(verdictOf(mk([50, 0.58, 0.03], [30, 0.47, -0.02], [0.52, 0.01]))).toBe('no');
  });

  it('偏空的週反而漲得比基準多 → 沒有打贏基準', () => {
    expect(verdictOf(mk([50, 0.5, 0.0], [30, 0.7, 0.05], [0.52, 0.01]))).toBe('no');
  });

  it('只有一邊分得開', () => {
    expect(verdictOf(mk([50, 0.7, 0.03], [30, 0.5, 0.01], [0.52, 0.01]))).toBe('bullOnly');
    expect(verdictOf(mk([50, 0.5, 0.01], [30, 0.35, -0.03], [0.52, 0.01]))).toBe('bearOnly');
  });

  it('偏多或偏空不到 20 週 → 樣本太少', () => {
    expect(verdictOf(mk([19, 0.9, 0.1], [30, 0.1, -0.1], [0.5, 0]))).toBe('tooFew');
    expect(verdictOf(mk([30, 0.9, 0.1], [0, 0.1, -0.1], [0.5, 0]))).toBe('tooFew');
  });
});

describe('在人工價格上跑整套流程', () => {
  const candles = randomWalk(2600);

  it('相似走勢和「走勢預測」頁算出來的數字一致', () => {
    const p = prepare(candles, crypto);
    const f = analogForecast(candles, crypto)!;
    const a = analogAt(p, candles.length - 1)!;
    const h = (key: string) => f.horizons.find((x) => x.horizon.key === key)!.stats;
    expect(a.m1).toEqual({ n: h('1m').n, up: h('1m').up, median: h('1m').median });
    expect(a.m3).toEqual({ n: h('3m').n, up: h('3m').up, median: h('3m').median });
  });

  it('某一天的判讀不會被之後的資料影響（不偷看未來）', () => {
    const t = 2000;
    const changed = candles.map((c, i) => (i > t ? { ...c, close: c.close * 3, open: c.close * 3, high: c.close * 3, low: c.close * 3 } : c));
    const a = rawAt(prepare(candles, crypto), t);
    const b = rawAt(prepare(changed, crypto), t);
    expect(b).toEqual(a);
  });

  it('驗證：各組週數加起來等於全部；上漲週數不超過週數；日期在範圍內', () => {
    const v = validateRule(candles, crypto)!;
    expect(v.weeks).toBeGreaterThan(200);
    expect(v.leanWeeks.bull + v.leanWeeks.neutral + v.leanWeeks.bear).toBe(v.weeks);
    for (const h of v.horizons) {
      const g = h.groups;
      expect(g.bull.n + g.neutral.n + g.bear.n).toBe(g.all.n);
      expect(g.bull.ups + g.neutral.ups + g.bear.ups).toBe(g.all.ups);
      expect(g.all.n).toBeLessThanOrEqual(v.weeks);
    }
    // 3 個月後的結果比較晚才知道，所以週數不會比 1 個月多
    expect(v.horizons[1]!.groups.all.n).toBeLessThanOrEqual(v.horizons[0]!.groups.all.n);
    expect(v.from < v.to).toBe(true);
  });

  it('驗證的基準和直接數出來的一樣', () => {
    const v = validateRule(candles, crypto)!;
    const h = v.horizons[0]!;
    let n = 0;
    let ups = 0;
    const last = candles.length - 1;
    const p = prepare(candles, crypto);
    const start = last - 5 * 365;
    for (let t = start; t <= last - 30; t += 7) {
      const r = rawAt(p, t);
      if (!r.analog1m || !r.analog3m || r.ma200 === null) continue;
      n++;
      if (candles[t + 30]!.close / candles[t]!.close - 1 > 0) ups++;
    }
    expect(h.groups.all.n).toBe(n);
    expect(h.groups.all.ups).toBe(ups);
  });

  it('資料太短時回傳 null、不會出錯', () => {
    const short = randomWalk(300);
    expect(currentReading(prepare(short, crypto))).toBeNull();
    expect(validateRule(short, crypto)).toBeNull();
  });

  it('現在的判讀：分數、結論和文字一致', () => {
    const p = prepare(candles, crypto);
    const r = currentReading(p)!;
    expect(r.inputs).toHaveLength(7);
    expect(r.lean).toBe(leanOf(totalScore(r.inputs)));
    const asset = getAsset('BTC')!;
    const rows = inputRows(r, asset);
    expect(rows.map((x) => x.score)).toEqual(r.inputs.map((x) => x.score));
    const hl = headline(r, validateRule(candles, crypto), '比特幣');
    expect(hl.main).toContain(r.raw.date.replaceAll('-', '/'));
    expect(hl.main).toContain(r.lean === 'bull' ? '偏多' : r.lean === 'bear' ? '偏空' : '中性');
    expect(distanceText(r.total)).toContain('分');
  });
});

describe('文字', () => {
  it('不出現沒驗證過的頻率用語', () => {
    const r = currentReading(prepare(randomWalk(2600), crypto))!;
    const all = JSON.stringify([inputRows(r, getAsset('BTC')!), headline(r, null, '比特幣'), distanceText(r.total)]);
    expect(all).not.toMatch(/常常|通常|容易|往往/);
  });

  it('離門檻還差幾分', () => {
    expect(distanceText(-1)).toBe('現在合計 −1 分：再多 4 分變偏多，再少 2 分變偏空');
    expect(distanceText(0)).toContain('再多 3 分變偏多，再少 3 分變偏空');
    expect(distanceText(3)).toContain('已達偏多門檻');
    expect(distanceText(-4)).toContain('已達偏空門檻');
  });

  it('整體驗證結論', () => {
    const h = (verdict: string) => ({ verdict }) as never;
    const v = (...vs: string[]) => ({ horizons: vs.map(h) }) as never;
    expect(overallVerdict(v('separates', 'separates'))).toBe('both');
    expect(overallVerdict(v('separates', 'no'))).toBe('some');
    expect(overallVerdict(v('no', 'bullOnly'))).toBe('some');
    expect(overallVerdict(v('no', 'no'))).toBe('none');
    expect(overallVerdict(v('tooFew', 'tooFew'))).toBe('unknown');
    expect(overallVerdict(v('tooFew', 'separates'))).toBe('both');
  });
});
