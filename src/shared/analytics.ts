import { z } from 'zod';
import { daysBetween, isDateKey } from './dates';
import { weekStartOf } from './habit-stats';
import type { HabitKind } from './habits';

/** The longest range that can be asked for, in days. */
export const MAX_RANGE_DAYS = 3660;

const dateKey = z.string().refine(isDateKey, 'Use a valid date.');

/**
 * The days to report on. `from: null` starts at the first record ASCEND holds. A range is never
 * longer than ten years, and days after today are left off because they have no history.
 */
export const analyticsRangeSchema = z
  .strictObject({ from: dateKey.nullable(), to: dateKey })
  .superRefine((range, context) => {
    if (range.from === null) return;
    if (range.from > range.to) {
      context.addIssue({ code: 'custom', path: ['from'], message: 'The start is after the end.' });
    } else if (daysBetween(range.from, range.to) >= MAX_RANGE_DAYS) {
      context.addIssue({ code: 'custom', path: ['from'], message: 'Choose a shorter range.' });
    }
  });
export type AnalyticsRange = z.infer<typeof analyticsRangeSchema>;

/** One day of task history. */
export interface DailyPoint {
  date: string;
  /** Tasks completed that day. Completions that were later reopened are not counted. */
  completed: number;
  /** Of those, completed on or before their due date. */
  onTime: number;
  /** Tasks created that day. */
  created: number;
}

export interface Outstanding {
  /** Pending or in progress. */
  open: number;
  pending: number;
  inProgress: number;
  dueToday: number;
  overdue: number;
  /** Open tasks without a due date. */
  undated: number;
}

export interface StatusCounts {
  pending: number;
  in_progress: number;
  completed: number;
  cancelled: number;
}

export interface ProjectComparison {
  id: string;
  title: string;
  goalTitle: string | null;
  progress: number;
  done: number;
  total: number;
  overdue: number;
  weighted: boolean;
}

export interface HabitConsistency {
  id: string;
  name: string;
  kind: HabitKind;
  /** How closely the schedule was kept over the range, or `null` if nothing was expected. */
  percent: number | null;
  done: number;
  expected: number;
  skipped: number;
  missed: number;
  currentStreak: number;
  longestStreak: number;
  streakUnit: 'day' | 'week';
  /** Rate per week, oldest first, for the most recent weeks of the range. */
  weeks: { start: string; percent: number | null }[];
}

export interface AnalyticsReport {
  /** The days actually reported on, after the start was resolved and the end limited to today. */
  range: { from: string; to: string };
  today: string;
  /** Task history inside the range, one entry for every day. */
  daily: DailyPoint[];
  totals: {
    completed: number;
    onTime: number;
    /** Completed after the due date. */
    late: number;
    /** Completed with no due date. */
    undated: number;
    created: number;
    milestonesCompleted: number;
  };
  /** Right now, whatever the range. */
  outstanding: Outstanding;
  /** Right now, whatever the range. */
  statuses: StatusCounts;
  /** Right now, whatever the range. */
  projects: ProjectComparison[];
  habits: HabitConsistency[];
  habitOverall: number | null;
}

// ---------------------------------------------------------------------------------------------
// Aggregation. Pure, so it is tested without a screen.
// ---------------------------------------------------------------------------------------------

export interface Bucket {
  /** The week's Monday (`YYYY-MM-DD`) or the month (`YYYY-MM`). */
  key: string;
  completed: number;
  onTime: number;
  created: number;
}

function bucketBy(daily: readonly DailyPoint[], keyOf: (date: string) => string): Bucket[] {
  const buckets = new Map<string, Bucket>();
  for (const point of daily) {
    const key = keyOf(point.date);
    const bucket = buckets.get(key) ?? { key, completed: 0, onTime: 0, created: 0 };
    bucket.completed += point.completed;
    bucket.onTime += point.onTime;
    bucket.created += point.created;
    buckets.set(key, bucket);
  }
  return [...buckets.values()].sort((a, b) => a.key.localeCompare(b.key));
}

/** Completions per week, weeks starting on Monday. The first and last weeks may be partial. */
export const byWeek = (daily: readonly DailyPoint[]) => bucketBy(daily, weekStartOf);

/** Completions per calendar month. */
export const byMonth = (daily: readonly DailyPoint[]) =>
  bucketBy(daily, (date) => date.slice(0, 7));

/** The share of completed tasks that were finished on time, or `null` with nothing to judge. */
export function onTimeRate(totals: { completed: number; onTime: number; undated: number }) {
  const judged = totals.completed - totals.undated;
  return judged <= 0 ? null : Math.round((totals.onTime / judged) * 1000) / 10;
}
