import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { toDateKey } from '../../../../shared/dates';
import {
  HABIT_KINDS,
  HABIT_LIMITS,
  WEEKDAY_NAMES,
  habitInputSchema,
  type Habit,
  type HabitKind,
} from '../../../../shared/habits';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { Dialog } from '../../components/ui/Dialog';
import { Field, Input, TextArea } from '../../components/ui/Field';
import { cn } from '../../lib/cn';
import { useHabits } from '../../stores/habits';

interface Values {
  name: string;
  description: string;
  kind: HabitKind;
  weekdays: number[];
  intervalDays: string;
  weeklyTarget: string;
  startDate: string;
  endDate: string;
}

const KIND_LABELS: Record<HabitKind, { label: string; hint: string }> = {
  daily: { label: 'Every day', hint: 'A check-in is expected each day.' },
  weekdays: { label: 'Certain days', hint: 'Pick the days of the week.' },
  interval: { label: 'Every few days', hint: 'Repeats at a steady gap from the start date.' },
  weekly_count: {
    label: 'Times a week',
    hint: 'Any days you like, as long as you reach the number.',
  },
};

// Monday first, as everywhere else in ASCEND.
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

/** Create or edit a habit. */
export function HabitDialog({
  habit,
  onClose,
  onSaved,
}: {
  habit: Habit | null;
  onClose: () => void;
  onSaved?: (habit: Habit) => void;
}) {
  const save = useHabits((state) => state.saveHabit);
  const remove = useHabits((state) => state.deleteHabit);
  const [confirming, setConfirming] = useState(false);
  const {
    register,
    handleSubmit,
    control,
    setValue,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<Values>({
    defaultValues: {
      name: habit?.name ?? '',
      description: habit?.description ?? '',
      kind: habit?.kind ?? 'daily',
      weekdays: habit?.weekdays ?? [1, 2, 3, 4, 5],
      intervalDays: String(habit?.intervalDays ?? 2),
      weeklyTarget: String(habit?.weeklyTarget ?? 3),
      startDate: habit?.startDate ?? toDateKey(new Date()),
      endDate: habit?.endDate ?? '',
    },
  });
  const kind = useWatch({ control, name: 'kind' });
  const weekdays = useWatch({ control, name: 'weekdays' });

  const submit = handleSubmit(async (values) => {
    const parsed = habitInputSchema.safeParse({
      name: values.name,
      description: values.description,
      kind: values.kind,
      weekdays: values.kind === 'weekdays' ? values.weekdays : [],
      intervalDays: values.kind === 'interval' ? Number(values.intervalDays) : null,
      weeklyTarget: values.kind === 'weekly_count' ? Number(values.weeklyTarget) : null,
      startDate: values.startDate,
      endDate: values.endDate || null,
    });
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const field = issue.path[0];
        if (typeof field === 'string' && field in values) {
          setError(field as keyof Values, { message: issue.message });
        }
      }
      return;
    }
    const saved = await save(habit?.id ?? null, parsed.data);
    if (saved) {
      onSaved?.(saved);
      onClose();
    }
  });

  const toggleDay = (day: number) =>
    setValue(
      'weekdays',
      weekdays.includes(day) ? weekdays.filter((value) => value !== day) : [...weekdays, day],
      { shouldDirty: true },
    );

  return (
    <>
      <Dialog label={habit ? 'Edit habit' : 'New habit'} onClose={onClose} className="max-w-lg">
        <form noValidate onSubmit={(event) => void submit(event)} className="flex flex-col">
          <header className="border-b border-line px-5 py-3">
            <h2 className="font-display text-base font-semibold">
              {habit ? 'Edit habit' : 'New habit'}
            </h2>
            <p className="mt-0.5 text-xs text-muted">
              A day you do not check in is just recorded as not done. It never becomes a task.
            </p>
          </header>
          <div className="flex flex-col gap-4 px-5 py-4">
            <Field label="Name" error={errors.name?.message}>
              {(props) => (
                <Input
                  {...props}
                  {...register('name')}
                  data-autofocus
                  autoComplete="off"
                  maxLength={HABIT_LIMITS.name}
                  placeholder="Read for twenty minutes"
                />
              )}
            </Field>
            <Field label="Description" error={errors.description?.message}>
              {(props) => (
                <TextArea
                  {...props}
                  {...register('description')}
                  rows={2}
                  placeholder="Why it matters, or what counts"
                />
              )}
            </Field>

            <div className="flex flex-col gap-1.5">
              <span id="habit-kind" className="text-xs font-medium text-muted">
                How often
              </span>
              <div
                role="radiogroup"
                aria-labelledby="habit-kind"
                className="grid grid-cols-2 gap-1.5"
              >
                {HABIT_KINDS.map((value) => (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={kind === value}
                    onClick={() => setValue('kind', value, { shouldDirty: true })}
                    className={cn(
                      'h-8 rounded-lg border px-2.5 text-[13px] transition-colors',
                      kind === value
                        ? 'border-accent bg-accent-soft font-medium text-accent-ink'
                        : 'border-line text-muted hover:border-line-strong hover:text-ink',
                    )}
                  >
                    {KIND_LABELS[value].label}
                  </button>
                ))}
              </div>
              <p className="text-xs text-muted">{KIND_LABELS[kind].hint}</p>
            </div>

            {kind === 'weekdays' && (
              <div className="flex flex-col gap-1">
                <span id="habit-days" className="text-xs font-medium text-muted">
                  Days
                </span>
                <div role="group" aria-labelledby="habit-days" className="flex flex-wrap gap-1.5">
                  {WEEK_ORDER.map((day) => (
                    <button
                      key={day}
                      type="button"
                      aria-pressed={weekdays.includes(day)}
                      aria-label={WEEKDAY_NAMES[day]}
                      onClick={() => toggleDay(day)}
                      className={cn(
                        'h-8 w-11 rounded-lg border text-[13px] transition-colors',
                        weekdays.includes(day)
                          ? 'border-accent bg-accent-soft font-medium text-accent-ink'
                          : 'border-line text-muted hover:border-line-strong hover:text-ink',
                      )}
                    >
                      {WEEKDAY_NAMES[day]?.slice(0, 3)}
                    </button>
                  ))}
                </div>
                {errors.weekdays && (
                  <p role="alert" className="text-xs text-danger">
                    {errors.weekdays.message}
                  </p>
                )}
              </div>
            )}
            {kind === 'interval' && (
              <Field label="Repeat every (days)" error={errors.intervalDays?.message}>
                {(props) => (
                  <Input
                    {...props}
                    {...register('intervalDays')}
                    type="number"
                    min={2}
                    max={HABIT_LIMITS.intervalMax}
                    className="w-28"
                  />
                )}
              </Field>
            )}
            {kind === 'weekly_count' && (
              <Field label="Times each week" error={errors.weeklyTarget?.message}>
                {(props) => (
                  <Input
                    {...props}
                    {...register('weeklyTarget')}
                    type="number"
                    min={1}
                    max={7}
                    className="w-28"
                  />
                )}
              </Field>
            )}

            <div className="grid grid-cols-2 gap-3">
              <Field label="Start date" error={errors.startDate?.message}>
                {(props) => <Input {...props} {...register('startDate')} type="date" />}
              </Field>
              <Field label="End date (optional)" error={errors.endDate?.message}>
                {(props) => <Input {...props} {...register('endDate')} type="date" />}
              </Field>
            </div>
          </div>
          <footer className="flex items-center gap-2 border-t border-line px-5 py-3">
            {habit && (
              <Button variant="danger" onClick={() => setConfirming(true)}>
                Delete
              </Button>
            )}
            <span className="flex-1" />
            <Button onClick={onClose}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={isSubmitting}>
              {habit ? 'Save changes' : 'Add habit'}
            </Button>
          </footer>
        </form>
      </Dialog>
      {confirming && habit && (
        <ConfirmDialog
          title="Delete this habit?"
          message="The habit and every check-in recorded for it are removed. To keep the history, archive it instead."
          confirmLabel="Delete habit"
          destructive
          onCancel={() => setConfirming(false)}
          onConfirm={() => {
            setConfirming(false);
            void remove(habit).then((removed) => {
              if (removed) onClose();
            });
          }}
        />
      )}
    </>
  );
}
