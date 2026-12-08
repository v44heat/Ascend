import { CalendarDays, Repeat, Target } from 'lucide-react';
import type { Category, Task } from '../../../../shared/tasks';
import { Badge } from '../../components/ui/Badge';
import { cn } from '../../lib/cn';
import { useProjects } from '../../stores/projects';
import { dueLabel } from './filters';
import { COLOR_VALUES, PRIORITY_LABELS, PRIORITY_TONES, describeRecurrence } from './labels';

const DUE_TONES = { neutral: 'text-muted', warning: 'text-warning', danger: 'text-danger' };

export function CategoryDot({ category }: { category: Category }) {
  return (
    <span
      aria-hidden
      className="size-2 shrink-0 rounded-full"
      style={{ background: COLOR_VALUES[category.color] }}
    />
  );
}

export function TaskMeta({
  task,
  category,
  now,
}: {
  task: Task;
  category: Category | undefined;
  now: Date;
}) {
  const due = dueLabel(task, now);
  const project = useProjects((state) =>
    task.projectId ? state.projects.find((item) => item.id === task.projectId) : undefined,
  );
  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
      <Badge tone={PRIORITY_TONES[task.priority]}>{PRIORITY_LABELS[task.priority]}</Badge>
      {due && (
        <span className={cn('inline-flex items-center gap-1 tabular-nums', DUE_TONES[due.tone])}>
          <CalendarDays size={12} aria-hidden />
          {due.tone === 'danger' && <span className="sr-only">Overdue:</span>}
          {due.text}
        </span>
      )}
      {category && (
        <span className="inline-flex items-center gap-1.5">
          <CategoryDot category={category} />
          {category.name}
        </span>
      )}
      {project && (
        <span
          className="inline-flex max-w-48 items-center gap-1"
          title={`Project: ${project.title}`}
        >
          <Target size={12} aria-hidden className="shrink-0" />
          <span className="truncate">{project.title}</span>
        </span>
      )}
      {task.recurrence && (
        <span className="inline-flex items-center gap-1">
          <Repeat size={12} aria-hidden />
          {describeRecurrence(task.recurrence)}
        </span>
      )}
    </span>
  );
}
