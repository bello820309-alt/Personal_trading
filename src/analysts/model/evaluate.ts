import { fmtNum } from '../../data/format';
import type { Candle } from '../../data/types';
import { localTime } from '../../lab/time';
import { ASSET_TZ, evaluatePriceCall, type CallStatus } from '../evaluate';
import type { PriceCall } from '../types';
import type { CheckResult } from './checks';
import { AGREEMENT_LABELS, DIVERGENCE_LABELS, type ModelFile, type ModelPrediction, type ModelSnapshot } from './types';
import { noNewBarData } from '../../data/barWords';

/*
 * 方法模型的「實際走勢」：快照裡的每個預測，用本站已收盤的日 K 判斷對錯（和分析師的價格預測同一套規則）。
 * 這裡只判斷市場，不管他本人怎麼說；他怎麼說記在 comparisons 裡，兩件事分開評。
 */

export interface PredictionResult {
  snapshot: string;
  prediction: ModelPrediction;
  status: CallStatus;
  /** 白話的目前狀況 */
  detail: string;
}

const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;
const ymd = (d: string) => `${d.slice(0, 4)}/${md(d)}`;
/** 價格：1,000 以上不顯示小數（比特幣），以下顯示兩位（VOO） */
const px = (x: number) => fmtNum(x, Math.abs(x) >= 1000 ? 0 : 2);

export function evaluatePrediction(p: ModelPrediction, snap: ModelSnapshot, candles: Candle[] | undefined): PredictionResult {
  const base = { snapshot: snap.id, prediction: p };
  if (!candles?.length) return { ...base, status: 'pending', detail: '還沒有價格資料' };
  if (p.kind === 'price') {
    const call: PriceCall = { id: p.id, kind: 'price', asset: p.asset, text: p.text, direction: p.direction, target: p.target, trigger: p.trigger, by: p.by, basis: p.basis };
    const r0 = evaluatePriceCall(call, snap.createdAt, candles);
    // 預測「不會碰到」：碰到就是說錯，到期都沒碰到就是說對
    const noTouch = p.expect === 'no-touch';
    const r = noTouch ? { ...r0, status: (r0.status === 'hit' ? 'miss' : r0.status === 'miss' ? 'hit' : r0.status) as CallStatus } : r0;
    const word = p.direction === 'down' ? '最低' : '最高';
    const far = r.extreme ? `快照之後${word}到 ${px(r.extreme.price)}（${md(r.extreme.date)}）` : `快照之後${noNewBarData('BTC')}`;
    const reach = p.direction === 'down' ? '跌到' : '漲到';
    const detail = noTouch
      ? r0.status === 'hit'
        ? `${ymd(r0.hitOn!)} ${reach} ${px(p.target)}，說錯了`
        : r0.status === 'miss'
          ? `到期前${far.replace('快照之後', '')}，沒有${reach} ${px(p.target)}，說對了`
          : `${far}；到 ${ymd(p.by)} 前都沒有${reach} ${px(p.target)} 才算說對`
      : r.status === 'hit'
        ? `${ymd(r.hitOn!)} ${reach} ${px(p.target)}，說對了`
        : r.status === 'miss'
          ? `到期前${far.replace('快照之後', '')}，沒有到 ${px(p.target)}，說錯了`
          : r.status === 'void'
            ? '條件沒發生'
            : `${far}；離 ${px(p.target)} 還差 ${fmtNum(Math.abs((r.extreme?.price ?? r.last?.price ?? p.target) / p.target - 1) * 100, 1)}%（期限 ${ymd(p.by)}）`;
    return { ...base, status: r.status, detail };
  }
  // low-window：快照之後到 windowEnd 的最低點，是不是在 lowBy 以前
  const from = localTime(Date.parse(snap.createdAt), ASSET_TZ[p.asset]).date;
  const seg = candles.filter((c) => c.time > from && c.time <= p.windowEnd);
  const lastDay = candles[candles.length - 1]!.time;
  const low = seg.reduce<Candle | undefined>((m, c) => (!m || c.low < m.low ? c : m), undefined);
  if (lastDay < p.windowEnd) {
    return {
      ...base,
      status: 'pending',
      detail: low ? `到 ${md(lastDay)} 為止最低是 ${px(low.low)}（${md(low.time)}）；要等到 ${ymd(p.windowEnd)} 才知道` : `要等到 ${ymd(p.windowEnd)} 才知道`,
    };
  }
  if (!low) return { ...base, status: 'pending', detail: '沒有資料' };
  const ok = low.time <= p.lowBy;
  return { ...base, status: ok ? 'hit' : 'miss', detail: `${ymd(from)}～${ymd(p.windowEnd)} 的最低點在 ${ymd(low.time)}（${px(low.low)}），${ok ? '在' : '不在'} ${ymd(p.lowBy)} 以前` };
}

