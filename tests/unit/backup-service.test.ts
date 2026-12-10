import {
  closeSync,
  existsSync,
  mkdtempSync,
  openSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
  writeSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BackupService } from '../../src/main/backup/backup-service';
import { inspectBackup } from '../../src/main/backup/inspect';
import { applyPendingRestore, PENDING_RESTORE_FILE } from '../../src/main/backup/pending-restore';
import { openDatabase, type Db } from '../../src/main/db/database';
import { MIGRATIONS } from '../../src/main/db/migrations';
import { TaskService } from '../../src/main/services/task-service';
import { taskInput } from '../support';

const VERSION = MIGRATIONS.length;
let dir: string;
let db: Db;
let tasks: TaskService;
let service: BackupService;
let clock: Date;

const open = () => {
  db = openDatabase(join(dir, 'ascend.db'));
  tasks = new TaskService(db);
  service = new BackupService({
    db,
    userDataDir: dir,
    schemaVersion: VERSION,
    appVersion: '0.7.0',
    now: () => clock,
  });
};

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'ascend-backup-'));
  clock = new Date(2026, 5, 1, 9, 30, 15);
  open();
});
afterEach(() => {
  db.close();
  rmSync(dir, { recursive: true, force: true });
});

describe('creating backups', () => {
  it('writes a timestamped, valid copy in the backup folder', () => {
    tasks.create(taskInput({ title: 'Keep me' }));
    const backup = service.create();
    expect(backup.name).toBe('ascend-backup-20260601-093015.db');
    expect(backup.kind).toBe('manual');
    expect(existsSync(backup.path)).toBe(true);
    const check = service.inspect(backup.path);
    expect(check.valid).toBe(true);
    expect(check.counts['tasks']).toBe(1);
    expect(check.schemaVersion).toBe(VERSION);
  });

  it('never overwrites a backup made in the same second', () => {
    const first = service.create();
    const second = service.create();
    expect(second.path).not.toBe(first.path);
    expect(service.list()).toHaveLength(2);
  });

  it('lists newest first and ignores other files', () => {
    service.create();
    clock = new Date(2026, 5, 2, 8, 0, 0);
    service.create();
    writeFileSync(join(service.folder, 'notes.txt'), 'hello');
    expect(service.list().map((backup) => backup.name)).toEqual([
      'ascend-backup-20260602-080000.db',
      'ascend-backup-20260601-093015.db',
    ]);
  });

  it('saves a copy to a chosen place without leaving partial files', () => {
    const target = join(dir, 'usb.db');
    service.saveCopyTo(target);
    expect(service.inspect(target).valid).toBe(true);
    expect(readdirSync(dir).some((file) => file.endsWith('.part'))).toBe(false);
  });

  it('deletes only files inside the backup folder', () => {
    const backup = service.create();
    expect(() => service.delete(join(dir, 'ascend.db'))).toThrow(/not in the backup folder/);
    service.delete(backup.path);
    expect(service.list()).toEqual([]);
  });
});

describe('checking files before restoring', () => {
  it('rejects a file that is not a database', () => {
    const file = join(dir, 'fake.db');
    writeFileSync(file, 'this is not sqlite');
    const check = inspectBackup(file, VERSION);
    expect(check.valid).toBe(false);
    expect(check.problems[0]).toMatch(/not a database/);
  });

  it('rejects a database that is not an ASCEND backup', () => {
    const file = join(dir, 'other.db');
    const other = new Database(file);
    other.exec('CREATE TABLE notes (id INTEGER)');
    other.pragma('user_version = 3');
    other.close();
    const check = inspectBackup(file, VERSION);
    expect(check.valid).toBe(false);
    expect(check.problems[0]).toMatch(/not an ASCEND backup/);
  });

  it('rejects a backup from a newer version', () => {
    const backup = service.create();
    const newer = new Database(backup.path);
    newer.pragma(`user_version = ${VERSION + 1}`);
    newer.close();
    const check = inspectBackup(backup.path, VERSION);
    expect(check.valid).toBe(false);
    expect(check.problems[0]).toMatch(/newer version/);
  });

  it('accepts an older backup and says it will be upgraded', () => {
    const file = join(dir, 'old.db');
    const old = openDatabase(file, MIGRATIONS.slice(0, 3));
    old.close();
    const check = inspectBackup(file, VERSION);
    expect(check.valid).toBe(true);
    expect(check.needsUpgrade).toBe(true);
  });

  it('reports a missing file and does not modify a checked file', () => {
    expect(inspectBackup(join(dir, 'nope.db'), VERSION).valid).toBe(false);
    const backup = service.create();
    const before = readdirSync(service.folder);
    service.inspect(backup.path);
    expect(readdirSync(service.folder)).toEqual(before);
  });

  it('detects damage in the middle of a file', () => {
    tasks.create(taskInput({ title: 'x'.repeat(2000) }));
    const backup = service.create();
    const bytes = Buffer.alloc(4096, 0xff);
    const fd = openSync(backup.path, 'r+');
    writeSync(fd, bytes, 0, bytes.length, 8192);
    closeSync(fd);
    expect(service.inspect(backup.path).valid).toBe(false);
  });
});

