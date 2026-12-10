import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openDatabase, type Db } from '../../src/main/db/database';
import { ReminderScheduler, type Notifier } from '../../src/main/services/reminder-scheduler';
import { ReminderService } from '../../src/main/services/reminder-service';
import { TaskService } from '../../src/main/services/task-service';
import {
  describeOffset,
  reminderMoment,
  type NotificationEvent,
  type ReminderSpec,
} from '../../src/shared/reminders';
import { taskInputSchema } from '../../src/shared/tasks';
import { taskInput } from '../support';

let db: Db;
let clock: Date;
let tasks: TaskService;
let reminders: ReminderService;

const at = (day: number, hour: number, minute = 0) => new Date(2026, 0, day, hour, minute);
const iso = (date: Date) => date.toISOString();
const offset = (offsetMinutes: number): ReminderSpec => ({ kind: 'offset', offsetMinutes });
const logEvents = () => reminders.snapshot().history.map((entry) => entry.event);
const tomorrowTask = (specs: ReminderSpec[] | undefined) =>
  taskInput({ dueDate: '2026-01-11', dueTime: '10:00', reminders: specs });

beforeEach(() => {
  clock = at(10, 9);
  db = openDatabase(':memory:');
  tasks = new TaskService(db, () => clock);
  reminders = new ReminderService(db, () => clock);
});
afterEach(() => db.close());

describe('reminder times', () => {
  it('counts back from the due time', () => {
    const due = { dueDate: '2026-01-11', dueTime: '10:00' };
    expect(reminderMoment(offset(0), due)).toEqual(at(11, 10));
    expect(reminderMoment(offset(60), due)).toEqual(at(11, 9));
    expect(reminderMoment(offset(1440), due)).toEqual(at(10, 10));
  });

  it('uses 09:00 for a task without a time and nothing for one without a date', () => {
    expect(reminderMoment(offset(0), { dueDate: '2026-01-11', dueTime: null })).toEqual(at(11, 9));
    expect(reminderMoment(offset(0), { dueDate: null, dueTime: null })).toBeNull();
  });

  it('names offsets in plain words', () => {
    expect(describeOffset(60)).toBe('1 hour before');
    expect(describeOffset(4320)).toBe('3 days before');
    expect(describeOffset(90)).toBe('90 minutes before');
  });

  it('rejects an offset reminder on a task without a due date', () => {
    expect(taskInputSchema.safeParse(taskInput({ reminders: [offset(0)] })).success).toBe(false);
    expect(
      taskInputSchema.safeParse(
        taskInput({ reminders: [{ kind: 'custom', date: '2026-01-12', time: '08:00' }] }),
      ).success,
    ).toBe(true);
  });
});

