import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Pencil,
} from 'lucide-react';
import { useState } from 'react';
import { addDays, addMonths, toDateKey } from '../../../../shared/dates';
import {
  dayState,
  describeSchedule,
  missedDates,
  periodStats,
  weekStartOf,
  type DayState,
} from '../../../../shared/habit-stats';
import type { Habit } from '../../../../shared/habits';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { IconButton } from '../../components/ui/IconButton';
import { cn } from '../../lib/cn';
import { useNow } from '../../lib/useNow';
import { useHabits } from '../../stores/habits';
import { useHabitView } from '../../stores/habitView';
import { describePeriod, longDate, monthGrid, isSameMonth, weekdayName } from '../calendar/events';
import { ProgressBar } from '../projects/ProgressRing';
import { DayDialog } from './DayDialog';
import { HabitDialog } from './HabitDialog';
import { habitFacts, streakText } from './model';
import { SkipButton, TodayCheck } from './Parts';

const CELL_STYLES: Record<DayState, string> = {
  done: 'border-success bg-success-soft text-success',
  skipped: 'border-faint text-muted',
  missed: 'border-line-strong text-muted',
  due: 'border-accent text-ink',
  upcoming: 'border-line text-faint',
  off: 'border-transparent text-faint',
};

const STATE_WORDS: Record<DayState, string> = {
  done: 'done',
  skipped: 'skipped',
  missed: 'not recorded',
  due: 'due',
  upcoming: 'upcoming',
  off: 'not scheduled',
};

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-xl border border-line bg-surface px-4 py-3 shadow-card">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="font-display text-xl font-semibold tabular-nums">{value}</dd>
      {hint && <p className="mt-0.5 text-xs text-muted">{hint}</p>}
    </div>
  );
}

const percentText = (value: number | null) => (value === null ? '–' : `${Math.round(value)}%`);

