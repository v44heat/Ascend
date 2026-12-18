import { describe, expect, it } from 'vitest';
import {
  buildEvents,
  groupByDate,
  pickVisible,
  monthGrid,
  shiftAnchor,
  startOfWeek,
  visibleRange,
  weekOf,
} from '../../src/renderer/src/features/calendar/events';
import type { Reminder } from '../../src/shared/reminders';
import type { Habit, HabitLog } from '../../src/shared/habits';
import type { Milestone, Project } from '../../src/shared/projects';
import type { Task } from '../../src/shared/tasks';

const now = new Date(2026, 11, 6, 12, 0);

function reminder(id: string, fireAt: Date, status: Reminder['status'] = 'pending'): Reminder {
  return {
    id,
    spec: { kind: 'offset', offsetMinutes: 60 },
    fireAt: fireAt.toISOString(),
    status,
    snoozeCount: 0,
  } as Reminder;
}

function task(id: string, overrides: Partial<Task> = {}): Task {
  return {
    id,
    title: `Task ${id}`,
    description: '',
    categoryId: null,
    projectId: null,
    priority: 'medium',
    status: 'pending',
    startDate: null,
    dueDate: null,
    dueTime: null,
    recurrence: null,
    createdAt: '',
    updatedAt: '',
    completedAt: null,
    subtasks: [],
    reminders: [],
    ...overrides,
  };
}

describe('calendar dates', () => {
  it('starts weeks on Monday', () => {
    expect(startOfWeek('2026-12-06')).toBe('2026-11-30'); // a Sunday
    expect(startOfWeek('2026-12-07')).toBe('2026-12-07');
    expect(weekOf('2026-12-09')).toHaveLength(7);
    expect(weekOf('2026-12-09')[0]).toBe('2026-12-07');
  });

  it('always lays a month out as six whole weeks', () => {
    for (const month of ['2026-02', '2026-12', '2027-05']) {
      const grid = monthGrid(`${month}-15`);
      expect(grid).toHaveLength(6);
      expect(grid.every((week) => week.length === 7)).toBe(true);
      expect(grid.flat()).toContain(`${month}-01`);
    }
  });

  it('moves by month, week or day without skipping short months', () => {
    expect(shiftAnchor('month', '2026-01-31', 1)).toBe('2026-02-28');
    expect(shiftAnchor('month', '2026-03-15', -1)).toBe('2026-02-15');
    expect(shiftAnchor('week', '2026-12-31', 1)).toBe('2027-01-07');
    expect(shiftAnchor('day', '2026-03-01', -1)).toBe('2026-02-28');
  });
});

