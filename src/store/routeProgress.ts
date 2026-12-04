import { useSyncExternalStore } from 'react';
import { EMPTY_PROGRESS, OLD_ROUTE_STORAGE_KEY, parseRouteProgress, ROUTE_STORAGE_KEY, type RouteProgress } from '../content/route';

/*
 * 新手路線的進度：存在這台裝置的瀏覽器裡（localStorage）。
 * 總覽的路線卡、左邊導覽的「2／10」、路線頁都讀同一份，改了會一起更新。
 * 舊版 7 天路線（打勾就算完成）的進度直接清掉：內容和「答完小測驗才算完成」的規則都換了，不搬過來。
 */

const EVENT = 'beginner-route-change';
let cache: { raw: string | null; value: RouteProgress } | null = null;

function readRaw(): string | null {
  try {
    if (localStorage.getItem(OLD_ROUTE_STORAGE_KEY) !== null) localStorage.removeItem(OLD_ROUTE_STORAGE_KEY);
    return localStorage.getItem(ROUTE_STORAGE_KEY);
  } catch {
    return null;
  }
}

function snapshot(): RouteProgress {
  const raw = readRaw();
  if (!cache || cache.raw !== raw) cache = { raw, value: parseRouteProgress(raw) };
  return cache.value;
}

// 私密瀏覽或關掉儲存時存不了：記在記憶體裡，這次打開的期間照常可以用
let memory: RouteProgress | null = null;

function write(next: RouteProgress) {
  const raw = JSON.stringify(next);
  try {
    localStorage.setItem(ROUTE_STORAGE_KEY, raw);
    memory = null;
  } catch {
    memory = next;
  }
  cache = { raw, value: next };
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(cb: () => void) {
  const onStorage = (e: StorageEvent) => {
    if (e.key === ROUTE_STORAGE_KEY) cb();
  };
  window.addEventListener(EVENT, cb);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener('storage', onStorage);
  };
}

export function useRouteProgress() {
  const stored = useSyncExternalStore(subscribe, snapshot, () => EMPTY_PROGRESS);
  const progress = memory ?? stored;
  return {
    progress,
    complete(day: number) {
      if (progress.done.includes(day)) return;
      write({ ...progress, done: [...progress.done, day].sort((a, b) => a - b) });
    },
    setHidden(hidden: boolean) {
      write({ ...progress, hidden });
    },
    reset() {
      write({ ...EMPTY_PROGRESS, hidden: progress.hidden });
    },
  };
}
