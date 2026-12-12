import { create } from 'zustand';
import type { IpcResult } from '../../../shared/ipc';
import type {
  Goal,
  GoalInput,
  Milestone,
  MilestoneInput,
  Project,
  ProjectInput,
  ProjectTemplate,
} from '../../../shared/projects';
import { errorMessage, unwrap } from '../lib/api';
import { useTasks } from './tasks';
import { useToasts } from './toasts';

interface ProjectState {
  status: 'loading' | 'ready' | 'error';
  error: string | null;
  goals: Goal[];
  projects: Project[];
  templates: ProjectTemplate[];
  load: () => Promise<void>;
  saveGoal: (id: string | null, input: GoalInput) => Promise<boolean>;
  setGoalArchived: (goal: Goal, archived: boolean) => Promise<boolean>;
  deleteGoal: (goal: Goal) => Promise<boolean>;
  saveProject: (id: string | null, input: ProjectInput) => Promise<Project | null>;
  setProjectArchived: (project: Project, archived: boolean) => Promise<boolean>;
  deleteProject: (project: Project) => Promise<boolean>;
  saveMilestone: (
    projectId: string,
    id: string | null,
    input: MilestoneInput,
    override?: boolean,
  ) => Promise<boolean>;
  setMilestoneDone: (milestone: Milestone, done: boolean, override?: boolean) => Promise<boolean>;
  deleteMilestone: (milestone: Milestone) => Promise<boolean>;
  moveMilestone: (project: Project, id: string, direction: -1 | 1) => Promise<boolean>;
  toggleChecklistItem: (itemId: string, done: boolean) => Promise<boolean>;
  saveTemplate: (projectId: string, name: string, description: string) => Promise<boolean>;
  updateTemplate: (id: string, name: string, description: string) => Promise<boolean>;
  duplicateTemplate: (template: ProjectTemplate) => Promise<boolean>;
  deleteTemplate: (template: ProjectTemplate) => Promise<boolean>;
  createFromTemplate: (request: {
    templateId: string;
    title: string;
    goalId: string | null;
    startDate: string | null;
  }) => Promise<Project | null>;
}

/**
 * A renderer-side copy of the goals, projects and milestones in SQLite. Every change goes to the
 * main process and the copy is then read back.
 */
