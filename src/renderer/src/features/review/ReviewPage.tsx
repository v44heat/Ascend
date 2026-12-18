import { CalendarClock, CheckCheck, PartyPopper } from 'lucide-react';
import { useMemo } from 'react';
import { blockEnd, describeMinutes } from '../../../../shared/blocks';
import { dateFromKey, toDateKey } from '../../../../shared/dates';
import {
  buildReview,
  rescheduleTargets,
  type MissedBlock,
  type SlippedTask,
} from '../../../../shared/planning';
import type { Task } from '../../../../shared/tasks';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { formatShortDate } from '../../lib/datetime';
import { useNow } from '../../lib/useNow';
import { useBlocks } from '../../stores/blocks';
import { usePlanView } from '../../stores/planView';
import { useTasks } from '../../stores/tasks';
import { useTaskView } from '../../stores/taskView';
import { useToasts } from '../../stores/toasts';
import { suggestStart } from '../plan/PlanDialog';
import { usePlanInput } from '../plan/usePlanInput';
import { CompleteToggle } from '../tasks/CompleteToggle';
import { TaskGate } from '../tasks/TaskGate';

const shortDay = (key: string) => formatShortDate(dateFromKey(key));

/** Moves many deadlines at once and offers one Undo for the whole move. */
async function moveAll(tasks: readonly Task[], date: string, label: string) {
  const originals = tasks.flatMap((task) =>
    task.dueDate ? [{ id: task.id, due: task.dueDate }] : [],
  );
  let moved = 0;
  for (const original of originals) {
    const latest = useTasks.getState().tasks.find((task) => task.id === original.id);
    if (latest && (await useTasks.getState().reschedule(latest, date, { quiet: true }))) moved += 1;
  }
  if (moved === 0) return;
  useToasts.getState().push({
    tone: 'success',
    title: moved === 1 ? 'Task moved' : `${moved} tasks moved`,
    detail: `Now due ${label.toLowerCase()}, ${shortDay(date)}`,
    action: {
      label: 'Undo',
      run: () => {
        void (async () => {
          for (const original of originals) {
            const latest = useTasks.getState().tasks.find((task) => task.id === original.id);
            if (latest) await useTasks.getState().reschedule(latest, original.due, { quiet: true });
          }
        })();
      },
    },
  });
}

function SlippedRow({ item, today }: { item: SlippedTask; today: string }) {
  const openEditor = useTaskView((state) => state.openEditor);
  const reschedule = useTasks((state) => state.reschedule);
  const setStatus = useTasks((state) => state.setStatus);
  const { task, daysLate } = item;
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1.5 py-2">
      <CompleteToggle task={task} />
      <button
        type="button"
        onClick={() => openEditor(task.id)}
        aria-label={`Open ${task.title}`}
        className="flex min-w-48 flex-1 flex-col text-left"
      >
        <span className="truncate text-[13px] font-medium">{task.title}</span>
        <span className="text-xs text-danger">
          {daysLate === 1 ? 'Due yesterday' : `${daysLate} days late`} · was due{' '}
          {shortDay(task.dueDate as string)}
        </span>
      </button>
      <div role="group" aria-label={`Move ${task.title}`} className="flex flex-wrap gap-1">
        {rescheduleTargets(today).map((target) => (
          <Button
            key={target.label}
            onClick={() => void reschedule(task, target.date)}
            aria-label={`Move ${task.title} to ${target.label.toLowerCase()}`}
          >
            {target.label}
          </Button>
        ))}
        <Button
          variant="ghost"
          onClick={() => void setStatus(task, 'cancelled')}
          aria-label={`Cancel ${task.title}`}
        >
          Cancel task
        </Button>
      </div>
    </li>
  );
}

function MissedRow({ item, today, now }: { item: MissedBlock; today: string; now: Date }) {
  const plan = useBlocks((state) => state.plan);
  const unplan = useBlocks((state) => state.unplan);
  const { task, block } = item;
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1.5 py-2">
      <CalendarClock size={15} aria-hidden className="shrink-0 text-muted" />
      <div className="flex min-w-48 flex-1 flex-col">
        <span className="truncate text-[13px] font-medium">{task.title}</span>
        <span className="text-xs text-muted">
          Planned {shortDay(block.date)}, {block.start}–{blockEnd(block)}
        </span>
      </div>
      <div className="flex gap-1">
        <Button
          onClick={() =>
            void plan({
              taskId: task.id,
              date: today,
              start: suggestStart(today, now),
              minutes: block.minutes,
            })
          }
          aria-label={`Move planned time for ${task.title} to today`}
        >
          Plan again today
        </Button>
        <Button
          variant="ghost"
          onClick={() => void unplan(task.id)}
          aria-label={`Remove planned time for ${task.title}`}
        >
          Remove
        </Button>
      </div>
    </li>
  );
}

