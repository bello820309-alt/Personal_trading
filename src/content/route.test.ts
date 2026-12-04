import { describe, expect, it } from 'vitest';
import { getIndicator } from '../indicators/registry';
import { BASICS } from './basics';
import { gradeQuiz, nextRouteDay, parseRouteProgress, ROUTE_DAYS } from './route';

describe('10 天新手路線', () => {
  it('剛好 10 天，ADX 自己一天，每天都有重點、連結和小測驗', () => {
    expect(ROUTE_DAYS.map((d) => d.day)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(ROUTE_DAYS.find((d) => d.short === 'ADX')?.day).toBe(5);
    for (const d of ROUTE_DAYS) {
      expect(d.summary.length).toBeGreaterThan(10);
      expect(d.keyPoint.length).toBeGreaterThan(10);
      expect(d.links.length).toBeGreaterThan(0);
      expect(d.quiz.length).toBeGreaterThanOrEqual(3);
      for (const q of d.quiz) {
        expect(q.options.map((x) => x.key), q.q).toContain(q.answer);
        expect(q.explain.length).toBeGreaterThan(5);
      }
    }
  });

  it('不用沒驗證過的「常常／通常會／容易」說法，也不寫買賣建議', () => {
    const text = JSON.stringify(ROUTE_DAYS.map(({ quiz, ...rest }) => ({ ...rest, quiz: quiz.map((q) => ({ ...q, options: q.options.filter((o) => o.key === q.answer) })) })));
    for (const w of ['常常', '通常會', '容易', '建議買', '建議賣']) expect(text, w).not.toContain(w);
  });

  it('連結都指到存在的頁面', () => {
    const basics = new Set(BASICS.map((b) => b.id));
    const pages = ['/', '/chart', '/backtest', '/backtest/rank', '/backtest/dca', '/backtest/events', '/forecast', '/analysts', '/lab'];
    for (const l of ROUTE_DAYS.flatMap((d) => d.links)) {
      const path = l.to.split('?')[0]!;
      if (path.startsWith('/basics/')) expect(basics.has(path.slice(8)), l.to).toBe(true);
      else if (path.startsWith('/learn/')) expect(getIndicator(path.slice(7)), l.to).toBeTruthy();
      else if (path.startsWith('/chart/')) expect(['0050', 'VOO', 'BTC']).toContain(path.slice(7));
      else expect(pages, l.to).toContain(path);
    }
  });

  it('「第一次使用」介紹到導覽列的每個地方', () => {
    const text = JSON.stringify(BASICS.find((b) => b.id === 'getting-started'));
    for (const name of ['總覽', '新手路線', '圖表', '指標百科', '回測', '走勢預測', '分析師追蹤', 'AI 實驗', '設定與關於', '動態定投', '學習區', '研究區', '更多']) expect(text).toContain(name);
  });

  it('進度：讀取時略過壞掉的資料；舊版（只有陣列）不搬過來', () => {
    expect(parseRouteProgress(null)).toEqual({ done: [], hidden: false });
    expect(parseRouteProgress('不是 JSON')).toEqual({ done: [], hidden: false });
    expect(parseRouteProgress('[1, 2, 3]')).toEqual({ done: [], hidden: false });
    expect(parseRouteProgress('{"done":[3,1,99,"2",1],"hidden":true}')).toEqual({ done: [1, 3], hidden: true });
    expect(nextRouteDay([1, 3])).toBe(2);
    expect(nextRouteDay(ROUTE_DAYS.map((d) => d.day))).toBeNull();
  });

  it('小測驗：每題都選對才算完成', () => {
    const d = ROUTE_DAYS[0]!;
    const all = Object.fromEntries(d.quiz.map((q, i) => [i, q.answer]));
    expect(gradeQuiz(d, all).passed).toBe(true);
    expect(gradeQuiz(d, { ...all, 0: d.quiz[0]!.options.find((o) => o.key !== d.quiz[0]!.answer)!.key })).toMatchObject({ passed: false, correct: d.quiz.length - 1 });
    expect(gradeQuiz(d, { 0: d.quiz[0]!.answer })).toMatchObject({ passed: false, unanswered: d.quiz.length - 1 });
  });
});
