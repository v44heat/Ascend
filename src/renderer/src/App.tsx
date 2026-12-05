import { useEffect } from 'react';
import { AppShell } from './components/layout/AppShell';
import { ErrorBoundary } from './components/layout/ErrorBoundary';
import { TitleBar } from './components/layout/TitleBar';
import { Button } from './components/ui/Button';
import { Skeleton } from './components/ui/Skeleton';
import { Toaster } from './components/ui/Toaster';
import { useTheme } from './lib/useTheme';
import { useSettings } from './stores/settings';

function LoadingShell() {
  return (
    <div aria-busy="true" aria-label="Starting ASCEND" className="flex flex-1">
      <div className="w-58 border-r border-line bg-chrome" />
      <div className="flex flex-1 flex-col gap-4 p-6">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-56 w-full" />
      </div>
    </div>
  );
}

export function App() {
  const status = useSettings((state) => state.status);
  const error = useSettings((state) => state.error);
  const load = useSettings((state) => state.load);
  useTheme();

  useEffect(() => void load(), [load]);

  return (
    <div className="flex h-full flex-col">
      {window.ascend.platform === 'win32' && <TitleBar />}
      <ErrorBoundary>
        {status === 'loading' && <LoadingShell />}
        {status === 'ready' && <AppShell />}
        {status === 'error' && (
          <div role="alert" className="m-auto max-w-sm p-6 text-center">
            <p className="font-display text-lg font-semibold">Preferences could not be loaded</p>
            <p className="mt-2 text-muted">{error}</p>
            <Button variant="primary" className="mt-4" onClick={() => void load()}>
              Try again
            </Button>
          </div>
        )}
      </ErrorBoundary>
      <Toaster />
    </div>
  );
}
