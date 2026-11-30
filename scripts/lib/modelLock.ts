import { createHash } from 'node:crypto';
import { snapshotText } from '../../src/analysts/model/fingerprint.ts';
import type { ModelSnapshot } from '../../src/analysts/model/types.ts';

/** 快照的指紋（SHA-256）。新增快照後，把指紋加進 scripts/lib/model-snapshots.lock.json；舊的快照一改，測試就會失敗 */
export function snapshotHash(s: ModelSnapshot): string {
  return createHash('sha256').update(snapshotText(s)).digest('hex');
}
