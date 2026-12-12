import { zodResolver } from '@hookform/resolvers/zod';
import { Plus, X } from 'lucide-react';
import { useEffect, useState, type KeyboardEvent } from 'react';
import { useFieldArray, useForm, useWatch } from 'react-hook-form';
import { dateFromKey } from '../../../../shared/dates';
import {
  describeRecurrence,
  upcomingDates,
  WEEKDAY_NAMES,
  WEEKDAY_SHORT,
} from '../../../../shared/recurrence';
import { specKey } from '../../../../shared/reminders';
import { LIMITS, PRIORITIES, STATUSES, type Task } from '../../../../shared/tasks';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { Dialog } from '../../components/ui/Dialog';
import { Field, Input, Select, TextArea } from '../../components/ui/Field';
import { IconButton } from '../../components/ui/IconButton';
import { cn } from '../../lib/cn';
import { formatShortDate } from '../../lib/datetime';
import { useProjects } from '../../stores/projects';
import { useSettings } from '../../stores/settings';
import { useTasks } from '../../stores/tasks';
import { useTaskView, type EditorPreset } from '../../stores/taskView';
import { CategoryManager } from './CategoryManager';
import { taskFormSchema, toFormValues, toTaskInput, type TaskFormValues } from './form';
import { PRIORITY_LABELS, STATUS_LABELS } from './labels';
import { ReminderPicker } from './ReminderPicker';
import { TaskHistory } from './TaskHistory';

const UNITS = { daily: 'days', weekly: 'weeks', monthly: 'months' };

/** The next few dates a repeating task will fall on, so the rule can be checked before saving. */
function RepeatPreview({
  repeat,
  interval,
  weekdays,
  until,
  dueDate,
}: {
  repeat: Exclude<TaskFormValues['repeat'], 'none'>;
  interval: string;
  weekdays: number[];
  until: string;
  dueDate: string;
}) {
  const every = Number(interval);
  if (!dueDate) {
    return <p className="text-xs text-muted">Add a due date to see when this task repeats.</p>;
  }
  if (!Number.isInteger(every) || every < 1 || every > 365) return null;
  const rule = {
    frequency: repeat,
    interval: every,
    ...(repeat === 'weekly' && weekdays.length > 0 && { weekdays }),
    ...(until && until >= dueDate && { until }),
  };
  const dates = upcomingDates(dueDate, rule, null, 3);
  return (
    <p aria-live="polite" className="text-xs text-muted">
      <span className="font-medium text-ink">{describeRecurrence(rule)}.</span>{' '}
      {dates.length > 0
        ? `Then ${dates.map((date) => formatShortDate(dateFromKey(date))).join(', ')}.`
        : 'This is the last occurrence.'}
    </p>
  );
}

