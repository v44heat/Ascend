import { useState, type DragEvent } from 'react';
import { STATUSES, type Category, type Task, type TaskStatus } from '../../../../shared/tasks';
import { Select } from '../../components/ui/Field';
import { cn } from '../../lib/cn';
import { useTasks } from '../../stores/tasks';
import { useTaskView } from '../../stores/taskView';
import { CompleteToggle } from './CompleteToggle';
import { STATUS_LABELS } from './labels';
import { TaskMeta } from './TaskMeta';

const DRAG_TYPE = 'application/x-ascend-task';
const PAGE_SIZE = 30;

function BoardCard({
  task,
  category,
  now,
}: {
  task: Task;
  category: Category | undefined;
  now: Date;
}) {
  const openEditor = useTaskView((state) => state.openEditor);
  const setStatus = useTasks((state) => state.setStatus);
  return (
    <li
      draggable
      onDragStart={(event) => {
        event.dataTransfer.setData(DRAG_TYPE, task.id);
        event.dataTransfer.effectAllowed = 'move';
      }}
      className="cursor-grab rounded-lg border border-line bg-surface p-3 shadow-card hover:border-line-strong active:cursor-grabbing"
    >
      <div className="flex items-start gap-2">
        <CompleteToggle task={task} />
        <button
          type="button"
          onClick={() => openEditor(task.id)}
          className="min-w-0 flex-1 rounded text-left text-[13px] font-medium break-words"
        >
          {task.title}
        </button>
      </div>
      <div className="mt-2">
        <TaskMeta task={task} category={category} now={now} />
      </div>
      {/* The keyboard alternative to dragging. */}
      <Select
        aria-label={`Move ${task.title}`}
        value={task.status}
        onChange={(event) => void setStatus(task, event.target.value as TaskStatus)}
        className="mt-2 h-7 text-xs"
      >
        {STATUSES.map((status) => (
          <option key={status} value={status}>
            {STATUS_LABELS[status]}
          </option>
        ))}
      </Select>
    </li>
  );
}

function Column({
  status,
  tasks,
  categories,
  now,
}: {
  status: TaskStatus;
  tasks: Task[];
  categories: Map<string, Category>;
  now: Date;
}) {
  const setStatus = useTasks((state) => state.setStatus);
  const [over, setOver] = useState(false);
  const [limit, setLimit] = useState(PAGE_SIZE);

  const accepts = (event: DragEvent) => event.dataTransfer.types.includes(DRAG_TYPE);

  return (
    <section
      aria-label={`${STATUS_LABELS[status]} tasks`}
      onDragOver={(event) => {
        if (!accepts(event)) return;
        event.preventDefault();
        setOver(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node)) setOver(false);
      }}
      onDrop={(event) => {
        event.preventDefault();
        setOver(false);
        const id = event.dataTransfer.getData(DRAG_TYPE);
        const task = useTasks.getState().tasks.find((candidate) => candidate.id === id);
        if (task && task.status !== status) void setStatus(task, status);
      }}
      className={cn(
        'flex min-w-60 flex-1 flex-col rounded-xl border bg-chrome p-2 transition-colors',
        over ? 'border-accent bg-accent-soft' : 'border-line',
      )}
    >
      <h2 className="flex items-center justify-between px-1.5 pt-1 pb-2 text-[13px] font-semibold">
        {STATUS_LABELS[status]}
        <span className="text-muted tabular-nums">{tasks.length}</span>
      </h2>
      <ul className="flex min-h-24 flex-1 flex-col gap-2">
        {tasks.slice(0, limit).map((task) => (
          <BoardCard
            key={task.id}
            task={task}
            category={categories.get(task.categoryId ?? '')}
            now={now}
          />
        ))}
        {tasks.length === 0 && (
          <li className="rounded-lg border border-dashed border-line-strong px-3 py-5 text-center text-xs text-muted">
            Drop a task here
          </li>
        )}
      </ul>
      {tasks.length > limit && (
        <button
          type="button"
          onClick={() => setLimit((value) => value + PAGE_SIZE)}
          className="mt-2 rounded-lg py-1.5 text-xs font-medium text-accent-ink hover:bg-raised"
        >
          Show more ({tasks.length - limit})
        </button>
      )}
    </section>
  );
}

export function TaskBoard({
  tasks,
  categories,
  now,
}: {
  tasks: Task[];
  categories: Map<string, Category>;
  now: Date;
}) {
  return (
    <div className="flex items-stretch gap-3 overflow-x-auto pb-2">
      {STATUSES.map((status) => (
        <Column
          key={status}
          status={status}
          tasks={tasks.filter((task) => task.status === status)}
          categories={categories}
          now={now}
        />
      ))}
    </div>
  );
}
