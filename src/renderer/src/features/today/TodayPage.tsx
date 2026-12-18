import {
  ArrowRight,
  BellRing,
  CalendarClock,
  Flag,
  Milestone,
  PartyPopper,
  Repeat,
  TriangleAlert,
} from 'lucide-react';
import { useMemo } from 'react';
import { describeMinutes } from '../../../../shared/blocks';
import { dateFromKey, toDateKey } from '../../../../shared/dates';
import {
  buildToday,
  greeting,
  type Suggestion,
  type TimelineItem,
} from '../../../../shared/planning';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { cn } from '../../lib/cn';
import { formatLongDate } from '../../lib/datetime';
import { useNow } from '../../lib/useNow';
import { useHabits } from '../../stores/habits';
import { useHabitView } from '../../stores/habitView';
import { useNavigation } from '../../stores/navigation';
import { usePlanView } from '../../stores/planView';
import { useProjectView } from '../../stores/projectView';
import { useTaskView } from '../../stores/taskView';
import { habitFacts } from '../habits/model';
import { TodayCheck } from '../habits/Parts';
import { usePlanInput } from '../plan/usePlanInput';
import { CompleteToggle } from '../tasks/CompleteToggle';
import { TaskGate } from '../tasks/TaskGate';

const TONES = {
  danger: 'text-danger',
  warning: 'text-warning',
  neutral: 'text-muted',
} as const;

const TIMELINE_ICONS = { block: CalendarClock, deadline: Flag, reminder: BellRing } as const;
const TIMELINE_LABELS = { block: 'Planned', deadline: 'Due', reminder: 'Reminder' } as const;

function SuggestionRow({ suggestion, index }: { suggestion: Suggestion; index: number }) {
  const openEditor = useTaskView((state) => state.openEditor);
  const openPlan = usePlanView((state) => state.open);
  const { task, reason, tone, block } = suggestion;
  return (
    <li className="flex items-center gap-3 rounded-lg px-1 py-2">
      <span aria-hidden className="w-4 text-right text-xs tabular-nums text-faint">
        {index + 1}
      </span>
      <CompleteToggle task={task} />
      <button
        type="button"
        onClick={() => openEditor(task.id)}
        aria-label={`Open ${task.title}`}
        className="flex min-w-0 flex-1 flex-col text-left"
      >
        <span className="truncate text-[13px] font-medium">{task.title}</span>
        <span className={cn('truncate text-xs', TONES[tone])}>{reason}</span>
      </button>
      <Button
        variant="ghost"
        onClick={() => openPlan(task.id)}
        aria-label={`${block ? 'Change planned time for' : 'Plan time for'} ${task.title}`}
      >
        <CalendarClock size={14} aria-hidden />
        {block ? `${block.start}, ${describeMinutes(block.minutes)}` : 'Plan time'}
      </Button>
    </li>
  );
}

function TimelineRow({ item }: { item: TimelineItem }) {
  const openEditor = useTaskView((state) => state.openEditor);
  const Icon = TIMELINE_ICONS[item.kind];
  return (
    <li>
      <button
        type="button"
        onClick={() => openEditor(item.taskId)}
        className={cn(
          'flex w-full items-center gap-2.5 rounded-lg px-1 py-1.5 text-left hover:bg-raised',
          item.done && 'opacity-60',
        )}
      >
        <span className="w-[5.5rem] shrink-0 text-xs tabular-nums text-muted">
          {item.time}
          {item.end ? `–${item.end}` : ''}
        </span>
        <Icon size={13} aria-hidden className="shrink-0 text-muted" />
        <span className="min-w-0 flex-1">
          <span className={cn('block truncate text-[13px]', item.done && 'line-through')}>
            {item.title}
          </span>
          <span className="block text-xs text-muted">{TIMELINE_LABELS[item.kind]}</span>
        </span>
        {item.clashes && (
          <span
            title="Overlaps another planned block"
            role="img"
            aria-label="Overlaps another planned block"
            className="text-warning"
          >
            <TriangleAlert size={14} aria-hidden />
          </span>
        )}
      </button>
    </li>
  );
}

