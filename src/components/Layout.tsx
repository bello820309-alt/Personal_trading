import { useEffect, useState, type ComponentType, type ReactNode, type SVGProps } from 'react';
import { ROUTE_DAYS } from '../content/route';
import { Link, useLocation } from '../router';
import { useRouteProgress } from '../store/routeProgress';
import { Sheet } from './ui';
import {
  AnalystIcon,
  BookIcon,
  ChartIcon,
  ChevronRightIcon,
  FlaskIcon,
  ForecastIcon,
  GearIcon,
  HomeIcon,
  LabIcon,
  LogoMark,
  MoreIcon,
  ReadingIcon,
  RouteIcon,
} from './icons';

interface NavItem {
  to: string;
  label: string;
  short: string;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  match: (path: string) => boolean;
}

const HOME: NavItem = { to: '/', label: '總覽', short: '總覽', icon: HomeIcon, match: (p) => p === '/' };
const ROUTE: NavItem = { to: '/route', label: '新手路線', short: '路線', icon: RouteIcon, match: (p) => p.startsWith('/route') };
const CHART: NavItem = { to: '/chart', label: '圖表', short: '圖表', icon: ChartIcon, match: (p) => p.startsWith('/chart') };
const LEARN: NavItem = {
  to: '/learn',
  label: '指標百科',
  short: '百科',
  icon: BookIcon,
  match: (p) => p.startsWith('/learn') || p.startsWith('/basics') || p.startsWith('/glossary'),
};
const BACKTEST: NavItem = { to: '/backtest/rank', label: '回測', short: '回測', icon: FlaskIcon, match: (p) => p.startsWith('/backtest') };
const SETTINGS: NavItem = { to: '/settings', label: '設定與關於', short: '設定', icon: GearIcon, match: (p) => p.startsWith('/settings') };

/** 學習區：新手每天會用到的 */
const LEARN_NAV: NavItem[] = [HOME, ROUTE, CHART, LEARN, BACKTEST];
/** 研究區：進階、參考用的，預設收合 */
const RESEARCH_NAV: NavItem[] = [
  { to: '/reading', label: '比特幣綜合判讀', short: '判讀', icon: ReadingIcon, match: (p) => p.startsWith('/reading') },
  { to: '/forecast', label: '走勢預測', short: '預測', icon: ForecastIcon, match: (p) => p.startsWith('/forecast') },
  { to: '/lab', label: 'AI 實驗', short: '實驗', icon: LabIcon, match: (p) => p.startsWith('/lab') },
  { to: '/analysts', label: '分析師追蹤', short: '分析師', icon: AnalystIcon, match: (p) => p.startsWith('/analysts') },
];
/** 手機下方的 5 格：總覽、路線、圖表、百科、更多（其他都在「更多」裡） */
const MOBILE_NAV: NavItem[] = [HOME, ROUTE, CHART, LEARN];
const MORE_NAV: NavItem[] = [BACKTEST, ...RESEARCH_NAV, SETTINGS];

function RouteBadge() {
  const { progress } = useRouteProgress();
  return (
    <span className="ml-auto rounded-full bg-accent/15 px-2 py-0.5 text-[11px] font-medium text-accent tabular">
      {progress.done.length}／{ROUTE_DAYS.length}
    </span>
  );
}

