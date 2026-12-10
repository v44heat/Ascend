import { copyFileSync, existsSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { inspectBackup } from './inspect';

export const PENDING_RESTORE_FILE = 'restore-pending.db';

export interface PendingRestoreResult {
  applied: boolean;
  /** Set when a restore was waiting but could not be applied. The current data is untouched. */
  problem?: string;
}

/**
 * Applies a restore that was staged before the last shutdown. It runs before the database is
 * opened, so the live file is never replaced while ASCEND is using it. The current file is kept
 * as `ascend.db.replaced` until the next restore, in addition to the safety backup made earlier.
 */
export function applyPendingRestore(
  userDataDir: string,
  schemaVersion: number,
): PendingRestoreResult {
  const pending = join(userDataDir, PENDING_RESTORE_FILE);
  if (!existsSync(pending)) return { applied: false };
  const live = join(userDataDir, 'ascend.db');
  try {
    const check = inspectBackup(pending, schemaVersion);
    if (!check.valid) {
      rmSync(pending, { force: true });
      return { applied: false, problem: check.problems.join(' ') };
    }
    const replaced = `${live}.replaced`;
    rmSync(replaced, { force: true });
    if (existsSync(live)) copyFileSync(live, replaced);
    // The write-ahead log belongs to the old file and would corrupt the restored one.
    rmSync(`${live}-wal`, { force: true });
    rmSync(`${live}-shm`, { force: true });
    renameSync(pending, live);
    return { applied: true };
  } catch (error) {
    return {
      applied: false,
      problem: `The restore could not be completed. Your data was not changed. ${
        error instanceof Error ? error.message : String(error)
      }`,
    };
  }
}
