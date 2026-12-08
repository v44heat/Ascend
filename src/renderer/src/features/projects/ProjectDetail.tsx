import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  Flag,
  LayoutTemplate,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { toDateKey } from '../../../../shared/dates';
import { completedDependents, unmetPrerequisites } from '../../../../shared/progress';
import type { Milestone, Project, ProjectHistoryEntry } from '../../../../shared/projects';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { EmptyState } from '../../components/ui/EmptyState';
import { IconButton } from '../../components/ui/IconButton';
import { errorMessage, unwrap } from '../../lib/api';
import { cn } from '../../lib/cn';
import { useNow } from '../../lib/useNow';
import { useProjects } from '../../stores/projects';
import { useProjectView } from '../../stores/projectView';
import { useTasks } from '../../stores/tasks';
import { useTaskView } from '../../stores/taskView';
import { PRIORITY_LABELS, PRIORITY_TONES, COLOR_VALUES, formatTimestamp } from '../tasks/labels';
import { LinkList } from './Links';
import { MilestoneEditor } from './MilestoneEditor';
import { MilestoneItem } from './MilestoneItem';
import { doneIdsOf, edgesOf, formatDay, projectStats, dueText } from './model';
import { ProjectDialog } from './ProjectDialog';
import { ProgressRing } from './ProgressRing';
import { SaveTemplateDialog } from './TemplateDialogs';

const HISTORY_LABELS: Record<ProjectHistoryEntry['action'], string> = {
  created: 'Created',
  updated: 'Edited',
  archived: 'Archived',
  restored: 'Restored',
  milestone_added: 'Milestone added',
  milestone_updated: 'Milestone edited',
  milestone_completed: 'Milestone completed',
  milestone_reopened: 'Milestone reopened',
  milestone_removed: 'Milestone removed',
  dependency_overridden: 'Dependency overridden',
};

