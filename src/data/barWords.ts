import type { Market } from '../config/assets';
import { getAsset } from '../config/assets';
import { fmtDate } from './format';
import type { AssetSeries } from './types';

/*
 * 股票有真正的收盤；比特幣沒有。
 * 白皮書（https://bitcoin.org/bitcoin.pdf）描述的是沒有中心機構、節點隨時可離開再加入、
 * 持續運作的點對點網路，全文沒有「交易所」或「收盤」。
 * 本站的比特幣日 K，是交易所（即時行情用幣安）自己用世界標準時間 0 點
 * （台北 08:00）切出來的時間段：標成某日的那根，從當天台北 08:00 開始，到隔天台北 08:00 結束。
 */

export const BTC_BAR_CUT_SHORT = '台北時間隔天 08:00';

/** 給新手看的一句話：網路本身沒有收盤，日 K 是交易所切的 */
export const BTC_NO_CLOSE_NOTE =
  '比特幣的網路全天運轉，沒有收盤；本站的日 K 是交易所（幣安）用世界標準時間 0 點（台北 08:00）切出來的時間段，標成某日的那根到隔天台北 08:00 才結束。';

export function isCryptoMarket(marketOrId: Market | string | undefined): boolean {
  if (marketOrId === 'crypto') return true;
  if (!marketOrId) return false;
  return getAsset(marketOrId)?.market === 'crypto';
}

export function marketOfSeries(series: { id: string }): Market | undefined {
  return getAsset(series.id)?.market;
}

/** 已走完的那根日 K 上的那個價格，股票叫「收盤價」，比特幣叫「日 K 結束價」 */
export function completedPriceWord(market: Market | string | undefined, compact = false): string {
  if (isCryptoMarket(market)) return compact ? '日 K 結束價' : `日 K 結束價（${BTC_BAR_CUT_SHORT}）`;
  return '收盤價';
}

/** 「2026/12/04 收盤」或「2026/12/04 日 K 結束價（台北時間隔天 08:00）」 */
export function asOfCompletedBar(date: string, market: Market | string | undefined, compact = false): string {
  const d = fmtDate(date);
  if (isCryptoMarket(market)) return compact ? `${d} 日 K 結束價` : `${d} 日 K 結束價（${BTC_BAR_CUT_SHORT}）`;
  return `${d} 收盤`;
}

/** 「已收盤的 K 棒」或「已結束的日 K」 */
export function completedBarsWord(market: Market | string | undefined): string {
  return isCryptoMarket(market) ? '已結束的日 K' : '已收盤的 K 棒';
}

/** 價格卡上的標籤：最後一根還沒走完時一律叫「目前價格」 */
export function priceKindLabel(series: AssetSeries, market?: Market | string): string {
  if (!series.meta.lastBarComplete) return '目前價格';
  return completedPriceWord(market ?? marketOfSeries(series), true);
}

/** 圖表區間終點：股票「收盤」，比特幣「結束價」，盤中「目前」 */
export function rangeEndWord(market: Market | string | undefined, live: boolean): string {
  if (live) return '目前';
  return isCryptoMarket(market) ? '結束價' : '收盤';
}

/** OHLC 表的最後一欄名稱 */
export function ohlcCloseColumn(market: Market | string | undefined): string {
  return isCryptoMarket(market) ? '結束價' : '收盤';
}

/** 回測規則那句「訊號在收盤確定，隔天開盤成交」：有比特幣在場時要寫清楚切點 */
export function signalTimingNote(includesCrypto: boolean): string {
  if (!includesCrypto) return '訊號在收盤確定，隔天開盤成交';
  return '訊號在當日 K 棒結束後確定、隔天開盤成交（股票是收盤；比特幣沒有收盤，本站用台北 08:00 那根日 K 的結束）';
}

/** 還沒有更新的日 K 資料時 */
export function noNewBarData(market: Market | string | undefined): string {
  return isCryptoMarket(market) ? '還沒有新的已結束日 K' : '還沒有新的收盤資料';
}
