import type { Candle } from '../data/types';
import { nice, type DcaPlan } from './dca';

/*
 * 動態定投頁的兩個小工具（實驗的參加者提出的）：
 * 1. 用「總資金 ÷ 期數」算每一期的基本金額，套用到自己的價格階梯（每一階保持原本的倍數）。
 * 2. 輸入自己每一筆的日期和金額，和「一次買進」「平均分批」比平均成本。
 */

/** 階梯裡一期最多買基本金額的幾倍（沒有比基本金額多的就是 1） */
export function maxBuyMultiple(plan: DcaPlan): number {
  const base = plan.baseAmount;
  if (!(base > 0)) return 1;
  return Math.max(1, ...plan.rules.map((r) => (r.action.kind === 'buy' ? r.action.amount / base : 0)));
}

export interface FundsSplit {
  /** 平均分：總資金 ÷ 期數 */
  even: number;
  /** 保守：每一期都碰到最多買的那一階也夠用 */
  safe: number;
  maxMult: number;
}

export function splitFunds(total: number, rounds: number, plan: DcaPlan): FundsSplit | null {
  if (!(total > 0) || !(rounds >= 1)) return null;
  const maxMult = maxBuyMultiple(plan);
  return { even: total / rounds, safe: total / (rounds * maxMult), maxMult };
}

/** 把階梯的基本金額換成 newBase，每一階買的金額照原本的倍數放大縮小（賣出的百分比不變） */
export function scalePlan(plan: DcaPlan, newBase: number): DcaPlan {
  const base = nice(newBase);
  if (!(base > 0) || !(plan.baseAmount > 0)) return plan;
  const k = base / plan.baseAmount;
  return {
    ...plan,
    baseAmount: base,
    rules: plan.rules.map((r) => (r.action.kind === 'buy' ? { ...r, action: { kind: 'buy', amount: nice(r.action.amount * k) } } : r)),
  };
}

export interface MyBuy {
  /** YYYY-MM-DD */
  date: string;
  /** 這一筆花了多少（標的的貨幣） */
  amount: number;
  /** 實際成交價；沒填就用那天的參考價 */
  price?: number;
}

export interface CostResult {
  invested: number;
  units: number;
  avgCost: number;
  value: number;
  ret: number;
}

export interface CompareResult {
  mine: CostResult;
  /** 全部的錢在第一筆那天一次買進 */
  lump: CostResult;
  /** 同樣的日期，每一筆金額一樣（總資金 ÷ 筆數） */
  split: CostResult;
  /** 每一筆實際用到的日期和參考價（那天沒開盤就用之後最近的一天） */
  used: { date: string; ref: number }[];
}

/** 那天（或之後最近一個開盤日）的 K 棒 */
export function barOnOrAfter(candles: readonly Candle[], date: string): Candle | null {
  let lo = 0;
  let hi = candles.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (candles[mid]!.time >= date) {
      found = mid;
      hi = mid - 1;
    } else lo = mid + 1;
  }
  return found >= 0 ? candles[found]! : null;
}

function result(invested: number, units: number, nowPrice: number): CostResult {
  const value = units * nowPrice;
  return { invested, units, avgCost: units > 0 ? invested / units : 0, value, ret: invested > 0 ? value / invested - 1 : 0 };
}

/**
 * 比平均成本：不算手續費（三種買法的手續費差不多），價格用一般價格（不還原權息），和券商的成交紀錄一樣。
 * 有任何一筆的日期找不到 K 棒（在資料之後）就回傳 null。
 */
export function compareBuys(buys: readonly MyBuy[], candles: readonly Candle[], ref: 'open' | 'close', nowPrice: number): CompareResult | null {
  const valid = buys.filter((b) => b.date && b.amount > 0).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  if (valid.length === 0 || !(nowPrice > 0)) return null;
  const used: { date: string; ref: number }[] = [];
  for (const b of valid) {
    const bar = barOnOrAfter(candles, b.date);
    if (!bar) return null;
    used.push({ date: bar.time, ref: bar[ref] });
  }
  const total = valid.reduce((s, b) => s + b.amount, 0);
  const mineUnits = valid.reduce((s, b, i) => s + b.amount / (b.price && b.price > 0 ? b.price : used[i]!.ref), 0);
  const lumpUnits = total / used[0]!.ref;
  const each = total / valid.length;
  const splitUnits = used.reduce((s, u) => s + each / u.ref, 0);
  return { mine: result(total, mineUnits, nowPrice), lump: result(total, lumpUnits, nowPrice), split: result(total, splitUnits, nowPrice), used };
}
