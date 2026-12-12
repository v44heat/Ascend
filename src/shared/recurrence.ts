import { addDays, addMonths, dateFromKey, dayOfMonth } from './dates';
import type { Recurrence } from './tasks';

export const WEEKDAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;
export const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

/** Days since Monday, so a week runs Monday to Sunday. */
const sinceMonday = (day: number) => (day + 6) % 7;

/** The next chosen weekday after `date`, in this week or `interval` weeks on. */
function nextWeekday(date: string, weekdays: readonly number[], interval: number): string {
  const here = sinceMonday(dateFromKey(date).getDay());
  const chosen = weekdays.map(sinceMonday).sort((a, b) => a - b);
  const later = chosen.find((day) => day > here);
  if (later !== undefined) return addDays(date, later - here);
  return addDays(date, 7 * interval - here + (chosen[0] ?? 0));
}

/**
 * The due date that follows `dueDate`, or null when the series has ended. Occurrences already in
 * the past are skipped, so finishing a task late schedules the next one for today or later
 * instead of creating a backlog.
 */
export function nextDueDate(
  dueDate: string,
  recurrence: Recurrence,
  anchorDay: number | null,
  today: string,
): string | null {
  const { frequency, interval, weekdays = [], until = null } = recurrence;
  const anchor = anchorDay ?? dayOfMonth(dueDate);
  let next: string;
  if (frequency === 'weekly' && weekdays.length > 0) {
    next = nextWeekday(dueDate, weekdays, interval);
    while (next < today) next = nextWeekday(next, weekdays, interval);
  } else {
    const occurrence = (step: number) =>
      frequency === 'monthly'
        ? addMonths(dueDate, step * interval, anchor)
        : addDays(dueDate, step * interval * (frequency === 'weekly' ? 7 : 1));
    let step = 1;
    while (occurrence(step) < today) step++;
    next = occurrence(step);
  }
  return until && next > until ? null : next;
}

/** The first few occurrences after `dueDate`, as if each one were finished on time. */
export function upcomingDates(
  dueDate: string,
  recurrence: Recurrence,
  anchorDay: number | null,
  count: number,
): string[] {
  const dates: string[] = [];
  let current = dueDate;
  while (dates.length < count) {
    const next = nextDueDate(current, recurrence, anchorDay, current);
    if (!next) break;
    dates.push(next);
    current = next;
  }
  return dates;
}

const plural = (count: number, unit: string) => (count === 1 ? unit : `${unit}s`);

/** A sentence for the schedule, such as "Every 2 weeks on Mon, Wed until 2027-03-01". */
export function describeRecurrence(recurrence: Recurrence): string {
  const { frequency, interval, weekdays = [], until = null } = recurrence;
  const unit = { daily: 'day', weekly: 'week', monthly: 'month' }[frequency];
  const base = interval === 1 ? `Every ${unit}` : `Every ${interval} ${plural(interval, unit)}`;
  const onDays =
    frequency === 'weekly' && weekdays.length > 0
      ? weekdays.length === 5 &&
        [1, 2, 3, 4, 5].every((day) => weekdays.includes(day)) &&
        interval === 1
        ? 'Every weekday'
        : `${base} on ${[...weekdays]
            .sort((a, b) => sinceMonday(a) - sinceMonday(b))
            .map((day) => WEEKDAY_SHORT[day])
            .join(', ')}`
      : base;
  return until ? `${onDays} until ${until}` : onDays;
}
