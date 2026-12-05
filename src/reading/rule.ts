import type { AssetConfig } from '../config/assets';
import type { Candle } from '../data/types';
import { buildFeatures, calendarFor, findAnalogs, horizonsFor, outcomeStats, standardize, type Calendar, type OutcomeStats } from '../forecast/analog';
import { ema, sma } from '../indicators/math/core';
import { rsiSeries } from '../indicators/momentum/rsi';

/*
 * 綜合判讀：把幾個既有指標各打 +1／0／−1 分，加總後分成「偏多／中性／偏空」。
 * 規則和門檻是事先訂好的簡單數字（沒有拿歷史資料調過），全部寫在 RULE；
 * 頁面上顯示的規則、判讀、驗證都從這裡算出來，沒有寫死任何結果。
 * 所有輸入只用「當天以前」的資料，驗證時才不會偷看未來。
 */

export type Lean = 'bull' | 'neutral' | 'bear';
export const LEAN_LABELS: Record<Lean, string> = { bull: '偏多', neutral: '中性', bear: '偏空' };

export const RULE = {
  /** 合計 ≥ 這個分數就是偏多；≤ 負的這個分數就是偏空；中間是中性 */
  threshold: 3,
  /** 收盤價比 200 日均線高／低超過這個比例才算 +1／−1 */
  ma200Band: 0.05,
  /** 200 日均線和 1 個月前相比，漲／跌超過這個比例才算 +1／−1 */
  slopeBand: 0.01,
  /** RSI(14) ≥ 高標 → +1；≤ 低標 → −1 */
  rsiHigh: 55,
  rsiLow: 45,
  /** 離歷史高點的跌幅：小於 near（例如 −20% 以內）→ +1；大於 deep（例如 −40% 以上）→ −1 */
  ddNear: -0.2,
  ddDeep: -0.4,
  /** 相似日子後來上漲的比例 ≥ up 而且中位數 > 0 → +1；≤ down 而且中位數 < 0 → −1 */
  analogUp: 0.6,
  analogDown: 0.4,
  /** 相似日子的數量 */
  analogK: 30,
  /** 至少要找到幾個相似日子才算 */
  analogMin: 15,
} as const;

export type Score = -1 | 0 | 1;

export type InputKey = 'ma200' | 'slope' | 'rsi' | 'macd' | 'drawdown' | 'analog1m' | 'analog3m';

export interface AnalogOutcome {
  n: number;
  up: number;
  median: number;
}

/** 某一天算出來的原始數字（還沒打分） */
export interface RawInputs {
  index: number;
  date: string;
  close: number;
  ma200: number | null;
  /** 1 個月前的 200 日均線 */
  ma200Prev: number | null;
  rsi: number | null;
  dif: number | null;
  signal: number | null;
  /** 歷史高點（收盤價） */
  ath: number;
  analog1m: AnalogOutcome | null;
  analog3m: AnalogOutcome | null;
}

export interface Prepared {
  candles: readonly Candle[];
  cal: Calendar;
  ma200: (number | null)[];
  rsi: (number | null)[];
  dif: (number | null)[];
  signal: (number | null)[];
  ath: number[];
  features: (number[] | null)[];
}

type Asset = Pick<AssetConfig, 'tradesOnWeekends'>;

/** 一次算好整段歷史要用的指標序列 */
export function prepare(candles: readonly Candle[], asset: Asset): Prepared {
  const cal = calendarFor(asset);
  const c = candles.map((x) => x.close);
  const fast = ema(c, 12);
  const slow = ema(c, 26);
  const dif = c.map((_, i) => (fast[i] === null || slow[i] === null ? null : fast[i]! - slow[i]!));
  const signal = ema(dif, 9);
  let hi = 0;
  const ath = c.map((v) => (hi = Math.max(hi, v)));
  return { candles, cal, ma200: sma(c, 200), rsi: rsiSeries(c, 14), dif, signal, ath, features: buildFeatures(candles, cal) };
}

/**
 * 第 t 根的「相似走勢」：只用 t 以前的資料標準化，只從「結果已經知道」的日子（t − 90 以前）找最像的 30 個，
 * 回傳它們之後 1 個月、3 個月上漲的比例和中位數。資料不夠時是 null。
 */
