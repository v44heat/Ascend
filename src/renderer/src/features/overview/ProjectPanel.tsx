import { ArrowRight, Target } from 'lucide-react';
import { toDateKey } from '../../../../shared/dates';
import { goalProgress } from '../../../../shared/progress';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { cn } from '../../lib/cn';
import { useNavigation } from '../../stores/navigation';
import { useProjects } from '../../stores/projects';
import { useProjectView } from '../../stores/projectView';
import { dueText, projectPhase, projectStats } from '../projects/model';
import { ProgressBar, ProgressRing } from '../projects/ProgressRing';

const DUE_TONES = { neutral: 'text-muted', warning: 'text-warning', danger: 'text-danger' };
const SHOWN = 4;

/** Active goals and projects, with their progress. */
export function ProjectPanel({ now, className }: { now: Date; className?: string }) {
  const { status, goals, projects } = useProjects();
  const navigate = useNavigation((state) => state.navigate);
  const open = useProjectView((state) => state.open);
  const today = toDateKey(now);

  const activeGoals = goals.filter((goal) => !goal.archived);
  const active = projects
    .filter((project) => projectPhase(project, goals) === 'active')
    .map((project) => ({ project, stats: projectStats(project, today) }))
    // The ones that need attention first, then the ones closest to the end.
    .sort(
      (a, b) =>
        b.stats.overdue - a.stats.overdue ||
        (a.project.dueDate ?? '9999').localeCompare(b.project.dueDate ?? '9999') ||
        b.stats.progress - a.stats.progress,
    );
  const overall = goalProgress(active.map((item) => item.stats.progress));

  const body = () => {
    if (status === 'loading') return <p className="text-[13px] text-muted">Loading…</p>;
    if (status === 'error') {
      return <p className="text-[13px] text-danger">Goals and projects could not be loaded.</p>;
    }
    if (active.length === 0 && activeGoals.length === 0) {
      return (
        <EmptyState
          icon={Target}
          title="No projects yet"
          action={
            <Button onClick={() => navigate('projects')}>
              Open Goals &amp; Projects
              <ArrowRight size={14} aria-hidden />
            </Button>
          }
        >
          Break a large objective into milestones and watch the progress add up.
        </EmptyState>
      );
    }
    return (
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-4">
          <ProgressRing value={overall} size={72} stroke={7} label="Overall project progress" />
          <dl className="grid flex-1 grid-cols-2 gap-x-4 text-[13px]">
            <div>
              <dt className="text-xs text-muted">Active goals</dt>
              <dd className="font-display text-lg font-semibold tabular-nums">
                {activeGoals.length}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Active projects</dt>
              <dd className="font-display text-lg font-semibold tabular-nums">{active.length}</dd>
            </div>
          </dl>
        </div>
        {active.length === 0 ? (
          <p className="text-[13px] text-muted">Every project is complete or archived.</p>
        ) : (
          <ul className="flex flex-col gap-1">
            {active.slice(0, SHOWN).map(({ project, stats }) => {
              const due = dueText(project.dueDate, today);
              return (
                <li key={project.id}>
                  <button
                    type="button"
                    onClick={() => {
                      open(project.id);
                      navigate('projects');
                    }}
                    aria-label={`Open project ${project.title}, ${Math.round(stats.progress)} percent complete`}
                    className="flex w-full min-w-0 flex-col gap-1.5 rounded-lg px-2 py-1.5 text-left hover:bg-raised"
                  >
                    <span className="flex items-baseline gap-2 text-[13px]">
                      <span className="min-w-0 flex-1 truncate font-medium">{project.title}</span>
                      {stats.overdue > 0 && (
                        <span className="shrink-0 text-xs text-danger">
                          {stats.overdue} overdue
                        </span>
                      )}
                      {due && (
                        <span className={cn('shrink-0 text-xs tabular-nums', DUE_TONES[due.tone])}>
                          {due.text}
                        </span>
                      )}
                      <span className="shrink-0 text-xs tabular-nums text-muted">
                        {Math.round(stats.progress)}%
                      </span>
                    </span>
                    <ProgressBar value={stats.progress} label={`${project.title} progress`} />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {active.length > SHOWN && (
          <Button variant="ghost" className="self-start" onClick={() => navigate('projects')}>
            All {active.length} projects
            <ArrowRight size={14} aria-hidden />
          </Button>
        )}
      </div>
    );
  };

  return (
    <Card title="Goals and projects" className={className}>
      {body()}
    </Card>
  );
}
