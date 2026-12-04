import type { ReactNode } from "react";
import { useEffect, useMemo, useState } from "react";
import type { AssetConfig } from "../../config/assets";
import { CADENCE_LABELS, type DcaPlan } from "../../backtest/dca";
import {
  compareBuys,
  scalePlan,
  splitFunds,
  type CostResult,
  type MyBuy,
} from "../../backtest/dcaTools";
import { money, unitsText } from "../../backtest/dcaSummary";
import {
  fmtDate,
  fmtNum,
  fmtPct,
  fmtPrice,
  signClass,
} from "../../data/format";
import { fxOn, type FxDataFile } from "../../data/fx";
import type { Candle } from "../../data/types";
import { Segmented } from "../ui";

const num = (t: string) => {
  const v = Number(t.replace(/[,，\s]/g, ""));
  return Number.isFinite(v) ? v : NaN;
};
const twd = (v: number) => `NT$${fmtNum(v, 0)}`;

function Field({
  label,
  children,
  hint,
  labelClass = "",
}: {
  label: string;
  children: ReactNode;
  hint?: string;
  labelClass?: string;
}) {
  return (
    <label className="block text-sm">
      <span className={`text-xs text-muted ${labelClass}`}>{label}</span>
      <div className="mt-0.5">{children}</div>
      {hint && (
        <span className="mt-0.5 block text-[11px] text-muted">{hint}</span>
      )}
    </label>
  );
}

const inputCls =
  "min-h-10 w-full rounded-md border border-line bg-surface px-2 text-sm text-fg tabular";

/* ───────── 1. 用總資金算每一期 ───────── */

/**
 * 輸入總資金和期數，算出每一期的基本金額，一鍵套用到自己的階梯（每一階保持原本的倍數）。
 * 美元計價的標的可以用新台幣輸入，照最新匯率換算（匯率可以改）。
 */