describe('restoring', () => {
  it('stages a restore after saving a safety backup, and changes nothing live', () => {
    tasks.create(taskInput({ title: 'Original' }));
    const backup = service.create();
    tasks.create(taskInput({ title: 'Added later' }));
    const started = service.stageRestore(backup.path);
    expect(started.safetyBackup.kind).toBe('before-restore');
    expect(service.inspect(started.safetyBackup.path).counts['tasks']).toBe(2);
    expect(existsSync(join(dir, PENDING_RESTORE_FILE))).toBe(true);
    expect(tasks.list()).toHaveLength(2);
  });

  it('refuses an invalid file without creating anything', () => {
    const file = join(dir, 'fake.db');
    writeFileSync(file, 'nope');
    expect(() => service.stageRestore(file)).toThrow(/cannot be restored/);
    expect(service.list()).toEqual([]);
    expect(existsSync(join(dir, PENDING_RESTORE_FILE))).toBe(false);
  });

  it('replaces the database at the next start and keeps the old file', () => {
    tasks.create(taskInput({ title: 'Original' }));
    const backup = service.create();
    tasks.create(taskInput({ title: 'Added later' }));
    service.stageRestore(backup.path);
    db.close();

    const result = applyPendingRestore(dir, VERSION);
    expect(result).toEqual({ applied: true });
    expect(existsSync(join(dir, PENDING_RESTORE_FILE))).toBe(false);
    expect(existsSync(join(dir, 'ascend.db.replaced'))).toBe(true);

    open();
    expect(tasks.list().map((task) => task.title)).toEqual(['Original']);
  });

  it('keeps the current data if the staged file turns out to be damaged', () => {
    tasks.create(taskInput({ title: 'Current' }));
    db.close();
    writeFileSync(join(dir, PENDING_RESTORE_FILE), 'broken');
    const result = applyPendingRestore(dir, VERSION);
    expect(result.applied).toBe(false);
    expect(result.problem).toBeTruthy();
    expect(existsSync(join(dir, PENDING_RESTORE_FILE))).toBe(false);
    open();
    expect(tasks.list().map((task) => task.title)).toEqual(['Current']);
  });

  it('does nothing when no restore is waiting', () => {
    expect(applyPendingRestore(dir, VERSION)).toEqual({ applied: false });
  });

  it('upgrades an older backup after restoring it', () => {
    const file = join(dir, 'old.db');
    openDatabase(file, MIGRATIONS.slice(0, 3)).close();
    service.stageRestore(file);
    db.close();
    expect(applyPendingRestore(dir, VERSION).applied).toBe(true);
    open();
    expect(db.pragma('user_version', { simple: true })).toBe(VERSION);
  });
});

describe('health checks and information', () => {
  it('reports a healthy database', () => {
    const report = service.checkIntegrity();
    expect(report).toMatchObject({ ok: true, problems: [] });
  });

  it('reports records that point at nothing', () => {
    db.pragma('foreign_keys = OFF');
    db.prepare(
      "INSERT INTO subtasks (id, task_id, title, is_done, position, created_at) VALUES ('s', 'missing', 't', 0, 0, 'x')",
    ).run();
    const report = service.checkIntegrity();
    expect(report.ok).toBe(false);
    expect(report.problems[0]).toMatch(/subtasks/);
  });

  it('describes the database and exports the description', () => {
    tasks.create(taskInput());
    const info = service.info(join(dir, 'ascend.db'));
    expect(info).toMatchObject({ schemaVersion: VERSION, appVersion: '0.7.0' });
    expect(info.counts['tasks']).toBe(1);
    expect(info.sizeBytes).toBeGreaterThan(0);
    const out = join(dir, 'info.json');
    service.exportInfo(join(dir, 'ascend.db'), out);
    expect(JSON.parse(readFileSync(out, 'utf8')).counts.tasks).toBe(1);
  });
});
