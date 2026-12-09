import { describe, expect, it } from 'vitest';
import {
  combinedPercent,
  dayState,
  describeSchedule,
  isScheduled,
  missedDates,
  periodStats,
  scheduledDates,
  streaks,
  todayStatus,
  weekStartOf,
  type LogsByDate,
} from '../../src/shared/habit-stats';
import { habitInputSchema, type HabitInput, type LogStatus } from '../../src/shared/habits';

// 2026-03-02 is a Monday and 2026-03-08 the Sunday that ends that week.
const MON = '2026-03-02';
const SUN = '2026-03-08';

const habit = (overrides: Partial<HabitInput> = {}): HabitInput => ({
  name: 'Read',
  description: '',
  kind: 'daily',
  weekdays: [],
  intervalDays: null,
  weeklyTarget: null,
  startDate: MON,
  endDate: null,
  ...overrides,
});
const logs = (entries: Record<string, LogStatus>): LogsByDate => new Map(Object.entries(entries));
const done = (...dates: string[]) => logs(Object.fromEntries(dates.map((d) => [d, 'done'])));

describe('weeks and schedules', () => {
  it('starts weeks on Monday', () => {
    expect(weekStartOf('2026-03-08')).toBe(MON);
    expect(weekStartOf(MON)).toBe(MON);
    expect(weekStartOf('2026-03-09')).toBe('2026-03-09');
  });

  it('knows which days a habit falls on', () => {
    const weekdays = habit({ kind: 'weekdays', weekdays: [1, 3, 5] });
    expect(scheduledDates(weekdays, MON, SUN)).toEqual(['2026-03-02', '2026-03-04', '2026-03-06']);
    const every3 = habit({ kind: 'interval', intervalDays: 3 });
    expect(scheduledDates(every3, MON, SUN)).toEqual(['2026-03-02', '2026-03-05', '2026-03-08']);
    expect(isScheduled(habit(), '2026-03-01')).toBe(false); // before the start
    expect(isScheduled(habit({ endDate: '2026-03-04' }), '2026-03-05')).toBe(false); // after the end
    expect(isScheduled(habit({ kind: 'weekly_count', weeklyTarget: 3 }), MON)).toBe(false);
  });

  it('describes schedules in plain words', () => {
    expect(describeSchedule(habit())).toBe('Every day');
    expect(describeSchedule(habit({ kind: 'weekdays', weekdays: [1, 2, 3, 4, 5] }))).toBe(
      'Weekdays',
    );
    expect(describeSchedule(habit({ kind: 'weekdays', weekdays: [0, 6] }))).toBe('Weekends');
    expect(describeSchedule(habit({ kind: 'weekdays', weekdays: [0, 3, 1] }))).toBe(
      'Mon, Wed, Sun',
    );
    expect(describeSchedule(habit({ kind: 'interval', intervalDays: 4 }))).toBe('Every 4 days');
    expect(describeSchedule(habit({ kind: 'weekly_count', weeklyTarget: 1 }))).toBe('Once a week');
    expect(describeSchedule(habit({ kind: 'weekly_count', weeklyTarget: 3 }))).toBe(
      '3 times a week',
    );
  });
});

describe('day states', () => {
  const l = logs({ '2026-03-02': 'done', '2026-03-03': 'skipped' });
  it('separates done, skipped, missed, due, upcoming and off', () => {
    const h = habit({ kind: 'weekdays', weekdays: [1, 2, 3, 4] });
    const today = '2026-03-05';
    expect(dayState(h, l, '2026-03-02', today)).toBe('done');
    expect(dayState(h, l, '2026-03-03', today)).toBe('skipped');
    expect(dayState(h, l, '2026-03-04', today)).toBe('missed');
    expect(dayState(h, l, today, today)).toBe('due');
    expect(dayState(h, l, '2026-03-09', today)).toBe('upcoming');
    expect(dayState(h, l, '2026-03-06', today)).toBe('off');
  });
});

