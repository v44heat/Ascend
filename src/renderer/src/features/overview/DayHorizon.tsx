import { dayProgress, formatLongDate, greeting, timeLeftToday } from '../../lib/datetime';

const HOUR_MARKS = [0, 3, 6, 9, 12, 15, 18, 21, 24];

/** Today as a single 24-hour line, with the present moment marked on it. */
export function DayHorizon({
  now,
  deadlines,
  onSelect,
}: {
  now: Date;
  /** Today's open tasks that have a time of day. */
  deadlines: { id: string; title: string; time: string }[];
  onSelect: (id: string) => void;
}) {
  const percent = dayProgress(now) * 100;
  return (
    <section
      aria-label="Today"
      className="rounded-2xl border border-line bg-linear-to-b from-surface to-accent-soft px-6 pt-5 pb-4"
    >
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="font-display text-2xl font-semibold tracking-tight">{greeting(now)}</p>
          <p className="mt-0.5 text-muted">{formatLongDate(now)}</p>
        </div>
        <p className="text-[13px] text-muted tabular-nums">{timeLeftToday(now)}</p>
      </div>

      <div className="relative mt-6">
        <div
          role="progressbar"
          aria-label="Share of today that has passed"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(percent)}
          className="relative h-9"
        >
          <div className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-raised" />
          <div
            className="absolute top-1/2 left-0 h-1.5 -translate-y-1/2 rounded-full bg-linear-to-r from-accent/25 to-accent"
            style={{ width: `${percent}%` }}
          />
          <div
            className="absolute top-1 bottom-1 w-0.5 -translate-x-1/2 rounded-full bg-accent-ink"
            style={{ left: `${percent}%` }}
          />
        </div>
        {deadlines.map((deadline) => {
          const [hours, minutes] = deadline.time.split(':').map(Number) as [number, number];
          const label = `${deadline.time} ${deadline.title}`;
          return (
            <button
              key={deadline.id}
              type="button"
              aria-label={`Due at ${label}`}
              title={label}
              onClick={() => onSelect(deadline.id)}
              style={{ left: `${((hours * 60 + minutes) / 1440) * 100}%` }}
              className="absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-surface bg-warning transition-transform hover:scale-125"
            />
          );
        })}
      </div>
      <div aria-hidden className="relative h-4 text-[11px] text-faint tabular-nums">
        {HOUR_MARKS.map((hour) => (
          <span
            key={hour}
            className="absolute -translate-x-1/2 first:translate-x-0 last:-translate-x-full"
            style={{ left: `${(hour / 24) * 100}%` }}
          >
            {String(hour).padStart(2, '0')}
          </span>
        ))}
      </div>
    </section>
  );
}
