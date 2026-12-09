import { Plus, Repeat } from 'lucide-react';
import { useState } from 'react';
import { toDateKey } from '../../../../shared/dates';
import { describeSchedule } from '../../../../shared/habit-stats';
import type { Habit } from '../../../../shared/habits';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { Skeleton } from '../../components/ui/Skeleton';
import { useNow } from '../../lib/useNow';
import { useHabits } from '../../stores/habits';
import { useHabitView } from '../../stores/habitView';
import { ProgressRing } from '../projects/ProgressRing';
import { HabitDetail } from './HabitDetail';
import { HabitDialog } from './HabitDialog';
import { habitFacts, habitSummary, streakText } from './model';
import { RecentDots, SkipButton, TodayCheck } from './Parts';

function HabitRow({ habit, today }: { habit: Habit; today: string }) {
  const logs = useHabits((state) => state.logs);
  const open = useHabitView((state) => state.open);
  const facts = habitFacts(habit, logs, today);
  const { state, due, weekDone } = facts.today;
  return (
    <li className="flex items-center gap-3 rounded-xl border border-line bg-surface px-4 py-3 shadow-card">
      <TodayCheck habit={habit} facts={facts} today={today} />
      <button
        type="button"
        onClick={() => open(habit.id)}
        aria-label={`Open habit ${habit.name}`}
        className="flex min-w-0 flex-1 flex-col text-left"
      >
        <span className="truncate font-medium">{habit.name}</span>
        <span className="flex flex-wrap items-center gap-x-2 text-xs text-muted">
          <span>{describeSchedule(habit)}</span>
          {weekDone !== null && habit.weeklyTarget !== null && (
            <span className="tabular-nums">
              {weekDone} of {habit.weeklyTarget} this week
            </span>
          )}
          <span className="tabular-nums">
            Streak {streakText(facts.streaks)}
            {facts.streaks.longest > facts.streaks.current && ` · best ${facts.streaks.longest}`}
          </span>
        </span>
      </button>
      {due && habit.kind !== 'weekly_count' && <SkipButton habit={habit} today={today} />}
      {state === 'skipped' && <Badge>Skipped</Badge>}
      <RecentDots recent={facts.recent} />
    </li>
  );
}

