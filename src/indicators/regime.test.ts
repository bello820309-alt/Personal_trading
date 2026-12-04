import { describe, expect, it } from 'vitest';
import { regimeSummary, regimeVolumeNote, type RegimeItem } from './regime';

const t = (name: string, tone: RegimeItem['tone']): RegimeItem => ({ name, category: 'trend', tone });
const o = (name: string, tone: RegimeItem['tone']): RegimeItem => ({ name, category: 'momentum', tone });

describe('總覽的綜合判斷', () => {
  const trend = [t('MA', 'bearish'), t('MACD', 'bearish'), t('DMI', 'bearish'), t('SAR', 'bullish'), t('SuperTrend', 'bearish'), t('雲', 'bearish')];

  it('ADX 25 以上：趨勢盤，統計趨勢指標，點名和趨勢方向相反的擺盪指標', () => {
    const s = regimeSummary([...trend, o('KD', 'bullish'), o('RSI', 'cold'), o('CCI', 'hot'), o('W%R', 'neutral')], 37.4)!;
    expect(s).toBe(
      'ADX 37.4 → 趨勢盤，以趨勢指標為主：5/6 個趨勢指標偏空（偏空：MA、MACD、DMI、SuperTrend、雲；偏多：SAR）。擺盪指標：KD 偏多、RSI 過冷（「偏多」代表還在往上的力道，例如 KD、StochRSI 的快線在慢線之上，和下跌趨勢相反；要漲到「過熱」，才算反彈到高檔、偏向賣）和趨勢方向不一致，在趨勢盤中要打折看；和趨勢方向一致的是 CCI 過熱（下跌趨勢裡的「過熱」是反彈到高檔，偏向賣，所以算一致）；中性的是 W%R。',
    );
  });

  it('趨勢偏多時，擺盪的「過冷」算一致（上升趨勢裡的回檔）', () => {
    const up = trend.map((x) => ({ ...x, tone: 'bullish' as const }));
    const s = regimeSummary([...up, o('RSI', 'cold'), o('KD', 'hot')], 30)!;
    expect(s).toContain('6/6 個趨勢指標偏多');
    expect(s).toContain('KD 過熱和趨勢方向不一致');
    expect(s).not.toContain('RSI 過冷和');
    expect(s).toContain('和趨勢方向一致的是 RSI 過冷（上升趨勢裡的「過冷」是回檔');
  });

  it('沒有過半數的趨勢指標同方向，就不算有方向（4/9 偏空不算）', () => {
    const nine = [
      t('MA', 'bearish'), t('MACD', 'neutral'), t('DMI', 'bearish'), t('SAR', 'bullish'), t('SuperTrend', 'bearish'),
      t('雲', 'bearish'), t('均線交叉', 'neutral'), t('唐奇安', 'bullish'), t('肯特納', 'neutral'),
    ];
    const s = regimeSummary([...nine, o('KD', 'bullish')], 36.1)!;
    expect(s).toContain('9 個趨勢指標裡偏多 2 個、偏空 4 個、中性 3 個，沒有過半數同一個方向');
    expect(s).toContain('方向還不明確');
    expect(s).not.toContain('和趨勢方向不一致');
  });

  it('ADX 20 以下：盤整，以擺盪指標為主', () => {
    const s = regimeSummary([...trend, o('KD', 'cold'), o('RSI', 'cold'), o('CCI', 'bearish')], 16.2)!;
    expect(s).toMatch(/^ADX 16.2 → 盤整，以擺盪指標為主：擺盪指標 3 個裡 2 個過冷、1 個偏空/);
    expect(s).toContain('在盤整時要打折看');
  });

  it('ADX 20～25：兩類都打折，意見不一致就先觀望', () => {
    const s = regimeSummary([...trend, o('KD', 'bullish'), o('RSI', 'cold')], 22)!;
    expect(s).toContain('趨勢正在形成或變弱');
    expect(s).toContain('先觀望');
  });

  it('沒有 ADX 或沒有趨勢指標就不寫', () => {
    expect(regimeSummary(trend, null)).toBeNull();
    expect(regimeSummary([o('KD', 'bullish')], 30)).toBeNull();
  });

  it('「先觀望」後面提醒定期定額不用延後；趨勢盤沒有方向時寫出擺盪指標', () => {
    const mixed = [...trend.slice(0, 3).map((x) => ({ ...x, tone: 'bullish' as const })), ...trend.slice(3).map((x) => ({ ...x, tone: 'bearish' as const }))];
    const s = regimeSummary([...mixed, o('RSI', 'hot')], 34.6)!;
    expect(s).toContain('方向還不明確，先觀望');
    expect(s).toContain('這時本站的規則不改看擺盪指標（擺盪指標 1 個裡 1 個過熱）');
    expect(s).toContain('定期定額照自己事先定好的規則，不用因為這句延後');
    // 有方向、沒有「先觀望」時不加
    const down = trend.map((x) => ({ ...x, tone: 'bearish' as const }));
    expect(regimeSummary([...down, o('RSI', 'hot')], 30)).not.toContain('定期定額');
  });

  it('量能類不算票，但列出來和趨勢方向對照', () => {
    const v = (name: string, tone: RegimeItem['tone']): RegimeItem => ({ name, category: 'volume', tone });
    const down = trend.map((x) => ({ ...x, tone: 'bearish' as const }));
    const s = regimeVolumeNote([...down, v('OBV', 'bullish'), v('MFI', 'neutral'), v('成交量', 'bearish')])!;
    expect(s).toContain('量能類不算票');
    expect(s).toContain('偏空：成交量；偏多：OBV；中性：MFI');
    expect(s).toContain('同方向的有 1 個、相反的有 1 個');
    expect(s).toContain('本站沒有規定要聽哪一個');
    expect(regimeVolumeNote(trend)).toBeNull();
  });

  it('沒有過半數時寫出要幾個才算', () => {
    const mixed = [t('A', 'bullish'), t('B', 'bearish'), t('C', 'neutral'), t('D', 'bearish')];
    expect(regimeSummary(mixed, 30)).toContain('4 個要至少 3 個同方向才算');
  });
});

