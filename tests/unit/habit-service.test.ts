import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openDatabase, type Db } from '../../src/main/db/database';
import { AppError } from '../../src/main/errors';
import { HabitService } from '../../src/main/services/habit-service';
import { HABIT_LIMITS, type CheckInInput, type HabitInput } from '../../src/shared/habits';

let db: Db;
let service: HabitService;
let clock: Date;

beforeEach(() => {
  clock = new Date(2026, 2, 8, 9, 0); // Sunday 8 March 2026
  db = openDatabase(':memory:');
  service = new HabitService(db, () => clock);
});
afterEach(() => db.close());

const input = (overrides: Partial<HabitInput> = {}): HabitInput => ({
  name: 'Read',
  description: 'Twenty pages',
  kind: 'daily',
  weekdays: [],
  intervalDays: null,
  weeklyTarget: null,
  startDate: '2026-03-02',
  endDate: null,
  ...overrides,
});
const checkIn = (habitId: string, overrides: Partial<CheckInInput> = {}): CheckInInput => ({
  habitId,
  date: '2026-03-08',
  status: 'done',
  note: '',
  ...overrides,
});
const code = (work: () => unknown) => {
  try {
    work();
  } catch (error) {
    return error instanceof AppError ? error.code : 'OTHER';
  }
  return 'NONE';
};

describe('habits', () => {
  it('stores each kind of schedule and reads it back', () => {
    const weekdays = service.create(input({ kind: 'weekdays', weekdays: [5, 1, 3] }));
    const interval = service.create(input({ kind: 'interval', intervalDays: 4 }));
    const weekly = service.create(input({ kind: 'weekly_count', weeklyTarget: 3 }));
    const { habits } = service.snapshot();
    expect(habits.map((habit) => habit.id)).toEqual([weekdays.id, interval.id, weekly.id]);
    expect(habits[0]).toMatchObject({ kind: 'weekdays', weekdays: [1, 3, 5], archived: false });
    expect(habits[1]).toMatchObject({ intervalDays: 4, weekdays: [], weeklyTarget: null });
    expect(habits[2]).toMatchObject({ weeklyTarget: 3, intervalDays: null });
  });

  it('edits a habit and changes its schedule', () => {
    const habit = service.create(input());
    const updated = service.update(
      habit.id,
      input({ name: 'Read more', kind: 'weekdays', weekdays: [0] }),
    );
    expect(updated).toMatchObject({ name: 'Read more', kind: 'weekdays', weekdays: [0] });
  });

  it('archives and restores without losing history', () => {
    const habit = service.create(input());
    service.checkIn(checkIn(habit.id));
    expect(service.setArchived(habit.id, true).archived).toBe(true);
    expect(service.snapshot().logs).toHaveLength(1);
    expect(service.setArchived(habit.id, false).archived).toBe(false);
  });

  it('deletes the habit with its check-ins only', () => {
    const keep = service.create(input({ name: 'Keep' }));
    const drop = service.create(input({ name: 'Drop' }));
    service.checkIn(checkIn(keep.id));
    service.checkIn(checkIn(drop.id));
    service.delete(drop.id);
    const snapshot = service.snapshot();
    expect(snapshot.habits.map((habit) => habit.id)).toEqual([keep.id]);
    expect(snapshot.logs.map((log) => log.habitId)).toEqual([keep.id]);
  });

  it('reports missing habits and the habit limit', () => {
    expect(code(() => service.update('00000000-0000-4000-8000-000000000000', input()))).toBe(
      'NOT_FOUND',
    );
    expect(code(() => service.checkIn(checkIn('00000000-0000-4000-8000-000000000000')))).toBe(
      'NOT_FOUND',
    );
    for (let index = 0; index < HABIT_LIMITS.habits; index += 1) service.create(input());
    expect(code(() => service.create(input()))).toBe('CONFLICT');
  });
});

describe('check-ins', () => {
  it('records a day and replaces it when changed', () => {
    const habit = service.create(input());
    service.checkIn(checkIn(habit.id, { note: 'Chapter 3' }));
    service.checkIn(checkIn(habit.id, { status: 'skipped', note: 'Travelling' }));
    expect(service.snapshot().logs).toEqual([
      { habitId: habit.id, date: '2026-03-08', status: 'skipped', note: 'Travelling' },
    ]);
  });

  it('fills in an earlier day and clears a day', () => {
    const habit = service.create(input());
    service.checkIn(checkIn(habit.id, { date: '2026-03-03' }));
    service.checkIn(checkIn(habit.id, { date: '2026-03-05' }));
    service.clearCheckIn(habit.id, '2026-03-03');
    expect(service.snapshot().logs.map((log) => log.date)).toEqual(['2026-03-05']);
  });

  it('refuses the future, days outside the habit’s dates and a skip on a weekly target', () => {
    const habit = service.create(input({ endDate: '2026-03-06' }));
    expect(code(() => service.checkIn(checkIn(habit.id, { date: '2026-03-09' })))).toBe('CONFLICT');
    expect(code(() => service.checkIn(checkIn(habit.id, { date: '2026-03-01' })))).toBe('CONFLICT');
    expect(code(() => service.checkIn(checkIn(habit.id, { date: '2026-03-07' })))).toBe('CONFLICT');
    const weekly = service.create(input({ kind: 'weekly_count', weeklyTarget: 2 }));
    expect(code(() => service.checkIn(checkIn(weekly.id, { status: 'skipped' })))).toBe('CONFLICT');
    expect(service.snapshot().logs).toEqual([]);
  });

  it('never stores a missed day', () => {
    const habit = service.create(input());
    clock = new Date(2026, 2, 20, 9, 0);
    expect(service.snapshot().logs).toEqual([]);
    expect(habit.id).toBeTruthy();
  });
});
