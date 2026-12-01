import { describe, expect, it } from 'vitest';
import { backVerdict } from './psar';

describe('SAR：和 DMI 相反時翻回去的比例，和所有翻轉比算不算明顯', () => {
  it('差距在巧合的範圍內：寫「不算明顯」，一樣時寫「一樣」', () => {
    expect(backVerdict(7, 23, 52, 130)).toContain('兩個比例差 10 個百分點，不算明顯');
    expect(backVerdict(16, 42, 63, 165)).toMatch(/^兩個比例一樣：/);
  });
  it('次數夠多、差距夠大：寫出高或低、算明顯', () => {
    expect(backVerdict(70, 100, 40, 100)).toContain('高 30 個百分點，算明顯');
    expect(backVerdict(10, 100, 40, 100)).toContain('反而比較少很快翻回去');
  });
});
