import { fmtNum } from '../data/format';
import type { Category, StateSummary, Tone } from './types';

/**
 * 總覽每個標的指標清單上方的「綜合判斷」：把「意見不一致時先看哪一個」的規則濃縮成一行。
 *   1. 先看 ADX：25 以上是趨勢盤（以趨勢指標為主）；20 以下是盤整（以擺盪指標為主）；中間兩類都要打折。
 *   2. 統計同一類指標的多空數量。
 *   3. 和主要那一類方向相反的指標點名出來，提醒要打折看。
 * 規則和總覽「這些標籤怎麼看？」、基礎觀念「趨勢、盤整與支撐壓力」寫的一樣，只是自動套到現在的數字上。
 */
export interface RegimeItem {
  name: string;
  category: Category;
  tone: Tone;
}

export const TONE_WORDS: Record<Tone, string> = { bullish: '偏多', bearish: '偏空', hot: '過熱', cold: '過冷', neutral: '中性' };

type Side = 'up' | 'down' | 'none';

/** 趨勢指標的方向 */
function trendSide(t: Tone): Side {
  return t === 'bullish' || t === 'hot' ? 'up' : t === 'bearish' || t === 'cold' ? 'down' : 'none';
}

/**
 * 擺盪指標偏向買還是賣（和趨勢比的時候）：
 * 趨勢偏多時，擺盪「過冷」是上升趨勢裡的回檔（偏向買，算一致）；趨勢偏空時，擺盪「過熱」是下跌趨勢裡的反彈（偏向賣，算一致）。
 */
function agrees(osc: Tone, trend: 'up' | 'down'): boolean | null {
  if (osc === 'neutral') return null;
  if (trend === 'up') return osc === 'bullish' || osc === 'cold';
  return osc === 'bearish' || osc === 'hot';
}

function count(items: RegimeItem[], pick: (t: Tone) => boolean) {
  return items.filter((x) => pick(x.tone)).length;
}

/** 「先觀望」是給用指標決定進出的人看的：定期定額的人看到容易以為這週不該買 */
const WAIT_NOTE = '（「先觀望」是給用指標決定買賣時機的人看的；定期定額照自己事先定好的規則，不用因為這句延後。）';

export function regimeSummary(items: RegimeItem[], adx: number | null): string | null {
  const s = regimeText(items, adx);
  return s && s.includes('先觀望') ? s + WAIT_NOTE : s;
}

