import { fmtMd, fmtNum } from '../../data/format';
import { closes, crossOver, crossUnder, ema, scanSignals, zip } from '../math/core';
import { getLine, notesOf, type IndicatorDef } from '../types';

export type MacdParams = { fast: number; slow: number; signal: number; source: string };

export const macdIndicator: IndicatorDef<MacdParams> = {
  id: 'macd',
  shortName: 'MACD',
  name: '指數平滑異同移動平均線',
  enName: 'Moving Average Convergence Divergence',
  category: 'trend',
  placement: 'pane',
  params: [
    { key: 'fast', type: 'number', label: '快線 EMA 天數', min: 2, max: 60, step: 1 },
    { key: 'slow', type: 'number', label: '慢線 EMA 天數', min: 3, max: 120, step: 1 },
    { key: 'signal', type: 'number', label: '訊號線天數', min: 2, max: 60, step: 1 },
    {
      key: 'source',
      type: 'select',
      label: '計算用的價格',
      options: [
        { value: 'close', label: '收盤價（國際常用）' },
        { value: 'di', label: 'DI＝(高＋低＋2×收)÷4（台灣傳統算法）' },
      ],
      help: '不同看盤軟體的 MACD 數值略有差異時，先看是不是這個設定不同。',
    },
  ],
  defaults: { fast: 12, slow: 26, signal: 9, source: 'close' },
  compute(candles, p) {
    const src = p.source === 'di' ? candles.map((c) => (c.high + c.low + 2 * c.close) / 4) : closes(candles);
    const dif = zip(ema(src, p.fast), ema(src, p.slow), (a, b) => a - b);
    const sig = ema(dif, p.signal);
    const osc = zip(dif, sig, (a, b) => a - b);
    return {
      lines: [
        {
          key: 'osc',
          label: 'OSC（柱狀體）',
          values: osc,
          kind: 'histogram',
          color: 'up',
          colors: osc.map((v) => (v === null ? null : v >= 0 ? 'up' : 'down')),
        },
        { key: 'dif', label: 'DIF（快線）', values: dif, kind: 'line', color: 's1', width: 2 },
        { key: 'macd', label: 'MACD（訊號線）', values: sig, kind: 'line', color: 's0', width: 2 },
      ],
      levels: [{ value: 0, label: '0 軸' }],
      // 柱狀體要先畫（才不會蓋住線），但說明時先講 DIF、訊號線，再講柱狀體比較好懂
      legendOrder: ['dif', 'macd', 'osc'],
    };
  },
  signals(candles, r) {
    const dif = getLine(r, 'dif');
    const sig = getLine(r, 'macd');
    return scanSignals(
      candles.length,
      (i) => crossOver(dif, sig, i),
      (i) => crossUnder(dif, sig, i),
      'MACD 黃金交叉',
      'MACD 死亡交叉',
    );
  },
  describe(candles, r) {
    const n = candles.length;
    const dif = getLine(r, 'dif')[n - 1];
    const sig = getLine(r, 'macd')[n - 1];
    const osc = getLine(r, 'osc');
    const o1 = osc[n - 1];
    const o0 = osc[n - 2];
    if (dif == null || sig == null || o1 == null) return null;
    const above = dif > sig;
    const positive = dif > 0;
    let tone: 'bullish' | 'bearish' | 'neutral';
    let text: string;
    if (above && positive) {
      tone = 'bullish';
      text = 'DIF 在訊號線之上、也在 0 軸之上：多方動能占優勢。';
    } else if (above && !positive) {
      tone = 'neutral';
      text = 'DIF 在訊號線之上但仍在 0 軸之下：跌勢可能趨緩，但還沒轉成多頭。';
    } else if (!above && positive) {
      tone = 'neutral';
      text = 'DIF 在訊號線之下但仍在 0 軸之上：漲勢的力道在減弱。';
    } else {
      tone = 'bearish';
      text = 'DIF 在訊號線之下、也在 0 軸之下：空方動能占優勢。';
    }
    const side = o1 >= 0 ? '漲' : '跌';
    // 連續幾天往同一個方向變化（同一邊、越來越長或越來越短）
    const growing = o0 != null && Math.abs(o1) > Math.abs(o0);
    let streak = 0;
    for (let i = n - 1; i >= 1; i--) {
      const a = osc[i];
      const b = osc[i - 1];
      if (a == null || b == null || a >= 0 !== o1 >= 0 || b >= 0 !== o1 >= 0) break;
      if (growing ? Math.abs(a) > Math.abs(b) : Math.abs(a) < Math.abs(b)) streak++;
      else break;
    }
    // 今天柱狀體剛換邊（DIF 今天剛穿過訊號線）：昨天和今天在 0 的兩邊，比長短沒有意義
    const flipped = o0 != null && o0 >= 0 !== o1 >= 0;
    const days = streak >= 2 ? `已經連續 ${streak} 天` : '今天剛開始';
    const growth =
      o0 == null
        ? ''
        : flipped
          ? `，今天剛從${o0 >= 0 ? '正值' : '負值'}翻成${o1 >= 0 ? '正值' : '負值'}（DIF 今天剛${o1 >= 0 ? '往上' : '往下'}穿過訊號線）`
          : `，而且${days}${growing ? '放大' : '縮小'}（${side}的力道在${growing ? '增強' : '減弱'}）`;
    const shrinkNote =
      o0 != null && !flipped && !growing
        ? `柱狀體縮小只是 DIF 和訊號線的差距變小（DIF 變化的速度變慢）；DIF 還在訊號線${o1 >= 0 ? '之上' : '之下'}，要等 DIF ${o1 >= 0 ? '往下' : '往上'}穿過訊號線才算交叉，所以「${side}的力道在減弱」不代表已經轉${o1 >= 0 ? '跌' : '漲'}。`
        : '';
    // 才變 1～2 天：要不要算數，各家做法不同
    const streakNote = flipped
      ? `今天才剛交叉，柱狀體只有 ${fmtNum(o1, 3)}：差距這麼小時，隔天價格小小的變動就可能交叉回去。有人交叉當天就算數，比較保守的做法是等交叉後連續 2～3 天都沒有交叉回去。`
      : o0 == null || streak >= 3
        ? ''
        : streak === 2
          ? '柱狀體才連續變化 2 天：有人 2 天就算數，比較保守的做法是等到第 3 天。'
          : '柱狀體只變了一天，可能只是雜訊；有人連續 2 天就算數，比較保守的做法是等到第 3 天。';
    // 最近一次 DIF 和訊號線交叉
    const difL = getLine(r, 'dif');
    const sigL = getLine(r, 'macd');
    let cross = '';
    for (let i = n - 1; i >= 1 && i >= n - 120; i--) {
      const a = difL[i], b = sigL[i], pa = difL[i - 1], pb = sigL[i - 1];
      if (a == null || b == null || pa == null || pb == null) break;
      const golden = pa <= pb && a > b;
      const dead = pa >= pb && a < b;
      if (!golden && !dead) continue;
      const day = fmtMd(candles[i]!.time, candles[candles.length - 1]!.time);
      cross = `最近一次交叉是 ${day} 的${golden ? '黃金交叉（DIF 往上穿過訊號線）' : '死亡交叉（DIF 往下穿過訊號線）'}，發生在 0 軸${a >= 0 ? '之上' : '之下'}，到今天是第 ${n - i} 根 K 棒。`;
      break;
    }
    // DIF 最近幾天剛穿過 0 軸：和「柱狀體縮小、力道減弱」可能同時出現，看起來矛盾，要說清楚
    let zeroNote = '';
    for (let i = n - 1; i >= 1 && i >= n - 5; i--) {
      const a = difL[i], pa = difL[i - 1];
      if (a == null || pa == null) break;
      if (pa <= 0 !== a <= 0) {
        const day = fmtMd(candles[i]!.time, candles[candles.length - 1]!.time);
        zeroNote = `DIF 在 ${day} 剛${a > 0 ? '往上穿過 0 軸（短期均線剛高於長期均線）' : '往下穿過 0 軸（短期均線剛低於長期均線）'}。0 軸看的是短期和長期均線誰高；柱狀體看的是 DIF 和訊號線的差距、也就是 DIF 變化的速度。${
          growing ? '' : `所以「剛穿過 0 軸」和「柱狀體縮小、${side}的力道減弱」可以同時發生：DIF 還在往${a > 0 ? '上' : '下'}走，只是走得比之前慢。`
        }`;
        break;
      }
    }
    return {
      tone,
      // 兩個數字四捨五入後一樣時（剛交叉），多顯示幾位小數，才看得出哪一條比較高
      headline: fmtNum(dif) === fmtNum(sig) ? `DIF ${fmtNum(dif, 4)}／MACD ${fmtNum(sig, 4)}` : `DIF ${fmtNum(dif)}／MACD ${fmtNum(sig)}`,
      detail: `${text}柱狀體（OSC）目前為${o1 >= 0 ? '正值' : '負值'}${growth}。`,
      notes: notesOf(
        ['最近一次交叉', cross],
        ['剛穿過 0 軸', zeroNote],
        ['柱狀體縮小是什麼意思', shrinkNote],
        [flipped ? '剛交叉算不算數' : '柱狀體變幾天才算數', streakNote],
        ['DIF、訊號線、柱狀體是什麼', 'DIF 是短期和長期均線的差距，訊號線是 DIF 的平均，柱狀體是兩者相減；0 軸代表短期和長期均線一樣高。'],
      ),
    };
  },
  strategy: {
    name: 'MACD 黃金交叉買、死亡交叉賣',
    buyRule: 'DIF 由下往上穿越訊號線（MACD 黃金交叉），隔天開盤買進。',
    sellRule: 'DIF 由上往下跌破訊號線（MACD 死亡交叉），隔天開盤賣出。',
  },
};