function EditorForm({ task, preset }: { task: Task | null; preset: EditorPreset }) {
  const close = useTaskView((state) => state.closeEditor);
  const categories = useTasks((state) => state.categories);
  const projects = useProjects((state) => state.projects);
  const { save, remove } = useTasks.getState();
  const defaultPriority = useSettings((state) => state.settings.defaultPriority);
  const defaultReminders = useSettings((state) => state.settings.defaultReminders);
  const existingReminders = new Set(task?.reminders.map((reminder) => specKey(reminder.spec)));

  const {
    register,
    control,
    handleSubmit,
    getValues,
    setValue,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<TaskFormValues>({
    resolver: zodResolver(taskFormSchema),
    defaultValues: toFormValues(task, {
      priority: defaultPriority,
      reminders: defaultReminders,
      dueDate: preset.dueDate,
      projectId: preset.projectId,
    }),
  });
  const subtasks = useFieldArray({ control, name: 'subtasks' });
  const repeat = useWatch({ control, name: 'repeat' });
  const weekdays = useWatch({ control, name: 'weekdays' });
  const repeatEvery = useWatch({ control, name: 'interval' });
  const repeatUntil = useWatch({ control, name: 'until' });
  const dueDate = useWatch({ control, name: 'dueDate' });
  const categoryId = useWatch({ control, name: 'categoryId' });

  // The chosen category can be deleted from the manager while this editor is open.
  useEffect(() => {
    if (categoryId && !categories.some((category) => category.id === categoryId)) {
      setValue('categoryId', '');
    }
  }, [categories, categoryId, setValue]);

  const [draft, setDraft] = useState('');
  const [prompt, setPrompt] = useState<'discard' | 'delete' | null>(null);
  const [managing, setManaging] = useState(false);

  const addSubtask = () => {
    const title = draft.trim();
    if (!title || getValues('subtasks').length >= LIMITS.subtasks) return;
    subtasks.append({ subtaskId: '', title, done: false }, { shouldFocus: false });
    setDraft('');
  };

  const submit = handleSubmit(async (values) => {
    // Text still in the "add subtask" box is meant to be saved too.
    const pending = draft.trim()
      ? [...values.subtasks, { subtaskId: '', title: draft, done: false }]
      : values.subtasks;
    if (await save(task?.id ?? null, toTaskInput({ ...values, subtasks: pending }))) close();
  });

  const requestClose = () => (isDirty || draft.trim() ? setPrompt('discard') : close());

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'Enter' || !event.ctrlKey) return;
    event.preventDefault();
    // A held or repeated shortcut must not save a second copy.
    if (!event.repeat && !isSubmitting) void submit();
  };

  const heading = task ? 'Edit task' : 'New task';

  return (
    <>
      <Dialog label={heading} placement="side" onClose={requestClose}>
        <form
          noValidate
          onSubmit={(event) => void submit(event)}
          onKeyDown={onKeyDown}
          className="flex min-h-0 flex-1 flex-col"
        >
          <div className="flex items-center justify-between border-b border-line px-5 py-3">
            <h2 className="font-display text-base font-semibold">{heading}</h2>
            <IconButton label="Close" icon={X} onClick={requestClose} />
          </div>

          <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-5 py-4">
            <Field label="Title" error={errors.title?.message}>
              {(props) => (
                <Input
                  {...props}
                  {...register('title')}
                  data-autofocus
                  autoComplete="off"
                  placeholder="What needs doing?"
                  className="h-10 text-[15px] font-medium"
                />
              )}
            </Field>
            <Field label="Description" error={errors.description?.message}>
              {(props) => <TextArea {...props} {...register('description')} rows={3} />}
            </Field>

            <div className="grid grid-cols-2 gap-3">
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
              <Field label="Status">
                {(props) => (
                  <Select {...props} {...register('status')}>
                    {STATUSES.map((value) => (
                      <option key={value} value={value}>
                        {STATUS_LABELS[value]}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
            </div>

            <div className="flex items-end gap-2">
              <Field label="Category" className="flex-1">
                {(props) => (
                  // Remounted when the options change so the stored choice stays selected.
                  <Select key={categories.length} {...props} {...register('categoryId')}>
                    <option value="">No category</option>
                    {categories.map((category) => (
                      <option key={category.id} value={category.id}>
                        {category.name}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
              <Button onClick={() => setManaging(true)}>Manage categories</Button>
            </div>

            <Field label="Project">
              {(props) => (
                // Remounted when the options change so the stored choice stays selected.
                <Select key={projects.length} {...props} {...register('projectId')}>
                  <option value="">No project</option>
                  {projects
                    .filter((project) => !project.archived || project.id === task?.projectId)
                    .map((project) => (
                      <option key={project.id} value={project.id}>
                        {project.title}
                      </option>
                    ))}
                </Select>
              )}
            </Field>

            <div className="grid grid-cols-3 gap-3">
              <Field label="Start date" error={errors.startDate?.message}>
                {(props) => <Input {...props} {...register('startDate')} type="date" />}
              </Field>
              <Field label="Due date" error={errors.dueDate?.message}>
                {(props) => <Input {...props} {...register('dueDate')} type="date" />}
              </Field>
              <Field label="Due time" error={errors.dueTime?.message}>
                {(props) => <Input {...props} {...register('dueTime')} type="time" />}
              </Field>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Field label="Repeat">
                {(props) => (
                  <Select {...props} {...register('repeat')}>
                    <option value="none">Does not repeat</option>
                    <option value="daily">Daily</option>
                    <option value="weekly">Weekly</option>
                    <option value="monthly">Monthly</option>
                  </Select>
                )}
              </Field>
              {repeat !== 'none' && (
                <Field label={`Every how many ${UNITS[repeat]}`} error={errors.interval?.message}>
                  {(props) => (
                    <Input {...props} {...register('interval')} type="number" min={1} max={365} />
                  )}
                </Field>
              )}
            </div>

            {repeat !== 'none' && (
              <div className="flex flex-col gap-3 rounded-lg border border-line bg-raised/40 p-3">
                {repeat === 'weekly' && (
                  <fieldset>
                    <legend className="mb-1.5 text-xs font-medium text-muted">Repeat on</legend>
                    <div className="flex flex-wrap gap-1.5">
                      {[1, 2, 3, 4, 5, 6, 0].map((day) => {
                        const on = weekdays.includes(day);
                        return (
                          <button
                            key={day}
                            type="button"
                            aria-pressed={on}
                            aria-label={WEEKDAY_NAMES[day]}
                            onClick={() =>
                              setValue(
                                'weekdays',
                                on
                                  ? weekdays.filter((chosen) => chosen !== day)
                                  : [...weekdays, day],
                                { shouldDirty: true },
                              )
                            }
                            className={cn(
                              'h-8 w-11 rounded-lg border text-xs font-medium transition-colors',
                              on
                                ? 'border-accent bg-accent-soft text-accent-ink'
                                : 'border-line text-muted hover:bg-raised hover:text-ink',
                            )}
                          >
                            {WEEKDAY_SHORT[day]}
                          </button>
                        );
                      })}
                    </div>
                    <p className="mt-1.5 text-xs text-muted">
                      Leave all off to repeat on the due date’s day of the week.
                    </p>
                  </fieldset>
                )}
                <Field label="Stop repeating after (optional)" error={errors.until?.message}>
                  {(props) => <Input {...props} {...register('until')} type="date" />}
                </Field>
                <RepeatPreview
                  repeat={repeat}
                  interval={repeatEvery}
                  weekdays={weekdays}
                  until={repeatUntil}
                  dueDate={dueDate}
                />
              </div>
            )}

            <ReminderPicker control={control} setValue={setValue} existing={existingReminders} />

            <fieldset className="flex flex-col gap-2">
              <legend className="mb-1 text-xs font-medium text-muted">Subtasks</legend>
              {subtasks.fields.map((field, index) => (
                <div key={field.id} className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    aria-label={`Subtask ${index + 1} done`}
                    {...register(`subtasks.${index}.done`)}
                    className="size-4 accent-accent"
                  />
                  <Input
                    aria-label={`Subtask ${index + 1}`}
                    {...register(`subtasks.${index}.title`)}
                    onKeyDown={(event) => event.key === 'Enter' && event.preventDefault()}
                  />
                  <IconButton
                    label={`Remove subtask ${index + 1}`}
                    icon={X}
                    onClick={() => subtasks.remove(index)}
                  />
                </div>
              ))}
              <div className="flex gap-2">
                <Input
                  aria-label="New subtask"
                  placeholder="Add a subtask and press Enter"
                  value={draft}
                  maxLength={LIMITS.title}
                  onChange={(event) => setDraft(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key !== 'Enter' || event.ctrlKey) return;
                    event.preventDefault();
                    addSubtask();
                  }}
                />
                <Button onClick={addSubtask}>
                  <Plus size={14} aria-hidden />
                  Add
                </Button>
              </div>
            </fieldset>

            {task && <TaskHistory task={task} />}
          </div>

          <div className="flex items-center gap-2 border-t border-line px-5 py-3">
            {task && (
              <Button variant="danger" onClick={() => setPrompt('delete')}>
                Delete
              </Button>
            )}
            <span className="ml-auto text-xs text-faint">Ctrl Enter saves</span>
            <Button onClick={requestClose}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={isSubmitting}>
              {task ? 'Save changes' : 'Add task'}
            </Button>
          </div>
        </form>
      </Dialog>

      {managing && <CategoryManager onClose={() => setManaging(false)} />}
      {prompt === 'discard' && (
        <ConfirmDialog
          title="Discard your changes?"
          message="What you have entered has not been saved."
          confirmLabel="Discard"
          destructive
          onCancel={() => setPrompt(null)}
          onConfirm={close}
        />
      )}
      {prompt === 'delete' && task && (
        <ConfirmDialog
          title="Delete this task?"
          message="It leaves your lists. Its completion history is kept."
          confirmLabel="Delete task"
          destructive
          onCancel={() => setPrompt(null)}
          onConfirm={() => {
            setPrompt(null);
            void remove(task).then((removed) => removed && close());
          }}
        />
      )}
    </>
  );
}

export function TaskEditor() {
  const editor = useTaskView((state) => state.editor);
  const ready = useTasks((state) => state.status === 'ready');
  const task = useTasks((state) => state.tasks.find((item) => item.id === editor?.taskId) ?? null);
  if (!editor || !ready || (editor.taskId && !task)) return null;
  return <EditorForm key={editor.taskId ?? 'new'} task={task} preset={editor.preset} />;
}