/** One habit: its streaks, a month calendar of every day, weekly rates and missed days. */
export function HabitDetail({ habit }: { habit: Habit }) {
  const now = useNow();
  const today = toDateKey(now);
  const logs = useHabits((state) => state.logs);
  const setArchived = useHabits((state) => state.setArchived);
  const close = useHabitView((state) => state.close);
  const [month, setMonth] = useState(today);
  const [editing, setEditing] = useState(false);
  const [recording, setRecording] = useState<string | null>(null);

  const facts = habitFacts(habit, logs, today);
  const { byDate } = facts;
  const notes = new Map(
    logs.filter((log) => log.habitId === habit.id).map((log) => [log.date, log.note]),
  );
  const checkIns = [...byDate.values()].filter((status) => status === 'done').length;
  const last30 = periodStats(habit, byDate, addDays(today, -29), today, today);
  const weeks = Array.from({ length: 8 }, (_, index) => {
    const start = addDays(weekStartOf(today), (index - 7) * 7);
    return { start, stats: periodStats(habit, byDate, start, addDays(start, 6), today) };
  });
  const missed = missedDates(habit, byDate, today, 10);
  const weekly = habit.kind === 'weekly_count';
  const canRecord = (date: string) =>
    date <= today && date >= habit.startDate && (habit.endDate === null || date <= habit.endDate);
  const recordingDay = recording
    ? { status: byDate.get(recording) ?? null, note: notes.get(recording) ?? '' }
    : null;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="ghost" onClick={close}>
          <ArrowLeft size={14} aria-hidden />
          My Habits
        </Button>
        <span className="flex-1" />
        <IconButton
          label={habit.archived ? 'Restore habit' : 'Archive habit'}
          icon={habit.archived ? ArchiveRestore : Archive}
          onClick={() => void setArchived(habit, !habit.archived)}
        />
        <Button onClick={() => setEditing(true)}>
          <Pencil size={14} aria-hidden />
          Edit habit
        </Button>
      </div>

      <section
        aria-label="Habit summary"
        className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-5 shadow-card"
      >
        <div className="flex flex-wrap items-center gap-2">
          {!habit.archived && <TodayCheck habit={habit} facts={facts} today={today} />}
          <h2 className="font-display text-xl font-semibold">{habit.name}</h2>
          <Badge tone="accent">{describeSchedule(habit)}</Badge>
          {habit.archived && <Badge>Archived</Badge>}
          {!habit.archived && facts.today.due && !weekly && (
            <SkipButton habit={habit} today={today} />
          )}
        </div>
        {habit.description && <p className="text-[13px] text-muted">{habit.description}</p>}
        <p className="text-xs text-muted">
          Starts {longDate(habit.startDate)}
          {habit.endDate ? `, ends ${longDate(habit.endDate)}` : ''}.
          {weekly && facts.today.weekDone !== null && (
            <>
              {' '}
              This week: {facts.today.weekDone} of {habit.weeklyTarget}.
            </>
          )}
        </p>
      </section>

      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Current streak" value={streakText(facts.streaks)} />
        <Stat
          label="Longest streak"
          value={`${facts.streaks.longest} ${facts.streaks.unit}${facts.streaks.longest === 1 ? '' : 's'}`}
        />
        <Stat
          label="Last 30 days"
          value={percentText(last30.percent)}
          hint={`${last30.done} of ${last30.expected}`}
        />
        <Stat label="Total check-ins" value={String(checkIns)} />
      </dl>

      <div className="grid gap-4 lg:grid-cols-5">
        <section
          aria-label="Habit calendar"
          className="rounded-xl border border-line bg-surface p-4 shadow-card lg:col-span-3"
        >
          <div className="mb-3 flex items-center gap-1">
            <IconButton
              label="Previous month"
              icon={ChevronLeft}
              onClick={() => setMonth(addMonths(month, -1, Number(month.slice(8, 10))))}
            />
            <IconButton
              label="Next month"
              icon={ChevronRight}
              onClick={() => setMonth(addMonths(month, 1, Number(month.slice(8, 10))))}
            />
            <h3 aria-live="polite" className="flex-1 pl-2 font-display text-[15px] font-semibold">
              {describePeriod('month', month)}
            </h3>
            <Button onClick={() => setMonth(today)}>Today</Button>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-xs text-muted">
            {monthGrid(month)[0]?.map((day) => (
              <span key={day}>{weekdayName(day)}</span>
            ))}
          </div>
          <div className="mt-1 grid grid-cols-7 gap-1">
            {monthGrid(month)
              .flat()
              .map((date) => {
                const state = dayState(habit, byDate, date, today);
                const inMonth = isSameMonth(date, month);
                const enabled = canRecord(date);
                return (
                  <button
                    key={date}
                    type="button"
                    disabled={!enabled}
                    onClick={() => setRecording(date)}
                    aria-label={`${longDate(date)}: ${STATE_WORDS[state]}`}
                    className={cn(
                      'flex aspect-square min-h-9 items-center justify-center rounded-lg border text-[13px] tabular-nums transition-colors',
                      CELL_STYLES[state],
                      !inMonth && 'opacity-35',
                      date === today && 'ring-1 ring-accent ring-offset-1 ring-offset-surface',
                      enabled ? 'hover:bg-raised' : 'cursor-default',
                    )}
                  >
                    {Number(date.slice(8, 10))}
                  </button>
                );
              })}
          </div>
          <p className="mt-3 text-xs text-muted">
            Select a day to record it, change it or fill in a day you missed. Green is done, a grey
            outline is skipped, and a plain outline is a scheduled day with nothing recorded.
          </p>
        </section>

        <div className="flex flex-col gap-4 lg:col-span-2">
          <section
            aria-label="Weekly completion"
            className="rounded-xl border border-line bg-surface p-4 shadow-card"
          >
            <h3 className="mb-3 font-display text-[15px] font-semibold">Weekly completion</h3>
            <ul className="flex flex-col gap-2.5">
              {weeks.map(({ start, stats }) => (
                <li key={start} className="flex flex-col gap-1">
                  <span className="flex items-baseline justify-between text-xs">
                    <span className="text-muted">
                      Week of{' '}
                      {new Date(`${start}T12:00:00`).toLocaleDateString(undefined, {
                        day: 'numeric',
                        month: 'short',
                      })}
                    </span>
                    <span className="tabular-nums">
                      {stats.percent === null
                        ? 'Not started'
                        : `${Math.round(stats.percent)}% · ${stats.done} of ${stats.expected}`}
                    </span>
                  </span>
                  <ProgressBar
                    value={stats.percent ?? 0}
                    label={`Week of ${start}: ${percentText(stats.percent)}`}
                  />
                </li>
              ))}
            </ul>
          </section>

          <section
            aria-label="Missed days"
            className="rounded-xl border border-line bg-surface p-4 shadow-card"
          >
            <h3 className="font-display text-[15px] font-semibold">
              {weekly ? 'Weeks below target' : 'Days not recorded'}
            </h3>
            <p className="mt-0.5 mb-2 text-xs text-muted">
              Only a record. Nothing here becomes a task or a failure.
            </p>
            {missed.length === 0 ? (
              <p className="text-[13px] text-muted">Nothing missed so far.</p>
            ) : (
              <ul className="flex flex-col">
                {missed.map((date) => (
                  <li
                    key={date}
                    className="flex items-center justify-between gap-2 border-t border-line py-1.5 first:border-t-0"
                  >
                    <span className="text-[13px]">
                      {weekly ? `Week of ${longDate(date)}` : longDate(date)}
                    </span>
                    {!weekly && (
                      <Button
                        onClick={() => setRecording(date)}
                        aria-label={`Record ${longDate(date)}`}
                      >
                        Record
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>

      {editing && <HabitDialog habit={habit} onClose={() => setEditing(false)} />}
      {recording && recordingDay && (
        <DayDialog
          habit={habit}
          date={recording}
          current={recordingDay.status}
          note={recordingDay.note}
          onClose={() => setRecording(null)}
        />
      )}
    </div>
  );
}
