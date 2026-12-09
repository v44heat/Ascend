/**
 * Schedules, streaks and completion rates for habits. Everything here is pure, so the main process
 * and the interface calculate the same numbers.
 *
 * A habit is never "failed". A scheduled day with no record is shown as missed, which only ends a
 * streak; nothing is stored for it and no task is created.
 */
import { addDays, daysBetween } from './dates';
import type { Habit, HabitLog, LogStatus } from './habits';

type Schedule = Pick<
  Habit,
  'kind' | 'weekdays' | 'intervalDays' | 'weeklyTarget' | 'startDate' | 'endDate'
>;

export type LogsByDate = ReadonlyMap<string, LogStatus>;

/** Weeks start on Monday. */
const weekdayOf = (key: string) => new Date(`${key}T00:00:00Z`).getUTCDay();

export function weekStartOf(key: string): string {
  return addDays(key, -((weekdayOf(key) + 6) % 7));
}

const roundTenth = (value: number) => Math.round(value * 10) / 10;

/** The last day the habit applies, never later than `today`. */
function lastDay(habit: Schedule, today: string): string {
  return habit.endDate && habit.endDate < today ? habit.endDate : today;
}

/** Whether the habit falls on `date`. A times-a-week habit has no particular days. */
export function isScheduled(habit: Schedule, date: string): boolean {
  if (date < habit.startDate || (habit.endDate !== null && date > habit.endDate)) return false;
  switch (habit.kind) {
    case 'daily':
      return true;
    case 'weekdays':
      return habit.weekdays.includes(weekdayOf(date));
    case 'interval':
      return daysBetween(habit.startDate, date) % (habit.intervalDays ?? 1) === 0;
    case 'weekly_count':
      return false;
  }
}

/** Scheduled days from `from` to `to`, both included. */
export function scheduledDates(habit: Schedule, from: string, to: string): string[] {
  const dates: string[] = [];
  for (
    let day = from < habit.startDate ? habit.startDate : from;
    day <= to;
    day = addDays(day, 1)
  ) {
    if (isScheduled(habit, day)) dates.push(day);
  }
  return dates;
}

export function logsByDate(logs: readonly HabitLog[], habitId: string): Map<string, LogStatus> {
  const result = new Map<string, LogStatus>();
  for (const log of logs) if (log.habitId === habitId) result.set(log.date, log.status);
  return result;
}

export type DayState =
  /** Checked off. */
  | 'done'
  /** Deliberately skipped. Does not break a streak. */
  | 'skipped'
  /** Scheduled, in the past and not recorded. */
  | 'missed'
  /** Scheduled today and not recorded yet. */
  | 'due'
  /** Scheduled later. */
  | 'upcoming'
  /** Not part of the schedule. */
  | 'off';

export function dayState(habit: Schedule, logs: LogsByDate, date: string, today: string): DayState {
  const logged = logs.get(date);
  if (logged === 'done') return 'done';
  if (logged === 'skipped') return 'skipped';
  if (habit.kind === 'weekly_count') {
    const inRange = date >= habit.startDate && (habit.endDate === null || date <= habit.endDate);
    return inRange && date > today ? 'upcoming' : 'off';
  }
  if (!isScheduled(habit, date)) return 'off';
  if (date > today) return 'upcoming';
  return date === today ? 'due' : 'missed';
}

// ---------------------------------------------------------------------------------------------
// Times-a-week habits
// ---------------------------------------------------------------------------------------------

/** Check-ins in the week that starts on `weekStart`. */
export function weekCount(logs: LogsByDate, weekStart: string): number {
  let count = 0;
  for (let offset = 0; offset < 7; offset += 1) {
    if (logs.get(addDays(weekStart, offset)) === 'done') count += 1;
  }
  return count;
}

function weeklyStreaks(habit: Schedule, logs: LogsByDate, today: string) {
  const target = habit.weeklyTarget ?? 1;
  const end = lastDay(habit, today);
  let run = 0;
  let longest = 0;
  for (let week = weekStartOf(habit.startDate); week <= end; week = addDays(week, 7)) {
    const met = weekCount(logs, week) >= target;
    const over = addDays(week, 6) < today || (habit.endDate !== null && habit.endDate < today);
    if (met) {
      run += 1;
      longest = Math.max(longest, run);
    } else if (over) {
      run = 0;
    }
  }
  return { current: run, longest };
}

// ---------------------------------------------------------------------------------------------
// Streaks
// ---------------------------------------------------------------------------------------------

export interface Streaks {
  current: number;
  longest: number;
  /** Days for most habits, weeks for a times-a-week habit. */
  unit: 'day' | 'week';
}

/**
 * A streak is a run of scheduled days that were all checked off. Days that are not scheduled never
 * break it, a skipped day is neutral, and today stays neutral until it ends so a streak is not lost
 * before the day is over. A times-a-week habit counts consecutive weeks that reached the target.
 */
