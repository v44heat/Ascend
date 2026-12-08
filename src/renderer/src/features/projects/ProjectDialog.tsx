import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { isDateKey } from '../../../../shared/dates';
import {
  PROJECT_LIMITS,
  linkInputSchema,
  type LinkInput,
  type Project,
} from '../../../../shared/projects';
import { PRIORITIES } from '../../../../shared/tasks';
import { Button } from '../../components/ui/Button';
import { Dialog } from '../../components/ui/Dialog';
import { Field, Input, Select, TextArea } from '../../components/ui/Field';
import { useProjects } from '../../stores/projects';
import { PRIORITY_LABELS } from '../tasks/labels';
import { LinksEditor } from './Links';

const optionalDate = z
  .string()
  .refine((value) => value === '' || isDateKey(value), 'Enter a valid date.');

const schema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, 'Enter a title.')
      .max(PROJECT_LIMITS.title, `Keep the title under ${PROJECT_LIMITS.title} characters.`),
    description: z.string().max(PROJECT_LIMITS.description, 'The description is too long.'),
    goalId: z.string(),
    priority: z.enum(PRIORITIES),
    startDate: optionalDate,
    dueDate: optionalDate,
    weighted: z.boolean(),
    notes: z.string().max(PROJECT_LIMITS.notes, 'The notes are too long.'),
    links: z.array(linkInputSchema),
  })
  .superRefine((values, context) => {
    if (values.startDate && values.dueDate && values.startDate > values.dueDate) {
      context.addIssue({
        code: 'custom',
        path: ['startDate'],
        message: 'The start date is after the due date.',
      });
    }
  });
type Values = z.infer<typeof schema>;

/** Create or edit a project. Milestones are added from the project's own page. */
export function ProjectDialog({
  project,
  goalId,
  onClose,
  onSaved,
}: {
  project: Project | null;
  /** The goal a new project starts under. */
  goalId?: string | null;
  onClose: () => void;
  onSaved?: (project: Project) => void;
}) {
  const save = useProjects((state) => state.saveProject);
  const goals = useProjects((state) => state.goals);
  const {
    register,
    handleSubmit,
    control,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      title: project?.title ?? '',
      description: project?.description ?? '',
      goalId: project?.goalId ?? goalId ?? '',
      priority: project?.priority ?? 'medium',
      startDate: project?.startDate ?? '',
      dueDate: project?.dueDate ?? '',
      weighted: project?.weighted ?? false,
      notes: project?.notes ?? '',
      links: project?.links ?? [],
    },
  });
  const links = useWatch({ control, name: 'links' }) as LinkInput[];
  const choices = goals.filter((goal) => !goal.archived || goal.id === project?.goalId);

  const submit = handleSubmit(async (values) => {
    const saved = await save(project?.id ?? null, {
      title: values.title.trim(),
      description: values.description,
      goalId: values.goalId || null,
      priority: values.priority,
      startDate: values.startDate || null,
      dueDate: values.dueDate || null,
      weighted: values.weighted,
      notes: values.notes,
      links: values.links,
    });
    if (saved) {
      onSaved?.(saved);
      onClose();
    }
  });

  return (
    <Dialog label={project ? 'Edit project' : 'New project'} placement="side" onClose={onClose}>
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
        <header className="border-b border-line px-5 py-3">
          <h2 className="font-display text-base font-semibold">
            {project ? 'Edit project' : 'New project'}
          </h2>
        </header>
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-5 py-4">
          <Field label="Title" error={errors.title?.message}>
            {(props) => (
              <Input
                {...props}
                {...register('title')}
                data-autofocus
                autoComplete="off"
                placeholder="What are you working on?"
                className="h-10 text-[15px] font-medium"
              />
            )}
          </Field>
          <Field label="Description" error={errors.description?.message}>
            {(props) => (
              <TextArea
                {...props}
                {...register('description')}
                rows={3}
                placeholder="What this project is for and what finishing it looks like"
              />
            )}
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Goal">
              {(props) => (
                <Select {...props} {...register('goalId')}>
                  <option value="">No goal</option>
                  {choices.map((goal) => (
                    <option key={goal.id} value={goal.id}>
                      {goal.title}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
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
            <Field label="Start date" error={errors.startDate?.message}>
              {(props) => <Input {...props} {...register('startDate')} type="date" />}
            </Field>
            <Field label="Due date" error={errors.dueDate?.message}>
              {(props) => <Input {...props} {...register('dueDate')} type="date" />}
            </Field>
          </div>

          <label className="flex items-start gap-2.5 rounded-lg border border-line bg-canvas p-3 text-[13px]">
            <input
              type="checkbox"
              {...register('weighted')}
              className="mt-0.5 size-4 accent-accent"
            />
            <span>
              <span className="font-medium">Weight milestones by importance</span>
              <span className="mt-0.5 block text-xs text-muted">
                Off: every milestone counts the same. On: each milestone counts by the weight (1 to
                10) you give it, so a large one moves progress more than a small one.
              </span>
            </span>
          </label>

          <Field label="Notes" error={errors.notes?.message}>
            {(props) => (
              <TextArea
                {...props}
                {...register('notes')}
                rows={4}
                placeholder="Anything worth remembering about this project"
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
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={isSubmitting}>
            {project ? 'Save changes' : 'Add project'}
          </Button>
        </footer>
      </form>
    </Dialog>
  );
}