export function analogAt(p: Prepared, t: number, k: number = RULE.analogK): { m1: AnalogOutcome; m3: AnalogOutcome } | null {
  if (!p.features[t]) return null;
  const hs = horizonsFor({ tradesOnWeekends: p.cal.week === 7 });
  const h1 = hs[1]!.bars;
  const h3 = hs[2]!.bars;
  const z = standardize(p.features.slice(0, t + 1));
  const analogs = findAnalogs(z, t, { k, minGap: p.cal.month, maxIdx: t - h3 });
  if (analogs.length < Math.min(k, RULE.analogMin)) return null;
  const c = p.candles;
  const pack = (bars: number): AnalogOutcome => {
    const st = outcomeStats(analogs.map((a) => c[a.index + bars]!.close / c[a.index]!.close - 1)) as OutcomeStats;
    return { n: st.n, up: st.up, median: st.median };
  };
  return { m1: pack(h1), m3: pack(h3) };
}

/** 第 t 根的原始數字；withAnalog = false 時不算相似走勢（比較花時間） */
export function rawAt(p: Prepared, t: number, withAnalog = true): RawInputs {
  const a = withAnalog ? analogAt(p, t) : null;
  return {
    index: t,
    date: p.candles[t]!.time,
    close: p.candles[t]!.close,
    ma200: p.ma200[t] ?? null,
    ma200Prev: t - p.cal.month >= 0 ? (p.ma200[t - p.cal.month] ?? null) : null,
    rsi: p.rsi[t] ?? null,
    dif: p.dif[t] ?? null,
    signal: p.signal[t] ?? null,
    ath: p.ath[t]!,
    analog1m: a?.m1 ?? null,
    analog3m: a?.m3 ?? null,
  };
}

export interface ScoredInput {
  key: InputKey;
  score: Score;
}

const analogScore = (a: AnalogOutcome | null): Score => {
  if (!a) return 0;
  if (a.up >= RULE.analogUp && a.median > 0) return 1;
  if (a.up <= RULE.analogDown && a.median < 0) return -1;
  return 0;
};

/** 每個輸入打分；資料不夠算的輸入記 0 分 */
export function scoreInputs(r: RawInputs): ScoredInput[] {
  const dist = r.ma200 ? r.close / r.ma200 - 1 : null;
  const slope = r.ma200 && r.ma200Prev ? r.ma200 / r.ma200Prev - 1 : null;
  const dd = r.close / r.ath - 1;
  const osc = r.dif !== null && r.signal !== null ? r.dif - r.signal : null;
  return [
    { key: 'ma200', score: dist === null ? 0 : dist >= RULE.ma200Band ? 1 : dist <= -RULE.ma200Band ? -1 : 0 },
    { key: 'slope', score: slope === null ? 0 : slope >= RULE.slopeBand ? 1 : slope <= -RULE.slopeBand ? -1 : 0 },
    { key: 'rsi', score: r.rsi === null ? 0 : r.rsi >= RULE.rsiHigh ? 1 : r.rsi <= RULE.rsiLow ? -1 : 0 },
    { key: 'macd', score: osc === null ? 0 : osc > 0 ? 1 : osc < 0 ? -1 : 0 },
    { key: 'drawdown', score: dd >= RULE.ddNear ? 1 : dd <= RULE.ddDeep ? -1 : 0 },
    { key: 'analog1m', score: analogScore(r.analog1m) },
    { key: 'analog3m', score: analogScore(r.analog3m) },
  ];
}

export const totalScore = (s: readonly ScoredInput[]): number => s.reduce((a, x) => a + x.score, 0);

export function leanOf(total: number): Lean {
  return total >= RULE.threshold ? 'bull' : total <= -RULE.threshold ? 'bear' : 'neutral';
}

/* ───────── 驗證：把這套規則放回過去，看它說「偏多／偏空」的那幾週，之後實際怎麼走 ───────── */

export interface GroupStats {
  /** 有幾週 */
  n: number;
  /** 其中之後上漲的週數 */
  ups: number;
  /** 上漲的比例（n = 0 時是 null） */
  upShare: number | null;
  /** 之後漲跌幅的中位數（n = 0 時是 null） */
  median: number | null;
}

export type GroupKey = Lean | 'all';

/** 把每一週「當時的判讀」和「之後的漲跌幅」依判讀分組統計；all 是所有週（基準） */
export function summarizeByLean(rows: readonly { lean: Lean; ret: number }[]): Record<GroupKey, GroupStats> {
  const stat = (rs: readonly { ret: number }[]): GroupStats => {
    if (!rs.length) return { n: 0, ups: 0, upShare: null, median: null };
    const sorted = rs.map((x) => x.ret).sort((a, b) => a - b);
    const ups = sorted.filter((x) => x > 0).length;
    const mid = sorted.length >> 1;
    const median = sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
    return { n: rs.length, ups, upShare: ups / rs.length, median };
  };
  return {
    bull: stat(rows.filter((r) => r.lean === 'bull')),
    neutral: stat(rows.filter((r) => r.lean === 'neutral')),
    bear: stat(rows.filter((r) => r.lean === 'bear')),
    all: stat(rows),
  };
}