describe('setting reminders on a task', () => {
  it('stores several reminders for one task', () => {
    const task = tasks.create(tomorrowTask([offset(1440), offset(60), offset(0)]));
    expect(task.reminders.map((reminder) => reminder.fireAt)).toEqual([
      iso(at(10, 10)),
      iso(at(11, 9)),
      iso(at(11, 10)),
    ]);
    expect(task.reminders.every((reminder) => reminder.status === 'pending')).toBe(true);
    expect(tasks.list()[0]?.reminders).toHaveLength(3);
  });

  it('adds a custom time and ignores a repeated reminder', () => {
    const custom: ReminderSpec = { kind: 'custom', date: '2026-01-10', time: '17:30' };
    const task = tasks.create(tomorrowTask([custom, custom, offset(0), offset(0)]));
    expect(task.reminders).toHaveLength(2);
  });

  it('skips an offset that has already passed but refuses a custom time in the past', () => {
    const soon = taskInput({ dueDate: '2026-01-10', dueTime: '09:30' });
    expect(tasks.create({ ...soon, reminders: [offset(60), offset(0)] }).reminders).toHaveLength(1);
    const past: ReminderSpec = { kind: 'custom', date: '2026-01-10', time: '08:00' };
    expect(() => tasks.create(taskInput({ reminders: [past] }))).toThrow(/already passed/);
    // The failed save left nothing behind.
    expect(tasks.list()).toHaveLength(1);
  });

  it('keeps reminders when a save leaves them out, and replaces them when given a list', () => {
    const task = tasks.create(tomorrowTask([offset(60), offset(0)]));
    const untouched = tasks.update(task.id, tomorrowTask(undefined));
    expect(untouched.reminders.map((reminder) => reminder.id)).toEqual(
      task.reminders.map((reminder) => reminder.id),
    );
    const replaced = tasks.update(task.id, tomorrowTask([offset(0)]));
    expect(replaced.reminders).toHaveLength(1);
    expect(replaced.reminders[0]?.id).toBe(
      task.reminders.find((r) => r.fireAt === iso(at(11, 10)))?.id,
    );
    expect(tasks.update(task.id, tomorrowTask([])).reminders).toEqual([]);
  });

  it('moves reminders with the deadline and drops them when the date is removed', () => {
    const task = tasks.create(tomorrowTask([offset(60)]));
    const moved = tasks.update(task.id, taskInput({ dueDate: '2026-01-12', dueTime: '14:00' }));
    expect(moved.reminders[0]?.fireAt).toBe(iso(at(12, 13)));
    expect(tasks.update(task.id, taskInput()).reminders).toEqual([]);
  });

  it('does not rewrite a snoozed reminder when the task is saved again', () => {
    const task = tasks.create(tomorrowTask([offset(0)]));
    const id = task.reminders[0]!.id;
    clock = at(11, 10, 1);
    reminders.collectDue();
    reminders.snooze(id, 30);
    const saved = tasks.update(task.id, tomorrowTask(undefined));
    expect(saved.reminders[0]?.fireAt).toBe(iso(at(11, 10, 31)));
  });
});

describe('when a reminder is due', () => {
  it('fires once, records it and does not repeat', () => {
    tasks.create(tomorrowTask([offset(60)]));
    expect(reminders.collectDue()).toEqual([]);
    clock = at(11, 9);
    const due = reminders.collectDue();
    expect(due).toHaveLength(1);
    expect(due[0]).toMatchObject({ taskTitle: 'Write report', missed: false, status: 'fired' });
    expect(reminders.collectDue()).toEqual([]);
    expect(logEvents()).toEqual(['delivered']);
    expect(reminders.snapshot().attention).toHaveLength(1);
  });

  it('reports a reminder from long ago as missed, once', () => {
    tasks.create(tomorrowTask([offset(0)]));
    clock = at(11, 13); // The computer was off at 10:00.
    const [late] = reminders.collectDue();
    expect(late?.missed).toBe(true);
    expect(logEvents()).toEqual(['missed']);
    expect(reminders.collectDue()).toEqual([]);
  });

  it('treats a short delay as on time', () => {
    tasks.create(tomorrowTask([offset(0)]));
    clock = at(11, 10, 3);
    expect(reminders.collectDue()[0]?.missed).toBe(false);
  });

  it('stays quiet for tasks that are finished or deleted', () => {
    const done = tasks.create(tomorrowTask([offset(0)]));
    const removed = tasks.create(tomorrowTask([offset(0)]));
    tasks.setStatus(done.id, 'completed');
    tasks.delete(removed.id);
    clock = at(11, 10);
    expect(reminders.collectDue()).toEqual([]);
    expect(reminders.snapshot().history).toEqual([]);
    expect(reminders.snapshot().upcoming).toEqual([]);
    expect(reminders.hasPending()).toBe(false);
  });

  it('fires again if the task is reopened before the reminder time', () => {
    const task = tasks.create(tomorrowTask([offset(0)]));
    tasks.setStatus(task.id, 'completed');
    tasks.setStatus(task.id, 'pending');
    clock = at(11, 10);
    expect(reminders.collectDue()).toHaveLength(1);
  });

  it('clears reminders waiting for attention when the task is completed', () => {
    const task = tasks.create(tomorrowTask([offset(0)]));
    clock = at(11, 10);
    reminders.collectDue();
    tasks.setStatus(task.id, 'completed');
    expect(reminders.snapshot().attention).toEqual([]);
  });

  it('reports when the next reminder is due', () => {
    expect(reminders.nextDueAt()).toBeNull();
    tasks.create(tomorrowTask([offset(0), offset(1440)]));
    expect(reminders.nextDueAt()).toEqual(at(10, 10));
  });

  it('records when the system could not show the notification', () => {
    tasks.create(tomorrowTask([offset(0)]));
    clock = at(11, 10);
    const [due] = reminders.collectDue();
    reminders.markUndelivered([due!.logId], 'Windows notifications are not available.');
    expect(reminders.snapshot().history[0]).toMatchObject({
      event: 'unavailable',
      detail: 'Windows notifications are not available.',
    });
    expect(reminders.snapshot().attention).toHaveLength(1);
  });
});

