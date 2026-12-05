import { useEffect, useMemo, useState } from 'react';
import { runChecks } from '../analysts/model/checks';
import { evaluateModel, ruleStats, STATUS_WORD, updateRows, type PredictionResult } from '../analysts/model/evaluate';
import { CONFIDENCE_LABELS, MIN_OCCURRENCES, RULE_STATUS_LABELS, type ModelFile, type RuleStatus } from '../analysts/model/types';
import type { AnalystData } from '../analysts/load';
import { eventsFor } from '../data/events';
import { getJson, useExtra } from '../data/load';
import { Card, Fold } from './ui';

/*
 * 分析師頁的「方法模型」：用 Benjamin Cowen 的方法推論後續走勢，之後每支新影片都拿來對照。
 * 資料在 public/analysts/benjamin-cowen-model.json；「實際走勢」和「歷史驗證」由這裡用收盤資料即時算。
 */

const STATUS_CLASS: Record<string, string> = {
  hit: 'bg-up/15 text-up',
  miss: 'bg-down/15 text-down',
  pending: 'bg-surface-2 text-muted',
  void: 'bg-surface-2 text-muted',
};

function useModel(): ModelFile | null {
  const [m, setM] = useState<ModelFile | null>(null);
  useEffect(() => {
    let alive = true;
    getJson<ModelFile>('analysts/benjamin-cowen-model.json').then(
      (x) => alive && setM(x),
      () => {},
    );
    return () => {
      alive = false;
    };
  }, []);
  return m;
}

