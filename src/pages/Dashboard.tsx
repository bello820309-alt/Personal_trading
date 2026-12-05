import { useMemo, useState } from 'react';
import { AssetTabs } from '../components/AssetTabs';
import { DataTimeNote } from '../components/DataTimeNote';
import { LineChart, type LineSpec } from '../components/chart/LineChart';
import { Sparkline } from '../components/Sparkline';
import { Card, Fold, Notice, PageTitle, Segmented, SectionTitle, Spinner, ToneBadge } from '../components/ui';
import { RouteCard } from '../components/RouteCard';
import { StateNotes } from '../components/StateNotes';
import { stateView } from '../indicators/stateView';
import { TermText } from '../components/TermText';
import { ASSETS, DEFAULT_ASSET_ID, getAsset, MARKET_LABELS, type AssetConfig } from '../config/assets';
import { equityMetrics, periodsPerYear, type EquityMetrics } from '../backtest/metrics';
import { fmtDate, fmtDateTime, fmtMoney, fmtNum, fmtPct, fmtPrice, signClass } from '../data/format';
import { useAssets, useExtra, useManifest, type LoadState } from '../data/load';
import { asOfCompletedBar, BTC_NO_CLOSE_NOTE, completedBarsWord } from '../data/barWords';
import { completedCandles, completedLength, priceLabel } from '../data/parse';
import type { AssetSeries } from '../data/types';
import { computeIndicator, describeOf, getIndicator, indicatorsByCategory } from '../indicators/registry';
import { regimeItems, regimeSummary, regimeVolumeNote } from '../indicators/regime';
import { CATEGORY_LABELS, type IndicatorDef, type StateSummary } from '../indicators/types';
import { Link, withQuery } from '../router';
import { useResolvedTheme, useSettings } from '../store/settings';
import { getChartTheme } from '../theme';
import { nameWithShort } from '../indicators/displayName';

export function Dashboard() {
  const states = useAssets(ASSETS.map((a) => a.id));
  const manifest = useManifest();
  const lastAsset = useSettings((s) => s.lastAsset);
  const [stateAssetId, setStateAssetId] = useState(getAsset(lastAsset)?.id ?? DEFAULT_ASSET_ID);
  const stateAsset = getAsset(stateAssetId)!;
  const st = states[stateAsset.id];
  const problems = manifest?.assets.filter((a) => a.status !== 'ok') ?? [];

  return (
    <div className="space-y-6">
      <PageTitle sub={manifest ? `資料更新：${fmtDateTime(manifest.generatedAt)}（台北時間）· 來源 Yahoo Finance` : '0050、VOO、比特幣的價格與技術指標'}>
        總覽
      </PageTitle>

      <RouteCard />

      {problems.length > 0 && (
        <Notice tone="warn">
          {problems.map((p) => `${p.id} 最近一次更新失敗（目前顯示 ${p.lastDate ? fmtDate(p.lastDate) : '—'} 的資料）`).join('；')}。
        </Notice>
      )}

      <div className="grid gap-4 md:grid-cols-3">
        {ASSETS.map((a) => (
          <AssetCard key={a.id} asset={a} state={states[a.id]!} />
        ))}
      </div>

      <Card>
        <SectionTitle sub="每個指標用白話描述目前的狀態，參數用各市場常用的設定（例如 RSI：0050 用 6 天，VOO 和比特幣用 14 天），其他頁面用的天數不同時，數字也會不同。指標之間常常意見不一致，這很正常：它們看的面向不同。">
          各指標目前怎麼說
        </SectionTitle>
        <div className="mb-4">
          <AssetTabs value={stateAsset.id} onChange={setStateAssetId} />
        </div>
        <div className="mb-4">
          <Fold title="這些標籤怎麼看？意見不一致時先看哪一個？" sub="偏多、偏空、過熱、過冷是什麼意思，以及各市場為什麼用不同的天數。">
            <StateGuide />
          </Fold>
        </div>
        {st?.status === 'ready' ? (
          <IndicatorStates asset={stateAsset} series={st.data} />
        ) : st?.status === 'loading' || !st ? (
          <Spinner />
        ) : (
          <p className="text-sm text-muted">{st.message}</p>
        )}
      </Card>

      <Card>
        <SectionTitle sub="假設在同一天各投入 100,000（各自的貨幣），之後會變成多少？已含配息。">績效比較</SectionTitle>
        <Comparison states={states} />
      </Card>
    </div>
  );
}

