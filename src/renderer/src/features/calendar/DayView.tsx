import { CalendarClock, Plus } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type DragEvent, type ReactNode } from 'react';
import { toDateKey } from '../../../../shared/dates';
import { Button } from '../../components/ui/Button';
import { cn } from '../../lib/cn';
import { useBlocks } from '../../stores/blocks';
import { useCalendar } from '../../stores/calendar';
import { usePlanView } from '../../stores/planView';
import { useTasks } from '../../stores/tasks';
import { useTaskView } from '../../stores/taskView';
import { EventChip } from './EventChip';
import { isOpen } from '../tasks/filters';
import type { CalendarEvent } from './events';
import { BLOCK_MIME, moveBlock, planAt, TASK_MIME } from './reschedule';

const HOURS = Array.from({ length: 24 }, (_, hour) => hour);

const PLAN_TYPES = [TASK_MIME, BLOCK_MIME];

/** One hour of the day. Dropping a task or a planned block here sets its start to this hour. */
function HourRow({
  day,
  hour,
  current,
  children,
}: {
  day: string;
  hour: number;
  current: boolean;
  children: ReactNode;
}) {
  const [over, setOver] = useState(false);
  const start = `${String(hour).padStart(2, '0')}:00`;
  const accepts = (event: DragEvent) =>
    PLAN_TYPES.some((type) => event.dataTransfer.types.includes(type));
  return (
    <div
      role="listitem"
      data-hour={hour}
      onDragOver={(event) => {
        if (!accepts(event)) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = 'move';
        setOver(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(false);
      }}
      onDrop={(event) => {
        setOver(false);
        const blockTask = event.dataTransfer.getData(BLOCK_MIME);
        const task = event.dataTransfer.getData(TASK_MIME);
        if (!blockTask && !task) return;
        event.preventDefault();
        void (blockTask ? moveBlock(blockTask, day, start) : planAt(task, day, start));
      }}
      className={cn(
        'flex min-h-12 gap-3 border-b border-line px-4 py-1.5 transition-colors last:border-b-0',
        current && 'bg-accent-soft',
        over && 'bg-raised outline-2 -outline-offset-2 outline-accent',
      )}
    >
      <span className="w-12 shrink-0 pt-1 text-xs tabular-nums text-muted">{start}</span>
      <div className="flex min-w-0 flex-1 flex-col gap-1">{children}</div>
    </div>
  );
}

/** Open tasks with no planned time yet, to drag onto an hour. */
function ToPlan({ day }: { day: string }) {
  const tasks = useTasks((state) => state.tasks);
  const blocks = useBlocks((state) => state.blocks);
  const openPlan = usePlanView((state) => state.open);
  const items = useMemo(() => {
    const planned = new Set(blocks.map((block) => block.taskId));
    return tasks
      .filter((task) => isOpen(task) && !planned.has(task.id))
      .sort(
        (a, b) =>
          Number((b.dueDate ?? '9') <= day) - Number((a.dueDate ?? '9') <= day) ||
          (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999') ||
          a.title.localeCompare(b.title),
      )
      .slice(0, 8);
  }, [tasks, blocks, day]);
  if (items.length === 0) return null;
  return (
    <div className="border-b border-line bg-chrome px-4 py-2.5">
      <p className="text-xs font-medium text-muted">
        To plan: drag a task onto an hour, or select it to choose a time.
      </p>
      <ul aria-label="Tasks to plan" className="mt-1.5 flex flex-wrap gap-1.5">
        {items.map((task) => (
          <li key={task.id} className="max-w-56">
            <button
              type="button"
              draggable
              onDragStart={(drag) => {
                drag.dataTransfer.setData(TASK_MIME, task.id);
                drag.dataTransfer.setData('text/plain', task.title);
                drag.dataTransfer.effectAllowed = 'move';
              }}
              onClick={() => openPlan(task.id, { date: day })}
              aria-label={`Plan time for ${task.title}`}
              className="flex h-6 max-w-full cursor-grab items-center gap-1 rounded-md border border-line bg-surface px-1.5 text-xs hover:border-line-strong active:cursor-grabbing"
            >
              <CalendarClock size={11} aria-hidden className="shrink-0 text-muted" />
              <span className="truncate">{task.title}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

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
      <ToPlan day={day} />
      <div ref={scroller} role="list" aria-label="Hours" className="max-h-[32rem] overflow-y-auto">
        {HOURS.map((hour) => {
          const hourEvents = timed.filter((event) => Number(event.time?.slice(0, 2)) === hour);
          const current = isToday && now.getHours() === hour;
          return (
            <HourRow key={hour} day={day} hour={hour} current={current}>
              {hourEvents.map((event) => (
                <EventChip key={event.id} event={event} />
              ))}
            </HourRow>
          );
        })}
      </div>
    </div>
  );
}
