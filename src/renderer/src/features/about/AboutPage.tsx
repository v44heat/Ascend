import { useCallback, useEffect, useState } from 'react';
import type { AppInfo } from '../../../../shared/ipc';
import { Mark } from '../../components/brand/Mark';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Skeleton } from '../../components/ui/Skeleton';
import { errorMessage, unwrap } from '../../lib/api';

export function AboutPage() {
  const [info, setInfo] = useState<AppInfo | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    unwrap(window.ascend.app.getInfo()).then(
      (result) => {
        setInfo(result);
        setError(null);
      },
      (reason: unknown) => setError(errorMessage(reason)),
    );
  }, []);
  useEffect(load, [load]);

  const rows: [string, string][] = info
    ? [
        ['Version', info.version],
        ['Build', info.isPackaged ? 'Packaged' : 'Development'],
        ['Electron', info.electronVersion],
        ['Chromium', info.chromeVersion],
        ['Node.js', info.nodeVersion],
        ['System', `${info.platform} ${info.arch}`],
        ['Data folder', info.dataDirectory],
        ['Database', info.databasePath],
      ]
    : [];

  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <div className="flex items-center gap-4 py-2">
        <Mark size={52} />
        <div>
          <h2 className="font-display text-2xl font-bold tracking-[0.14em]">ASCEND</h2>
          <p className="text-muted">Personal productivity that stays on your computer.</p>
        </div>
      </div>

      <Card title="This installation">
        {error ? (
          <div role="alert" className="flex items-center justify-between gap-4">
            <p className="text-danger">{error}</p>
            <Button onClick={load}>Try again</Button>
          </div>
        ) : !info ? (
          <div aria-busy="true" aria-label="Loading details" className="flex flex-col gap-3">
            {[0, 1, 2, 3].map((row) => (
              <Skeleton key={row} className="h-4 w-full" />
            ))}
          </div>
        ) : (
          <dl className="divide-y divide-line">
            {rows.map(([term, value]) => (
              <div key={term} className="grid grid-cols-[8rem_1fr] gap-4 py-2 text-[13px]">
                <dt className="text-muted">{term}</dt>
                <dd className="break-all tabular-nums selectable">{value}</dd>
              </div>
            ))}
          </dl>
        )}
      </Card>

      <Card title="Privacy">
        <p className="max-w-prose text-[13px] text-muted">
          ASCEND has no account, no cloud service and no telemetry. It works without an internet
          connection, and your information is stored in the data folder shown above.
        </p>
      </Card>
    </div>
  );
}
