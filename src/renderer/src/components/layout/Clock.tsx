import { formatShortDate, formatTime } from '../../lib/datetime';
import { useNow } from '../../lib/useNow';
import { useSettings } from '../../stores/settings';

export function Clock() {
  const now = useNow();
  // Re-draw as soon as a date or time preference changes, not at the next tick.
  useSettings((state) => state.settings.timeFormat + state.settings.dateFormat);
  return (
    <time
      dateTime={now.toISOString()}
      className="shrink-0 text-right text-xs leading-tight tabular-nums"
    >
      <span className="block font-semibold text-ink">{formatTime(now)}</span>
      <span className="block text-muted">{formatShortDate(now)}</span>
    </time>
  );
}
