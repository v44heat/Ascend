import { randomUUID } from 'node:crypto';
import { addDays, daysBetween } from '../../shared/dates';
import {
  completedDependents,
  hasCycle,
  unmetPrerequisites,
  wouldCreateCycle,
  type DependencyMap,
} from '../../shared/progress';
import {
  PROJECT_LIMITS,
  templateStructureSchema,
  type Goal,
  type GoalInput,
  type Link,
  type LinkInput,
  type MilestoneInput,
  type Project,
  type ProjectAction,
  type ProjectHistoryEntry,
  type ProjectInput,
  type ProjectsSnapshot,
  type ProjectTemplate,
  type TemplateStructure,
} from '../../shared/projects';
import { BUILTIN_TEMPLATES } from '../../shared/templates';
import type { Db } from '../db/database';
import { AppError } from '../errors';
import {
  ProjectRepository,
  type MilestoneCore,
  type ProjectCore,
} from '../repositories/project-repository';

const MAX_PROJECTS = 500;

interface TemplateRequest {
  templateId: string;
  title: string;
  goalId: string | null;
  startDate: string | null;
}

export class ProjectService {
  private readonly repository: ProjectRepository;

  constructor(
    private readonly db: Db,
    private readonly now: () => Date = () => new Date(),
  ) {
    this.repository = new ProjectRepository(db);
  }

  // -- Reading -------------------------------------------------------------------------------

  snapshot(): ProjectsSnapshot {
    const checklists = this.repository.checklists();
    const dependencies = this.repository.dependencies();
    const links = this.repository.links();
    const milestones = Map.groupBy(this.repository.listMilestones(), (m) => m.projectId);
    return {
      goals: this.repository.listGoals(),
      projects: this.repository.listProjects().map((project) => ({
        ...project,
        links: links.get(`project:${project.id}`) ?? [],
        milestones: (milestones.get(project.id) ?? []).map((milestone) => ({
          ...milestone,
          checklist: checklists.get(milestone.id) ?? [],
          dependsOn: dependencies.get(milestone.id) ?? [],
          links: links.get(milestone.id) ?? [],
        })),
      })),
      templates: this.templates(),
    };
  }

  history(projectId: string): ProjectHistoryEntry[] {
    return this.repository.history(projectId);
  }

  /** A saved link, so the main process can open exactly what was stored and nothing else. */
  findLink(id: string): Link | undefined {
    return this.repository.findLink(id);
  }

  // -- Goals ---------------------------------------------------------------------------------

  createGoal(input: GoalInput): Goal {
    return this.transaction(() => {
      const id = randomUUID();
      const at = this.timestamp();
      this.repository.insertGoal(id, input, at);
      this.repository.record('goal', id, null, input.title, 'created', at);
      return this.requireGoal(id);
    });
  }

  updateGoal(id: string, input: GoalInput): Goal {
    return this.transaction(() => {
      this.requireGoal(id);
      const at = this.timestamp();
      this.repository.updateGoal(id, input, at);
      this.repository.record('goal', id, null, input.title, 'updated', at);
      return this.requireGoal(id);
    });
  }

  setGoalArchived(id: string, archived: boolean): Goal {
    return this.transaction(() => {
      const goal = this.requireGoal(id);
      if (goal.archived !== archived) {
        const at = this.timestamp();
        this.repository.setGoalArchived(id, archived, at);
        this.repository.record(
          'goal',
          id,
          null,
          goal.title,
          archived ? 'archived' : 'restored',
          at,
        );
      }
      return this.requireGoal(id);
    });
  }

  /** Removes the goal. Its projects are kept and become independent. */
  deleteGoal(id: string): null {
    return this.transaction(() => {
      this.requireGoal(id);
      this.repository.deleteGoal(id);
      return null;
    });
  }

  // -- Projects ------------------------------------------------------------------------------

  createProject(input: ProjectInput): Project {
    return this.transaction(() => {
      if (this.repository.listProjects().length >= MAX_PROJECTS) {
        throw new AppError('CONFLICT', `ASCEND holds up to ${MAX_PROJECTS} projects.`);
      }
      this.requireGoalOrNull(input.goalId);
      const id = randomUUID();
      const at = this.timestamp();
      this.repository.insertProject(id, this.projectFields(input), at);
      this.repository.replaceLinks(id, null, this.withIds(input.links, []));
      this.repository.record('project', id, id, input.title, 'created', at);
      return this.read(id);
    });
  }