describe('streaks', () => {
  it('counts a run of checked-off days and keeps the longest', () => {
    const l = done('2026-03-02', '2026-03-03', '2026-03-04', '2026-03-06', '2026-03-07', SUN);
    expect(streaks(habit(), l, SUN)).toEqual({ current: 3, longest: 3, unit: 'day' });
  });

  it('keeps the streak alive until today is over', () => {
    const l = done('2026-03-06', '2026-03-07');
    expect(streaks(habit({ startDate: '2026-03-06' }), l, SUN).current).toBe(2);
    // Once a day passes unrecorded, the streak ends.
    expect(streaks(habit({ startDate: '2026-03-06' }), l, '2026-03-09').current).toBe(0);
  });

  it('does not break on a skipped day or a day that is not scheduled', () => {
    const skip = logs({ '2026-03-02': 'done', '2026-03-03': 'skipped', '2026-03-04': 'done' });
    expect(streaks(habit(), skip, '2026-03-04').current).toBe(2);
    const alternate = habit({ kind: 'weekdays', weekdays: [1, 3, 5] });
    expect(streaks(alternate, done('2026-03-02', '2026-03-04', '2026-03-06'), SUN).current).toBe(3);
  });

  it('breaks on a missed scheduled day', () => {
    const l = done('2026-03-02', '2026-03-04');
    expect(streaks(habit(), l, '2026-03-04')).toMatchObject({ current: 1, longest: 1 });
  });

  it('follows an every-few-days schedule', () => {
    const every3 = habit({ kind: 'interval', intervalDays: 3 });
    expect(streaks(every3, done('2026-03-02', '2026-03-05'), SUN).current).toBe(2);
  });

  it('ignores check-ins made on days that are not scheduled', () => {
    const l = done('2026-03-03', '2026-03-05');
    const h = habit({ kind: 'weekdays', weekdays: [1] });
    expect(streaks(h, l, '2026-03-05')).toMatchObject({ current: 0, longest: 0 });
  });

  it('stops counting after the end date', () => {
    const h = habit({ endDate: '2026-03-04' });
    expect(streaks(h, done('2026-03-02', '2026-03-03', '2026-03-04'), '2026-03-20').current).toBe(
      3,
    );
  });

  it('counts weeks that reached the target for a times-a-week habit', () => {
    const h = habit({ kind: 'weekly_count', weeklyTarget: 3 });
    const l = done('2026-03-02', '2026-03-04', '2026-03-06');
    expect(streaks(h, l, SUN)).toEqual({ current: 1, longest: 1, unit: 'week' });
    // The next week is still in progress, so the streak holds.
    expect(streaks(h, l, '2026-03-15').current).toBe(1);
    // A week that ended short breaks it.
    expect(streaks(h, l, '2026-03-16')).toMatchObject({ current: 0, longest: 1 });
  });

  it('has no streak before the habit starts', () => {
    expect(streaks(habit({ startDate: '2026-04-01' }), done(), SUN)).toMatchObject({
      current: 0,
      longest: 0,
    });
  });
});

describe('completion rates', () => {
  it('leaves skipped and future days out and counts missed days', () => {
    const l = logs({
      '2026-03-02': 'done',
      '2026-03-03': 'done',
      '2026-03-04': 'done',
      '2026-03-06': 'skipped',
    });
    expect(periodStats(habit(), l, MON, SUN, SUN)).toEqual({
      done: 3,
      expected: 6,
      skipped: 1,
      missed: 2, // Thursday and Saturday; today is still open
      percent: 50,
    });
    // On Wednesday only Monday to Wednesday have happened.
    expect(periodStats(habit(), l, MON, SUN, '2026-03-04')).toMatchObject({
      expected: 3,
      percent: 100,
    });
  });

  it('is null when nothing was expected', () => {
    expect(
      periodStats(habit({ startDate: '2026-04-01' }), done(), MON, SUN, SUN).percent,
    ).toBeNull();
  });

  it('does not let extra check-ins push a rate over 100', () => {
    const h = habit({ kind: 'weekdays', weekdays: [1] });
    const l = done('2026-03-02', '2026-03-03', '2026-03-04');
    expect(periodStats(h, l, MON, SUN, SUN)).toMatchObject({ done: 1, expected: 1, percent: 100 });
  });

  it('measures a times-a-week habit against its target', () => {
    const h = habit({ kind: 'weekly_count', weeklyTarget: 3 });
    expect(periodStats(h, done('2026-03-02', '2026-03-03'), MON, SUN, '2026-03-10')).toEqual({
      done: 2,
      expected: 3,
      skipped: 0,
      missed: 1,
      percent: 66.7,
    });
    const over = done('2026-03-02', '2026-03-03', '2026-03-04', '2026-03-05', '2026-03-06');
    expect(periodStats(h, over, MON, SUN, SUN).percent).toBe(100);
  });

  it('combines habits by what was expected', () => {
    expect(
      combinedPercent([
        { done: 1, expected: 2, skipped: 0, missed: 0, percent: 50 },
        { done: 3, expected: 4, skipped: 0, missed: 0, percent: 75 },
        { done: 0, expected: 0, skipped: 0, missed: 0, percent: null },
      ]),
    ).toBe(66.7);
    expect(combinedPercent([])).toBeNull();
  });
});

