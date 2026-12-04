/** OBV 的累積量用「萬、億」表示（負數保留負號）：例如 -1.8 億、2,350 萬 */
export function fmtVolumeRaw(v: number): string {
  const a = Math.abs(v);
  const sign = v < 0 ? '−' : '';
  if (a >= 1e8) return `${sign}${(a / 1e8).toFixed(a >= 1e10 ? 0 : 1)} 億`;
  if (a >= 1e4) return `${sign}${Math.round(a / 1e4).toLocaleString('en-US')} 萬`;
  return `${sign}${Math.round(a).toLocaleString('en-US')}`;
}
