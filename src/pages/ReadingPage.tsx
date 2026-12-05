import { useMemo, type ReactNode } from 'react';
import { AssetStateView } from '../components/AssetState';
import { DataTimeNote } from '../components/DataTimeNote';
import { Card, Notice, PageTitle, Spinner } from '../components/ui';
import { getAsset, type AssetConfig } from '../config/assets';
import { useAnalysts } from '../analysts/load';
import { STANCE_LABELS } from '../analysts/format';
import { fmtDate, fmtDateTime, fmtPct, signClass } from '../data/format';
import { asOfCompletedBar, BTC_NO_CLOSE_NOTE } from '../data/barWords';
import { useAsset } from '../data/load';
import { completedCandles } from '../data/parse';
import type { AssetSeries } from '../data/types';
import { analogForecast, FEATURES } from '../forecast/analog';
import { similarityNote } from '../forecast/summary';
import { Link, useLocation } from '../router';
import {
  currentReading,
  LEAN_LABELS,
  MIN_GAP,
  MIN_WEEKS,
  prepare,
  RULE,
  validateRule,
  type GroupKey,
  type HorizonValidation,
} from '../reading/rule';
import { distanceText, GROUP_LABELS, headline, inputRows, SCORE_LABEL, verdictText } from '../reading/text';

/** 目前有做綜合判讀的標的（要加 0050、VOO，先確認規則的門檻適用，再把 id 加進來） */
const READING_ASSETS = ['BTC'];
const DEFAULT_READING_ASSET = 'BTC';

export function ReadingPage() {
  const { query } = useLocation();
  const asset = getAsset(query.get('asset') ?? DEFAULT_READING_ASSET) ?? getAsset(DEFAULT_READING_ASSET)!;
  const supported = READING_ASSETS.includes(asset.id);
  const state = useAsset(supported ? asset.id : undefined);
  return (
    <div>
      <PageTitle sub="把幾個指標各打 +1／0／−1 分，加總成「偏多／中性／偏空」，並放回過去的資料檢驗這套規則準不準。每次打開都用最新的資料重新計算。">
        {asset.name}綜合判讀
      </PageTitle>
      {!supported ? (
        <Notice tone="warn">綜合判讀目前只做比特幣，{asset.name}還沒有。</Notice>
      ) : state.status === 'ready' ? (
        <ReadingView asset={asset} series={state.data} />
      ) : (
        <AssetStateView state={state} name={asset.name} />
      )}
    </div>
  );
}

function H2({ children, sub }: { children: ReactNode; sub?: ReactNode }) {
  return (
    <div className="mb-3">
      <h2 className="text-base font-semibold text-fg">{children}</h2>
      {sub && <p className="mt-0.5 text-xs leading-relaxed text-muted">{sub}</p>}
    </div>
  );
}

