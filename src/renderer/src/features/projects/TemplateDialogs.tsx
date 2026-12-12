import { Copy, LayoutTemplate, Pencil, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { isDateKey, toDateKey } from '../../../../shared/dates';
import {
  PROJECT_LIMITS,
  type Project,
  type ProjectTemplate,
  type TemplateMilestone,
} from '../../../../shared/projects';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { Dialog } from '../../components/ui/Dialog';
import { Field, Input, Select, TextArea } from '../../components/ui/Field';
import { IconButton } from '../../components/ui/IconButton';
import { cn } from '../../lib/cn';
import { useProjects } from '../../stores/projects';

/** A short summary of what a template milestone brings, shown in the preview. */
function milestoneFacts(milestone: TemplateMilestone): string {
  const facts: string[] = [];
  if (milestone.offsetDays !== null) facts.push(`day ${milestone.offsetDays}`);
  if (milestone.checklist.length > 0) {
    facts.push(
      `${milestone.checklist.length} checklist item${milestone.checklist.length === 1 ? '' : 's'}`,
    );
  }
  if (milestone.dependsOn.length > 0) {
    facts.push(`after ${milestone.dependsOn.map((position) => position + 1).join(', ')}`);
  }
  return facts.length > 0 ? `· ${facts.join(' · ')}` : '';
}

/** Pick a template, name the project and choose when it starts. */
export function TemplatePicker({
  goalId,
  onClose,
  onCreated,
}: {
  goalId?: string | null;
  onClose: () => void;
  onCreated: (project: Project) => void;
}) {
  const templates = useProjects((state) => state.templates);
  const goals = useProjects((state) => state.goals);
  const create = useProjects((state) => state.createFromTemplate);
  const remove = useProjects((state) => state.deleteTemplate);
  const duplicate = useProjects((state) => state.duplicateTemplate);
  const [selectedId, setSelectedId] = useState(templates[0]?.id ?? '');
  const [title, setTitle] = useState('');
  const [goal, setGoal] = useState(goalId ?? '');
  const [startDate, setStartDate] = useState(toDateKey(new Date()));
  const [dated, setDated] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [doomed, setDoomed] = useState<ProjectTemplate | null>(null);
  const [editing, setEditing] = useState<ProjectTemplate | null>(null);
  const [busy, setBusy] = useState(false);

  const selected = templates.find((template) => template.id === selectedId);

  const copy = async (template: ProjectTemplate) => {
    const known = new Set(templates.map((item) => item.id));
    if (!(await duplicate(template))) return;
    // Select the new copy so it can be renamed or used straight away.
    const added = useProjects.getState().templates.find((item) => !known.has(item.id));
    if (added) setSelectedId(added.id);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const name = title.trim() || selected?.name || '';
    if (!selected) return setError('Choose a template.');
    if (!name) return setError('Enter a title.');
    if (name.length > PROJECT_LIMITS.title) return setError('Keep the title shorter.');
    if (dated && !isDateKey(startDate)) return setError('Enter a valid start date.');
    setError(null);
    setBusy(true);
    const project = await create({
      templateId: selected.id,
      title: name,
      goalId: goal || null,
      startDate: dated ? startDate : null,
    });
    setBusy(false);
    if (project) {
      onCreated(project);
      onClose();
    }
  };

  return (
    <>
      <Dialog label="New project from a template" onClose={onClose} className="max-w-2xl">
        <form noValidate onSubmit={(event) => void submit(event)} className="flex flex-col">
          <div className="border-b border-line px-5 py-3">
            <h2 className="font-display text-base font-semibold">New project from a template</h2>
            <p className="mt-0.5 text-xs text-muted">
              A template brings its milestones, checklists and dependencies. Nothing starts
              completed.
            </p>
          </div>
          <div className="grid gap-0 sm:grid-cols-[15rem_1fr]">
            <ul
              aria-label="Templates"
              className="flex max-h-80 flex-col gap-1 overflow-y-auto border-b border-line p-2 sm:border-r sm:border-b-0"
            >
              {templates.map((template) => (
                <li key={template.id} className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-pressed={template.id === selectedId}
                    onClick={() => setSelectedId(template.id)}
                    className={cn(
                      'flex min-w-0 flex-1 flex-col rounded-lg px-2.5 py-1.5 text-left text-[13px] transition-colors',
                      template.id === selectedId
                        ? 'bg-accent-soft text-accent-ink'
                        : 'hover:bg-raised',
                    )}
                  >
                    <span className="truncate font-medium">{template.name}</span>
                    <span className="text-xs opacity-75">
                      {template.milestones.length} milestones
                      {template.builtin ? '' : ' · yours'}
                    </span>
                  </button>
                  <IconButton
                    label={`Duplicate template ${template.name}`}
                    icon={Copy}
                    onClick={() => void copy(template)}
                  />
                  {!template.builtin && (
                    <>
                      <IconButton
                        label={`Edit template ${template.name}`}
                        icon={Pencil}
                        onClick={() => setEditing(template)}
                      />
                      <IconButton
                        label={`Remove template ${template.name}`}
                        icon={Trash2}
                        onClick={() => setDoomed(template)}
                      />
                    </>
                  )}
                </li>
              ))}
            </ul>

            <div className="flex flex-col gap-3 p-4">
              {selected && (
                <div>
                  <p className="flex items-center gap-2 text-sm font-medium">
                    {selected.name}
                    {selected.builtin && <Badge>Built in</Badge>}
                    {selected.weighted && <Badge tone="accent">Weighted</Badge>}
                  </p>
                  {selected.description && (
                    <p className="mt-0.5 text-xs text-muted">{selected.description}</p>
                  )}
                  <ol
                    aria-label="Milestones in this template"
                    className="mt-2 flex max-h-40 list-decimal flex-col gap-1 overflow-y-auto pl-5 text-xs text-muted"
                  >
                    {selected.milestones.map((milestone, index) => (
                      <li key={index}>
                        <span className="text-ink">{milestone.title}</span>
                        <span className="ml-1.5 text-faint">{milestoneFacts(milestone)}</span>
                      </li>
                    ))}
                  </ol>
                </div>
              )}
              <Field label="Project title">
                {(props) => (
                  <Input
                    {...props}
                    data-autofocus
                    value={title}
                    placeholder={selected?.name ?? ''}
                    maxLength={PROJECT_LIMITS.title}
                    onChange={(event) => setTitle(event.target.value)}
                  />
                )}
              </Field>
              <Field label="Goal">
                {(props) => (
                  <Select {...props} value={goal} onChange={(event) => setGoal(event.target.value)}>
                    <option value="">No goal</option>
                    {goals
                      .filter((item) => !item.archived)
                      .map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.title}
                        </option>
                      ))}
                  </Select>
                )}
              </Field>
              <div className="flex flex-col gap-1.5">
                <label className="flex items-center gap-2 text-[13px]">
                  <input
                    type="checkbox"
                    checked={dated}
                    onChange={(event) => setDated(event.target.checked)}
                    className="size-4 accent-accent"
                  />
                  Set deadlines from a start date
                </label>
                {dated && (
                  <Field label="Start date">
                    {(props) => (
                      <Input
                        {...props}
                        type="date"
                        value={startDate}
                        onChange={(event) => setStartDate(event.target.value)}
                      />
                    )}
                  </Field>
                )}
              </div>
              {error && (
                <p role="alert" className="text-xs text-danger">
                  {error}
                </p>
              )}
            </div>
          </div>
          <div className="flex items-center justify-end gap-2 border-t border-line px-5 py-3">
            <Button onClick={onClose}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={busy}>
              <LayoutTemplate size={14} aria-hidden />
              Create project
            </Button>
          </div>
        </form>
      </Dialog>
      {editing && <EditTemplateDialog template={editing} onClose={() => setEditing(null)} />}
      {doomed && (
        <ConfirmDialog
          title="Remove this template?"
          message={`“${doomed.name}” is removed. Projects made from it are not affected.`}
          confirmLabel="Remove template"
          destructive
          onCancel={() => setDoomed(null)}
          onConfirm={() => {
            const template = doomed;
            setDoomed(null);
            void remove(template).then(() => {
              if (selectedId === template.id) setSelectedId(templates[0]?.id ?? '');
            });
          }}
        />
      )}
    </>
  );
}

