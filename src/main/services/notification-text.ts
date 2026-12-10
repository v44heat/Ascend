import { dateFromKey, daysBetween, toDateKey } from '../../shared/dates';
import type { ReminderNotice } from '../../shared/reminders';

export interface NotificationContent {
  title: string;
  body: string;
}

function whenDue(notice: ReminderNotice, now: Date): string | null {
  if (!notice.dueDate) return null;
  const today = toDateKey(now);
  const offset = daysBetween(today, notice.dueDate);
  let day: string;
  if (offset === 0) day = 'today';
  else if (offset === 1) day = 'tomorrow';
  else if (offset === -1) day = 'yesterday';
  else {
    day = dateFromKey(notice.dueDate).toLocaleDateString(undefined, {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    });
  }
  return notice.dueTime ? `${day} at ${notice.dueTime}` : day;
}

export function singleNotification(notice: ReminderNotice, now: Date): NotificationContent {
  const due = whenDue(notice, now);
  const body = due ? `Due ${due}` : 'Reminder';
  return { title: notice.taskTitle, body };
}

/** Several reminders that fired together appear as one notification instead of a burst. */
export function groupedNotification(
  notices: ReminderNotice[],
  missed: boolean,
): NotificationContent {
  const count = notices.length;
  const titles = [...new Set(notices.map((notice) => notice.taskTitle))];
  const shown = titles.slice(0, 3).join(', ');
  const more = titles.length > 3 ? ` and ${titles.length - 3} more` : '';
  return {
    title: missed
      ? `${count} reminder${count === 1 ? '' : 's'} missed while ASCEND was not running`
      : `${count} reminders are due`,
    body: `${shown}${more}`,
  };
}

/** Used when the person chose not to show task names in notifications. */
export function privateNotification(count: number, missed: boolean): NotificationContent {
  return {
    title: 'ASCEND',
    body: missed
      ? `${count} reminder${count === 1 ? '' : 's'} came due while ASCEND was not running.`
      : count === 1
        ? 'A reminder is due.'
        : `${count} reminders are due.`,
  };
}