export const useProjects = create<ProjectState>((set, get) => {
  let latestRead = 0;

  const read = async () => {
    const ticket = ++latestRead;
    const snapshot = await unwrap(window.ascend.projects.snapshot());
    if (ticket === latestRead) set({ ...snapshot, status: 'ready', error: null });
  };

  const push = useToasts.getState;

  const change = async <T>(request: () => Promise<IpcResult<T>>, failureTitle: string) => {
    let data: T;
    try {
      data = await unwrap(request());
    } catch (error) {
      push().push({ tone: 'error', title: failureTitle, detail: errorMessage(error) });
      await read().catch(() => {});
      return null;
    }
    try {
      await read();
    } catch (error) {
      set({ status: 'error', error: `Your change was saved. ${errorMessage(error)}` });
    }
    return { data };
  };

  return {
    status: 'loading',
    error: null,
    goals: [],
    projects: [],
    templates: [],

    load: async () => {
      if (get().status === 'error') set({ status: 'loading' });
      try {
        await read();
      } catch (error) {
        set({ status: 'error', error: errorMessage(error) });
      }
    },

    saveGoal: async (id, input) => {
      const result = await change(
        () => (id ? window.ascend.goals.update(id, input) : window.ascend.goals.create(input)),
        'Goal not saved',
      );
      if (result) push().push({ tone: 'success', title: id ? 'Goal saved' : 'Goal added' });
      return result !== null;
    },

    setGoalArchived: async (goal, archived) => {
      const result = await change(
        () => window.ascend.goals.setArchived(goal.id, archived),
        archived ? 'Goal not archived' : 'Goal not restored',
      );
      if (result) {
        push().push({
          tone: 'info',
          title: archived ? 'Goal archived' : 'Goal restored',
          detail: goal.title,
          ...(archived && {
            action: { label: 'Undo', run: () => void get().setGoalArchived(goal, false) },
          }),
        });
      }
      return result !== null;
    },

    deleteGoal: async (goal) => {
      const result = await change(() => window.ascend.goals.delete(goal.id), 'Goal not deleted');
      if (result) {
        push().push({
          tone: 'info',
          title: 'Goal deleted',
          detail: 'Its projects were kept.',
        });
      }
      return result !== null;
    },

    saveProject: async (id, input) => {
      const result = await change(
        () =>
          id ? window.ascend.projects.update(id, input) : window.ascend.projects.create(input),
        'Project not saved',
      );
      if (result) push().push({ tone: 'success', title: id ? 'Project saved' : 'Project added' });
      return result?.data ?? null;
    },

    setProjectArchived: async (project, archived) => {
      const result = await change(
        () => window.ascend.projects.setArchived(project.id, archived),
        archived ? 'Project not archived' : 'Project not restored',
      );
      if (result) {
        push().push({
          tone: 'info',
          title: archived ? 'Project archived' : 'Project restored',
          detail: project.title,
          ...(archived && {
            action: { label: 'Undo', run: () => void get().setProjectArchived(project, false) },
          }),
        });
      }
      return result !== null;
    },

    deleteProject: async (project) => {
      const result = await change(
        () => window.ascend.projects.delete(project.id),
        'Project not deleted',
      );
      if (result) {
        // Tasks that belonged to it are now unassigned.
        void useTasks.getState().load();
        push().push({
          tone: 'info',
          title: 'Project deleted',
          detail: 'Its tasks were kept.',
        });
      }
      return result !== null;
    },

    saveMilestone: async (projectId, id, input, override) =>
      (await change(
        () =>
          id
            ? window.ascend.milestones.update(id, input, override)
            : window.ascend.milestones.create(projectId, input),
        'Milestone not saved',
      )) !== null,

    setMilestoneDone: async (milestone, done, override) => {
      const result = await change(
        () => window.ascend.milestones.setDone(milestone.id, done, override),
        done ? 'Milestone not completed' : 'Milestone not reopened',
      );
      if (result && done) {
        push().push({
          tone: 'success',
          title: 'Milestone completed',
          detail: milestone.title,
          action: { label: 'Undo', run: () => void get().setMilestoneDone(milestone, false, true) },
        });
      }
      return result !== null;
    },

    deleteMilestone: async (milestone) => {
      const result = await change(
        () => window.ascend.milestones.delete(milestone.id),
        'Milestone not deleted',
      );
      if (result) {
        push().push({ tone: 'info', title: 'Milestone deleted', detail: milestone.title });
      }
      return result !== null;
    },

    moveMilestone: async (project, id, direction) => {
      const ids = project.milestones.map((milestone) => milestone.id);
      const from = ids.indexOf(id);
      const to = from + direction;
      if (from < 0 || to < 0 || to >= ids.length) return false;
      [ids[from], ids[to]] = [ids[to] as string, ids[from] as string];
      return (
        (await change(
          () => window.ascend.milestones.reorder(project.id, ids),
          'Milestones not reordered',
        )) !== null
      );
    },

    toggleChecklistItem: async (itemId, done) =>
      (await change(
        () => window.ascend.milestones.toggleChecklistItem(itemId, done),
        'Checklist not changed',
      )) !== null,

    saveTemplate: async (projectId, name, description) => {
      const result = await change(
        () => window.ascend.templates.saveProject(projectId, name, description),
        'Template not saved',
      );
      if (result) push().push({ tone: 'success', title: 'Template saved', detail: name });
      return result !== null;
    },

    updateTemplate: async (id, name, description) => {
      const result = await change(
        () => window.ascend.templates.update(id, name, description),
        'Template not saved',
      );
      if (result) push().push({ tone: 'success', title: 'Template saved', detail: name });
      return result !== null;
    },

    duplicateTemplate: async (template) => {
      const result = await change(
        () => window.ascend.templates.duplicate(template.id),
        'Template not duplicated',
      );
      if (result) {
        push().push({
          tone: 'success',
          title: 'Template duplicated',
          detail: 'The copy is yours to rename.',
        });
      }
      return result !== null;
    },

    deleteTemplate: async (template) =>
      (await change(() => window.ascend.templates.delete(template.id), 'Template not removed')) !==
      null,

    createFromTemplate: async (request) => {
      const result = await change(
        () => window.ascend.templates.createProject(request),
        'Project not created',
      );
      if (result) push().push({ tone: 'success', title: 'Project created', detail: request.title });
      return result?.data ?? null;
    },
  };
});
