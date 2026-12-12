import { ChevronDown, Trash2 } from 'lucide-react';
import { memo, useState } from 'react';
import type { Category, Task } from '../../../../shared/tasks';
import { Badge } from '../../components/ui/Badge';
import { IconButton } from '../../components/ui/IconButton';
import { cn } from '../../lib/cn';
import { useTasks } from '../../stores/tasks';
import { useTaskView } from '../../stores/taskView';
import { CompleteToggle } from './CompleteToggle';
import { TaskMeta } from './TaskMeta';

export const TaskRow = memo(function TaskRow({
  task,
  category,
  now,
  onDelete,
}: {
  task: Task;
  category: Category | undefined;
  now: Date;
  onDelete: (task: Task) => void;
}) {
  const openEditor = useTaskView((state) => state.openEditor);
  const toggleSubtask = useTasks((state) => state.toggleSubtask);
  const [expanded, setExpanded] = useState(false);
  const finished = task.status === 'completed' || task.status === 'cancelled';
  const done = task.subtasks.filter((subtask) => subtask.done).length;

  return (
    <li className="group px-4 py-3 transition-colors hover:bg-raised/50">
      <div className="flex items-start gap-3">
        <span className="mt-0.5">
          <CompleteToggle task={task} />
        </span>
        <div className="min-w-0 flex-1">
          <button
            type="button"
            data-task-open
            onClick={() => openEditor(task.id)}
            className="flex w-full flex-col items-start gap-1.5 rounded text-left"
          >
            <span className="flex max-w-full items-center gap-2">
              <span className={cn('truncate font-medium', finished && 'text-muted line-through')}>
                {task.title}
              </span>
              {task.status === 'in_progress' && <Badge tone="accent">In progress</Badge>}
              {task.status === 'cancelled' && <Badge>Cancelled</Badge>}
            </span>
            <TaskMeta task={task} category={category} now={now} />
          </button>
        </div>
        {task.subtasks.length > 0 && (
          <button
            type="button"
            aria-expanded={expanded}
            aria-label={`Subtasks of ${task.title}: ${done} of ${task.subtasks.length} done`}
            onClick={() => setExpanded((value) => !value)}
            className="flex h-8 items-center gap-1 rounded-lg px-2 text-xs text-muted tabular-nums hover:bg-raised hover:text-ink"
          >
            {done}/{task.subtasks.length}
            <ChevronDown
              size={14}
              aria-hidden
              className={cn('transition-transform', expanded && 'rotate-180')}
            />
          </button>
        )}
        <IconButton
          label={`Delete ${task.title}`}
          icon={Trash2}
          onClick={() => onDelete(task)}
          className="opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 hover:text-danger"
        />
      </div>
      {expanded && (
        <ul className="mt-2 ml-8 flex flex-col gap-1">
          {task.subtasks.map((subtask) => (
            <li key={subtask.id}>
              <label className="flex items-center gap-2 text-[13px]">
                <input
                  type="checkbox"
                  checked={subtask.done}
                  onChange={(event) => void toggleSubtask(subtask.id, event.target.checked)}
                  className="accent-accent"
                />
                <span className={cn(subtask.done && 'text-muted line-through')}>
                  {subtask.title}
                </span>
              </label>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
});