function ReadingView({ asset, series }: { asset: AssetConfig; series: AssetSeries }) {
  // 只用已結束的日 K；比特幣網頁開著時每分鐘會接上還沒結束的 K 棒，所以用「最後一根已結束日 K 的日期和價格」當 key，不用每分鐘重算
  const candles = completedCandles(series);
  const last = candles[candles.length - 1];
  const key = `${candles.length}|${last?.time}|${last?.close}`;
  const calc = useMemo(() => {
    const prepared = prepare(candles, asset);
    const reading = currentReading(prepared);
    const validation = reading ? validateRule(candles, asset, { prepared }) : null;
    const forecast = reading ? analogForecast(candles, asset) : null;
    return { reading, validation, similar: forecast ? similarityNote(forecast, FEATURES) : null };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, asset.id]);

  if (!calc.reading) return <Notice tone="warn">資料不夠長（至少要一年多的日 K），還沒辦法判讀。</Notice>;
  const { reading, validation, similar } = calc;
  const hl = headline(reading, validation, asset.name, asset.market);
  const rows = inputRows(reading, asset);

  return (
    <div className="space-y-4">
      <Card>
        <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="rounded-full border border-line bg-surface-2 px-3 py-1 text-lg font-bold text-fg">{LEAN_LABELS[reading.lean]}</span>
          <span className="text-xs text-muted">
            依據 {asOfCompletedBar(reading.raw.date, asset.market)}的資料（最新價格：<DataTimeNote series={series} compact />）
          </span>
        </div>
        {asset.market === 'crypto' && <p className="mb-2 text-xs leading-relaxed text-muted">{BTC_NO_CLOSE_NOTE}</p>}
        <p className="text-base font-medium leading-relaxed text-fg">{hl.main}</p>
        <p className="mt-2 text-sm leading-relaxed text-muted">{hl.check}</p>
        <p className="mt-2 text-sm leading-relaxed text-fg">{distanceText(reading.total)}。</p>
      </Card>

      <Card>
        <H2 sub="每一項都只用當天以前的資料。分數是 +1、0、−1 三種；資料不夠算的項目記 0 分。">證據：每個輸入現在怎麼說</H2>
        <div className="hidden grid-cols-[11rem_1fr_1.3fr_3rem] gap-3 border-b border-line pb-1 text-xs text-muted md:grid">
          <div>項目</div>
          <div>現在的值</div>
          <div>它說什麼</div>
          <div className="text-right">分數</div>
        </div>
        <ul className="divide-y divide-line">
          {rows.map((r) => (
            <li key={r.key} className="grid gap-x-3 gap-y-1 py-3 md:grid-cols-[11rem_1fr_1.3fr_3rem]">
              <div>
                <div className="text-sm font-semibold text-fg">{r.title}</div>
                <div className="mt-0.5 text-xs leading-relaxed text-muted">為什麼看它：{r.why}</div>
              </div>
              <div className="text-sm leading-relaxed text-fg tabular">
                <span className="text-xs text-muted md:hidden">現在：</span>
                {r.value}
              </div>
              <div className="text-sm leading-relaxed text-fg">{r.says}</div>
              <div className="text-sm font-bold tabular text-fg md:text-right">
                <span className="text-xs font-normal text-muted md:hidden">分數：</span>
                {SCORE_LABEL(r.score)}
              </div>
            </li>
          ))}
        </ul>
        <div className="mt-2 flex items-center justify-between border-t border-line pt-2 text-sm font-semibold text-fg">
          <span>合計（{rows.length} 項）</span>
          <span className="tabular">
            {reading.total > 0 ? `+${reading.total}` : reading.total < 0 ? `−${Math.abs(reading.total)}` : '0'} 分 → {LEAN_LABELS[reading.lean]}
          </span>
        </div>
        {similar && (
          <div className="mt-3">
            <Notice tone="warn">
              <strong className="font-semibold">相似走勢這兩項要打折看：</strong>
              {similar}
            </Notice>
          </div>
        )}
        <p className="mt-3 text-xs leading-relaxed text-muted">
          相似走勢的做法和細節在 <Link to="/forecast?asset=BTC" className="text-accent underline">走勢預測</Link>。上面幾項用到的數字有重疊（例如 200 日均線、RSI 也是相似走勢的條件），不是七份各自獨立的證據。
        </p>
      </Card>

      <Card>
        <H2 sub="規則很簡單，門檻是事先訂好的整齊數字，沒有拿歷史資料調過，避免變成只是剛好貼合過去。">規則：怎麼從分數變成結論</H2>
        <ol className="list-decimal space-y-1.5 pl-5 text-sm leading-relaxed text-fg">
          <li>
            價格和 200 日均線：高出均線 {fmtPct(RULE.ma200Band, 0, false)} 以上 +1；低於均線 {fmtPct(RULE.ma200Band, 0, false)} 以上 −1；其他 0
          </li>
          <li>
            200 日均線的方向（和 1 個月前比）：漲 {fmtPct(RULE.slopeBand, 0, false)} 以上 +1；跌 {fmtPct(RULE.slopeBand, 0, false)} 以上 −1；其他 0
          </li>
          <li>
            RSI(14)：≥ {RULE.rsiHigh} +1；≤ {RULE.rsiLow} −1；其他 0
          </li>
          <li>MACD：快線 DIF 在訊號線上方 +1；下方 −1</li>
          <li>
            離歷史高點：比高點低不到 {fmtPct(-RULE.ddNear, 0, false)} +1；低 {fmtPct(-RULE.ddDeep, 0, false)} 以上 −1；其他 0
          </li>
          <li>
            相似走勢（1 個月後、3 個月後各一項）：{RULE.analogK} 個相似日子裡，上漲比例 ≥ {fmtPct(RULE.analogUp, 0, false)} 且中位數 &gt; 0 → +1；≤ {fmtPct(RULE.analogDown, 0, false)} 且中位數 &lt; 0 → −1；其他 0
          </li>
          <li>
            七項加總：≥ +{RULE.threshold} 偏多；≤ −{RULE.threshold} 偏空；中間（−{RULE.threshold - 1}～+{RULE.threshold - 1}）中性。每一項的權重一樣。
          </li>
        </ol>
      </Card>

      <ValidationCard validation={validation} />

      <Card>
        <H2 sub="每一項要越過下面的條件，分數才會變；合計跨過 ±3，結論才會變。">什麼會改變結論</H2>
        <p className="mb-2 text-sm font-medium text-fg">{distanceText(reading.total)}。</p>
        <ul className="divide-y divide-line">
          {rows.map((r) => (
            <li key={r.key} className="py-2 text-sm leading-relaxed">
              <span className="font-semibold text-fg">{r.title}（現在 {SCORE_LABEL(r.score)}）：</span>
              <span className="text-fg">{r.flip}</span>
            </li>
          ))}
        </ul>
      </Card>

      <BenCard />

      <Notice>僅供學習，不構成投資建議，過去績效不代表未來。這一頁只描述指標現在的狀態和過去的次數，沒有告訴你要買多少或賣多少。</Notice>
    </div>
  );
}