function AssetCard({ asset, state }: { asset: AssetConfig; state: LoadState<AssetSeries> }) {
  if (state.status !== 'ready') {
    return (
      <Card>
        <div className="text-sm font-semibold text-fg">{asset.name}</div>
        {state.status === 'loading' ? <Spinner /> : <p className="mt-2 text-sm text-muted">{state.message}</p>}
      </Card>
    );
  }
  const c = state.data.candles;
  const n = c.length;
  const last = c[n - 1]!;
  const prev = c[n - 2];
  const chg = prev ? last.close / prev.close - 1 : null;
  const spark = c.slice(-120).map((x) => x.close);
  const yearAgo = c.find((x) => x.time >= `${Number(last.time.slice(0, 4)) - 1}${last.time.slice(4)}`);
  const yearChg = yearAgo ? last.close / yearAgo.close - 1 : null;
  return (
    <Card className="flex flex-col">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-xs text-muted">
            {asset.shortName} · {MARKET_LABELS[asset.market]} · {asset.currency}
          </div>
          <div className="truncate font-semibold text-fg">{asset.name}</div>
        </div>
        <Sparkline values={spark} />
      </div>
      <div className="mt-2 flex items-baseline gap-2">
        <span className="text-xs text-muted">{priceLabel(state.data)}</span>
        <span className="text-2xl font-bold text-fg tabular">{fmtPrice(last.close, asset)}</span>
        <span className={`text-sm font-medium tabular ${signClass(chg)}`}>{fmtPct(chg)}</span>
      </div>
      <div className="mt-0.5 text-xs text-muted">
        <DataTimeNote series={state.data} compact />
      </div>
      {!state.data.meta.lastBarComplete && prev && (
        <div className="mt-0.5 text-xs leading-relaxed text-hot">
          這是即時價格（漲跌和 {asOfCompletedBar(prev.time, asset.market)}比）；股票卡片是最近一天的收盤價，時間點不同。下面的指標狀態用 {asOfCompletedBar(prev.time, asset.market)}算。
          {asset.market === 'crypto' ? BTC_NO_CLOSE_NOTE : ''}
        </div>
      )}
      {yearChg !== null && (
        <div className="text-xs text-muted">
          近一年{asset.market === 'crypto' ? '價格' : '股價'} <span className={signClass(yearChg)}>{fmtPct(yearChg, 1)}</span>
          {asset.market !== 'crypto' && '（不含配息）'}
        </div>
      )}
      <p className="mt-2 flex-1 text-xs leading-relaxed text-muted">{asset.intro}</p>
      <div className="mt-3 flex gap-4 text-sm">
        <Link to={`/chart/${asset.id}`} className="text-accent">
          看圖表
        </Link>
        <Link to={withQuery('/backtest', { asset: asset.id })} className="text-accent">
          回測
        </Link>
        <Link to={withQuery('/forecast', { asset: asset.id })} className="text-accent">
          走勢預測
        </Link>
      </div>
    </Card>
  );
}

/** 預設只顯示新手最常接觸的幾個指標，避免一次看到 25 個太混亂 */
const FEATURED = ['sma', 'ma-cross', 'macd', 'dmi', 'rsi', 'kd', 'bollinger', 'volume', 'fear-greed'];

function StateItem({ def, d }: { def: IndicatorDef; d: StateSummary | null }) {
  const v = d ? stateView(d) : null;
  return (
    <li className="text-sm">
      <div className="flex items-center gap-2">
        {d ? <ToneBadge tone={d.tone} stale={d.stale} /> : <span className="text-xs text-muted">—</span>}
        <Link to={`/learn/${def.id}`} className="font-medium text-fg hover:text-accent">
          {/* 名稱裡已經有簡稱的不再加；名稱以括號結尾的把簡稱併進同一個括號 */}
          {nameWithShort(def).base}
          {nameWithShort(def).suffix && <span className="font-normal text-muted">{nameWithShort(def).suffix}</span>}
        </Link>
      </div>
      {v && (
        <>
          <p className="mt-0.5 leading-relaxed text-muted">
            <span className="text-fg">{v.first}。</span>
            {v.detail && <TermText text={v.detail} />}
          </p>
          <StateNotes notes={v.notes} className="mt-1" />
        </>
      )}
    </li>
  );
}

