import { zodResolver } from '@hookform/resolvers/zod';
import { Plus, X } from 'lucide-react';
import { useState } from 'react';
import { useFieldArray, useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { isDateKey } from '../../../../shared/dates';
import { wouldCreateCycle } from '../../../../shared/progress';
import {
  PROJECT_LIMITS,
  linkInputSchema,
  type LinkInput,
  type Milestone,
  type MilestoneInput,
  type Project,
} from '../../../../shared/projects';
import { PRIORITIES } from '../../../../shared/tasks';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { Dialog } from '../../components/ui/Dialog';
import { Field, Input, Select, TextArea } from '../../components/ui/Field';
import { IconButton } from '../../components/ui/IconButton';
import { useProjects } from '../../stores/projects';
import { PRIORITY_LABELS } from '../tasks/labels';
import { LinksEditor } from './Links';
import { doneIdsOf, edgesOf } from './model';

const schema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Enter a title.')
    .max(PROJECT_LIMITS.title, `Keep the title under ${PROJECT_LIMITS.title} characters.`),
  description: z.string().max(PROJECT_LIMITS.description, 'The description is too long.'),
  instructions: z.string().max(PROJECT_LIMITS.instructions, 'The instructions are too long.'),
  priority: z.enum(PRIORITIES),
  dueDate: z.string().refine((value) => value === '' || isDateKey(value), 'Enter a valid date.'),
  weight: z
    .string()
    .refine(
      (value) =>
        Number.isInteger(Number(value)) &&
        Number(value) >= 1 &&
        Number(value) <= PROJECT_LIMITS.weightMax,
      `Use a whole number from 1 to ${PROJECT_LIMITS.weightMax}.`,
    ),
  notes: z.string().max(PROJECT_LIMITS.notes, 'The notes are too long.'),
  checklist: z.array(
    z.object({
      itemId: z.string(),
      title: z.string().max(PROJECT_LIMITS.title, 'This item is too long.'),
      done: z.boolean(),
    }),
  ),
  dependsOn: z.array(z.string()),
  links: z.array(linkInputSchema),
});
type Values = z.infer<typeof schema>;

function toInput(values: Values): MilestoneInput {
  return {
    title: values.title.trim(),
    description: values.description,
    instructions: values.instructions,
    priority: values.priority,
    dueDate: values.dueDate || null,
    weight: Number(values.weight),
    notes: values.notes,
    checklist: values.checklist
      .filter((item) => item.title.trim())
      .map(({ itemId, title, done }) => ({
        ...(itemId && { id: itemId }),
        title: title.trim(),
        done,
      })),
    dependsOn: values.dependsOn,
    links: values.links,
  };
}

