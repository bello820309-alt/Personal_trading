import { describe, expect, it } from 'vitest';
import { findIslands, flatBarKind, islandFlatGaps } from './islands';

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

describe('一字線和島狀的缺口', () => {
  const b = (o: number, h: number, l: number, c: number) => ({ open: o, high: h, low: l, close: c });
  it('台股漲約 10% 的一字線是一字漲停；美股或漲幅不到的只叫一字線', () => {
    expect(flatBarKind(b(95.7, 95.7, 95.7, 95.7), { close: 87 }, 'tw')).toBe('一字漲停');
    expect(flatBarKind(b(80, 80, 80, 80), { close: 88.9 }, 'tw')).toBe('一字跌停');
    expect(flatBarKind(b(95.7, 95.7, 95.7, 95.7), { close: 87 }, 'us')).toBe('一字線');
    expect(flatBarKind(b(95, 96, 94, 95), { close: 87 }, 'tw')).toBeNull();
  });
  it('0050 11/20～11/27：三個島，哪一邊的缺口和 11/24 的一字漲停有關', () => {
    // 索引 3 是 11/24（一字漲停）
    const isFlat = (i: number) => i === 3;
    expect(islandFlatGaps({ from: 1, to: 2, side: 'bottom' }, isFlat)).toEqual([{ side: 'right', index: 3 }]);
    expect(islandFlatGaps({ from: 3, to: 3, side: 'top' }, isFlat)).toEqual([
      { side: 'left', index: 3 },
      { side: 'right', index: 3 },
    ]);
    expect(islandFlatGaps({ from: 4, to: 6, side: 'bottom' }, isFlat)).toEqual([{ side: 'left', index: 3 }]);
  });
});
