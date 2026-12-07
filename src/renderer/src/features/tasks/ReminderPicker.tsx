import { Plus, X } from 'lucide-react';
import { useState } from 'react';
import { useWatch, type Control, type UseFormSetValue } from 'react-hook-form';
import {
  OFFSET_PRESETS,
  MAX_REMINDERS_PER_TASK,
  reminderMoment,
  specKey,
} from '../../../../shared/reminders';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Field';
import { IconButton } from '../../components/ui/IconButton';
import { cn } from '../../lib/cn';
import { describeSpec } from '../reminders/format';
import type { TaskFormValues } from './form';

interface Props {
  control: Control<TaskFormValues>;
  setValue: UseFormSetValue<TaskFormValues>;
  /** Keys of the reminders the task already has, which stay selectable after their time passes. */
  existing: ReadonlySet<string>;
}

/** Choose when to be reminded: before the deadline, or at times of your own. */
export function ReminderPicker({ control, setValue, existing }: Props) {
  const offsets = useWatch({ control, name: 'reminderOffsets' });
  const customs = useWatch({ control, name: 'customReminders' });
  const dueDate = useWatch({ control, name: 'dueDate' });
  const dueTime = useWatch({ control, name: 'dueTime' });
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const now = new Date();

  const hasDeadline = Boolean(dueDate);
  const total = (hasDeadline ? offsets.length : 0) + customs.length;

  const toggleOffset = (minutes: number) =>
    setValue(
      'reminderOffsets',
      offsets.includes(minutes)
        ? offsets.filter((value) => value !== minutes)
        : [...offsets, minutes].sort((a, b) => a - b),
      { shouldDirty: true },
    );

  const addCustom = () => {
    if (!date || !time) return setProblem('Choose a date and a time.');
    const spec = { kind: 'custom', date, time } as const;
    const moment = reminderMoment(spec, { dueDate: null, dueTime: null });
    if (!moment || moment.getTime() <= now.getTime()) {
      return setProblem('Choose a time in the future.');
    }
    if (total >= MAX_REMINDERS_PER_TASK) {
      return setProblem(`A task can have up to ${MAX_REMINDERS_PER_TASK} reminders.`);
    }
    setProblem(null);
    if (!customs.some((item) => item.date === date && item.time === time)) {
      setValue(
        'customReminders',
        [...customs, { date, time }].sort((a, b) =>
          `${a.date}T${a.time}`.localeCompare(`${b.date}T${b.time}`),
        ),
        { shouldDirty: true },
      );
    }
    setDate('');
    setTime('');
  };

  return (
    <fieldset className="flex flex-col gap-2.5">
      <legend className="mb-1 text-xs font-medium text-muted">Reminders</legend>
      <div
        role="group"
        aria-label="Remind me before the deadline"
        className="flex flex-wrap gap-1.5"
      >
        {OFFSET_PRESETS.map((preset) => {
          const selected = hasDeadline && offsets.includes(preset.minutes);
          const moment = reminderMoment(
            { kind: 'offset', offsetMinutes: preset.minutes },
            { dueDate: dueDate || null, dueTime: dueTime || null },
          );
          const passed =
            moment !== null &&
            moment.getTime() <= now.getTime() &&
            !existing.has(specKey({ kind: 'offset', offsetMinutes: preset.minutes }));
          return (
            <button
              key={preset.minutes}
              type="button"
              aria-pressed={selected}
              disabled={!hasDeadline || (passed && !selected)}
              title={
                !hasDeadline
                  ? 'Add a due date first'
                  : passed
                    ? 'That time has already passed'
                    : undefined
              }
              onClick={() => toggleOffset(preset.minutes)}
              className={cn(
                'h-7 rounded-full border px-2.5 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40',
                selected
                  ? 'border-accent bg-accent-soft text-accent-ink'
                  : 'border-line text-muted hover:border-line-strong hover:text-ink',
                selected && passed && 'opacity-60',
              )}
            >
              {preset.label}
            </button>
          );
        })}
      </div>
      <p className="text-xs text-faint">
        {hasDeadline
          ? dueTime
            ? 'Counted from the due time.'
            : 'The task has no time, so these count from 09:00 on the due date.'
          : 'Add a due date to be reminded before it. You can still set your own times below.'}
      </p>

      {customs.length > 0 && (
        <ul className="flex flex-col gap-1">
          {customs.map((item, index) => (
            <li
              key={`${item.date}T${item.time}`}
              className="flex items-center gap-2 rounded-lg bg-raised px-2.5 py-1 text-[13px]"
            >
              <span className="flex-1">{describeSpec({ kind: 'custom', ...item })}</span>
              <IconButton
                label={`Remove reminder ${describeSpec({ kind: 'custom', ...item })}`}
                icon={X}
                onClick={() =>
                  setValue(
                    'customReminders',
                    customs.filter((_, position) => position !== index),
                    { shouldDirty: true },
                  )
                }
              />
            </li>
          ))}
        </ul>
      )}

      <div className="flex items-start gap-2">
        <Input
          type="date"
          aria-label="Reminder date"
          value={date}
          onChange={(event) => setDate(event.target.value)}
        />
        <Input
          type="time"
          aria-label="Reminder time"
          value={time}
          onChange={(event) => setTime(event.target.value)}
          className="w-28 shrink-0"
        />
        <Button onClick={addCustom}>
          <Plus size={14} aria-hidden />
          Add
        </Button>
      </div>
      {problem && (
        <p role="alert" className="text-xs text-danger">
          {problem}
        </p>
      )}
    </fieldset>
  );
}
