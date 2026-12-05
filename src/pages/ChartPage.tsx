import { useEffect, useMemo, useState } from 'react';
import { AssetStateView } from '../components/AssetState';
import { AssetTabs } from '../components/AssetTabs';
import { DataTimeNote } from '../components/DataTimeNote';
import { PriceChart, type ChartIndicator, type ChartMarker } from '../components/chart/PriceChart';
import { buildEventMarkers } from '../components/chart/eventMarkers';
import { EventLegend } from '../components/EventLegend';
import { eventsFor } from '../data/events';
import { ExplainSheet } from '../components/ExplainSheet';
import { CloseIcon, InfoIcon, PlusIcon, SlidersIcon } from '../components/icons';
import { IndicatorPicker } from '../components/IndicatorPicker';
import { ArrowGuide, LineGuide } from '../components/LineGuide';
import { ParamEditor } from '../components/ParamEditor';
import { Card, Fold, Segmented, Sheet, ToneBadge } from '../components/ui';
import { StateNotes } from '../components/StateNotes';
import { stateView } from '../indicators/stateView';
import { TermText } from '../components/TermText';
import { DEFAULT_ASSET_ID, getAsset, type AssetConfig } from '../config/assets';
import { BTC_NO_CLOSE_NOTE, completedBarsWord, completedPriceWord, ohlcCloseColumn } from '../data/barWords';
import { fmtBarDate, fmtDate, fmtPct, fmtPrice, fmtVolume, signClass } from '../data/format';
import { useAsset, useExtra } from '../data/load';
import { TIMEFRAME_LABELS, type Timeframe } from '../data/resample';
import type { AssetSeries, Candle } from '../data/types';
import { barsForRange, useDisplayCandles } from '../data/useSeries';
import { computeIndicator, describeOf, getIndicator, signalsOf, supportsAsset, type ComputedIndicator } from '../indicators/registry';
import type { Signal } from '../indicators/types';
import { Link, navigate, withQuery } from '../router';
import { RANGE_LABELS, useSettings, type RangeKey } from '../store/settings';
import { findIslands, flatBarKind, islandFlatGaps } from '../data/islands';
import { usEarlyClose } from '../indicators/volume/volume';

export function ChartPage({ assetId }: { assetId?: string }) {
  const lastAsset = useSettings((s) => s.lastAsset);
  const update = useSettings((s) => s.update);
  const asset = getAsset(assetId) ?? getAsset(lastAsset) ?? getAsset(DEFAULT_ASSET_ID)!;
  useEffect(() => {
    if (asset.id !== lastAsset) update({ lastAsset: asset.id });
  }, [asset.id, lastAsset, update]);
  const state = useAsset(asset.id);

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold text-fg md:text-2xl">圖表</h1>
        <AssetTabs value={asset.id} onChange={(id) => navigate(`/chart/${id}`)} />
      </div>
      {state.status === 'ready' ? <ChartView key={asset.id} asset={asset} series={state.data} /> : <AssetStateView state={state} name={asset.name} />}
    </div>
  );
}