const md = (d: string) => `${d.slice(0, 4)}/${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;

export function AnalystModel({ data }: { data: AnalystData }) {
  const model = useModel();
  const extra = useExtra('BTC');
  const btc = data.candles.BTC;
  const voo = data.candles.VOO;
  const checks = useMemo(() => {
    if (!btc) return {};
    const fomc = eventsFor('BTC')
      .filter((e) => e.rate)
      .map((e) => ({ date: e.date, change: e.rate!.change }));
    return runChecks({ btc, voo, mvrv: extra?.series.mvrv, fomc });
  }, [btc, voo, extra]);
  const results = useMemo(() => (model ? evaluateModel(model, data.candles) : []), [model, data.candles]);
  if (!model) return null;
  const latest = model.snapshots[model.snapshots.length - 1]!;
  const ruleName = new Map(model.rules.map((r) => [r.id, r.name]));
  const videoTitle = new Map(model.videos.map((v) => [v.videoId, v.title]));
  const rows = updateRows(model, results);
  const stats = ruleStats(model, checks, results, (s) => RULE_STATUS_LABELS[s as RuleStatus]).sort(
    (a, b) => (b.historyRate ?? -1) - (a.historyRate ?? -1) || b.occurrences - a.occurrences,
  );
  const count = (s: RuleStatus) => model.rules.filter((r) => r.status === s).length;

  return (
    <section className="space-y-3" aria-label="Benjamin Cowen 方法模型">
      <Card>
        <h2 className="text-lg font-semibold text-fg">用他的方法推論（方法模型）</h2>
        <p className="mt-2 text-sm leading-relaxed text-fg">{model.about}</p>
        <p className="mt-2 text-xs leading-relaxed text-muted">
          方法庫從 {model.videos.filter((v) => !v.excluded).length} 支影片（{md(model.videos[0]!.date)}～{md(model.videos[model.videos.length - 1]!.date)}）萃取，{model.rules.length} 條（使用中 {count('active')}、待驗證 {count('unverified')}、已被取代 {count('superseded')}）・推論快照 {model.snapshots.length} 份・新影片對照{' '}
          {model.comparisons.length} 次。「他說的和我們推的一不一致」和「市場實際怎麼走」分開評：實際走勢用本站的日 K 資料自動判斷（比特幣沒有收盤，用台北 08:00 的日 K 結束價）。
        </p>
        <h3 className="mt-4 text-sm font-semibold text-fg">
          最新的推論：快照 {latest.id}（{md(latest.createdAt.slice(0, 10))}）
        </h3>
        <p className="mt-1 text-sm leading-relaxed text-fg">{latest.summary}</p>
        <ul className="mt-3 space-y-2">
          {results
            .filter((r) => r.snapshot === latest.id)
            .map((r) => (
              <PredictionItem key={r.prediction.id} r={r} ruleName={ruleName} />
            ))}
        </ul>
      </Card>

      <Fold title={`新影片對照（${rows.length} 筆）`} sub="上次預測｜新影片觀點｜實際走勢｜一致與否｜歧異類型｜修正內容">
        {rows.length === 0 ? (
          <p className="text-sm text-muted">還沒有新影片可以對照：快照 v1 之後他上傳的新影片，會逐一和快照的每個預測比對。</p>
        ) : (
          <div className="table-scroll">
            <table className="w-full min-w-[720px] text-sm">
              <thead>
                <tr className="text-left text-xs text-muted">
                  {['日期', '上次預測', '新影片觀點', '實際走勢', '一致與否', '歧異類型', '修正內容'].map((h) => (
                    <th key={h} className="py-1 pr-2 font-normal">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i} className="border-t border-line align-top">
                    <td className="py-1.5 pr-2 whitespace-nowrap text-muted">{r.date.slice(5)}</td>
                    <td className="py-1.5 pr-2">{r.prediction}</td>
                    <td className="py-1.5 pr-2">{r.hisView}</td>
                    <td className="py-1.5 pr-2">{r.market}</td>
                    <td className="py-1.5 pr-2 whitespace-nowrap">{r.agreement}</td>
                    <td className="py-1.5 pr-2">{r.divergence}</td>
                    <td className="py-1.5">{r.fix}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Fold>

      <Fold title="方法庫命中率" sub="歷史驗證：用本站資料檢查過去每一次；預測：我們用這條規則推的結果（對／錯／等待）；再用：之後的影片他又用了幾次">
        <div className="table-scroll">
          <table className="w-full min-w-[560px] text-sm">
            <thead>
              <tr className="text-left text-xs text-muted">
                <th className="py-1 pr-2 font-normal">規則</th>
                <th className="py-1 pr-2 font-normal">狀態</th>
                <th className="py-1 pr-2 text-right font-normal">出現</th>
                <th className="py-1 pr-2 text-right font-normal">歷史驗證</th>
                <th className="py-1 pr-2 text-right font-normal">預測 對／錯／等待</th>
                <th className="py-1 text-right font-normal">再用</th>
              </tr>
            </thead>
            <tbody>
              {stats.map((s) => (
                <tr key={s.id} className="border-t border-line">
                  <td className="py-1.5 pr-2 text-fg">{s.name}</td>
                  <td className={`py-1.5 pr-2 whitespace-nowrap ${s.status === '使用中' ? 'text-fg' : 'text-muted'}`}>{s.status}</td>
                  <td className="py-1.5 pr-2 text-right tabular">{s.occurrences} 支</td>
                  <td className="py-1.5 pr-2 text-right tabular">{s.history}</td>
                  <td className="py-1.5 pr-2 text-right tabular">
                    {s.forward.hit}／{s.forward.miss}／{s.forward.pending}
                  </td>
                  <td className="py-1.5 text-right tabular">{s.reused}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Fold>

      <Fold
        title={`方法庫（${model.rules.length} 條規則）`}
        sub={`從影片萃取的工具和判斷規則，每條都有出處；出現不到 ${MIN_OCCURRENCES} 支影片的先標「待驗證」。出處分兩種：讀過逐字稿整理的，和用關鍵字比對找到的（可能有誤判，逐字整理時會修正）`}
      >
        <div className="space-y-3">
          {model.rules.map((r) => {
            const c = r.check ? checks[r.check] : undefined;
            return (
              <Fold key={r.id} title={`${r.name}（${RULE_STATUS_LABELS[r.status]}，${new Set(r.sources.map((s) => s.videoId)).size} 支）`} sub={r.indicators.join('、')}>
                <div className="space-y-2 text-sm leading-relaxed">
                  <p className="text-fg">{r.statement}</p>
                  {r.status === 'superseded' && (
                    <p className="rounded-md bg-warn/10 px-2 py-1 text-warn">
                      已被「{ruleName.get(r.supersededBy ?? '') ?? r.supersededBy}」取代：{r.supersededNote}
                    </p>
                  )}
                  <p className="text-muted">什麼時候用：{r.trigger}</p>
                  {c ? (
                    <div>
                      <p className="font-medium text-fg">
                        歷史驗證：{c.title}（{c.hits}/{c.total}）
                      </p>
                      <ul className="mt-1 space-y-0.5 text-muted">
                        {c.cases.map((k) => (
                          <li key={k.label}>
                            {k.ok === null ? '—' : k.ok ? '✓' : '✗'} {k.label}：{k.detail}
                          </li>
                        ))}
                        {c.now && <li>▸ {c.now}</li>}
                      </ul>
                    </div>
                  ) : (
                    <p className="text-muted">歷史驗證：無法驗證（{r.noCheckReason}）</p>
                  )}
                  <div>
                    <p className="font-medium text-fg">出處（讀過整理的 {r.sources.filter((s) => s.how !== 'keyword').length} 支）</p>
                    <ul className="mt-1 space-y-0.5 text-muted">
                      {r.sources
                        .filter((s) => s.how !== 'keyword')
                        .map((s) => (
                          <li key={s.videoId}>
                            {md(s.date)}「{videoTitle.get(s.videoId) ?? s.videoId}」：{s.note}
                          </li>
                        ))}
                    </ul>
                    {r.sources.some((s) => s.how === 'keyword') && (
                      <details className="mt-1">
                        <summary className="cursor-pointer text-xs text-accent">另外 {r.sources.filter((s) => s.how === 'keyword').length} 支用關鍵字比對找到</summary>
                        <ul className="mt-1 space-y-0.5 text-xs text-muted">
                          {r.sources
                            .filter((s) => s.how === 'keyword')
                            .map((s) => (
                              <li key={s.videoId}>
                                {md(s.date)}「{videoTitle.get(s.videoId) ?? s.videoId}」
                              </li>
                            ))}
                        </ul>
                      </details>
                    )}
                  </div>
                </div>
              </Fold>
            );
          })}
        </div>
      </Fold>

      <Fold title={`修正紀錄（${model.changelog.length} 條）`} sub="每次修正方法庫、重新推論、記錄他的看法改變都寫一條，不刪舊的">
        <ul className="space-y-2 text-sm leading-relaxed">
          {[...model.changelog].reverse().map((c, i) => (
            <li key={i}>
              <span className="text-muted">{md(c.date)}</span> <span className="text-fg">{c.what}</span>
              <span className="block text-xs text-muted">原因：{c.why}</span>
            </li>
          ))}
        </ul>
      </Fold>

      {model.snapshots.length > 1 && (
        <Fold title={`以前的快照（${model.snapshots.length - 1} 份）`} sub="寫好之後不再修改，留著對照">
          <div className="space-y-4">
            {model.snapshots
              .slice(0, -1)
              .reverse()
              .map((s) => (
                <div key={s.id}>
                  <h4 className="text-sm font-semibold text-fg">
                    快照 {s.id}（{md(s.createdAt.slice(0, 10))}）：{s.reason}
                  </h4>
                  <ul className="mt-2 space-y-2">
                    {results
                      .filter((r) => r.snapshot === s.id)
                      .map((r) => (
                        <PredictionItem key={r.prediction.id} r={r} ruleName={ruleName} />
                      ))}
                  </ul>
                </div>
              ))}
          </div>
        </Fold>
      )}
    </section>
  );
}

function PredictionItem({ r, ruleName }: { r: PredictionResult; ruleName: Map<string, string> }) {
  return (
    <li className="rounded-lg border border-line px-3 py-2 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_CLASS[r.status]}`}>{STATUS_WORD[r.status]}</span>
        <span className="text-xs text-muted">信心{CONFIDENCE_LABELS[r.prediction.confidence]}</span>
      </div>
      <p className="mt-1 text-fg">{r.prediction.text}</p>
      <p className="mt-0.5 text-xs leading-relaxed text-muted">{r.detail}</p>
      <details className="mt-1">
        <summary className="cursor-pointer text-xs text-accent">依據哪些規則、怎麼算的</summary>
        <p className="mt-1 text-xs leading-relaxed text-muted">規則：{r.prediction.rules.map((id) => ruleName.get(id) ?? id).join('、')}</p>
        <p className="mt-1 text-xs leading-relaxed text-muted">{r.prediction.basis}</p>
      </details>
    </li>
  );
}
