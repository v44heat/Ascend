import type { Habit, HabitInput, HabitLog, LogStatus } from '../../shared/habits';
import type { Db } from '../db/database';

interface HabitRow {
  id: string;
  name: string;
  description: string;
  kind: Habit['kind'];
  weekday_mask: number;
  interval_days: number | null;
  weekly_target: number | null;
  start_date: string;
  end_date: string | null;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
}

const maskOf = (weekdays: readonly number[]) =>
  weekdays.reduce((mask, day) => mask | (1 << day), 0);
const weekdaysOf = (mask: number) =>
  [0, 1, 2, 3, 4, 5, 6].filter((day) => (mask & (1 << day)) !== 0);

const toHabit = (row: HabitRow): Habit => ({
  id: row.id,
  name: row.name,
  description: row.description,
  kind: row.kind,
  weekdays: weekdaysOf(row.weekday_mask),
  intervalDays: row.interval_days,
  weeklyTarget: row.weekly_target,
  startDate: row.start_date,
  endDate: row.end_date,
  archived: row.archived_at !== null,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

export class HabitRepository {
  constructor(private readonly db: Db) {}

  list(): Habit[] {
    return (
      this.db.prepare('SELECT * FROM habits ORDER BY created_at, rowid').all() as HabitRow[]
    ).map(toHabit);
  }

  find(id: string): Habit | undefined {
    const row = this.db.prepare('SELECT * FROM habits WHERE id = ?').get(id) as
      HabitRow | undefined;
    return row ? toHabit(row) : undefined;
  }

  count(): number {
    return (this.db.prepare('SELECT COUNT(*) AS n FROM habits').get() as { n: number }).n;
  }

  insert(id: string, input: HabitInput, at: string) {
    this.db
      .prepare(
        `INSERT INTO habits (id, name, description, kind, weekday_mask, interval_days,
           weekly_target, start_date, end_date, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        id,
        input.name,
        input.description,
        input.kind,
        maskOf(input.weekdays),
        input.intervalDays,
        input.weeklyTarget,
        input.startDate,
        input.endDate,
        at,
        at,
      );
  }

  update(id: string, input: HabitInput, at: string) {
    this.db
      .prepare(
        `UPDATE habits SET name = ?, description = ?, kind = ?, weekday_mask = ?, interval_days = ?,
           weekly_target = ?, start_date = ?, end_date = ?, updated_at = ? WHERE id = ?`,
      )
      .run(
        input.name,
        input.description,
        input.kind,
        maskOf(input.weekdays),
        input.intervalDays,
        input.weeklyTarget,
        input.startDate,
        input.endDate,
        at,
        id,
      );
  }

  setArchived(id: string, archived: boolean, at: string) {
    this.db
      .prepare('UPDATE habits SET archived_at = ?, updated_at = ? WHERE id = ?')
      .run(archived ? at : null, at, id);
  }

  delete(id: string) {
    this.db.prepare('DELETE FROM habits WHERE id = ?').run(id);
  }

  logs(): HabitLog[] {
    return this.db
      .prepare(
        `SELECT habit_id AS habitId, log_date AS date, status, note
         FROM habit_logs ORDER BY log_date, id`,
      )
      .all() as HabitLog[];
  }

  upsertLog(habitId: string, date: string, status: LogStatus, note: string, at: string) {
    this.db
      .prepare(
        `INSERT INTO habit_logs (habit_id, log_date, status, note, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT (habit_id, log_date)
         DO UPDATE SET status = excluded.status, note = excluded.note, updated_at = excluded.updated_at`,
      )
      .run(habitId, date, status, note, at, at);
  }

  deleteLog(habitId: string, date: string) {
    this.db
      .prepare('DELETE FROM habit_logs WHERE habit_id = ? AND log_date = ?')
      .run(habitId, date);
  }
}