describe('calendar events', () => {
  it('shows deadlines and waiting reminders, but not dismissed ones or cancelled tasks', () => {
    const tasks = [
      task('1', {
        dueDate: '2026-12-10',
        dueTime: '14:00',
        reminders: [
          reminder('a', new Date(2026, 11, 10, 13, 0)),
          reminder('b', new Date(2026, 11, 9, 9, 0), 'dismissed'),
        ],
      }),
      task('2', { dueDate: '2026-12-11', status: 'cancelled' }),
    ];
    const events = buildEvents(tasks, now);
    expect(events.map((event) => event.id)).toEqual(['deadline:1', 'reminder:a']);
    expect(events[1]).toMatchObject({ kind: 'reminder', date: '2026-12-10', time: '13:00' });
  });

  it('keeps finished deadlines visible but drops their reminders', () => {
    const events = buildEvents(
      [
        task('1', {
          status: 'completed',
          dueDate: '2026-12-10',
          reminders: [reminder('a', new Date(2026, 11, 10, 8, 0))],
        }),
      ],
      now,
    );
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ kind: 'deadline', done: true });
  });

  it('flags open deadlines in the past as overdue', () => {
    const [event] = buildEvents([task('1', { dueDate: '2026-12-01' })], now);
    expect(event?.overdue).toBe(true);
  });

  it('orders a day: all-day first, then by time, deadlines before reminders', () => {
    const tasks = [
      task('1', { dueDate: '2026-12-10', dueTime: '09:00' }),
      task('2', { dueDate: '2026-12-10' }),
      task('3', {
        dueDate: '2026-12-12',
        reminders: [reminder('r', new Date(2026, 11, 10, 9, 0))],
      }),
    ];
    const day = groupByDate(buildEvents(tasks, now)).get('2026-12-10');
    expect(day?.map((event) => event.id)).toEqual(['deadline:2', 'deadline:1', 'reminder:r']);
  });
  it('keeps open deadlines visible in a crowded cell, in day order', () => {
    const tasks = [
      task('1', { dueDate: '2026-12-10', dueTime: '23:30' }),
      task('2', { dueDate: '2026-12-10', dueTime: '08:00', status: 'completed' }),
    ];
    const habits = ['h1', 'h2', 'h3'].map((id) => ({
      id,
      kind: 'habit' as const,
      date: '2026-12-10',
      time: null,
      end: null,
      title: id,
      taskId: null,
      projectId: null,
      milestoneId: null,
      habitId: id,
      done: false,
      overdue: false,
    }));
    const day = groupByDate([...buildEvents(tasks, now), ...habits]).get('2026-12-10')!;
    const shown = pickVisible(day, 3).map((event) => event.id);
    expect(shown).toContain('deadline:1');
    expect(shown).toHaveLength(3);
    // Still in day order: the untimed habits come before the 23:30 deadline.
    expect(shown.indexOf('deadline:1')).toBe(shown.length - 1);
    expect(pickVisible(day, 10)).toBe(day);
  });

  it('adds milestone deadlines, marks late ones, and skips archived projects and undated milestones', () => {
    const milestone = (id: string, overrides: Partial<Milestone> = {}) =>
      ({ id, title: `M${id}`, dueDate: null, completedAt: null, ...overrides }) as Milestone;
    const project = (id: string, milestones: Milestone[], archived = false) =>
      ({ id, archived, milestones }) as Project;
    const events = buildEvents([], now, [
      project('p1', [
        milestone('a', { dueDate: '2026-12-10' }),
        milestone('b', { dueDate: '2026-12-01' }),
        milestone('c', { dueDate: '2026-12-01', completedAt: '2026-11-30T10:00:00Z' }),
        milestone('d'),
      ]),
      project('p2', [milestone('e', { dueDate: '2026-12-10' })], true),
    ]);
    expect(events.map((event) => event.id).sort()).toEqual([
      'milestone:a',
      'milestone:b',
      'milestone:c',
    ]);
    const byId = Object.fromEntries(events.map((event) => [event.id, event]));
    expect(byId['milestone:a']).toMatchObject({
      projectId: 'p1',
      milestoneId: 'a',
      overdue: false,
    });
    expect(byId['milestone:b']?.overdue).toBe(true);
    expect(byId['milestone:c']).toMatchObject({ done: true, overdue: false });
  });
  it('puts habits on the days they are scheduled, never as overdue, and leaves skipped days off', () => {
    const habit = (id: string, overrides: Partial<Habit>): Habit =>
      ({
        id,
        name: `H${id}`,
        kind: 'daily',
        weekdays: [],
        intervalDays: null,
        weeklyTarget: null,
        startDate: '2026-03-02',
        endDate: null,
        archived: false,
        ...overrides,
      }) as Habit;
    const logs: HabitLog[] = [
      { habitId: 'a', date: '2026-03-03', status: 'done', note: '' },
      { habitId: 'a', date: '2026-03-04', status: 'skipped', note: '' },
      { habitId: 'w', date: '2026-03-05', status: 'done', note: '' },
    ];
    const events = buildEvents([], now, [], {
      habits: [
        habit('a', {}),
        habit('m', { kind: 'weekdays', weekdays: [1] }),
        habit('w', { kind: 'weekly_count', weeklyTarget: 3 }),
        habit('x', { archived: true }),
      ],
      logs,
      from: '2026-03-01',
      to: '2026-03-08',
    });
    const of = (id: string) =>
      events.filter((event) => event.habitId === id).map((event) => event.date);
    // Daily from the start date (not before it), minus the skipped day.
    expect(of('a')).toEqual([
      '2026-03-02',
      '2026-03-03',
      '2026-03-05',
      '2026-03-06',
      '2026-03-07',
      '2026-03-08',
    ]);
    expect(of('m')).toEqual(['2026-03-02']);
    expect(of('w')).toEqual(['2026-03-05']);
    expect(of('x')).toEqual([]);
    expect(events.every((event) => event.kind === 'habit' && !event.overdue)).toBe(true);
    expect(events.find((event) => event.id === 'habit:a:2026-03-03')?.done).toBe(true);
    expect(events.find((event) => event.id === 'habit:a:2026-03-02')?.done).toBe(false);
  });

  it('works out the days on screen for each view', () => {
    expect(visibleRange('day', '2026-03-04')).toEqual({ from: '2026-03-04', to: '2026-03-04' });
    expect(visibleRange('week', '2026-03-04')).toEqual({ from: '2026-03-02', to: '2026-03-08' });
    const month = visibleRange('month', '2026-03-04');
    expect(month.from).toBe('2026-02-23');
    expect(month.to).toBe('2026-04-05');
  });
});
