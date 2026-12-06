import { KanbanSquare, List, Plus, Search, Tags } from 'lucide-react';
import { PRIORITIES, STATUSES } from '../../../../shared/tasks';
import { Button } from '../../components/ui/Button';
import { Input, Select } from '../../components/ui/Field';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { cn } from '../../lib/cn';
import { useSettings } from '../../stores/settings';
import { useTasks } from '../../stores/tasks';
import { useTaskView } from '../../stores/taskView';
import { matchesView, type SmartView, type SortKey, type TaskFilters } from './filters';
import { PRIORITY_LABELS, STATUS_LABELS } from './labels';

const VIEWS: { id: SmartView; label: string }[] = [
  { id: 'open', label: 'Open' },
  { id: 'today', label: 'Today' },
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'overdue', label: 'Overdue' },
  { id: 'completed', label: 'Completed' },
  { id: 'all', label: 'All' },
];

const LAYOUTS = [
  { value: 'list', label: 'List', icon: List },
  { value: 'board', label: 'Board', icon: KanbanSquare },
] as const;

export function TaskToolbar({
  now,
  onManageCategories,
}: {
  now: Date;
  onManageCategories: () => void;
}) {
  const { filters, setFilters, clearFilters, openEditor } = useTaskView();
  const tasks = useTasks((state) => state.tasks);
  const categories = useTasks((state) => state.categories);
  const layout = useSettings((state) => state.settings.taskView);
  const update = useSettings((state) => state.update);
  const filtered =
    filters.query !== '' ||
    filters.priority !== 'any' ||
    filters.category !== 'any' ||
    (layout === 'list' && filters.status !== 'any');

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        {layout === 'list' ? (
          <div role="group" aria-label="Show" className="flex flex-wrap gap-1">
            {VIEWS.map(({ id, label }) => {
              const count = tasks.filter((task) => matchesView(task, id, now)).length;
              const active = filters.view === id && filters.status === 'any';
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setFilters({ view: id, status: 'any' })}
                  className={cn(
                    'flex h-8 items-center gap-1.5 rounded-lg px-3 text-[13px] font-medium transition-colors',
                    active ? 'bg-accent-soft text-accent-ink' : 'text-muted hover:bg-raised',
                  )}
                >
                  {label}
                  <span
                    className={cn(
                      'text-xs tabular-nums',
                      id === 'overdue' && count > 0 ? 'text-danger' : 'opacity-70',
                    )}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        ) : (
          <p className="text-[13px] text-muted">Drag a card to change its status.</p>
        )}
        <div className="ml-auto flex items-center gap-2">
          <SegmentedControl
            label="Layout"
            value={layout}
            options={LAYOUTS}
            onChange={(taskView) => void update({ taskView })}
          />
          <Button variant="primary" onClick={() => openEditor(null)}>
            <Plus size={15} aria-hidden />
            New task
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-48 flex-1">
          <Search size={14} aria-hidden className="absolute top-2.25 left-2.5 text-faint" />
          <Input
            type="search"
            aria-label="Search tasks"
            placeholder="Search titles, notes and subtasks"
            value={filters.query}
            onChange={(event) => setFilters({ query: event.target.value })}
            className="pl-8"
          />
        </div>
        {layout === 'list' && (
          <Select
            aria-label="Filter by status"
            value={filters.status}
            // Choosing a status searches every task, whichever tab was active.
            onChange={(event) =>
              setFilters({ status: event.target.value as TaskFilters['status'], view: 'all' })
            }
            className="w-34"
          >
            <option value="any">Any status</option>
            {STATUSES.map((value) => (
              <option key={value} value={value}>
                {STATUS_LABELS[value]}
              </option>
            ))}
          </Select>
        )}
        <Select
          aria-label="Filter by priority"
          value={filters.priority}
          onChange={(event) =>
            setFilters({ priority: event.target.value as TaskFilters['priority'] })
          }
          className="w-32"
        >
          <option value="any">Any priority</option>
          {PRIORITIES.map((value) => (
            <option key={value} value={value}>
              {PRIORITY_LABELS[value]}
            </option>
          ))}
        </Select>
        <Select
          aria-label="Filter by category"
          value={filters.category}
          onChange={(event) => setFilters({ category: event.target.value })}
          className="w-36"
        >
          <option value="any">Any category</option>
          <option value="none">No category</option>
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </Select>
        <Select
          aria-label="Sort tasks"
          value={filters.sort}
          onChange={(event) => setFilters({ sort: event.target.value as SortKey })}
          className="w-36"
        >
          <option value="due">By deadline</option>
          <option value="priority">By priority</option>
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
        </Select>
        <Button variant="ghost" onClick={onManageCategories}>
          <Tags size={14} aria-hidden />
          Categories
        </Button>
        {filtered && (
          <Button variant="ghost" onClick={clearFilters}>
            Clear filters
          </Button>
        )}
      </div>
    </div>
  );
}