export function evaluateModel(model: ModelFile, candles: Partial<Record<string, Candle[]>>): PredictionResult[] {
  return model.snapshots.flatMap((s) => s.predictions.map((p) => evaluatePrediction(p, s, candles[p.asset])));
}

export const STATUS_WORD: Record<CallStatus, string> = { pending: '等待結果', hit: '說對了', miss: '說錯了', void: '條件沒發生' };

/** 每次更新那張表：上次預測、新影片觀點、實際走勢、一致與否、歧異類型、修正內容 */
export interface UpdateRow {
  date: string;
  videoId: string;
  prediction: string;
  hisView: string;
  market: string;
  agreement: string;
  divergence: string;
  fix: string;
}

export function updateRows(model: ModelFile, results: PredictionResult[]): UpdateRow[] {
  const byId = new Map(results.map((r) => [`${r.snapshot}/${r.prediction.id}`, r]));
  return model.comparisons.flatMap((c) =>
    c.items.map((it) => {
      const r = byId.get(`${c.snapshot}/${it.predictionId}`);
      return {
        date: c.date,
        videoId: c.videoId,
        prediction: r ? `${c.snapshot}：${r.prediction.text}` : `${c.snapshot}／${it.predictionId}`,
        hisView: it.hisView,
        market: r ? `${STATUS_WORD[r.status]}：${r.detail}` : '—',
        agreement: AGREEMENT_LABELS[it.agreement],
        divergence: it.divergence ? DIVERGENCE_LABELS[it.divergence] : '—',
        fix: it.fix ?? '—',
      };
    }),
  );
}

/** 方法庫命中率：每條規則的歷史驗證、我們用它推的預測結果、他之後又用了幾次 */
export interface RuleStatRow {
  id: string;
  name: string;
  status: string;
  occurrences: number;
  history: string;
  historyRate: number | null;
  forward: { hit: number; miss: number; pending: number };
  reused: number;
}

export function ruleStats(model: ModelFile, checks: Record<string, CheckResult>, results: PredictionResult[], statusLabel: (s: string) => string): RuleStatRow[] {
  return model.rules.map((r) => {
    const c = r.check ? checks[r.check] : undefined;
    const forward = { hit: 0, miss: 0, pending: 0 };
    // 同一個預測在新的快照裡沿用時只算一次（用最新那一份）
    const latestById = new Map<string, PredictionResult>();
    for (const x of results) latestById.set(x.prediction.id, x);
    for (const x of latestById.values()) {
      if (!x.prediction.rules.includes(r.id)) continue;
      if (x.status === 'hit') forward.hit++;
      else if (x.status === 'miss') forward.miss++;
      else if (x.status === 'pending') forward.pending++;
    }
    return {
      id: r.id,
      name: r.name,
      status: statusLabel(r.status),
      occurrences: new Set(r.sources.map((s) => s.videoId)).size,
      history: c ? `${c.hits}/${c.total}` : r.noCheckReason ? '無法驗證' : '—',
      historyRate: c && c.total ? c.hits / c.total : null,
      forward,
      reused: model.comparisons.filter((x) => x.rulesUsed.includes(r.id)).length,
    };
  });
}
