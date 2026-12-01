import { fmtMd } from '../data/format';
import { adjustCandles } from '../data/resample';
import type { Candle } from '../data/types';
import { plainLine } from './plain';
import type { Market } from '../config/assets';
import { donchianIndicator } from './trend/donchian';
import { dmiIndicator } from './trend/dmi';
import { ichimokuIndicator } from './trend/ichimoku';
import { macdIndicator } from './trend/macd';
import { maCrossIndicator } from './trend/maCross';
import { emaIndicator, smaIndicator } from './trend/movingAverage';
import { psarIndicator } from './trend/psar';
import { supertrendIndicator } from './trend/supertrend';
import { biasIndicator } from './momentum/bias';
import { cciIndicator } from './momentum/cci';
import { kdIndicator } from './momentum/kd';
import { psyIndicator } from './momentum/psy';
import { rocIndicator } from './momentum/roc';
import { rsiIndicator } from './momentum/rsi';
import { stochRsiIndicator } from './momentum/stochRsi';
import { williamsRIndicator } from './momentum/williamsR';
import { atrIndicator } from './volatility/atr';
import { bollingerIndicator } from './volatility/bollinger';
import { keltnerIndicator } from './volatility/keltner';
import { mfiIndicator } from './volume/mfi';
import { obvIndicator } from './volume/obv';
import { volumeIndicator } from './volume/volume';
import { fibonacciIndicator } from './levels/fibonacci';
import { pivotIndicator } from './levels/pivot';
import { fearGreedIndicator } from './crypto/fearGreed';
import { fundingIndicator } from './crypto/funding';
import { mvrvIndicator } from './crypto/mvrv';
import { activeAddressesIndicator, hashRibbonsIndicator } from './crypto/onchainTrend';
import {
  CATEGORY_ORDER,
  resolveParams,
  type Category,
  type IndicatorContext,
  type IndicatorDef,
  type IndicatorResult,
  type Params,
  type Signal,
  type StateSummary,
} from './types';

/*
 * 所有指標都在這裡註冊。圖表、指標百科、回測、總覽都從這份清單讀取，
 * 所以要新增一個指標（包括你之後自己設計的模型），只要：
 *   1. 在 src/indicators/<分類>/ 新增一個檔案，照 IndicatorDef 的格式寫
 *   2. 在 src/content/indicators/ 新增它的解說
 *   3. 把它加進下面的 INDICATORS
 */
export const INDICATORS: IndicatorDef[] = [
  // 趨勢
  smaIndicator,
  emaIndicator,
  maCrossIndicator,
  macdIndicator,
  dmiIndicator,
  psarIndicator,
  ichimokuIndicator,
  supertrendIndicator,
  donchianIndicator,
  // 動能／擺盪
  rsiIndicator,
  kdIndicator,
  williamsRIndicator,
  cciIndicator,
  rocIndicator,
  biasIndicator,
  stochRsiIndicator,
  psyIndicator,
  // 波動
  bollingerIndicator,
  atrIndicator,
  keltnerIndicator,
  // 量能
  volumeIndicator,
  obvIndicator,
  mfiIndicator,
  // 價位
  fibonacciIndicator,
  pivotIndicator,
  // 比特幣專屬（情緒、合約、鏈上）
  fearGreedIndicator,
  fundingIndicator,
  mvrvIndicator,
  activeAddressesIndicator,
  hashRibbonsIndicator,
] as IndicatorDef[];

const BY_ID = new Map(INDICATORS.map((d) => [d.id, d]));

export function getIndicator(id: string | null | undefined): IndicatorDef | undefined {
  return id ? BY_ID.get(id) : undefined;
}

/** 這個指標能不能用在這個標的（例如鏈上資料只有比特幣有） */
export function supportsAsset(def: IndicatorDef, assetId: string | undefined): boolean {
  return !def.assets || (!!assetId && def.assets.includes(assetId));
}

/** 需要的額外資料都已經載入了 */
export function hasRequiredData(def: IndicatorDef, ctx?: IndicatorContext): boolean {
  return !def.requires || def.requires.every((k) => !!ctx?.extra?.series[k]);
}

/** 依分類列出指標；有給標的時，只列出這個標的能用的 */
export function indicatorsByCategory(assetId?: string): { category: Category; items: IndicatorDef[] }[] {
  return CATEGORY_ORDER.map((category) => ({
    category,
    items: INDICATORS.filter((d) => d.category === category && (assetId === undefined || supportsAsset(d, assetId))),
  })).filter((g) => g.items.length > 0);
}

export interface ComputedIndicator {
  def: IndicatorDef;
  params: Params;
  result: IndicatorResult;
  ctx?: IndicatorContext;
}

export function computeIndicator(
  def: IndicatorDef,
  candles: Candle[],
  market: Market,
  custom?: Params | null,
  ctx?: IndicatorContext,
): ComputedIndicator {
  const params = resolveParams(def, market, custom);
  return { def, params, result: def.compute(candles, params, ctx), ctx };
}

export function signalsOf(ci: ComputedIndicator, candles: Candle[]): Signal[] {
  return ci.def.signals ? ci.def.signals(candles, ci.result, ci.params) : [];
}