const GROUPS: GroupKey[] = ['bull', 'neutral', 'bear', 'all'];

function ValidationCard({ validation }: { validation: ReturnType<typeof validateRule> }) {
  if (!validation) {
    return (
      <Card>
        <H2>驗證：這套規則過去準不準</H2>
        <p className="text-sm text-muted">過去的資料不夠，還沒辦法驗證。</p>
      </Card>
    );
  }
  const lw = validation.leanWeeks;
  return (
    <Card>
      <H2 sub={`過去 5 年（${fmtDate(validation.from)}～${fmtDate(validation.to)}），每隔 1 週假裝站在當天，只用當時已經知道的資料算出判讀，再看之後 1 個月、3 個月實際漲跌。共 ${validation.weeks} 週有判讀：偏多 ${lw.bull} 週、中性 ${lw.neutral} 週、偏空 ${lw.bear} 週。`}>
        驗證：這套規則過去準不準
      </H2>
      <div className="space-y-5">
        {validation.horizons.map((h) => (
          <HorizonBlock key={h.key} h={h} />
        ))}
      </div>
      <p className="mt-4 text-xs leading-relaxed text-muted">
        怎麼讀：「基準」是不管判讀、所有週之後上漲的比例。規則有用的話，偏多的週應該比基準高、偏空的週應該比基準低。這裡要差到 {Math.round(MIN_GAP * 100)} 個百分點以上才算有差，每組至少 {MIN_WEEKS} 週才下結論：相鄰的週，後面的 1 個月、3 個月大部分重疊，實際獨立的次數比週數少很多。這些都是過去的次數，不是機率；只有 5 年、比特幣只經歷了少數幾次大漲大跌，樣本很有限。
      </p>
    </Card>
  );
}

function HorizonBlock({ h }: { h: HorizonValidation }) {
  const span = h.label.replace(/後$/, '');
  return (
    <div>
      <h3 className="mb-1 text-sm font-semibold text-fg">之後{span}</h3>
      <div className="table-scroll">
        <table className="w-full text-sm tabular">
          <thead>
            <tr className="text-left text-xs text-muted">
              <th className="py-1 pr-2 font-normal">當時的判讀</th>
              <th className="py-1 pr-2 text-right font-normal">週數</th>
              <th className="py-1 pr-2 text-right font-normal">之後上漲的週數</th>
              <th className="py-1 pr-2 text-right font-normal">上漲比例</th>
              <th className="py-1 text-right font-normal">{span}漲跌的中位數</th>
            </tr>
          </thead>
          <tbody>
            {GROUPS.map((g) => {
              const s = h.groups[g];
              return (
                <tr key={g} className={`border-t border-line ${g === 'all' ? 'font-medium' : ''}`}>
                  <td className="py-1.5 pr-2 text-fg">{GROUP_LABELS[g]}</td>
                  <td className="py-1.5 pr-2 text-right">{s.n}</td>
                  <td className="py-1.5 pr-2 text-right">{s.n ? `${s.ups}／${s.n}` : '—'}</td>
                  <td className="py-1.5 pr-2 text-right">{s.upShare === null ? '—' : fmtPct(s.upShare, 0, false)}</td>
                  <td className={`py-1.5 text-right ${signClass(s.median)}`}>{s.median === null ? '—' : fmtPct(s.median)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-sm leading-relaxed text-fg">
        <strong className="font-semibold">結果：</strong>
        {verdictText(h.verdict)}
      </p>
    </div>
  );
}

function BenCard() {
  const state = useAnalysts();
  let body: ReactNode = <Spinner label="讀取 Ben 的最新看法…" />;
  if (state.status === 'missing' || state.status === 'error') {
    body = <p className="text-sm text-muted">暫時讀不到分析師資料。</p>;
  } else if (state.status === 'ready') {
    const ben = state.data.analysts.find((a) => a.profile.id === 'benjamin-cowen');
    const note = ben?.notes.find((n) => n.views.some((v) => v.topic === '比特幣'));
    const view = note?.views.find((v) => v.topic === '比特幣');
    body =
      note && view ? (
        <div className="space-y-1.5 text-sm leading-relaxed">
          <p className="text-fg">
            <span className="rounded-full border border-line bg-surface-2 px-2 py-0.5 text-xs font-semibold">他的看法：{STANCE_LABELS[view.stance]}</span>
          </p>
          <p className="text-fg">{view.text}</p>
          <p className="text-xs text-muted">
            出自 {fmtDateTime(note.published)} 的影片「{note.titleZh}」・<Link to="/analysts" className="text-accent underline">看完整整理與他每個預測的對錯</Link>
          </p>
        </div>
      ) : (
        <p className="text-sm text-muted">目前沒有他對比特幣的看法紀錄。</p>
      );
  }
  return (
    <Card>
      <H2 sub="這是他的看法，不是本站的結論，也不計入上面的分數。他的預測對錯在分析師頁另外記分。">參考：Benjamin Cowen 最新的比特幣看法</H2>
      {body}
    </Card>
  );
}

