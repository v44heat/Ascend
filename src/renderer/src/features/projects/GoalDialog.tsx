import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { isDateKey } from '../../../../shared/dates';
import { PROJECT_LIMITS, type Goal } from '../../../../shared/projects';
import { CATEGORY_COLORS, type CategoryColor } from '../../../../shared/tasks';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { Dialog } from '../../components/ui/Dialog';
import { Field, Input, TextArea } from '../../components/ui/Field';
import { cn } from '../../lib/cn';
import { useProjects } from '../../stores/projects';
import { useState } from 'react';
import { COLOR_VALUES } from '../tasks/labels';

const schema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Enter a title.')
    .max(PROJECT_LIMITS.title, `Keep the title under ${PROJECT_LIMITS.title} characters.`),
  description: z.string().max(PROJECT_LIMITS.description, 'The description is too long.'),
  color: z.enum(CATEGORY_COLORS),
  targetDate: z.string().refine((value) => value === '' || isDateKey(value), 'Enter a valid date.'),
});
type Values = z.infer<typeof schema>;

/** Create or edit a goal. A goal groups projects that work toward the same objective. */
export function GoalDialog({ goal, onClose }: { goal: Goal | null; onClose: () => void }) {
  const save = useProjects((state) => state.saveGoal);
  const remove = useProjects((state) => state.deleteGoal);
  const [confirming, setConfirming] = useState(false);
  const {
    register,
    handleSubmit,
    control,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      title: goal?.title ?? '',
      description: goal?.description ?? '',
      color: goal?.color ?? 'violet',
      targetDate: goal?.targetDate ?? '',
    },
  });
  const color = useWatch({ control, name: 'color' });

  const submit = handleSubmit(async (values) => {
    const saved = await save(goal?.id ?? null, {
      title: values.title.trim(),
      description: values.description,
      color: values.color,
      targetDate: values.targetDate || null,
    });
    if (saved) onClose();
  });

  return (
    <>
      <Dialog label={goal ? 'Edit goal' : 'New goal'} onClose={onClose} className="max-w-lg">
        <form noValidate onSubmit={(event) => void submit(event)} className="flex flex-col">
          <header className="border-b border-line px-5 py-3">
            <h2 className="font-display text-base font-semibold">
              {goal ? 'Edit goal' : 'New goal'}
            </h2>
            <p className="mt-0.5 text-xs text-muted">
              A goal is something larger you are working toward. Projects sit underneath it.
            </p>
          </header>
          <div className="flex flex-col gap-4 px-5 py-4">
            <Field label="Title" error={errors.title?.message}>
              {(props) => (
                <Input
                  {...props}
                  {...register('title')}
                  data-autofocus
                  autoComplete="off"
                  placeholder="What do you want to achieve?"
                />
              )}
            </Field>
            <Field label="Description" error={errors.description?.message}>
              {(props) => (
                <TextArea
                  {...props}
                  {...register('description')}
                  rows={3}
                  placeholder="Why it matters, and what done looks like"
                />
              )}
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Target date" error={errors.targetDate?.message}>
                {(props) => <Input {...props} {...register('targetDate')} type="date" />}
              </Field>
              <div className="flex flex-col gap-1">
                <span id="goal-color" className="text-xs font-medium text-muted">
                  Colour
                </span>
                <div
                  role="radiogroup"
                  aria-labelledby="goal-color"
                  className="flex h-8 items-center gap-1.5"
                >
                  {CATEGORY_COLORS.map((value: CategoryColor) => (
                    <button
                      key={value}
                      type="button"
                      role="radio"
                      aria-checked={color === value}
                      aria-label={value}
                      onClick={() => setValue('color', value, { shouldDirty: true })}
                      className={cn(
                        'size-5 rounded-full ring-offset-2 ring-offset-surface transition-shadow',
                        color === value && 'ring-2 ring-ink',
                      )}
                      style={{ background: COLOR_VALUES[value] }}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>
          <footer className="flex items-center gap-2 border-t border-line px-5 py-3">
            {goal && (
              <Button variant="danger" onClick={() => setConfirming(true)}>
                Delete
              </Button>
            )}
            <span className="flex-1" />
            <Button onClick={onClose}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={isSubmitting}>
              {goal ? 'Save changes' : 'Add goal'}
            </Button>
          </footer>
        </form>
      </Dialog>
      {confirming && goal && (
        <ConfirmDialog
          title="Delete this goal?"
          message="The goal is removed. Its projects, milestones and tasks are kept and stand on their own."
          confirmLabel="Delete goal"
          destructive
          onCancel={() => setConfirming(false)}
          onConfirm={() => {
            setConfirming(false);
            void remove(goal).then((removed) => removed && onClose());
          }}
        />
      )}
    </>
  );
}
