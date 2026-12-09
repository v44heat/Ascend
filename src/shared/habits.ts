import { z } from 'zod';
import { dateSchema, idSchema } from './fields';

export const HABIT_LIMITS = {
  name: 120,
  description: 2000,
  note: 500,
  intervalMax: 365,
  habits: 100,
} as const;

export const HABIT_KINDS = ['daily', 'weekdays', 'interval', 'weekly_count'] as const;
export type HabitKind = (typeof HABIT_KINDS)[number];

/** Day numbers follow `Date.getDay()`: 0 is Sunday and 6 is Saturday. */
export const WEEKDAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

const nameSchema = z
  .string()
  .trim()
  .min(1, 'Enter a name.')
  .max(HABIT_LIMITS.name, `Keep the name under ${HABIT_LIMITS.name} characters.`);

/** How often a habit is expected. The unused fields are `null`. */
export const habitInputSchema = z
  .strictObject({
    name: nameSchema,
    description: z.string().max(HABIT_LIMITS.description, 'The description is too long.'),
    kind: z.enum(HABIT_KINDS),
    /** `weekdays`: the days of the week, 0 to 6. */
    weekdays: z.array(z.int().min(0).max(6)).max(7),
    /** `interval`: every this many days, counted from the start date. */
    intervalDays: z.int().min(2).max(HABIT_LIMITS.intervalMax).nullable(),
    /** `weekly_count`: this many times in a week, on any days. */
    weeklyTarget: z.int().min(1).max(7).nullable(),
    startDate: dateSchema,
    endDate: dateSchema.nullable(),
  })
  .superRefine((habit, context) => {
    const issue = (path: string, message: string) =>
      context.addIssue({ code: 'custom', path: [path], message });
    if (habit.kind === 'weekdays') {
      if (habit.weekdays.length === 0) issue('weekdays', 'Choose at least one day.');
      if (new Set(habit.weekdays).size !== habit.weekdays.length) {
        issue('weekdays', 'Each day can be chosen once.');
      }
    } else if (habit.weekdays.length > 0) {
      issue('weekdays', 'Days only apply to a weekday schedule.');
    }
    if (habit.kind === 'interval') {
      if (habit.intervalDays === null) issue('intervalDays', 'Enter the number of days.');
    } else if (habit.intervalDays !== null) {
      issue('intervalDays', 'Days between only apply to an interval schedule.');
    }
    if (habit.kind === 'weekly_count') {
      if (habit.weeklyTarget === null) issue('weeklyTarget', 'Enter how many times a week.');
    } else if (habit.weeklyTarget !== null) {
      issue('weeklyTarget', 'A weekly target only applies to a times-a-week schedule.');
    }
    if (habit.endDate && habit.endDate < habit.startDate) {
      issue('endDate', 'The end date is before the start date.');
    }
  });
export type HabitInput = z.infer<typeof habitInputSchema>;
export const habitUpdateSchema = z.strictObject({ id: idSchema, input: habitInputSchema });
export const habitArchiveSchema = z.strictObject({ id: idSchema, archived: z.boolean() });

export const LOG_STATUSES = ['done', 'skipped'] as const;
export type LogStatus = (typeof LOG_STATUSES)[number];

/** Records one day for one habit. A day with no record is simply not recorded. */
export const checkInSchema = z.strictObject({
  habitId: idSchema,
  date: dateSchema,
  status: z.enum(LOG_STATUSES),
  note: z.string().trim().max(HABIT_LIMITS.note, 'Keep the note shorter.'),
});
export type CheckInInput = z.infer<typeof checkInSchema>;
export const clearCheckInSchema = z.strictObject({ habitId: idSchema, date: dateSchema });

export interface Habit extends HabitInput {
  id: string;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface HabitLog {
  habitId: string;
  date: string;
  status: LogStatus;
  note: string;
}

export interface HabitsSnapshot {
  habits: Habit[];
  logs: HabitLog[];
}
