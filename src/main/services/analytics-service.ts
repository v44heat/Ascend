import { toDateKey } from '../../shared/dates';
import { addDays, daysBetween } from '../../shared/dates';
import {
  MAX_RANGE_DAYS,
  type AnalyticsRange,
  type AnalyticsReport,
  type DailyPoint,
  type HabitConsistency,
  type ProjectComparison,
  type StatusCounts,
} from '../../shared/analytics';
import {
  combinedPercent,
  logsByDate,
  periodStats,
  streaks,
  weekStartOf,
} from '../../shared/habit-stats';
import { projectProgress } from '../../shared/progress';
import type { Db } from '../db/database';
import { AnalyticsRepository } from '../repositories/analytics-repository';
import { HabitService } from './habit-service';
import { ProjectService } from './project-service';

/** Weeks shown per habit in the consistency view. */
const HABIT_WEEKS = 26;

/** Local midnight at the start of a day, as a UTC instant. */
const startOfDay = (key: string) => {
  const [year, month, day] = key.split('-').map(Number) as [number, number, number];
  return new Date(year, month - 1, day).toISOString();
};

/**
 * Answers analytics questions from the records in the database. Every figure is counted from
 * stored rows; nothing is estimated or cached. History (completions, creations, check-ins) is kept
 * apart from the current position (what is open, overdue or in progress right now).
 */
export class AnalyticsService {
  private readonly repository: AnalyticsRepository;
  private readonly projects: ProjectService;
  private readonly habits: HabitService;

  constructor(
    db: Db,
    private readonly now: () => Date = () => new Date(),
  ) {
    this.repository = new AnalyticsRepository(db);
    this.projects = new ProjectService(db, now);
    this.habits = new HabitService(db, now);
  }

  report(request: AnalyticsRange): AnalyticsReport {
    const today = toDateKey(this.now());
    const to = request.to > today ? today : request.to;
    const from = this.resolveFrom(request.from, to, today);

    const daily = this.history(from, to);
    const totals = daily.reduce(
      (sum, point) => ({
        completed: sum.completed + point.completed,
        onTime: sum.onTime + point.onTime,
        created: sum.created + point.created,
      }),
      { completed: 0, onTime: 0, created: 0 },
    );
    const completions = this.repository.completions(startOfDay(from), startOfDay(addDays(to, 1)));
    const undated = completions.filter((item) => item.dueDate === null).length;

    const { projects, habits } = {
      projects: this.projects.snapshot(),
      habits: this.habits.snapshot(),
    };
    const milestonesCompleted = projects.projects
      .flatMap((project) => project.milestones)
      .filter((milestone) => {
        if (!milestone.completedAt) return false;
        const day = toDateKey(new Date(milestone.completedAt));
        return day >= from && day <= to;
      }).length;

    const outstanding = this.repository.outstanding(today);
    const counts = this.repository.statuses();
    const statuses: StatusCounts = {
      pending: counts['pending'] ?? 0,
      in_progress: counts['in_progress'] ?? 0,
      completed: counts['completed'] ?? 0,
      cancelled: counts['cancelled'] ?? 0,
    };

    const habitRows = this.habitConsistency(habits, from, to, today);
    return {
      range: { from, to },
      today,
      daily,
      totals: {
        ...totals,
        late: totals.completed - totals.onTime - undated,
        undated,
        milestonesCompleted,
      },
      outstanding: {
        open: statuses.pending + statuses.in_progress,
        pending: statuses.pending,
        inProgress: statuses.in_progress,
        ...outstanding,
      },
      statuses,
      projects: this.projectComparison(projects, today),
      habits: habitRows,
      habitOverall: combinedPercent(
        habitRows.map((row) => ({
          done: row.done,
          expected: row.expected,
          skipped: row.skipped,
          missed: row.missed,
          percent: row.percent,
        })),
      ),
    };
  }

  /** `null` means the first record; with no records the last 30 days. */
  private resolveFrom(requested: string | null, to: string, today: string): string {
    if (requested !== null) return requested;
    const { instants, days } = this.repository.earliest();
    const first = [...instants.map((instant) => toDateKey(new Date(instant))), ...days]
      .filter((day) => day <= to)
      .sort()[0];
    const fallback = addDays(to, -29);
    const start = first ?? fallback;
    // Never longer than the limit, even if old records exist.
    const limit = addDays(today, -(MAX_RANGE_DAYS - 1));
    return start < limit ? limit : start;
  }

  private history(from: string, to: string): DailyPoint[] {
    const days = daysBetween(from, to) + 1;
    const points = new Map<string, DailyPoint>();
    for (let index = 0; index < days; index += 1) {
      const date = addDays(from, index);
      points.set(date, { date, completed: 0, onTime: 0, created: 0 });
    }
    const lower = startOfDay(from);
    const upper = startOfDay(addDays(to, 1));
    for (const item of this.repository.completions(lower, upper)) {
      const date = toDateKey(new Date(item.completedAt));
      const point = points.get(date);
      if (!point) continue;
      point.completed += 1;
      if (item.dueDate !== null && date <= item.dueDate) point.onTime += 1;
    }
    for (const instant of this.repository.created(lower, upper)) {
      const point = points.get(toDateKey(new Date(instant)));
      if (point) point.created += 1;
    }
    return [...points.values()];
  }

  private projectComparison(
    snapshot: ReturnType<ProjectService['snapshot']>,
    today: string,
  ): ProjectComparison[] {
    const goals = new Map(snapshot.goals.map((goal) => [goal.id, goal]));
    return snapshot.projects
      .filter(
        (project) => !project.archived && !(project.goalId && goals.get(project.goalId)?.archived),
      )
      .map((project) => ({
        id: project.id,
        title: project.title,
        goalTitle: project.goalId ? (goals.get(project.goalId)?.title ?? null) : null,
        progress: projectProgress(
          project.milestones.map((milestone) => ({
            id: milestone.id,
            done: milestone.completedAt !== null,
            weight: milestone.weight,
          })),
          project.weighted,
        ),
        done: project.milestones.filter((milestone) => milestone.completedAt !== null).length,
        total: project.milestones.length,
        overdue: project.milestones.filter(
          (milestone) =>
            milestone.completedAt === null &&
            milestone.dueDate !== null &&
            milestone.dueDate < today,
        ).length,
        weighted: project.weighted,
      }));
  }

  private habitConsistency(
    snapshot: ReturnType<HabitService['snapshot']>,
    from: string,
    to: string,
    today: string,
  ): HabitConsistency[] {
    const firstWeek = addDays(weekStartOf(to), -(HABIT_WEEKS - 1) * 7);
    const heatFrom = weekStartOf(from) > firstWeek ? weekStartOf(from) : firstWeek;
    return snapshot.habits
      .filter((habit) => !habit.archived)
      .map((habit) => {
        const byDate = logsByDate(snapshot.logs, habit.id);
        const stats = periodStats(habit, byDate, from, to, today);
        const run = streaks(habit, byDate, today);
        const weeks: HabitConsistency['weeks'] = [];
        for (let start = heatFrom; start <= to; start = addDays(start, 7)) {
          weeks.push({
            start,
            percent: periodStats(habit, byDate, start, addDays(start, 6), today).percent,
          });
        }
        return {
          id: habit.id,
          name: habit.name,
          kind: habit.kind,
          percent: stats.percent,
          done: stats.done,
          expected: stats.expected,
          skipped: stats.skipped,
          missed: stats.missed,
          currentStreak: run.current,
          longestStreak: run.longest,
          streakUnit: run.unit,
          weeks,
        };
      });
  }
}
