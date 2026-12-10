import { Monitor, Moon, Sun } from 'lucide-react';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import type { DesktopStatus } from '../../../../shared/ipc';
import {
  ACCENT_COLORS,
  QUICK_ADD_SHORTCUTS,
  type AccentColor,
  type DateFormat,
  type QuickAddShortcut,
  type TimeFormat,
} from '../../../../shared/settings';
import { PRIORITIES, type Priority } from '../../../../shared/tasks';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { Select } from '../../components/ui/Field';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { Switch } from '../../components/ui/Switch';
import { cn } from '../../lib/cn';
import { unwrap } from '../../lib/api';
import { formatLongDate, formatTime } from '../../lib/datetime';
import { useSettings } from '../../stores/settings';
import { useToasts } from '../../stores/toasts';
import { PRIORITY_LABELS } from '../tasks/labels';
import { SHORTCUTS } from './shortcuts';

const THEMES = [
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'system', label: 'System', icon: Monitor },
] as const;

const ACCENT_SWATCHES: Record<AccentColor, { label: string; color: string }> = {
  indigo: { label: 'Indigo', color: '#5a48d6' },
  teal: { label: 'Teal', color: '#0f766e' },
  rose: { label: 'Rose', color: '#be123c' },
  amber: { label: 'Amber', color: '#b45309' },
  sky: { label: 'Sky', color: '#0369a1' },
};

const TIME_FORMATS: { value: TimeFormat; label: string }[] = [
  { value: 'system', label: 'Same as Windows' },
  { value: '12h', label: '12-hour (2:30 PM)' },
  { value: '24h', label: '24-hour (14:30)' },
];
const DATE_FORMATS: { value: DateFormat; label: string }[] = [
  { value: 'system', label: 'Same as Windows' },
  { value: 'dmy', label: 'Day first (10 Dec)' },
  { value: 'mdy', label: 'Month first (Dec 10)' },
  { value: 'iso', label: 'Year first (2026-12-10)' },
];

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
  const [status, setStatus] = useState<DesktopStatus | null>(null);

  const loadStatus = useCallback(async () => {
    try {
      setStatus(await unwrap(window.ascend.desktop.status()));
    } catch {
      setStatus(null);
    }
  }, []);
  useEffect(() => {
    let active = true;
    unwrap(window.ascend.desktop.status())
      .then((next) => active && setStatus(next))
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  /** Saves a desktop setting, then asks the main process what actually took effect. */
  const updateDesktop = async (patch: Parameters<typeof update>[0]) => {
    await update(patch);
    await loadStatus();
  };
  const sample = new Date(2026, 11, 10, 14, 30);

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
          <Row title="Accent colour" detail="Used for buttons, highlights and charts.">
            <div role="radiogroup" aria-label="Accent colour" className="flex gap-2">
              {ACCENT_COLORS.map((accent) => (
                <button
                  key={accent}
                  type="button"
                  role="radio"
                  aria-checked={settings.accentColor === accent}
                  aria-label={ACCENT_SWATCHES[accent].label}
                  title={ACCENT_SWATCHES[accent].label}
                  onClick={() => void update({ accentColor: accent })}
                  className={cn(
                    'size-7 rounded-full border-2 transition-shadow',
                    settings.accentColor === accent
                      ? 'border-ink ring-2 ring-line-strong'
                      : 'border-transparent hover:ring-2 hover:ring-line-strong',
                  )}
                  style={{ background: ACCENT_SWATCHES[accent].color }}
                />
              ))}
            </div>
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

      <Card title="Date and time">
        <div className="divide-y divide-line">
          <Row
            title="Time"
            detail={`Shown like ${formatTime(sample)} in the header and in records.`}
          >
            <Select
              aria-label="Time format"
              value={settings.timeFormat}
              onChange={(event) => void update({ timeFormat: event.target.value as TimeFormat })}
              className="w-56"
            >
              {TIME_FORMATS.map((format) => (
                <option key={format.value} value={format.value}>
                  {format.label}
                </option>
              ))}
            </Select>
          </Row>
          <Row title="Date" detail={`Shown like ${formatLongDate(sample)}.`}>
            <Select
              aria-label="Date format"
              value={settings.dateFormat}
              onChange={(event) => void update({ dateFormat: event.target.value as DateFormat })}
              className="w-56"
            >
              {DATE_FORMATS.map((format) => (
                <option key={format.value} value={format.value}>
                  {format.label}
                </option>
              ))}
            </Select>
          </Row>
        </div>
      </Card>

      <Card title="Desktop">
        <div className="divide-y divide-line">
          <Row
            title="Quick add from anywhere"
            detail={
              settings.quickAddShortcutEnabled && status?.quickAddShortcutBlocked
                ? 'Another program is already using this shortcut. Choose a different one.'
                : status?.quickAddShortcut
                  ? `Press ${status.quickAddShortcut} in any program to add a task.`
                  : 'Press a shortcut in any program to add a task in ASCEND.'
            }
          >
            <div className="flex items-center gap-3">
              <Select
                aria-label="Quick add shortcut"
                value={settings.quickAddShortcut}
                disabled={!settings.quickAddShortcutEnabled}
                onChange={(event) =>
                  void updateDesktop({ quickAddShortcut: event.target.value as QuickAddShortcut })
                }
                className="w-44"
              >
                {QUICK_ADD_SHORTCUTS.map((shortcut) => (
                  <option key={shortcut} value={shortcut}>
                    {shortcut.replaceAll('+', ' + ')}
                  </option>
                ))}
              </Select>
              <Switch
                label="Quick add from anywhere"
                checked={settings.quickAddShortcutEnabled}
                onChange={(quickAddShortcutEnabled) =>
                  void updateDesktop({ quickAddShortcutEnabled })
                }
              />
            </div>
          </Row>
          <Row
            title="Minimise to the tray"
            detail="Minimising hides ASCEND from the taskbar. Use the tray icon to bring it back."
          >
            <Switch
              label="Minimise to the tray"
              checked={settings.minimizeToTray}
              onChange={(minimizeToTray) => void updateDesktop({ minimizeToTray })}
            />
          </Row>
          <Row
            title="Start with Windows"
            detail={
              status && !status.launchAtLoginAvailable
                ? 'Works in the installed app. It is not available while developing.'
                : 'Open quietly in the tray when you sign in.'
            }
          >
            <Switch
              label="Start with Windows"
              checked={settings.launchAtLogin}
              onChange={(launchAtLogin) => void updateDesktop({ launchAtLogin })}
            />
          </Row>
          <Row title="Remember window position" detail="Reopen ASCEND where you left it.">
            <Switch
              label="Remember window position"
              checked={settings.rememberWindow}
              onChange={(rememberWindow) => void update({ rememberWindow })}
            />
          </Row>
          <Row title="Keep on top" detail="Keep the ASCEND window above other windows.">
            <Switch
              label="Keep on top"
              checked={settings.alwaysOnTop}
              onChange={(alwaysOnTop) => void update({ alwaysOnTop })}
            />
          </Row>
        </div>
        <p className="mt-3 text-[13px] text-muted">
          Reminder sounds and what happens when you close the window are on the Reminders page.
        </p>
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