function HabitsContent() {
  const now = useNow();
  const today = toDateKey(now);
  const { habits, logs } = useHabits();
  const { habitId, showArchived, setShowArchived, creating, setCreating } = useHabitView();
  // Quick add on another page can ask for the form through the store.
  const [editing, setEditing] = useState(false);
  const formOpen = editing || creating;
  const closeForm = () => {
    setEditing(false);
    setCreating(false);
  };
  const open = useHabitView((state) => state.open);

  const current = habitId ? habits.find((habit) => habit.id === habitId) : undefined;
  if (current) return <HabitDetail habit={current} />;

  const shown = habits.filter((habit) => habit.archived === showArchived);
  const archivedCount = habits.filter((habit) => habit.archived).length;
  const summary = habitSummary(habits, logs, today);
  const statusOf = (habit: Habit) => habitFacts(habit, logs, today).today;
  const todays = shown.filter((habit) => {
    const status = statusOf(habit);
    return !showArchived && (status.due || status.state === 'done' || status.state === 'skipped');
  });
  const others = shown.filter((habit) => !todays.includes(habit));

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-2">
        <SegmentedControl
          label="Show"
          value={showArchived ? 'archived' : 'active'}
          options={[
            { value: 'active', label: 'Active' },
            {
              value: 'archived',
              label: archivedCount ? `Archived (${archivedCount})` : 'Archived',
            },
          ]}
          onChange={(value) => setShowArchived(value === 'archived')}
        />
        <span className="flex-1" />
        <Button variant="primary" onClick={() => setEditing(true)}>
          <Plus size={14} aria-hidden />
          New habit
        </Button>
      </div>

      {habits.length === 0 ? (
        <div className="rounded-xl border border-line bg-surface py-12">
          <EmptyState
            icon={Repeat}
            title="Build a habit"
            action={
              <Button variant="primary" onClick={() => setEditing(true)}>
                New habit
              </Button>
            }
          >
            Pick something you want to do regularly: every day, on certain days, every few days or a
            number of times a week. Check it off each day and watch the streak grow.
          </EmptyState>
        </div>
      ) : (
        <>
          {!showArchived && (
            <section
              aria-label="This week"
              className="flex flex-wrap items-center gap-x-8 gap-y-3 rounded-xl border border-line bg-surface px-5 py-4 shadow-card"
            >
              <ProgressRing
                value={summary.weekPercent ?? 0}
                size={72}
                stroke={7}
                label="Habits kept this week"
              />
              <dl className="grid flex-1 grid-cols-2 gap-x-6 gap-y-2 text-[13px] sm:grid-cols-3">
                <div>
                  <dt className="text-xs text-muted">Today</dt>
                  <dd className="font-display text-lg font-semibold tabular-nums">
                    {summary.relevant === 0
                      ? 'Nothing due'
                      : `${summary.done} of ${summary.relevant}`}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">This week</dt>
                  <dd className="font-display text-lg font-semibold tabular-nums">
                    {summary.weekPercent === null
                      ? 'No data yet'
                      : `${Math.round(summary.weekPercent)}%`}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">Longest running streak</dt>
                  <dd className="truncate font-display text-lg font-semibold tabular-nums">
                    {summary.best ? streakText(summary.best.streaks) : 'None yet'}
                  </dd>
                </div>
              </dl>
            </section>
          )}

          {shown.length === 0 && (
            <div className="rounded-xl border border-line bg-surface py-10">
              <EmptyState
                icon={Repeat}
                title={showArchived ? 'Nothing archived' : 'Nothing active'}
              >
                {showArchived
                  ? 'Archived habits keep their history and can be restored.'
                  : 'Every habit is archived. Switch to Archived to restore one, or add a new habit.'}
              </EmptyState>
            </div>
          )}

          {todays.length > 0 && (
            <section aria-label="Today" className="flex flex-col gap-2">
              <h3 className="font-display text-[15px] font-semibold">Today</h3>
              <ul className="flex flex-col gap-2">
                {todays.map((habit) => (
                  <HabitRow key={habit.id} habit={habit} today={today} />
                ))}
              </ul>
            </section>
          )}
          {others.length > 0 && (
            <section
              aria-label={showArchived ? 'Archived habits' : 'Not today'}
              className="flex flex-col gap-2"
            >
              <h3 className="font-display text-[15px] font-semibold">
                {showArchived ? 'Archived' : todays.length > 0 ? 'Not today' : 'Habits'}
              </h3>
              <ul className="flex flex-col gap-2">
                {others.map((habit) =>
                  showArchived ? (
                    <li key={habit.id}>
                      <button
                        type="button"
                        onClick={() => open(habit.id)}
                        aria-label={`Open habit ${habit.name}`}
                        className="flex w-full items-center gap-3 rounded-xl border border-line bg-surface px-4 py-3 text-left shadow-card hover:border-line-strong"
                      >
                        <span className="min-w-0 flex-1 truncate font-medium">{habit.name}</span>
                        <span className="text-xs text-muted">{describeSchedule(habit)}</span>
                      </button>
                    </li>
                  ) : (
                    <HabitRow key={habit.id} habit={habit} today={today} />
                  ),
                )}
              </ul>
            </section>
          )}
        </>
      )}

      {formOpen && (
        <HabitDialog habit={null} onClose={closeForm} onSaved={(saved) => open(saved.id)} />
      )}
    </div>
  );
}

export function HabitsPage() {
  const { status, error, load } = useHabits();
  if (status === 'ready') return <HabitsContent />;
  if (status === 'loading') {
    return (
      <div aria-busy="true" aria-label="Loading habits" className="flex flex-col gap-3">
        <Skeleton className="h-9 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }
  return (
    <div role="alert" className="mx-auto max-w-sm py-16 text-center">
      <p className="font-display text-lg font-semibold">Habits could not be loaded</p>
      <p className="mt-2 text-muted">{error}</p>
      <Button className="mt-4" onClick={() => void load()}>
        Try again
      </Button>
    </div>
  );
}
