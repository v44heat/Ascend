import {
  describeOffset,
  type ReminderNotice,
  type ReminderSpec,
} from '../../../../shared/reminders';
import { dateFromKey } from '../../../../shared/dates';

export const formatMoment = (iso: string) =>
  new Date(iso).toLocaleString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });

export const formatDay = (key: string) =>
  dateFromKey(key).toLocaleDateString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });

export function describeSpec(spec: ReminderSpec): string {
  return spec.kind === 'offset'
    ? describeOffset(spec.offsetMinutes)
    : `On ${formatDay(spec.date)} at ${spec.time}`;
}

/** How a reminder relates to its task, for lists: "1 hour before" or "At 17:30". */
export function describeNotice(notice: ReminderNotice): string {
  return describeSpec(notice.spec);
}

export const SNOOZE_CHOICES = [
  { label: '10 minutes', minutes: 10 },
  { label: '1 hour', minutes: 60 },
  { label: '3 hours', minutes: 180 },
] as const;

/** Minutes from now until 09:00 tomorrow. */
export function minutesUntilTomorrowMorning(now: Date): number {
  const morning = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 9, 0);
  return Math.max(1, Math.round((morning.getTime() - now.getTime()) / 60_000));
}