/** Save a project's milestones, checklists and dependencies as a reusable template. */
export function SaveTemplateDialog({
  project,
  onClose,
}: {
  project: Project;
  onClose: () => void;
}) {
  const save = useProjects((state) => state.saveTemplate);
  const [name, setName] = useState(project.title);
  const [description, setDescription] = useState(project.description);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return setError('Enter a name.');
    if (trimmed.length > PROJECT_LIMITS.templateName) return setError('Keep the name shorter.');
    setError(null);
    setBusy(true);
    const saved = await save(project.id, trimmed, description);
    setBusy(false);
    if (saved) onClose();
  };

  return (
    <Dialog label="Save as template" onClose={onClose}>
      <form noValidate onSubmit={(event) => void submit(event)} className="flex flex-col">
        <div className="border-b border-line px-5 py-3">
          <h2 className="font-display text-base font-semibold">Save as template</h2>
          <p className="mt-0.5 text-xs text-muted">
            Keeps the milestones, checklists, weights and dependencies. Deadlines are saved as days
            after the start date. Progress, notes and links are not copied.
          </p>
        </div>
        <div className="flex flex-col gap-3 px-5 py-4">
          <Field label="Template name" error={error ?? undefined}>
            {(props) => (
              <Input
                {...props}
                data-autofocus
                value={name}
                maxLength={PROJECT_LIMITS.templateName}
                onChange={(event) => setName(event.target.value)}
              />
            )}
          </Field>
          <Field label="Description">
            {(props) => (
              <TextArea
                {...props}
                rows={2}
                value={description}
                maxLength={PROJECT_LIMITS.description}
                onChange={(event) => setDescription(event.target.value)}
              />
            )}
          </Field>
        </div>
        <div className="flex items-center justify-end gap-2 border-t border-line px-5 py-3">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={busy}>
            Save template
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

/** Rename a template you saved, or change its description. */
export function EditTemplateDialog({
  template,
  onClose,
}: {
  template: ProjectTemplate;
  onClose: () => void;
}) {
  const update = useProjects((state) => state.updateTemplate);
  const [name, setName] = useState(template.name);
  const [description, setDescription] = useState(template.description);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return setError('Enter a name.');
    if (trimmed.length > PROJECT_LIMITS.templateName) return setError('Keep the name shorter.');
    setError(null);
    setBusy(true);
    const saved = await update(template.id, trimmed, description);
    setBusy(false);
    if (saved) onClose();
  };

  return (
    <Dialog label="Edit template" onClose={onClose}>
      <form noValidate onSubmit={(event) => void submit(event)} className="flex flex-col">
        <div className="border-b border-line px-5 py-3">
          <h2 className="font-display text-base font-semibold">Edit template</h2>
          <p className="mt-0.5 text-xs text-muted">
            Projects already made from it are not affected.
          </p>
        </div>
        <div className="flex flex-col gap-3 px-5 py-4">
          <Field label="Template name" error={error ?? undefined}>
            {(props) => (
              <Input
                {...props}
                data-autofocus
                value={name}
                maxLength={PROJECT_LIMITS.templateName}
                onChange={(event) => setName(event.target.value)}
              />
            )}
          </Field>
          <Field label="Description">
            {(props) => (
              <TextArea
                {...props}
                rows={2}
                value={description}
                maxLength={PROJECT_LIMITS.description}
                onChange={(event) => setDescription(event.target.value)}
              />
            )}
          </Field>
        </div>
        <div className="flex items-center justify-end gap-2 border-t border-line px-5 py-3">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={busy}>
            Save changes
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
