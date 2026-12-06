import type { ReactNode } from 'react';
import { Button } from '../../components/ui/Button';
import { Skeleton } from '../../components/ui/Skeleton';
import { useTasks } from '../../stores/tasks';

/** Shows loading and failure states until task data is available. */
export function TaskGate({ children }: { children: ReactNode }) {
  const { status, error, load } = useTasks();
  if (status === 'ready') return children;
  if (status === 'loading') {
    return (
      <div aria-busy="true" aria-label="Loading tasks" className="flex flex-col gap-3">
        <Skeleton className="h-9 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }
  return (
    <div role="alert" className="mx-auto max-w-sm py-16 text-center">
      <p className="font-display text-lg font-semibold">Tasks could not be loaded</p>
      <p className="mt-2 text-muted">{error}</p>
      <Button variant="primary" className="mt-4" onClick={() => void load()}>
        Try again
      </Button>
    </div>
  );
}
