import { useMemo } from 'react';
import type { PlanInput, PlanMilestone } from '../../../../shared/planning';
import { useBlocks } from '../../stores/blocks';
import { useHabits } from '../../stores/habits';
import { useProjects } from '../../stores/projects';
import { useTasks } from '../../stores/tasks';

/** Everything the plan is worked out from, taken from the stores. */
export function usePlanInput(): PlanInput {
  const tasks = useTasks((state) => state.tasks);
  const blocks = useBlocks((state) => state.blocks);
  const habits = useHabits((state) => state.habits);
  const logs = useHabits((state) => state.logs);
  const projects = useProjects((state) => state.projects);
  return useMemo(() => {
    const milestones: PlanMilestone[] = projects
      .filter((project) => !project.archived)
      .flatMap((project) =>
        project.milestones.flatMap((milestone) =>
          milestone.dueDate
            ? [
                {
                  id: milestone.id,
                  projectId: project.id,
                  title: milestone.title,
                  dueDate: milestone.dueDate,
                  done: milestone.completedAt !== null,
                },
              ]
            : [],
        ),
      );
    return { tasks, blocks, habits, logs, milestones };
  }, [tasks, blocks, habits, logs, projects]);
}
