import { useState } from 'react';
import { HABIT_LIMITS, type Habit, type LogStatus } from '../../../../shared/habits';
import { Button } from '../../components/ui/Button';
import { Dialog } from '../../components/ui/Dialog';
import { TextArea } from '../../components/ui/Field';
import { cn } from '../../lib/cn';
import { useHabits } from '../../stores/habits';
import { longDate } from '../calendar/events';

type Choice = LogStatus | 'none';

/** Record, change or clear one day of a habit, including days in the past. */
export function DayDialog({
  habit,
  date,
  current,
  note: currentNote,
  onClose,
}: {
  habit: Habit;
  date: string;
  current: LogStatus | null;
  note: string;
  onClose: () => void;
}) {
  const checkIn = useHabits((state) => state.checkIn);
  const clear = useHabits((state) => state.clearCheckIn);
  const [choice, setChoice] = useState<Choice>(current ?? 'done');
  const [note, setNote] = useState(currentNote);
  const [saving, setSaving] = useState(false);

  const options: { value: Choice; label: string }[] = [
    { value: 'done', label: 'Done' },
    ...(habit.kind === 'weekly_count' ? [] : [{ value: 'skipped' as const, label: 'Skipped' }]),
    { value: 'none', label: 'Not recorded' },
  ];

  const save = async () => {
    setSaving(true);
    const saved =
      choice === 'none'
        ? await clear(habit, date)
        : await checkIn(habit, date, choice, note.trim());
    setSaving(false);
    if (saved) onClose();
  };

  return (
    <Dialog label={`${habit.name}, ${longDate(date)}`} onClose={onClose} className="max-w-sm">
      <div className="flex flex-col">
        <header className="border-b border-line px-5 py-3">
          <h2 className="font-display text-base font-semibold">{habit.name}</h2>
          <p className="mt-0.5 text-xs text-muted">{longDate(date)}</p>
        </header>
        <div className="flex flex-col gap-3 px-5 py-4">
          <div role="radiogroup" aria-label="What happened" className="flex gap-1.5">
            {options.map((option) => (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={choice === option.value}
                data-autofocus={choice === option.value || undefined}
                onClick={() => setChoice(option.value)}
                className={cn(
                  'h-8 flex-1 rounded-lg border px-2 text-[13px] transition-colors',
                  choice === option.value
                    ? 'border-accent bg-accent-soft font-medium text-accent-ink'
                    : 'border-line text-muted hover:border-line-strong hover:text-ink',
                )}
              >
                {option.label}
              </button>
            ))}
          </div>
          {choice === 'skipped' && (
            <p className="text-xs text-muted">A skipped day does not break your streak.</p>
          )}
          {choice !== 'none' && (
            <label className="flex flex-col gap-1 text-xs font-medium text-muted">
              Note (optional)
              <TextArea
                value={note}
                onChange={(event) => setNote(event.target.value)}
                rows={2}
                maxLength={HABIT_LIMITS.note}
                placeholder="How it went"
              />
            </label>
          )}
        </div>
        <footer className="flex items-center justify-end gap-2 border-t border-line px-5 py-3">
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={saving} onClick={() => void save()}>
            Save
          </Button>
        </footer>
      </div>
    </Dialog>
  );
}