export type Verdict = 'separates' | 'bullOnly' | 'bearOnly' | 'no' | 'tooFew';

/** 每組至少要有幾週才下結論 */
export const MIN_WEEKS = 20;
/**
 * 上漲比例和基準差到這麼多（10 個百分點）才算「有差」：
 * 相鄰的週，之後的 1 個月、3 個月大部分重疊，實際獨立的次數比週數少很多，差幾個百分點很可能只是巧合。
 */
export const MIN_GAP = 0.1;

/**
 * 這套規則有沒有打贏「所有週」的基準：
 * - separates：偏多的週上漲比例比基準高 MIN_GAP 以上、偏空的週比基準低 MIN_GAP 以上，而且偏多的中位數比偏空高
 * - bullOnly／bearOnly：只有一邊符合；no：兩邊都不符合；tooFew：偏多或偏空的週數不到 MIN_WEEKS
 */
export function verdictOf(g: Record<GroupKey, GroupStats>): Verdict {
  if (g.bull.n < MIN_WEEKS || g.bear.n < MIN_WEEKS) return 'tooFew';
  const base = g.all.upShare!;
  const bullOk = g.bull.upShare! >= base + MIN_GAP;
  const bearOk = g.bear.upShare! <= base - MIN_GAP;
  if (bullOk && bearOk && g.bull.median! > g.bear.median!) return 'separates';
  if (bullOk && !bearOk) return 'bullOnly';
  if (bearOk && !bullOk) return 'bearOnly';
  return 'no';
}

export interface HorizonValidation {
  key: '1m' | '3m';
  label: string;
  bars: number;
  groups: Record<GroupKey, GroupStats>;
  verdict: Verdict;
}

export interface ValidationResult {
  /** 檢驗的第一週、最後一週（站在哪一天） */
  from: string;
  to: string;
  /** 每週檢驗一次，總共幾週有判讀（不論後來有沒有結果） */
  weeks: number;
  /** 各判讀有幾週（所有有判讀的週） */
  leanWeeks: Record<Lean, number>;
  horizons: HorizonValidation[];
}

/**
 * 回頭驗證：過去 years 年，每隔 1 週假裝站在當天，只用當時已知的資料算判讀，
 * 再看之後 1 個月、3 個月實際漲跌。結果只是過去的次數，不是機率。
 * 相鄰的週，後面的 1 個月／3 個月會重疊，所以週數不等於獨立的次數。
 */
export function validateRule(candles: readonly Candle[], asset: Asset, opts: { years?: number; prepared?: Prepared } = {}): ValidationResult | null {
  const p = opts.prepared ?? prepare(candles, asset);
  const hs = horizonsFor(asset);
  const horizons = [hs[1]!, hs[2]!];
  const last = candles.length - 1;
  const start = Math.max(0, last - Math.round((opts.years ?? 5) * p.cal.year));
  const rows: { t: number; lean: Lean }[] = [];
  for (let t = start; t <= last - horizons[0]!.bars; t += p.cal.week) {
    const r = rawAt(p, t);
    if (!r.analog1m || !r.analog3m || r.ma200 === null) continue;
    rows.push({ t, lean: leanOf(totalScore(scoreInputs(r))) });
  }
  if (!rows.length) return null;
  const leanWeeks: Record<Lean, number> = { bull: 0, neutral: 0, bear: 0 };
  for (const r of rows) leanWeeks[r.lean]++;
  const out: HorizonValidation[] = horizons.map((h, j) => {
    const used = rows
      .filter((r) => r.t + h.bars <= last)
      .map((r) => ({ lean: r.lean, ret: candles[r.t + h.bars]!.close / candles[r.t]!.close - 1 }));
    const groups = summarizeByLean(used);
    return { key: j === 0 ? '1m' : '3m', label: h.label, bars: h.bars, groups, verdict: verdictOf(groups) };
  });
  return { from: candles[rows[0]!.t]!.time, to: candles[rows[rows.length - 1]!.t]!.time, weeks: rows.length, leanWeeks, horizons: out };
}

export interface Reading {
  raw: RawInputs;
  inputs: ScoredInput[];
  total: number;
  lean: Lean;
}

/** 現在（最後一根已收盤的 K 棒）的判讀 */
export function currentReading(p: Prepared): Reading | null {
  const t = p.candles.length - 1;
  if (t < 0) return null;
  const raw = rawAt(p, t);
  if (raw.ma200 === null || !raw.analog1m || !raw.analog3m) return null;
  const inputs = scoreInputs(raw);
  const total = totalScore(inputs);
  return { raw, inputs, total, lean: leanOf(total) };
}