  updateProject(id: string, input: ProjectInput): Project {
    return this.transaction(() => {
      this.requireProject(id);
      this.requireGoalOrNull(input.goalId);
      const at = this.timestamp();
      this.repository.updateProject(id, this.projectFields(input), at);
      this.repository.replaceLinks(
        id,
        null,
        this.withIds(input.links, this.repository.linksOf(id, null)),
      );
      this.repository.record('project', id, id, input.title, 'updated', at);
      return this.read(id);
    });
  }

  setProjectArchived(id: string, archived: boolean): Project {
    return this.transaction(() => {
      const project = this.requireProject(id);
      if (project.archived !== archived) {
        const at = this.timestamp();
        this.repository.setProjectArchived(id, archived, at);
        this.repository.record(
          'project',
          id,
          id,
          project.title,
          archived ? 'archived' : 'restored',
          at,
        );
      }
      return this.read(id);
    });
  }

  /** Removes the project and its milestones. Tasks that belonged to it are kept, unassigned. */
  deleteProject(id: string): null {
    return this.transaction(() => {
      this.requireProject(id);
      this.repository.deleteProject(id);
      this.repository.purgeHistory(id);
      return null;
    });
  }

  // -- Milestones ----------------------------------------------------------------------------

  createMilestone(projectId: string, input: MilestoneInput): Project {
    return this.transaction(() => {
      this.requireProject(projectId);
      const existing = this.repository.milestonesOf(projectId);
      if (existing.length >= PROJECT_LIMITS.milestones) {
        throw new AppError(
          'CONFLICT',
          `A project can have up to ${PROJECT_LIMITS.milestones} milestones.`,
        );
      }
      const id = randomUUID();
      const at = this.timestamp();
      const position = existing.reduce((highest, item) => Math.max(highest, item.position), -1) + 1;
      this.repository.insertMilestone(id, projectId, this.milestoneFields(input), position, at);
      this.applyMilestoneParts(projectId, id, input, at);
      // A milestone starts open, so waiting on unfinished milestones is not a violation.
      this.repository.touchProject(projectId, at);
      this.repository.record('milestone', id, projectId, input.title, 'milestone_added', at);
      return this.read(projectId);
    });
  }

  updateMilestone(id: string, input: MilestoneInput, override = false): Project {
    return this.transaction(() => {
      const milestone = this.requireMilestone(id);
      const at = this.timestamp();
      const finished = milestone.completedAt !== null;
      if (finished && !override) {
        const doneIds = this.doneIds(milestone.projectId);
        const unmet = input.dependsOn.filter((dependency) => !doneIds.has(dependency));
        if (unmet.length > 0) {
          throw new AppError(
            'CONFLICT',
            `“${milestone.title}” is already complete, but it would now wait for ${this.names(unmet)}.`,
          );
        }
      }
      this.repository.updateMilestone(id, this.milestoneFields(input), at);
      this.applyMilestoneParts(milestone.projectId, id, input, at);
      this.repository.touchProject(milestone.projectId, at);
      this.repository.record(
        'milestone',
        id,
        milestone.projectId,
        input.title,
        'milestone_updated',
        at,
      );
      return this.read(milestone.projectId);
    });
  }

  /**
   * Completes or reopens a milestone. A milestone cannot be completed while something it depends on
   * is unfinished, and cannot be reopened while a finished milestone relies on it, unless the
   * caller says so explicitly. The override is recorded in the project's history.
   */
  setMilestoneDone(id: string, done: boolean, override = false): Project {
    return this.transaction(() => {
      const milestone = this.requireMilestone(id);
      const finished = milestone.completedAt !== null;
      if (finished === done) return this.read(milestone.projectId);

      const edges = this.repository.dependenciesOfProject(milestone.projectId);
      const doneIds = this.doneIds(milestone.projectId);
      const at = this.timestamp();
      let overridden = false;

      if (done) {
        const unmet = unmetPrerequisites(id, edges, doneIds);
        if (unmet.length > 0) {
          if (!override) {
            throw new AppError(
              'CONFLICT',
              `“${milestone.title}” is waiting for ${this.names(unmet)}. Finish ${unmet.length === 1 ? 'it' : 'them'} first, or complete this one anyway.`,
            );
          }
          overridden = true;
        }
      } else {
        const dependents = completedDependents(id, edges, doneIds);
        if (dependents.length > 0) {
          if (!override) {
            throw new AppError(
              'CONFLICT',
              `${this.names(dependents)} ${dependents.length === 1 ? 'was' : 'were'} completed after “${milestone.title}”. Reopen anyway?`,
            );
          }
          overridden = true;
        }
      }

      this.repository.setMilestoneCompleted(id, done ? at : null, at);
      this.repository.touchProject(milestone.projectId, at);
      this.log(milestone, done ? 'milestone_completed' : 'milestone_reopened', at);
      if (overridden) this.log(milestone, 'dependency_overridden', at);
      return this.read(milestone.projectId);
    });
  }

