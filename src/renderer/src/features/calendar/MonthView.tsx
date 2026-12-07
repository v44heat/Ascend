import { toDateKey } from '../../../../shared/dates';
import { cn } from '../../lib/cn';
import { useCalendar } from '../../stores/calendar';
import { EventChip } from './EventChip';
import { isSameMonth, longDate, monthGrid, weekdayName, type CalendarEvent } from './events';

const MAX_VISIBLE = 3;

export function MonthView({ events, now }: { events: Map<string, CalendarEvent[]>; now: Date }) {
  const anchor = useCalendar((state) => state.anchor);
  const show = useCalendar((state) => state.show);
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
          {week.map((day) => {
            const dayEvents = events.get(day) ?? [];
            const inMonth = isSameMonth(day, anchor);
            const isToday = day === today;
            return (
              <div
                key={day}
                role="gridcell"
                aria-label={longDate(day)}
                className={cn(
                  'flex min-h-28 min-w-0 flex-col gap-1 border-r border-line p-1.5 last:border-r-0',
                  !inMonth && 'bg-canvas/60',
                )}
              >
                <button
                  type="button"
                  onClick={() => show(day, 'day')}
                  aria-label={`Open ${longDate(day)}`}
                  aria-current={isToday ? 'date' : undefined}
                  className={cn(
                    'flex size-6 items-center justify-center self-start rounded-full text-xs tabular-nums transition-colors',
                    isToday
                      ? 'bg-accent font-semibold text-white'
                      : inMonth
                        ? 'text-ink hover:bg-raised'
                        : 'text-faint hover:bg-raised',
                  )}
                >
                  {Number(day.slice(8))}
                </button>
                {dayEvents.slice(0, MAX_VISIBLE).map((event) => (
                  <EventChip key={event.id} event={event} showTime={false} />
                ))}
                {dayEvents.length > MAX_VISIBLE && (
                  <button
                    type="button"
                    onClick={() => show(day, 'day')}
                    className="self-start rounded px-1 text-xs text-muted hover:text-ink"
                  >
                    +{dayEvents.length - MAX_VISIBLE} more
                  </button>
                )}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}
