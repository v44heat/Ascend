import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openDatabase, type Db } from '../../src/main/db/database';
import { CategoryRepository } from '../../src/main/repositories/category-repository';
import { CategoryService } from '../../src/main/services/category-service';
import { nextDueDate } from '../../src/main/services/recurrence';
import { TaskService } from '../../src/main/services/task-service';
import { addDays, addMonths, isDateKey } from '../../src/shared/dates';
import { taskInputSchema } from '../../src/shared/tasks';
import { taskInput } from '../support';

let db: Db;
let service: TaskService;
let categories: CategoryService;
let clock: Date;

beforeEach(() => {
  clock = new Date(2026, 0, 10, 9, 0);
  db = openDatabase(':memory:');
  service = new TaskService(db, () => clock);
  categories = new CategoryService(new CategoryRepository(db), () => clock);
});
afterEach(() => db.close());

const completions = () => service.summary().completions;
const count = (table: string) => db.prepare(`SELECT count(*) FROM ${table}`).pluck().get();

describe('tasks', () => {
  it('creates and edits a task', () => {
    const task = service.create(taskInput());
    clock = new Date(2026, 0, 10, 10, 0);
    const edited = service.update(task.id, taskInput({ title: 'Final report', priority: 'high' }));
    expect(edited).toMatchObject({ id: task.id, title: 'Final report', priority: 'high' });
    expect(edited.createdAt).toBe(task.createdAt);
    expect(edited.updatedAt > task.updatedAt).toBe(true);
  });

  it('records completion and reopening without erasing history', () => {
    const task = service.create(taskInput());
    expect(service.setStatus(task.id, 'completed').completedAt).toBe(clock.toISOString());
    expect(completions()).toHaveLength(1);
    expect(service.setStatus(task.id, 'pending').completedAt).toBeNull();
    expect(completions()).toHaveLength(0);
    service.setStatus(task.id, 'completed');
    expect(completions()).toHaveLength(1);
    expect(count('task_completions')).toBe(2);
    expect(service.history(task.id).map((entry) => entry.action)).toEqual([
      'completed',
      'reopened',
      'completed',
      'created',
    ]);
  });

  it('does not count a repeated completion twice', () => {
    const task = service.create(taskInput({ status: 'completed' }));
    service.setStatus(task.id, 'completed');
    expect(count('task_completions')).toBe(1);
  });

  it('hides a deleted task, keeps its history and can restore it', () => {
    const task = service.create(taskInput({ status: 'completed' }));
    service.delete(task.id);
    expect(service.list()).toHaveLength(0);
    expect(completions()).toHaveLength(1);
    expect(() => service.setStatus(task.id, 'pending')).toThrow(/no longer exists/);
    expect(service.restore(task.id).status).toBe('completed');
    expect(service.list()).toHaveLength(1);
  });

  it('saves nothing when any part of a change fails', () => {
    const missing = '00000000-0000-4000-8000-000000000000';
    expect(() => service.create(taskInput({ categoryId: missing }))).toThrow(/category/);
    db.exec("CREATE TRIGGER fail BEFORE INSERT ON subtasks BEGIN SELECT RAISE(ABORT, 'no'); END");
    expect(() => service.create(taskInput({ subtasks: [{ title: 'x', done: false }] }))).toThrow();
    expect(count('tasks')).toBe(0);
    expect(count('activity_logs')).toBe(0);
  });
});

describe('subtasks', () => {
  it('keeps identity across edits, reorders and removes', () => {
    const task = service.create(
      taskInput({
        subtasks: [
          { title: 'One', done: false },
          { title: 'Two', done: false },
        ],
      }),
    );
    const [one, two] = task.subtasks;
    service.toggleSubtask(two!.id, true);
    const edited = service.update(
      task.id,
      taskInput({ subtasks: [{ id: two!.id, title: 'Two!', done: true }] }),
    );
    expect(edited.subtasks).toEqual([{ id: two!.id, title: 'Two!', done: true }]);
    expect(() => service.toggleSubtask(one!.id, true)).toThrow(/no longer exists/);
  });

  it('cannot take over another task’s subtask', () => {
    const first = service.create(taskInput({ subtasks: [{ title: 'Mine', done: false }] }));
    const second = service.create(taskInput());
    const stolen = { id: first.subtasks[0]!.id, title: 'Taken', done: true };
    const result = service.update(second.id, taskInput({ subtasks: [stolen] }));
    expect(result.subtasks[0]!.id).not.toBe(stolen.id);
    expect(service.list().find((task) => task.id === first.id)!.subtasks[0]!.title).toBe('Mine');
  });
});