export function streaks(habit: Schedule, logs: LogsByDate, today: string): Streaks {
  if (habit.kind === 'weekly_count') return { ...weeklyStreaks(habit, logs, today), unit: 'week' };
  let run = 0;
  let longest = 0;
  for (const date of scheduledDates(habit, habit.startDate, lastDay(habit, today))) {
    const state = dayState(habit, logs, date, today);
    if (state === 'done') {
      run += 1;
      longest = Math.max(longest, run);
    } else if (state === 'missed') {
      run = 0;
    }
  }
  return { current: run, longest, unit: 'day' };
}

// ---------------------------------------------------------------------------------------------
// Completion rates
// ---------------------------------------------------------------------------------------------

export interface PeriodStats {
  done: number;
  /** Check-ins that were expected, not counting skipped days. */
  expected: number;
  skipped: number;
  missed: number;
  /** 0 to 100, or `null` when nothing was expected yet. */
  percent: number | null;
}

/**
 * How closely the habit was kept between `from` and `to`. Days after today or outside the habit's
 * dates are not expected yet. A times-a-week habit expects its target for each week that touches
 * the range, so a week counts as a whole.
 */
export function periodStats(
  habit: Schedule,
  logs: LogsByDate,
  from: string,
  to: string,
  today: string,
): PeriodStats {
  const end = to < lastDay(habit, today) ? to : lastDay(habit, today);
  const start = from < habit.startDate ? habit.startDate : from;
  let done = 0;
  let expected = 0;
  let skipped = 0;
  let missed = 0;
  if (start <= end) {
    if (habit.kind === 'weekly_count') {
      const target = habit.weeklyTarget ?? 1;
      for (let week = weekStartOf(start); week <= end; week = addDays(week, 7)) {
        expected += target;
        done += Math.min(weekCount(logs, week), target);
        if (addDays(week, 6) < today) missed += Math.max(0, target - weekCount(logs, week));
      }
    } else {
      for (const date of scheduledDates(habit, start, end)) {
        const state = dayState(habit, logs, date, today);
        if (state === 'done') {
          done += 1;
          expected += 1;
        } else if (state === 'skipped') {
          skipped += 1;
        } else {
          expected += 1;
          if (state === 'missed') missed += 1;
        }
      }
    }
  }
  return {
    done,
    expected,
    skipped,
    missed,
    percent: expected === 0 ? null : roundTenth((done / expected) * 100),
  };
}

/** Combined rate for several habits. Days count once each, so a busy habit does not dominate. */
export function combinedPercent(stats: readonly PeriodStats[]): number | null {
  const expected = stats.reduce((sum, item) => sum + item.expected, 0);
  if (expected === 0) return null;
  const done = stats.reduce((sum, item) => sum + item.done, 0);
  return roundTenth((done / expected) * 100);
}

/** Past scheduled days with no record, newest first. Times-a-week habits list the weeks that fell short. */
export function missedDates(
  habit: Schedule,
  logs: LogsByDate,
  today: string,
  limit: number,
): string[] {
  const result: string[] = [];
  if (habit.kind === 'weekly_count') {
    const target = habit.weeklyTarget ?? 1;
    for (let week = weekStartOf(lastDay(habit, today)); week >= weekStartOf(habit.startDate);) {
      if (addDays(week, 6) < today && weekCount(logs, week) < target) result.push(week);
      if (result.length >= limit) break;
      week = addDays(week, -7);
    }
    return result;
  }
  const dates = scheduledDates(habit, habit.startDate, lastDay(habit, today));
  for (let index = dates.length - 1; index >= 0 && result.length < limit; index -= 1) {
    const date = dates[index] as string;
    if (dayState(habit, logs, date, today) === 'missed') result.push(date);
  }
  return result;
}

export interface TodayStatus {
  /** Needs a check-in today. */
  due: boolean;
  state: DayState;
  /** Times-a-week habits: check-ins so far this week. */
  weekDone: number | null;
}

/** What today asks of the habit. A times-a-week habit is due until its target is met. */
export function todayStatus(habit: Schedule, logs: LogsByDate, today: string): TodayStatus {
  const active = today >= habit.startDate && (habit.endDate === null || today <= habit.endDate);
  if (habit.kind === 'weekly_count') {
    const weekDone = weekCount(logs, weekStartOf(today));
    const doneToday = logs.get(today) === 'done';
    const met = weekDone >= (habit.weeklyTarget ?? 1);
    return {
      due: active && !met && !doneToday,
      state: doneToday ? 'done' : active ? 'due' : 'off',
      weekDone,
    };
  }
  const state = dayState(habit, logs, today, today);
  return { due: state === 'due', state, weekDone: null };
}

const DAY_LETTERS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** A short, readable description of the schedule. */
export function describeSchedule(habit: Schedule): string {
  switch (habit.kind) {
    case 'daily':
      return 'Every day';
    case 'weekdays': {
      const days = [...habit.weekdays].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
      if (days.length === 5 && !days.includes(0) && !days.includes(6)) return 'Weekdays';
      if (days.length === 2 && days.includes(0) && days.includes(6)) return 'Weekends';
      return days.map((day) => DAY_LETTERS[day]).join(', ');
    }
    case 'interval':
      return `Every ${habit.intervalDays} days`;
    case 'weekly_count':
      return habit.weeklyTarget === 1 ? 'Once a week' : `${habit.weeklyTarget} times a week`;
  }
}
