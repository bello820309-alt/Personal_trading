import type { ModelSnapshot } from './types';

/** 快照的標準 JSON（物件的鍵照字母排序），拿來算指紋：內容一改，指紋就不一樣 */
export function canonicalJson(x: unknown): string {
  if (Array.isArray(x)) return `[${x.map(canonicalJson).join(',')}]`;
  if (x && typeof x === 'object') {
    return `{${Object.keys(x)
      .sort()
      .filter((k) => (x as Record<string, unknown>)[k] !== undefined)
      .map((k) => `${JSON.stringify(k)}:${canonicalJson((x as Record<string, unknown>)[k])}`)
      .join(',')}}`;
  }
  return JSON.stringify(x);
}

export const snapshotText = (s: ModelSnapshot) => canonicalJson(s);