/** Create or edit a milestone: its instructions, checklist, deadline, weight and dependencies. */
export function MilestoneEditor({
  project,
  milestone,
  onClose,
}: {
  project: Project;
  milestone: Milestone | null;
  onClose: () => void;
}) {
  const save = useProjects((state) => state.saveMilestone);
  const [draft, setDraft] = useState('');
  const [override, setOverride] = useState<MilestoneInput | null>(null);
  const [discard, setDiscard] = useState(false);
  const others = project.milestones.filter((item) => item.id !== milestone?.id);

  const {
    register,
    control,
    handleSubmit,
    setValue,
    getValues,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      title: milestone?.title ?? '',
      description: milestone?.description ?? '',
      instructions: milestone?.instructions ?? '',
      priority: milestone?.priority ?? 'medium',
      dueDate: milestone?.dueDate ?? '',
      weight: String(milestone?.weight ?? 1),
      notes: milestone?.notes ?? '',
      checklist:
        milestone?.checklist.map(({ id, title, done }) => ({ itemId: id, title, done })) ?? [],
      dependsOn: milestone?.dependsOn ?? [],
      links: milestone?.links ?? [],
    },
  });
  const checklist = useFieldArray({ control, name: 'checklist' });
  const dependsOn = useWatch({ control, name: 'dependsOn' });
  const links = useWatch({ control, name: 'links' }) as LinkInput[];

  // Edges as they will be once this milestone's own dependencies are replaced.
  const edges = edgesOf(project);
  if (milestone) edges.delete(milestone.id);

  const addItem = () => {
    const title = draft.trim();
    if (!title || getValues('checklist').length >= PROJECT_LIMITS.checklist) return;
    checklist.append({ itemId: '', title, done: false }, { shouldFocus: false });
    setDraft('');
  };

  const toggleDependency = (id: string) =>
    setValue(
      'dependsOn',
      dependsOn.includes(id) ? dependsOn.filter((value) => value !== id) : [...dependsOn, id],
      { shouldDirty: true },
    );

  const finish = async (input: MilestoneInput, withOverride: boolean) => {
    const saved = await save(project.id, milestone?.id ?? null, input, withOverride || undefined);
    if (saved) onClose();
  };

  const submit = handleSubmit(async (values) => {
    const pending = draft.trim()
      ? [...values.checklist, { itemId: '', title: draft, done: false }]
      : values.checklist;
    const input = toInput({ ...values, checklist: pending });
    // A finished milestone that would now wait for something unfinished needs a clear yes.
    if (milestone && milestone.completedAt) {
      const done = doneIdsOf(project);
      if (input.dependsOn.some((id) => !done.has(id))) {
        setOverride(input);
        return;
      }
    }
    await finish(input, false);
  });

  const requestClose = () => (isDirty || draft.trim() ? setDiscard(true) : onClose());
  const heading = milestone ? 'Edit milestone' : 'New milestone';

  return (
    <>
      <Dialog label={heading} placement="side" onClose={requestClose}>
        <form
          noValidate
          onSubmit={(event) => void submit(event)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && event.ctrlKey) {
              event.preventDefault();
              if (!event.repeat && !isSubmitting) void submit();
            }
          }}
          className="flex min-h-0 flex-1 flex-col"
        >
          <header className="flex items-center justify-between border-b border-line px-5 py-3">
            <div className="min-w-0">
              <h2 className="font-display text-base font-semibold">{heading}</h2>
              <p className="truncate text-xs text-muted">{project.title}</p>
            </div>
            <IconButton label="Close" icon={X} onClick={requestClose} />
          </header>

          <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-5 py-4">
            <Field label="Title" error={errors.title?.message}>
              {(props) => (
                <Input
                  {...props}
                  {...register('title')}
                  data-autofocus
                  autoComplete="off"
                  placeholder="What stage is this?"
                  className="h-10 text-[15px] font-medium"
                />
              )}
            </Field>
            <Field label="Description" error={errors.description?.message}>
              {(props) => (
                <TextArea
                  {...props}
                  {...register('description')}
                  rows={2}
                  placeholder="What this stage achieves"
                />
              )}
            </Field>
            <Field label="Instructions" error={errors.instructions?.message}>
              {(props) => (
                <TextArea
                  {...props}
                  {...register('instructions')}
                  rows={3}
                  placeholder="How to carry it out, step by step"
                />
              )}
            </Field>

            <div className="grid grid-cols-3 gap-3">
              <Field label="Priority">
                {(props) => (
                  <Select {...props} {...register('priority')}>
                    {PRIORITIES.map((value) => (
                      <option key={value} value={value}>
                        {PRIORITY_LABELS[value]}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
              <Field label="Deadline" error={errors.dueDate?.message}>
                {(props) => <Input {...props} {...register('dueDate')} type="date" />}
              </Field>
              <Field label="Weight (1 to 10)" error={errors.weight?.message}>
                {(props) => (
                  <Input
                    {...props}
                    {...register('weight')}
                    type="number"
                    min={1}
                    max={PROJECT_LIMITS.weightMax}
                    inputMode="numeric"
                  />
                )}
              </Field>
            </div>
            <p className="-mt-2 text-xs text-faint">
              {project.weighted
                ? 'This project counts milestones by weight.'
                : 'Weight only counts if the project is set to weight milestones.'}
            </p>

            <fieldset className="flex flex-col gap-2">
              <legend className="mb-1 text-xs font-medium text-muted">Checklist</legend>
              {checklist.fields.map((field, index) => (
                <div key={field.id} className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    aria-label={`Checklist item ${index + 1} done`}
                    {...register(`checklist.${index}.done`)}
                    className="size-4 accent-accent"
                  />
                  <Input
                    aria-label={`Checklist item ${index + 1}`}
                    {...register(`checklist.${index}.title`)}
                    onKeyDown={(event) => event.key === 'Enter' && event.preventDefault()}
                  />
                  <IconButton
                    label={`Remove checklist item ${index + 1}`}
                    icon={X}
                    onClick={() => checklist.remove(index)}
                  />
                </div>
              ))}
              <div className="flex gap-2">
                <Input
                  aria-label="New checklist item"
                  placeholder="Add an action and press Enter"
                  value={draft}
                  maxLength={PROJECT_LIMITS.title}
                  onChange={(event) => setDraft(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key !== 'Enter' || event.ctrlKey) return;
                    event.preventDefault();
                    addItem();
                  }}
                />
                <Button onClick={addItem}>
                  <Plus size={14} aria-hidden />
                  Add
                </Button>
              </div>
            </fieldset>

            <fieldset className="flex flex-col gap-1.5">
              <legend className="mb-1 text-xs font-medium text-muted">
                Finish these first (dependencies)
              </legend>
              {others.length === 0 ? (
                <p className="text-xs text-faint">
                  Add another milestone to the project to make this one wait for it.
                </p>
              ) : (
                others.map((other) => {
                  const loop = wouldCreateCycle(edges, milestone?.id ?? '', other.id);
                  // A milestone that is not saved yet cannot be part of a loop.
                  const blocked = milestone ? loop : false;
                  const checked = dependsOn.includes(other.id);
                  return (
                    <label
                      key={other.id}
                      className="flex items-center gap-2 rounded-lg px-1 py-0.5 text-[13px] hover:bg-raised"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={blocked && !checked}
                        onChange={() => toggleDependency(other.id)}
                        className="size-4 accent-accent"
                      />
                      <span className="min-w-0 flex-1 truncate">{other.title}</span>
                      {blocked && !checked && (
                        <span className="text-xs text-faint">Would wait on this one</span>
                      )}
                    </label>
                  );
                })
              )}
            </fieldset>

            <Field label="Notes" error={errors.notes?.message}>
              {(props) => (
                <TextArea
                  {...props}
                  {...register('notes')}
                  rows={3}
                  placeholder="Anything worth remembering about this stage"
                />
              )}
            </Field>
            <LinksEditor
              links={links}
              onChange={(next) => setValue('links', next, { shouldDirty: true })}
            />
          </div>

          <footer className="flex items-center gap-2 border-t border-line px-5 py-3">
            <span className="ml-auto text-xs text-faint">Ctrl Enter saves</span>
            <Button onClick={requestClose}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={isSubmitting}>
              {milestone ? 'Save changes' : 'Add milestone'}
            </Button>
          </footer>
        </form>
      </Dialog>

      {discard && (
        <ConfirmDialog
          title="Discard your changes?"
          message="What you have entered has not been saved."
          confirmLabel="Discard"
          destructive
          onCancel={() => setDiscard(false)}
          onConfirm={onClose}
        />
      )}
      {override && milestone && (
        <ConfirmDialog
          title="Save anyway?"
          message={`“${milestone.title}” is already complete, but you made it wait for a milestone that is not finished. Save the dependency anyway?`}
          confirmLabel="Save anyway"
          onCancel={() => setOverride(null)}
          onConfirm={() => {
            const input = override;
            setOverride(null);
            void finish(input, true);
          }}
        />
      )}
    </>
  );
}
