import type { AssetConfig, Market } from '../config/assets';
import { asOfCompletedBar, completedPriceWord } from '../data/barWords';
import { fmtDate, fmtNum, fmtPct, fmtPrice } from '../data/format';
import {
  LEAN_LABELS,
  MIN_GAP,
  MIN_WEEKS,
  RULE,
  type AnalogOutcome,
  type GroupKey,
  type GroupStats,
  type InputKey,
  type Reading,
  type Score,
  type ValidationResult,
  type Verdict,
} from './rule';

/* 綜合判讀的白話文字：全部依照算出來的數字，用固定規則寫成句子，沒有寫死的結果 */

export const SCORE_LABEL = (s: Score): string => (s > 0 ? '+1' : s < 0 ? '−1' : '0');
const sgn = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : '0');
const pct0 = (v: number) => fmtPct(v, 0, false);

export interface InputRow {
  key: InputKey;
  title: string;
  /** 現在的數值 */
  value: string;
  /** 它說什麼 */
  says: string;
  /** 為什麼看它 */
  why: string;
  score: Score;
  /** 什麼條件會改變這項的分數 */
  flip: string;
}

/** 依目前的分數，寫出「高於 hi 變 +1、低於 lo 變 −1」會怎麼翻 */
function ladder(score: Score, subject: string, hi: string, lo: string): string {
  if (score < 0) return `${subject}回到 ${lo} 以上 → 0 分；高於 ${hi} → +1 分`;
  if (score > 0) return `${subject}低於 ${hi} → 0 分；低於 ${lo} → −1 分`;
  return `${subject}高於 ${hi} → +1 分；低於 ${lo} → −1 分`;
}

function analogSays(a: AnalogOutcome, span: string, score: Score): string {
  const ups = Math.round(a.up * a.n);
  const head = `${a.n} 個相似日子裡有 ${ups} 個（${pct0(a.up)}）${span}後上漲，中位數 ${fmtPct(a.median)}`;
  const tail =
    score > 0
      ? `：上漲比例 ≥ ${pct0(RULE.analogUp)} 而且中位數是正的，記 +1`
      : score < 0
        ? `：上漲比例 ≤ ${pct0(RULE.analogDown)} 而且中位數是負的，記 −1`
        : `：沒有同時達到 +1 或 −1 的條件，記 0`;
  return head + tail;
}

const ANALOG_FLIP = `相似日子上漲比例 ≥ ${pct0(RULE.analogUp)} 且中位數 > 0 → +1；≤ ${pct0(RULE.analogDown)} 且中位數 < 0 → −1；其他 → 0。每天都重新找一次相似日子，隔天可能就不同`;
const ANALOG_WHY = '從過去的資料找出走勢和現在最像的 30 天，數它們之後漲了幾次。這是過去的次數，不是機率；它用到的數字和上面幾項有重疊，不是各自獨立的證據。';

