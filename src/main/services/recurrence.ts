import { addDays, addMonths, dayOfMonth } from '../../shared/dates';
import type { Recurrence } from '../../shared/tasks';

/**
 * The due date that follows `dueDate`. Occurrences already in the past are skipped, so finishing
 * a task late schedules the next one for today or later instead of creating a backlog.
 */
export function nextDueDate(
  dueDate: string,
  recurrence: Recurrence,
  anchorDay: number | null,
  today: string,
): string {
  const { frequency, interval } = recurrence;
  const anchor = anchorDay ?? dayOfMonth(dueDate);
  const occurrence = (step: number) =>
    frequency === 'monthly'
      ? addMonths(dueDate, step * interval, anchor)
      : addDays(dueDate, step * interval * (frequency === 'weekly' ? 7 : 1));

  let step = 1;
  while (occurrence(step) < today) step++;
  return occurrence(step);
}
