import type { ActivityAction, ActivityEntry } from '../../shared/tasks';
import type { Db } from '../db/database';

const COLUMNS = 'id, entity_id AS taskId, title, action, occurred_at AS occurredAt';

export class ActivityRepository {
  constructor(private readonly db: Db) {}

  recordTask(taskId: string, title: string, action: ActivityAction, at: string) {
    this.db
      .prepare(
        `INSERT INTO activity_logs (entity_type, entity_id, title, action, occurred_at)
         VALUES ('task', ?, ?, ?, ?)`,
      )
      .run(taskId, title, action, at);
  }

  forTask(taskId: string, limit = 100): ActivityEntry[] {
    return this.db
      .prepare(
        `SELECT ${COLUMNS} FROM activity_logs
         WHERE entity_type = 'task' AND entity_id = ? ORDER BY id DESC LIMIT ?`,
      )
      .all(taskId, limit) as ActivityEntry[];
  }

  recent(limit: number): ActivityEntry[] {
    return this.db
      .prepare(
        `SELECT ${COLUMNS} FROM activity_logs WHERE entity_type = 'task' ORDER BY id DESC LIMIT ?`,
      )
      .all(limit) as ActivityEntry[];
  }
}
