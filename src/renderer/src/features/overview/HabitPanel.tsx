import { ArrowRight, Repeat } from 'lucide-react';
import { toDateKey } from '../../../../shared/dates';
import { describeSchedule } from '../../../../shared/habit-stats';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { useHabits } from '../../stores/habits';
import { useHabitView } from '../../stores/habitView';
import { useNavigation } from '../../stores/navigation';
import { habitFacts, habitSummary, streakText } from '../habits/model';
import { TodayCheck } from '../habits/Parts';
import { ProgressRing } from '../projects/ProgressRing';

const SHOWN = 4;

/** Today's habits and the week so far. */
export function HabitPanel({ now, className }: { now: Date; className?: string }) {
  const { status, habits, logs } = useHabits();
  const navigate = useNavigation((state) => state.navigate);
  const open = useHabitView((state) => state.open);
  const today = toDateKey(now);
  const active = habits.filter((habit) => !habit.archived);
  const summary = habitSummary(habits, logs, today);

  const body = () => {
    if (status === 'loading') return <p className="text-[13px] text-muted">Loading…</p>;
    if (status === 'error') {
      return <p className="text-[13px] text-danger">Habits could not be loaded.</p>;
    }
    if (active.length === 0) {
      return (
        <EmptyState
          icon={Repeat}
          title="No habits yet"
          action={
            <Button onClick={() => navigate('habits')}>
              Open My Habits
              <ArrowRight size={14} aria-hidden />
            </Button>
          }
        >
          Track something you want to do regularly and keep a streak going.
        </EmptyState>
      );
    }
    const waiting = summary.due.slice(0, SHOWN);
    return (
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-4">
          <ProgressRing
            value={summary.weekPercent ?? 0}
            size={72}
            stroke={7}
            label="Habits kept this week"
          />
          <dl className="grid flex-1 grid-cols-2 gap-x-4 text-[13px]">
            <div>
              <dt className="text-xs text-muted">Done today</dt>
              <dd className="font-display text-lg font-semibold tabular-nums">
                {summary.relevant === 0 ? 'None due' : `${summary.done} of ${summary.relevant}`}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Best streak</dt>
              <dd className="truncate font-display text-lg font-semibold tabular-nums">
                {summary.best ? streakText(summary.best.streaks) : 'None yet'}
              </dd>
            </div>
          </dl>
        </div>
        {waiting.length === 0 ? (
          <p className="text-[13px] text-muted">
            {summary.relevant === 0 ? 'No habits are due today.' : 'Every habit is done for today.'}
          </p>
        ) : (
          <ul aria-label="Habits due today" className="flex flex-col gap-1">
            {waiting.map((habit) => (
              <li key={habit.id} className="flex items-center gap-2.5 rounded-lg px-1 py-1">
                <TodayCheck habit={habit} facts={habitFacts(habit, logs, today)} today={today} />
                <button
                  type="button"
                  onClick={() => {
                    open(habit.id);
                    navigate('habits');
                  }}
                  aria-label={`Open habit ${habit.name}`}
                  className="flex min-w-0 flex-1 flex-col text-left"
                >
                  <span className="truncate text-[13px] font-medium">{habit.name}</span>
                  <span className="truncate text-xs text-muted">{describeSchedule(habit)}</span>
                </button>
              </li>
            ))}
            {summary.due.length > SHOWN && (
              <li className="px-1 text-xs text-muted">
                {summary.due.length - SHOWN} more due today
              </li>
            )}
          </ul>
        )}
      </div>
    );
  };

  return (
    <Card
      title="Habits"
      className={className}
      aside={
        active.length > 0 ? (
          <Button variant="ghost" onClick={() => navigate('habits')}>
            All habits
            <ArrowRight size={14} aria-hidden />
          </Button>
        ) : undefined
      }
    >
      {body()}
    </Card>
  );
}