  deleteMilestone(id: string): Project {
    return this.transaction(() => {
      const milestone = this.requireMilestone(id);
      const at = this.timestamp();
      this.repository.deleteMilestone(id);
      this.repository.setMilestonePositions(
        this.repository.milestonesOf(milestone.projectId).map((item) => item.id),
      );
      this.repository.touchProject(milestone.projectId, at);
      this.log(milestone, 'milestone_removed', at);
      return this.read(milestone.projectId);
    });
  }

  /** `ids` must list every milestone of the project exactly once, in the new order. */
  reorderMilestones(projectId: string, ids: readonly string[]): Project {
    return this.transaction(() => {
      this.requireProject(projectId);
      const current = new Set(this.repository.milestonesOf(projectId).map((item) => item.id));
      if (
        ids.length !== current.size ||
        new Set(ids).size !== ids.length ||
        !ids.every((id) => current.has(id))
      ) {
        throw new AppError('CONFLICT', 'The milestones changed. Reload the project and try again.');
      }
      this.repository.setMilestonePositions(ids);
      this.repository.touchProject(projectId, this.timestamp());
      return this.read(projectId);
    });
  }

  toggleChecklistItem(itemId: string, done: boolean): Project {
    return this.transaction(() => {
      const item = this.repository.findChecklistItem(itemId);
      if (!item) throw new AppError('NOT_FOUND', 'That checklist item no longer exists.');
      const milestone = this.requireMilestone(item.milestoneId);
      if (item.done !== done) {
        const at = this.timestamp();
        this.repository.setChecklistDone(itemId, done, at);
        this.repository.touchProject(milestone.projectId, at);
      }
      return this.read(milestone.projectId);
    });
  }

  // -- Templates -----------------------------------------------------------------------------

  templates(): ProjectTemplate[] {
    const saved: ProjectTemplate[] = [];
    for (const row of this.repository.listTemplates()) {
      const structure = this.parseStructure(row.structure);
      if (structure) saved.push({ id: row.id, name: row.name, builtin: false, ...structure });
    }
    return [...BUILTIN_TEMPLATES, ...saved];
  }

  saveAsTemplate(projectId: string, name: string, description: string): ProjectTemplate[] {
    return this.transaction(() => {
      const project = this.requireProject(projectId);
      const milestones = this.repository.milestonesOf(projectId);
      if (milestones.length === 0) {
        throw new AppError('CONFLICT', 'Add at least one milestone before saving a template.');
      }
      const taken =
        this.repository.templateNameTaken(name) ||
        BUILTIN_TEMPLATES.some((template) => template.name.toLowerCase() === name.toLowerCase());
      if (taken) throw new AppError('CONFLICT', `A template called “${name}” already exists.`);

      const checklists = this.repository.checklists();
      const edges = this.repository.dependenciesOfProject(projectId);
      const position = new Map(milestones.map((milestone, index) => [milestone.id, index]));
      const structure: TemplateStructure = {
        description,
        weighted: project.weighted,
        milestones: milestones.map((milestone) => ({
          title: milestone.title,
          description: milestone.description,
          instructions: milestone.instructions,
          priority: milestone.priority,
          weight: milestone.weight,
          offsetDays:
            project.startDate && milestone.dueDate
              ? Math.max(0, daysBetween(project.startDate, milestone.dueDate))
              : null,
          checklist: (checklists.get(milestone.id) ?? []).map((item) => item.title),
          dependsOn: (edges.get(milestone.id) ?? []).flatMap((id) => {
            const index = position.get(id);
            return index === undefined ? [] : [index];
          }),
        })),
      };
      this.repository.insertTemplate(
        randomUUID(),
        name,
        templateStructureSchema.parse(structure),
        this.timestamp(),
      );
      return this.templates();
    });
  }

