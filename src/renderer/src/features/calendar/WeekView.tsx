import { toDateKey } from '../../../../shared/dates';
import { cn } from '../../lib/cn';
import { useCalendar } from '../../stores/calendar';
import { EventChip } from './EventChip';
import { useDayDrop } from './reschedule';
import { longDate, weekdayName, weekOf, type CalendarEvent } from './events';

export function WeekView({ events, now }: { events: Map<string, CalendarEvent[]>; now: Date }) {
  const anchor = useCalendar((state) => state.anchor);
  const today = toDateKey(now);

  return (
    <div
      role="grid"
      aria-label="Week"
      className="grid grid-cols-7 overflow-hidden rounded-xl border border-line bg-surface"
    >
      {weekOf(anchor).map((day) => {
        return (
          <WeekColumn
            key={day}
            day={day}
            dayEvents={events.get(day) ?? []}
            isToday={day === today}
          />
        );
      })}
    </div>
  );
}

function WeekColumn({
  day,
  dayEvents,
  isToday,
}: {
  day: string;
  dayEvents: CalendarEvent[];
  isToday: boolean;
}) {
  const show = useCalendar((state) => state.show);
  const { over, props } = useDayDrop(day);
  return (
    <div
      role="gridcell"
      aria-label={longDate(day)}
      {...props}
      className={cn(
        'flex min-h-96 min-w-0 flex-col border-r border-line transition-colors last:border-r-0',
        over && 'bg-accent-soft',
      )}
    >
      <button
        type="button"
        onClick={() => show(day, 'day')}
        aria-label={`Open ${longDate(day)}`}
        aria-current={isToday ? 'date' : undefined}
        className={cn(
          'flex flex-col items-start gap-0.5 border-b border-line px-2.5 py-2 text-left transition-colors hover:bg-raised',
          isToday ? 'bg-accent-soft' : 'bg-chrome',
        )}
      >
        <span className="text-xs font-medium text-muted">{weekdayName(day)}</span>
        <span className={cn('text-lg font-semibold tabular-nums', isToday && 'text-accent-ink')}>
          {Number(day.slice(8))}
        </span>
      </button>
      <div className="flex flex-col gap-1 p-1.5">
        {dayEvents.map((event) => (
          <EventChip key={event.id} event={event} />
        ))}
        {dayEvents.length === 0 && (
          <span className="px-1 pt-1 text-xs text-faint">Nothing scheduled</span>
        )}
      </div>
    </div>
  );
}
