import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { dirname } from 'node:path';
import Database from 'better-sqlite3';
import { MIGRATIONS } from './migrations';

export type Db = Database.Database;

export class DatabaseError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'DatabaseError';
  }
}

/**
 * Opens the database, verifies it and brings its schema up to date.
 * A database that fails verification is left untouched for recovery.
 */
export function openDatabase(path: string, migrations: readonly string[] = MIGRATIONS): Db {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const existed = path !== ':memory:' && existsSync(path);
  let db: Db | undefined;
  try {
    db = new Database(path);
    if (existed) verifyIntegrity(db);
    db.pragma('journal_mode = WAL');
    // FULL keeps the most recent save even if power is lost immediately afterwards.
    db.pragma('synchronous = FULL');
    db.pragma('foreign_keys = ON');
    migrate(db, path, migrations);
    return db;
  } catch (error) {
    db?.close();
    if (error instanceof DatabaseError) throw error;
    throw new DatabaseError(`The database could not be opened: ${path}`, { cause: error });
  }
}

function verifyIntegrity(db: Db) {
  const result = db.pragma('quick_check', { simple: true });
  if (result !== 'ok') {
    throw new DatabaseError(`The database failed its integrity check: ${String(result)}`);
  }
}

function migrate(db: Db, path: string, migrations: readonly string[]) {
  const current = db.pragma('user_version', { simple: true }) as number;
  if (current > migrations.length) {
    throw new DatabaseError(
      'This data was created by a newer version of ASCEND. Update the application to open it.',
    );
  }
  if (current === migrations.length) return;
  // Upgrading existing data: keep a copy of it as it was.
  if (current > 0 && path !== ':memory:') {
    const copy = `${path}.before-v${migrations.length}`;
    rmSync(copy, { force: true });
    db.prepare('VACUUM INTO ?').run(copy);
  }
  db.transaction(() => {
    for (let version = current; version < migrations.length; version++) {
      db.exec(migrations[version]!);
    }
    db.pragma(`user_version = ${migrations.length}`);
  }).immediate();
}
