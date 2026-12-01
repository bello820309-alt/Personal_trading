/**
 * 島狀：一根或連續幾根 K 棒，左邊跳空、右邊反向跳空，被兩個缺口隔開。
 * - 孤島在上面：先跳空向上，這幾根都沒有回補左邊的缺口，之後又跳空向下（最高價低於這幾根的最低價）
 * - 孤島在下面：先跳空向下，這幾根都沒有回補左邊的缺口，之後又跳空向上（最低價高於這幾根的最高價）
 * 回傳每一座孤島的第一根和最後一根（索引），最多找 maxLen 根。
 */
export interface Island {
  from: number;
  to: number;
  side: 'top' | 'bottom';
}

export function findIslands(c: readonly { high: number; low: number }[], maxLen = 5): Island[] {
  const out: Island[] = [];
  for (let i = 1; i < c.length; i++) {
    const prev = c[i - 1]!;
    const up = c[i]!.low > prev.high;
    const down = c[i]!.high < prev.low;
    if (!up && !down) continue;
    let hi = -Infinity;
    let lo = Infinity;
    for (let j = i; j < c.length - 1 && j - i < maxLen; j++) {
      hi = Math.max(hi, c[j]!.high);
      lo = Math.min(lo, c[j]!.low);
      // 左邊的缺口被回補了，就不是孤島
      if (up ? lo <= prev.high : hi >= prev.low) break;
      const nx = c[j + 1]!;
      if (up && nx.high < lo) {
        out.push({ from: i, to: j, side: 'top' });
        break;
      }
      if (down && nx.low > hi) {
        out.push({ from: i, to: j, side: 'bottom' });
        break;
      }
    }
  }
  return out;
}

/** 一字線：開高低收都一樣。台股漲跌幅限制 10%，漲（跌）約 10% 的一字線是開盤就漲停（跌停）、整天沒有成交在其他價位 */
export function flatBarKind(
  c: { open: number; high: number; low: number; close: number },
  prev: { close: number } | undefined,
  market: string,
): '一字漲停' | '一字跌停' | '一字線' | null {
  if (!(c.open === c.high && c.high === c.low && c.low === c.close) || !prev) return null;
  const chg = c.close / prev.close - 1;
  if (market === 'tw' && Math.abs(chg) >= 0.095) return chg > 0 ? '一字漲停' : '一字跌停';
  return '一字線';
}

/**
 * 島狀的兩個缺口，哪一個和一字線有關：左邊的缺口在 from−1 和 from 之間，右邊的在 to 和 to+1 之間。
 * 回傳和一字線有關的那一邊（'left'／'right'）和那根一字線的索引。
 */
export function islandFlatGaps(isl: Island, isFlat: (i: number) => boolean): { side: 'left' | 'right'; index: number }[] {
  const out: { side: 'left' | 'right'; index: number }[] = [];
  for (const i of [isl.from - 1, isl.from]) if (isFlat(i)) { out.push({ side: 'left', index: i }); break; }
  for (const i of [isl.to, isl.to + 1]) if (isFlat(i)) { out.push({ side: 'right', index: i }); break; }
  return out;
}