function regimeText(items: RegimeItem[], adx: number | null): string | null {
  const trend = items.filter((x) => x.category === 'trend');
  const osc = items.filter((x) => x.category === 'momentum');
  if (adx == null || trend.length === 0) return null;
  const up = count(trend, (t) => trendSide(t) === 'up');
  const down = count(trend, (t) => trendSide(t) === 'down');
  // 要「過半數」的趨勢指標同一個方向才算有方向（4/9 偏空、2 偏多、3 中性不算）
  const major: 'up' | 'down' | null = up > trend.length / 2 ? 'up' : down > trend.length / 2 ? 'down' : null;
  // 列出是哪幾個，新手才能自己對照下面的清單（偏多／偏空／中性各是誰）
  const names = (side: Side) => trend.filter((x) => trendSide(x.tone) === side).map((x) => x.name).join('、');
  const who = (['down', 'up', 'none'] as Side[])
    .filter((s) => names(s))
    .map((s) => `${s === 'up' ? '偏多' : s === 'down' ? '偏空' : '中性'}：${names(s)}`)
    .join('；');
  const trendText = major
    ? `${major === 'up' ? up : down}/${trend.length} 個趨勢指標${major === 'up' ? '偏多' : '偏空'}（${who}）`
    : `${trend.length} 個趨勢指標裡偏多 ${up} 個、偏空 ${down} 個、中性 ${trend.length - up - down} 個，沒有過半數同一個方向（${trend.length} 個要至少 ${Math.floor(trend.length / 2) + 1} 個同方向才算；${who}）`;
  const oscCounts = (['cold', 'bearish', 'bullish', 'hot'] as Tone[])
    .map((t) => [t, count(osc, (x) => x === t)] as const)
    .filter(([, c]) => c > 0)
    .map(([t, c]) => `${c} 個${TONE_WORDS[t]}`)
    .join('、');
  const oscText = osc.length ? `擺盪指標 ${osc.length} 個裡${oscCounts ? ` ${oscCounts}` : '都是中性'}` : '';
  const head = `ADX ${fmtNum(adx, 1)}`;

  if (adx >= 25) {
    if (!major)
      return `${head} → 趨勢盤，以趨勢指標為主：但 ${trendText}，方向還不明確，先觀望。ADX 只看趨勢強不強、不分漲跌，所以可能 ADX 很高、趨勢指標卻意見分歧（例如剛大跌又大漲）；這時本站的規則不改看擺盪指標${oscText ? `（${oscText}）` : ''}。`;
    // 英文名字和中文之間空一格（「KD 偏多」），中文名字直接接（「心理線過冷」）
    const label = (x: RegimeItem) => `${x.name}${/[A-Za-z0-9%)]$/.test(x.name) ? ' ' : ''}${TONE_WORDS[x.tone]}`;
    const againstItems = osc.filter((x) => agrees(x.tone, major) === false);
    // 「偏多」和「過熱」都是往上，為什麼一個算不一致、一個算一致
    const againstWhy = againstItems.some((x) => x.tone === (major === 'down' ? 'bullish' : 'bearish'))
      ? major === 'down'
        ? '（「偏多」代表還在往上的力道，例如 KD、StochRSI 的快線在慢線之上，和下跌趨勢相反；要漲到「過熱」，才算反彈到高檔、偏向賣）'
        : '（「偏空」代表還在往下的力道，和上升趨勢相反；要跌到「過冷」，才算回檔到低檔、偏向買）'
      : '';
    const against = againstItems.map(label).join('、') + againstWhy;
    const alongItems = osc.filter((x) => agrees(x.tone, major) === true);
    const along =
      alongItems.map(label).join('、') +
      (alongItems.some((x) => x.tone === 'hot' || x.tone === 'cold')
        ? major === 'down'
          ? '（下跌趨勢裡的「過熱」是反彈到高檔，偏向賣，所以算一致）'
          : '（上升趨勢裡的「過冷」是回檔到低檔，偏向買，所以算一致）'
        : '');
    const flat = osc.filter((x) => agrees(x.tone, major) === null).map((x) => x.name).join('、');
    const oscList = osc.length
      ? `擺盪指標：${against ? `${against}和趨勢方向不一致，在趨勢盤中要打折看` : '沒有和趨勢方向相反的'}${along ? `；和趨勢方向一致的是 ${along}` : ''}${flat ? `；中性的是 ${flat}` : ''}。`
      : '';
    return `${head} → 趨勢盤，以趨勢指標為主：${trendText}。${oscList}`;
  }
  if (adx < 20) {
    return `${head} → 盤整，以擺盪指標為主：${oscText || '沒有擺盪指標'}；趨勢指標（${trendText}）在盤整時要打折看。`;
  }
  // 20～25：趨勢正在形成或變弱，兩類都要打折，只採用意見一致的
  if (!major) return `${head} → 趨勢正在形成或變弱，兩類都要打折看：${trendText}，${oscText}；意見不一致，先觀望。`;
  const agreeCount = osc.filter((x) => agrees(x.tone, major)).length;
  const againstCount = osc.filter((x) => agrees(x.tone, major) === false).length;
  const verdict =
    agreeCount > againstCount ? '擺盪指標大多和趨勢方向一致' : againstCount > agreeCount ? '擺盪指標大多和趨勢方向相反，意見不一致，先觀望' : '兩類意見沒有一致，先觀望';
  return `${head} → 趨勢正在形成或變弱，兩類都要打折看：${trendText}，${oscText}；${verdict}。`;
}

/** 趨勢指標過半數的方向；沒有過半數是 null */
export function trendMajor(items: RegimeItem[]): 'up' | 'down' | null {
  const trend = items.filter((x) => x.category === 'trend');
  const up = count(trend, (t) => trendSide(t) === 'up');
  const down = count(trend, (t) => trendSide(t) === 'down');
  return up > trend.length / 2 ? 'up' : down > trend.length / 2 ? 'down' : null;
}

/**
 * 量能類（成交量、OBV、MFI…）不算進綜合判斷的票，但列出來和趨勢方向對照：
 * 實驗的參加者問過「量能和趨勢意見不一樣時怎麼一起看」。
 */
export function regimeVolumeNote(items: RegimeItem[]): string | null {
  const vol = items.filter((x) => x.category === 'volume');
  if (vol.length === 0) return null;
  const groups = (['bearish', 'bullish', 'cold', 'hot', 'neutral'] as Tone[])
    .map((t) => [t, vol.filter((x) => x.tone === t).map((x) => x.name)] as const)
    .filter(([, names]) => names.length)
    .map(([t, names]) => `${TONE_WORDS[t]}：${names.join('、')}`)
    .join('；');
  const major = trendMajor(items);
  let cmp = '';
  if (major) {
    const same = vol.filter((x) => trendSide(x.tone) === major && (x.tone === 'bullish' || x.tone === 'bearish')).length;
    const opp = vol.filter((x) => (major === 'up' ? x.tone === 'bearish' : x.tone === 'bullish')).length;
    cmp =
      `趨勢指標過半數${major === 'up' ? '偏多' : '偏空'}，量能類和它同方向的有 ${same} 個、相反的有 ${opp} 個。` +
      (opp > 0
        ? '量能和趨勢意見不同時，本站沒有規定要聽哪一個；一般的說法是價格的方向有量配合比較有說服力，所以這時的趨勢方向比較需要再觀察幾天。'
        : '');
  }
  return `量能類不算票，只列出來參考（${groups}）。${cmp}`;
}

/** 從總覽算好的指標狀態整理成 RegimeItem */
export function regimeItems(rows: { def: { shortName: string; category: Category }; d: StateSummary | null }[]): RegimeItem[] {
  return rows.flatMap(({ def, d }) => (d ? [{ name: def.shortName, category: def.category, tone: d.tone }] : []));
}
