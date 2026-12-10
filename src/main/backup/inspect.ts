import { copyFileSync, mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import type { BackupCheck } from '../../shared/backup';

/** Tables every ASCEND database has had since the first version. */
const CORE_TABLES = ['settings', 'categories', 'tasks'];

/** Counts rows in every table. Names come from the database's own schema, never from input. */
export function countRows(db: Database.Database): Record<string, number> {
  const tables = db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")
    .all() as { name: string }[];
  const counts: Record<string, number> = {};
  for (const { name } of tables.sort((a, b) => a.name.localeCompare(b.name))) {
    const row = db.prepare(`SELECT COUNT(*) AS n FROM "${name.replaceAll('"', '""')}"`).get() as {
      n: number;
    };
    counts[name] = row.n;
  }
  return counts;
}

/**
 * Opens a copy of a file and checks that it is a healthy ASCEND database that this version can
 * use. The file itself is never opened for writing, and nothing in it is changed.
 */
export function inspectBackup(path: string, currentSchemaVersion: number): BackupCheck {
  const name = path.split(/[\\/]/).pop() ?? path;
  const result: BackupCheck = {
    path,
    name,
    valid: false,
    problems: [],
    schemaVersion: null,
    sizeBytes: 0,
    createdAt: new Date(0).toISOString(),
    counts: {},
    needsUpgrade: false,
  };
  let stats;
  try {
    stats = statSync(path);
  } catch {
    result.problems.push('The file could not be found or read.');
    return result;
  }
  if (!stats.isFile()) {
    result.problems.push('This is not a file.');
    return result;
  }
  result.sizeBytes = stats.size;
  result.createdAt = stats.mtime.toISOString();

  // Work on a copy so opening the file can never alter it (SQLite may add side files).
  const scratch = mkdtempSync(join(tmpdir(), 'ascend-check-'));
  let db: Database.Database | undefined;
  try {
    const copy = join(scratch, 'candidate.db');
    copyFileSync(path, copy);
    try {
      db = new Database(copy, { readonly: true, fileMustExist: true });
      // Reading the header is enough to learn whether this is a SQLite file at all.
      db.pragma('schema_version');
    } catch {
      result.problems.push('This file is not a database that ASCEND can read.');
      return result;
    }
    const quick = db.pragma('quick_check') as { quick_check: string }[];
    if (quick.length !== 1 || quick[0]?.quick_check !== 'ok') {
      result.problems.push(
        `The file is damaged: ${quick
          .slice(0, 3)
          .map((row) => row.quick_check)
          .join('; ')}`,
      );
      return result;
    }
    const version = db.pragma('user_version', { simple: true }) as number;
    result.schemaVersion = version;
    const tables = new Set(
      (
        db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as {
          name: string;
        }[]
      ).map((row) => row.name),
    );
    const missing = CORE_TABLES.filter((table) => !tables.has(table));
    if (version === 0 || missing.length > 0) {
      result.problems.push('This is a database, but it is not an ASCEND backup.');
      return result;
    }
    if (version > currentSchemaVersion) {
      result.problems.push(
        'This backup was made by a newer version of ASCEND. Update ASCEND to restore it.',
      );
      return result;
    }
    result.counts = countRows(db);
    result.needsUpgrade = version < currentSchemaVersion;
    result.valid = true;
    return result;
  } catch (error) {
    result.problems.push(
      `The file could not be checked: ${error instanceof Error ? error.message : String(error)}`,
    );
    return result;
  } finally {
    db?.close();
    rmSync(scratch, { recursive: true, force: true });
  }
}
