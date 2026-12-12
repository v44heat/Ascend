import { Archive, Flag, LayoutTemplate, Pencil, Plus, Target } from 'lucide-react';
import { useState } from 'react';
import { toDateKey } from '../../../../shared/dates';
import type { Goal, Project } from '../../../../shared/projects';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { IconButton } from '../../components/ui/IconButton';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { Skeleton } from '../../components/ui/Skeleton';
import { cn } from '../../lib/cn';
import { useNow } from '../../lib/useNow';
import { useProjects } from '../../stores/projects';
import { useProjectView } from '../../stores/projectView';
import { COLOR_VALUES, PRIORITY_LABELS, PRIORITY_TONES } from '../tasks/labels';
import { GoalDialog } from './GoalDialog';
import { dueText, goalStats, projectPhase, projectStats } from './model';
import { ProgressBar, ProgressRing } from './ProgressRing';
import { ProjectDetail } from './ProjectDetail';
import { ProjectDialog } from './ProjectDialog';
import { TemplatePicker } from './TemplateDialogs';

const DUE_TONES = { neutral: 'text-muted', warning: 'text-warning', danger: 'text-danger' };

function ProjectCard({ project, today }: { project: Project; today: string }) {
  const open = useProjectView((state) => state.open);
  const goals = useProjects((state) => state.goals);
  const stats = projectStats(project, today);
  const phase = projectPhase(project, goals);
  const due = dueText(project.dueDate, today, phase === 'completed');
  return (
    <button
      type="button"
      onClick={() => open(project.id)}
      aria-label={`Open project ${project.title}, ${Math.round(stats.progress)} percent complete`}
      className="flex min-w-0 flex-col gap-2.5 rounded-xl border border-line bg-surface p-4 text-left shadow-card transition-colors hover:border-line-strong hover:bg-raised/40"
    >
      <span className="flex items-start gap-2">
        <span className="min-w-0 flex-1 font-medium">{project.title}</span>
        <span className="font-display text-sm font-semibold tabular-nums">
          {Math.round(stats.progress)}%
        </span>
      </span>
      <ProgressBar value={stats.progress} label={`${project.title} progress`} />
      <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
        <Badge tone={PRIORITY_TONES[project.priority]}>{PRIORITY_LABELS[project.priority]}</Badge>
        {phase === 'completed' && <Badge tone="success">Complete</Badge>}
        {project.archived && <Badge>Archived</Badge>}
        <span className="tabular-nums">
          {stats.total === 0 ? 'No milestones' : `${stats.done} of ${stats.total} milestones`}
        </span>
        {due && <span className={cn('tabular-nums', DUE_TONES[due.tone])}>{due.text}</span>}
        {stats.overdue > 0 && <span className="text-danger">{stats.overdue} overdue</span>}
        {stats.blocked > 0 && <span>{stats.blocked} waiting</span>}
      </span>
      {stats.next && phase === 'active' && (
        <span className="flex items-center gap-1.5 truncate text-xs">
          <Flag size={12} aria-hidden className="shrink-0 text-accent-ink" />
          <span className="text-muted">Next:</span>
          <span className="truncate">{stats.next.title}</span>
        </span>
      )}
    </button>
  );
}

function GoalSection({
  goal,
  projects,
  today,
  onEdit,
  onAddProject,
}: {
  goal: Goal;
  projects: Project[];
  today: string;
  onEdit: () => void;
  onAddProject: () => void;
}) {
  const setGoalArchived = useProjects((state) => state.setGoalArchived);
  const stats = goalStats(projects, today);
  const target = dueText(goal.targetDate, today);
  return (
    <section
      aria-label={`Goal: ${goal.title}`}
      className="flex flex-col gap-3 rounded-2xl border border-line bg-canvas/40 p-4"
    >
      <header className="flex flex-wrap items-center gap-4">
        <ProgressRing
          value={stats.progress}
          size={64}
          stroke={6}
          label={`${goal.title} progress`}
        />
        <div className="min-w-0 flex-1">
          <h3 className="flex items-center gap-2 font-display text-base font-semibold">
            <span
              aria-hidden
              className="size-2.5 shrink-0 rounded-full"
              style={{ background: COLOR_VALUES[goal.color] }}
            />
            <span className="truncate">{goal.title}</span>
            {goal.archived && <Badge>Archived</Badge>}
          </h3>
          <p className="mt-0.5 text-xs text-muted">
            {stats.projects === 0
              ? 'No projects yet'
              : `${stats.completed} of ${stats.projects} projects complete`}
            {target && (
              <span className={cn('ml-3', DUE_TONES[target.tone])}>
                Target: {target.text.replace(/^Due /, '')}
              </span>
            )}
          </p>
          {goal.description && (
            <p className="mt-1 line-clamp-2 max-w-prose text-[13px] text-muted">
              {goal.description}
            </p>
          )}
        </div>
        <div className="flex items-center gap-1">
          <IconButton label={`Edit goal ${goal.title}`} icon={Pencil} onClick={onEdit} />
          <IconButton
            label={goal.archived ? `Restore goal ${goal.title}` : `Archive goal ${goal.title}`}
            icon={Archive}
            onClick={() => void setGoalArchived(goal, !goal.archived)}
          />
          {!goal.archived && (
            <Button onClick={onAddProject}>
              <Plus size={14} aria-hidden />
              Project
            </Button>
          )}
        </div>
      </header>
      {projects.length === 0 ? (
        <p className="rounded-lg border border-dashed border-line px-4 py-3 text-[13px] text-muted">
          Add a project to start measuring this goal.
        </p>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {projects.map((project) => (
            <ProjectCard key={project.id} project={project} today={today} />
          ))}
        </div>
      )}
    </section>
  );
}

