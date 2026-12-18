import { create } from 'zustand';
import type { BlockInput, TaskBlock } from '../../../shared/blocks';
import { blockEnd } from '../../../shared/blocks';
import { dateFromKey } from '../../../shared/dates';
import { errorMessage, unwrap } from '../lib/api';
import { formatShortDate } from '../lib/datetime';
import { useToasts } from './toasts';

interface BlockState {
  status: 'loading' | 'ready' | 'error';
  error: string | null;
  blocks: TaskBlock[];
  load: () => Promise<void>;
  /** Sets aside time for a task, or moves its time. Offers Undo. */
  plan: (input: BlockInput, options?: { quiet?: boolean }) => Promise<boolean>;
  /** Removes a task's planned time. Offers Undo. */
  unplan: (taskId: string, options?: { quiet?: boolean }) => Promise<boolean>;
}

/**
 * A renderer-side copy of the planned time in SQLite. A change goes to the main process and the
 * copy is then read back.
 */
export const useBlocks = create<BlockState>((set, get) => {
  let latestRead = 0;

  const read = async () => {
    const ticket = ++latestRead;
    const blocks = await unwrap(window.ascend.blocks.list());
    if (ticket === latestRead) set({ blocks, status: 'ready', error: null });
  };

  const push = useToasts.getState;

  return {
    status: 'loading',
    error: null,
    blocks: [],

    load: async () => {
      if (get().status === 'error') set({ status: 'loading' });
      try {
        await read();
      } catch (error) {
        set({ status: 'error', error: errorMessage(error) });
      }
    },

    plan: async (input, options) => {
      const previous = get().blocks.find((block) => block.taskId === input.taskId) ?? null;
      try {
        await unwrap(window.ascend.blocks.set(input));
      } catch (error) {
        push().push({ tone: 'error', title: 'Time not planned', detail: errorMessage(error) });
        await read().catch(() => {});
        return false;
      }
      await read().catch((error: unknown) =>
        set({ status: 'error', error: `Your change was saved. ${errorMessage(error)}` }),
      );
      if (!options?.quiet) {
        push().push({
          tone: 'success',
          title: 'Time planned',
          detail: `${formatShortDate(dateFromKey(input.date))}, ${input.start}–${blockEnd({
            start: input.start,
            minutes: input.minutes,
          })}`,
          action: {
            label: 'Undo',
            run: () =>
              void (previous
                ? get().plan(
                    {
                      taskId: previous.taskId,
                      date: previous.date,
                      start: previous.start,
                      minutes: previous.minutes,
                    },
                    { quiet: true },
                  )
                : get().unplan(input.taskId, { quiet: true })),
          },
        });
      }
      return true;
    },

    unplan: async (taskId, options) => {
      const previous = get().blocks.find((block) => block.taskId === taskId) ?? null;
      try {
        await unwrap(window.ascend.blocks.clear(taskId));
      } catch (error) {
        push().push({ tone: 'error', title: 'Plan not removed', detail: errorMessage(error) });
        await read().catch(() => {});
        return false;
      }
      await read().catch((error: unknown) =>
        set({ status: 'error', error: `Your change was saved. ${errorMessage(error)}` }),
      );
      if (previous && !options?.quiet) {
        push().push({
          tone: 'info',
          title: 'Planned time removed',
          action: {
            label: 'Undo',
            run: () =>
              void get().plan(
                {
                  taskId: previous.taskId,
                  date: previous.date,
                  start: previous.start,
                  minutes: previous.minutes,
                },
                { quiet: true },
              ),
          },
        });
      }
      return true;
    },
  };
});
