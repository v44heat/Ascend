import { toDateKey } from '../../shared/dates';
import { type BlockInput, type TaskBlock } from '../../shared/blocks';
import type { Db } from '../db/database';
import { AppError } from '../errors';
import { BlockRepository } from '../repositories/block-repository';

/** Planned work time for tasks. A task has at most one block; setting it again moves it. */
export class BlockService {
  private readonly repository: BlockRepository;

  constructor(
    private readonly db: Db,
    private readonly now: () => Date = () => new Date(),
  ) {
    this.repository = new BlockRepository(db);
  }

  list(): TaskBlock[] {
    return this.repository.list();
  }

  set(input: BlockInput): TaskBlock {
    return this.db.transaction(() => {
      const task = this.db
        .prepare('SELECT status, deleted_at FROM tasks WHERE id = ?')
        .get(input.taskId) as { status: string; deleted_at: string | null } | undefined;
      if (!task || task.deleted_at) throw new AppError('NOT_FOUND', 'That task no longer exists.');
      if (task.status !== 'pending' && task.status !== 'in_progress') {
        throw new AppError('CONFLICT', 'Only a task that is still open can be given planned time.');
      }
      if (input.date < toDateKey(this.now())) {
        throw new AppError('CONFLICT', 'Planned time cannot be set on a day that has passed.');
      }
      this.repository.upsert(input, this.now().toISOString());
      const block = this.repository.find(input.taskId);
      if (!block) throw new AppError('NOT_FOUND', 'The planned time could not be saved.');
      return block;
    })();
  }

  /** Removes a task's planned time. Doing it when there is none is not an error. */
  clear(taskId: string): null {
    this.repository.delete(taskId);
    return null;
  }
}
