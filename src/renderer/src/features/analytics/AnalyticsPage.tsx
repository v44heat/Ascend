import { ChartColumn } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import {
  byMonth,
  byWeek,
  onTimeRate,
  type AnalyticsReport,
  type Bucket,
} from '../../../../shared/analytics';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { Input } from '../../components/ui/Field';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { Skeleton } from '../../components/ui/Skeleton';
import { useAnalytics, type RangePreset } from '../../stores/analytics';
import { useNavigation } from '../../stores/navigation';
import {
  DailyChart,
  HabitChart,
  MonthlyChart,
  ProjectChart,
  STATUS_META,
  StatusChart,
  WeeklyChart,
} from './Charts';
import { heatColor, longDay, monthLabel, percent, shortDate } from './format';

const PRESETS: { value: RangePreset; label: string }[] = [
  { value: '7d', label: '7 days' },
  { value: '30d', label: '30 days' },
  { value: '90d', label: '90 days' },
  { value: 'year', label: 'This year' },
  { value: 'all', label: 'All time' },
  { value: 'custom', label: 'Custom' },
];

/** The most days drawn in the daily chart. Longer ranges are summarised by week and month. */
const DAILY_LIMIT = 120;

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-xl border border-line bg-surface px-4 py-3 shadow-card">
      <dt className="text-xs text-muted">{label}</dt>
      <dd>
        <span className="font-display text-xl font-semibold tabular-nums">{value}</span>
        {hint && <span className="mt-0.5 block text-xs text-muted">{hint}</span>}
      </dd>
    </div>
  );
}

function Group({ title, note, children }: { title: string; note: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="flex flex-col gap-2">
      <div className="flex flex-wrap items-baseline gap-x-3">
        <h2 className="font-display text-[15px] font-semibold">{title}</h2>
        <p className="text-xs text-muted">{note}</p>
      </div>
      {children}
    </section>
  );
}

