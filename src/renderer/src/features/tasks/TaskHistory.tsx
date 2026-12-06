import { useEffect, useState } from 'react';
import type { ActivityEntry, Task } from '../../../../shared/tasks';
import { errorMessage, unwrap } from '../../lib/api';
import { ACTION_LABELS, formatTimestamp } from './labels';

export function TaskHistory({ task }: { task: Task }) {
  const [entries, setEntries] = useState<ActivityEntry[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    let current = true;
    unwrap(window.ascend.tasks.history(task.id)).then(
      (result) => current && setEntries(result),
      (reason: unknown) => current && setError(errorMessage(reason)),
    );
    return () => {
      current = false;
    };
  }, [task.id, task.updatedAt]);

  return (
    <section aria-label="History" className="border-t border-line pt-4">
      <h3 className="text-xs font-medium text-muted">History</h3>
      {error && <p className="mt-2 text-xs text-danger">{error}</p>}
      <ol className="mt-2 flex flex-col gap-1.5">
        {entries.map((entry) => (
          <li key={entry.id} className="flex justify-between gap-4 text-xs">
            <span>{ACTION_LABELS[entry.action]}</span>
            <time dateTime={entry.occurredAt} className="text-muted tabular-nums">
              {formatTimestamp(entry.occurredAt)}
            </time>
          </li>
        ))}
      </ol>
    </section>
  );
}
