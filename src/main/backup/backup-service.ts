import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import type {
  BackupCheck,
  BackupInfo,
  DatabaseInfo,
  IntegrityReport,
  RestoreStarted,
} from '../../shared/backup';
import type { Db } from '../db/database';
import { AppError } from '../errors';
import { countRows, inspectBackup } from './inspect';
import { PENDING_RESTORE_FILE } from './pending-restore';

interface Options {
  db: Db;
  userDataDir: string;
  schemaVersion: number;
  appVersion: string;
  now?: () => Date;
}

const BACKUP_PATTERN = /^ascend-(backup|before-restore)-\d{8}-\d{6}(-\d+)?\.db$/;

const pad = (value: number) => String(value).padStart(2, '0');

/** A local timestamp that sorts correctly and is safe in a file name. */
function stamp(date: Date) {
  return (
    `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-` +
    `${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`
  );
}

/**
 * Backups, restores and health checks for the live database. Restoring never edits the open
 * database: it stages a validated copy that replaces the file at the next start.
 */
export class BackupService {
  private readonly now: () => Date;
  readonly folder: string;

  constructor(private readonly options: Options) {
    this.now = options.now ?? (() => new Date());
    this.folder = join(options.userDataDir, 'backups');
  }

  /** Writes a consistent copy with SQLite's own VACUUM INTO, which is safe while ASCEND runs. */
  private writeCopy(destination: string) {
    rmSync(destination, { force: true });
    this.options.db.prepare('VACUUM INTO ?').run(destination);
  }

  private uniquePath(kind: 'backup' | 'before-restore') {
    mkdirSync(this.folder, { recursive: true });
    const base = `ascend-${kind}-${stamp(this.now())}`;
    let path = join(this.folder, `${base}.db`);
    for (let n = 2; existsSync(path); n++) path = join(this.folder, `${base}-${n}.db`);
    return path;
  }

  private describe(path: string): BackupInfo {
    const stats = statSync(path);
    const name = path.split(/[\\/]/).pop() ?? path;
    return {
      path,
      name,
      createdAt: stats.mtime.toISOString(),
      sizeBytes: stats.size,
      kind: name.startsWith('ascend-before-restore-') ? 'before-restore' : 'manual',
    };
  }

  /** Makes a backup in the backup folder and proves it can be opened before reporting success. */
  create(kind: 'backup' | 'before-restore' = 'backup'): BackupInfo {
    const path = this.uniquePath(kind);
    try {
      this.writeCopy(path);
      const check = inspectBackup(path, this.options.schemaVersion);
      if (!check.valid) throw new Error(check.problems.join(' '));
    } catch (error) {
      rmSync(path, { force: true });
      throw new AppError(
        'CONFLICT',
        `The backup could not be created: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
    return this.describe(path);
  }

  /** A copy saved where the person chose, for example a USB drive. */
  saveCopyTo(destination: string): { path: string } {
    const temporary = `${destination}.part`;
    try {
      this.writeCopy(temporary);
      const check = inspectBackup(temporary, this.options.schemaVersion);
      if (!check.valid) throw new Error(check.problems.join(' '));
      rmSync(destination, { force: true });
      renameSync(temporary, destination);
    } catch (error) {
      rmSync(temporary, { force: true });
      throw new AppError(
        'CONFLICT',
        `The copy could not be saved: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
    return { path: destination };
  }

  list(): BackupInfo[] {
    if (!existsSync(this.folder)) return [];
    return readdirSync(this.folder)
      .filter((file) => BACKUP_PATTERN.test(file))
      .map((file) => this.describe(join(this.folder, file)))
      .sort((a, b) => b.name.localeCompare(a.name));
  }

  inspect(path: string): BackupCheck {
    return inspectBackup(path, this.options.schemaVersion);
  }

  delete(path: string) {
    if (!this.isInFolder(path) || !existsSync(path)) {
      throw new AppError('NOT_FOUND', 'That backup is not in the backup folder.');
    }
    rmSync(path, { force: true });
  }

  isInFolder(path: string): boolean {
    const name = path.split(/[\\/]/).pop() ?? '';
    return join(this.folder, name) === path && BACKUP_PATTERN.test(name);
  }

  /** Runs SQLite's full integrity and foreign key checks on the live database. */
  checkIntegrity(): IntegrityReport {
    const problems: string[] = [];
    const rows = this.options.db.pragma('integrity_check') as { integrity_check: string }[];
    for (const row of rows) {
      if (row.integrity_check !== 'ok') problems.push(row.integrity_check);
    }
    const broken = this.options.db.pragma('foreign_key_check') as { table: string }[];
    if (broken.length > 0) {
      const tables = [...new Set(broken.map((row) => row.table))].join(', ');
      problems.push(`${broken.length} row(s) point at records that no longer exist (${tables}).`);
    }
    return {
      ok: problems.length === 0,
      problems: problems.slice(0, 10),
      checkedAt: this.now().toISOString(),
    };
  }

  info(databasePath: string): DatabaseInfo {
    return {
      path: databasePath,
      sizeBytes: existsSync(databasePath) ? statSync(databasePath).size : 0,
      schemaVersion: this.options.schemaVersion,
      appVersion: this.options.appVersion,
      backupFolder: this.folder,
      counts: countRows(this.options.db),
      generatedAt: this.now().toISOString(),
    };
  }

  /** Writes the database information as a readable JSON file. */
  exportInfo(databasePath: string, destination: string): { path: string } {
    writeFileSync(destination, `${JSON.stringify(this.info(databasePath), null, 2)}\n`, 'utf8');
    return { path: destination };
  }

  /**
   * Validates the file, saves a safety copy of the current data, then stages the file so it
   * replaces the database the next time ASCEND starts. Nothing live is changed here.
   */
  stageRestore(path: string): RestoreStarted {
    const check = this.inspect(path);
    if (!check.valid) {
      throw new AppError('CONFLICT', `This backup cannot be restored. ${check.problems.join(' ')}`);
    }
    const safetyBackup = this.create('before-restore');
    const pending = join(this.options.userDataDir, PENDING_RESTORE_FILE);
    const partial = `${pending}.part`;
    try {
      copyFileSync(path, partial);
      renameSync(partial, pending);
    } catch (error) {
      rmSync(partial, { force: true });
      throw new AppError(
        'CONFLICT',
        `The restore could not be prepared. Your data was not changed. ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
    return { safetyBackup };
  }
}