function Stat({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return (
    <div className="min-w-0 rounded-lg border border-line bg-canvas px-3 py-2">
      <p className="text-xs text-muted">{label}</p>
      <p className="mt-0.5 font-display text-lg leading-tight font-semibold tabular-nums">
        {value}
      </p>
      {detail && <p className="mt-0.5 truncate text-xs text-muted">{detail}</p>}
    </div>
  );
}

function History({ project }: { project: Project }) {
  const [entries, setEntries] = useState<ProjectHistoryEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    let current = true;
    unwrap(window.ascend.projects.history(project.id))
      .then((result) => current && (setEntries(result), setError(null)))
      .catch((failure: unknown) => current && setError(errorMessage(failure)));
    return () => {
      current = false;
    };
  }, [open, project.id, project.updatedAt]);

  return (
    <details
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
      className="rounded-xl border border-line bg-surface shadow-card"
    >
      <summary className="cursor-pointer px-5 py-3 font-display text-[15px] font-semibold">
        History
      </summary>
      <div className="px-5 pb-4">
        {error && <p className="text-[13px] text-danger">{error}</p>}
        {!error && entries === null && <p className="text-[13px] text-muted">Loading…</p>}
        {entries && entries.length === 0 && (
          <p className="text-[13px] text-muted">Nothing has happened yet.</p>
        )}
        {entries && entries.length > 0 && (
          <ol className="flex max-h-72 flex-col gap-1.5 overflow-y-auto text-[13px]">
            {entries.map((entry) => (
              <li key={entry.id} className="flex items-baseline gap-3">
                <span className="w-32 shrink-0 text-xs text-muted tabular-nums">
                  {formatTimestamp(entry.occurredAt)}
                </span>
                <span className="font-medium">{HISTORY_LABELS[entry.action]}</span>
                <span className="min-w-0 truncate text-muted">{entry.title}</span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </details>
  );
}

type Prompt =
  | { kind: 'delete-project' }
  | { kind: 'delete-milestone'; milestone: Milestone }
  | { kind: 'override'; milestone: Milestone; done: boolean; reason: string };

/** A project walked through from first milestone to last. */
export function ProjectDetail({ project }: { project: Project }) {
  const now = useNow();
  const today = toDateKey(now);
  const goals = useProjects((state) => state.goals);
  const setDone = useProjects((state) => state.setMilestoneDone);
  const deleteMilestone = useProjects((state) => state.deleteMilestone);
  const deleteProject = useProjects((state) => state.deleteProject);
  const setArchived = useProjects((state) => state.setProjectArchived);
  const { close, milestoneId } = useProjectView();
  const tasks = useTasks((state) => state.tasks);
  const openEditor = useTaskView((state) => state.openEditor);

  const [editingProject, setEditingProject] = useState(false);
  const [editing, setEditing] = useState<{ milestone: Milestone | null } | null>(null);
  const [prompt, setPrompt] = useState<Prompt | null>(null);
  const [savingTemplate, setSavingTemplate] = useState(false);

  const stats = useMemo(() => projectStats(project, today), [project, today]);
  const goal = goals.find((item) => item.id === project.goalId);
  const linked = tasks.filter((task) => task.projectId === project.id);
  const linkedDone = linked.filter((task) => task.status === 'completed').length;
  const due = dueText(project.dueDate, today, stats.total > 0 && stats.done === stats.total);

  const requestDone = (milestone: Milestone, done: boolean) => {
    const edges = edgesOf(project);
    const finished = doneIdsOf(project);
    const name = (id: string) => `“${project.milestones.find((m) => m.id === id)?.title ?? '…'}”`;
    if (done) {
      const unmet = unmetPrerequisites(milestone.id, edges, finished);
      if (unmet.length > 0) {
        setPrompt({
          kind: 'override',
          milestone,
          done,
          reason: `“${milestone.title}” is waiting for ${unmet.map(name).join(', ')}. Complete it anyway? The override is recorded in the project history.`,
        });
        return;
      }
    } else {
      const dependents = completedDependents(milestone.id, edges, finished);
      if (dependents.length > 0) {
        setPrompt({
          kind: 'override',
          milestone,
          done,
          reason: `${dependents.map(name).join(', ')} ${dependents.length === 1 ? 'was' : 'were'} completed after “${milestone.title}”. Reopen it anyway? The override is recorded in the project history.`,
        });
        return;
      }
    }
    void setDone(milestone, done);
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="ghost" onClick={close}>
          <ArrowLeft size={14} aria-hidden />
          Goals &amp; Projects
        </Button>
        <span className="flex-1" />
        <IconButton
          label="Save as template"
          icon={LayoutTemplate}
          onClick={() => setSavingTemplate(true)}
        />
        <IconButton
          label={project.archived ? 'Restore project' : 'Archive project'}
          icon={project.archived ? ArchiveRestore : Archive}
          onClick={() => void setArchived(project, !project.archived)}
        />
        <IconButton
          label="Delete project"
          icon={Trash2}
          onClick={() => setPrompt({ kind: 'delete-project' })}
        />
        <Button onClick={() => setEditingProject(true)}>
          <Pencil size={14} aria-hidden />
          Edit project
        </Button>
        <Button variant="primary" onClick={() => setEditing({ milestone: null })}>
          <Plus size={14} aria-hidden />
          Add milestone
        </Button>
      </div>

      <section
        aria-label="Project summary"
        className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-5 shadow-card sm:flex-row"
      >
        <ProgressRing value={stats.progress} size={112} stroke={9} label="Project progress" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-xl font-semibold">{project.title}</h2>
            <Badge tone={PRIORITY_TONES[project.priority]}>
              {PRIORITY_LABELS[project.priority]}
            </Badge>
            {project.weighted && <Badge tone="accent">Weighted</Badge>}
            {project.archived && <Badge>Archived</Badge>}
          </div>
          {goal && (
            <p className="mt-1 flex items-center gap-1.5 text-[13px] text-muted">
              <span
                aria-hidden
                className="size-2 rounded-full"
                style={{ background: COLOR_VALUES[goal.color] }}
              />
              Goal: {goal.title}
            </p>
          )}
          {project.description && (
            <p className="mt-2 max-w-prose text-[13px] whitespace-pre-wrap">
              {project.description}
            </p>
          )}
          <div className="mt-3 grid grid-cols-2 gap-2 lg:grid-cols-4">
            <Stat
              label="Milestones"
              value={`${stats.done} of ${stats.total}`}
              detail={stats.total === 0 ? 'None yet' : `${Math.round(stats.progress)}% complete`}
            />
            <Stat
              label="Actions"
              value={
                stats.checklistTotal === 0
                  ? '—'
                  : `${stats.checklistDone} of ${stats.checklistTotal}`
              }
              detail={stats.checklistTotal === 0 ? 'No checklists' : 'checked off'}
            />
            <Stat
              label="Deadline"
              value={project.dueDate ? formatDay(project.dueDate) : 'None'}
              detail={due?.text}
            />
            <Stat
              label="Needs attention"
              value={String(stats.overdue + stats.blocked)}
              detail={`${stats.overdue} overdue · ${stats.blocked} waiting`}
            />
          </div>
          {project.startDate && (
            <p className="mt-2 text-xs text-muted">Started {formatDay(project.startDate)}</p>
          )}
        </div>
      </section>

      <section aria-label="Milestones" className="flex flex-col gap-3">
        <h3 className="font-display text-[15px] font-semibold">Milestones</h3>
        {project.milestones.length === 0 ? (
          <div className="rounded-xl border border-line bg-surface py-10">
            <EmptyState
              icon={Flag}
              title="Add the first milestone"
              action={
                <Button variant="primary" onClick={() => setEditing({ milestone: null })}>
                  Add a milestone
                </Button>
              }
            >
              Break the project into stages. Give each one a deadline, a checklist, and the
              milestones that must be finished first.
            </EmptyState>
          </div>
        ) : (
          <ol className="flex flex-col">
            {project.milestones.map((milestone, index) => (
              <MilestoneItem
                key={milestone.id}
                project={project}
                milestone={milestone}
                state={stats.states.get(milestone.id) ?? 'ready'}
                index={index}
                last={index === project.milestones.length - 1}
                today={today}
                highlighted={milestone.id === milestoneId}
                onEdit={() => setEditing({ milestone })}
                onSetDone={(done) => requestDone(milestone, done)}
                onDelete={() => setPrompt({ kind: 'delete-milestone', milestone })}
              />
            ))}
          </ol>
        )}
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card
          title="Tasks"
          description={
            linked.length === 0
              ? 'Tasks linked to this project'
              : `${linkedDone} of ${linked.length} done`
          }
          aside={
            <Button onClick={() => openEditor(null, { projectId: project.id })}>
              <Plus size={14} aria-hidden />
              Add task
            </Button>
          }
        >
          {linked.length === 0 ? (
            <p className="text-[13px] text-muted">
              Choose this project when you add a task and it appears here.
            </p>
          ) : (
            <ul className="flex flex-col gap-0.5">
              {linked.slice(0, 12).map((task) => (
                <li key={task.id}>
                  <button
                    type="button"
                    onClick={() => openEditor(task.id)}
                    className="flex w-full min-w-0 items-center gap-2 rounded-lg px-2 py-1 text-left text-[13px] hover:bg-raised"
                  >
                    <span
                      aria-hidden
                      className={cn(
                        'size-2 shrink-0 rounded-full',
                        task.status === 'completed' ? 'bg-success' : 'bg-line-strong',
                      )}
                    />
                    <span
                      className={cn(
                        'min-w-0 flex-1 truncate',
                        task.status === 'completed' && 'text-muted line-through',
                      )}
                    >
                      {task.title}
                    </span>
                    {task.dueDate && (
                      <span className="shrink-0 text-xs text-muted tabular-nums">
                        {formatDay(task.dueDate)}
                      </span>
                    )}
                  </button>
                </li>
              ))}
              {linked.length > 12 && (
                <li className="px-2 pt-1 text-xs text-muted">and {linked.length - 12} more</li>
              )}
            </ul>
          )}
        </Card>

        <Card title="Notes and links">
          {project.notes ? (
            <p className="text-[13px] whitespace-pre-wrap">{project.notes}</p>
          ) : (
            <p className="text-[13px] text-muted">No notes yet.</p>
          )}
          {project.links.length > 0 && (
            <div className="mt-3 border-t border-line pt-2">
              <LinkList links={project.links} />
            </div>
          )}
        </Card>
      </div>

      <History project={project} />

      {editingProject && (
        <ProjectDialog project={project} onClose={() => setEditingProject(false)} />
      )}
      {editing && (
        <MilestoneEditor
          project={project}
          milestone={editing.milestone}
          onClose={() => setEditing(null)}
        />
      )}
      {savingTemplate && (
        <SaveTemplateDialog project={project} onClose={() => setSavingTemplate(false)} />
      )}

      {prompt?.kind === 'delete-project' && (
        <ConfirmDialog
          title="Delete this project?"
          message="The project, its milestones and its history are removed. Tasks linked to it are kept."
          confirmLabel="Delete project"
          destructive
          onCancel={() => setPrompt(null)}
          onConfirm={() => {
            setPrompt(null);
            void deleteProject(project).then((removed) => removed && close());
          }}
        />
      )}
      {prompt?.kind === 'delete-milestone' && (
        <ConfirmDialog
          title="Delete this milestone?"
          message={`“${prompt.milestone.title}” and its checklist are removed. Milestones that waited for it are freed.`}
          confirmLabel="Delete milestone"
          destructive
          onCancel={() => setPrompt(null)}
          onConfirm={() => {
            const { milestone } = prompt;
            setPrompt(null);
            void deleteMilestone(milestone);
          }}
        />
      )}
      {prompt?.kind === 'override' && (
        <ConfirmDialog
          title={prompt.done ? 'Complete anyway?' : 'Reopen anyway?'}
          message={prompt.reason}
          confirmLabel={prompt.done ? 'Complete anyway' : 'Reopen anyway'}
          onCancel={() => setPrompt(null)}
          onConfirm={() => {
            const { milestone, done } = prompt;
            setPrompt(null);
            void setDone(milestone, done, true);
          }}
        />
      )}
    </div>
  );
}
