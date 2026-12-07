import { Plus } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { toDateKey } from '../../../../shared/dates';
import { Button } from '../../components/ui/Button';
import { cn } from '../../lib/cn';
import { useCalendar } from '../../stores/calendar';
import { useTaskView } from '../../stores/taskView';
import { EventChip } from './EventChip';
import type { CalendarEvent } from './events';

const HOURS = Array.from({ length: 24 }, (_, hour) => hour);
const hourLabel = (hour: number) => `${String(hour).padStart(2, '0')}:00`;

/** The daily schedule: untimed items first, then one row for each hour. */
export function DayView({ events, now }: { events: Map<string, CalendarEvent[]>; now: Date }) {
  const day = useCalendar((state) => state.anchor);
  const openEditor = useTaskView((state) => state.openEditor);
  const dayEvents = events.get(day) ?? [];
  const allDay = dayEvents.filter((event) => event.time === null);
  const timed = dayEvents.filter((event) => event.time !== null);
  const isToday = day === toDateKey(now);
  const scroller = useRef<HTMLDivElement>(null);

  // Start near the first event, or the working day, rather than at midnight.
  const firstHour = timed[0]?.time ? Number(timed[0].time.slice(0, 2)) : 8;
  useEffect(() => {
    const row = scroller.current?.querySelector<HTMLElement>(`[data-hour="${firstHour}"]`);
    if (scroller.current && row) scroller.current.scrollTop = Math.max(row.offsetTop - 8, 0);
  }, [day, firstHour]);

  return (
    <div className="overflow-hidden rounded-xl border border-line bg-surface">
      <div className="flex items-center gap-3 border-b border-line bg-chrome px-4 py-2.5">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-muted">All day</p>
          {allDay.length === 0 ? (
            <p className="text-xs text-faint">Nothing without a set time.</p>
          ) : (
            <div className="mt-1 flex flex-wrap gap-1.5">
              {allDay.map((event) => (
                <div key={event.id} className="w-56 max-w-full">
                  <EventChip event={event} />
                </div>
              ))}
            </div>
          )}
        </div>
        <Button onClick={() => openEditor(null, { dueDate: day })}>
          <Plus size={14} aria-hidden />
          Add task for this day
        </Button>
      </div>
      <div ref={scroller} role="list" aria-label="Hours" className="max-h-[32rem] overflow-y-auto">
        {HOURS.map((hour) => {
          const hourEvents = timed.filter((event) => Number(event.time?.slice(0, 2)) === hour);
          const current = isToday && now.getHours() === hour;
          return (
            <div
              key={hour}
              role="listitem"
              data-hour={hour}
              className={cn(
                'flex min-h-12 gap-3 border-b border-line px-4 py-1.5 last:border-b-0',
                current && 'bg-accent-soft',
              )}
            >
              <span className="w-12 shrink-0 pt-1 text-xs tabular-nums text-muted">
                {hourLabel(hour)}
              </span>
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                {hourEvents.map((event) => (
                  <EventChip key={event.id} event={event} />
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