export function inputRows(reading: Reading, asset: AssetConfig): InputRow[] {
  const r = reading.raw;
  const sc = (k: InputKey) => reading.inputs.find((x) => x.key === k)!.score;
  const ma = r.ma200!;
  const dist = r.close / ma - 1;
  const slope = r.ma200Prev ? ma / r.ma200Prev - 1 : null;
  const dd = r.close / r.ath - 1;
  const osc = r.dif! - r.signal!;
  const px = (v: number) => fmtPrice(v, asset);
  const s = {
    ma200: sc('ma200'),
    slope: sc('slope'),
    rsi: sc('rsi'),
    macd: sc('macd'),
    drawdown: sc('drawdown'),
    analog1m: sc('analog1m'),
    analog3m: sc('analog3m'),
  };
  const band = pct0(RULE.ma200Band);
  const priceWord = completedPriceWord(asset.market, true);
  const rows: InputRow[] = [
    {
      key: 'ma200',
      title: '價格和 200 日均線',
      value: `${priceWord} ${px(r.close)}，200 日均線 ${px(ma)}（${fmtPct(dist, 1)}）`,
      says:
        s.ma200 > 0
          ? `價格高出長期均線 ${band} 以上，長期趨勢偏強，記 +1`
          : s.ma200 < 0
            ? `價格低於長期均線 ${band} 以上，長期趨勢偏弱，記 −1`
            : `價格和長期均線相差不到 ${band}，長期趨勢不明顯，記 0`,
      why: `200 日均線是過去 200 天${priceWord}的平均，用來看長期的方向；價格在它上方或下方，代表最近的價格比長期平均貴或便宜。`,
      score: s.ma200,
      flip: `${ladder(s.ma200, priceWord, px(ma * (1 + RULE.ma200Band)), px(ma * (1 - RULE.ma200Band)))}（均線每天也會動）`,
    },
    {
      key: 'slope',
      title: '200 日均線的方向',
      value: slope === null ? '資料不夠' : `和 1 個月前相比 ${fmtPct(slope, 1)}`,
      says:
        s.slope > 0
          ? `均線在往上走（漲幅超過 ${pct0(RULE.slopeBand)}），長期平均價在墊高，記 +1`
          : s.slope < 0
            ? `均線在往下走（跌幅超過 ${pct0(RULE.slopeBand)}），長期平均價在降低，記 −1`
            : `均線大致持平（變動在 ±${pct0(RULE.slopeBand)} 以內），記 0`,
      why: '只看價格在均線的哪一邊，看不出長期趨勢是在加強還是減弱；均線自己往上或往下，補上這一點。',
      score: s.slope,
      flip: ladder(s.slope, '均線和 1 個月前相比的變化', `+${pct0(RULE.slopeBand)}`, `−${pct0(RULE.slopeBand)}`),
    },
    {
      key: 'rsi',
      title: 'RSI(14)',
      value: `${fmtNum(r.rsi, 1)}`,
      says:
        s.rsi > 0
          ? `RSI ≥ ${RULE.rsiHigh}，最近 14 天上漲的力道大於下跌，記 +1`
          : s.rsi < 0
            ? `RSI ≤ ${RULE.rsiLow}，最近 14 天下跌的力道大於上漲，記 −1${r.rsi! < 30 ? '（低於 30 是一般說的「超賣」區，代表跌得很急，這裡只當成動能偏弱）' : ''}`
            : `RSI 在 ${RULE.rsiLow}～${RULE.rsiHigh} 之間，漲跌力道接近，記 0`,
      why: 'RSI 比較最近 14 天的平均漲幅和平均跌幅，介於 0～100，用來看短期的動能。',
      score: s.rsi,
      flip: ladder(s.rsi, 'RSI ', String(RULE.rsiHigh), String(RULE.rsiLow)),
    },
    {
      key: 'macd',
      title: 'MACD',
      value: `DIF ${fmtNum(r.dif, 0)}、訊號線 ${fmtNum(r.signal, 0)}（柱狀體 ${fmtNum(osc, 0)}）`,
      says:
        s.macd > 0
          ? '快線 DIF 在訊號線上方（柱狀體為正），短期動能比之前強，記 +1'
          : s.macd < 0
            ? '快線 DIF 在訊號線下方（柱狀體為負），短期動能比之前弱，記 −1'
            : '快線和訊號線剛好相等，記 0',
      why: 'MACD 比較短期（12 日）和中期（26 日）的平均價格，DIF 對上訊號線代表動能在加強或減弱。',
      score: s.macd,
      flip: s.macd > 0 ? 'DIF 跌破訊號線（柱狀體轉負）→ −1 分' : 'DIF 升上訊號線（柱狀體轉正）→ +1 分',
    },
    {
      key: 'drawdown',
      title: '離歷史高點多遠',
      value: `歷史高點 ${px(r.ath)}，現在 ${fmtPct(dd, 1)}`,
      says:
        s.drawdown > 0
          ? `離高點不到 ${pct0(-RULE.ddNear)}，仍在高檔附近，記 +1`
          : s.drawdown < 0
            ? `比高點低了 ${pct0(-RULE.ddDeep)} 以上，跌得很深，記 −1`
            : `比高點低 ${pct0(-RULE.ddNear)}～${pct0(-RULE.ddDeep)}，記 0`,
      why: '從最高點跌了多少，看目前處在高檔還是已經大幅回落。這是描述現況，不是預測還會不會跌。',
      score: s.drawdown,
      flip: ladder(s.drawdown, priceWord, px(r.ath * (1 + RULE.ddNear)), px(r.ath * (1 + RULE.ddDeep))),
    },
    {
      key: 'analog1m',
      title: '相似走勢：1 個月後',
      value: `${r.analog1m!.n} 個相似日子，${Math.round(r.analog1m!.up * r.analog1m!.n)} 個上漲（${pct0(r.analog1m!.up)}）、中位數 ${fmtPct(r.analog1m!.median)}`,
      says: analogSays(r.analog1m!, '1 個月', s.analog1m),
      why: ANALOG_WHY,
      score: s.analog1m,
      flip: ANALOG_FLIP,
    },
    {
      key: 'analog3m',
      title: '相似走勢：3 個月後',
      value: `${r.analog3m!.n} 個相似日子，${Math.round(r.analog3m!.up * r.analog3m!.n)} 個上漲（${pct0(r.analog3m!.up)}）、中位數 ${fmtPct(r.analog3m!.median)}`,
      says: analogSays(r.analog3m!, '3 個月', s.analog3m),
      why: ANALOG_WHY,
      score: s.analog3m,
      flip: ANALOG_FLIP,
    },
  ];
  return rows;
}

