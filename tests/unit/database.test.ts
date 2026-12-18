import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DatabaseError, openDatabase } from '../../src/main/db/database';
import { MIGRATIONS } from '../../src/main/db/migrations';
import { CategoryRepository } from '../../src/main/repositories/category-repository';
import { CategoryService } from '../../src/main/services/category-service';
import { TaskService } from '../../src/main/services/task-service';
import { taskInput } from '../support';

let directory: string;
let path: string;

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), 'ascend-db-'));
  path = join(directory, 'ascend.db');
});
afterEach(() => rmSync(directory, { recursive: true, force: true }));

describe('openDatabase', () => {
  it('creates the schema with foreign keys enforced', () => {
    const db = openDatabase(path);
    expect(db.pragma('user_version', { simple: true })).toBe(MIGRATIONS.length);
    expect(db.pragma('foreign_keys', { simple: true })).toBe(1);
    expect(db.pragma('journal_mode', { simple: true })).toBe('wal');
    db.close();
  });

  it('keeps tasks, subtasks and categories after closing and reopening', () => {
    let db = openDatabase(path);
    const category = new CategoryService(new CategoryRepository(db)).create({
      name: 'Study',
      color: 'blue',
    });
    new TaskService(db).create(
      taskInput({
        categoryId: category.id,
        dueDate: '2026-03-01',
        dueTime: '09:30',
        subtasks: [{ title: 'Outline', done: true }],
      }),
    );
    db.close();

    db = openDatabase(path);
    const [task] = new TaskService(db).list();
    expect(task).toMatchObject({ categoryId: category.id, dueTime: '09:30' });
    expect(task?.subtasks).toMatchObject([{ title: 'Outline', done: true }]);
    db.close();
  });

  it('upgrades an existing database and first keeps a copy of it', () => {
    openDatabase(path).close();
    const next = [...MIGRATIONS, 'CREATE TABLE extra (id INTEGER)'];
    const db = openDatabase(path, next);
    expect(db.pragma('user_version', { simple: true })).toBe(next.length);
    expect(existsSync(`${path}.before-v${next.length}`)).toBe(true);
    db.close();
  });

  it('adds planned time to a version 5 database without touching its tasks', () => {
    const before = MIGRATIONS.slice(0, 5);
    const old = openDatabase(path, before);
    new TaskService(old).create(taskInput({ title: 'Kept' }));
    expect(
      old.prepare("SELECT 1 FROM sqlite_master WHERE name = 'task_blocks'").get(),
    ).toBeUndefined();
    old.close();

    const db = openDatabase(path);
    expect(db.pragma('user_version', { simple: true })).toBe(MIGRATIONS.length);
    expect(existsSync(`${path}.before-v6`)).toBe(true);
    expect(new TaskService(db).list().map((task) => task.title)).toEqual(['Kept']);
    expect(db.prepare('SELECT COUNT(*) AS n FROM task_blocks').get()).toEqual({ n: 0 });
    db.close();
  });

  it('rolls back a failed migration completely', () => {
    openDatabase(path).close();
    const broken = [...MIGRATIONS, 'CREATE TABLE extra (id INTEGER); NOT SQL;'];
    expect(() => openDatabase(path, broken)).toThrow(DatabaseError);
    const db = openDatabase(path);
    expect(db.pragma('user_version', { simple: true })).toBe(MIGRATIONS.length);
    expect(db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'extra'").get()).toBeUndefined();
    db.close();
  });

  it('refuses data from a newer version', () => {
    const db = openDatabase(path);
    db.pragma('user_version = 99');
    db.close();
    expect(() => openDatabase(path)).toThrow(/newer version/);
  });

  it('leaves a damaged file untouched', () => {
    const content = 'this is not a database '.repeat(200);
    writeFileSync(path, content);
    expect(() => openDatabase(path)).toThrow(DatabaseError);
    expect(readFileSync(path, 'utf8')).toBe(content);
  });
});
