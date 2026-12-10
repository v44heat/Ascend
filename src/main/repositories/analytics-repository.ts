import type { Db } from '../db/database';

/** Read-only queries for analytics. Nothing here changes data. */
export class AnalyticsRepository {
  constructor(private readonly db: Db) {}

  /** Completions that still stand, between two UTC instants (end excluded). */
  completions(from: string, to: string): { completedAt: string; dueDate: string | null }[] {
    return this.db
      .prepare(
        `SELECT completed_at AS completedAt, due_date AS dueDate FROM task_completions
         WHERE reverted_at IS NULL AND completed_at >= ? AND completed_at < ?`,
      )
      .all(from, to) as { completedAt: string; dueDate: string | null }[];
  }

  created(from: string, to: string): string[] {
    return this.db
      .prepare('SELECT created_at FROM tasks WHERE created_at >= ? AND created_at < ?')
      .pluck()
      .all(from, to) as string[];
  }

  /** UTC instants of the earliest task, completion, milestone completion and habit record. */
  earliest(): { instants: string[]; days: string[] } {
    const one = (sql: string) => this.db.prepare(sql).pluck().get() as string | null;
    return {
      instants: [
        one('SELECT MIN(created_at) FROM tasks'),
        one('SELECT MIN(completed_at) FROM task_completions WHERE reverted_at IS NULL'),
        one('SELECT MIN(completed_at) FROM milestones'),
      ].filter((value): value is string => value !== null),
      days: [
        one('SELECT MIN(log_date) FROM habit_logs'),
        one('SELECT MIN(start_date) FROM habits WHERE archived_at IS NULL'),
      ].filter((value): value is string => value !== null),
    };
  }

  /** Current task counts by status. Deleted tasks are not counted. */
  statuses(): Record<string, number> {
    const rows = this.db
      .prepare('SELECT status, COUNT(*) AS n FROM tasks WHERE deleted_at IS NULL GROUP BY status')
      .all() as { status: string; n: number }[];
    return Object.fromEntries(rows.map((row) => [row.status, row.n]));
  }

  /** Open tasks by due date: overdue, due on `today`, and without a date. */
  outstanding(today: string): { overdue: number; dueToday: number; undated: number } {
    return this.db
      .prepare(
        `SELECT
           COALESCE(SUM(due_date < @today), 0)  AS overdue,
           COALESCE(SUM(due_date = @today), 0)  AS dueToday,
           COALESCE(SUM(due_date IS NULL), 0)   AS undated
         FROM tasks
         WHERE deleted_at IS NULL AND status IN ('pending','in_progress')`,
      )
      .get({ today }) as { overdue: number; dueToday: number; undated: number };
  }
}
