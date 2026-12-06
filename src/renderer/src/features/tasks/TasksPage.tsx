import { ListChecks, SearchX } from 'lucide-react';
import { useMemo, useState } from 'react';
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
            action={<Button onClick={clearFilters}>Clear filters</Button>}
          >
            Nothing matches this view and these filters.
          </EmptyState>
        </div>
      );
    }
    return (
      <>
        <ul
          aria-label="Tasks"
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