describe('recurring tasks', () => {
  const weekly = taskInput({
    startDate: '2026-01-09',
    dueDate: '2026-01-11',
    recurrence: { frequency: 'weekly', interval: 1 },
    subtasks: [{ title: 'Check', done: true }],
  });

  it('schedules the next occurrence once, with fresh subtasks', () => {
    const task = service.create(weekly);
    service.setStatus(task.id, 'completed');
    service.setStatus(task.id, 'pending');
    service.setStatus(task.id, 'completed');
    const all = service.list();
    expect(all).toHaveLength(2);
    const next = all.find((item) => item.id !== task.id)!;
    expect(next).toMatchObject({
      status: 'pending',
      startDate: '2026-01-16',
      dueDate: '2026-01-18',
    });
    expect(next.subtasks).toMatchObject([{ title: 'Check', done: false }]);
  });

  it('takes the next occurrence back when completion is undone', () => {
    const task = service.create(weekly);
    service.setStatus(task.id, 'completed');
    clock = new Date(2026, 0, 10, 9, 1);
    service.setStatus(task.id, 'pending');
    expect(service.list().map((item) => item.id)).toEqual([task.id]);
  });

  it('keeps a next occurrence that has been worked on, without adding another', () => {
    const task = service.create(weekly);
    service.setStatus(task.id, 'completed');
    const next = service.list().find((item) => item.id !== task.id)!;
    clock = new Date(2026, 0, 10, 9, 1);
    service.toggleSubtask(next.subtasks[0]!.id, true);
    service.setStatus(task.id, 'pending');
    service.setStatus(task.id, 'completed');
    expect(service.list()).toHaveLength(2);
    expect(service.list().some((item) => item.id === next.id)).toBe(true);
  });

  it('does not schedule after cancelling', () => {
    service.setStatus(service.create(weekly).id, 'cancelled');
    expect(service.list()).toHaveLength(1);
  });

  it('returns to the 31st after a short month', () => {
    clock = new Date(2026, 0, 31, 9, 0);
    const task = service.create(
      taskInput({ dueDate: '2026-01-31', recurrence: { frequency: 'monthly', interval: 1 } }),
    );
    service.setStatus(task.id, 'completed');
    const february = service.list().find((item) => item.status === 'pending')!;
    expect(february.dueDate).toBe('2026-02-28');
    service.setStatus(february.id, 'completed');
    expect(service.list().find((item) => item.status === 'pending')!.dueDate).toBe('2026-03-31');
  });

  it('skips occurrences that are already past', () => {
    const daily = { frequency: 'daily' as const, interval: 1 };
    expect(nextDueDate('2026-01-01', daily, null, '2026-01-10')).toBe('2026-01-10');
    expect(nextDueDate('2026-01-10', daily, null, '2026-01-10')).toBe('2026-01-11');
    const fortnight = { frequency: 'weekly' as const, interval: 2 };
    expect(nextDueDate('2026-01-01', fortnight, null, '2026-02-01')).toBe('2026-02-12');
  });
});

describe('categories', () => {
  it('refuses duplicate names regardless of case, including non-English letters', () => {
    categories.create({ name: 'Études', color: 'blue' });
    expect(() => categories.create({ name: 'études', color: 'teal' })).toThrow(/already exists/);
  });

  it('keeps tasks when their category is deleted', () => {
    const category = categories.create({ name: 'Work', color: 'blue' });
    service.create(taskInput({ categoryId: category.id }));
    categories.delete(category.id);
    expect(service.list()[0]!.categoryId).toBeNull();
  });
});

describe('validation and dates', () => {
  it.each([
    { title: '   ' },
    { dueDate: '2026-02-30' },
    { dueTime: '10:00' },
    { dueDate: '2026-01-01', dueTime: '24:00' },
    { startDate: '2026-02-02', dueDate: '2026-02-01' },
    { recurrence: { frequency: 'daily' as const, interval: 1 } },
  ])('rejects %j', (invalid) => {
    expect(taskInputSchema.safeParse(taskInput(invalid)).success).toBe(false);
  });

  it('trims titles', () => {
    expect(taskInputSchema.parse(taskInput({ title: '  Plan  ' })).title).toBe('Plan');
  });

  it('does calendar arithmetic across month, year and leap boundaries', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addMonths('2026-12-15', 2, 15)).toBe('2027-02-15');
    expect(isDateKey('2027-02-29')).toBe(false);
  });
});