type Dialog =
  | { kind: 'goal'; goal: Goal | null }
  | { kind: 'project'; goalId: string | null }
  | { kind: 'template'; goalId: string | null };

function ProjectsContent() {
  const now = useNow();
  const today = toDateKey(now);
  const { goals, projects } = useProjects();
  const { projectId, open, showArchived, setShowArchived, pending, setPending } = useProjectView();
  const [chosen, setChosen] = useState<Dialog | null>(null);
  // A quick action from another page asks for a dialog; it shows until dismissed.
  const requested: Dialog | null =
    pending === 'goal'
      ? { kind: 'goal', goal: null }
      : pending === 'project'
        ? { kind: 'project', goalId: null }
        : null;
  const dialog = chosen ?? requested;
  const setDialog = (next: Dialog | null) => {
    setChosen(next);
    if (!next) setPending(null);
  };

  const current = projectId ? projects.find((project) => project.id === projectId) : undefined;
  if (current) return <ProjectDetail project={current} />;

  const visibleGoals = goals.filter((goal) => goal.archived === showArchived);
  const isShown = (project: Project) =>
    showArchived
      ? projectPhase(project, goals) === 'archived'
      : projectPhase(project, goals) !== 'archived';
  const standalone = projects.filter((project) => !project.goalId && isShown(project));
  const archivedCount =
    goals.filter((goal) => goal.archived).length +
    projects.filter((project) => projectPhase(project, goals) === 'archived').length;
  const empty = goals.length === 0 && projects.length === 0;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-2">
        <SegmentedControl
          label="Show"
          value={showArchived ? 'archived' : 'active'}
          options={[
            { value: 'active', label: 'Active' },
            {
              value: 'archived',
              label: archivedCount ? `Archived (${archivedCount})` : 'Archived',
            },
          ]}
          onChange={(value) => setShowArchived(value === 'archived')}
        />
        <span className="flex-1" />
        <Button onClick={() => setDialog({ kind: 'template', goalId: null })}>
          <LayoutTemplate size={14} aria-hidden />
          From template
        </Button>
        <Button onClick={() => setDialog({ kind: 'goal', goal: null })}>
          <Target size={14} aria-hidden />
          New goal
        </Button>
        <Button variant="primary" onClick={() => setDialog({ kind: 'project', goalId: null })}>
          <Plus size={14} aria-hidden />
          New project
        </Button>
      </div>

      {empty ? (
        <div className="rounded-xl border border-line bg-surface py-12">
          <EmptyState
            icon={Target}
            title="Start with a goal or a project"
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Button
                  variant="primary"
                  onClick={() => setDialog({ kind: 'project', goalId: null })}
                >
                  New project
                </Button>
                <Button onClick={() => setDialog({ kind: 'goal', goal: null })}>New goal</Button>
                <Button onClick={() => setDialog({ kind: 'template', goalId: null })}>
                  Use a template
                </Button>
              </div>
            }
          >
            A goal is something you are working toward. A project is a piece of work with
            milestones. Progress rolls up from milestones to projects to goals.
          </EmptyState>
        </div>
      ) : visibleGoals.length === 0 && standalone.length === 0 ? (
        <div className="rounded-xl border border-line bg-surface py-10">
          <EmptyState icon={Archive} title={showArchived ? 'Nothing archived' : 'Nothing active'}>
            {showArchived
              ? 'Archived goals and projects appear here, and can be restored.'
              : 'Everything is archived. Switch to Archived to restore something, or add something new.'}
          </EmptyState>
        </div>
      ) : (
        <>
          {visibleGoals.map((goal) => (
            <GoalSection
              key={goal.id}
              goal={goal}
              projects={projects.filter((project) => project.goalId === goal.id)}
              today={today}
              onEdit={() => setDialog({ kind: 'goal', goal })}
              onAddProject={() => setDialog({ kind: 'project', goalId: goal.id })}
            />
          ))}
          {standalone.length > 0 && (
            <section aria-label="Projects without a goal" className="flex flex-col gap-3">
              <h3 className="font-display text-[15px] font-semibold">
                {visibleGoals.length > 0 ? 'Projects without a goal' : 'Projects'}
              </h3>
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {standalone.map((project) => (
                  <ProjectCard key={project.id} project={project} today={today} />
                ))}
              </div>
            </section>
          )}
        </>
      )}

      {dialog?.kind === 'goal' && <GoalDialog goal={dialog.goal} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'project' && (
        <ProjectDialog
          project={null}
          goalId={dialog.goalId}
          onClose={() => setDialog(null)}
          onSaved={(project) => open(project.id)}
        />
      )}
      {dialog?.kind === 'template' && (
        <TemplatePicker
          goalId={dialog.goalId}
          onClose={() => setDialog(null)}
          onCreated={(project) => open(project.id)}
        />
      )}
    </div>
  );
}

export function ProjectsPage() {
  const { status, error, load } = useProjects();
  if (status === 'ready') return <ProjectsContent />;
  if (status === 'loading') {
    return (
      <div aria-busy="true" aria-label="Loading projects" className="flex flex-col gap-3">
        <Skeleton className="h-9 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }
  return (
    <div role="alert" className="mx-auto max-w-sm py-16 text-center">
      <p className="font-display text-lg font-semibold">Projects could not be loaded</p>
      <p className="mt-2 text-muted">{error}</p>
      <Button variant="primary" className="mt-4" onClick={() => void load()}>
        Try again
      </Button>
    </div>
  );
}
