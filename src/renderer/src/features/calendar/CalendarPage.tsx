import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { useMemo } from 'react';
import { Button } from '../../components/ui/Button';
import { IconButton } from '../../components/ui/IconButton';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { cn } from '../../lib/cn';
import { useNow } from '../../lib/useNow';
import { useCalendar, type CalendarLayer } from '../../stores/calendar';
import { useBlocks } from '../../stores/blocks';
import { useHabits } from '../../stores/habits';
import { useProjects } from '../../stores/projects';
import { useTasks } from '../../stores/tasks';
import { useTaskView } from '../../stores/taskView';
import { TaskGate } from '../tasks/TaskGate';
import { DayView } from './DayView';
import { KIND_STYLES } from './EventChip';
import {
  buildEvents,
  describePeriod,
  groupByDate,
  longDate,
  visibleRange,
  type CalendarView,
} from './events';
import { MonthView } from './MonthView';
import { WeekView } from './WeekView';

const VIEWS = [
  { value: 'month', label: 'Month' },
  { value: 'week', label: 'Week' },
  { value: 'day', label: 'Day' },
] as const;

function LayerToggle({
  kind,
  active,
  onToggle,
}: {
  kind: CalendarLayer;
  active: boolean;
  onToggle: () => void;
}) {
  const style = KIND_STYLES[kind];
  const Icon = style.icon;
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onToggle}
      className={cn(
        'inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition-colors',
        active
          ? 'border-line-strong bg-raised text-ink'
          : 'border-line text-faint hover:text-muted',
      )}
    >
      <span
        aria-hidden
        className={cn('size-2 rounded-full', style.swatch, !active && 'opacity-40')}
      />
      <Icon size={12} aria-hidden />
      {style.label}s
    </button>
  );
}

function CalendarContent() {
  const now = useNow();
  const tasks = useTasks((state) => state.tasks);
  const projects = useProjects((state) => state.projects);
  const habits = useHabits((state) => state.habits);
  const habitLogs = useHabits((state) => state.logs);
  const blocks = useBlocks((state) => state.blocks);
  const { view, anchor, layers, setView, shift, today, toggleLayer } = useCalendar();

  const events = useMemo(
    () =>
      groupByDate(
        buildEvents(
          tasks,
          now,
          projects,
          { habits, logs: habitLogs, ...visibleRange(view, anchor) },
          blocks,
        ).filter((event) => layers[event.kind]),
      ),
    [tasks, projects, habits, habitLogs, blocks, now, layers, view, anchor],
  );
  const hasDates =
    tasks.some((task) => task.dueDate) ||
    projects.some((project) => project.milestones.some((milestone) => milestone.dueDate));
  const unit = { month: 'month', week: 'week', day: 'day' }[view];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1">
          <IconButton label={`Previous ${unit}`} icon={ChevronLeft} onClick={() => shift(-1)} />
          <IconButton label={`Next ${unit}`} icon={ChevronRight} onClick={() => shift(1)} />
        </div>
        <h2
          aria-live="polite"
          className="min-w-0 flex-1 truncate font-display text-lg font-semibold"
        >
          {describePeriod(view, anchor)}
        </h2>
        <Button onClick={today}>Today</Button>
        <SegmentedControl
          label="Calendar view"
          value={view}
          options={VIEWS}
          onChange={(next: CalendarView) => setView(next)}
        />
      </div>

      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Show on calendar">
        <LayerToggle
          kind="deadline"
          active={layers.deadline}
          onToggle={() => toggleLayer('deadline')}
        />
        <LayerToggle kind="block" active={layers.block} onToggle={() => toggleLayer('block')} />
        <LayerToggle
          kind="reminder"
          active={layers.reminder}
          onToggle={() => toggleLayer('reminder')}
        />
        <LayerToggle
          kind="milestone"
          active={layers.milestone}
          onToggle={() => toggleLayer('milestone')}
        />
        <LayerToggle kind="habit" active={layers.habit} onToggle={() => toggleLayer('habit')} />
      </div>

      {view === 'month' && <MonthView events={events} now={now} />}
      {view === 'week' && <WeekView events={events} now={now} />}
      {view === 'day' && <DayView events={events} now={now} />}

      {!hasDates && (
        <p className="flex items-center gap-2 text-[13px] text-muted">
          <CalendarDays size={14} aria-hidden />
          Tasks with a due date appear here. Use the + on any day, or
          <button
            type="button"
            onClick={() => useTaskView.getState().openEditor(null, { dueDate: anchor })}
            className="font-semibold text-accent-ink hover:underline"
          >
            add a task for {longDate(anchor)}
          </button>
          .
        </p>
      )}
    </div>
  );
}

export function CalendarPage() {
  return (
    <TaskGate>
      <CalendarContent />
    </TaskGate>
  );
}
