import { type UpdateState } from '../../../../shared/updates';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Switch } from '../../components/ui/Switch';
import { formatLongDate, formatTime } from '../../lib/datetime';
import { useSettings } from '../../stores/settings';
import { useUpdates } from '../../stores/updates';
import { Row } from './Row';

function describe(state: UpdateState): string {
  switch (state.status) {
    case 'unavailable':
      return state.message ?? 'Updates are not available in this copy of ASCEND.';
    case 'idle':
      return 'ASCEND has not looked for updates yet.';
    case 'checking':
      return 'Checking GitHub for a newer version…';
    case 'current': {
      const when = state.checkedAt ? new Date(state.checkedAt) : null;
      return when
        ? `You have the latest version. Checked ${formatLongDate(when)} at ${formatTime(when)}.`
        : 'You have the latest version.';
    }
    case 'available':
      return state.message
        ? `Version ${state.version} is available. ${state.message}`
        : `Version ${state.version} is available. Nothing is downloaded until you choose to.`;
    case 'downloading':
      return `Downloading version ${state.version}… ${state.percent}%`;
    case 'ready':
      return `Version ${state.version} is downloaded. Installing backs up your data, closes ASCEND and opens it again.`;
    case 'error':
      return state.message ?? 'The update could not be completed.';
  }
}

export function UpdatesCard() {
  const state = useUpdates((store) => store.state);
  const busy = useUpdates((store) => store.busy);
  const { check, download, install } = useUpdates.getState();
  const automatic = useSettings((store) => store.settings.checkForUpdates);
  const update = useSettings((store) => store.update);

  if (!state) return null;
  const working = busy || state.status === 'checking' || state.status === 'downloading';

  return (
    <Card title="Updates">
      <div className="divide-y divide-line">
        <Row title={`Version ${state.currentVersion}`} detail={describe(state)}>
          <div className="flex items-center gap-3">
            {state.status === 'downloading' && (
              <progress
                aria-label="Download progress"
                max={100}
                value={state.percent}
                className="h-1.5 w-28 accent-(--color-accent)"
              />
            )}
            {state.status === 'available' && (
              <Button variant="primary" disabled={working} onClick={() => void download()}>
                Download update
              </Button>
            )}
            {state.status === 'ready' && (
              <Button variant="primary" disabled={working} onClick={() => void install()}>
                Restart and install
              </Button>
            )}
            {(state.status === 'idle' ||
              state.status === 'current' ||
              state.status === 'error' ||
              state.status === 'checking') && (
              <Button disabled={working} onClick={() => void check()}>
                Check for updates
              </Button>
            )}
          </div>
        </Row>
        <Row
          title="Check when ASCEND starts"
          detail="Off by default. When on, ASCEND contacts GitHub once at start to look for a newer version. It sends nothing about you or your data."
        >
          <Switch
            label="Check for updates when ASCEND starts"
            checked={automatic}
            onChange={(checkForUpdates) => void update({ checkForUpdates })}
          />
        </Row>
      </div>
    </Card>
  );
}
