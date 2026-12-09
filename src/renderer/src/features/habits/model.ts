import { addDays } from '../../../../shared/dates';
import {
  combinedPercent,
  dayState,
  logsByDate,
  periodStats,
  streaks,
  todayStatus,
  weekStartOf,
  type DayState,
  type LogsByDate,
  type PeriodStats,
  type Streaks,
  type TodayStatus,
} from '../../../../shared/habit-stats';
import type { Habit, HabitLog } from '../../../../shared/habits';

export interface HabitFacts {
  byDate: LogsByDate;
  streaks: Streaks;
  today: TodayStatus;
  /** This week, Monday to Sunday. */
  week: PeriodStats;
  /** The last seven days, oldest first, ending today. */
  recent: { date: string; state: DayState }[];
}

export function habitFacts(habit: Habit, logs: readonly HabitLog[], today: string): HabitFacts {
  const byDate = logsByDate(logs, habit.id);
  const start = weekStartOf(today);
  return {
    byDate,
    streaks: streaks(habit, byDate, today),
    today: todayStatus(habit, byDate, today),
    week: periodStats(habit, byDate, start, addDays(start, 6), today),
    recent: Array.from({ length: 7 }, (_, index) => {
      const date = addDays(today, index - 6);
      return { date, state: dayState(habit, byDate, date, today) };
    }),
  };
}

export const streakText = (value: Streaks) =>
  `${value.current} ${value.unit}${value.current === 1 ? '' : 's'}`;

export interface HabitSummary {
  /** Habits that ask for something today, or were already dealt with today. */
  relevant: number;
  done: number;
  /** Habits still waiting for a check-in today. */
  due: Habit[];
  weekPercent: number | null;
  best: { habit: Habit; streaks: Streaks } | null;
}

/** The numbers behind the overview card and the top of the habits page. */
export function habitSummary(
  habits: readonly Habit[],
  logs: readonly HabitLog[],
  today: string,
): HabitSummary {
  const active = habits.filter((habit) => !habit.archived);
  const facts = active.map((habit) => ({ habit, ...habitFacts(habit, logs, today) }));
  const relevant = facts.filter(
    (item) => item.today.due || item.today.state === 'done' || item.today.state === 'skipped',
  );
  const best = facts
    .filter((item) => item.streaks.current > 0)
    .sort((a, b) => b.streaks.current - a.streaks.current)[0];
  return {
    relevant: relevant.length,
    done: relevant.filter((item) => item.today.state === 'done').length,
    due: relevant.filter((item) => item.today.due).map((item) => item.habit),
    weekPercent: combinedPercent(facts.map((item) => item.week)),
    best: best ? { habit: best.habit, streaks: best.streaks } : null,
  };
}
