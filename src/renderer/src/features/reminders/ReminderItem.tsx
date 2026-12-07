import { BellRing } from 'lucide-react';
import { useState } from 'react';
import type { ReminderNotice } from '../../../../shared/reminders';
import { Button } from '../../components/ui/Button';
import { useReminders } from '../../stores/reminders';
import { useTaskView } from '../../stores/taskView';
import { describeNotice, formatDay, minutesUntilTomorrowMorning, SNOOZE_CHOICES } from './format';

export function dueText(notice: ReminderNotice): string | null {
  if (!notice.dueDate) return null;
  return `Due ${formatDay(notice.dueDate)}${notice.dueTime ? ` at ${notice.dueTime}` : ''}`;
}

/** A reminder that has gone off, with the two things you can do about it. */
export function AttentionItem({ notice }: { notice: ReminderNotice }) {
  const { snooze, dismiss } = useReminders.getState();
  const openEditor = useTaskView((state) => state.openEditor);
  const [choosing, setChoosing] = useState(false);
  const due = dueText(notice);

  return (
    <li className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-warning-soft text-warning">
          <BellRing size={14} aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <button
            type="button"
            onClick={() => openEditor(notice.taskId)}
            className="block max-w-full truncate text-left font-medium hover:text-accent-ink"
          >
            {notice.taskTitle}
          </button>
          <p className="text-xs text-muted">
            {[due, describeNotice(notice)].filter(Boolean).join(' · ')}
          </p>
        </div>
        {!choosing && (
          <div className="flex shrink-0 gap-1.5">
            <Button aria-label={`Snooze ${notice.taskTitle}`} onClick={() => setChoosing(true)}>
              Snooze
            </Button>
            <Button
              variant="ghost"
              aria-label={`Dismiss ${notice.taskTitle}`}
              onClick={() => void dismiss(notice.id)}
            >
              Dismiss
            </Button>
          </div>
        )}
      </div>
      {choosing && (
        <div
          role="group"
          aria-label={`Snooze ${notice.taskTitle} for`}
          className="ml-10 flex flex-wrap items-center gap-1.5"
        >
          <span className="text-xs text-muted">Remind me in</span>
          {SNOOZE_CHOICES.map((choice) => (
            <Button key={choice.minutes} onClick={() => void snooze(notice.id, choice.minutes)}>
              {choice.label}
            </Button>
          ))}
          <Button onClick={() => void snooze(notice.id, minutesUntilTomorrowMorning(new Date()))}>
            Tomorrow 09:00
          </Button>
          <Button variant="ghost" onClick={() => setChoosing(false)}>
            Cancel
          </Button>
        </div>
      )}
    </li>
  );
}
