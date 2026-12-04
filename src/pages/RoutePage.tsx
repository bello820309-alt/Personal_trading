import { useState } from 'react';
import { RouteSteps } from '../components/RouteCard';
import { Card, PageTitle } from '../components/ui';
import { gradeQuiz, getRouteDay, nextRouteDay, ROUTE_DAYS, type RouteDay } from '../content/route';
import { Link } from '../router';
import { useRouteProgress } from '../store/routeProgress';
import { NotFound } from './NotFound';

/** 「新手路線」頁：10 天的清單、進度，以及在總覽顯示或隱藏路線卡 */
export function RoutePage() {
  const { progress, setHidden, reset } = useRouteProgress();
  const { done, hidden } = progress;
  const next = nextRouteDay(done);
  const [confirmReset, setConfirmReset] = useState(false);
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageTitle sub="一天只學一件事，每天 15～30 分鐘。讀完當天的說明，小測驗全部答對，那一天才算完成；進度存在這台裝置的瀏覽器裡。">新手路線</PageTitle>
      <Card>
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-sm text-muted">
            已完成 <span className="font-semibold text-fg tabular">{done.length}</span>／{ROUTE_DAYS.length}
          </span>
          {next && (
            <Link to={`/route/${next}`} className="inline-flex min-h-10 items-center rounded-lg bg-accent px-4 text-sm font-semibold text-accent-contrast">
              {done.length === 0 ? '從第 1 天開始' : `繼續第 ${next} 天`} →
            </Link>
          )}
        </div>
        <div className="mt-4">
          <RouteSteps done={done} next={next} />
        </div>
      </Card>
      <ol className="space-y-2">
        {ROUTE_DAYS.map((d) => {
          const ok = done.includes(d.day);
          return (
            <li key={d.day}>
              <Link to={`/route/${d.day}`} className="flex items-start gap-3 rounded-xl border border-line bg-surface px-4 py-3 hover:border-accent">
                <span
                  className={`mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs font-semibold ${
                    ok ? 'border-accent bg-accent/15 text-accent' : d.day === next ? 'border-accent bg-accent text-accent-contrast' : 'border-line text-muted'
                  }`}
                >
                  {ok ? '✓' : d.day}
                </span>
                <span className="min-w-0">
                  <span className="block font-medium text-fg">
                    第 {d.day} 天：{d.title}
                    {ok && <span className="ml-2 whitespace-nowrap text-xs font-normal text-accent">已完成</span>}
                    {d.day === next && <span className="ml-2 whitespace-nowrap text-xs font-normal text-accent">下一步</span>}
                  </span>
                  <span className="mt-0.5 block text-sm leading-relaxed text-muted">{d.summary}</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
      <Card>
        <h2 className="text-base font-semibold text-fg">總覽的路線卡</h2>
        <p className="mt-1 text-sm leading-relaxed text-muted">
          {hidden ? '目前在總覽隱藏。' : '目前顯示在總覽最上面。'}已經熟悉的人可以隱藏，不影響進度；這一頁從左邊導覽（手機是下方的「路線」）隨時都打得開。
        </p>
        <div className="mt-2 flex flex-wrap gap-3">
          <button type="button" onClick={() => setHidden(!hidden)} className="inline-flex min-h-10 items-center rounded-lg border border-line px-3 text-sm text-fg hover:border-accent">
            {hidden ? '在總覽顯示路線卡' : '在總覽隱藏路線卡'}
          </button>
          {done.length > 0 &&
            (confirmReset ? (
              <span className="inline-flex flex-wrap items-center gap-2 text-sm">
                <span className="text-muted">確定要清除 {done.length} 天的進度？</span>
                <button
                  type="button"
                  onClick={() => {
                    reset();
                    setConfirmReset(false);
                  }}
                  className="inline-flex min-h-10 items-center rounded-lg border border-hot/60 px-3 text-hot"
                >
                  清除
                </button>
                <button type="button" onClick={() => setConfirmReset(false)} className="inline-flex min-h-10 items-center px-2 text-muted">
                  取消
                </button>
              </span>
            ) : (
              <button type="button" onClick={() => setConfirmReset(true)} className="inline-flex min-h-10 items-center px-2 text-sm text-muted hover:text-fg">
                重新開始
              </button>
            ))}
        </div>
      </Card>
    </div>
  );
}

/** 單一天：今天只學一件事＋小測驗 */
export function RouteDayPage({ day }: { day: string }) {
  const d = getRouteDay(Number(day));
  if (!d) return <NotFound />;
  return <DayView key={d.day} d={d} />;
}

function DayView({ d }: { d: RouteDay }) {
  const { progress, complete } = useRouteProgress();
  const already = progress.done.includes(d.day);
  const [picks, setPicks] = useState<Record<number, string | undefined>>({});
  const [submitted, setSubmitted] = useState(false);
  const grade = gradeQuiz(d, picks);
  const prev = getRouteDay(d.day - 1);
  const next = getRouteDay(d.day + 1);
  const pick = (i: number, key: string) => {
    setPicks((p) => ({ ...p, [i]: key }));
    setSubmitted(false);
  };
  const submit = () => {
    setSubmitted(true);
    if (gradeQuiz(d, picks).passed) complete(d.day);
  };
  return (
    <article className="mx-auto max-w-3xl space-y-5">
      <nav className="text-sm text-muted">
        <Link to="/route" className="text-accent">
          新手路線
        </Link>
        <span className="mx-1.5">/</span>第 {d.day} 天
      </nav>
      <header>
        <div className="text-xs font-medium text-accent">
          第 {d.day}／{ROUTE_DAYS.length} 天 · 今天只學一件事{already && ' · 已完成'}
        </div>
        <h1 className="mt-1 text-2xl font-bold text-fg">{d.title}</h1>
        {d.sub && <p className="text-sm text-muted">{d.sub}</p>}
        <p className="mt-2 leading-relaxed text-fg">{d.summary}</p>
      </header>

      <div className="rounded-xl border border-accent/40 bg-accent/10 px-4 py-3">
        <div className="text-xs font-semibold text-accent">先記住這一句</div>
        <p className="mt-1 leading-relaxed text-fg">{d.keyPoint}</p>
      </div>

      {d.sections.map((s) => (
        <section key={s.heading} className="space-y-1">
          <h2 className="text-base font-semibold text-fg">{s.heading}</h2>
          <p className="leading-relaxed text-fg">{s.text}</p>
        </section>
      ))}

      <section>
        <h2 className="text-base font-semibold text-fg">接著去哪看？</h2>
        <p className="mt-0.5 text-sm text-muted">完整原理、真實資料的圖和回測在指標百科；想在圖上對照，就到圖表頁。看完再回來做小測驗。</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {d.links.map((l) => (
            <Link key={l.to} to={l.to} className="inline-flex min-h-10 items-center rounded-lg border border-line px-3 text-sm text-accent hover:border-accent">
              {l.label} →
            </Link>
          ))}
        </div>
      </section>

      <div className="rounded-xl border border-line bg-surface-2 px-4 py-3">
        <div className="text-xs font-semibold text-muted">今天想避免的誤會</div>
        <p className="mt-1 text-sm leading-relaxed text-fg">{d.avoid}</p>
      </div>

      <Card>
        <h2 className="text-base font-semibold text-fg">
          今天的小測驗 <span className="ml-1 text-sm font-normal text-muted">{d.quiz.length} 題</span>
        </h2>
        <p className="mt-0.5 text-sm text-muted">
          {already ? '這一天已經完成了，可以再做一次複習。' : `全部答對才能把第 ${d.day} 天打成完成。答錯了會看到說明，可以改選再交一次。`}這是自測，不是考試。
        </p>
        <ol className="mt-4 space-y-5">
          {d.quiz.map((q, i) => {
            const picked = picks[i];
            const show = submitted && picked != null;
            const right = picked === q.answer;
            return (
              <li key={q.q}>
                <fieldset>
                  <legend className="text-sm font-medium text-fg">
                    {i + 1}. {q.q}
                  </legend>
                  <div className="mt-2 space-y-2">
                    {q.options.map((op) => {
                      const sel = picked === op.key;
                      const state = show && sel ? (right ? 'border-accent bg-accent/15 font-medium' : 'border-hot bg-hot/10') : sel ? 'border-accent bg-accent/10' : 'border-line bg-surface hover:border-accent/60';
                      return (
                        <label key={op.key} className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 text-sm text-fg ${state}`}>
                          <input
                            type="radio"
                            name={`q${d.day}-${i}`}
                            value={op.key}
                            checked={sel}
                            onChange={() => pick(i, op.key)}
                            className="h-4 w-4 shrink-0 accent-[var(--color-accent)]"
                          />
                          {op.text}
                        </label>
                      );
                    })}
                  </div>
                  {show && (
                    <p className="mt-2 text-sm leading-relaxed text-fg">
                      <span className={`font-semibold ${right ? 'text-accent' : 'text-hot'}`}>{right ? '✓ 答對了。' : '✗ 再想想。'}</span>
                      {q.explain}
                    </p>
                  )}
                  {submitted && picked == null && <p className="mt-2 text-sm text-hot">這題還沒選。</p>}
                </fieldset>
              </li>
            );
          })}
        </ol>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
          {prev ? (
            <Link to={`/route/${prev.day}`} className="inline-flex min-h-10 items-center text-sm font-medium text-accent">
              ← 上一天：{prev.short}
            </Link>
          ) : (
            <Link to="/route" className="inline-flex min-h-10 items-center text-sm font-medium text-accent">
              ← 全部路線
            </Link>
          )}
          <button type="button" onClick={submit} className="inline-flex min-h-10 items-center rounded-lg bg-accent px-4 text-sm font-semibold text-accent-contrast">
            交卷並完成今天
          </button>
        </div>
        {submitted && (
          <div className={`mt-3 rounded-lg px-3 py-2 text-sm ${grade.passed ? 'bg-accent/10' : 'bg-hot/10'}`} role="status">
            {grade.passed ? (
              <>
                <span className="font-semibold text-fg">全部答對，第 {d.day} 天完成！</span>
                {next ? (
                  <Link to={`/route/${next.day}`} className="ml-2 font-medium text-accent">
                    下一天：{next.title} →
                  </Link>
                ) : (
                  <Link to="/route" className="ml-2 font-medium text-accent">
                    10 天都完成了，回路線頁 →
                  </Link>
                )}
              </>
            ) : (
              <span className="text-fg">
                答對 {grade.correct}／{grade.total} 題{grade.unanswered ? `，還有 ${grade.unanswered} 題沒選` : ''}。看一下說明，改選之後再交一次。
              </span>
            )}
          </div>
        )}
      </Card>
    </article>
  );
}
