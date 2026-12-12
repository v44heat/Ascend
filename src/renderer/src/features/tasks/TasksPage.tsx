import { ListChecks, SearchX } from 'lucide-react';
import { useMemo, useState, type KeyboardEvent } from 'react';
import type { Task } from '../../../../shared/tasks';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { EmptyState } from '../../components/ui/EmptyState';
import { useNow } from '../../lib/useNow';
import { useSettings } from '../../stores/settings';
import { useTasks } from '../../stores/tasks';
import { useTaskView } from '../../stores/taskView';
import { CategoryManager } from './CategoryManager';
import { COMPARATORS, listTasks, matchesAttributes } from './filters';
import { TaskBoard } from './TaskBoard';
import { TaskGate } from './TaskGate';
import { TaskRow } from './TaskRow';
import { TaskToolbar } from './TaskToolbar';

const PAGE_SIZE = 100;

/** Up and Down move focus from task to task, wherever focus is inside a row. */
function moveBetweenTasks(event: KeyboardEvent<HTMLUListElement>) {
  const step = { ArrowDown: 1, ArrowUp: -1, Home: 0, End: 0 }[event.key];
  if (step === undefined || event.altKey || event.ctrlKey || event.metaKey) return;
  const target = event.target as HTMLElement;
  if (target.closest('input, select, textarea')) return;
  const row = target.closest('li');
  if (!row || row.parentElement !== event.currentTarget) return;
  const rows = [...event.currentTarget.children] as HTMLElement[];
  const from = rows.indexOf(row);
  const to =
    event.key === 'Home'
      ? 0
      : event.key === 'End'
        ? rows.length - 1
        : Math.min(Math.max(from + step, 0), rows.length - 1);
  event.preventDefault();
  rows[to]?.querySelector<HTMLElement>('[data-task-open]')?.focus();
}

function TaskContent() {
  const now = useNow();
  const tasks = useTasks((state) => state.tasks);
  const categoryList = useTasks((state) => state.categories);
  const remove = useTasks((state) => state.remove);
  const { filters, openEditor, clearFilters } = useTaskView();
  const layout = useSettings((state) => state.settings.taskView);
  const [doomed, setDoomed] = useState<Task | null>(null);
  const [managing, setManaging] = useState(false);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const categories = useMemo(
    () => new Map(categoryList.map((category) => [category.id, category])),
    [categoryList],
  );

  const visible =
    layout === 'list'
      ? listTasks(tasks, filters, now)
      : tasks.filter((task) => matchesAttributes(task, filters)).sort(COMPARATORS[filters.sort]);

  const content = () => {
    if (tasks.length === 0) {
      return (
        <div className="rounded-xl border border-line bg-surface py-10">
          <EmptyState
            icon={ListChecks}
            title="Add your first task"
            action={
              <Button variant="primary" onClick={() => openEditor(null)}>
                Add a task
              </Button>
            }
          >
            Give it a priority and a due date and ASCEND will keep it in front of you. Ctrl N adds a
            task from anywhere.
          </EmptyState>
        </div>
      );
    }
    if (layout === 'board') return <TaskBoard tasks={visible} categories={categories} now={now} />;
    if (visible.length === 0) {
      return (
        <div className="rounded-xl border border-line bg-surface py-10">
          <EmptyState
            icon={SearchX}
            title="No tasks here"
            action={
              <span className="flex gap-2">
                <Button onClick={clearFilters}>Clear filters</Button>
                <Button variant="primary" onClick={() => openEditor(null)}>
                  New task
                </Button>
              </span>
            }
          >
            Nothing matches this view and these filters. Clear them, or add a task with Ctrl N.
          </EmptyState>
        </div>
      );
    }
    return (
      <>
        <ul
          aria-label="Tasks"
          onKeyDown={moveBetweenTasks}
          className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface shadow-card"
        >
          {visible.slice(0, limit).map((task) => (
            <TaskRow
              key={task.id}
              task={task}
              category={categories.get(task.categoryId ?? '')}
              now={now}
              onDelete={setDoomed}
            />
          ))}
        </ul>
        {visible.length > limit && (
          <Button className="self-center" onClick={() => setLimit((value) => value + PAGE_SIZE)}>
            Show more ({visible.length - limit})
          </Button>
        )}
      </>
    );
  };

  return (
    <div className="flex flex-col gap-4">
      <TaskToolbar now={now} onManageCategories={() => setManaging(true)} />
      {content()}
      {managing && <CategoryManager onClose={() => setManaging(false)} />}
      {doomed && (
        <ConfirmDialog
          title="Delete this task?"
          message={`“${doomed.title}” leaves your lists. Its completion history is kept.`}
          confirmLabel="Delete task"
          destructive
          onCancel={() => setDoomed(null)}
          onConfirm={() => {
            setDoomed(null);
            void remove(doomed);
          }}
        />
      )}
    </div>
  );
}

export function TasksPage() {
  return (
    <TaskGate>
      <TaskContent />
    </TaskGate>
  );
}