function ReviewContent() {
  const now = useNow();
  const input = usePlanInput();
  const review = useMemo(() => buildReview(input, now), [input, now]);
  const openPlan = usePlanView((state) => state.open);
  const openEditor = useTaskView((state) => state.openEditor);
  const today = toDateKey(now);
  const targets = rescheduleTargets(today);
  const slippedTasks = review.slipped.map((item) => item.task);

  return (
    <div className="flex flex-col gap-4">
      <header>
        <h2 className="font-display text-2xl font-semibold">Your week</h2>
        <p className="mt-1 text-[13px] text-muted">
          {shortDay(review.from)} to {shortDay(review.to)}
        </p>
      </header>

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ['Finished', review.completed],
          ['Added', review.created],
          ['Slipped', review.slipped.length],
          ['Missed plans', review.missedBlocks.length],
        ].map(([label, value]) => (
          <div key={label} className="rounded-xl border border-line bg-surface px-4 py-3">
            <dt className="text-xs text-muted">{label}</dt>
            <dd className="font-display text-2xl font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>

      <Card
        title="What slipped"
        description="Open tasks whose deadline has passed, oldest first."
        aside={
          review.slipped.length > 1 ? (
            <div role="group" aria-label="Move all slipped tasks" className="flex flex-wrap gap-1">
              {targets.map((target) => (
                <Button
                  key={target.label}
                  onClick={() => void moveAll(slippedTasks, target.date, target.label)}
                >
                  <CheckCheck size={14} aria-hidden />
                  All to{' '}
                  {target.label
                    .replace('Next Monday', 'next Monday')
                    .replace(/^(Today|Tomorrow)$/, (w) => w.toLowerCase())}
                </Button>
              ))}
            </div>
          ) : undefined
        }
      >
        {review.slipped.length === 0 ? (
          <EmptyState icon={PartyPopper} title="Nothing slipped">
            Every task with a deadline is either done or still ahead of you.
          </EmptyState>
        ) : (
          <ul aria-label="Slipped tasks" className="divide-y divide-line">
            {review.slipped.map((item) => (
              <SlippedRow key={item.task.id} item={item} today={today} />
            ))}
          </ul>
        )}
      </Card>

      {review.missedBlocks.length > 0 && (
        <Card
          title="Planned time you did not use"
          description="Time you set aside on a day that has passed, for tasks still open."
        >
          <ul aria-label="Missed plans" className="divide-y divide-line">
            {review.missedBlocks.map((item) => (
              <MissedRow key={item.task.id} item={item} today={today} now={now} />
            ))}
          </ul>
        </Card>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Habits this week">
          {review.habits.length === 0 ? (
            <p className="text-[13px] text-muted">No habits were due in the last seven days.</p>
          ) : (
            <ul aria-label="Habits this week" className="flex flex-col gap-2">
              {review.habits.map(({ habit, stats }) => (
                <li key={habit.id} className="flex items-center gap-3 text-[13px]">
                  <span className="min-w-0 flex-1 truncate font-medium">{habit.name}</span>
                  <span className="tabular-nums text-muted">
                    {stats.done} of {stats.expected}
                    {stats.percent !== null && ` · ${stats.percent}%`}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="The week ahead" description="Deadlines in the next seven days.">
          {review.upcoming.length === 0 ? (
            <p className="text-[13px] text-muted">Nothing is due in the next seven days.</p>
          ) : (
            <ul aria-label="Week ahead" className="flex flex-col gap-3">
              {review.upcoming.map((day) => (
                <li key={day.date}>
                  <p className="text-xs font-medium text-muted">{shortDay(day.date)}</p>
                  <ul className="mt-1 flex flex-col">
                    {day.due.map((task) => {
                      const unplanned = day.unplanned.includes(task);
                      return (
                        <li key={task.id} className="flex items-center gap-2 py-0.5">
                          <button
                            type="button"
                            onClick={() => openEditor(task.id)}
                            aria-label={`Open ${task.title}`}
                            className="min-w-0 flex-1 truncate text-left text-[13px] hover:underline"
                          >
                            {task.title}
                          </button>
                          {unplanned ? (
                            <Button
                              variant="ghost"
                              onClick={() => openPlan(task.id, { date: day.date })}
                              aria-label={`Plan time for ${task.title}`}
                            >
                              Plan time
                            </Button>
                          ) : (
                            <span className="text-xs text-muted">
                              {(() => {
                                const block = input.blocks.find((b) => b.taskId === task.id);
                                return block
                                  ? `${shortDay(block.date)}, ${block.start}, ${describeMinutes(block.minutes)}`
                                  : '';
                              })()}
                            </span>
                          )}
                        </li>
                      );
                    })}
                    {day.milestones.map((milestone) => (
                      <li key={milestone.id} className="py-0.5 text-[13px] text-muted">
                        Milestone: {milestone.title}
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}

export function ReviewPage() {
  return (
    <TaskGate>
      <ReviewContent />
    </TaskGate>
  );
}