function ChartView({ asset, series }: { asset: AssetConfig; series: AssetSeries }) {
  const s = useSettings();
  const candles = useDisplayCandles(series, s.adjusted, s.timeframe);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [explainId, setExplainId] = useState<string | null>(null);
  const [editId, setEditId] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  // 比特幣的額外資料（情緒、合約、鏈上）；比特幣專屬的指標換到股票時不顯示
  const extra = useExtra(asset.id);
  // 日 K、沒有還原權息時，「最近一次回測訊號」改用還原權息的價格算（和回測一致）
  const adjClose = s.timeframe === 'D' && !s.adjusted && candles.length === series.adjClose.length ? series.adjClose : undefined;
  const ctx = useMemo(() => ({ extra, volume: asset.volume, market: asset.market, adjClose }), [extra, asset.volume, asset.market, adjClose]);
  const computed = useMemo<ComputedIndicator[]>(
    () =>
      s.chartIndicators.flatMap((ci) => {
        const def = getIndicator(ci.id);
        return def && supportsAsset(def, asset.id) ? [computeIndicator(def, candles, asset.market, ci.params, ctx)] : [];
      }),
    [candles, s.chartIndicators, asset.market, asset.id, ctx],
  );

  const chartIndicators = useMemo<ChartIndicator[]>(
    () => computed.map((c) => ({ key: c.def.id, title: c.def.shortName, result: c.result, placement: c.def.placement })),
    [computed],
  );

  const withSignals = computed.filter((c) => c.def.signals);
  const signalCi =
    s.signalIndicator === 'none'
      ? undefined
      : (withSignals.find((c) => c.def.id === s.signalIndicator) ?? withSignals[0]);
  const signals = useMemo(() => (signalCi ? signalsOf(signalCi, candles) : []), [signalCi, candles]);
  const markers = useMemo<ChartMarker[]>(() => signals.map((x) => ({ index: x.index, side: x.side })), [signals]);

  const events = useMemo(() => eventsFor(asset.id), [asset.id]);
  const eventMarks = useMemo(() => (s.showEvents ? buildEventMarkers(candles, events) : null), [s.showEvents, candles, events]);
  const eventGroups = useMemo(
    () => (['hike', 'cut', 'election', 'halving', 'crypto', 'macro'] as const).filter((g) => events.some((e) => e.group === g)),
    [events],
  );

  const visibleBars = barsForRange(candles, s.range);
  const rangeKey = `${asset.id}|${s.timeframe}|${s.range}`;

  const n = candles.length;
  const last = candles[n - 1]!;
  const lastPrev = candles[n - 2];
  const lastChange = lastPrev ? last.close / lastPrev.close - 1 : null;
  const editing = computed.find((c) => c.def.id === editId);

  /** 週期、區間、指標、訊號這些設定；手機放在「圖表設定」裡（close：開別的視窗前先關掉設定） */
  const controls = (close?: () => void) => {
    const then = (f: () => void) => () => {
      close?.();
      f();
    };
    return (
      <>
        <div className="flex flex-wrap items-center gap-2">
          <Segmented<Timeframe>
            size="sm"
            ariaLabel="K 線週期"
            value={s.timeframe}
            onChange={(v) => s.update({ timeframe: v })}
            options={(['D', 'W', 'M'] as const).map((v) => ({ value: v, label: TIMEFRAME_LABELS[v] }))}
          />
          <Segmented<RangeKey>
            size="sm"
            ariaLabel="顯示區間"
            value={s.range}
            onChange={(v) => s.update({ range: v })}
            options={(['3M', '6M', '1Y', '3Y', '5Y', 'ALL'] as const).map((v) => ({ value: v, label: RANGE_LABELS[v] }))}
          />
          <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 pr-1 text-sm text-muted">
            <input type="checkbox" className="h-5 w-5" checked={s.adjusted} onChange={(e) => s.update({ adjusted: e.target.checked })} />
            還原權息
          </label>
          <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 pr-1 text-sm text-muted">
            <input type="checkbox" className="h-5 w-5" checked={s.showEvents} onChange={(e) => s.update({ showEvents: e.target.checked })} />
            標示消息面事件
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {computed.map((c) => (
            <span key={c.def.id} className="inline-flex items-center rounded-full border border-line bg-surface text-sm">
              <button
                type="button"
                onClick={then(() => setExplainId(c.def.id))}
                className="inline-flex min-h-10 items-center gap-1 pr-1 pl-3 text-fg"
                aria-label={`${c.def.name} 解說`}
              >
                {c.def.shortName}
                <InfoIcon className="text-muted" width={15} height={15} />
              </button>
              <button
                type="button"
                onClick={then(() => setEditId(c.def.id))}
                className="inline-flex min-h-10 min-w-10 items-center justify-center text-muted hover:text-fg"
                aria-label={`調整 ${c.def.name} 參數`}
              >
                <SlidersIcon width={16} height={16} />
              </button>
              <button
                type="button"
                onClick={() => s.removeIndicator(c.def.id)}
                className="inline-flex min-h-10 min-w-10 items-center justify-center pr-1 text-muted hover:text-fg"
                aria-label={`移除 ${c.def.name}`}
              >
                <CloseIcon width={16} height={16} />
              </button>
            </span>
          ))}
          <button
            type="button"
            onClick={then(() => setPickerOpen(true))}
            className="inline-flex min-h-10 items-center gap-1 rounded-full bg-accent px-4 text-sm font-medium text-accent-contrast"
          >
            <PlusIcon width={15} height={15} />
            加入指標
          </button>
        </div>

        {withSignals.length > 0 && (
          <label className="flex flex-wrap items-center gap-2 text-sm text-muted">
            圖上標示訊號：
            <select
              value={signalCi?.def.id ?? 'none'}
              onChange={(e) => s.update({ signalIndicator: e.target.value })}
              className="min-h-10 rounded-lg border border-line bg-surface px-2 text-sm text-fg"
            >
              {withSignals.map((c) => (
                <option key={c.def.id} value={c.def.id}>
                  {c.def.name}
                </option>
              ))}
              <option value="none">不標示</option>
            </select>
          </label>
        )}
      </>
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <div className="text-sm text-muted">
            {asset.name}（{asset.symbol}）· {asset.currency}
          </div>
          <div className="flex items-baseline gap-3">
            <span className="text-3xl font-bold text-fg tabular">{fmtPrice(last.close, asset)}</span>
            <span className={`text-base font-medium tabular ${signClass(lastChange)}`}>{fmtPct(lastChange)}</span>
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
            <DataTimeNote series={series} />
            {s.timeframe !== 'D' && (
              <span>
                ・最新一根{TIMEFRAME_LABELS[s.timeframe]}：{fmtBarDate(last.time, last.endTime)}
              </span>
            )}
            {s.adjusted && <span className="rounded bg-accent/15 px-1.5 py-0.5 text-accent">還原權息</span>}
          </div>
        </div>
      </div>

      {/* 手機：設定收進「圖表設定」，讓 K 線圖在第一個畫面就看得到；平板以上直接排開 */}
      <div className="flex items-center gap-2 sm:hidden">
        <span className="min-w-0 flex-1 truncate text-sm text-muted">
          {TIMEFRAME_LABELS[s.timeframe]}・{RANGE_LABELS[s.range]}・{computed.length} 個指標
          {s.adjusted ? '・還原權息' : ''}
        </span>
        <button
          type="button"
          onClick={() => setSettingsOpen(true)}
          className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg border border-line bg-surface px-3 text-sm font-medium text-fg"
        >
          <SlidersIcon width={16} height={16} />
          設定
        </button>
      </div>
      <div className="hidden space-y-3 sm:block">{controls()}</div>
      <Sheet open={settingsOpen} onClose={() => setSettingsOpen(false)} title="圖表設定">
        <div className="space-y-4">{controls(() => setSettingsOpen(false))}</div>
      </Sheet>

      <PriceChart
        candles={candles}
        asset={asset}
        indicators={chartIndicators}
        markers={markers}
        visibleBars={visibleBars}
        rangeKey={rangeKey}
        onExplain={setExplainId}
        measurable
        barUnit={TIMEFRAME_LABELS[s.timeframe]}
        lastBarComplete={series.meta.lastBarComplete}
        eventMarkers={eventMarks?.markers}
        eventNotes={eventMarks?.notes}
      />
      {eventMarks && (
        <div className="-mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
          <EventLegend groups={eventGroups} />
          <Link to={withQuery('/backtest/events', { asset: asset.id })} className="text-xs text-accent">
            事件前後的統計 →
          </Link>
        </div>
      )}
      <p className="text-xs leading-relaxed text-muted">
        小技巧：圖裡每個區塊的左上角會標出線的名稱、顏色和數值；手指按住圖表左右移動，可以看每一天的數值，點名稱可以看解說。兩指可以縮放。按圖表右上方的「區間漲跌」，先點起點、再點終點的 K 棒（例如 10/1 和 11/1），就能看到這段期間漲跌多少；手指按住拖動時是預覽，放開後再點一下才會確定終點。圖上的箭頭是所選指標的經典訊號，不是投資建議。
        {asset.historyNote ? ` ${asset.historyNote}` : ''}
      </p>

      <RecentBars candles={candles} asset={asset} unit={TIMEFRAME_LABELS[s.timeframe]} adjusted={s.adjusted} />

      <ReadingGuide
        computed={computed}
        candles={candles}
        asset={asset}
        timeframe={s.timeframe}
        signalId={signalCi?.def.id ?? null}
        signals={signals}
        onExplain={setExplainId}
        lastBarComplete={series.meta.lastBarComplete}
      />

      {signalCi && <SignalList ci={signalCi} candles={candles} asset={asset} timeframe={s.timeframe} />}

      <IndicatorPicker
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        assetId={asset.id}
        activeIds={s.chartIndicators.map((x) => x.id)}
        onAdd={s.addIndicator}
        onRemove={s.removeIndicator}
      />
      <ExplainSheet id={explainId} onClose={() => setExplainId(null)} />
      <ParamEditor
        def={editing?.def ?? null}
        market={asset.market}
        custom={s.chartIndicators.find((x) => x.id === editId)?.params ?? null}
        open={!!editing}
        onClose={() => setEditId(null)}
        onApply={(p) => editId && s.setIndicatorParams(editId, p)}
      />
    </div>
  );
}

/** 最近 10 根 K 棒的開高低收：想核對某一天的價格（例如有沒有跳空）時，不用在圖上一根一根按 */
const BAR_COUNTS = [10, 30, 60] as const;

function RecentBars({ candles, asset, unit, adjusted }: { candles: Candle[]; asset: AssetConfig; unit: string; adjusted?: boolean }) {
  const [count, setCount] = useState<(typeof BAR_COUNTS)[number]>(10);
  const [lookup, setLookup] = useState('');
  const rows = candles.slice(-(count + 1));
  if (rows.length < 2) return null;
  const islands = findIslands(rows);
  const daily = unit === TIMEFRAME_LABELS.D;
  const flatOf = (i: number) => (i >= 1 && i < rows.length ? flatBarKind(rows[i]!, rows[i - 1], asset.market) : null);
  // 表上的島狀有沒有一邊的缺口是漲停、跌停造成的
  const limitIsl = (i: number) => flatOf(i) === '一字漲停' || flatOf(i) === '一字跌停';
  const shownIslands = islands.filter((x) => x.from >= 1);
  return (
    <Fold title={`最近幾根${unit} 的數字（可查指定日期）`} sub={`開盤、最高、最低、${ohlcCloseColumn(asset.market)}、漲跌和成交量。漲跌是和前一根的${ohlcCloseColumn(asset.market)}比；有沒有跳空，看今天的最低是不是比前一根的最高還高（或最高比前一根的最低還低）。一根或連續幾根（本站最多看 5 根）K 棒前後都有缺口，就是基礎觀念裡說的「島狀」，表上會標在第一根；但島狀反轉通常是指一段走勢的高點或低點，只看這幾根不能確定，一字漲停（跌停）造成的缺口也要打折看（沒有固定打幾折，意思是不要只憑這個缺口下結論，要看之後幾天的價格）。`}>
      <BarLookup candles={candles} asset={asset} unit={unit} value={lookup} onChange={setLookup} adjusted={!!adjusted} />
      <div className="mb-2 flex flex-wrap items-center gap-2 text-xs text-muted">
        <span>顯示最近</span>
        <Segmented<string> size="sm" value={String(count)} onChange={(v) => setCount(Number(v) as (typeof BAR_COUNTS)[number])} options={BAR_COUNTS.map((x) => ({ value: String(x), label: `${x} 根` }))} />
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[34rem] text-right text-sm tabular-nums">
          <thead className="text-xs text-muted">
            <tr>
              <th className="py-1 text-left font-normal">日期</th>
              <th className="py-1 font-normal">開盤</th>
              <th className="py-1 font-normal">最高</th>
              <th className="py-1 font-normal">最低</th>
              <th className="py-1 font-normal">{ohlcCloseColumn(asset.market)}</th>
              <th className="py-1 font-normal">漲跌</th>
              <th className="py-1 font-normal">成交量</th>
            </tr>
          </thead>
          <tbody>
            {rows
              .slice(1)
              .map((c, k) => {
                const prev = rows[k]!;
                const chg = c.close / prev.close - 1;
                const gapUp = c.low > prev.high;
                const gapDown = c.high < prev.low;
                // 前後都有缺口（一根或連續幾根被兩個缺口隔開）：像一座孤島
                const isl = islands.find((x) => x.from === k + 1);
                const islText = isl
                  ? isl.from === isl.to
                    ? `，隔天又反向跳空：前後都有缺口（孤島在${isl.side === 'top' ? '上' : '下'}面）`
                    : `：這根到 ${fmtBarDate(rows[isl.to]!.time, rows[isl.to]!.endTime)} 共 ${isl.to - isl.from + 1} 根，之後又反向跳空，一起被兩個缺口隔開（孤島在${isl.side === 'top' ? '上' : '下'}面）`
                  : '';
                // 這個島有一邊的缺口是漲停、跌停造成的：不算那個缺口，島就不成立
                const flatGaps = isl ? islandFlatGaps(isl, limitIsl) : [];
                const flatDay = (i: number) => `${fmtBarDate(rows[i]!.time, rows[i]!.endTime)} 的${flatOf(i)}`;
                const flatText = flatGaps.length
                  ? `；${
                      flatGaps.length === 2 && flatGaps[0]!.index === flatGaps[1]!.index
                        ? `兩邊的缺口都和${flatGaps[0]!.index === k + 1 ? `這天的${flatOf(k + 1)}` : ` ${flatDay(flatGaps[0]!.index)}`}有關`
                        : flatGaps.map((g) => `${g.side === 'left' ? '左' : '右'}邊的缺口和 ${flatDay(g.index)}有關`).join('、')
                    }，這種缺口是漲跌幅限制造成的，很多人不把它當成真正的缺口，不算它的話這個島就不成立`
                  : '';
                const gap = gapUp ? `跳空向上${islText}${flatText}` : gapDown ? `跳空向下${islText}${flatText}` : '';
                // 一字線、美股提早收盤：在日期旁邊標出來
                const flat = flatOf(k + 1);
                const early = daily && asset.market === 'us' ? usEarlyClose(c.time) : null;
                const tags = [gap, flat && `${flat}：開高低收都一樣`, early && `${early}，美股提早收盤（下午 1 點），量少可能只是時間短`].filter(Boolean).join('；');
                return (
                  <tr key={c.time} className="border-t border-line">
                    <td className="py-1 text-left">
                      {fmtBarDate(c.time, c.endTime)}
                      {tags && <span className="ml-1 text-xs text-muted">（{tags}）</span>}
                    </td>
                    <td className="py-1">{fmtPrice(c.open, asset)}</td>
                    <td className="py-1">{fmtPrice(c.high, asset)}</td>
                    <td className="py-1">{fmtPrice(c.low, asset)}</td>
                    <td className="py-1">{fmtPrice(c.close, asset)}</td>
                    <td className={`py-1 ${signClass(chg)}`}>{fmtPct(chg)}</td>
                    <td className="py-1">{fmtVolume(c.volume, asset)}</td>
                  </tr>
                );
              })
              .reverse()}
          </tbody>
        </table>
      </div>
      {shownIslands.length >= 2 && (
        <p className="mt-2 text-xs leading-relaxed text-muted">
          這 {count} 根裡標了 {shownIslands.length} 個島狀，{shownIslands.some((a, i) => shownIslands.some((b, j) => i !== j && a.side !== b.side)) ? '上下交錯' : '連在一起'}
          ：代表這幾天價格來回跳空，不是一次乾淨的轉折。好幾個島擠在一起時要怎麼看，本站沒有驗證過。
        </p>
      )}
    </Fold>
  );
}

/** 查某一天的開高低收：例如想知道一個月前某天的開盤價，不用在圖上往回找 */
function BarLookup({ candles, asset, unit, value, onChange, adjusted }: { candles: Candle[]; asset: AssetConfig; unit: string; value: string; onChange: (v: string) => void; adjusted: boolean }) {
  const first = candles[0]?.time ?? '';
  const last = candles[candles.length - 1]?.time ?? '';
  // 找那天所在的 K 棒（週 K、月 K 用那天落在哪一根）；那天沒開盤就用之後最近的一根
  let idx = -1;
  if (value) {
    idx = candles.findIndex((c) => c.time >= value || (c.endTime != null && c.endTime >= value));
  }
  const c = idx >= 0 ? candles[idx] : undefined;
  const prev = idx >= 1 ? candles[idx - 1] : undefined;
  const exact = c && (c.time === value || (c.endTime != null && c.time <= value && value <= c.endTime));
  return (
    <div className="mb-3 rounded-lg border border-line px-3 py-2">
      <label className="flex flex-wrap items-center gap-2 text-sm text-fg">
        查某一天：
        <input
          type="date"
          value={value}
          min={first}
          max={last}
          onChange={(e) => onChange(e.target.value)}
          className="min-h-10 rounded-md border border-line bg-surface px-2 text-sm text-fg"
        />
        {value && (
          <button type="button" onClick={() => onChange('')} className="text-xs text-muted hover:text-fg">
            清除
          </button>
        )}
      </label>
      {value && !c && <p className="mt-1 text-xs text-hot">這一天在資料範圍之外（{fmtDate(first)}～{fmtDate(last)}）。</p>}
      {c && (
        <p className="mt-1 text-sm leading-relaxed text-fg tabular">
          {!exact && <span className="text-xs text-muted">{fmtDate(value)} 沒有開盤，下面是之後最近的一根。</span>}
          <span className="block">
            {fmtBarDate(c.time, c.endTime)}{unit !== TIMEFRAME_LABELS.D && `（${unit}）`}：開盤 {fmtPrice(c.open, asset)}、最高 {fmtPrice(c.high, asset)}、最低 {fmtPrice(c.low, asset)}、{ohlcCloseColumn(asset.market)} {fmtPrice(c.close, asset)}
            {prev && <span className={`ml-1 ${signClass(c.close / prev.close - 1)}`}>（{fmtPct(c.close / prev.close - 1)}）</span>}，成交量 {fmtVolume(c.volume, asset)}
          </span>
        </p>
      )}
      {asset.market !== 'crypto' && (
        <p className="mt-1 text-xs text-muted">
          {adjusted ? '現在勾了「還原權息」，這裡的價格也是還原後的，和券商的成交紀錄會不一樣；要對照成交紀錄請先取消勾選。' : '價格是一般價格（沒有還原權息），可以直接和券商的成交紀錄對照。'}
        </p>
      )}
    </div>
  );
}

/** 「怎麼看這張圖」：每個指標的線代表什麼、箭頭代表什麼、現在是什麼狀態 */
function ReadingGuide({
  computed,
  candles,
  asset,
  timeframe,
  signalId,
  signals,
  onExplain,
  lastBarComplete,
}: {
  computed: ComputedIndicator[];
  candles: Candle[];
  asset: AssetConfig;
  timeframe: Timeframe;
  signalId: string | null;
  signals: Signal[];
  onExplain: (id: string) => void;
  lastBarComplete: boolean;
}) {
  const panes = computed.filter((c) => c.def.placement === 'pane');
  const barUnit = timeframe === 'W' ? '週' : timeframe === 'M' ? '個月' : undefined;
  return (
    <Card>
      <h2 className="text-base font-semibold text-fg">怎麼看這張圖</h2>
      <p className="mt-0.5 mb-4 text-xs text-muted">下面每個顏色樣本都和圖上的線一樣，對照著看就知道哪條是哪條。</p>
      {!lastBarComplete && (
        <p className="mb-4 text-xs leading-relaxed text-muted">
          最後一根 K 棒還沒結束{asset.market === 'crypto' ? '（盤中會接上即時價格）' : ''}：下面「現在」的說明是照目前價格算的，說明裡若寫到「{completedPriceWord(asset.market, true)}」，在這根還沒結束時指的是目前價格，成交量也只累積到現在，結束前數字還會變。總覽和指標百科的「現在怎麼說」只用{completedBarsWord(asset.market)}。{asset.market === 'crypto' ? BTC_NO_CLOSE_NOTE : ''}
        </p>
      )}
      {barUnit && (
        <p className="mb-4 rounded-lg border border-hot/40 bg-hot/10 px-3 py-2 text-sm leading-relaxed text-fg">
          現在看的是{TIMEFRAME_LABELS[timeframe]}：一根 K 棒代表一{barUnit === '週' ? '週' : '個月'}，所以指標用的「天數」在這裡都是「{barUnit}數」。例如
          MACD 的 12、26，在這張圖上是 12 {barUnit}、26 {barUnit}；下面「現在」的說明裡的「今天」，指的是最新這一根 K 棒。
        </p>
      )}
      {computed.length === 0 ? (
        <p className="text-sm text-muted">還沒有加入指標。按「加入指標」挑幾個來看看吧。</p>
      ) : (
        <ul className="space-y-5">
          {computed.map((c) => {
            const d = describeOf(c, candles);
            const paneNo = panes.indexOf(c) + 1;
            const where =
              c.def.placement === 'overlay'
                ? '畫在 K 線上的線'
                : panes.length > 1
                  ? `K 線下方第 ${paneNo} 個小圖裡的線`
                  : 'K 線下方小圖裡的線';
            return (
              <li key={c.def.id} className="border-b border-line pb-5 last:border-0 last:pb-0">
                <div className="flex items-center gap-2">
                  <span className="text-base font-semibold text-fg">{c.def.name}</span>
                  {c.def.shortName !== c.def.name && <span className="text-sm text-muted">{c.def.shortName}</span>}
                  <button
                    type="button"
                    onClick={() => onExplain(c.def.id)}
                    className="-my-2 ml-auto inline-flex min-h-10 shrink-0 items-center px-2 text-sm text-accent"
                  >
                    看解說
                  </button>
                </div>
                <h3 className="mt-2 mb-1.5 text-xs font-medium text-muted">{where}</h3>
                <LineGuide def={c.def} result={c.result} barUnit={barUnit} />
                {c.def.id === signalId && signals.length > 0 && (
                  <>
                    <h3 className="mt-3 mb-1.5 text-xs font-medium text-muted">圖上的箭頭</h3>
                    <ArrowGuide signals={signals} />
                  </>
                )}
                <div className="mt-3 rounded-lg bg-surface-2 px-3 py-2">
                  {d ? (
                    <>
                      <div className="flex flex-wrap items-center gap-2">
                        <ToneBadge tone={d.tone} stale={d.stale} />
                        <span className="text-sm font-medium text-fg">現在：{stateView(d).first}</span>
                      </div>
                      {stateView(d).detail && (
                        <p className="mt-1 text-sm leading-relaxed text-muted">
                          <TermText text={stateView(d).detail} />
                        </p>
                      )}
                      <StateNotes notes={stateView(d).notes} className="mt-2" />
                    </>
                  ) : (
                    <p className="text-sm text-muted">資料不夠長，還算不出目前的狀態。</p>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

function SignalList({
  ci,
  candles,
  asset,
  timeframe,
}: {
  ci: ComputedIndicator;
  candles: Candle[];
  asset: AssetConfig;
  timeframe: Timeframe;
}) {
  const sigs = signalsOf(ci, candles);
  const after = timeframe === 'D' ? 20 : timeframe === 'W' ? 4 : 1;
  const unit = timeframe === 'D' ? '個交易日' : timeframe === 'W' ? '週' : '個月';
  const recent = sigs.slice(-8).reverse();
  return (
    <Card>
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-base font-semibold text-fg">{ci.def.name}：最近的訊號</h2>
        <Link to={withQuery('/backtest', { asset: asset.id, strategy: ci.def.id })} className="text-sm text-accent">
          回測這個規則 →
        </Link>
      </div>
      {ci.def.strategy && (
        <p className="mb-3 text-sm leading-relaxed text-muted">
          買：{ci.def.strategy.buyRule}
          <br />
          賣：{ci.def.strategy.sellRule}
        </p>
      )}
      {recent.length === 0 ? (
        <p className="text-sm text-muted">這段資料裡沒有出現訊號。</p>
      ) : (
        <div className="table-scroll">
          <table className="w-full min-w-[420px] text-sm tabular">
            <thead>
              <tr className="text-left text-xs text-muted">
                <th className="py-1 pr-2 font-normal">日期</th>
                <th className="py-1 pr-2 font-normal">訊號</th>
                <th className="py-1 pr-2 text-right font-normal">{completedPriceWord(asset.market, true)}</th>
                <th className="py-1 text-right font-normal">
                  之後 {after} {unit}
                </th>
              </tr>
            </thead>
            <tbody>
              {recent.map((x) => {
                const c = candles[x.index]!;
                const later = candles[x.index + after];
                const move = later ? later.close / c.close - 1 : null;
                return (
                  <tr key={x.index} className="border-t border-line">
                    <td className="py-1.5 pr-2 text-fg">{fmtBarDate(c.time, c.endTime)}</td>
                    <td className="py-1.5 pr-2">
                      <span className={`mr-1.5 rounded px-1.5 py-0.5 text-xs ${x.side === 'buy' ? 'bg-up/15 text-up' : 'bg-down/15 text-down'}`}>
                        {x.side === 'buy' ? '買' : '賣'}
                      </span>
                      <span className="text-fg">{x.label}</span>
                    </td>
                    <td className="py-1.5 pr-2 text-right text-fg">{fmtPrice(c.close, asset)}</td>
                    <td className={`py-1.5 text-right ${signClass(move)}`}>{move === null ? '還沒到' : fmtPct(move)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-2 text-xs text-muted">「之後漲跌」只是讓你觀察訊號出現後發生了什麼；單看幾次結果很容易被運氣誤導，完整統計請用回測。</p>
    </Card>
  );
}