export function describeOf(ci: ComputedIndicator, candles: Candle[]): StateSummary | null {
  try {
    const d = ci.def.describe ? ci.def.describe(candles, ci.result, ci.params) : null;
    if (!d) return null;
    const plain = plainLine(ci.def.id, d, ci.result, candles) ?? undefined;
    return { ...d, plain, notes: withLastSignal(d.notes, ci, candles) };
  } catch {
    return null;
  }
}

/** 每個有回測規則的指標，都寫出最近一次訊號是哪天（說明裡已經寫了訊號的就不重複） */
function withLastSignal(notes: StateSummary['notes'], ci: ComputedIndicator, candles: Candle[]): StateSummary['notes'] {
  // RSI 這類自己已經寫了「今天的訊號」的不重複
  if (!ci.def.signals || notes?.some((x) => x.title === '今天的訊號')) return notes;
  const rawSigs = signalsOf(ci, candles);
  // 回測用「還原權息」的價格（把配息加回去），訊號要用同一組價格算，日期才會和回測表、排行榜一致
  const adj = ci.ctx?.adjClose;
  const useAdj = !!adj && adj.length === candles.length && adj.some((a, i) => Math.abs(a - candles[i]!.close) > 1e-9 * Math.max(1, a));
  const sigs = useAdj ? adjustedSignals(ci, candles, adj!) : rawSigs;
  const last = sigs[sigs.length - 1];
  if (!last) return notes;
  const t = candles[last.index]!.time;
  const md = fmtMd(t, candles[candles.length - 1]!.time);
  const ago = candles.length - 1 - last.index;
  const nth = ago + 1;
  // 回測持有中時，再出現的買進訊號不會再買一次：還沒賣出的那一筆，是最後一次賣出之後的「第一個」買進訊號
  let entry = -1;
  if (last.side === 'buy') {
    for (let k = sigs.length - 1; k >= 0 && sigs[k]!.side === 'buy'; k--) entry = k;
  }
  const first = entry >= 0 ? sigs[entry]! : null;
  const fmd = (i: number) => fmtMd(candles[i]!.time, candles[candles.length - 1]!.time);
  const holding =
    first && first !== last
      ? `回測在 ${fmd(first.index)} 的買進訊號之後就一直持有（之後沒有賣出訊號），所以回測表裡「還沒賣出」的那一筆，是 ${fmd(first.index)} 訊號、隔天開盤買的；${md} 這次是持有中又出現的買進訊號，回測不會再買一次。`
      : '這是最近一次訊號，之後還沒有賣出訊號，所以照回測的規則，這一筆現在還沒賣出（回測表裡的「還沒賣出」就是它）。';
  // 訊號出在最後一根 K 棒：照規則要等下一根 K 棒開盤才買賣，所以回測表、排行榜還沒反映
  const pendingNote =
    last.side === 'buy'
      ? first === last
        ? `訊號出在最後一根 K 棒，照回測的規則要等下一根 K 棒開盤才買進，所以回測表和排行榜要等下一根 K 棒出來，才會多出這一筆。`
        : holding
      : `照回測的規則，賣出要等下一根 K 棒開盤才做；所以下一根 K 棒出來之前，回測表和排行榜都還把這一筆算成「還沒賣出（期末仍持有）」，之後才會變成沒有持有。`;
  // 圖上的箭頭用一般價格算：兩組價格算出來的最近一次訊號不一樣時，說清楚差在哪
  const rawLast = rawSigs[rawSigs.length - 1];
  const diff =
    useAdj && (!rawLast || rawLast.index !== last.index || rawLast.side !== last.side)
      ? `（回測用「還原權息」的價格算，把配息加回去，所以訊號日期可能和用一般價格畫的圖差幾天：${
          rawLast
            ? `用一般價格算，最近一次是 ${fmd(rawLast.index)} 的${rawLast.side === 'buy' ? '買進' : '賣出'}訊號，也就是圖上箭頭的位置`
            : '用一般價格算，沒有出現訊號'
        }；下面照回測用的價格寫。）`
      : '';
  const text =
    diff +
    `${ago === 0 ? `最後一根 K 棒（${md}）` : `${md} `}出現${last.side === 'buy' ? '買進' : '賣出'}訊號（${last.label}）${ago === 0 ? '' : `，算到最後一根 K 棒是第 ${nth} 根（訊號那天算第 1 根）`}。` +
    (ago === 0 ? pendingNote : last.side === 'buy' ? holding : `這是最近一次訊號，照回測的規則已經在 ${fmd(last.index + 1)} 開盤賣出，現在沒有持有。`) +
    (ago === 0 ? '' : '照規則是訊號那天收盤後，隔天開盤買賣。');
  return [...(notes ?? []), { title: '最近一次回測訊號', text }];
}

/** 用還原權息的價格重算一次訊號（和回測用同一組價格；K 棒的位置不變，日期可以直接對） */
function adjustedSignals(ci: ComputedIndicator, candles: Candle[], adjClose: number[]): Signal[] {
  const ac = adjustCandles(candles, adjClose);
  const result = ci.def.compute(ac, ci.params, ci.ctx);
  return ci.def.signals ? ci.def.signals(ac, result, ci.params) : [];
}

export const STRATEGY_INDICATORS = INDICATORS.filter((d) => d.strategy && d.signals);