function IndicatorStates({ asset, series }: { asset: AssetConfig; series: AssetSeries }) {
  const [showAll, setShowAll] = useState(false);
  // 指標狀態一律用已收盤的 K 棒算：盤中的即時 K 棒（比特幣）成交量只累積到當下，會說錯
  const candles = useMemo(() => completedCandles(series), [series]);
  const live = !series.meta.lastBarComplete;
  const lastDone = candles[candles.length - 1];
  // 比特幣另外有情緒、合約、鏈上的指標
  const extra = useExtra(asset.id);
  const groups = useMemo(
    () =>
      indicatorsByCategory(asset.id).map((g) => ({
        category: g.category,
        items: g.items.map((def) => ({ def, d: describeOf(computeIndicator(def, candles, asset.market, null, { extra, volume: asset.volume, market: asset.market, adjClose: series.adjClose.slice(0, candles.length) }), candles) })),
      })),
    [candles, asset.market, asset.id, extra, series.adjClose],
  );
  const all = groups.flatMap((g) => g.items);
  const featured = FEATURED.flatMap((id) => all.filter((x) => x.def.id === id));
  // 綜合判斷：ADX 分趨勢盤或盤整，再統計同一類指標的多空
  const summary = useMemo(() => {
    const dmi = getIndicator('dmi');
    if (!dmi || candles.length === 0) return null;
    const adx = computeIndicator(dmi, candles, asset.market, null).result.lines.find((l) => l.key === 'adx')?.values[candles.length - 1] ?? null;
    const items = regimeItems(all);
    const text = regimeSummary(items, adx);
    return text ? { text, volume: regimeVolumeNote(items) } : null;
  }, [all, candles, asset.market]);
  return (
    <div>
      {live && lastDone && (
        <p className="mb-3 text-xs leading-relaxed text-muted">
          下面的指標狀態用最後一根{completedBarsWord(asset.market)}（{fmtDate(lastDone.time)}）算；今天還沒結束的即時價格只顯示在上面的價格卡，{asset.market === 'crypto' ? '這根日 K 結束之後（台北 08:00）才會算進來' : '收盤之後才會算進來'}。
        </p>
      )}
      {summary && (
        <div className="mb-4 rounded-lg border border-line bg-surface-2 px-3 py-2">
          <p className="text-sm leading-relaxed text-fg">
            <span className="font-semibold">綜合判斷：</span>
            {summary.text}
          </p>
          {summary.volume && <p className="mt-1 text-sm leading-relaxed text-fg">{summary.volume}</p>}
          <p className="mt-1 text-xs leading-relaxed text-muted">
            照上面「意見不一致時先看哪一個」的規則自動寫的，用 {lastDone ? asOfCompletedBar(lastDone.time, asset.market) : completedBarsWord(asset.market)}算：只算「趨勢」類（{all.filter((x) => x.def.category === 'trend' && x.d).length} 個）和「動能／擺盪」類（
            {all.filter((x) => x.def.category === 'momentum' && x.d).length} 個）指標現在的標籤，每個算一票、不分剛翻轉還是翻轉很久；趨勢類要過半數同方向才算「有方向」。量能類只列出來參考，波動、價位這幾類不算進來。跳空缺口、島狀、一字漲跌停不會讓綜合判斷打折：它只數標籤；圖表頁說的「缺口要打折看」沒有固定幾折，意思是不要只憑那個缺口下結論。名稱用簡稱，對應下面清單裡每個指標名稱後面括號裡的簡稱。這是教科書的分法，不是買賣建議。
          </p>
        </div>
      )}
      {showAll ? (
        <div className="grid gap-5 lg:grid-cols-2">
          {groups.map((g) => (
            <div key={g.category}>
              <h3 className="mb-2 text-sm font-semibold text-muted">{CATEGORY_LABELS[g.category]}</h3>
              <ul className="space-y-2.5">
                {g.items.map((x) => (
                  <StateItem key={x.def.id} {...x} />
                ))}
              </ul>
            </div>
          ))}
        </div>
      ) : (
        <ul className="grid gap-x-6 gap-y-3 lg:grid-cols-2">
          {featured.map((x) => (
            <StateItem key={x.def.id} {...x} />
          ))}
        </ul>
      )}
      <button
        type="button"
        onClick={() => setShowAll((v) => !v)}
        className="mt-4 rounded-lg border border-line px-3 py-1.5 text-sm text-fg hover:border-accent"
      >
        {showAll ? `只看常用的 ${FEATURED.length} 個` : `顯示全部 ${all.length} 個指標`}
      </button>
    </div>
  );
}

