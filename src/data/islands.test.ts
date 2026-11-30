import { describe, expect, it } from 'vitest';
import { findIslands } from './islands';

const bar = (low: number, high: number) => ({ low, high });

describe('findIslands', () => {
  it('一根 K 棒前後都有缺口：孤島在上面', () => {
    expect(findIslands([bar(90, 95), bar(97, 99), bar(91, 94)])).toEqual([{ from: 1, to: 1, side: 'top' }]);
  });
  it('連續幾根一起被兩個缺口隔開：孤島在下面', () => {
    // 0050 11/24～11/30 的樣子：11/24 一字漲停（孤島在上面），11/25～11/27 在下面，11/30 跳空向上
    const c = [bar(83.5, 86), bar(94.6, 94.6), bar(88, 92), bar(87.5, 91), bar(88, 92.2), bar(93, 97)];
    expect(findIslands(c)).toEqual([
      { from: 1, to: 1, side: 'top' },
      { from: 2, to: 4, side: 'bottom' },
    ]);
  });
  it('左邊的缺口被回補就不算', () => {
    expect(findIslands([bar(90, 95), bar(85, 88), bar(87, 91), bar(92, 96)])).toEqual([]);
  });
});
