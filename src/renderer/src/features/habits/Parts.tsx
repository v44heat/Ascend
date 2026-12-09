import { Check, FastForward } from 'lucide-react';
import type { DayState } from '../../../../shared/habit-stats';
import type { Habit } from '../../../../shared/habits';
import { cn } from '../../lib/cn';
import { useHabits } from '../../stores/habits';
import { longDate } from '../calendar/events';
import type { HabitFacts } from './model';

const DOT_STYLES: Record<DayState, string> = {
  done: 'bg-success',
  skipped: 'border border-faint bg-transparent',
  // A day that was not recorded is shown quietly. It is a record, not a failure.
  missed: 'border border-line-strong bg-transparent',
  due: 'border-2 border-accent bg-transparent',
  upcoming: 'bg-raised',
  off: 'bg-raised opacity-50',
};

const DOT_LABELS: Record<DayState, string> = {
  done: 'done',
  skipped: 'skipped',
  missed: 'not recorded',
  due: 'due today',
  upcoming: 'upcoming',
  off: 'not scheduled',
};

/** The last seven days of a habit as small dots. */
export function RecentDots({ recent }: { recent: HabitFacts['recent'] }) {
  return (
    <ul aria-label="Last seven days" className="flex items-center gap-1">
      {recent.map(({ date, state }) => (
        <li
          key={date}
          title={`${longDate(date)}: ${DOT_LABELS[state]}`}
          aria-label={`${longDate(date)}: ${DOT_LABELS[state]}`}
          className={cn('size-2.5 rounded-full', DOT_STYLES[state])}
        />
      ))}
    </ul>
  );
}

/** Checks a habit off for today, or undoes it. */
export function TodayCheck({
  habit,
  facts,
  today,
}: {
  habit: Habit;
  facts: HabitFacts;
  today: string;
}) {
  const checkIn = useHabits((state) => state.checkIn);
  const clear = useHabits((state) => state.clearCheckIn);
  const state = facts.today.state;
  const done = state === 'done';
  const skipped = state === 'skipped';
  const unavailable = state === 'off';
  const label = done
    ? `Undo today’s check-in for ${habit.name}`
    : skipped
      ? `Undo skipping ${habit.name} today`
      : `Mark ${habit.name} done for today`;
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={unavailable}
      onClick={() => void (done || skipped ? clear(habit, today) : checkIn(habit, today, 'done'))}
      className={cn(
        'flex size-8 shrink-0 items-center justify-center rounded-full border-2 transition-colors disabled:opacity-40',
        done
          ? 'border-success bg-success text-canvas'
          : skipped
            ? 'border-faint text-faint'
            : 'border-line-strong text-transparent hover:border-accent hover:text-accent',
      )}
    >
      {skipped ? <FastForward size={14} aria-hidden /> : <Check size={16} aria-hidden />}
    </button>
  );
}

/** Skips today without ending the streak. Not offered for times-a-week habits. */
export function SkipButton({ habit, today }: { habit: Habit; today: string }) {
  const checkIn = useHabits((state) => state.checkIn);
  return (
    <button
      type="button"
      onClick={() => void checkIn(habit, today, 'skipped')}
      aria-label={`Skip ${habit.name} today`}
      className="h-7 rounded-md px-2 text-xs text-muted hover:bg-raised hover:text-ink"
    >
      Skip
    </button>
  );
}