describe('snooze and dismiss', () => {
  const fire = () => {
    const task = tasks.create(tomorrowTask([offset(0)]));
    clock = at(11, 10);
    reminders.collectDue();
    return task.reminders[0]!.id;
  };

  it('snoozes a reminder and fires it again later', () => {
    const id = fire();
    const snoozed = reminders.snooze(id, 15);
    expect(snoozed).toMatchObject({
      status: 'pending',
      snoozeCount: 1,
      fireAt: iso(at(11, 10, 15)),
    });
    expect(reminders.snapshot().attention).toEqual([]);
    expect(reminders.snapshot().upcoming).toHaveLength(1);
    clock = at(11, 10, 15);
    expect(reminders.collectDue()).toHaveLength(1);
    expect(logEvents()).toEqual(['delivered', 'snoozed', 'delivered']);
  });

  it('dismisses a reminder for good', () => {
    const id = fire();
    expect(reminders.dismiss(id).status).toBe('dismissed');
    expect(reminders.snapshot().attention).toEqual([]);
    expect(() => reminders.snooze(id, 5)).toThrow(/already been dismissed/);
    clock = at(12, 10);
    expect(reminders.collectDue()).toEqual([]);
    expect(logEvents()).toEqual(['dismissed', 'delivered']);
  });

  it('dismisses everything waiting at once', () => {
    tasks.create(tomorrowTask([offset(0)]));
    fire();
    expect(reminders.snapshot().attention).toHaveLength(2);
    reminders.dismissAll();
    expect(reminders.snapshot().attention).toEqual([]);
    expect(logEvents().filter((event) => event === 'dismissed')).toHaveLength(2);
  });

  it('reports a missing reminder clearly', () => {
    expect(() => reminders.dismiss(crypto.randomUUID())).toThrow(/no longer exists/);
  });
});

describe('repeating tasks', () => {
  it('gives the next occurrence the same deadline reminders, but not one-off times', () => {
    const custom: ReminderSpec = { kind: 'custom', date: '2026-01-10', time: '18:00' };
    const task = tasks.create(
      taskInput({
        dueDate: '2026-01-12',
        dueTime: '10:00',
        recurrence: { frequency: 'weekly', interval: 1 },
        reminders: [offset(60), custom],
      }),
    );
    tasks.setStatus(task.id, 'completed');
    const next = tasks.list().find((candidate) => candidate.id !== task.id)!;
    expect(next.dueDate).toBe('2026-01-19');
    expect(next.reminders.map((reminder) => reminder.spec)).toEqual([offset(60)]);
    expect(next.reminders[0]?.fireAt).toBe(iso(at(19, 9)));
  });
});