  /** Renames a saved template or changes its description. Built-in templates stay as shipped. */
  updateTemplate(id: string, name: string, description: string): ProjectTemplate[] {
    return this.transaction(() => {
      if (BUILTIN_TEMPLATES.some((template) => template.id === id)) {
        throw new AppError('CONFLICT', 'Built-in templates cannot be changed. Duplicate it first.');
      }
      const row = this.repository.findTemplate(id);
      const structure = row ? this.parseStructure(row.structure) : null;
      if (!row || !structure) throw new AppError('NOT_FOUND', 'That template no longer exists.');
      this.assertTemplateNameFree(name, id);
      this.repository.replaceTemplate(
        id,
        name,
        templateStructureSchema.parse({ ...structure, description }),
        this.timestamp(),
      );
      return this.templates();
    });
  }

  /** Saves a copy, built in or not, as your own template that can then be edited. */
  duplicateTemplate(id: string): ProjectTemplate[] {
    return this.transaction(() => {
      const source = this.templates().find((template) => template.id === id);
      if (!source) throw new AppError('NOT_FOUND', 'That template no longer exists.');
      const suffix = ' (copy)';
      const base = source.name.slice(0, PROJECT_LIMITS.templateName - suffix.length - 3);
      let name = `${base}${suffix}`;
      for (let number = 2; this.isTemplateNameTaken(name); number += 1) {
        name = `${base} (copy ${number})`;
      }
      const { description, weighted, milestones } = source;
      this.repository.insertTemplate(
        randomUUID(),
        name,
        templateStructureSchema.parse({ description, weighted, milestones }),
        this.timestamp(),
      );
      return this.templates();
    });
  }

  private isTemplateNameTaken(name: string, exceptId?: string): boolean {
    const builtin = BUILTIN_TEMPLATES.some(
      (template) => template.name.toLowerCase() === name.toLowerCase(),
    );
    if (builtin) return true;
    const row = this.repository
      .listTemplates()
      .find((item) => item.name.toLowerCase() === name.toLowerCase());
    return row !== undefined && row.id !== exceptId;
  }

  private assertTemplateNameFree(name: string, exceptId?: string): void {
    if (this.isTemplateNameTaken(name, exceptId)) {
      throw new AppError('CONFLICT', `A template called “${name}” already exists.`);
    }
  }

  deleteTemplate(id: string): ProjectTemplate[] {
    return this.transaction(() => {
      if (BUILTIN_TEMPLATES.some((template) => template.id === id)) {
        throw new AppError('CONFLICT', 'Built-in templates cannot be removed.');
      }
      if (this.repository.deleteTemplate(id) === 0) {
        throw new AppError('NOT_FOUND', 'That template no longer exists.');
      }
      return this.templates();
    });
  }

  createFromTemplate(request: TemplateRequest): Project {
    return this.transaction(() => {
      const template = this.templates().find((item) => item.id === request.templateId);
      if (!template) throw new AppError('NOT_FOUND', 'That template no longer exists.');
      this.requireGoalOrNull(request.goalId);

      const edges: DependencyMap = new Map(
        template.milestones.map((milestone, index) => [
          String(index),
          milestone.dependsOn.map(String),
        ]),
      );
      if (hasCycle(edges)) {
        throw new AppError('CONFLICT', 'That template has milestones that wait on each other.');
      }

      const due = (offset: number | null) =>
        request.startDate && offset !== null ? addDays(request.startDate, offset) : null;
      const dues = template.milestones.map((milestone) => due(milestone.offsetDays));
      const latest = dues.reduce<string | null>(
        (best, value) => (value && (!best || value > best) ? value : best),
        null,
      );

      const project = this.createProject({
        title: request.title,
        description: template.description,
        goalId: request.goalId,
        priority: 'medium',
        startDate: request.startDate,
        dueDate: latest,
        weighted: template.weighted,
        notes: '',
        links: [],
      });

      const at = this.timestamp();
      const ids = template.milestones.map(() => randomUUID());
      template.milestones.forEach((milestone, index) => {
        const id = ids[index] as string;
        this.repository.insertMilestone(
          id,
          project.id,
          {
            title: milestone.title,
            description: milestone.description,
            instructions: milestone.instructions,
            priority: milestone.priority,
            dueDate: dues[index] ?? null,
            weight: milestone.weight,
            notes: '',
          },
          index,
          at,
        );
        this.repository.replaceChecklist(
          id,
          milestone.checklist.map((title) => ({ id: randomUUID(), title, done: false })),
          at,
        );
      });
      template.milestones.forEach((milestone, index) => {
        this.repository.replaceDependencies(
          ids[index] as string,
          milestone.dependsOn.map((position) => ids[position] as string),
        );
      });
      return this.read(project.id);
    });
  }

