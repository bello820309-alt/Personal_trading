import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { runChecks } from '../../src/analysts/model/checks';
import { evaluateModel } from '../../src/analysts/model/evaluate';
import { MIN_OCCURRENCES, type ModelFile } from '../../src/analysts/model/types';
import { eventsFor } from '../../src/data/events';
import { snapshotHash } from './modelLock';

/* Benjamin Cowen 方法模型（public/analysts/benjamin-cowen-model.json）的檢查：格式、出處、快照不可以改 */

const model = JSON.parse(readFileSync('public/analysts/benjamin-cowen-model.json', 'utf8')) as ModelFile;
const notes = JSON.parse(readFileSync('public/analysts/benjamin-cowen.json', 'utf8')).notes as { videoId: string; published: string }[];
const lock = JSON.parse(readFileSync('scripts/lib/model-snapshots.lock.json', 'utf8')) as Record<string, string>;
const published = new Map(notes.map((n) => [n.videoId, n.published.slice(0, 10)]));
const load = (s: string) => {
  const b = JSON.parse(readFileSync(`public/data/${s}.json`, 'utf8')).bars;
  return b.t.map((t: string, i: number) => ({ time: t, open: b.o[i], high: b.h[i], low: b.l[i], close: b.c[i], volume: b.v[i] }));
};
const btc = load('BTC');
const voo = load('VOO');
const extra = JSON.parse(readFileSync('public/data/BTC_extra.json', 'utf8'));
const fomc = eventsFor('BTC')
  .filter((e) => e.rate)
  .map((e) => ({ date: e.date, change: e.rate!.change }));
const checks = runChecks({ btc, voo, mvrv: extra.series.mvrv, fomc });
const ruleIds = new Set(model.rules.map((r) => r.id));

describe('方法庫', () => {
  it('規則代號不重複；每條都有出處，出處的影片和日期對得上已整理的影片', () => {
    expect(ruleIds.size).toBe(model.rules.length);
    for (const r of model.rules) {
      expect(r.sources.length, r.id).toBeGreaterThan(0);
      for (const s of r.sources) {
        expect(published.has(s.videoId), `${r.id}：${s.videoId}`).toBe(true);
        expect(s.date, `${r.id}：${s.videoId}`).toBe(published.get(s.videoId));
      }
    }
  });

  it(`出現在 ${MIN_OCCURRENCES} 支影片以上才算「使用中」，少於就是「待驗證」；被取代的要寫被誰取代`, () => {
    for (const r of model.rules) {
      if (r.status === 'superseded') {
        expect(r.supersededBy && ruleIds.has(r.supersededBy), r.id).toBe(true);
        continue;
      }
      const n = new Set(r.sources.map((s) => s.videoId)).size;
      expect(r.status, `${r.id}（${n} 支）`).toBe(n >= MIN_OCCURRENCES ? 'active' : 'unverified');
    }
  });

  it('每條規則不是有歷史驗證，就是寫出不能驗證的原因；驗證的代號都存在', () => {
    for (const r of model.rules) {
      expect(!!r.check || !!r.noCheckReason, r.id).toBe(true);
      if (r.check) expect(checks[r.check], r.id).toBeTruthy();
    }
  });
});

describe('推論快照', () => {
  it('寫好之後不可以改：每一份的指紋都要和 model-snapshots.lock.json 一樣（新增快照時把指紋加進去）', () => {
    for (const s of model.snapshots) expect(snapshotHash(s), `${s.id} 被改過了，請改出一份新的版本，不要改舊的`).toBe(lock[s.id]);
    for (const id of Object.keys(lock)) expect(model.snapshots.some((s) => s.id === id), `${id} 被刪掉了`).toBe(true);
  });

  it('版本號照順序；預測用的規則都在方法庫裡，期限在快照之後', () => {
    model.snapshots.forEach((s, i) => {
      expect(s.version).toBe(i + 1);
      expect(s.id).toBe(`v${s.version}`);
      const ids = new Set(s.predictions.map((p) => p.id));
      expect(ids.size).toBe(s.predictions.length);
      for (const p of s.predictions) {
        for (const r of p.rules) expect(ruleIds.has(r), `${s.id}/${p.id}：${r}`).toBe(true);
        const end = p.kind === 'price' ? p.by : p.windowEnd;
        expect(end > s.createdAt.slice(0, 10), `${s.id}/${p.id}`).toBe(true);
      }
    });
  });

  it('每個預測都判斷得出狀態（用本站的收盤資料）', () => {
    const results = evaluateModel(model, { BTC: btc, VOO: voo });
    expect(results.length).toBe(model.snapshots.reduce((n, s) => n + s.predictions.length, 0));
    for (const r of results) expect(['pending', 'hit', 'miss', 'void']).toContain(r.status);
  });
});

describe('新影片對照和修正紀錄', () => {
  it('對照的快照、預測、影片、規則都存在；不一致的要寫歧異類型和修正內容', () => {
    for (const c of model.comparisons) {
      const s = model.snapshots.find((x) => x.id === c.snapshot);
      expect(s, c.id).toBeTruthy();
      expect(published.has(c.videoId), c.id).toBe(true);
      for (const r of c.rulesUsed) expect(ruleIds.has(r), `${c.id}：${r}`).toBe(true);
      for (const it of c.items) {
        expect(s!.predictions.some((p) => p.id === it.predictionId), `${c.id}：${it.predictionId}`).toBe(true);
        if (it.agreement === 'disagree') {
          expect(it.divergence, `${c.id}/${it.predictionId}`).toBeTruthy();
          expect(it.fix, `${c.id}/${it.predictionId}`).toBeTruthy();
        }
      }
    }
  });

  it('修正紀錄照日期排；第一條是建立', () => {
    expect(model.changelog[0]?.type).toBe('init');
    for (let i = 1; i < model.changelog.length; i++) expect(model.changelog[i]!.date >= model.changelog[i - 1]!.date).toBe(true);
  });
});

describe('歷史驗證', () => {
  it('期中選舉年的最低點：2014→2015/1/14、2018/12/15、2022/11/21', () => {
    expect(checks['midterm-q4-low']!.cases.map((c) => c.detail.slice(0, 15))).toEqual(['最低點在 2015/1/14（', '最低點在 2018/12/15', '最低點在 2022/11/21']);
    expect(checks['midterm-q4-low']!.hits).toBe(3);
  });
  it('第一次升息只算 2015/12、2022/03 這兩次已經結束的（2026/9 這次還在進行）', () => {
    expect(checks['first-hike-drop']!.cases.map((c) => c.label)).toEqual(['2015-12', '2022-03']);
  });
});
