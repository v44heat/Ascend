import { z } from 'zod';
import { dateSchema, idSchema, timeSchema } from './fields';

/** Tasks that have a due date but no time are treated as due at this local time. */
export const ALL_DAY_TIME = '09:00';
export const MAX_REMINDERS_PER_TASK = 10;
/** A reminder delivered later than this after its time counts as missed. */
export const MISSED_AFTER_MINUTES = 5;
export const MAX_SNOOZE_MINUTES = 7 * 24 * 60;
export const MAX_OFFSET_MINUTES = 30 * 24 * 60;

export const OFFSET_PRESETS = [
  { minutes: 0, label: 'At the deadline' },
  { minutes: 5, label: '5 minutes before' },
  { minutes: 15, label: '15 minutes before' },
  { minutes: 30, label: '30 minutes before' },
  { minutes: 60, label: '1 hour before' },
  { minutes: 120, label: '2 hours before' },
  { minutes: 1440, label: '1 day before' },
  { minutes: 2880, label: '2 days before' },
] as const;

export const reminderSpecSchema = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('offset'),
    offsetMinutes: z.int().min(0).max(MAX_OFFSET_MINUTES),
  }),
  z.strictObject({ kind: z.literal('custom'), date: dateSchema, time: timeSchema }),
]);
export type ReminderSpec = z.infer<typeof reminderSpecSchema>;

export const remindersField = z.array(reminderSpecSchema).max(MAX_REMINDERS_PER_TASK);

export const snoozeSchema = z.strictObject({
  id: idSchema,
  minutes: z.int().min(1).max(MAX_SNOOZE_MINUTES),
});

export type ReminderStatus = 'pending' | 'fired' | 'dismissed';

export interface Reminder {
  id: string;
  taskId: string;
  spec: ReminderSpec;
  /** When the reminder is next due, as a UTC timestamp. */
  fireAt: string;
  status: ReminderStatus;
  snoozeCount: number;
  firedAt: string | null;
}

/** A reminder together with the task it belongs to. */
export interface ReminderNotice extends Reminder {
  taskTitle: string;
  dueDate: string | null;
  dueTime: string | null;
}

export type NotificationEvent = 'delivered' | 'missed' | 'unavailable' | 'snoozed' | 'dismissed';

export interface NotificationLogEntry {
  id: number;
  reminderId: string | null;
  taskId: string | null;
  taskTitle: string;
  event: NotificationEvent;
  scheduledFor: string | null;
  occurredAt: string;
  detail: string;
}

export interface ReminderSnapshot {
  /** Reminders that have gone off and are waiting for you to snooze or dismiss them. */
  attention: ReminderNotice[];
  upcoming: ReminderNotice[];
  history: NotificationLogEntry[];
}

export function specKey(spec: ReminderSpec): string {
  return spec.kind === 'offset' ? `o:${spec.offsetMinutes}` : `c:${spec.date}T${spec.time}`;
}

function localMoment(date: string, time: string): Date {
  const [year, month, day] = date.split('-').map(Number) as [number, number, number];
  const [hours, minutes] = time.split(':').map(Number) as [number, number];
  return new Date(year, month - 1, day, hours, minutes);
}

/**
 * When a reminder is due, or null when it cannot be worked out (an offset on a task without a due
 * date). Whole days are subtracted on the calendar so "1 day before" stays at the same clock time
 * across a daylight saving change.
 */
export function reminderMoment(
  spec: ReminderSpec,
  task: { dueDate: string | null; dueTime: string | null },
): Date | null {
  if (spec.kind === 'custom') return localMoment(spec.date, spec.time);
  if (!task.dueDate) return null;
  const due = localMoment(task.dueDate, task.dueTime ?? ALL_DAY_TIME);
  const days = Math.floor(spec.offsetMinutes / 1440);
  due.setDate(due.getDate() - days);
  return new Date(due.getTime() - (spec.offsetMinutes % 1440) * 60_000);
}

export function describeOffset(minutes: number): string {
  const preset = OFFSET_PRESETS.find((candidate) => candidate.minutes === minutes);
  if (preset) return preset.label;
  if (minutes % 1440 === 0) return `${minutes / 1440} days before`;
  if (minutes % 60 === 0) return `${minutes / 60} hours before`;
  return `${minutes} minutes before`;
}

/** Rules that involve the reminders and the task's due date together. */
export function reminderProblems(task: { dueDate: string | null }, reminders: ReminderSpec[]) {
  if (!task.dueDate && reminders.some((reminder) => reminder.kind === 'offset')) {
    return 'Add a due date to set reminders relative to it.';
  }
  return null;
}