  // -- Internals -----------------------------------------------------------------------------

  /** Saves checklist, dependencies and links of a milestone from its input. */
  private applyMilestoneParts(projectId: string, id: string, input: MilestoneInput, at: string) {
    const ownedItems = new Set(this.repository.checklistOf(id).map((item) => item.id));
    this.repository.replaceChecklist(
      id,
      input.checklist.map((item) => ({
        // Only this milestone's own item ids are honoured.
        id: item.id && ownedItems.delete(item.id) ? item.id : randomUUID(),
        title: item.title,
        done: item.done,
      })),
      at,
    );

    const dependsOn = [...new Set(input.dependsOn)];
    const inProject = new Set(this.repository.milestonesOf(projectId).map((item) => item.id));
    for (const dependency of dependsOn) {
      if (dependency === id) {
        throw new AppError('CONFLICT', 'A milestone cannot wait for itself.');
      }
      if (!inProject.has(dependency)) {
        throw new AppError(
          'CONFLICT',
          'A milestone can only wait for milestones in the same project.',
        );
      }
    }
    const others: Map<string, string[]> = new Map(this.repository.dependenciesOfProject(projectId));
    others.delete(id);
    for (const dependency of dependsOn) {
      if (wouldCreateCycle(others, id, dependency)) {
        throw new AppError(
          'CONFLICT',
          `That would make “${this.titleOf(dependency)}” and this milestone wait on each other.`,
        );
      }
    }
    this.repository.replaceDependencies(id, dependsOn);

    this.repository.replaceLinks(
      projectId,
      id,
      this.withIds(input.links, this.repository.linksOf(projectId, id)),
    );
  }

  /** Gives every link an id, keeping the ids of links that already belong here. */
  private withIds(links: readonly LinkInput[], existing: readonly Link[]) {
    const owned = new Set(existing.map((link) => link.id));
    return links.map((link) => ({
      ...link,
      id: link.id && owned.delete(link.id) ? link.id : randomUUID(),
    }));
  }

  private projectFields(input: ProjectInput) {
    const { goalId, title, description, priority, startDate, dueDate, weighted, notes } = input;
    return { goalId, title, description, priority, startDate, dueDate, weighted, notes };
  }

  private milestoneFields(input: MilestoneInput) {
    const { title, description, instructions, priority, dueDate, weight, notes } = input;
    return { title, description, instructions, priority, dueDate, weight, notes };
  }

  private doneIds(projectId: string): Set<string> {
    return new Set(
      this.repository
        .milestonesOf(projectId)
        .filter((item) => item.completedAt !== null)
        .map((item) => item.id),
    );
  }

  private titleOf(milestoneId: string) {
    return this.repository.findMilestone(milestoneId)?.title ?? 'a milestone';
  }

  private names(ids: readonly string[]) {
    return ids.map((id) => `“${this.titleOf(id)}”`).join(', ');
  }

  private parseStructure(json: string): TemplateStructure | null {
    try {
      const parsed = templateStructureSchema.safeParse(JSON.parse(json));
      return parsed.success ? parsed.data : null;
    } catch {
      return null;
    }
  }

  private read(id: string): Project {
    const project = this.snapshot().projects.find((item) => item.id === id);
    if (!project) throw new AppError('NOT_FOUND', 'That project no longer exists.');
    return project;
  }

  private requireGoal(id: string): Goal {
    const goal = this.repository.findGoal(id);
    if (!goal) throw new AppError('NOT_FOUND', 'That goal no longer exists.');
    return goal;
  }

  private requireGoalOrNull(id: string | null) {
    if (id && !this.repository.findGoal(id)) {
      throw new AppError('NOT_FOUND', 'That goal no longer exists. Choose another.');
    }
  }

  private requireProject(id: string): ProjectCore {
    const project = this.repository.findProject(id);
    if (!project) throw new AppError('NOT_FOUND', 'That project no longer exists.');
    return project;
  }

  private requireMilestone(id: string): MilestoneCore {
    const milestone = this.repository.findMilestone(id);
    if (!milestone) throw new AppError('NOT_FOUND', 'That milestone no longer exists.');
    return milestone;
  }

  private log(milestone: MilestoneCore, action: ProjectAction, at: string) {
    this.repository.record(
      'milestone',
      milestone.id,
      milestone.projectId,
      milestone.title,
      action,
      at,
    );
  }

  private timestamp() {
    return this.now().toISOString();
  }

  private transaction<T>(work: () => T): T {
    return this.db.transaction(work)();
  }
}
