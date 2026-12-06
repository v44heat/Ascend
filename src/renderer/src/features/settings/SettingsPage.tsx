import { Monitor, Moon, Sun } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { PRIORITIES, type Priority } from '../../../../shared/tasks';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { Select } from '../../components/ui/Field';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { Switch } from '../../components/ui/Switch';
import { useSettings } from '../../stores/settings';
import { useToasts } from '../../stores/toasts';
import { PRIORITY_LABELS } from '../tasks/labels';
import { SHORTCUTS } from './shortcuts';

const THEMES = [
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'system', label: 'System', icon: Monitor },
] as const;

function Row({ title, detail, children }: { title: string; detail: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4 py-3 first:pt-0 last:pb-0">
      <div>
        <p className="font-medium">{title}</p>
        <p className="text-[13px] text-muted">{detail}</p>
      </div>
      {children}
    </div>
  );
}

export function SettingsPage() {
  const { settings, update, reset } = useSettings();
  const push = useToasts((state) => state.push);
  const [confirming, setConfirming] = useState(false);

  const restoreDefaults = async () => {
    setConfirming(false);
    if (await reset()) push({ tone: 'success', title: 'Default preferences restored' });
  };

  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <Card title="Appearance">
        <div className="divide-y divide-line">
          <Row title="Theme" detail="System follows your Windows colour mode.">
            <SegmentedControl
              label="Theme"
              value={settings.theme}
              options={THEMES}
              onChange={(theme) => void update({ theme })}
            />
          </Row>
          <Row title="Collapsed sidebar" detail="Show icons only to give pages more room.">
            <Switch
              label="Collapsed sidebar"
              checked={settings.sidebarCollapsed}
              onChange={(sidebarCollapsed) => void update({ sidebarCollapsed })}
            />
          </Row>
        </div>
      </Card>

      <Card title="Tasks">
        <Row title="Default priority" detail="Applied to each new task.">
          <Select
            aria-label="Default priority"
            value={settings.defaultPriority}
            onChange={(event) => void update({ defaultPriority: event.target.value as Priority })}
            className="w-36"
          >
            {PRIORITIES.map((priority) => (
              <option key={priority} value={priority}>
                {PRIORITY_LABELS[priority]}
              </option>
            ))}
          </Select>
        </Row>
      </Card>

      <Card title="Keyboard shortcuts">
        <dl className="divide-y divide-line">
          {SHORTCUTS.map((shortcut) => (
            <div key={shortcut.keys} className="flex justify-between gap-4 py-2 text-[13px]">
              <dt className="text-muted">{shortcut.action}</dt>
              <dd>
                <kbd className="rounded border border-line-strong bg-raised px-1.5 py-0.5 font-sans text-xs">
                  {shortcut.keys}
                </kbd>
              </dd>
            </div>
          ))}
        </dl>
      </Card>

      <Card title="Reset">
        <Row title="Restore default preferences" detail="Resets the options on this page.">
          <Button variant="danger" onClick={() => setConfirming(true)}>
            Restore defaults
          </Button>
        </Row>
      </Card>

      {confirming && (
        <ConfirmDialog
          title="Restore default preferences?"
          message="Theme, sidebar, task layout and default priority return to their defaults. Your tasks are not affected."
          confirmLabel="Restore defaults"
          destructive
          onCancel={() => setConfirming(false)}
          onConfirm={() => void restoreDefaults()}
        />
      )}
    </div>
  );
}
