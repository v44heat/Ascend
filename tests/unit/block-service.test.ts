import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openDatabase, type Db } from '../../src/main/db/database';
import { AppError } from '../../src/main/errors';
import { BlockService } from '../../src/main/services/block-service';
import { TaskService } from '../../src/main/services/task-service';
import { taskInput } from '../support';

let db: Db;
let tasks: TaskService;
let blocks: BlockService;

beforeEach(() => {
  db = openDatabase(':memory:');
  const now = () => new Date(2026, 11, 17, 10, 0);
  tasks = new TaskService(db);
  blocks = new BlockService(db, now);
});
afterEach(() => db.close());

const plan = (taskId: string, overrides = {}) => ({
  taskId,
  date: '2026-12-18',
  start: '09:00',
  minutes: 60,
  ...overrides,
});

function expectError(run: () => unknown, code: string) {
  try {
    run();
  } catch (error) {
    expect(error).toBeInstanceOf(AppError);
    expect((error as AppError).code).toBe(code);
    return;
  }
  throw new Error('Expected an error');
}

describe('planned time', () => {
  it('stores one block per task and moves it when set again', () => {
    const task = tasks.create(taskInput());
    blocks.set(plan(task.id));
    const moved = blocks.set(plan(task.id, { date: '2026-12-19', start: '14:30', minutes: 90 }));
    expect(blocks.list()).toHaveLength(1);
    expect(moved).toMatchObject({ date: '2026-12-19', start: '14:30', minutes: 90 });
  });

  it('lists blocks in time order', () => {
    const a = tasks.create(taskInput({ title: 'A' }));
    const b = tasks.create(taskInput({ title: 'B' }));
    blocks.set(plan(a.id, { start: '15:00' }));
    blocks.set(plan(b.id, { start: '08:00' }));
    expect(blocks.list().map((block) => block.taskId)).toEqual([b.id, a.id]);
  });

  it('does not touch the deadline', () => {
    const task = tasks.create(taskInput({ dueDate: '2026-12-25' }));
    blocks.set(plan(task.id));
    expect(tasks.list().find((item) => item.id === task.id)?.dueDate).toBe('2026-12-25');
  });

  it('refuses unknown, deleted and finished tasks', () => {
    expectError(() => blocks.set(plan('missing')), 'NOT_FOUND');
    const gone = tasks.create(taskInput());
    tasks.delete(gone.id);
    expectError(() => blocks.set(plan(gone.id)), 'NOT_FOUND');
    const done = tasks.create(taskInput());
    tasks.setStatus(done.id, 'completed');
    expectError(() => blocks.set(plan(done.id)), 'CONFLICT');
  });

  it('refuses a day that has passed but accepts today', () => {
    const task = tasks.create(taskInput());
    expectError(() => blocks.set(plan(task.id, { date: '2026-12-16' })), 'CONFLICT');
    expect(blocks.set(plan(task.id, { date: '2026-12-17' })).date).toBe('2026-12-17');
  });

  it('hides blocks of deleted tasks and clearing is idempotent', () => {
    const task = tasks.create(taskInput());
    blocks.set(plan(task.id));
    tasks.delete(task.id);
    expect(blocks.list()).toEqual([]);
    tasks.restore(task.id);
    expect(blocks.list()).toHaveLength(1);
    blocks.clear(task.id);
    expect(() => blocks.clear(task.id)).not.toThrow();
    expect(blocks.list()).toEqual([]);
  });

  it('removes the block with the task row', () => {
    const task = tasks.create(taskInput());
    blocks.set(plan(task.id));
    db.prepare('DELETE FROM tasks WHERE id = ?').run(task.id);
    expect(db.prepare('SELECT COUNT(*) AS n FROM task_blocks').get()).toEqual({ n: 0 });
  });

  it('is enforced by the table as well as the schema', () => {
    const task = tasks.create(taskInput());
    expect(() =>
      db
        .prepare(
          "INSERT INTO task_blocks (task_id, block_date, start_time, minutes, updated_at) VALUES (?, '2026-12-18', '09:00', 5, '')",
        )
        .run(task.id),
    ).toThrow();
  });
});
