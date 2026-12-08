/**
 * Progress and dependency rules for goals, projects and milestones. Everything here is pure, so the
 * main process and the interface calculate the same numbers.
 */

export interface MilestoneFacts {
  id: string;
  done: boolean;
  /** Importance from 1 to 10. Only counted when the project is weighted. */
  weight: number;
}

const roundTenth = (value: number) => Math.round(value * 10) / 10;

/**
 * Percentage of a project that is finished, from 0 to 100.
 *
 * By default each milestone counts the same: completed milestones divided by all milestones.
 * A weighted project counts each milestone by its weight instead. A project with no milestones
 * has no progress yet, so it is 0 rather than 100.
 */
export function projectProgress(milestones: readonly MilestoneFacts[], weighted: boolean): number {
  if (milestones.length === 0) return 0;
  const weightOf = (milestone: MilestoneFacts) => (weighted ? milestone.weight : 1);
  const total = milestones.reduce((sum, milestone) => sum + weightOf(milestone), 0);
  if (total <= 0) return 0;
  const done = milestones.reduce(
    (sum, milestone) => sum + (milestone.done ? weightOf(milestone) : 0),
    0,
  );
  return roundTenth((done / total) * 100);
}

/** A goal's progress is the average of its projects' progress. No projects means no progress. */
export function goalProgress(projectProgresses: readonly number[]): number {
  if (projectProgresses.length === 0) return 0;
  const sum = projectProgresses.reduce((total, value) => total + value, 0);
  return roundTenth(sum / projectProgresses.length);
}

export function checklistProgress(items: readonly { done: boolean }[]) {
  const done = items.filter((item) => item.done).length;
  return {
    done,
    total: items.length,
    percent: items.length ? roundTenth((done / items.length) * 100) : 0,
  };
}

/** `edges` maps a milestone to the milestones it depends on. */
export type DependencyMap = ReadonlyMap<string, readonly string[]>;

/** Whether making `milestoneId` depend on `prerequisiteId` would create a loop. */
export function wouldCreateCycle(
  edges: DependencyMap,
  milestoneId: string,
  prerequisiteId: string,
): boolean {
  if (milestoneId === prerequisiteId) return true;
  // A loop appears if the prerequisite already depends, directly or not, on the milestone.
  const seen = new Set<string>();
  const stack = [prerequisiteId];
  while (stack.length > 0) {
    const current = stack.pop() as string;
    if (current === milestoneId) return true;
    if (seen.has(current)) continue;
    seen.add(current);
    stack.push(...(edges.get(current) ?? []));
  }
  return false;
}

/** Checks a complete set of dependencies for loops. */
export function hasCycle(edges: DependencyMap): boolean {
  const state = new Map<string, 'visiting' | 'done'>();
  const visit = (id: string): boolean => {
    const current = state.get(id);
    if (current === 'done') return false;
    if (current === 'visiting') return true;
    state.set(id, 'visiting');
    for (const next of edges.get(id) ?? []) if (visit(next)) return true;
    state.set(id, 'done');
    return false;
  };
  return [...edges.keys()].some(visit);
}

/** The prerequisites of a milestone that are not finished yet. */
export function unmetPrerequisites(
  milestoneId: string,
  edges: DependencyMap,
  doneIds: ReadonlySet<string>,
): string[] {
  return (edges.get(milestoneId) ?? []).filter((id) => !doneIds.has(id));
}

/** The finished milestones that were completed while relying on `milestoneId`. */
export function completedDependents(
  milestoneId: string,
  edges: DependencyMap,
  doneIds: ReadonlySet<string>,
): string[] {
  return [...edges.entries()]
    .filter(([id, prerequisites]) => doneIds.has(id) && prerequisites.includes(milestoneId))
    .map(([id]) => id);
}

export type MilestoneState = 'done' | 'blocked' | 'overdue' | 'ready';

export function milestoneState(
  milestone: { id: string; done: boolean; dueDate: string | null },
  edges: DependencyMap,
  doneIds: ReadonlySet<string>,
  today: string,
): MilestoneState {
  if (milestone.done) return 'done';
  if (unmetPrerequisites(milestone.id, edges, doneIds).length > 0) return 'blocked';
  if (milestone.dueDate && milestone.dueDate < today) return 'overdue';
  return 'ready';
}
