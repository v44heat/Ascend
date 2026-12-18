import type { BlockInput, TaskBlock } from '../../shared/blocks';
import type { Db } from '../db/database';

interface BlockRow {
  task_id: string;
  block_date: string;
  start_time: string;
  minutes: number;
  updated_at: string;
}

const toBlock = (row: BlockRow): TaskBlock => ({
  taskId: row.task_id,
  date: row.block_date,
  start: row.start_time,
  minutes: row.minutes,
  updatedAt: row.updated_at,
});

export class BlockRepository {
  constructor(private readonly db: Db) {}

  /** Blocks of tasks that have not been deleted, earliest first. */
  list(): TaskBlock[] {
    return (
      this.db
        .prepare(
          `SELECT b.* FROM task_blocks b JOIN tasks t ON t.id = b.task_id
           WHERE t.deleted_at IS NULL ORDER BY b.block_date, b.start_time, b.task_id`,
        )
        .all() as BlockRow[]
    ).map(toBlock);
  }

  find(taskId: string): TaskBlock | undefined {
    const row = this.db.prepare('SELECT * FROM task_blocks WHERE task_id = ?').get(taskId) as
      BlockRow | undefined;
    return row ? toBlock(row) : undefined;
  }

  upsert(block: BlockInput, at: string): void {
    this.db
      .prepare(
        `INSERT INTO task_blocks (task_id, block_date, start_time, minutes, updated_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(task_id) DO UPDATE SET block_date = excluded.block_date,
           start_time = excluded.start_time, minutes = excluded.minutes, updated_at = excluded.updated_at`,
      )
      .run(block.taskId, block.date, block.start, block.minutes, at);
  }

  delete(taskId: string): boolean {
    return this.db.prepare('DELETE FROM task_blocks WHERE task_id = ?').run(taskId).changes > 0;
  }
}
