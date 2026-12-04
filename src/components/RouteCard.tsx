import { nextRouteDay, ROUTE_DAYS } from '../content/route';
import { Link } from '../router';
import { useRouteProgress } from '../store/routeProgress';

/** 10 個小圓點：完成的打勾、下一天亮起來，點了就到那一天 */
export function RouteSteps({ done, next, size = 'md' }: { done: readonly number[]; next: number | null; size?: 'sm' | 'md' }) {
  return (
    <ol className="flex items-start justify-between gap-0.5 sm:gap-1" aria-label="10 天路線">
      {ROUTE_DAYS.map((d) => {
        const ok = done.includes(d.day);
        const cur = d.day === next;
        return (
          <li key={d.day} className="min-w-0 flex-1">
            <Link
              to={`/route/${d.day}`}
              className="flex flex-col items-center gap-1 text-center"
              aria-label={`第 ${d.day} 天：${d.title}${ok ? '（已完成）' : cur ? '（下一步）' : ''}`}
            >
              <span
                className={`inline-flex items-center justify-center rounded-full border text-xs font-semibold tabular ${size === 'sm' ? 'h-6 w-6' : 'h-7 w-7'} ${
                  ok ? 'border-accent bg-accent/15 text-accent' : cur ? 'border-accent bg-accent text-accent-contrast' : 'border-line bg-surface-2 text-muted'
                }`}
              >
                {ok ? '✓' : d.day}
              </span>
              <span className={`w-full whitespace-nowrap text-[10px] tracking-tight sm:text-[11px] sm:tracking-normal ${cur ? 'font-medium text-accent' : 'text-muted'}`}>{d.short}</span>
            </Link>
          </li>
        );
      })}
    </ol>
  );
}

/**
 * 總覽頂端的新手路線卡：進度、下一步是哪一天、10 個小圓點。
 * 可以隱藏（已經熟悉的人不用每次看到），隱藏後只剩一行小字可以再打開；左邊導覽的「新手路線」一直都在。
 */
export function RouteCard() {
  const { progress, setHidden } = useRouteProgress();
  const { done, hidden } = progress;
  const next = nextRouteDay(done);
  const nextDay = ROUTE_DAYS.find((d) => d.day === next);
  const pct = Math.round((done.length / ROUTE_DAYS.length) * 100);

  if (hidden) {
    return (
      <p className="-mt-2 text-xs text-muted">
        新手路線已隱藏（已完成 {done.length}／{ROUTE_DAYS.length}）。
        <button type="button" onClick={() => setHidden(false)} className="ml-1 inline-flex min-h-8 items-center text-accent">
          再顯示
        </button>
        <Link to="/route" className="ml-3 inline-flex min-h-8 items-center text-accent">
          看全部路線
        </Link>
      </p>
    );
  }

  return (
    <section className="rounded-xl border border-accent/40 bg-surface px-4 py-4 md:px-5" aria-label="新手路線">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-base font-semibold text-fg">
          <Link to="/route" className="hover:text-accent">
            新手路線
          </Link>
        </h2>
        <span className="text-sm text-muted tabular">
          已完成 {done.length}／{ROUTE_DAYS.length}
        </span>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="路線進度">
        <div className="h-full rounded-full bg-accent" style={{ width: `${pct}%` }} />
      </div>
      {nextDay ? (
        <div className="mt-3">
          <div className="text-xs font-medium text-accent">下一步 · 第 {nextDay.day} 天</div>
          <h3 className="mt-0.5 text-lg font-semibold text-fg">{nextDay.title}</h3>
          <p className="mt-1 text-sm leading-relaxed text-muted">{nextDay.summary}</p>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
            <Link to={`/route/${nextDay.day}`} className="inline-flex min-h-10 items-center rounded-lg bg-accent px-4 text-sm font-semibold text-accent-contrast">
              {done.length === 0 ? '從第 1 天開始' : `繼續第 ${nextDay.day} 天`} →
            </Link>
            <Link to="/route" className="inline-flex min-h-10 items-center text-sm font-medium text-accent">
              看全部路線
            </Link>
          </div>
        </div>
      ) : (
        <div className="mt-3">
          <h3 className="text-lg font-semibold text-fg">10 天都完成了！</h3>
          <p className="mt-1 text-sm leading-relaxed text-muted">每一天的內容和小測驗都還在，隨時可以回去複習。不想再看到這張卡，可以按右下角隱藏。</p>
        </div>
      )}
      <div className="mt-4">
        <RouteSteps done={done} next={next} />
      </div>
      <div className="mt-2 flex justify-end">
        <button type="button" onClick={() => setHidden(true)} className="inline-flex min-h-9 items-center text-xs text-muted hover:text-fg">
          {next === null ? '隱藏這張卡' : '已經熟悉了，先隱藏'}
        </button>
      </div>
    </section>
  );
}