describe('missed days and today', () => {
  it('lists missed days newest first and never today', () => {
    const l = done('2026-03-03');
    expect(missedDates(habit(), l, '2026-03-06', 10)).toEqual([
      '2026-03-05',
      '2026-03-04',
      '2026-03-02',
    ]);
    expect(missedDates(habit(), l, '2026-03-06', 2)).toEqual(['2026-03-05', '2026-03-04']);
  });

  it('lists weeks that fell short for a times-a-week habit', () => {
    const h = habit({ kind: 'weekly_count', weeklyTarget: 2 });
    expect(missedDates(h, done('2026-03-02'), '2026-03-16', 10)).toEqual(['2026-03-09', MON]);
  });

  it('knows what today asks for', () => {
    const daily = habit();
    expect(todayStatus(daily, done(), MON)).toMatchObject({ due: true, state: 'due' });
    expect(todayStatus(daily, done(MON), MON)).toMatchObject({ due: false, state: 'done' });
    expect(todayStatus(daily, done(), '2026-03-01')).toMatchObject({ due: false, state: 'off' });
    const weekly = habit({ kind: 'weekly_count', weeklyTarget: 2 });
    expect(todayStatus(weekly, done(MON), '2026-03-03')).toEqual({
      due: true,
      state: 'due',
      weekDone: 1,
    });
    expect(todayStatus(weekly, done(MON, '2026-03-04'), '2026-03-04')).toMatchObject({
      due: false,
      state: 'done',
    });
    // Once the target is met the rest of the week is free.
    expect(todayStatus(weekly, done(MON, '2026-03-03'), '2026-03-05')).toMatchObject({
      due: false,
    });
  });
});

describe('habit input rules', () => {
  const problems = (input: HabitInput) => {
    const result = habitInputSchema.safeParse(input);
    return result.success ? [] : result.error.issues.map((issue) => issue.path[0]);
  };

  it('accepts a valid schedule of each kind', () => {
    expect(problems(habit())).toEqual([]);
    expect(problems(habit({ kind: 'weekdays', weekdays: [1, 4] }))).toEqual([]);
    expect(problems(habit({ kind: 'interval', intervalDays: 2 }))).toEqual([]);
    expect(problems(habit({ kind: 'weekly_count', weeklyTarget: 7 }))).toEqual([]);
  });

  it('rejects fields that do not match the kind', () => {
    expect(problems(habit({ kind: 'weekdays' }))).toEqual(['weekdays']);
    expect(problems(habit({ kind: 'weekdays', weekdays: [1, 1] }))).toEqual(['weekdays']);
    expect(problems(habit({ kind: 'interval' }))).toEqual(['intervalDays']);
    expect(problems(habit({ kind: 'weekly_count' }))).toEqual(['weeklyTarget']);
    expect(problems(habit({ weekdays: [1] }))).toEqual(['weekdays']);
    expect(problems(habit({ intervalDays: 3 }))).toEqual(['intervalDays']);
    expect(problems(habit({ weeklyTarget: 3 }))).toEqual(['weeklyTarget']);
  });

  it('rejects a bad name, interval, target and dates', () => {
    expect(problems(habit({ name: '   ' }))).toEqual(['name']);
    expect(problems(habit({ kind: 'interval', intervalDays: 1 }))).toEqual(['intervalDays']);
    expect(problems(habit({ kind: 'weekly_count', weeklyTarget: 8 }))).toEqual(['weeklyTarget']);
    expect(problems(habit({ endDate: '2026-03-01' }))).toEqual(['endDate']);
    expect(problems(habit({ startDate: '2026-02-30' }))).toEqual(['startDate']);
  });
});