export function FundsCalculator({
  plan,
  asset,
  fx,
  onApply,
}: {
  plan: DcaPlan;
  asset: AssetConfig;
  fx: FxDataFile | null;
  onApply: (p: DcaPlan) => void;
}) {
  const usd = asset.currency === "USD";
  const latest =
    fx && fx.t.length
      ? { date: fx.t[fx.t.length - 1]!, rate: fx.c[fx.c.length - 1]! }
      : null;
  const [total, setTotal] = useState(usd ? "1000000" : "1000000");
  const [inTwd, setInTwd] = useState(true);
  const [rateText, setRateText] = useState("");
  const [rounds, setRounds] = useState("4");
  const [applied, setApplied] = useState<string | null>(null);
  const rate = rateText ? num(rateText) : (latest?.rate ?? NaN);
  const totalNum = num(total);
  // 換成標的的貨幣
  const totalAsset = usd && inTwd ? totalNum / rate : totalNum;
  const split = splitFunds(totalAsset, Math.floor(num(rounds)), plan);
  const showTwd = usd && inTwd && rate > 0;
  const both = (v: number) =>
    showTwd ? `${money(v, asset)}（約 ${twd(v * rate)}）` : money(v, asset);
  const apply = (v: number, label: string) => {
    onApply(scalePlan(plan, v));
    setApplied(label);
  };
  useEffect(() => setApplied(null), [total, rounds, rateText, inTwd]);
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="總資金">
          <div className="flex gap-2">
            <input
              inputMode="decimal"
              value={total}
              onChange={(e) => setTotal(e.target.value)}
              className={inputCls}
              aria-label="總資金"
            />
          </div>
        </Field>
        {usd && (
          <Field
            label="總資金用哪種貨幣"
            hint={
              inTwd
                ? latest
                  ? `匯率預設用 ${fmtDate(latest.date)} 的收盤 ${fmtNum(latest.rate, 2)}，可以改`
                  : "讀不到匯率資料，請自己輸入"
                : undefined
            }
          >
            <div className="flex flex-wrap items-center gap-2">
              <Segmented<string>
                size="sm"
                value={inTwd ? "twd" : "usd"}
                onChange={(v) => setInTwd(v === "twd")}
                options={[
                  { value: "twd", label: "新台幣" },
                  { value: "usd", label: "美元" },
                ]}
              />
              {inTwd && (
                <input
                  inputMode="decimal"
                  value={rateText}
                  placeholder={latest ? fmtNum(latest.rate, 2) : "例如 32"}
                  onChange={(e) => setRateText(e.target.value)}
                  className={`${inputCls} w-20`}
                  aria-label="1 美元換多少新台幣"
                />
              )}
            </div>
          </Field>
        )}
        <Field label={`分幾期（${CADENCE_LABELS[plan.cadence]}一期）`}>
          <input
            inputMode="numeric"
            value={rounds}
            onChange={(e) => setRounds(e.target.value)}
            className={inputCls}
            aria-label="期數"
          />
        </Field>
      </div>
      {split ? (
        <div className="space-y-2">
          <div className="grid gap-2 sm:grid-cols-2">
            <div className="rounded-lg border border-line px-3 py-2">
              <div className="text-xs text-muted">
                平均分：總資金 ÷ {Math.floor(num(rounds))} 期
              </div>
              <div className="mt-0.5 text-lg font-semibold text-fg tabular">
                每期 {both(split.even)}
              </div>
              <p className="mt-0.5 text-xs leading-relaxed text-muted">
                每期都在基準附近時剛好用完；跌到多買的那幾階時錢會不夠，最後幾期要少買或停。
              </p>
              <button
                type="button"
                onClick={() => apply(split.even, "even")}
                className="mt-2 inline-flex min-h-10 items-center rounded-lg border border-accent px-3 text-sm text-accent"
              >
                套用到我的階梯
              </button>
            </div>
            <div className="rounded-lg border border-line px-3 py-2">
              <div className="text-xs text-muted">
                保守：每一期都碰到最多買的那一階（基本金額的{" "}
                {fmtNum(split.maxMult, split.maxMult % 1 ? 1 : 0)} 倍）也夠
              </div>
              <div className="mt-0.5 text-lg font-semibold text-fg tabular">
                每期 {both(split.safe)}
              </div>
              <p className="mt-0.5 text-xs leading-relaxed text-muted">
                價格沒有跌那麼深時，最後會剩下現金；事先決定怎麼處理，例如最後一期把剩下的錢買完。
              </p>
              <button
                type="button"
                onClick={() => apply(split.safe, "safe")}
                className="mt-2 inline-flex min-h-10 items-center rounded-lg border border-accent px-3 text-sm text-accent"
              >
                套用到我的階梯
              </button>
            </div>
          </div>
          {applied && (
            <p
              className="rounded-lg bg-accent/10 px-3 py-2 text-sm text-fg"
              role="status"
            >
              已經把基本金額改成{" "}
              {money(
                scalePlan(plan, applied === "even" ? split.even : split.safe)
                  .baseAmount,
                asset,
              )}
              ，每一階照原本的倍數一起改（取 3
              位有效數字），上面的「這一期該怎麼做」和下面的回測都會跟著更新。
            </p>
          )}
          <ul className="list-disc space-y-1 pl-5 text-xs leading-relaxed text-muted">
            <li>
              階梯是用{asset.currency === "USD" ? "美元" : "新台幣"}算的（
              {asset.name}的報價貨幣）。
              {usd
                ? "用新台幣設定時，這裡只在算金額的時候換算一次；之後每一期實際換匯的匯率會不一樣，美元變貴時同樣的台幣能買的會變少。"
                : ""}
            </li>
            <li>
              錯過一期（例如那天忘了買）時要怎麼辦，也是事先寫進規則比較好：例如隔天補買，或把那一期的錢留到最後一期。
            </li>
            <li>
              最後一期金額太小、被最低手續費卡住時，可以併到前一期一起買。這頁的回測不算最低收費。
            </li>
            <li>
              這只是把你的總資金照你自己的階梯分配，不是建議投入多少；投入多少要看自己的資金和能承受的風險。
            </li>
          </ul>
        </div>
      ) : (
        <p className="text-sm text-hot">
          請輸入大於 0 的總資金和期數{usd && inTwd ? "，以及匯率" : ""}。
        </p>
      )}
    </div>
  );
}

