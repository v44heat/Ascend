import { BellOff, BellRing, History, MoonStar } from 'lucide-react';
import type { ReactNode } from 'react';
import {
  OFFSET_PRESETS,
  type NotificationEvent,
  type NotificationLogEntry,
  type ReminderNotice,
} from '../../../../shared/reminders';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { Field, Select } from '../../components/ui/Field';
import { Switch } from '../../components/ui/Switch';
import { cn } from '../../lib/cn';
import { useReminders } from '../../stores/reminders';
import { useSettings } from '../../stores/settings';
import { useTaskView } from '../../stores/taskView';
import { describeNotice, formatMoment } from './format';
import { AttentionItem, dueText } from './ReminderItem';

const EVENT_LABELS: Record<
  NotificationEvent,
  { text: string; tone: 'success' | 'warning' | 'danger' | 'neutral' | 'accent' }
> = {
  delivered: { text: 'Shown', tone: 'success' },
  missed: { text: 'Missed', tone: 'warning' },
  unavailable: { text: 'Not shown', tone: 'danger' },
  snoozed: { text: 'Snoozed', tone: 'accent' },
  dismissed: { text: 'Dismissed', tone: 'neutral' },
};

function UpcomingItem({ notice }: { notice: ReminderNotice }) {
  const openEditor = useTaskView((state) => state.openEditor);
  const dismiss = useReminders((state) => state.dismiss);
  return (
    <li className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
      <div className="min-w-0 flex-1">
        <button
          type="button"
          onClick={() => openEditor(notice.taskId)}
          className="block max-w-full truncate text-left font-medium hover:text-accent-ink"
        >
          {notice.taskTitle}
        </button>
        <p className="text-xs text-muted">
          {[describeNotice(notice), dueText(notice)].filter(Boolean).join(' · ')}
        </p>
      </div>
      {notice.snoozeCount > 0 && <Badge tone="accent">Snoozed</Badge>}
      <time dateTime={notice.fireAt} className="shrink-0 text-[13px] tabular-nums text-muted">
        {formatMoment(notice.fireAt)}
      </time>
      <Button
        variant="ghost"
        aria-label={`Skip reminder for ${notice.taskTitle}`}
        onClick={() => void dismiss(notice.id)}
      >
        Skip
      </Button>
    </li>
  );
}

function HistoryItem({ entry }: { entry: NotificationLogEntry }) {
  const label = EVENT_LABELS[entry.event];
  return (
    <li className="flex items-center gap-3 py-2 first:pt-0 last:pb-0">
      <Badge tone={label.tone}>{label.text}</Badge>
      <div className="min-w-0 flex-1">
        <p className="truncate">{entry.taskTitle}</p>
        {entry.detail && <p className="truncate text-xs text-muted">{entry.detail}</p>}
      </div>
      <time dateTime={entry.occurredAt} className="shrink-0 text-xs tabular-nums text-muted">
        {formatMoment(entry.occurredAt)}
      </time>
    </li>
  );
}

function Row({ title, detail, children }: { title: string; detail: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0">
      <div>
        <p className="font-medium">{title}</p>
        <p className="text-[13px] text-muted">{detail}</p>
      </div>
      {children}
    </div>
  );
}

