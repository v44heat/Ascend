import { describe, expect, it } from 'vitest';
import {
  buildEvents,
  groupByDate,
  monthGrid,
  shiftAnchor,
  startOfWeek,
  weekOf,
} from '../../src/renderer/src/features/calendar/events';
import type { Reminder } from '../../src/shared/reminders';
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
});
