/**
 * 指標名稱後面加上簡稱，不重複、不連著兩個括號：
 * - 名稱裡已經有簡稱（「趨向指標（DMI／ADX）」）：只寫名稱
 * - 名稱本身以括號結尾（「變動率指標（含動量 MTM）」）：把簡稱併進同一個括號（「變動率指標（含動量 MTM、ROC）」）
 * - 其他：名稱（簡稱）
 */
export function nameWithShort(def: { name: string; shortName: string }): { base: string; suffix: string } {
  const { name, shortName } = def;
  if (!shortName || shortName === name || name.includes(shortName)) return { base: name, suffix: '' };
  if (name.endsWith('）')) return { base: name.slice(0, -1), suffix: `、${shortName}）` };
  return { base: name, suffix: `（${shortName}）` };
}

export function nameWithShortText(def: { name: string; shortName: string }): string {
  const { base, suffix } = nameWithShort(def);
  return base + suffix;
}