function Preferences() {
  const { settings, update } = useSettings();
  const toggleDefault = (minutes: number) => {
    const next = settings.defaultReminders.includes(minutes)
      ? settings.defaultReminders.filter((value) => value !== minutes)
      : [...settings.defaultReminders, minutes].sort((a, b) => a - b);
    void update({ defaultReminders: next });
  };

  return (
    <Card title="Preferences">
      <div className="divide-y divide-line">
        <Row
          title="Windows notifications"
          detail="When off, reminders still appear in ASCEND but Windows shows nothing."
        >
          <Switch
            label="Windows notifications"
            checked={settings.notificationsEnabled}
            onChange={(notificationsEnabled) => void update({ notificationsEnabled })}
          />
        </Row>
        <Row
          title="Show task names in notifications"
          detail="Turn off to keep task titles private on screen."
        >
          <Switch
            label="Show task names in notifications"
            checked={settings.notificationDetails}
            onChange={(notificationDetails) => void update({ notificationDetails })}
          />
        </Row>
        <Row title="Notification sound" detail="Play the Windows sound with each reminder.">
          <Switch
            label="Notification sound"
            checked={settings.notificationSound}
            onChange={(notificationSound) => void update({ notificationSound })}
          />
        </Row>
        <div className="py-3">
          <p className="font-medium">Default reminders</p>
          <p className="mb-2 text-[13px] text-muted">
            Added to each new task that has a due date. You can change them for any task.
          </p>
          <div role="group" aria-label="Default reminders" className="flex flex-wrap gap-1.5">
            {OFFSET_PRESETS.map((preset) => {
              const selected = settings.defaultReminders.includes(preset.minutes);
              return (
                <button
                  key={preset.minutes}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => toggleDefault(preset.minutes)}
                  className={cn(
                    'h-7 rounded-full border px-2.5 text-xs font-medium transition-colors',
                    selected
                      ? 'border-accent bg-accent-soft text-accent-ink'
                      : 'border-line text-muted hover:border-line-strong hover:text-ink',
                  )}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>
        <div className="py-3">
          <Field label="When I close the window">
            {(props) => (
              <Select
                {...props}
                value={settings.backgroundMode}
                onChange={(event) =>
                  void update({
                    backgroundMode: event.target.value as typeof settings.backgroundMode,
                  })
                }
              >
                <option value="ask">Ask me if reminders are scheduled</option>
                <option value="tray">Keep running in the system tray</option>
                <option value="quit">Quit ASCEND</option>
              </Select>
            )}
          </Field>
        </div>
        <Row title="Start with Windows" detail="Open in the tray when you sign in.">
          <Switch
            label="Start with Windows"
            checked={settings.launchAtLogin}
            onChange={(launchAtLogin) => void update({ launchAtLogin })}
          />
        </Row>
      </div>
    </Card>
  );
}

export function RemindersPage() {
  const status = useReminders((state) => state.status);
  const error = useReminders((state) => state.error);
  const load = useReminders((state) => state.load);
  const { attention, upcoming, history } = useReminders((state) => state.snapshot);
  const dismissAll = useReminders((state) => state.dismissAll);

  if (status === 'error') {
    return (
      <div role="alert" className="rounded-xl border border-line bg-surface p-6 text-center">
        <p className="font-display text-base font-semibold">Reminders could not be loaded</p>
        <p className="mt-1 text-muted">{error}</p>
        <Button className="mt-4" variant="primary" onClick={() => void load()}>
          Try again
        </Button>
      </div>
    );
  }

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_21rem]">
      <div className="flex min-w-0 flex-col gap-4">
        <Card
          title="Needs your attention"
          description="Reminders that have gone off. Snooze them or dismiss them."
          aside={
            attention.length > 1 ? (
              <Button onClick={() => void dismissAll()}>Dismiss all</Button>
            ) : undefined
          }
        >
          {attention.length === 0 ? (
            <div className="py-6">
              <EmptyState icon={BellOff} title="You are up to date">
                A reminder appears here when it goes off, and stays until you deal with it.
              </EmptyState>
            </div>
          ) : (
            <ul className="divide-y divide-line">
              {attention.map((notice) => (
                <AttentionItem key={notice.id} notice={notice} />
              ))}
            </ul>
          )}
        </Card>

        <Card title="Coming up" description="In the order they will go off.">
          {upcoming.length === 0 ? (
            <div className="py-6">
              <EmptyState icon={BellRing} title="No reminders scheduled">
                Open a task, give it a due date and choose when to be reminded.
              </EmptyState>
            </div>
          ) : (
            <ul className="divide-y divide-line">
              {upcoming.map((notice) => (
                <UpcomingItem key={notice.id} notice={notice} />
              ))}
            </ul>
          )}
        </Card>

        <Card title="History" description="Every notification ASCEND has handled.">
          {history.length === 0 ? (
            <div className="py-6">
              <EmptyState icon={History} title="Nothing yet">
                Notifications you receive, snooze or dismiss are recorded here.
              </EmptyState>
            </div>
          ) : (
            <ul className="divide-y divide-line">
              {history.slice(0, 50).map((entry) => (
                <HistoryItem key={entry.id} entry={entry} />
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="flex min-w-0 flex-col gap-4">
        <Preferences />
        <aside
          aria-label="About reminders"
          className="flex gap-3 rounded-xl border border-line bg-surface p-4 text-[13px] text-muted"
        >
          <MoonStar size={16} className="mt-0.5 shrink-0 text-faint" aria-hidden />
          <div className="flex flex-col gap-2">
            <p>
              ASCEND shows reminders itself, so it must be running. With the window closed it keeps
              working from the system tray when you choose that above.
            </p>
            <p>
              Reminders cannot be delivered while Windows is turned off, asleep or hibernating. One
              that comes due during that time appears as missed the next time ASCEND runs.
            </p>
            <p>
              Windows can hold notifications back while Focus Assist is on. They stay on this page
              until you deal with them.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