/* ───────── 2. 我的平均成本 vs 一次買進 vs 平均分批 ───────── */

interface Row {
  date: string;
  amount: string;
  price: string;
}

const STORE = (id: string) => `dca-my-buys-v1-${id}`;

function loadRows(id: string): Row[] {
  try {
    const v = JSON.parse(localStorage.getItem(STORE(id)) ?? "null");
    if (Array.isArray(v) && v.every((r) => r && typeof r.date === "string"))
      return v.slice(0, 30);
  } catch {
    // 讀不到就用空白的兩行
  }
  return [
    { date: "", amount: "", price: "" },
    { date: "", amount: "", price: "" },
  ];
}

/**
 * 輸入自己每一筆的日期、金額（可以填實際成交價），和兩種對照比平均成本：
 * 全部在第一筆那天一次買進；同樣的日期每筆金額一樣（平均分批）。
 */
export function MyCostCompare({
  asset,
  candles,
  nowPrice,
  fx,
}: {
  asset: AssetConfig;
  candles: Candle[];
  nowPrice: number;
  fx: FxDataFile | null;
}) {
  const usd = asset.currency === "USD";
  const [rows, setRows] = useState<Row[]>(() => loadRows(asset.id));
  const [ref, setRef] = useState<"open" | "close">("open");
  const [inTwd, setInTwd] = useState(false);
  useEffect(() => {
    try {
      localStorage.setItem(STORE(asset.id), JSON.stringify(rows));
    } catch {
      // 存不了就只在這次打開的期間有效
    }
  }, [rows, asset.id]);
  const first = candles[0]?.time ?? "";
  const last = candles[candles.length - 1]?.time ?? "";
  const buys = useMemo<MyBuy[]>(
    () =>
      rows.flatMap((r) => {
        const amt = num(r.amount);
        if (!r.date || !(amt > 0)) return [];
        // 新台幣金額照那天（或之前最近一天）的匯率換成美元
        const rate = usd && inTwd && fx ? fxOn(fx, r.date)?.rate : undefined;
        if (usd && inTwd && !rate) return [];
        const price = num(r.price);
        return [
          {
            date: r.date,
            amount: rate ? amt / rate : amt,
            price: price > 0 ? price : undefined,
          },
        ];
      }),
    [rows, usd, inTwd, fx],
  );
  const res = useMemo(
    () => compareBuys(buys, candles, ref, nowPrice),
    [buys, candles, ref, nowPrice],
  );
  const late = rows.some((r) => r.date && r.date > last);
  const set = (i: number, patch: Partial<Row>) =>
    setRows((rs) => rs.map((r, k) => (k === i ? { ...r, ...patch } : r)));
  const refWord = ref === "open" ? "開盤價" : "收盤價";
  const cols: { title: string; sub: string; r: CostResult }[] = res
    ? [
        { title: "我的買法", sub: "照你填的每一筆", r: res.mine },
        {
          title: "一次買進",
          sub: `全部在 ${fmtDate(res.used[0]!.date)} 用${refWord}買`,
          r: res.lump,
        },
        {
          title: "平均分批",
          sub: `同樣 ${res.used.length} 天，每筆 ${money(res.mine.invested / res.used.length, asset)}`,
          r: res.split,
        },
      ]
    : [];
  const best = res
    ? Math.min(res.mine.avgCost, res.lump.avgCost, res.split.avgCost)
    : 0;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        <span className="inline-flex items-center gap-2">
          <span className="text-xs text-muted">對照組用</span>
          <Segmented<"open" | "close">
            size="sm"
            value={ref}
            onChange={setRef}
            options={[
              { value: "open", label: "當天開盤價" },
              { value: "close", label: "當天收盤價" },
            ]}
          />
        </span>
        {usd && (
          <span className="inline-flex items-center gap-2">
            <span className="text-xs text-muted">金額</span>
            <Segmented<string>
              size="sm"
              value={inTwd ? "twd" : "usd"}
              onChange={(v) => setInTwd(v === "twd")}
              options={[
                { value: "usd", label: "美元" },
                { value: "twd", label: "新台幣" },
              ]}
            />
          </span>
        )}
      </div>
      <div className="space-y-2">
        {rows.map((r, i) => (
          <div
            key={i}
            className="grid grid-cols-2 items-end gap-2 rounded-lg border border-line p-2 sm:grid-cols-[1fr_1fr_1fr_auto] sm:border-0 sm:p-0"
          >
            <Field label="日期" labelClass={i === 0 ? "" : "sm:hidden"}>
              <input
                type="date"
                value={r.date}
                min={first}
                max={last}
                onChange={(e) => set(i, { date: e.target.value })}
                className={inputCls}
                aria-label={`第 ${i + 1} 筆的日期`}
              />
            </Field>
            <Field
              label={`金額（${usd && inTwd ? "新台幣" : asset.currency === "USD" ? "美元" : "新台幣"}）`}
              labelClass={i === 0 ? "" : "sm:hidden"}
            >
              <input
                inputMode="decimal"
                value={r.amount}
                placeholder="例如 250000"
                onChange={(e) => set(i, { amount: e.target.value })}
                className={inputCls}
                aria-label={`第 ${i + 1} 筆的金額`}
              />
            </Field>
            <Field
              label="成交價（可不填）"
              labelClass={i === 0 ? "" : "sm:hidden"}
            >
              <input
                inputMode="decimal"
                value={r.price}
                placeholder={`不填用${refWord}`}
                onChange={(e) => set(i, { price: e.target.value })}
                className={inputCls}
                aria-label={`第 ${i + 1} 筆的成交價`}
              />
            </Field>
            <button
              type="button"
              onClick={() =>
                setRows((rs) =>
                  rs.length > 1
                    ? rs.filter((_, k) => k !== i)
                    : [{ date: "", amount: "", price: "" }],
                )
              }
              className="inline-flex min-h-10 min-w-10 items-center justify-center justify-self-end rounded-md text-muted hover:bg-surface-2 hover:text-fg"
              aria-label={`刪掉第 ${i + 1} 筆`}
            >
              ×
            </button>
          </div>
        ))}
        <button
          type="button"
          onClick={() =>
            setRows((rs) => [...rs, { date: "", amount: "", price: "" }])
          }
          className="inline-flex min-h-10 items-center text-sm text-accent"
        >
          ＋ 再加一筆
        </button>
      </div>
      {late && (
        <p className="text-sm text-hot">
          有日期在資料的最後一天（{fmtDate(last)}）之後，還沒有那天的價格。
        </p>
      )}
      {res ? (
        <>
          <div className="grid gap-2 sm:hidden">
            {cols.map((c) => (
              <div
                key={c.title}
                className={`rounded-lg border px-3 py-2 text-sm ${c.r.avgCost === best ? "border-accent" : "border-line"}`}
              >
                <div className="font-medium text-fg">{c.title}</div>
                <div className="text-[11px] text-muted">{c.sub}</div>
                <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 tabular">
                  <dt className="text-muted">平均成本</dt>
                  <dd
                    className={`text-right ${c.r.avgCost === best ? "font-semibold" : ""}`}
                  >
                    {fmtPrice(c.r.avgCost, asset)}
                  </dd>
                  <dt className="text-muted">買到</dt>
                  <dd className="text-right">{unitsText(c.r.units, asset)}</dd>
                  <dt className="text-muted">用現在的價格算</dt>
                  <dd className="text-right">
                    {money(c.r.value, asset)}{" "}
                    <span className={`text-xs ${signClass(c.r.ret)}`}>
                      {fmtPct(c.r.ret)}
                    </span>
                  </dd>
                </dl>
              </div>
            ))}
          </div>
          <div className="table-scroll hidden sm:block">
            <table className="w-full min-w-[460px] text-sm tabular">
              <thead>
                <tr className="text-xs text-muted">
                  <th className="py-1 pr-2 text-left font-normal" />
                  {cols.map((c) => (
                    <th
                      key={c.title}
                      className="py-1 pr-2 text-right font-normal last:pr-0"
                    >
                      <div className="font-medium text-fg">{c.title}</div>
                      <div className="text-[11px]">{c.sub}</div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr className="border-t border-line">
                  <td className="py-1.5 pr-2 text-muted">平均成本</td>
                  {cols.map((c) => (
                    <td
                      key={c.title}
                      className={`py-1.5 pr-2 text-right last:pr-0 ${c.r.avgCost === best ? "font-semibold text-fg" : "text-fg"}`}
                    >
                      {fmtPrice(c.r.avgCost, asset)}
                    </td>
                  ))}
                </tr>
                <tr className="border-t border-line">
                  <td className="py-1.5 pr-2 text-muted">買到</td>
                  {cols.map((c) => (
                    <td
                      key={c.title}
                      className="py-1.5 pr-2 text-right text-fg last:pr-0"
                    >
                      {unitsText(c.r.units, asset)}
                    </td>
                  ))}
                </tr>
                <tr className="border-t border-line">
                  <td className="py-1.5 pr-2 text-muted">用現在的價格算</td>
                  {cols.map((c) => (
                    <td
                      key={c.title}
                      className="py-1.5 pr-2 text-right text-fg last:pr-0"
                    >
                      {money(c.r.value, asset)}
                      <div className={`text-xs ${signClass(c.r.ret)}`}>
                        {fmtPct(c.r.ret)}
                      </div>
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <p className="text-sm text-muted">
          填好至少一筆的日期和金額，就會算出來。
        </p>
      )}
      <p className="text-xs leading-relaxed text-muted">
        三種買法花的錢一樣（總共 {res ? money(res.mine.invested, asset) : "—"}
        ），差別只在什麼時候買、每次買多少。價格用一般價格（沒有還原權息，和券商的成交紀錄一樣），不算手續費和配息；那天沒有開盤就用之後最近一個開盤日。現在的價格是{" "}
        {fmtPrice(nowPrice, asset)}。
        {usd && inTwd ? "新台幣金額照每一筆那天的匯率換成美元。" : ""}
        這是事後的比較，不代表哪一種買法以後也會比較好。資料只存在這台裝置。
      </p>
    </div>
  );
}

/* ───────── 3. 跌勢很強時定投要不要調整 ───────── */

export function DowntrendHelp() {
  return (
    <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-fg">
      <li>
        總覽的綜合判斷寫「先觀望」、趨勢篇說「趨勢明確時以趨勢指標為主」，這兩句是寫給
        <strong className="font-semibold">用指標決定買賣時機</strong>
        的人看的。定期定額本來就不判斷方向，價格階梯也已經寫好「跌越多買越多」，所以照規則做的人不用因為這兩句延後或停買。
      </li>
      <li>
        真正要停下來重新檢查的，是你事先寫好的「煞車」條件：例如現金只夠再買幾期、總資產低於某個數字、標的本身出問題（例如
        ETF 要下市、交易所出事）。碰到了就照規則停下來想，不要看到大跌臨時改。
      </li>
      <li>
        想在強烈跌勢裡少買一點，也可以，但要在開始之前就寫進規則（例如「ADX 25
        以上而且趨勢指標過半數偏空時，每期改買基本金額」），而且用上面的回測先看看過去照這樣做的結果。臨時起意的調整，等於用當下的情緒做決定，和定投「不判斷方向」的想法不一致。
      </li>
      <li>
        沒有哪一種做法一定比較好，這裡只是說明兩種說法分別在講誰；要怎麼做是你自己的決定，不是投資建議。
      </li>
    </ul>
  );
}
