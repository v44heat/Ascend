import {
  MISSED_AFTER_MINUTES,
  type ReminderNotice,
  type ReminderSnapshot,
} from '../../shared/reminders';
import type { Db } from '../db/database';
import { AppError } from '../errors';
import { ReminderRepository } from '../repositories/reminder-repository';

export interface DueReminder extends ReminderNotice {
  logId: number;
  /** True when it is being delivered long after its time, for example after a restart. */
  missed: boolean;
}

/**
 * What happens to a reminder once it is due, and what the person can do about it. Time is passed
 * in, so the rules can be tested without waiting.
 */
export class ReminderService {
  private readonly reminders: ReminderRepository;

  constructor(
    private readonly db: Db,
    private readonly now: () => Date = () => new Date(),
  ) {
    this.reminders = new ReminderRepository(db);
  }

  snapshot(): ReminderSnapshot {
    return {
      attention: this.reminders.attention(),
      upcoming: this.reminders.upcoming(200),
      history: this.reminders.history(200),
    };
  }

  /**
   * Marks every due reminder as fired and records it, in one transaction, so a reminder is
   * reported exactly once even if the app is restarted straight afterwards. Reminders of tasks that
   * were finished or deleted in the meantime are quietly closed.
   */
  collectDue(): DueReminder[] {
    return this.db.transaction(() => {
      const now = this.now();
      const at = now.toISOString();
      const due: DueReminder[] = [];
      for (const { taskActive, ...reminder } of this.reminders.duePending(at)) {
        if (!taskActive) {
          this.reminders.setStatus(reminder.id, 'dismissed', at);
          continue;
        }
        const lateMinutes = (now.getTime() - new Date(reminder.fireAt).getTime()) / 60_000;
        const missed = lateMinutes > MISSED_AFTER_MINUTES;
        this.reminders.markFired(reminder.id, at);
        const logId = this.reminders.log({
          reminderId: reminder.id,
          taskId: reminder.taskId,
          taskTitle: reminder.taskTitle,
          event: missed ? 'missed' : 'delivered',
          scheduledFor: reminder.fireAt,
          occurredAt: at,
          detail: missed ? `Due ${describeLateness(lateMinutes)} ago.` : '',
        });
        due.push({ ...reminder, status: 'fired', firedAt: at, logId, missed });
      }
      return due;
    })();
  }

  /** The next time something is due, or null when nothing is waiting. */
  nextDueAt(): Date | null {
    const next = this.reminders.nextPendingTime();
    return next ? new Date(next) : null;
  }

  hasPending(): boolean {
    return this.reminders.hasPending();
  }

  /** Records that the system could not show a notification. The reminder stays in the app. */
  markUndelivered(logIds: number[], detail: string) {
    this.db.transaction(() => {
      for (const id of logIds) this.reminders.setLogEvent(id, 'unavailable', detail);
    })();
  }

  snooze(id: string, minutes: number): ReminderNotice {
    return this.db.transaction(() => {
      const reminder = this.require(id);
      if (reminder.status === 'dismissed') {
        throw new AppError('CONFLICT', 'That reminder has already been dismissed.');
      }
      const now = this.now();
      const at = now.toISOString();
      const until = new Date(now.getTime() + minutes * 60_000).toISOString();
      this.reminders.schedule(id, until, 'pending', reminder.snoozeCount + 1, reminder.firedAt, at);
      this.logAction(reminder, 'snoozed', at, `Snoozed for ${describeLateness(minutes)}.`);
      return this.require(id);
    })();
  }

  dismiss(id: string): ReminderNotice {
    return this.db.transaction(() => {
      const reminder = this.require(id);
      if (reminder.status !== 'dismissed') {
        const at = this.now().toISOString();
        this.reminders.setStatus(id, 'dismissed', at);
        this.logAction(reminder, 'dismissed', at, '');
      }
      return this.require(id);
    })();
  }

  dismissAll(): null {
    this.db.transaction(() => {
      const at = this.now().toISOString();
      for (const reminder of this.reminders.dismissAllFired(at)) {
        this.logAction(reminder, 'dismissed', at, '');
      }
    })();
    return null;
  }

  private require(id: string): ReminderNotice {
    const reminder = this.reminders.find(id);
    if (!reminder) throw new AppError('NOT_FOUND', 'That reminder no longer exists.');
    return reminder;
  }

  private logAction(
    reminder: ReminderNotice,
    event: 'snoozed' | 'dismissed',
    at: string,
    detail: string,
  ) {
    this.reminders.log({
      reminderId: reminder.id,
      taskId: reminder.taskId,
      taskTitle: reminder.taskTitle,
      event,
      scheduledFor: reminder.fireAt,
      occurredAt: at,
      detail,
    });
  }
}

function describeLateness(minutes: number): string {
  if (minutes < 60) return `${Math.round(minutes)} minutes`;
  if (minutes < 2880) return `${Math.round(minutes / 60)} hours`;
  return `${Math.round(minutes / 1440)} days`;
}
