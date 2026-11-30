import { describe, expect, it } from 'vitest';
describe('訊號出在最後一根 K 棒', () => {
  it('賣出訊號要等下一根開盤才賣，回測還算持有', async () => {
    const { INDICATORS, computeIndicator, describeOf, signalsOf } = await import('../../src/indicators/registry');
    const { readFileSync } = await import('node:fs');
    const raw = JSON.parse(readFileSync('public/data/0050.json', 'utf8'));
    const b = raw.bars;
    const all = b.t.map((t: number, i: number) => ({ time: t, open: b.o[i], high: b.h[i], low: b.l[i], close: b.c[i], volume: b.v[i] }));
    // 找一個指標、一天，讓最後一根 K 棒剛好是賣出訊號
    for (const def of INDICATORS.filter((d) => d.signals && d.describe)) {
      const ci = computeIndicator(def, all, 'tw');
      const sig = signalsOf(ci, all).filter((s) => s.side === 'sell').at(-1);
      if (!sig || sig.index < 300) continue;
      const candles = all.slice(0, sig.index + 1);
      const c2 = computeIndicator(def, candles, 'tw');
      const last = signalsOf(c2, candles).at(-1);
      if (!last || last.index !== candles.length - 1 || last.side !== 'sell') continue;
      const note = describeOf(c2, candles)?.notes?.find((x) => x.title === '最近一次回測訊號');
      if (!note) continue;
      expect(note.text).toMatch(/^最後一根 K 棒（/);
      expect(note.text).toContain('還沒賣出（期末仍持有）');
      return;
    }
    throw new Error('找不到最後一根是賣出訊號的例子');
  });
});
