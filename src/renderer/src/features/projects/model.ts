import { dateFromKey, daysBetween } from '../../../../shared/dates';
import {
  checklistProgress,
  goalProgress,
  milestoneState,
  projectProgress,
  type DependencyMap,
  type MilestoneState,
} from '../../../../shared/progress';
import type { Goal, Milestone, Project } from '../../../../shared/projects';

export const isDone = (milestone: Milestone) => milestone.completedAt !== null;

export const edgesOf = (project: Project): Map<string, string[]> =>
  new Map(project.milestones.map((milestone) => [milestone.id, milestone.dependsOn]));

export const doneIdsOf = (project: Project): Set<string> =>
  new Set(project.milestones.filter(isDone).map((milestone) => milestone.id));

export interface ProjectStats {
  progress: number;
  done: number;
  total: number;
  overdue: number;
  blocked: number;
  checklistDone: number;
  checklistTotal: number;
  /** The first open milestone that is not blocked, by position. */
  next: Milestone | null;
  states: Map<string, MilestoneState>;
}

export function projectStats(project: Project, today: string): ProjectStats {
  const edges: DependencyMap = edgesOf(project);
  const doneIds = doneIdsOf(project);
  const states = new Map(
    project.milestones.map((milestone) => [
      milestone.id,
      milestoneState(
        { id: milestone.id, done: isDone(milestone), dueDate: milestone.dueDate },
        edges,
        doneIds,
        today,
      ),
    ]),
  );
  const checklist = checklistProgress(
    project.milestones.flatMap((milestone) => milestone.checklist),
  );
  const values = [...states.values()];
  return {
    progress: projectProgress(
      project.milestones.map((milestone) => ({
        id: milestone.id,
        done: isDone(milestone),
        weight: milestone.weight,
      })),
      project.weighted,
    ),
    done: doneIds.size,
    total: project.milestones.length,
    overdue: values.filter((state) => state === 'overdue').length,
    blocked: values.filter((state) => state === 'blocked').length,
    checklistDone: checklist.done,
    checklistTotal: checklist.total,
    next:
      project.milestones.find((milestone) => {
        const state = states.get(milestone.id);
        return state === 'ready' || state === 'overdue';
      }) ?? null,
    states,
  };
}

export type ProjectPhase = 'active' | 'completed' | 'archived';

/** Completed means every milestone is done. A project without milestones is still being shaped. */
export function projectPhase(project: Project, goals: readonly Goal[]): ProjectPhase {
  const goal = goals.find((item) => item.id === project.goalId);
  if (project.archived || goal?.archived) return 'archived';
  const total = project.milestones.length;
  return total > 0 && project.milestones.every(isDone) ? 'completed' : 'active';
}

export function goalStats(projects: readonly Project[], today: string) {
  const live = projects.filter((project) => !project.archived);
  return {
    progress: goalProgress(live.map((project) => projectStats(project, today).progress)),
    projects: live.length,
    completed: live.filter(
      (project) => project.milestones.length > 0 && project.milestones.every(isDone),
    ).length,
  };
}

/** A day in words, for example "6 Dec 2026". */
export const formatDay = (key: string) =>
  dateFromKey(key).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

export function dueText(dueDate: string | null, today: string, done = false) {
  if (!dueDate) return null;
  if (done) return { text: `Due ${formatDay(dueDate)}`, tone: 'neutral' as const };
  const days = daysBetween(today, dueDate);
  if (days < 0) {
    return {
      text: `${-days} ${-days === 1 ? 'day' : 'days'} overdue`,
      tone: 'danger' as const,
    };
  }
  if (days === 0) return { text: 'Due today', tone: 'warning' as const };
  if (days === 1) return { text: 'Due tomorrow', tone: 'warning' as const };
  if (days <= 7) return { text: `Due in ${days} days`, tone: 'warning' as const };
  return { text: `Due ${formatDay(dueDate)}`, tone: 'neutral' as const };
}

export const STATE_LABELS: Record<MilestoneState, string> = {
  done: 'Done',
  blocked: 'Waiting',
  overdue: 'Overdue',
  ready: 'Ready',
};
