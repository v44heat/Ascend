import { formatShortDate, formatTime } from '../../lib/datetime';
import { useNow } from '../../lib/useNow';

export function Clock() {
  const now = useNow();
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