describe('the scheduler', () => {
  interface Shown {
    title: string;
    body: string;
    silent: boolean;
  }
  let shown: Shown[];
  let supported: boolean;
  let timers: { run: () => void; delay: number }[];
  let sound: boolean;
  let enabled: boolean;
  let details: boolean;
  let opened: number;
  let fired: number;
  let scheduler: ReminderScheduler;

  const notifier: Notifier = {
    isSupported: () => supported,
    show: ({ title, body, silent, onClick }) => {
      shown.push({ title, body, silent });
      onClick();
    },
  };

  beforeEach(() => {
    shown = [];
    timers = [];
    supported = true;
    sound = true;
    enabled = true;
    details = true;
    opened = 0;
    fired = 0;
    scheduler = new ReminderScheduler({
      service: reminders,
      notifier,
      soundEnabled: () => sound,
      notificationsEnabled: () => enabled,
      showDetails: () => details,
      onFired: () => (fired += 1),
      onOpen: () => (opened += 1),
      now: () => clock,
      setTimer: (run, delay) => {
        timers.push({ run, delay });
        return timers.length - 1;
      },
      clearTimer: () => undefined,
      maxDelayMs: 30_000,
    });
  });
  afterEach(() => scheduler.stop());

  it('waits for the next reminder, never longer than the check interval', () => {
    tasks.create(tomorrowTask([offset(0)]));
    scheduler.start();
    expect(timers.at(-1)?.delay).toBe(30_000);
    tasks.create(taskInput({ dueDate: '2026-01-10', dueTime: '09:00', reminders: [offset(0)] }));
    scheduler.reconcile();
    expect(timers.at(-1)?.delay).toBe(30_000);
    clock = new Date(clock.getTime() + 60_000 - 1_000);
    scheduler.reconcile();
    expect(timers.at(-1)?.delay).toBeLessThanOrEqual(30_000);
  });

  it('shows nothing in Windows when notifications are off, but still records the reminder', () => {
    enabled = false;
    tasks.create(tomorrowTask([offset(60)]));
    scheduler.start();
    clock = at(11, 9);
    timers.at(-1)?.run();
    expect(shown).toEqual([]);
    expect(fired).toBe(1);
    expect(reminders.hasPending()).toBe(false);
  });

  it('keeps task names out of notifications when details are hidden', () => {
    details = false;
    tasks.create(tomorrowTask([offset(60)]));
    scheduler.start();
    clock = at(11, 9);
    timers.at(-1)?.run();
    expect(shown).toEqual([{ title: 'ASCEND', body: 'A reminder is due.', silent: false }]);
  });

  it('shows a notification when a reminder comes due', () => {
    tasks.create(tomorrowTask([offset(60)]));
    scheduler.start();
    expect(shown).toEqual([]);
    clock = at(11, 9);
    timers.at(-1)?.run();
    expect(shown).toEqual([{ title: 'Write report', body: 'Due today at 10:00', silent: false }]);
    expect(opened).toBe(1);
    expect(fired).toBe(1);
    timers.at(-1)?.run();
    expect(shown).toHaveLength(1);
  });

  it('delivers reminders that came due while the app was closed when it starts', () => {
    tasks.create(tomorrowTask([offset(1440), offset(0)]));
    clock = at(11, 12);
    scheduler.start();
    expect(shown).toHaveLength(1);
    expect(shown[0]?.title).toMatch(/2 reminders missed/);
    expect(logEvents()).toEqual(['missed', 'missed']);
  });

  it('respects the sound setting', () => {
    tasks.create(tomorrowTask([offset(0)]));
    sound = false;
    scheduler.start();
    clock = at(11, 10);
    scheduler.reconcile();
    expect(shown[0]?.silent).toBe(true);
  });

  it('groups a burst of reminders into one notification', () => {
    for (let index = 0; index < 5; index++) tasks.create(tomorrowTask([offset(0)]));
    scheduler.start();
    clock = at(11, 10);
    scheduler.reconcile();
    expect(shown).toHaveLength(1);
    expect(shown[0]?.title).toBe('5 reminders are due');
  });

  it('keeps the reminder and says so when notifications are unavailable', () => {
    supported = false;
    tasks.create(tomorrowTask([offset(0)]));
    scheduler.start();
    clock = at(11, 10);
    scheduler.reconcile();
    expect(shown).toEqual([]);
    expect(logEvents()).toEqual(['unavailable'] satisfies NotificationEvent[]);
    expect(reminders.snapshot().attention).toHaveLength(1);
  });

  it('keeps running after a failure', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const failing = vi.spyOn(reminders, 'collectDue').mockImplementationOnce(() => {
      throw new Error('database is busy');
    });
    scheduler.start();
    expect(timers).toHaveLength(1);
    failing.mockRestore();
    error.mockRestore();
  });

  it('does nothing once stopped', () => {
    scheduler.start();
    scheduler.stop();
    const before = timers.length;
    scheduler.reconcile();
    expect(timers).toHaveLength(before);
  });
});
