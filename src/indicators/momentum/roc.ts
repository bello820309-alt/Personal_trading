import { fmtMd, fmtNum, fmtPctValue } from '../../data/format';
import { closes, crossOver, crossUnder, nulls, scanSignals, sma } from '../math/core';
import { getLine, notesOf, type IndicatorDef, type IndicatorResult } from '../types';

export type RocParams = { period: number; signalPeriod: number };

export const rocIndicator: IndicatorDef<RocParams> = {
  id: 'roc',
  shortName: 'ROC',
  name: '變動率指標（含動量 MTM）',
  enName: 'Rate of Change / Momentum',
  category: 'momentum',
  placement: 'pane',
  params: [
    { key: 'period', type: 'number', label: '比較幾天前', min: 2, max: 120, step: 1 },
    { key: 'signalPeriod', type: 'number', label: '平均線天數（0 = 不顯示）', min: 0, max: 60, step: 1 },
  ],
  defaults: { period: 12, signalPeriod: 6 },
  compute(candles, p) {
    const close = closes(candles);
    const n = close.length;
    const roc = nulls(n);
    const per = Math.max(1, Math.floor(p.period));
    for (let i = per; i < n; i++) {
      const prev = close[i - per] as number;
      roc[i] = prev === 0 ? 0 : (((close[i] as number) - prev) / prev) * 100;
    }
    const lines: IndicatorResult['lines'] = [
      { key: 'roc', label: `ROC(${per})`, values: roc, kind: 'line', color: 's1', width: 2, unit: 'percent' },
    ];
    if (p.signalPeriod > 1) {
      lines.push({
        key: 'rocMa',
        label: `ROC 平均(${p.signalPeriod})`,
        values: sma(roc, p.signalPeriod),
        kind: 'line',
        color: 's0',
        width: 1,
        unit: 'percent',
      });
    }
    return { lines, levels: [{ value: 0, label: '0' }] };
  },
  signals(candles, r) {
    const roc = getLine(r, 'roc');
    return scanSignals(
      candles.length,
      (i) => crossOver(roc, 0, i),
      (i) => crossUnder(roc, 0, i),
      '動能翻正',
      '動能翻負',
    );
  },
  describe(candles, r, p) {
    const n = candles.length;
    const v = getLine(r, 'roc')[n - 1];
    const prev = getLine(r, 'roc')[n - 2];
    if (v == null) return null;
    // 直接說漲幅（跌幅）比昨天大還是小，不說「強／弱」（新手分不出是跌多還是跌少）
    const word = v >= 0 ? '漲' : '跌';
    const bigger = v >= 0 ? v > (prev ?? v) : v < (prev ?? v);
    const accel =
      prev == null || prev === v
        ? ''
        : (prev >= 0) === (v >= 0)
          ? `；昨天是 ${fmtNum(prev, 2)}%，${word}幅比昨天${bigger ? '大' : '小'}`
          : `；昨天是 ${fmtNum(prev, 2)}%，今天從${prev >= 0 ? '漲' : '跌'}翻成${word}`;
    // 比的是哪一天：「12 天前」是往回數 12 根 K 棒（交易日），不是日曆上的 12 天
    const per = Math.max(1, Math.floor(p.period));
    const lastT = candles[n - 1]!.time;
    const base = candles[n - 1 - per];
    const baseText = base ? `（${fmtMd(base.time, lastT)}，收 ${fmtNum(base.close)}）` : '';
    // 今天漲、ROC 卻變差（或今天跌、ROC 卻變好）：比較的那一天換了
    const prevBase = candles[n - 2 - per];
    const dayChg = n >= 2 ? candles[n - 1]!.close / candles[n - 2]!.close - 1 : 0;
    const rocUp = prev != null && v > prev;
    const why =
      prev != null && base && prevBase && dayChg !== 0 && (dayChg > 0) !== rocUp && v !== prev
        ? `今天收盤比前一根${dayChg > 0 ? '漲' : '跌'}了 ${fmtNum(Math.abs(dayChg) * 100, 2)}%，ROC 卻${rocUp ? '變高' : '變低'}，是因為拿來比的那一天往後移了一根：前一根比的是 ${fmtMd(prevBase.time, lastT)}（收 ${fmtNum(prevBase.close)}），今天比的是 ${fmtMd(base.time, lastT)}（收 ${fmtNum(base.close)}）。比較的基準${base.close > prevBase.close ? '漲' : '跌'}了 ${fmtNum(Math.abs(base.close / prevBase.close - 1) * 100, 2)}%，比今天的${dayChg > 0 ? '漲' : '跌'}幅大，所以 ROC 反而${rocUp ? '變高' : '變低'}。ROC 變大變小，要同時看今天和 ${per} 根前那天兩邊的價格。`
        : '';
    return {
      tone: v > 0 ? 'bullish' : v < 0 ? 'bearish' : 'neutral',
      headline: `ROC(${p.period}) = ${fmtNum(v, 2)}%`,
      detail: `和 ${p.period} 根 K 棒前${baseText}相比${v >= 0 ? '上漲' : '下跌'} ${fmtPctValue(Math.abs(v), 2, false)}${accel}。ROC 在 0 以上代表動能向上。`,
      notes: notesOf([`今天${dayChg > 0 ? '漲' : '跌'}了，ROC 為什麼${rocUp ? '變高' : '變低'}`, why]),
    };
  },
  strategy: {
    name: '動能翻正買、翻負賣',
    buyRule: 'ROC 由負轉正（漲過 N 天前的價格），隔天開盤買進。',
    sellRule: 'ROC 由正轉負（跌破 N 天前的價格），隔天開盤賣出。',
  },
};