function SideLink({ item, path }: { item: NavItem; path: string }) {
  const active = item.match(path);
  const Icon = item.icon;
  return (
    <Link
      to={item.to}
      aria-current={active ? 'page' : undefined}
      className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors ${
        active ? 'bg-accent/15 font-medium text-accent' : 'text-muted hover:bg-surface-2 hover:text-fg'
      }`}
    >
      <Icon />
      {item.label}
      {item === ROUTE && <RouteBadge />}
    </Link>
  );
}

function Brand() {
  return (
    <Link to="/" className="flex items-center gap-2.5 font-semibold tracking-wide text-fg">
      <LogoMark />
      <span>技術分析學堂</span>
    </Link>
  );
}

export function Disclaimer() {
  return (
    <p className="mt-10 border-t border-line pt-4 text-xs leading-relaxed text-muted">
      本工具僅供學習技術分析之用，所有訊號與回測結果都不構成投資建議；過去的績效不代表未來。行情資料來自 Yahoo
      Finance，可能有延遲或錯誤。
    </p>
  );
}

export function Layout({ children }: { children: ReactNode }) {
  const { path } = useLocation();
  const inResearch = RESEARCH_NAV.some((x) => x.match(path));
  const [researchOpen, setResearchOpen] = useState(inResearch);
  const [moreOpen, setMoreOpen] = useState(false);
  // 從別的地方連進研究區的頁面時，自動展開；換頁時關掉「更多」
  useEffect(() => {
    if (inResearch) setResearchOpen(true);
    setMoreOpen(false);
  }, [path, inResearch]);
  const moreActive = MORE_NAV.some((x) => x.match(path));
  return (
    <div className="min-h-dvh">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-56 flex-col overflow-y-auto border-r border-line bg-surface px-3 py-5 md:flex">
        <div className="px-2">
          <Brand />
        </div>
        <nav className="mt-6" aria-label="主選單">
          <div className="px-3 pb-1.5 text-xs font-semibold text-muted">學習區</div>
          <div className="space-y-1">
            {LEARN_NAV.map((item) => (
              <SideLink key={item.to} item={item} path={path} />
            ))}
          </div>
          <div className="mt-4 border-t border-line pt-3">
            <button
              type="button"
              onClick={() => setResearchOpen((v) => !v)}
              aria-expanded={researchOpen}
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left hover:bg-surface-2"
            >
              <span className="min-w-0 flex-1">
                <span className="block text-xs font-semibold text-fg">研究區</span>
                {!researchOpen && <span className="block truncate text-[11px] text-muted">走勢預測、AI 實驗、分析師追蹤</span>}
              </span>
              <ChevronRightIcon className={`h-4 w-4 shrink-0 text-muted transition-transform ${researchOpen ? 'rotate-90' : ''}`} />
            </button>
            {researchOpen && (
              <div className="mt-1 space-y-1">
                {RESEARCH_NAV.map((item) => (
                  <SideLink key={item.to} item={item} path={path} />
                ))}
              </div>
            )}
          </div>
        </nav>
        <div className="mt-auto pt-6">
          <SideLink item={SETTINGS} path={path} />
          <p className="mt-2 px-3 text-xs leading-relaxed text-muted">
            0050 · VOO · 比特幣
            <br />
            比特幣每分鐘更新
          </p>
        </div>
      </aside>

      <div className="md:pl-56">
        <header className="sticky top-0 z-30 flex h-12 items-center border-b border-line bg-bg/90 px-4 backdrop-blur md:hidden">
          <Brand />
        </header>
        <main className="mx-auto w-full max-w-6xl px-4 pt-4 pb-28 md:px-8 md:pt-8 md:pb-12">
          {children}
          <Disclaimer />
        </main>
      </div>

      <nav className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 backdrop-blur md:hidden" aria-label="主選單">
        <div className="grid grid-cols-5">
          {MOBILE_NAV.map((item) => {
            const active = item.match(path);
            const Icon = item.icon;
            return (
              <Link
                key={item.to}
                to={item.to}
                aria-current={active ? 'page' : undefined}
                className={`flex flex-col items-center gap-0.5 py-2 text-[11px] ${active ? 'text-accent' : 'text-muted'}`}
              >
                <Icon />
                {item.short}
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            aria-haspopup="dialog"
            className={`flex flex-col items-center gap-0.5 py-2 text-[11px] ${moreActive ? 'text-accent' : 'text-muted'}`}
          >
            <MoreIcon />
            更多
          </button>
        </div>
      </nav>
      <Sheet open={moreOpen} onClose={() => setMoreOpen(false)} title="更多">
        <div className="space-y-1">
          <SideLink item={BACKTEST} path={path} />
        </div>
        <div className="mt-3 border-t border-line pt-3">
          <div className="px-3 pb-1.5 text-xs font-semibold text-muted">研究區</div>
          <div className="space-y-1">
            {RESEARCH_NAV.map((item) => (
              <SideLink key={item.to} item={item} path={path} />
            ))}
          </div>
        </div>
        <div className="mt-3 border-t border-line pt-3">
          <SideLink item={SETTINGS} path={path} />
        </div>
      </Sheet>
    </div>
  );
}