/** The numbers behind a chart, for anyone who prefers a table or uses a screen reader. */
function DataTable({
  caption,
  columns,
  rows,
}: {
  caption: string;
  columns: string[];
  rows: (string | number)[][];
}) {
  return (
    <details className="mt-3 text-[13px]">
      <summary className="cursor-pointer rounded text-xs text-muted hover:text-ink">
        Show the numbers
      </summary>
      <div className="mt-2 max-h-64 overflow-auto rounded-lg border border-line">
        <table className="w-full border-collapse text-left tabular-nums">
          <caption className="sr-only">{caption}</caption>
          <thead className="sticky top-0 bg-raised text-xs text-muted">
            <tr>
              {columns.map((column, index) => (
                <th
                  key={column}
                  scope="col"
                  className={`px-3 py-1.5 font-medium ${index > 0 ? 'text-right' : ''}`}
                >
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={String(row[0])} className="border-t border-line">
                {row.map((cell, index) =>
                  index === 0 ? (
                    <th key={index} scope="row" className="px-3 py-1.5 text-left font-normal">
                      {cell}
                    </th>
                  ) : (
                    <td key={index} className="px-3 py-1.5 text-right">
                      {cell}
                    </td>
                  ),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

const NoData = ({ children }: { children: ReactNode }) => (
  <p className="py-10 text-center text-[13px] text-muted">{children}</p>
);

function RangeBar() {
  const { preset, custom, problem, report, setPreset, setCustom } = useAnalytics();
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-3">
        <SegmentedControl
          label="Date range"
          value={preset}
          options={PRESETS}
          onChange={setPreset}
        />
        {preset === 'custom' && (
          <div className="flex items-center gap-2 text-[13px]">
            <label className="flex items-center gap-1.5 text-muted">
              From
              <Input
                type="date"
                value={custom.from}
                max={custom.to}
                onChange={(event) => setCustom({ from: event.target.value })}
                className="w-40"
              />
            </label>
            <label className="flex items-center gap-1.5 text-muted">
              To
              <Input
                type="date"
                value={custom.to}
                min={custom.from}
                onChange={(event) => setCustom({ to: event.target.value })}
                className="w-40"
              />
            </label>
          </div>
        )}
        {report && (
          <p aria-live="polite" className="ml-auto text-xs text-muted">
            Showing {longDay(report.range.from)} to {longDay(report.range.to)} (
            {report.daily.length} {report.daily.length === 1 ? 'day' : 'days'})
          </p>
        )}
      </div>
      {problem && (
        <p role="alert" className="text-xs text-danger">
          {problem}
        </p>
      )}
    </div>
  );
}

function Summary({ report }: { report: AnalyticsReport }) {
  const { totals, outstanding, habitOverall } = report;
  const rate = onTimeRate(totals);
  return (
    <div className="flex flex-col gap-5">
      <Group
        title="In the selected range"
        note="Counted from records of what happened on those days."
      >
        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          <Stat label="Tasks completed" value={String(totals.completed)} />
          <Stat
            label="Finished on time"
            value={rate === null ? 'No data' : `${Math.round(rate)}%`}
            hint={
              rate === null
                ? 'Needs tasks with due dates'
                : `${totals.onTime} on time, ${totals.late} late`
            }
          />
          <Stat label="Tasks created" value={String(totals.created)} />
          <Stat label="Milestones completed" value={String(totals.milestonesCompleted)} />
          <Stat
            label="Habit consistency"
            value={percent(habitOverall)}
            hint={
              report.habits.length ? `${report.habits.length} active habits` : 'No active habits'
            }
          />
        </dl>
      </Group>
      <Group title="Right now" note="The current position. It does not depend on the date range.">
        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat
            label="Open tasks"
            value={String(outstanding.open)}
            hint={`${outstanding.pending} pending`}
          />
          <Stat label="In progress" value={String(outstanding.inProgress)} />
          <Stat label="Due today" value={String(outstanding.dueToday)} />
          <Stat
            label="Overdue"
            value={String(outstanding.overdue)}
            hint={
              outstanding.undated ? `${outstanding.undated} open without a due date` : undefined
            }
          />
        </dl>
      </Group>
    </div>
  );
}

function HabitHeatmap({ habits }: { habits: AnalyticsReport['habits'] }) {
  const weeks = habits[0]?.weeks ?? [];
  return (
    <div className="mt-4 overflow-x-auto">
      <div role="table" aria-label="Habit consistency by week" className="min-w-max text-xs">
        <div role="row" className="flex items-center gap-1 pb-1 text-faint">
          <span role="columnheader" className="w-36 shrink-0">
            Week starting
          </span>
          {weeks.map((week, index) => (
            <span
              key={week.start}
              role="columnheader"
              className="w-5 shrink-0 overflow-visible whitespace-nowrap text-left"
              title={shortDate(week.start)}
            >
              {index % 4 === 0 ? shortDate(week.start) : ''}
            </span>
          ))}
        </div>
        {habits.map((habit) => (
          <div role="row" key={habit.id} className="flex items-center gap-1 py-0.5">
            <span role="rowheader" className="w-36 shrink-0 truncate text-[13px]">
              {habit.name}
            </span>
            {habit.weeks.map((week) => (
              <span
                key={week.start}
                role="cell"
                aria-label={`${habit.name}, week of ${shortDate(week.start)}: ${percent(week.percent)}`}
                title={`Week of ${shortDate(week.start)}: ${percent(week.percent)}`}
                style={{ background: heatColor(week.percent) }}
                className="h-5 w-5 shrink-0 rounded-[4px] border border-line"
              />
            ))}
          </div>
        ))}
      </div>
      <p className="mt-2 text-xs text-muted">
        Each square is one week. The greener it is, the more of that week’s schedule was kept. An
        empty square means the habit had nothing scheduled yet.
      </p>
    </div>
  );
}

function Dashboard({ report }: { report: AnalyticsReport }) {
  const navigate = useNavigation((state) => state.navigate);
  const [grain, setGrain] = useState<'week' | 'month'>('week');
  const weeks = byWeek(report.daily);
  const months = byMonth(report.daily);
  const daily = report.daily.slice(-DAILY_LIMIT);
  const records: Bucket[] = grain === 'week' ? weeks : months;
  const recordLabel = (bucket: Bucket) =>
    grain === 'week' ? `Week of ${shortDate(bucket.key)}` : monthLabel(bucket.key);
  const status = report.statuses;
  const taskTotal = STATUS_META.reduce((sum, meta) => sum + status[meta.key], 0);
  const hasHistory = report.totals.completed > 0 || report.totals.created > 0;

  return (
    <div className="flex flex-col gap-5">
      <Summary report={report} />

      <div className="grid gap-4 xl:grid-cols-2">
        <Card
          title="Weekly completion"
          description="Tasks completed per week, weeks starting on Monday."
        >
          {report.totals.completed === 0 ? (
            <NoData>No tasks were completed in this range.</NoData>
          ) : (
            <>
              <WeeklyChart weeks={weeks} />
              <DataTable
                caption="Tasks completed each week"
                columns={['Week of', 'Completed', 'On time']}
                rows={weeks.map((week) => [shortDate(week.key), week.completed, week.onTime])}
              />
            </>
          )}
        </Card>
        <Card
          title="Monthly productivity"
          description="Tasks created and completed in each month. The current month is still in progress."
        >
          {!hasHistory ? (
            <NoData>Nothing was created or completed in this range.</NoData>
          ) : (
            <>
              <MonthlyChart months={months} />
              <DataTable
                caption="Tasks created and completed each month"
                columns={['Month', 'Completed', 'Created']}
                rows={months.map((month) => [
                  monthLabel(month.key),
                  month.completed,
                  month.created,
                ])}
              />
            </>
          )}
        </Card>
      </div>

      <Card
        title="Daily completion"
        description={
          report.daily.length > DAILY_LIMIT
            ? `The most recent ${DAILY_LIMIT} days of this range.`
            : 'Tasks completed on each day.'
        }
      >
        {report.totals.completed === 0 ? (
          <NoData>No tasks were completed in this range.</NoData>
        ) : (
          <>
            <DailyChart daily={daily} />
            <DataTable
              caption="Tasks completed each day"
              columns={['Day', 'Completed', 'On time']}
              rows={daily.map((point) => [shortDate(point.date), point.completed, point.onTime])}
            />
          </>
        )}
      </Card>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card title="Task status" description="Right now, all tasks that have not been deleted.">
          {taskTotal === 0 ? (
            <NoData>There are no tasks yet.</NoData>
          ) : (
            <div className="flex flex-wrap items-center gap-6">
              <div className="min-w-44 flex-1">
                <StatusChart statuses={status} />
              </div>
              <ul aria-label="Tasks by status" className="flex flex-col gap-2 text-[13px]">
                {STATUS_META.map((meta) => (
                  <li key={meta.key} className="flex items-center gap-2">
                    <span
                      aria-hidden
                      className="size-3 rounded-sm"
                      style={{ background: meta.color }}
                    />
                    <span className="w-24 text-muted">{meta.label}</span>
                    <span className="font-medium tabular-nums">{status[meta.key]}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Card>

        <Card title="Project progress" description="Right now, active projects side by side.">
          {report.projects.length === 0 ? (
            <EmptyState
              icon={ChartColumn}
              title="No projects to compare"
              action={
                <Button onClick={() => navigate('projects')}>Open Goals &amp; Projects</Button>
              }
            >
              Active projects appear here with their milestone progress.
            </EmptyState>
          ) : (
            <>
              <ProjectChart projects={report.projects} />
              <DataTable
                caption="Progress of each active project"
                columns={['Project', 'Progress', 'Milestones done', 'Overdue']}
                rows={report.projects.map((project) => [
                  project.title,
                  `${Math.round(project.progress)}%`,
                  `${project.done} of ${project.total}`,
                  project.overdue,
                ])}
              />
            </>
          )}
        </Card>
      </div>

      <Card
        title="Habit consistency"
        description="How closely each active habit’s schedule was kept in the selected range."
      >
        {report.habits.length === 0 ? (
          <EmptyState
            icon={ChartColumn}
            title="No habits to report"
            action={<Button onClick={() => navigate('habits')}>Open My Habits</Button>}
          >
            Create a habit and check it off to see how consistent you are.
          </EmptyState>
        ) : (
          <>
            <HabitChart habits={report.habits} />
            <HabitHeatmap habits={report.habits} />
            <DataTable
              caption="Habit consistency in the selected range"
              columns={['Habit', 'Kept', 'Done of expected', 'Current streak', 'Longest streak']}
              rows={report.habits.map((habit) => [
                habit.name,
                percent(habit.percent),
                `${habit.done} of ${habit.expected}`,
                `${habit.currentStreak} ${habit.streakUnit}${habit.currentStreak === 1 ? '' : 's'}`,
                `${habit.longestStreak} ${habit.streakUnit}${habit.longestStreak === 1 ? '' : 's'}`,
              ])}
            />
          </>
        )}
      </Card>

      <Card
        title="Historical completion records"
        description="What was finished and created in the selected range. Reopened tasks are not counted."
        aside={
          <SegmentedControl
            label="Group records by"
            value={grain}
            options={[
              { value: 'week', label: 'Weekly' },
              { value: 'month', label: 'Monthly' },
            ]}
            onChange={setGrain}
          />
        }
      >
        {records.length === 0 ? (
          <NoData>No records in this range.</NoData>
        ) : (
          <div className="overflow-x-auto">
            <table
              aria-label="Historical completion records"
              className="w-full border-collapse text-left text-[13px] tabular-nums"
            >
              <thead className="text-xs text-muted">
                <tr className="border-b border-line">
                  <th scope="col" className="py-2 pr-3 font-medium">
                    Period
                  </th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">
                    Completed
                  </th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">
                    On time
                  </th>
                  <th scope="col" className="py-2 pl-3 text-right font-medium">
                    Created
                  </th>
                </tr>
              </thead>
              <tbody>
                {[...records].reverse().map((bucket) => (
                  <tr key={bucket.key} className="border-b border-line last:border-b-0">
                    <th scope="row" className="py-2 pr-3 font-normal">
                      {recordLabel(bucket)}
                    </th>
                    <td className="px-3 py-2 text-right">{bucket.completed}</td>
                    <td className="px-3 py-2 text-right">{bucket.onTime}</td>
                    <td className="py-2 pl-3 text-right">{bucket.created}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

export function AnalyticsPage() {
  const { status, error, report, load } = useAnalytics();
  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="flex flex-col gap-5">
      <RangeBar />
      {report ? (
        <Dashboard report={report} />
      ) : status === 'error' ? (
        <div role="alert" className="mx-auto max-w-sm py-16 text-center">
          <p className="font-display text-lg font-semibold">Analytics could not be loaded</p>
          <p className="mt-2 text-muted">{error}</p>
          <Button className="mt-4" onClick={() => void load()}>
            Try again
          </Button>
        </div>
      ) : (
        <div aria-busy="true" aria-label="Loading analytics" className="flex flex-col gap-3">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      )}
    </div>
  );
}