/** 合計分數離「偏多」「偏空」還差幾分 */
export function distanceText(total: number): string {
  const toBull = RULE.threshold - total;
  const toBear = total + RULE.threshold;
  if (total >= RULE.threshold) return `現在合計 ${sgn(total)} 分，已達偏多門檻（+${RULE.threshold}）；再少 ${total - RULE.threshold + 1} 分就會回到中性`;
  if (total <= -RULE.threshold) return `現在合計 ${sgn(total)} 分，已達偏空門檻（−${RULE.threshold}）；再多 ${-total - RULE.threshold + 1} 分就會回到中性`;
  return `現在合計 ${sgn(total)} 分：再多 ${toBull} 分變偏多，再少 ${toBear} 分變偏空`;
}

const VERDICT_TEXT: Record<Verdict, string> = {
  separates: `偏多的週上漲比例比基準高 ${Math.round(MIN_GAP * 100)} 個百分點以上，偏空的週低 ${Math.round(MIN_GAP * 100)} 個百分點以上，中位數也是偏多較高：這個期間分得開。`,
  bullOnly: `只有偏多的週比基準高 ${Math.round(MIN_GAP * 100)} 個百分點以上；偏空的週沒有比基準低那麼多：只有一邊分得開。`,
  bearOnly: `只有偏空的週比基準低 ${Math.round(MIN_GAP * 100)} 個百分點以上；偏多的週沒有比基準高那麼多：只有一邊分得開。`,
  no: `偏多、偏空的週都沒有和基準拉開 ${Math.round(MIN_GAP * 100)} 個百分點（或方向和預期相反）：這套規則在這段期間沒有打贏基準。`,
  tooFew: `偏多或偏空的週數不到 ${MIN_WEEKS} 週，樣本太少，不下結論。`,
};

export const verdictText = (v: Verdict): string => VERDICT_TEXT[v];

export const GROUP_LABELS: Record<GroupKey, string> = { bull: '偏多', neutral: '中性', bear: '偏空', all: '所有週（基準）' };

export function groupLine(g: GroupStats, span: string): string {
  if (!g.n) return '沒有這種週';
  return `${g.n} 週，${span}後有 ${g.ups} 週上漲（${pct0(g.upShare!)}），中位數 ${fmtPct(g.median!)}`;
}

/** 整體驗證結論：1 個月、3 個月都分得開／只有一部分（含只有一邊分得開）／都沒有 */
export function overallVerdict(v: ValidationResult): 'both' | 'some' | 'none' | 'unknown' {
  const hs = v.horizons.filter((h) => h.verdict !== 'tooFew');
  if (!hs.length) return 'unknown';
  const sep = hs.filter((h) => h.verdict === 'separates').length;
  const part = hs.filter((h) => h.verdict !== 'no').length;
  return sep === hs.length ? 'both' : part > 0 ? 'some' : 'none';
}

export interface Headline {
  /** 一句話結論 */
  main: string;
  /** 第二句：這個結論過去驗證得怎麼樣 */
  check: string;
}

export function headline(reading: Reading, validation: ValidationResult | null, name: string, market: Market = 'crypto'): Headline {
  const main = `截至 ${asOfCompletedBar(reading.raw.date, market)}，用這套規則看，${name}目前是「${LEAN_LABELS[reading.lean]}」（${reading.inputs.length} 項合計 ${sgn(reading.total)} 分；≥ +${RULE.threshold} 偏多、≤ −${RULE.threshold} 偏空）。`;
  if (!validation) return { main, check: '過去的資料不夠，還沒辦法驗證這套規則。' };
  const o = overallVerdict(validation);
  const years = `${fmtDate(validation.from)}～${fmtDate(validation.to)}`;
  const check =
    o === 'both'
      ? `這套規則放回 ${years} 每週檢驗，1 個月後和 3 個月後都分得開偏多和偏空（見下方驗證）；但那是過去的次數，不代表之後也一樣。`
      : o === 'some'
        ? `這套規則放回 ${years} 每週檢驗，只有部分期間分得開偏多和偏空（見下方驗證），所以這個結論只能當成參考。`
        : o === 'none'
          ? `這套規則放回 ${years} 每週檢驗，沒有打贏「所有週」的基準（見下方驗證）：這個結論只是把幾個指標的現況整理在一起，不是過去證明有效的訊號。`
          : `這套規則放回 ${years} 每週檢驗，偏多或偏空的週數太少，不下結論（見下方驗證）。`;
  return { main, check };
}
