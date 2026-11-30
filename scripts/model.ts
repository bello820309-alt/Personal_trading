/*
 * Benjamin Cowen 方法模型的報表：npm run -s model [-- --checks] [-- --lock]
 *   預設：最新快照的預測狀態、每次更新的對照表、方法庫命中率表
 *   --checks：列出每條規則的歷史驗證細節
 *   --lock：印出每份快照的指紋（新增快照後，把新的那一行加進 scripts/lib/model-snapshots.lock.json）
 *   --scan <逐字稿檔案>：列出這支影片的關鍵字比中哪些規則
 */
import { readFileSync } from 'node:fs';
import { runChecks } from '../src/analysts/model/checks.ts';
import { evaluateModel, ruleStats, STATUS_WORD, updateRows } from '../src/analysts/model/evaluate.ts';
import { CONFIDENCE_LABELS, RULE_STATUS_LABELS, type ModelFile, type RuleStatus } from '../src/analysts/model/types.ts';
import { eventsFor } from '../src/data/events.ts';
import { snapshotHash } from './lib/modelLock.ts';

const model = JSON.parse(readFileSync('public/analysts/benjamin-cowen-model.json', 'utf8')) as ModelFile;
const args = process.argv.slice(2);

// --scan <逐字稿檔案>：列出這支影片的關鍵字比中哪些規則（新影片整理時參考，還是要讀過才寫「讀過」的出處）
const scanAt = args.indexOf('--scan');
if (scanAt >= 0) {
  const file = args[scanAt + 1];
  if (!file) throw new Error('用法：npm run -s model -- --scan <逐字稿檔案>');
  const text = readFileSync(file, 'utf8');
  for (const r of model.rules) {
    const hits = (r.keywords ?? []).flatMap((k) => text.match(new RegExp(k, 'gi')) ?? []);
    if (hits.length) console.log(`- ${r.id}（${r.name}，${RULE_STATUS_LABELS[r.status]}）：${hits.length} 次，例如「${hits[0]}」`);
  }
  process.exit(0);
}

if (args.includes('--lock')) {
  for (const s of model.snapshots) console.log(`"${s.id}": "${snapshotHash(s)}"`);
  process.exit(0);
}

const load = (s: string) => {
  const b = JSON.parse(readFileSync(`public/data/${s}.json`, 'utf8')).bars;
  return b.t.map((t: string, i: number) => ({ time: t, open: b.o[i], high: b.h[i], low: b.l[i], close: b.c[i], volume: b.v[i] }));
};
const candles = { BTC: load('BTC'), VOO: load('VOO'), '0050': load('0050') };
const extra = JSON.parse(readFileSync('public/data/BTC_extra.json', 'utf8'));
const fomc = eventsFor('BTC')
  .filter((e) => e.rate)
  .map((e) => ({ date: e.date, change: e.rate!.change }));
const checks = runChecks({ btc: candles.BTC, voo: candles.VOO, mvrv: extra.series.mvrv, fomc });
const results = evaluateModel(model, candles);

if (args.includes('--checks')) {
  for (const c of Object.values(checks)) {
    console.log(`\n## ${c.title}（${c.hits}/${c.total}）`);
    for (const k of c.cases) console.log(`  ${k.ok === null ? '—' : k.ok ? '✓' : '✗'} ${k.label}：${k.detail}`);
    if (c.now) console.log(`  ▸ ${c.now}`);
  }
  process.exit(0);
}

const latest = model.snapshots[model.snapshots.length - 1]!;
console.log(`【Benjamin Cowen 方法模型】方法庫 ${model.rules.length} 條（使用中 ${model.rules.filter((r) => r.status === 'active').length}、待驗證 ${model.rules.filter((r) => r.status === 'unverified').length}、已被取代 ${model.rules.filter((r) => r.status === 'superseded').length}）；快照 ${model.snapshots.length} 份，最新 ${latest.id}（${latest.createdAt.slice(0, 10)}）`);
console.log(`\n■ 快照 ${latest.id} 的預測（實際走勢，用收盤資料判斷）`);
for (const r of results.filter((x) => x.snapshot === latest.id)) {
  console.log(`- [${STATUS_WORD[r.status]}] ${r.prediction.text}（信心${CONFIDENCE_LABELS[r.prediction.confidence]}）\n  ${r.detail}`);
}
const rows = updateRows(model, results);
console.log('\n■ 每次更新的對照表（上次預測｜新影片觀點｜實際走勢｜一致與否｜歧異類型｜修正內容）');
if (!rows.length) console.log('（還沒有新影片可以對照）');
for (const r of rows) console.log(`- ${r.date} ${r.videoId}｜${r.prediction}｜${r.hisView}｜${r.market}｜${r.agreement}｜${r.divergence}｜${r.fix}`);
console.log('\n■ 方法庫命中率（歷史驗證｜我們用它推的預測：對／錯／等待｜之後的影片又用了幾次）');
const stats = ruleStats(model, checks, results, (s) => RULE_STATUS_LABELS[s as RuleStatus]);
stats.sort((a, b) => (b.historyRate ?? -1) - (a.historyRate ?? -1) || b.occurrences - a.occurrences);
for (const s of stats) {
  console.log(`- ${s.name}［${s.status}，${s.occurrences} 支］歷史 ${s.history}｜預測 ${s.forward.hit}／${s.forward.miss}／${s.forward.pending}｜再用 ${s.reused} 次`);
}
