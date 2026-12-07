import type {
  NotificationEvent,
  NotificationLogEntry,
  Reminder,
  ReminderNotice,
  ReminderSpec,
  ReminderStatus,
} from '../../shared/reminders';
import type { Db } from '../db/database';

interface ReminderRow {
  id: string;
  task_id: string;
  kind: 'offset' | 'custom';
  offset_minutes: number | null;
  custom_date: string | null;
  custom_time: string | null;
  fire_at: string;
  status: ReminderStatus;
  snooze_count: number;
  fired_at: string | null;
}

interface NoticeRow extends ReminderRow {
  task_title: string;
  due_date: string | null;
  due_time: string | null;
  task_status: string;
  task_deleted: string | null;
}

const toSpec = (row: ReminderRow): ReminderSpec =>
  row.kind === 'offset'
    ? { kind: 'offset', offsetMinutes: row.offset_minutes ?? 0 }
    : { kind: 'custom', date: row.custom_date ?? '', time: row.custom_time ?? '' };

const toReminder = (row: ReminderRow): Reminder => ({
  id: row.id,
  taskId: row.task_id,
  spec: toSpec(row),
  fireAt: row.fire_at,
  status: row.status,
  snoozeCount: row.snooze_count,
  firedAt: row.fired_at,
});

const toNotice = (row: NoticeRow): ReminderNotice => ({
  ...toReminder(row),
  taskTitle: row.task_title,
  dueDate: row.due_date,
  dueTime: row.due_time,
});

/** Reminders whose task is neither deleted nor finished. */
const ACTIVE = `t.deleted_at IS NULL AND t.status IN ('pending','in_progress')`;
const NOTICE_SELECT = `SELECT r.*, t.title AS task_title, t.due_date, t.due_time,
    t.status AS task_status, t.deleted_at AS task_deleted
  FROM reminders r JOIN tasks t ON t.id = r.task_id`;

export interface LogInput {
  reminderId: string | null;
  taskId: string | null;
  taskTitle: string;
  event: NotificationEvent;
  scheduledFor: string | null;
  occurredAt: string;
  detail?: string;
}

export class ReminderRepository {
  constructor(private readonly db: Db) {}

  forTask(taskId: string): Reminder[] {
    const rows = this.db
      .prepare('SELECT * FROM reminders WHERE task_id = ? ORDER BY fire_at, rowid')
      .all(taskId) as ReminderRow[];
    return rows.map(toReminder);
  }

  /** Reminders of tasks that have not been deleted. */
  forVisibleTasks(): Reminder[] {
    const rows = this.db
      .prepare(
        `SELECT r.* FROM reminders r JOIN tasks t ON t.id = r.task_id
         WHERE t.deleted_at IS NULL ORDER BY r.fire_at, r.rowid`,
      )
      .all() as ReminderRow[];
    return rows.map(toReminder);
  }

  find(id: string): ReminderNotice | undefined {
    const row = this.db.prepare(`${NOTICE_SELECT} WHERE r.id = ?`).get(id) as NoticeRow | undefined;
    return row && toNotice(row);
  }

  insert(reminder: Reminder, at: string) {
    const { spec } = reminder;
    this.db
      .prepare(
        `INSERT INTO reminders (id, task_id, kind, offset_minutes, custom_date, custom_time,
           fire_at, status, snooze_count, fired_at, created_at, updated_at)
         VALUES (@id, @taskId, @kind, @offset, @date, @time, @fireAt, @status, @snoozeCount,
           @firedAt, @at, @at)`,
      )
      .run({
        id: reminder.id,
        taskId: reminder.taskId,
        kind: spec.kind,
        offset: spec.kind === 'offset' ? spec.offsetMinutes : null,
        date: spec.kind === 'custom' ? spec.date : null,
        time: spec.kind === 'custom' ? spec.time : null,
        fireAt: reminder.fireAt,
        status: reminder.status,
        snoozeCount: reminder.snoozeCount,
        firedAt: reminder.firedAt,
        at,
      });
  }

  delete(id: string) {
    this.db.prepare('DELETE FROM reminders WHERE id = ?').run(id);
  }

