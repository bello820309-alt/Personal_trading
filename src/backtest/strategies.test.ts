import { describe, expect, it } from 'vitest';
import { resolveStrategy } from './strategies';

describe('網址的策略代號', () => {
  it('照代號找；找不到再照簡稱、英文名找；都找不到回傳 undefined（頁面會提醒，不默默換成均線交叉）', () => {
    expect(resolveStrategy('psar')?.id).toBe('psar');
    expect(resolveStrategy('sar')?.id).toBe('psar');
    expect(resolveStrategy('SuperTrend')?.id).toBe('supertrend');
    expect(resolveStrategy('no-such')).toBeUndefined();
    expect(resolveStrategy(null)).toBeUndefined();
  });
});