type CmpPeriod = '1Y' | '3Y' | '5Y' | 'ALL';
const CMP_YEARS: Record<CmpPeriod, number> = { '1Y': 1, '3Y': 3, '5Y': 5, ALL: Infinity };

function Comparison({ states }: { states: Record<string, LoadState<AssetSeries>> }) {
  const [period, setPeriod] = useState<CmpPeriod>('3Y');
  const theme = useResolvedTheme();
  const colorMode = useSettings((s) => s.colorMode);

  const result = useMemo(() => {
    const t = getChartTheme(theme, colorMode);
    const ready = ASSETS.flatMap((a) => {
      const s = states[a.id];
      return s?.status === 'ready' ? [{ asset: a, series: s.data }] : [];
    });
    if (ready.length === 0) return null;
    const ends = ready.map(({ series }) => series.candles[completedLength(series) - 1]!.time);
    const firsts = ready.map(({ series }) => series.candles[0]!.time);
    const latest = ends.reduce((a, b) => (a > b ? a : b));
    const years = CMP_YEARS[period];
    const commonFirst = firsts.reduce((a, b) => (a > b ? a : b));
    const cutoff = Number.isFinite(years)
      ? new Date(Date.parse(`${latest}T00:00:00Z`) - years * 365.25 * 86400000).toISOString().slice(0, 10)
      : commonFirst;
    const startDate = cutoff > commonFirst ? cutoff : commonFirst;
    const rows: { asset: AssetConfig; m: EquityMetrics; line: LineSpec }[] = ready.map(({ asset, series }, k) => {
      const n = completedLength(series);
      const times = series.candles.slice(0, n).map((c) => c.time);
      let i0 = times.findIndex((x) => x >= startDate);
      if (i0 < 0) i0 = n - 1;
      const base = series.adjClose[i0]!;
      const points = times.slice(i0).map((time, j) => ({ time, value: (100_000 * series.adjClose[i0 + j]!) / base }));
      return {
        asset,
        m: equityMetrics(points, periodsPerYear(times)),
        line: { key: asset.id, label: asset.shortName, color: t.series[k % t.series.length]!, width: 2 as const, points },
      };
    });
    return { rows, startDate };
  }, [states, period, theme, colorMode]);

  if (!result) return <Spinner />;
  const lines = result.rows.map((r) => r.line);
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <Segmented<CmpPeriod>
          size="sm"
          value={period}
          onChange={setPeriod}
          options={[
            { value: '1Y', label: '近 1 年' },
            { value: '3Y', label: '近 3 年' },
            { value: '5Y', label: '近 5 年' },
            { value: 'ALL', label: '共同期間' },
          ]}
        />
        <span className="text-xs text-muted">起點：{fmtDate(result.startDate)}</span>
      </div>
      <div className="mb-2 flex flex-wrap gap-3 text-xs">
        {result.rows.map((r) => (
          <span key={r.asset.id} className="inline-flex items-center gap-1 text-fg">
            <span className="inline-block h-0.5 w-4" style={{ background: r.line.color }} />
            {r.asset.shortName === 'BTC' ? '比特幣' : r.asset.shortName}
          </span>
        ))}
      </div>
      <LineChart lines={lines} height={260} logScale={period === 'ALL'} />
      <div className="table-scroll mt-3">
        <table className="w-full min-w-[460px] text-sm tabular">
          <thead>
            <tr className="text-xs text-muted">
              <th className="py-1 pr-2 text-left font-normal">標的</th>
              <th className="py-1 pr-2 text-right font-normal">10 萬變成</th>
              <th className="py-1 pr-2 text-right font-normal">總報酬</th>
              <th className="py-1 pr-2 text-right font-normal">年化</th>
              <th className="py-1 pr-2 text-right font-normal">最大回撤</th>
              <th className="py-1 text-right font-normal">年化波動</th>
            </tr>
          </thead>
          <tbody>
            {result.rows.map(({ asset, m }) => (
              <tr key={asset.id} className="border-t border-line">
                <td className="py-1.5 pr-2 text-fg">{asset.shortName}</td>
                <td className="py-1.5 pr-2 text-right text-fg">{fmtMoney(m.finalValue, asset)}</td>
                <td className={`py-1.5 pr-2 text-right ${signClass(m.totalReturn)}`}>{fmtPct(m.totalReturn, 1)}</td>
                <td className="py-1.5 pr-2 text-right text-fg">{fmtPct(m.cagr, 1)}</td>
                <td className="py-1.5 pr-2 text-right text-fg">−{fmtNum(m.maxDrawdown * 100, 1)}%</td>
                <td className="py-1.5 text-right text-fg">{fmtPct(m.volatility, 1, false)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs leading-relaxed text-muted">
        各自以原本的貨幣計算（0050 是台幣，VOO 和比特幣是美元），沒有換算匯率。換成台幣時還要加上匯率的變化：同一段期間美元對台幣升值 3%，台幣算的報酬就大約多 3%；美元貶值就少 3%。報酬已含配息再投入。最大回撤是期間內從高點最多跌掉多少，年化波動越大代表過程越顛簸。
        {period === 'ALL' && ' 「共同期間」使用對數刻度，方便比較漲幅差很多的標的。'}
      </p>
    </div>
  );
}

/** 「各指標目前怎麼說」的標籤說明：新手最常問的是過冷是好是壞、意見不一致時該信哪個 */
function StateGuide() {
  return (
    <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-fg">
      <li>
        <strong className="font-semibold">偏多、偏空</strong>：這個指標看到「漲的力量」或「跌的力量」比較強。這是在描述現在的狀態，不是買賣建議。
      </li>
      <li>
        <strong className="font-semibold">每個指標標「偏多」的標準不一樣</strong>：各張卡片用各自指標的看法。例如 KD 只要 K 在 D 之上就標偏多；MACD 要 DIF 在訊號線之上、而且也在 0 軸之上才標偏多，DIF 在訊號線之上但還在 0 軸之下時標「中性」（跌勢可能趨緩、還沒轉多頭）。所以同樣是短線轉強，KD 可能已經標偏多、MACD 還是中性，不是巧合，是兩個指標的標準不同；每張卡片點開「還有 N 點說明」會寫它用的條件。
      </li>
      <li>
        <strong className="font-semibold">過熱、過冷</strong>：短期漲（跌）得太多、太快。過冷不代表馬上會漲：跌勢裡可能一直過冷，越跌越冷；過熱也不代表馬上會跌。
      </li>
      <li>
        <strong className="font-semibold">意見不一致時</strong>：先看「趨向指標（DMI／ADX）」判斷現在是趨勢還是盤整。ADX 25 以上代表趨勢明確，這時以均線、MACD、DMI
        這類趨勢指標為主，一般的說法是這時 RSI、KD 的過冷、過熱要打折看；ADX 20 以下代表盤整，一般的說法是這時 RSI、KD、布林通道比較有用；20～25 之間是趨勢正在形成或正在變弱，兩類指標都要打折看，可以只採用兩類意見一致的訊號，不一致就先觀望。這是教科書上的分法，不是保證：KD 的說明點開後，會寫出這份資料裡實際的次數。詳細的說明在
        <Link to="/basics/trend" className="text-accent">
          「趨勢、盤整與支撐壓力」
        </Link>
        。
      </li>
      <li>
        <strong className="font-semibold">綜合判斷每個指標算一票</strong>：不管剛翻轉一兩天，還是已經偏空好幾週，都算一樣的一票；剛翻轉的還沒經過有些人用的「連續 2～3 天才算」確認，SAR、SuperTrend 的卡片會寫翻多（翻空）幾天了。綜合判斷寫的「先觀望」是給用指標決定買賣時機的人看的，定期定額照自己事先定好的規則，不用因為這句延後（見
        <Link to="/backtest/dca" className="text-accent">
          「定期定額」
        </Link>
        ）。
      </li>
      <li>
        <strong className="font-semibold">趨勢指標比較慢</strong>：均線、MACD、ADX 都是用過去的價格算的，要價格先跌一段，它們才會說「下跌趨勢明確」。照偏空的訊號賣出，有時會剛好賣在相對低的地方，這是趨勢指標的代價。詳見
        <Link to="/basics/leading-lagging" className="text-accent">
          「領先指標與落後指標」
        </Link>
        。
      </li>
      <li>
        <strong className="font-semibold">為什麼每個市場的天數不一樣</strong>：照各市場的看盤習慣。均線：0050 用 5、20、60、120、240 日（大約一週、一個月、一季、半年、一年），VOO
        用 20、50、200 日，比特幣用 7、25、99 日（加密貨幣交易所常見的預設）；黃金交叉 0050 看 20 和 60 日，VOO、比特幣看 50 和 200 日。最長的那條代表長期趨勢。RSI：0050 用 6
        天，VOO、比特幣用 14 天。
      </li>
    </ul>
  );
}
