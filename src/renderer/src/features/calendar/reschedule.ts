import { useState, type DragEvent } from 'react';
import { addDays } from '../../../../shared/dates';
import { useCalendar } from '../../stores/calendar';
import { useTasks } from '../../stores/tasks';

export const TASK_MIME = 'application/x-ascend-task';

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
        if (!event.dataTransfer.types.includes(TASK_MIME)) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = 'move';
        setOver(true);
      },
      onDragLeave: (event: DragEvent) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(false);
      },
      onDrop: (event: DragEvent) => {
        setOver(false);
        const taskId = event.dataTransfer.getData(TASK_MIME);
        if (!taskId) return;
        event.preventDefault();
        void moveDeadline(taskId, day);
      },
    },
  };
}
