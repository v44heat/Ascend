import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openDatabase, type Db } from '../../src/main/db/database';
import { TaskService } from '../../src/main/services/task-service';
import { describeRecurrence, nextDueDate, upcomingDates } from '../../src/shared/recurrence';
import { recurrenceSchema, taskInputSchema } from '../../src/shared/tasks';
import { taskInput } from '../support';

// 2026-01-12 is a Monday.
const weekly = (weekdays: number[], interval = 1, until?: string) => ({
  frequency: 'weekly' as const,
  interval,
  weekdays,
  ...(until && { until }),
});

describe('repeating on chosen weekdays', () => {
  it('moves to the next chosen day in the same week', () => {
    expect(nextDueDate('2026-01-12', weekly([1, 3, 5]), null, '2026-01-01')).toBe('2026-01-14');
    expect(nextDueDate('2026-01-14', weekly([1, 3, 5]), null, '2026-01-01')).toBe('2026-01-16');
  });

  it('wraps to the first chosen day of the next week', () => {
    expect(nextDueDate('2026-01-16', weekly([1, 3, 5]), null, '2026-01-01')).toBe('2026-01-19');
  });

  it('skips whole weeks for "every 2 weeks"', () => {
    expect(nextDueDate('2026-01-14', weekly([1, 3], 2), null, '2026-01-01')).toBe('2026-01-26');
  });

  it('treats Sunday as the last day of the week', () => {
    expect(nextDueDate('2026-01-17', weekly([0, 6]), null, '2026-01-01')).toBe('2026-01-18');
    expect(nextDueDate('2026-01-18', weekly([0, 6]), null, '2026-01-01')).toBe('2026-01-24');
  });

  it('skips occurrences that are already in the past', () => {
    expect(nextDueDate('2026-01-12', weekly([1, 3, 5]), null, '2026-01-20')).toBe('2026-01-21');
  });

  it('lists upcoming dates for a preview', () => {
    expect(upcomingDates('2026-01-12', weekly([1, 3, 5]), null, 4)).toEqual([
      '2026-01-14',
      '2026-01-16',
      '2026-01-19',
      '2026-01-21',
    ]);
  });
});

describe('ending a series', () => {
  it('stops once the next date would pass the end date', () => {
    const rule = { frequency: 'daily' as const, interval: 1, until: '2026-01-14' };
    expect(nextDueDate('2026-01-13', rule, null, '2026-01-01')).toBe('2026-01-14');
    expect(nextDueDate('2026-01-14', rule, null, '2026-01-01')).toBeNull();
    expect(upcomingDates('2026-01-12', rule, null, 10)).toEqual(['2026-01-13', '2026-01-14']);
  });

  it('still works for rules without the new fields', () => {
    expect(
      nextDueDate('2026-01-12', { frequency: 'weekly', interval: 1 }, null, '2026-01-01'),
    ).toBe('2026-01-19');
  });
});

describe('describing a schedule', () => {
  it.each([
    [{ frequency: 'daily', interval: 1 }, 'Every day'],
    [{ frequency: 'monthly', interval: 3 }, 'Every 3 months'],
    [weekly([3, 1]), 'Every week on Mon, Wed'],
    [weekly([1, 2, 3, 4, 5]), 'Every weekday'],
    [weekly([6, 0], 2), 'Every 2 weeks on Sat, Sun'],
    [{ frequency: 'daily', interval: 1, until: '2026-03-01' }, 'Every day until 2026-03-01'],
  ] as const)('%j reads as %s', (rule, text) => {
    expect(describeRecurrence(rule as never)).toBe(text);
  });
});

describe('validation', () => {
  it('only allows weekdays on weekly tasks, each once', () => {
    expect(
      recurrenceSchema.safeParse({ frequency: 'daily', interval: 1, weekdays: [1] }).success,
    ).toBe(false);
    expect(recurrenceSchema.safeParse(weekly([1, 1])).success).toBe(false);
    expect(recurrenceSchema.safeParse(weekly([7])).success).toBe(false);
    expect(recurrenceSchema.safeParse(weekly([1, 3])).success).toBe(true);
  });

  it('rejects an end date before the due date', () => {
    const result = taskInputSchema.safeParse(
      taskInput({ dueDate: '2026-02-10', recurrence: weekly([1], 1, '2026-02-01') }),
    );
    expect(result.success).toBe(false);
    expect(JSON.stringify(result.error?.issues)).toMatch(/end date is before/);
  });
});

describe('repeating tasks in the service', () => {
  let db: Db;
  let service: TaskService;
  let clock: Date;
  beforeEach(() => {
    clock = new Date(2026, 0, 10, 9, 0);
    db = openDatabase(':memory:');
    service = new TaskService(db, () => clock);
  });
  afterEach(() => db.close());

  it('keeps the chosen days and end date and creates the next occurrence on the next chosen day', () => {
    const rule = weekly([1, 3, 5], 1, '2026-01-16');
    const task = service.create(taskInput({ dueDate: '2026-01-12', recurrence: rule }));
    expect(task.recurrence).toEqual(rule);
    service.setStatus(task.id, 'completed');
    const next = service.list().find((item) => item.id !== task.id);
    expect(next?.dueDate).toBe('2026-01-14');
    expect(next?.recurrence).toEqual(rule);
  });

  it('does not create another task after the last occurrence', () => {
    const rule = weekly([1, 3, 5], 1, '2026-01-14');
    const task = service.create(taskInput({ dueDate: '2026-01-14', recurrence: rule }));
    service.setStatus(task.id, 'completed');
    expect(service.list()).toHaveLength(1);
  });

  it('stores nothing extra for a plain repeat', () => {
    const task = service.create(
      taskInput({ dueDate: '2026-01-12', recurrence: { frequency: 'daily', interval: 2 } }),
    );
    expect(task.recurrence).toEqual({ frequency: 'daily', interval: 2 });
  });
});
