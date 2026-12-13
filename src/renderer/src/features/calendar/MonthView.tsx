import { Plus } from 'lucide-react';
import { toDateKey } from '../../../../shared/dates';
import { cn } from '../../lib/cn';
import { useCalendar } from '../../stores/calendar';
import { useTaskView } from '../../stores/taskView';
import { EventChip } from './EventChip';
import { useDayDrop } from './reschedule';
import {
  isSameMonth,
  longDate,
  monthGrid,
  pickVisible,
  weekdayName,
  type CalendarEvent,
} from './events';

const MAX_VISIBLE = 3;

function MonthCell({
  day,
  dayEvents,
  inMonth,
  isToday,
}: {
  day: string;
  dayEvents: CalendarEvent[];
  inMonth: boolean;
  isToday: boolean;
}) {
  const show = useCalendar((state) => state.show);
  const openEditor = useTaskView((state) => state.openEditor);
  const { over, props } = useDayDrop(day);
  const visible = pickVisible(dayEvents, MAX_VISIBLE);
  return (
    <div
      role="gridcell"
      aria-label={longDate(day)}
      {...props}
      className={cn(
        'group flex min-h-28 min-w-0 flex-col gap-1 border-r border-line p-1.5 transition-colors last:border-r-0',
        !inMonth && 'bg-canvas/60',
        over && 'bg-accent-soft outline-2 -outline-offset-2 outline-accent-ink',
      )}
    >
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => show(day, 'day')}
          aria-label={`Open ${longDate(day)}`}
          aria-current={isToday ? 'date' : undefined}
          className={cn(
            'flex size-6 items-center justify-center rounded-full text-xs tabular-nums transition-colors',
            isToday
              ? 'bg-accent font-semibold text-white'
              : inMonth
                ? 'text-ink hover:bg-raised'
                : 'text-faint hover:bg-raised',
          )}
        >
          {Number(day.slice(8))}
        </button>
        <button
          type="button"
          onClick={() => openEditor(null, { dueDate: day })}
          aria-label={`Add a task on ${longDate(day)}`}
          title="Add a task on this day"
          className="flex size-6 items-center justify-center rounded-full text-faint opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 hover:bg-raised hover:text-ink focus-visible:opacity-100"
        >
          <Plus size={13} aria-hidden />
        </button>
      </div>
      {visible.map((event) => (
        <EventChip key={event.id} event={event} showTime={false} />
      ))}
      {dayEvents.length > visible.length && (
        <button
          type="button"
          onClick={() => show(day, 'day')}
          className="self-start rounded px-1 text-xs text-muted hover:text-ink"
        >
          +{dayEvents.length - visible.length} more
        </button>
      )}
    </div>
  );
}

export function MonthView({ events, now }: { events: Map<string, CalendarEvent[]>; now: Date }) {
  const anchor = useCalendar((state) => state.anchor);
  const weeks = monthGrid(anchor);
  const today = toDateKey(now);

  return (
    <div
      role="grid"
      aria-label="Month"
      className="overflow-hidden rounded-xl border border-line bg-surface"
    >
      <div role="row" className="grid grid-cols-7 border-b border-line bg-chrome">
        {(weeks[0] ?? []).map((day) => (
          <div key={day} role="columnheader" className="px-2 py-2 text-xs font-medium text-muted">
            {weekdayName(day)}
          </div>
        ))}
      </div>
      {weeks.map((week) => (
        <div
          key={week[0]}
          role="row"
          className="grid grid-cols-7 border-b border-line last:border-b-0"
        >
          {week.map((day) => (
            <MonthCell
              key={day}
              day={day}
              dayEvents={events.get(day) ?? []}
              inMonth={isSameMonth(day, anchor)}
              isToday={day === today}
            />
          ))}
        </div>
      ))}
    </div>
  );
}
