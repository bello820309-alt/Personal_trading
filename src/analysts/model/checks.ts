import { valueOn, type CompactSeries } from '../../data/extra';
import { fmtNum } from '../../data/format';
import type { Candle } from '../../data/types';

/*
 * 方法庫的「歷史驗證」：用本站的資料（比特幣 2014/9 起、VOO 2010/9 起、MVRV、FOMC）
 * 檢查 Benjamin Cowen 的規則在過去每一次是不是成立。不靠印象，每一個案例都列出數字。
 * 只檢查已經結束的案例（今年這一次還在進行中，放在 note 裡當參考，不算進命中率）。
 */

export interface CheckInput {
  btc: Candle[];
  voo?: Candle[];
  mvrv?: CompactSeries;
  /** FOMC 決策：日期（美國時間）和調整幾個百分點 */
  fomc: { date: string; change: number }[];
}

export interface CheckCase {
  label: string;
  /** null = 資料不夠，不算 */
  ok: boolean | null;
  detail: string;
}

export interface CheckResult {
  id: string;
  title: string;
  cases: CheckCase[];
  hits: number;
  total: number;
  /** 今年這一次的狀況（不算進命中率） */
  now?: string;
}

const DAY = 86400000;
const ms = (d: string) => Date.parse(`${d}T00:00:00Z`);
const days = (a: string, b: string) => Math.round((ms(b) - ms(a)) / DAY);
const addDays = (d: string, n: number) => new Date(ms(d) + n * DAY).toISOString().slice(0, 10);
const pct = (x: number) => `${x >= 0 ? '+' : ''}${fmtNum(x * 100, 1)}%`;
const md = (d: string) => `${d.slice(0, 4)}/${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;

function between(c: Candle[], from: string, to: string): Candle[] {
  return c.filter((x) => x.time >= from && x.time <= to);
}
function minBy(c: Candle[], f: (x: Candle) => number): Candle | undefined {
  return c.reduce<Candle | undefined>((m, x) => (!m || f(x) < f(m) ? x : m), undefined);
}
function maxBy(c: Candle[], f: (x: Candle) => number): Candle | undefined {
  return c.reduce<Candle | undefined>((m, x) => (!m || f(x) > f(m) ? x : m), undefined);
}
function onOrAfter(c: Candle[], d: string): Candle | undefined {
  return c.find((x) => x.time >= d);
}
/** 一段期間裡「從高點到之後的低點」最大跌幅 */
function maxDrawdown(c: Candle[]): { dd: number; peak: Candle; trough: Candle } | null {
  let peak = c[0];
  let best: { dd: number; peak: Candle; trough: Candle } | null = null;
  for (const x of c) {
    if (!peak || x.high > peak.high) peak = x;
    const dd = x.low / peak.high - 1;
    if (!best || dd < best.dd) best = { dd, peak, trough: x };
  }
  return best;
}
const result = (id: string, title: string, cases: CheckCase[], now?: string): CheckResult => ({
  id,
  title,
  cases,
  hits: cases.filter((x) => x.ok === true).length,
  total: cases.filter((x) => x.ok !== null).length,
  now,
});

const MIDTERMS = [2014, 2018, 2022];
const lastTime = (c: Candle[]) => c[c.length - 1]?.time ?? '';

/** 比特幣的大空頭：歷史高點 → 那一輪的最低點（只取本站資料裡完整的兩次） */
function btcBears(btc: Candle[]) {
  return [
    { label: '2017～2018', peakFrom: '2017-11-01', peakTo: '2018-01-31', lowTo: '2019-03-31' },
    { label: '2021～2022', peakFrom: '2021-10-01', peakTo: '2021-12-31', lowTo: '2023-03-31' },
  ].flatMap((b) => {
    const peak = maxBy(between(btc, b.peakFrom, b.peakTo), (x) => x.high);
    if (!peak) return [];
    const low = minBy(between(btc, peak.time, b.lowTo), (x) => x.low);
    return low ? [{ label: b.label, peak, low }] : [];
  });
}

export function runChecks(input: CheckInput): Record<string, CheckResult> {
  const { btc, voo, mvrv, fomc } = input;
  const out: Record<string, CheckResult> = {};
  const last = lastTime(btc);

  // 1. 期中選舉年比特幣全年（含隔年 1 月）的最低點出現在第四季～隔年 1/15
  out['midterm-q4-low'] = result(
    'midterm-q4-low',
    '期中選舉年，比特幣那一年（含隔年 1 月）的最低點出現在 10/1～隔年 1/15',
    MIDTERMS.map((y) => {
      const seg = between(btc, `${y}-01-01`, `${y + 1}-01-31`);
      const low = minBy(seg, (x) => x.low);
      if (!low || seg.length < 100) return { label: String(y), ok: null, detail: '資料不夠' };
      const ok = low.time >= `${y}-10-01` && low.time <= `${y + 1}-01-15`;
      return { label: String(y), ok, detail: `最低點在 ${md(low.time)}（${fmtNum(low.low)}）${y === 2014 ? '；本站資料從 2014/9 開始，只看得到 9 月以後' : ''}` };
    }),
  );

  // 2. 期中選舉年美股年初、年底各修正一次（各 5% 以上）
  if (voo) {
    out['midterm-stock-two-drops'] = result(
      'midterm-stock-two-drops',
      '期中選舉年，美股（VOO）1～4 月和 8～12 月各跌一次 5% 以上',
      MIDTERMS.map((y) => {
        const a = maxDrawdown(between(voo, `${y}-01-01`, `${y}-04-30`));
        const b = maxDrawdown(between(voo, `${y}-08-01`, `${y}-12-31`));
        if (!a || !b) return { label: String(y), ok: null, detail: '資料不夠' };
        return {
          label: String(y),
          ok: a.dd <= -0.05 && b.dd <= -0.05,
          detail: `年初最多跌 ${pct(a.dd)}（${md(a.trough.time)}），年底最多跌 ${pct(b.dd)}（${md(b.trough.time)}）`,
        };
      }),
    );
  }

  // 3. 期中選舉年感恩節之後 60 天內，比特幣日 K 結束價比感恩節低 5% 以上
  const thanksgiving: Record<number, string> = { 2014: '2014-11-27', 2018: '2018-11-22', 2022: '2022-11-24', 2026: '2026-11-26' };
  const tg = (y: number) => {
    const d = onOrAfter(btc, thanksgiving[y]!);
    if (!d) return null;
    const after = between(btc, addDays(d.time, 1), addDays(d.time, 60));
    const low = minBy(after, (x) => x.close);
    return low ? { d, low, ch: low.close / d.close - 1, n: days(d.time, low.time), full: after.length >= 55 } : null;
  };
  const tgNow = tg(2026);
  out['post-thanksgiving'] = result(
    'post-thanksgiving',
    '期中選舉年感恩節之後 60 天內，比特幣日 K 結束價比感恩節那天再低 5% 以上',
    MIDTERMS.map((y) => {
      const r = tg(y);
      if (!r) return { label: String(y), ok: null, detail: '資料不夠' };
      return { label: String(y), ok: r.ch <= -0.05, detail: `感恩節收盤 ${fmtNum(r.d.close)}，之後最低收盤 ${fmtNum(r.low.close)}（${pct(r.ch)}，第 ${r.n} 天）` };
    }),
    tgNow ? `2026：感恩節收盤 ${fmtNum(tgNow.d.close)}，到 ${md(last)} 最低收盤 ${fmtNum(tgNow.low.close)}（${pct(tgNow.ch)}）` : undefined,
  );

  // 升息循環的第一次升息：前一次調整利率是降息（或從來沒升過）
  const firstHikes: string[] = [];
  let prev = 0;
  for (const f of fomc) {
    if (f.change > 0 && prev <= 0) firstHikes.push(f.date);
    if (f.change !== 0) prev = f.change;
  }
  const hikePath = (d: string, span: number) => {
    const h = onOrAfter(btc, d);
    if (!h) return null;
    const after = between(btc, addDays(h.time, 1), addDays(h.time, span));
    const low = minBy(after, (x) => x.close);
    return low ? { h, low, ratio: low.close / h.close, n: days(h.time, low.time), full: days(h.time, last) >= span } : null;
  };
  // 4. 第一次升息之後 270 天內，比特幣日 K 結束價最低到升息那天的幾倍（他說平均 0.68）
  const fh = firstHikes.map((d) => ({ d, r: hikePath(d, 270) }));
  const fhDone = fh.filter((x) => x.r?.full);
  const fhNow = fh.find((x) => x.r && !x.r.full);
  out['first-hike-drop'] = result(
    'first-hike-drop',
    '升息循環的第一次升息之後 270 天內，比特幣日 K 結束價跌到升息那天的 0.85 倍以下',
    fhDone.map(({ d, r }) => ({
      label: d.slice(0, 7),
      ok: r!.ratio <= 0.85,
      detail: `升息那天收盤 ${fmtNum(r!.h.close)}，之後最低收盤 ${fmtNum(r!.low.close)}（${fmtNum(r!.ratio, 2)} 倍，第 ${r!.n} 天）`,
    })),
    fhDone.length
      ? `過去 ${fhDone.length} 次平均最低到 ${fmtNum(fhDone.reduce((s, x) => s + x.r!.ratio, 0) / fhDone.length, 2)} 倍${
          fhNow?.r ? `；這次（${md(fhNow.d)} 升息）到 ${md(last)} 最低 ${fmtNum(fhNow.r.ratio, 2)} 倍（第 ${fhNow.r.n} 天）` : ''
        }`
      : undefined,
  );

  // 5. 期中選舉年 9 月升息之後，比特幣在第 49～81 天見底（和方法庫 sept-hike-day 的說法一致）
  const septHikes = fomc.filter((f) => f.change > 0 && MIDTERMS.concat(2026).includes(Number(f.date.slice(0, 4))) && f.date.slice(5, 7) === '09');
  const sh = septHikes.map((f) => ({ d: f.date, r: hikePath(f.date, 150) }));
  const shNow = sh.find((x) => x.r && !x.r.full);
  out['sept-hike-bottom-day'] = result(
    'sept-hike-bottom-day',
    '期中選舉年 9 月升息之後，比特幣在第 49～81 天跌到最低（150 天內的最低日 K 結束價）',
    sh
      .filter((x) => x.r?.full)
      .map(({ d, r }) => ({ label: d.slice(0, 7), ok: r!.n >= 49 && r!.n <= 81, detail: `最低收盤在 ${md(r!.low.time)}，升息後第 ${r!.n} 天（${fmtNum(r!.ratio, 2)} 倍）` })),
    shNow?.r ? `2026：${md(shNow.d)} 升息，到 ${md(last)} 是第 ${days(shNow.d, last)} 天；目前最低收盤在第 ${shNow.r.n} 天` : undefined,
  );

  // 6. 每一次大空頭，比特幣都跌到實現價格以下（MVRV < 1）
  if (mvrv) {
    const bears = [
      { label: '2014～2015', from: '2014-09-17', to: '2015-12-31' },
      ...btcBears(btc).map((b) => ({ label: b.label, from: b.peak.time, to: addDays(b.low.time, 90) })),
    ];
    out['realized-price-bear'] = result(
      'realized-price-bear',
      '每一次大空頭，比特幣都跌到實現價格（大家的平均成本）以下，也就是 MVRV 小於 1',
      bears.map((b) => {
        let minV = Infinity;
        let minD = '';
        for (const c of between(btc, b.from, b.to)) {
          const v = valueOn(mvrv, c.time);
          if (v != null && v < minV) (minV = v), (minD = c.time);
        }
        if (!Number.isFinite(minV)) return { label: b.label, ok: null, detail: '沒有 MVRV 資料' };
        return { label: b.label, ok: minV < 1, detail: `MVRV 最低 ${fmtNum(minV, 2)}（${md(minD)}）` };
      }),
    );
  }

  // 7、8. 空頭跌幅、長度
  const bears = btcBears(btc);
  const ath = maxBy(btc, (x) => x.high);
  const athLow = ath ? minBy(between(btc, ath.time, last), (x) => x.low) : undefined;
  out['bear-drawdown-diminishing'] = result(
    'bear-drawdown-diminishing',
    '每一次大空頭的跌幅比上一次少（本站資料只有兩次完整的空頭，只能比一次）',
    bears.slice(1).map((b, i) => {
      const prevB = bears[i]!;
      const a = prevB.low.low / prevB.peak.high - 1;
      const c = b.low.low / b.peak.high - 1;
      return { label: `${prevB.label} → ${b.label}`, ok: c > a, detail: `${pct(a)} → ${pct(c)}` };
    }),
    ath && athLow ? `這次：${md(ath.time)} 最高 ${fmtNum(ath.high)} → ${md(athLow.time)} 最低 ${fmtNum(athLow.low)}（${pct(athLow.low / ath.high - 1)}）` : undefined,
  );
  out['bear-duration'] = result(
    'bear-duration',
    '大空頭從最高點到最低點大約 50～60 週',
    bears.map((b) => {
      const w = days(b.peak.time, b.low.time) / 7;
      return { label: b.label, ok: w >= 50 && w <= 60, detail: `${md(b.peak.time)} → ${md(b.low.time)}，約 ${fmtNum(w, 1)} 週` };
    }),
    ath ? `這次：${md(ath.time)} 最高到 ${md(last)} 約 ${fmtNum(days(ath.time, last) / 7, 1)} 週` : undefined,
  );

  // 9. 今年的走勢最像哪一年（年初到今天的漲跌路徑，相關係數）
  const pathCorr = (c: Candle[], label: string) => {
    const year = Number(lastTime(c).slice(0, 4));
    const dayOfYear = days(`${year}-01-01`, lastTime(c));
    const path = (y: number) => {
      const seg = between(c, `${y}-01-01`, addDays(`${y}-01-01`, dayOfYear));
      if (seg.length < 30 || seg[0]!.time > `${y}-01-10`) return null;
      const base = seg[0]!.close;
      // 依「第幾天」對齊，取每 7 天一點
      const pts: number[] = [];
      for (let k = 0; k <= dayOfYear; k += 7) {
        const x = onOrAfter(seg, addDays(`${y}-01-01`, k));
        if (x) pts.push(Math.log(x.close / base));
      }
      return pts;
    };
    const now = path(year);
    if (!now) return null;
    const corr = (a: number[], b: number[]) => {
      const n = Math.min(a.length, b.length);
      const ma = a.slice(0, n).reduce((s, x) => s + x, 0) / n;
      const mb = b.slice(0, n).reduce((s, x) => s + x, 0) / n;
      let sab = 0, saa = 0, sbb = 0;
      for (let i = 0; i < n; i++) (sab += (a[i]! - ma) * (b[i]! - mb)), (saa += (a[i]! - ma) ** 2), (sbb += (b[i]! - mb) ** 2);
      return sab / Math.sqrt(saa * sbb);
    };
    const ranks: { y: number; r: number }[] = [];
    for (let y = year - 12; y < year; y++) {
      const p = path(y);
      if (p) ranks.push({ y, r: corr(now, p) });
    }
    ranks.sort((a, b) => b.r - a.r);
    const pos = ranks.findIndex((x) => x.y === 2018) + 1;
    return {
      label,
      ok: pos > 0 ? pos <= 2 : null,
      detail: `${year} 年到 ${md(lastTime(c))} 的走勢，和過去各年同一段比的相關係數：${ranks
        .slice(0, 3)
        .map((x) => `${x.y} 年 ${fmtNum(x.r, 2)}`)
        .join('、')}；2018 年排第 ${pos}（共 ${ranks.length} 年）`,
    };
  };
  out['analog-2018'] = result(
    'analog-2018',
    '今年（年初到現在）的走勢，2018 年是最像的前兩名',
    [pathCorr(btc, '比特幣'), voo ? pathCorr(voo, 'VOO') : null].filter((x): x is CheckCase => !!x),
  );

  // 10. 空頭那一年的低點在 12 月聯準會開會前後（±10 天）
  const decFomc = (y: number) => fomc.find((f) => f.date.startsWith(`${y}-12`))?.date;
  const decCases: CheckCase[] = [];
  for (const y of [2018, 2022]) {
    const f = decFomc(y);
    if (!f) continue;
    for (const [name, c] of [['比特幣', btc], ['VOO', voo]] as const) {
      if (!c) continue;
      const low = minBy(between(c, `${y}-01-01`, `${y}-12-31`), (x) => x.low);
      if (!low) continue;
      const gap = days(f, low.time);
      decCases.push({ label: `${y} ${name}`, ok: Math.abs(gap) <= 10, detail: `全年最低在 ${md(low.time)}，12 月聯準會是 ${md(f)}（差 ${Math.abs(gap)} 天）` });
    }
  }
  out['dec-fomc-bottom'] = result('dec-fomc-bottom', '空頭那一年的最低點，出現在 12 月聯準會開會前後 10 天內', decCases);

  // 11. 空頭的低點前 30 天內，有一次爆量（成交量 ≥ 前 20 天平均的 2 倍）
  const cycleLows = [
    { label: '2015/1', from: '2014-12-01', to: '2015-02-28' },
    { label: '2018/12', from: '2018-11-01', to: '2019-01-31' },
    { label: '2022/11', from: '2022-10-15', to: '2022-12-31' },
  ];
  out['capitulation-volume'] = result(
    'capitulation-volume',
    '大空頭的最低點之前 30 天內，出現過爆量（成交量是前 20 天平均的 2 倍以上）',
    cycleLows.map((w) => {
      const low = minBy(between(btc, w.from, w.to), (x) => x.low);
      if (!low) return { label: w.label, ok: null, detail: '資料不夠' };
      const i = btc.indexOf(low);
      let best = 0;
      let bestDay = '';
      for (let k = Math.max(20, i - 30); k <= i; k++) {
        const avg = btc.slice(k - 20, k).reduce((s, x) => s + x.volume, 0) / 20;
        const r = avg > 0 ? btc[k]!.volume / avg : 0;
        if (r > best) (best = r), (bestDay = btc[k]!.time);
      }
      return { label: w.label, ok: best >= 2, detail: `低點 ${md(low.time)}；之前 30 天量最大是 ${md(bestDay)}，前 20 天平均的 ${fmtNum(best, 2)} 倍` };
    }),
  );

  // 12. 跌破 200 週均線時，最深跌到均線下方多少（他說 2015、2020 年約 30%）
  const sma = (i: number, n: number) => (i + 1 >= n ? btc.slice(i + 1 - n, i + 1).reduce((s, x) => s + x.close, 0) / n : null);
  const N = 1400; // 200 週 ≈ 1400 天（比特幣每天都有 K 棒）
  out['ma200w-undercut'] = result(
    'ma200w-undercut',
    '大跌跌破 200 週均線時，最深跌到均線下方 20% 以上（本站資料要 2018 年以後才算得出 200 週均線）',
    [
      { label: '2020/3', from: '2020-03-01', to: '2020-04-30' },
      { label: '2022/6～11', from: '2022-06-01', to: '2022-12-31' },
    ].map((w) => {
      let deepest = 0;
      let at = '';
      for (const c of between(btc, w.from, w.to)) {
        const m = sma(btc.indexOf(c), N);
        if (m == null) continue;
        const d = c.low / m - 1;
        if (d < deepest) (deepest = d), (at = c.time);
      }
      return at ? { label: w.label, ok: deepest <= -0.2, detail: `最深在 ${md(at)}，低於 200 週均線 ${pct(deepest)}` } : { label: w.label, ok: null, detail: '資料不夠' };
    }),
  );

  // 13. 週線跌破牛市支撐帶（20 週 SMA、21 週 EMA）：之前在帶子上面 8 週以上，跌破之後 26 週內再跌 20% 以上
  const weekly = toWeekly(btc);
  const wc = weekly.map((w) => w.close);
  const sma20 = wc.map((_, i) => (i >= 19 ? wc.slice(i - 19, i + 1).reduce((a, b) => a + b, 0) / 20 : null));
  const ema21: (number | null)[] = [];
  wc.forEach((c, i) => ema21.push(i === 0 ? c : ema21[i - 1]! + (2 / 22) * (c - ema21[i - 1]!)));
  const bmsbCases: CheckCase[] = [];
  let above = 0;
  for (let i = 21; i < weekly.length; i++) {
    const lo = Math.min(sma20[i]!, ema21[i]!);
    const hi = Math.max(sma20[i]!, ema21[i]!);
    const w = weekly[i]!;
    if (w.close > hi) {
      above++;
      continue;
    }
    if (w.close < lo && above >= 8) {
      const endTime = addDays(w.time, 26 * 7);
      const after = between(btc, addDays(w.time, 1), endTime);
      const low = minBy(after, (x) => x.low);
      if (low) {
        const ch = low.low / w.close - 1;
        bmsbCases.push(
          endTime <= last
            ? { label: md(w.time), ok: ch <= -0.2, detail: `週收盤 ${fmtNum(w.close)} 跌破支撐帶，之後 26 週最低 ${fmtNum(low.low)}（${pct(ch)}）` }
            : { label: md(w.time), ok: null, detail: `週收盤 ${fmtNum(w.close)} 跌破支撐帶，還沒滿 26 週（到目前最低 ${pct(ch)}）` },
        );
      }
    }
    if (w.close < lo) above = 0;
  }
  out['bmsb-loss'] = result('bmsb-loss', '比特幣在牛市支撐帶上面待了 8 週以上、週收盤跌破之後，26 週內再跌 20% 以上', bmsbCases);

  // 14. 黃金交叉（50 日均線往上穿過 200 日均線）之後 30 天內，比特幣日 K 結束價先跌 5% 以上
  const closes = btc.map((x) => x.close);
  const smaN = (i: number, n: number) => (i + 1 >= n ? closes.slice(i + 1 - n, i + 1).reduce((a, b) => a + b, 0) / n : null);
  const gcCases: CheckCase[] = [];
  let lastCross = -999;
  for (let i = 200; i < btc.length; i++) {
    const a0 = smaN(i - 1, 50), b0 = smaN(i - 1, 200), a1 = smaN(i, 50), b1 = smaN(i, 200);
    if (a0 == null || b0 == null || a1 == null || b1 == null || !(a0 <= b0 && a1 > b1) || i - lastCross < 60) continue;
    lastCross = i;
    const x = btc[i]!;
    const after = btc.slice(i + 1, i + 31);
    const low = minBy(after, (c) => c.close);
    if (!low || after.length < 30) {
      gcCases.push({ label: md(x.time), ok: null, detail: '還沒滿 30 天' });
      continue;
    }
    const ch = low.close / x.close - 1;
    gcCases.push({ label: md(x.time), ok: ch <= -0.05, detail: `交叉那天收盤 ${fmtNum(x.close)}，之後 30 天最低收盤 ${fmtNum(low.close)}（${pct(ch)}）` });
  }
  out['golden-cross-dip'] = result('golden-cross-dip', '比特幣出現黃金交叉之後 30 天內，日 K 結束價先跌 5% 以上', gcCases);

  // 15. 總統任期對照：川普第二任（2025/1/20 起）的 VOO，和第一任（2017/1/20 起）同一天數的走勢
  if (voo) {
    const termPath = (start: string, n: number) => {
      const base = onOrAfter(voo, start);
      if (!base) return null;
      const pts: number[] = [];
      for (let k = 0; k <= n; k += 7) {
        const x = onOrAfter(voo, addDays(start, k));
        if (x) pts.push(x.close / base.close - 1);
      }
      return pts;
    };
    const n = days('2025-01-20', lastTime(voo));
    const a = termPath('2017-01-20', n);
    const b = termPath('2025-01-20', n);
    if (a && b) {
      const k = Math.min(a.length, b.length);
      const ma = a.slice(0, k).reduce((s2, x) => s2 + x, 0) / k;
      const mb = b.slice(0, k).reduce((s2, x) => s2 + x, 0) / k;
      let sab = 0, saa = 0, sbb = 0;
      for (let i = 0; i < k; i++) (sab += (a[i]! - ma) * (b[i]! - mb)), (saa += (a[i]! - ma) ** 2), (sbb += (b[i]! - mb) ** 2);
      const r = sab / Math.sqrt(saa * sbb);
      out['presidential-term'] = result(
        'presidential-term',
        '川普第二任的美股（VOO）走勢和第一任同一段時間相關係數 0.5 以上',
        [{ label: `就職後 ${n} 天`, ok: r >= 0.5, detail: `相關係數 ${fmtNum(r, 2)}；第一任同一天數漲跌 ${pct(a[k - 1]!)}、第二任 ${pct(b[k - 1]!)}` }],
        (() => {
          const same = onOrAfter(voo, addDays('2017-01-20', n));
          const low = same ? minBy(between(voo, addDays(same.time, 1), addDays(same.time, 60)), (x) => x.low) : undefined;
          return same && low ? `第一任同一天數是 ${md(same.time)}，之後 60 天內最低到 ${md(low.time)}（${pct(low.low / same.close - 1)}）` : undefined;
        })(),
      );
    }
  }

  return out;
}

/** 日 K → 週 K（週一開始；比特幣每天都有 K 棒） */
function toWeekly(c: Candle[]): { time: string; close: number }[] {
  const out: { time: string; close: number }[] = [];
  let key = '';
  for (const x of c) {
    const d = new Date(ms(x.time));
    const monday = new Date(ms(x.time) - ((d.getUTCDay() + 6) % 7) * DAY).toISOString().slice(0, 10);
    if (monday !== key) {
      out.push({ time: x.time, close: x.close });
      key = monday;
    } else {
      out[out.length - 1] = { time: x.time, close: x.close };
    }
  }
  return out;
}
