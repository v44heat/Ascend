import type {
  ChecklistItem,
  Goal,
  GoalInput,
  Link,
  LinkInput,
  Milestone,
  Project,
  ProjectAction,
  ProjectHistoryEntry,
  TemplateStructure,
} from '../../shared/projects';
import type { CategoryColor, Priority } from '../../shared/tasks';
import type { Db } from '../db/database';

interface GoalRow {
  id: string;
  title: string;
  description: string;
  color: CategoryColor;
  target_date: string | null;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
}

interface ProjectRow {
  id: string;
  goal_id: string | null;
  title: string;
  description: string;
  priority: Priority;
  start_date: string | null;
  due_date: string | null;
  weighted: number;
  notes: string;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
}

interface MilestoneRow {
  id: string;
  project_id: string;
  title: string;
  description: string;
  instructions: string;
  priority: Priority;
  due_date: string | null;
  weight: number;
  position: number;
  notes: string;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

interface ChecklistRow {
  id: string;
  milestone_id: string;
  title: string;
  is_done: number;
}

interface LinkRow {
  id: string;
  project_id: string;
  milestone_id: string | null;
  kind: Link['kind'];
  label: string;
  target: string;
}

/** A project without the parts that are stored in other tables. */
export type ProjectCore = Omit<Project, 'milestones' | 'links'>;
export type MilestoneCore = Omit<Milestone, 'checklist' | 'dependsOn' | 'links'>;

const toGoal = (row: GoalRow): Goal => ({
  id: row.id,
  title: row.title,
  description: row.description,
  color: row.color,
  targetDate: row.target_date,
  archived: row.archived_at !== null,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

const toProject = (row: ProjectRow): ProjectCore => ({
  id: row.id,
  goalId: row.goal_id,
  title: row.title,
  description: row.description,
  priority: row.priority,
  startDate: row.start_date,
  dueDate: row.due_date,
  weighted: row.weighted === 1,
  notes: row.notes,
  archived: row.archived_at !== null,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

const toMilestone = (row: MilestoneRow): MilestoneCore => ({
  id: row.id,
  projectId: row.project_id,
  title: row.title,
  description: row.description,
  instructions: row.instructions,
  priority: row.priority,
  dueDate: row.due_date,
  weight: row.weight,
  position: row.position,
  notes: row.notes,
  completedAt: row.completed_at,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

const toLink = (row: LinkRow): Link => ({
  id: row.id,
  kind: row.kind,
  label: row.label,
  target: row.target,
});

export interface ProjectFields {
  goalId: string | null;
  title: string;
  description: string;
  priority: Priority;
  startDate: string | null;
  dueDate: string | null;
  weighted: boolean;
  notes: string;
}

export interface MilestoneFields {
  title: string;
  description: string;
  instructions: string;
  priority: Priority;
  dueDate: string | null;
  weight: number;
  notes: string;
}

export class ProjectRepository {
  constructor(private readonly db: Db) {}

  // -- Goals ---------------------------------------------------------------------------------

  listGoals(): Goal[] {
    const rows = this.db
      .prepare('SELECT * FROM goals ORDER BY created_at, rowid')
      .all() as GoalRow[];
    return rows.map(toGoal);
  }

  findGoal(id: string): Goal | undefined {
    const row = this.db.prepare('SELECT * FROM goals WHERE id = ?').get(id) as GoalRow | undefined;
    return row && toGoal(row);
  }

  insertGoal(id: string, input: GoalInput, at: string) {
    this.db
      .prepare(
        `INSERT INTO goals (id, title, description, color, target_date, created_at, updated_at)
         VALUES (@id, @title, @description, @color, @targetDate, @at, @at)`,
      )
      .run({ id, ...input, at });
  }

  updateGoal(id: string, input: GoalInput, at: string) {
    this.db
      .prepare(
        `UPDATE goals SET title = @title, description = @description, color = @color,
           target_date = @targetDate, updated_at = @at WHERE id = @id`,
      )
      .run({ id, ...input, at });
  }

  setGoalArchived(id: string, archived: boolean, at: string) {
    this.db
      .prepare('UPDATE goals SET archived_at = ?, updated_at = ? WHERE id = ?')
      .run(archived ? at : null, at, id);
  }

  deleteGoal(id: string) {
    return this.db.prepare('DELETE FROM goals WHERE id = ?').run(id).changes;
  }

  // -- Projects ------------------------------------------------------------------------------

  listProjects(): ProjectCore[] {
    const rows = this.db
      .prepare('SELECT * FROM projects ORDER BY created_at, rowid')
      .all() as ProjectRow[];
    return rows.map(toProject);
  }

  findProject(id: string): ProjectCore | undefined {
    const row = this.db.prepare('SELECT * FROM projects WHERE id = ?').get(id) as
      ProjectRow | undefined;
    return row && toProject(row);
  }

  exists(id: string): boolean {
    return this.db.prepare('SELECT 1 FROM projects WHERE id = ?').get(id) !== undefined;
  }

  insertProject(id: string, fields: ProjectFields, at: string) {
    this.db
      .prepare(
        `INSERT INTO projects (id, goal_id, title, description, priority, start_date, due_date,
           weighted, notes, created_at, updated_at)
         VALUES (@id, @goalId, @title, @description, @priority, @startDate, @dueDate,
           @weighted, @notes, @at, @at)`,
      )
      .run({ id, ...fields, weighted: fields.weighted ? 1 : 0, at });
  }

  updateProject(id: string, fields: ProjectFields, at: string) {
    this.db
      .prepare(
        `UPDATE projects SET goal_id = @goalId, title = @title, description = @description,
           priority = @priority, start_date = @startDate, due_date = @dueDate,
           weighted = @weighted, notes = @notes, updated_at = @at WHERE id = @id`,
      )
      .run({ id, ...fields, weighted: fields.weighted ? 1 : 0, at });
  }

  setProjectArchived(id: string, archived: boolean, at: string) {
    this.db
      .prepare('UPDATE projects SET archived_at = ?, updated_at = ? WHERE id = ?')
      .run(archived ? at : null, at, id);
  }

  touchProject(id: string, at: string) {
    this.db.prepare('UPDATE projects SET updated_at = ? WHERE id = ?').run(at, id);
  }

  deleteProject(id: string) {
    return this.db.prepare('DELETE FROM projects WHERE id = ?').run(id).changes;
  }

  // -- Milestones ----------------------------------------------------------------------------

  listMilestones(): MilestoneCore[] {
    const rows = this.db
      .prepare('SELECT * FROM milestones ORDER BY project_id, position')
      .all() as MilestoneRow[];
    return rows.map(toMilestone);
  }

  milestonesOf(projectId: string): MilestoneCore[] {
    const rows = this.db
      .prepare('SELECT * FROM milestones WHERE project_id = ? ORDER BY position')
      .all(projectId) as MilestoneRow[];
    return rows.map(toMilestone);
  }

  findMilestone(id: string): MilestoneCore | undefined {
    const row = this.db.prepare('SELECT * FROM milestones WHERE id = ?').get(id) as
      MilestoneRow | undefined;
    return row && toMilestone(row);
  }

  insertMilestone(
    id: string,
    projectId: string,
    fields: MilestoneFields,
    position: number,
    at: string,
  ) {
    this.db
      .prepare(
        `INSERT INTO milestones (id, project_id, title, description, instructions, priority,
           due_date, weight, position, notes, created_at, updated_at)
         VALUES (@id, @projectId, @title, @description, @instructions, @priority,
           @dueDate, @weight, @position, @notes, @at, @at)`,
      )
      .run({ id, projectId, ...fields, position, at });
  }

  updateMilestone(id: string, fields: MilestoneFields, at: string) {
    this.db
      .prepare(
        `UPDATE milestones SET title = @title, description = @description,
           instructions = @instructions, priority = @priority, due_date = @dueDate,
           weight = @weight, notes = @notes, updated_at = @at WHERE id = @id`,
      )
      .run({ id, ...fields, at });
  }

  setMilestoneCompleted(id: string, completedAt: string | null, at: string) {
    this.db
      .prepare('UPDATE milestones SET completed_at = ?, updated_at = ? WHERE id = ?')
      .run(completedAt, at, id);
  }

  setMilestonePositions(ids: readonly string[]) {
    const update = this.db.prepare('UPDATE milestones SET position = ? WHERE id = ?');
    ids.forEach((id, position) => update.run(position, id));
  }

  deleteMilestone(id: string) {
    return this.db.prepare('DELETE FROM milestones WHERE id = ?').run(id).changes;
  }

  // -- Checklists ----------------------------------------------------------------------------

  checklists(): Map<string, ChecklistItem[]> {
    const rows = this.db
      .prepare(
        'SELECT id, milestone_id, title, is_done FROM milestone_checklists ORDER BY position',
      )
      .all() as ChecklistRow[];
    const result = new Map<string, ChecklistItem[]>();
    for (const row of rows) {
      const items = result.get(row.milestone_id) ?? [];
      items.push({ id: row.id, title: row.title, done: row.is_done === 1 });
      result.set(row.milestone_id, items);
    }
    return result;
  }

  checklistOf(milestoneId: string): ChecklistItem[] {
    const rows = this.db
      .prepare(
        `SELECT id, milestone_id, title, is_done FROM milestone_checklists
         WHERE milestone_id = ? ORDER BY position`,
      )
      .all(milestoneId) as ChecklistRow[];
    return rows.map((row) => ({ id: row.id, title: row.title, done: row.is_done === 1 }));
  }

  findChecklistItem(id: string): (ChecklistItem & { milestoneId: string }) | undefined {
    const row = this.db
      .prepare('SELECT id, milestone_id, title, is_done FROM milestone_checklists WHERE id = ?')
      .get(id) as ChecklistRow | undefined;
    return (
      row && {
        id: row.id,
        title: row.title,
        done: row.is_done === 1,
        milestoneId: row.milestone_id,
      }
    );
  }

  /** Makes the stored checklist match the list, keeping the timestamps of items that remain. */
  replaceChecklist(milestoneId: string, items: ChecklistItem[], at: string) {
    const keep = new Set(items.map((item) => item.id));
    const remove = this.db.prepare('DELETE FROM milestone_checklists WHERE id = ?');
    for (const existing of this.checklistOf(milestoneId)) {
      if (!keep.has(existing.id)) remove.run(existing.id);
    }
    const upsert = this.db.prepare(
      `INSERT INTO milestone_checklists (id, milestone_id, title, is_done, position, created_at, completed_at)
       VALUES (@id, @milestoneId, @title, @done, @position, @at, CASE WHEN @done = 1 THEN @at END)
       ON CONFLICT(id) DO UPDATE SET
         title = excluded.title,
         position = excluded.position,
         is_done = excluded.is_done,
         completed_at = CASE
           WHEN excluded.is_done = 0 THEN NULL
           ELSE COALESCE(milestone_checklists.completed_at, excluded.completed_at)
         END`,
    );
    items.forEach((item, position) =>
      upsert.run({ ...item, done: item.done ? 1 : 0, milestoneId, position, at }),
    );
  }

  setChecklistDone(id: string, done: boolean, at: string) {
    this.db
      .prepare('UPDATE milestone_checklists SET is_done = ?, completed_at = ? WHERE id = ?')
      .run(done ? 1 : 0, done ? at : null, id);
  }

  // -- Dependencies --------------------------------------------------------------------------

  /** Every dependency as milestone id -> ids it waits for. */
  dependencies(): Map<string, string[]> {
    const rows = this.db
      .prepare('SELECT milestone_id, depends_on_id FROM milestone_dependencies')
      .all() as { milestone_id: string; depends_on_id: string }[];
    const result = new Map<string, string[]>();
    for (const row of rows) {
      const list = result.get(row.milestone_id) ?? [];
      list.push(row.depends_on_id);
      result.set(row.milestone_id, list);
    }
    return result;
  }

  dependenciesOfProject(projectId: string): Map<string, string[]> {
    const rows = this.db
      .prepare(
        `SELECT d.milestone_id, d.depends_on_id FROM milestone_dependencies d
         JOIN milestones m ON m.id = d.milestone_id WHERE m.project_id = ?`,
      )
      .all(projectId) as { milestone_id: string; depends_on_id: string }[];
    const result = new Map<string, string[]>();
    for (const row of rows) {
      const list = result.get(row.milestone_id) ?? [];
      list.push(row.depends_on_id);
      result.set(row.milestone_id, list);
    }
    return result;
  }

  replaceDependencies(milestoneId: string, dependsOn: readonly string[]) {
    this.db.prepare('DELETE FROM milestone_dependencies WHERE milestone_id = ?').run(milestoneId);
    const insert = this.db.prepare(
      'INSERT INTO milestone_dependencies (milestone_id, depends_on_id) VALUES (?, ?)',
    );
    for (const id of new Set(dependsOn)) insert.run(milestoneId, id);
  }

  // -- Links ---------------------------------------------------------------------------------

  /** Every link, grouped by the milestone it is on, or by `project:<id>` for a project's own. */
  links(): Map<string, Link[]> {
    const rows = this.db
      .prepare('SELECT * FROM project_links ORDER BY position')
      .all() as LinkRow[];
    const result = new Map<string, Link[]>();
    for (const row of rows) {
      const key = row.milestone_id ?? `project:${row.project_id}`;
      const list = result.get(key) ?? [];
      list.push(toLink(row));
      result.set(key, list);
    }
    return result;
  }

  linksOf(projectId: string, milestoneId: string | null): Link[] {
    const rows = (
      milestoneId
        ? this.db
            .prepare('SELECT * FROM project_links WHERE milestone_id = ? ORDER BY position')
            .all(milestoneId)
        : this.db
            .prepare(
              'SELECT * FROM project_links WHERE project_id = ? AND milestone_id IS NULL ORDER BY position',
            )
            .all(projectId)
    ) as LinkRow[];
    return rows.map(toLink);
  }

  findLink(id: string): Link | undefined {
    const row = this.db.prepare('SELECT * FROM project_links WHERE id = ?').get(id) as
      LinkRow | undefined;
    return row && toLink(row);
  }

  /** Replaces the links on a project or milestone with the given list. */
  replaceLinks(
    projectId: string,
    milestoneId: string | null,
    links: readonly (LinkInput & { id: string })[],
  ) {
    const keep = new Set(links.map((link) => link.id));
    const remove = this.db.prepare('DELETE FROM project_links WHERE id = ?');
    for (const existing of this.linksOf(projectId, milestoneId)) {
      if (!keep.has(existing.id)) remove.run(existing.id);
    }
    const upsert = this.db.prepare(
      `INSERT INTO project_links (id, project_id, milestone_id, kind, label, target, position)
       VALUES (@id, @projectId, @milestoneId, @kind, @label, @target, @position)
       ON CONFLICT(id) DO UPDATE SET
         kind = excluded.kind, label = excluded.label, target = excluded.target,
         position = excluded.position`,
    );
    links.forEach((link, position) =>
      upsert.run({
        id: link.id,
        kind: link.kind,
        label: link.label,
        target: link.target,
        projectId,
        milestoneId,
        position,
      }),
    );
  }

  // -- Templates -----------------------------------------------------------------------------

  listTemplates(): { id: string; name: string; structure: string }[] {
    return this.db
      .prepare('SELECT id, name, structure FROM project_templates ORDER BY name COLLATE NOCASE')
      .all() as { id: string; name: string; structure: string }[];
  }

  findTemplate(id: string): { id: string; name: string; structure: string } | undefined {
    return this.db
      .prepare('SELECT id, name, structure FROM project_templates WHERE id = ?')
      .get(id) as { id: string; name: string; structure: string } | undefined;
  }

  templateNameTaken(name: string): boolean {
    return (
      this.db.prepare('SELECT 1 FROM project_templates WHERE name = ?').get(name) !== undefined
    );
  }

  insertTemplate(id: string, name: string, structure: TemplateStructure, at: string) {
    this.db
      .prepare(
        `INSERT INTO project_templates (id, name, structure, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?)`,
      )
      .run(id, name, JSON.stringify(structure), at, at);
  }

  replaceTemplate(id: string, name: string, structure: TemplateStructure, at: string) {
    return this.db
      .prepare('UPDATE project_templates SET name = ?, structure = ?, updated_at = ? WHERE id = ?')
      .run(name, JSON.stringify(structure), at, id).changes;
  }

  deleteTemplate(id: string) {
    return this.db.prepare('DELETE FROM project_templates WHERE id = ?').run(id).changes;
  }

  // -- History -------------------------------------------------------------------------------

  record(
    entityType: 'goal' | 'project' | 'milestone',
    entityId: string,
    projectId: string | null,
    title: string,
    action: ProjectAction,
    at: string,
  ) {
    this.db
      .prepare(
        `INSERT INTO activity_logs (entity_type, entity_id, title, action, occurred_at, project_id)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .run(entityType, entityId, title, action, at, projectId);
  }

  purgeHistory(projectId: string) {
    this.db.prepare('DELETE FROM activity_logs WHERE project_id = ?').run(projectId);
  }

  history(projectId: string, limit = 200): ProjectHistoryEntry[] {
    return this.db
      .prepare(
        `SELECT id, action, title, occurred_at AS occurredAt FROM activity_logs
         WHERE project_id = ? ORDER BY id DESC LIMIT ?`,
      )
      .all(projectId, limit) as ProjectHistoryEntry[];
  }
}
