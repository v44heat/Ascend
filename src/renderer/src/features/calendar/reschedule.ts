import { useState, type DragEvent } from 'react';
import { addDays } from '../../../../shared/dates';
import { useCalendar } from '../../stores/calendar';
import { useBlocks } from '../../stores/blocks';
import { useTasks } from '../../stores/tasks';
import { BLOCK_LIMITS, fromMinutes, toMinutes } from '../../../../shared/blocks';

export const TASK_MIME = 'application/x-ascend-task';
/** A planned block being dragged: moves its time, never the deadline. */
export const BLOCK_MIME = 'application/x-ascend-block';

/** Moves a task's deadline to a day, highlights it for a moment and keeps keyboard focus on it. */
export async function moveDeadline(taskId: string, date: string, refocus = false): Promise<void> {
  const { tasks, reschedule } = useTasks.getState();
  const task = tasks.find((item) => item.id === taskId);
  if (!task?.dueDate || task.dueDate === date) return;
  if (!(await reschedule(task, date))) return;
  useCalendar.getState().flash(taskId);
  if (refocus) {
    requestAnimationFrame(() =>
      document.querySelector<HTMLElement>(`[data-event="deadline:${taskId}"]`)?.focus(),
    );
  }
}

export function shiftDeadline(taskId: string, days: number): Promise<void> {
  const task = useTasks.getState().tasks.find((item) => item.id === taskId);
  return task?.dueDate
    ? moveDeadline(taskId, addDays(task.dueDate, days), true)
    : Promise.resolve();
}

/** Drop handlers for a day cell. `over` is true while a deadline is being dragged across it. */
export function useDayDrop(day: string) {
  const [over, setOver] = useState(false);
  return {
    over,
    props: {
      onDragOver: (event: DragEvent) => {
        if (![TASK_MIME, BLOCK_MIME].some((type) => event.dataTransfer.types.includes(type)))
          return;
        event.preventDefault();
        event.dataTransfer.dropEffect = 'move';
        setOver(true);
      },
      onDragLeave: (event: DragEvent) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(false);
      },
      onDrop: (event: DragEvent) => {
        setOver(false);
        const blockId = event.dataTransfer.getData(BLOCK_MIME);
        if (blockId) {
          event.preventDefault();
          void moveBlock(blockId, day);
          return;
        }
        const taskId = event.dataTransfer.getData(TASK_MIME);
        if (!taskId) return;
        event.preventDefault();
        void moveDeadline(taskId, day);
      },
    },
  };
}

/** Where a block can start so that it still ends before midnight. */
const latestStart = (minutes: number) => 24 * 60 - minutes;

/**
 * Plans a task at a day and start. A task that already has planned time keeps its length;
 * otherwise it gets the default. Returns whether the plan was stored.
 */
export async function planAt(taskId: string, date: string, start: string): Promise<boolean> {
  const { blocks, plan } = useBlocks.getState();
  const minutes =
    blocks.find((block) => block.taskId === taskId)?.minutes ?? BLOCK_LIMITS.defaultMinutes;
  const clamped = fromMinutes(Math.min(toMinutes(start), latestStart(minutes)));
  return plan({ taskId, date, start: clamped, minutes });
}

/** Moves a block to another day, keeping its start and length. */
export async function moveBlock(taskId: string, date: string, start?: string): Promise<boolean> {
  const block = useBlocks.getState().blocks.find((item) => item.taskId === taskId);
  if (!block) return false;
  if (block.date === date && (start === undefined || start === block.start)) return true;
  return planAt(taskId, date, start ?? block.start);
}

/** Shifts a block by whole minutes within its day. */
export function nudgeBlock(taskId: string, minutes: number): Promise<boolean> {
  const block = useBlocks.getState().blocks.find((item) => item.taskId === taskId);
  if (!block) return Promise.resolve(false);
  const next = Math.min(Math.max(toMinutes(block.start) + minutes, 0), latestStart(block.minutes));
  return moveBlock(taskId, block.date, fromMinutes(next));
}

/** Shifts a block by whole days, keeping its time. */
export function shiftBlockDays(taskId: string, days: number): Promise<boolean> {
  const block = useBlocks.getState().blocks.find((item) => item.taskId === taskId);
  return block ? moveBlock(taskId, addDays(block.date, days)) : Promise.resolve(false);
}