function TodayContent() {
  const now = useNow();
  const input = usePlanInput();
  const plan = useMemo(() => buildToday(input, now), [input, now]);
  const navigate = useNavigation((state) => state.navigate);
  const openEditor = useTaskView((state) => state.openEditor);
  const openHabit = useHabitView((state) => state.open);
  const openProject = useProjectView((state) => state.open);
  const logs = useHabits((state) => state.logs);
  const today = toDateKey(now);
  const next = plan.next;
  const open = plan.suggestions.length;
  const nothingAtAll =
    open === 0 &&
    plan.timeline.length === 0 &&
    plan.habitsDue.length === 0 &&
    plan.milestones.length === 0;

  const summary = [
    plan.dueTodayCount > 0 ? `${plan.dueTodayCount} due today` : null,
    plan.overdueCount > 0 ? `${plan.overdueCount} overdue` : null,
    plan.habitsDue.length > 0
      ? `${plan.habitsDue.length} ${plan.habitsDue.length === 1 ? 'habit' : 'habits'} open`
      : null,
    plan.doneToday > 0 ? `${plan.doneToday} finished` : null,
  ].filter(Boolean);

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[13px] text-muted">{formatLongDate(dateFromKey(plan.date))}</p>
          <h2 className="font-display text-2xl font-semibold">{greeting(now)}</h2>
          <p className="mt-1 text-[13px] text-muted">
            {summary.length > 0 ? summary.join(' · ') : 'Nothing is waiting on you today.'}
          </p>
        </div>
        <Button variant="primary" onClick={() => openEditor(null, { dueDate: today })}>
          Add task for today
        </Button>
      </header>

      {plan.overdueCount > 0 && (
        <div
          role="status"
          className="flex flex-wrap items-center gap-3 rounded-xl border border-danger bg-danger-soft px-4 py-2.5 text-[13px] text-danger"
        >
          <TriangleAlert size={15} aria-hidden />
          <span className="flex-1">
            {plan.overdueCount === 1
              ? '1 task has slipped past its deadline.'
              : `${plan.overdueCount} tasks have slipped past their deadlines.`}
          </span>
          <Button onClick={() => navigate('review')}>
            Review and reschedule
            <ArrowRight size={14} aria-hidden />
          </Button>
        </div>
      )}

      {next && (
        <div className="flex items-center gap-3 rounded-xl border border-accent bg-accent-soft px-4 py-3">
          <CalendarClock size={18} aria-hidden className="shrink-0 text-accent-ink" />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium text-accent-ink">Up next</p>
            <p className="truncate font-medium">
              {next.time} {next.title}
            </p>
          </div>
          <Button onClick={() => openEditor(next.taskId)}>Open</Button>
        </div>
      )}

      {nothingAtAll ? (
        <Card title="A clear day">
          <EmptyState
            icon={PartyPopper}
            title="Nothing needs you today"
            action={
              <Button onClick={() => openEditor(null, { dueDate: today })}>Add a task</Button>
            }
          >
            Tasks that are due, planned or overdue will appear here in a suggested order.
          </EmptyState>
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-3">
          <Card
            title="Suggested order"
            description="Most pressing first: overdue, then due today, then time you planned."
            className="lg:col-span-2"
          >
            {open === 0 ? (
              <p className="text-[13px] text-muted">
                No task is due, overdue or planned for today.
              </p>
            ) : (
              <ol aria-label="Suggested order" className="flex flex-col">
                {plan.suggestions.map((suggestion, index) => (
                  <SuggestionRow key={suggestion.task.id} suggestion={suggestion} index={index} />
                ))}
              </ol>
            )}
          </Card>

          <div className="flex flex-col gap-4">
            <Card title="Timeline" description="Planned time, timed deadlines and reminders.">
              {plan.timeline.length === 0 ? (
                <p className="text-[13px] text-muted">
                  Nothing has a time today. Use Plan time to set some aside.
                </p>
              ) : (
                <ul aria-label="Today’s timeline" className="flex flex-col">
                  {plan.timeline.map((item) => (
                    <TimelineRow key={item.id} item={item} />
                  ))}
                </ul>
              )}
            </Card>

            <Card title="Habits">
              {plan.habitsDue.length === 0 ? (
                <p className="text-[13px] text-muted">
                  {plan.habitsDoneCount > 0
                    ? 'Every habit is done for today.'
                    : 'No habits are due today.'}
                </p>
              ) : (
                <ul aria-label="Habits still open today" className="flex flex-col gap-1">
                  {plan.habitsDue.map((habit) => (
                    <li key={habit.id} className="flex items-center gap-2.5 py-1">
                      <TodayCheck
                        habit={habit}
                        facts={habitFacts(habit, logs, today)}
                        today={today}
                      />
                      <button
                        type="button"
                        onClick={() => {
                          openHabit(habit.id);
                          navigate('habits');
                        }}
                        aria-label={`Open habit ${habit.name}`}
                        className="flex min-w-0 flex-1 items-center gap-2 text-left"
                      >
                        <Repeat size={13} aria-hidden className="shrink-0 text-muted" />
                        <span className="truncate text-[13px] font-medium">{habit.name}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            {plan.milestones.length > 0 && (
              <Card title="Milestones">
                <ul aria-label="Milestones due" className="flex flex-col gap-1">
                  {plan.milestones.map((milestone) => (
                    <li key={milestone.id}>
                      <button
                        type="button"
                        onClick={() => {
                          openProject(milestone.projectId, milestone.id);
                          navigate('projects');
                        }}
                        className="flex w-full items-center gap-2 rounded-lg px-1 py-1.5 text-left hover:bg-raised"
                      >
                        <Milestone size={13} aria-hidden className="shrink-0 text-success" />
                        <span className="min-w-0 flex-1 truncate text-[13px]">
                          {milestone.title}
                        </span>
                        <span
                          className={cn(
                            'text-xs',
                            milestone.dueDate < today ? 'text-danger' : 'text-muted',
                          )}
                        >
                          {milestone.dueDate < today ? 'Overdue' : 'Today'}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </Card>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function TodayPage() {
  return (
    <TaskGate>
      <TodayContent />
    </TaskGate>
  );
}