  /** Sets when the reminder is due and its state, as one change. */
  schedule(
    id: string,
    fireAt: string,
    status: ReminderStatus,
    snoozeCount: number,
    firedAt: string | null,
    at: string,
  ) {
    this.db
      .prepare(
        `UPDATE reminders SET fire_at = ?, status = ?, snooze_count = ?, fired_at = ?, updated_at = ?
         WHERE id = ?`,
      )
      .run(fireAt, status, snoozeCount, firedAt, at, id);
  }

  setStatus(id: string, status: ReminderStatus, at: string) {
    this.db
      .prepare('UPDATE reminders SET status = ?, updated_at = ? WHERE id = ?')
      .run(status, at, id);
  }

  markFired(id: string, at: string) {
    this.db
      .prepare(`UPDATE reminders SET status = 'fired', fired_at = ?, updated_at = ? WHERE id = ?`)
      .run(at, at, id);
  }

  /** Clears the reminders that are waiting for attention when their task is finished or deleted. */
  dismissFiredForTask(taskId: string, at: string) {
    this.db
      .prepare(
        `UPDATE reminders SET status = 'dismissed', updated_at = ?
         WHERE task_id = ? AND status = 'fired'`,
      )
      .run(at, taskId);
  }

  dismissAllFired(at: string): ReminderNotice[] {
    const waiting = this.attention();
    this.db
      .prepare(`UPDATE reminders SET status = 'dismissed', updated_at = ? WHERE status = 'fired'`)
      .run(at);
    return waiting;
  }

  /** Pending reminders that are due, including those of tasks that no longer need them. */
  duePending(nowIso: string): (ReminderNotice & { taskActive: boolean })[] {
    const rows = this.db
      .prepare(
        `${NOTICE_SELECT} WHERE r.status = 'pending' AND r.fire_at <= ? ORDER BY r.fire_at, r.rowid`,
      )
      .all(nowIso) as NoticeRow[];
    return rows.map((row) => ({
      ...toNotice(row),
      taskActive:
        row.task_deleted === null &&
        (row.task_status === 'pending' || row.task_status === 'in_progress'),
    }));
  }

  nextPendingTime(): string | null {
    const row = this.db
      .prepare(
        `SELECT min(r.fire_at) FROM reminders r JOIN tasks t ON t.id = r.task_id
         WHERE r.status = 'pending' AND ${ACTIVE}`,
      )
      .pluck()
      .get() as string | null;
    return row ?? null;
  }

  hasPending(): boolean {
    return this.nextPendingTime() !== null;
  }

  attention(): ReminderNotice[] {
    const rows = this.db
      .prepare(`${NOTICE_SELECT} WHERE r.status = 'fired' AND ${ACTIVE} ORDER BY r.fired_at DESC`)
      .all() as NoticeRow[];
    return rows.map(toNotice);
  }

  upcoming(limit: number): ReminderNotice[] {
    const rows = this.db
      .prepare(
        `${NOTICE_SELECT} WHERE r.status = 'pending' AND ${ACTIVE}
         ORDER BY r.fire_at, r.rowid LIMIT ?`,
      )
      .all(limit) as NoticeRow[];
    return rows.map(toNotice);
  }

  log(entry: LogInput): number {
    const result = this.db
      .prepare(
        `INSERT INTO notification_logs
           (reminder_id, task_id, task_title, event, scheduled_for, occurred_at, detail)
         VALUES (@reminderId, @taskId, @taskTitle, @event, @scheduledFor, @occurredAt, @detail)`,
      )
      .run({ detail: '', ...entry });
    return Number(result.lastInsertRowid);
  }

  setLogEvent(id: number, event: NotificationEvent, detail: string) {
    this.db
      .prepare('UPDATE notification_logs SET event = ?, detail = ? WHERE id = ?')
      .run(event, detail, id);
  }

  history(limit: number): NotificationLogEntry[] {
    return this.db
      .prepare(
        `SELECT id, reminder_id AS reminderId, task_id AS taskId, task_title AS taskTitle, event,
           scheduled_for AS scheduledFor, occurred_at AS occurredAt, detail
         FROM notification_logs ORDER BY id DESC LIMIT ?`,
      )
      .all(limit) as NotificationLogEntry[];
  }
}
