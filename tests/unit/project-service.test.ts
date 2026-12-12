import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openDatabase, type Db } from '../../src/main/db/database';
import { AppError } from '../../src/main/errors';
import { ProjectService } from '../../src/main/services/project-service';
import { TaskService } from '../../src/main/services/task-service';
import { projectProgress } from '../../src/shared/progress';
import {
  goalInputSchema,
  linkInputSchema,
  milestoneInputSchema,
  projectInputSchema,
  type GoalInput,
  type MilestoneInput,
  type Project,
  type ProjectInput,
} from '../../src/shared/projects';
import { BUILTIN_TEMPLATES } from '../../src/shared/templates';
import { taskInput } from '../support';

let db: Db;
let service: ProjectService;
let tasks: TaskService;
let clock: Date;

beforeEach(() => {
  clock = new Date(2026, 2, 1, 9, 0);
  db = openDatabase(':memory:');
  service = new ProjectService(db, () => clock);
  tasks = new TaskService(db, () => clock);
});
afterEach(() => db.close());

const goal = (overrides: Partial<GoalInput> = {}): GoalInput => ({
  title: 'Graduate',
  description: '',
  color: 'violet',
  targetDate: null,
  ...overrides,
});
const project = (overrides: Partial<ProjectInput> = {}): ProjectInput => ({
  title: 'Dissertation',
  description: '',
  goalId: null,
  priority: 'medium',
  startDate: null,
  dueDate: null,
  weighted: false,
  notes: '',
  links: [],
  ...overrides,
});
const milestone = (overrides: Partial<MilestoneInput> = {}): MilestoneInput => ({
  title: 'Draft',
  description: '',
  instructions: '',
  priority: 'medium',
  dueDate: null,
  weight: 1,
  notes: '',
  checklist: [],
  dependsOn: [],
  links: [],
  ...overrides,
});

/** A project with milestones A, B and C, where B waits for A and C waits for B. */
function chain() {
  const created = service.createProject(project());
  const a = service.createMilestone(created.id, milestone({ title: 'A' })).milestones[0]!;
  const b = service.createMilestone(created.id, milestone({ title: 'B', dependsOn: [a.id] }))
    .milestones[1]!;
  const after = service.createMilestone(created.id, milestone({ title: 'C', dependsOn: [b.id] }));
  return { projectId: created.id, a, b, c: after.milestones[2]! };
}

const fails = (run: () => unknown, code: 'NOT_FOUND' | 'CONFLICT') => {
  try {
    run();
  } catch (error) {
    expect(error).toBeInstanceOf(AppError);
    expect((error as AppError).code).toBe(code);
    return (error as AppError).message;
  }
  throw new Error('Expected the operation to fail.');
};

const progressOf = (p: Project) =>
  projectProgress(
    p.milestones.map((item) => ({
      id: item.id,
      done: item.completedAt !== null,
      weight: item.weight,
    })),
    p.weighted,
  );

describe('goals', () => {
  it('creates, edits, archives and restores a goal', () => {
    const created = service.createGoal(goal());
    expect(created).toMatchObject({ title: 'Graduate', archived: false });
    expect(service.updateGoal(created.id, goal({ title: 'Graduate in 2027' })).title).toBe(
      'Graduate in 2027',
    );
    expect(service.setGoalArchived(created.id, true).archived).toBe(true);
    expect(service.setGoalArchived(created.id, false).archived).toBe(false);
  });

  it('keeps its projects, unassigned, when deleted', () => {
    const g = service.createGoal(goal());
    const p = service.createProject(project({ goalId: g.id }));
    service.deleteGoal(g.id);
    expect(service.snapshot().goals).toHaveLength(0);
    expect(service.snapshot().projects.find((item) => item.id === p.id)?.goalId).toBeNull();
  });

  it('reports a missing goal clearly', () => {
    expect(fails(() => service.updateGoal(crypto.randomUUID(), goal()), 'NOT_FOUND')).toMatch(
      /goal/,
    );
    expect(
      fails(() => service.createProject(project({ goalId: crypto.randomUUID() })), 'NOT_FOUND'),
    ).toMatch(/goal/);
  });
});

describe('projects', () => {
  it('can stand alone or belong to a goal, and be edited', () => {
    const g = service.createGoal(goal());
    const alone = service.createProject(project());
    const under = service.createProject(project({ title: 'Thesis', goalId: g.id }));
    expect(alone.goalId).toBeNull();
    expect(under.goalId).toBe(g.id);
    const moved = service.updateProject(alone.id, project({ goalId: g.id, weighted: true }));
    expect(moved).toMatchObject({ goalId: g.id, weighted: true });
  });

  it('archives and deletes, leaving linked tasks in place', () => {
    const p = service.createProject(project());
    const task = tasks.create(taskInput({ projectId: p.id }));
    expect(service.setProjectArchived(p.id, true).archived).toBe(true);
    service.deleteProject(p.id);
    expect(service.snapshot().projects).toHaveLength(0);
    expect(tasks.list().find((item) => item.id === task.id)?.projectId).toBeNull();
    expect(service.history(p.id)).toEqual([]);
  });

  it('links tasks to a project and rejects a missing one', () => {
    const p = service.createProject(project());
    const task = tasks.create(taskInput({ projectId: p.id }));
    expect(task.projectId).toBe(p.id);
    expect(tasks.update(task.id, taskInput({ projectId: null })).projectId).toBeNull();
    expect(
      fails(() => tasks.create(taskInput({ projectId: crypto.randomUUID() })), 'NOT_FOUND'),
    ).toMatch(/project/);
  });

  it('rejects a start date after the due date', () => {
    expect(
      projectInputSchema.safeParse(project({ startDate: '2026-05-02', dueDate: '2026-05-01' }))
        .success,
    ).toBe(false);
  });
});

describe('milestones', () => {
  it('adds, edits, reorders and removes milestones', () => {
    const { projectId, a, b, c } = chain();
    const edited = service.updateMilestone(
      a.id,
      milestone({
        title: 'A renamed',
        description: 'Why',
        instructions: 'How',
        dueDate: '2026-04-01',
        weight: 4,
      }),
    );
    expect(edited.milestones[0]).toMatchObject({
      title: 'A renamed',
      weight: 4,
      dueDate: '2026-04-01',
    });

    const reordered = service.reorderMilestones(projectId, [c.id, a.id, b.id]);
    expect(reordered.milestones.map((item) => item.title)).toEqual(['C', 'A renamed', 'B']);

    const removed = service.deleteMilestone(a.id);
    expect(removed.milestones.map((item) => item.position)).toEqual([0, 1]);
    // Removing A frees B, which only waited for A.
    expect(removed.milestones.find((item) => item.id === b.id)?.dependsOn).toEqual([]);
  });

  it('refuses a reorder that does not list every milestone once', () => {
    const { projectId, a, b } = chain();
    fails(() => service.reorderMilestones(projectId, [a.id, b.id]), 'CONFLICT');
    fails(() => service.reorderMilestones(projectId, [a.id, a.id, b.id]), 'CONFLICT');
  });

  it('keeps a checklist and its checked state', () => {
    const created = service.createProject(project());
    const withList = service.createMilestone(
      created.id,
      milestone({
        checklist: [
          { title: 'One', done: false },
          { title: 'Two', done: true },
        ],
      }),
    );
    const item = withList.milestones[0]!.checklist[0]!;
    const toggled = service.toggleChecklistItem(item.id, true);
    expect(toggled.milestones[0]!.checklist.map((entry) => entry.done)).toEqual([true, true]);
    // Editing keeps existing items, adds new ones and drops the rest.
    const kept = service.updateMilestone(
      withList.milestones[0]!.id,
      milestone({
        checklist: [
          { id: item.id, title: 'One edited', done: true },
          { title: 'Three', done: false },
        ],
      }),
    );
    const list = kept.milestones[0]!.checklist;
    expect(list.map((entry) => entry.title)).toEqual(['One edited', 'Three']);
    expect(list[0]!.id).toBe(item.id);
  });

  it('does not accept checklist ids that belong to another milestone', () => {
    const created = service.createProject(project());
    const first = service.createMilestone(
      created.id,
      milestone({ title: 'First', checklist: [{ title: 'Mine', done: false }] }),
    );
    const stolen = first.milestones[0]!.checklist[0]!.id;
    const second = service.createMilestone(
      created.id,
      milestone({ title: 'Second', checklist: [{ id: stolen, title: 'Copy', done: false }] }),
    );
    expect(second.milestones[1]!.checklist[0]!.id).not.toBe(stolen);
    expect(second.milestones[0]!.checklist[0]!.title).toBe('Mine');
  });
});

describe('progress from real records', () => {
  it('counts completed milestones, and reopening lowers it', () => {
    const { projectId, a, b } = chain();
    expect(progressOf(service.snapshot().projects[0]!)).toBe(0);
    service.setMilestoneDone(a.id, true);
    expect(progressOf(service.snapshot().projects[0]!)).toBe(33.3);
    service.setMilestoneDone(b.id, true);
    expect(progressOf(service.snapshot().projects[0]!)).toBe(66.7);
    service.setMilestoneDone(b.id, false);
    expect(progressOf(service.snapshot().projects[0]!)).toBe(33.3);
    expect(service.snapshot().projects[0]!.id).toBe(projectId);
  });

  it('weights milestones when the project is weighted', () => {
    const created = service.createProject(project({ weighted: true }));
    service.createMilestone(created.id, milestone({ title: 'Small', weight: 1 }));
    const big = service.createMilestone(created.id, milestone({ title: 'Big', weight: 9 }));
    expect(progressOf(big)).toBe(0);
    const done = service.setMilestoneDone(big.milestones[1]!.id, true);
    expect(progressOf(done)).toBe(90);
    const equal = service.updateProject(created.id, project({ weighted: false }));
    expect(progressOf(equal)).toBe(50);
  });
});

describe('dependencies', () => {
  it('will not complete a milestone while its prerequisite is open', () => {
    const { b } = chain();
    const message = fails(() => service.setMilestoneDone(b.id, true), 'CONFLICT');
    expect(message).toMatch(/“A”/);
  });

  it('completes it with an explicit override, and records that', () => {
    const { projectId, b } = chain();
    const done = service.setMilestoneDone(b.id, true, true);
    expect(done.milestones[1]!.completedAt).not.toBeNull();
    const actions = service.history(projectId).map((entry) => entry.action);
    expect(actions).toContain('dependency_overridden');
    expect(actions).toContain('milestone_completed');
  });

  it('will not reopen a milestone that a finished milestone relies on', () => {
    const { a, b } = chain();
    service.setMilestoneDone(a.id, true);
    service.setMilestoneDone(b.id, true);
    expect(fails(() => service.setMilestoneDone(a.id, false), 'CONFLICT')).toMatch(/“B”/);
    expect(service.setMilestoneDone(a.id, false, true).milestones[0]!.completedAt).toBeNull();
  });

  it('allows completing once the prerequisite is done', () => {
    const { a, b } = chain();
    service.setMilestoneDone(a.id, true);
    expect(service.setMilestoneDone(b.id, true).milestones[1]!.completedAt).not.toBeNull();
  });

  it('refuses loops and self-dependencies even with an override', () => {
    const { a, b, c } = chain();
    fails(
      () => service.updateMilestone(a.id, milestone({ title: 'A', dependsOn: [c.id] }), true),
      'CONFLICT',
    );
    fails(
      () => service.updateMilestone(a.id, milestone({ title: 'A', dependsOn: [b.id] }), true),
      'CONFLICT',
    );
    fails(
      () => service.updateMilestone(a.id, milestone({ title: 'A', dependsOn: [a.id] }), true),
      'CONFLICT',
    );
  });

  it('only allows dependencies inside the same project', () => {
    const { a } = chain();
    const other = service.createProject(project({ title: 'Other' }));
    const foreign = service.createMilestone(other.id, milestone({ title: 'Foreign' }))
      .milestones[0]!;
    fails(
      () => service.updateMilestone(a.id, milestone({ title: 'A', dependsOn: [foreign.id] })),
      'CONFLICT',
    );
  });

  it('will not make a finished milestone wait for an open one without an override', () => {
    const created = service.createProject(project());
    const x = service.createMilestone(created.id, milestone({ title: 'X' })).milestones[0]!;
    const y = service.createMilestone(created.id, milestone({ title: 'Y' })).milestones[1]!;
    service.setMilestoneDone(y.id, true);
    fails(
      () => service.updateMilestone(y.id, milestone({ title: 'Y', dependsOn: [x.id] })),
      'CONFLICT',
    );
    const forced = service.updateMilestone(
      y.id,
      milestone({ title: 'Y', dependsOn: [x.id] }),
      true,
    );
    expect(forced.milestones[1]!.dependsOn).toEqual([x.id]);
  });
});

describe('links and notes', () => {
  it('stores web links and file references on projects and milestones', () => {
    const created = service.createProject(
      project({
        notes: 'Remember the supervisor.',
        links: [
          { kind: 'web', label: 'Rubric', target: 'https://example.com/rubric' },
          { kind: 'file', label: 'Plan', target: 'C:\\Docs\\plan.docx' },
        ],
      }),
    );
    expect(created.notes).toBe('Remember the supervisor.');
    expect(created.links.map((link) => link.label)).toEqual(['Rubric', 'Plan']);
    const withMilestone = service.createMilestone(
      created.id,
      milestone({
        notes: 'Call first',
        links: [{ kind: 'web', label: '', target: 'https://example.org' }],
      }),
    );
    expect(withMilestone.milestones[0]).toMatchObject({ notes: 'Call first' });
    expect(withMilestone.milestones[0]!.links).toHaveLength(1);
    expect(service.findLink(created.links[0]!.id)?.target).toBe('https://example.com/rubric');
  });

  it('rejects unsafe or malformed link targets', () => {
    const bad = (kind: 'web' | 'file', target: string) =>
      linkInputSchema.safeParse({ kind, label: '', target }).success;
    expect(bad('web', 'javascript:alert(1)')).toBe(false);
    expect(bad('web', 'file:///C:/Windows/System32/cmd.exe')).toBe(false);
    expect(bad('web', 'not a url')).toBe(false);
    expect(bad('web', 'https://example.com/a?b=c')).toBe(true);
    expect(bad('file', 'plan.docx')).toBe(false);
    expect(bad('file', '..\\secrets.txt')).toBe(false);
    expect(bad('file', 'C:\\Docs\\plan.docx')).toBe(true);
    expect(bad('file', '\\\\server\\share\\plan.docx')).toBe(true);
    expect(bad('file', '/home/user/plan.docx')).toBe(true);
    expect(bad('file', 'C:\\a\u0000b')).toBe(false);
  });
});

describe('history', () => {
  it('records what happened to a project and its milestones', () => {
    const { projectId, a } = chain();
    service.setMilestoneDone(a.id, true);
    service.setMilestoneDone(a.id, false);
    service.deleteMilestone(a.id);
    const actions = service.history(projectId).map((entry) => entry.action);
    expect(actions[0]).toBe('milestone_removed');
    expect(actions).toEqual(
      expect.arrayContaining([
        'created',
        'milestone_added',
        'milestone_completed',
        'milestone_reopened',
        'milestone_removed',
      ]),
    );
  });
});

describe('templates', () => {
  it('ships built-in templates that are valid and acyclic', () => {
    expect(BUILTIN_TEMPLATES.length).toBeGreaterThanOrEqual(3);
    const created = BUILTIN_TEMPLATES.map((template) =>
      service.createFromTemplate({
        templateId: template.id,
        title: template.name,
        goalId: null,
        startDate: '2026-04-01',
      }),
    );
    created.forEach((made, index) => {
      expect(made.milestones).toHaveLength(BUILTIN_TEMPLATES[index]!.milestones.length);
      expect(made.milestones.every((item) => item.checklist.length > 0)).toBe(true);
    });
  });

  it('dates milestones from the start date and keeps dependencies', () => {
    const made = service.createFromTemplate({
      templateId: 'builtin-software-release',
      title: 'Release 2',
      goalId: null,
      startDate: '2026-04-01',
    });
    expect(made.startDate).toBe('2026-04-01');
    expect(made.weighted).toBe(true);
    expect(made.milestones[0]!.dueDate).toBe('2026-04-04');
    expect(made.dueDate).toBe(made.milestones.at(-1)!.dueDate);
    const release = made.milestones.at(-1)!;
    expect(release.dependsOn).toHaveLength(2);
    expect(made.milestones.every((item) => item.completedAt === null)).toBe(true);
  });

  it('leaves milestones undated without a start date', () => {
    const made = service.createFromTemplate({
      templateId: 'builtin-learn-skill',
      title: 'Learn Rust',
      goalId: null,
      startDate: null,
    });
    expect(made.milestones.every((item) => item.dueDate === null)).toBe(true);
  });

  it('saves a project as a template and builds a new project from it', () => {
    const created = service.createProject(
      project({ startDate: '2026-03-01', dueDate: '2026-03-31', weighted: true }),
    );
    const first = service.createMilestone(
      created.id,
      milestone({
        title: 'Plan',
        dueDate: '2026-03-05',
        weight: 2,
        checklist: [{ title: 'Outline', done: true }],
      }),
    ).milestones[0]!;
    service.createMilestone(
      created.id,
      milestone({ title: 'Do', dueDate: '2026-03-20', weight: 5, dependsOn: [first.id] }),
    );
    const templates = service.saveAsTemplate(created.id, 'My process', 'Plan then do');
    const saved = templates.find((template) => template.name === 'My process')!;
    expect(saved.builtin).toBe(false);
    expect(saved.milestones.map((item) => item.offsetDays)).toEqual([4, 19]);
    expect(saved.milestones[0]!.checklist).toEqual(['Outline']);
    expect(saved.milestones[1]!.dependsOn).toEqual([0]);

    const made = service.createFromTemplate({
      templateId: saved.id,
      title: 'Again',
      goalId: null,
      startDate: '2026-06-01',
    });
    expect(made.milestones.map((item) => item.dueDate)).toEqual(['2026-06-05', '2026-06-20']);
    // Checklist items start unchecked, and the milestones start open.
    expect(made.milestones[0]!.checklist[0]!.done).toBe(false);
    expect(made.milestones[1]!.dependsOn).toEqual([made.milestones[0]!.id]);
  });

  it('rejects duplicate names, empty projects and removing a built-in', () => {
    const created = service.createProject(project());
    fails(() => service.saveAsTemplate(created.id, 'Empty', ''), 'CONFLICT');
    service.createMilestone(created.id, milestone());
    fails(() => service.saveAsTemplate(created.id, 'software release', ''), 'CONFLICT');
    service.saveAsTemplate(created.id, 'Mine', '');
    fails(() => service.saveAsTemplate(created.id, 'MINE', ''), 'CONFLICT');
    fails(() => service.deleteTemplate('builtin-software-release'), 'CONFLICT');
    const id = service.templates().find((template) => template.name === 'Mine')!.id;
    expect(service.deleteTemplate(id).some((template) => template.name === 'Mine')).toBe(false);
  });

  it('duplicates any template, then renames and describes only your own copies', () => {
    const builtin = service.templates().find((template) => template.builtin)!;
    const after = service.duplicateTemplate(builtin.id);
    const copy = after.find((template) => template.name === `${builtin.name} (copy)`)!;
    expect(copy.builtin).toBe(false);
    expect(copy.milestones).toEqual(builtin.milestones);
    // A second copy gets a numbered name instead of colliding.
    const twice = service.duplicateTemplate(builtin.id);
    expect(twice.some((template) => template.name === `${builtin.name} (copy 2)`)).toBe(true);

    const renamed = service.updateTemplate(copy.id, 'My plan', 'For my thesis');
    expect(renamed.find((template) => template.id === copy.id)).toMatchObject({
      name: 'My plan',
      description: 'For my thesis',
    });
    // Keeping its own name is allowed; taking another template's name is not.
    service.updateTemplate(copy.id, 'my plan', 'Same name, other case');
    fails(() => service.updateTemplate(copy.id, builtin.name, ''), 'CONFLICT');
    fails(() => service.updateTemplate(builtin.id, 'Changed', ''), 'CONFLICT');
    fails(() => service.updateTemplate('missing', 'Anything', ''), 'NOT_FOUND');
    fails(() => service.duplicateTemplate('missing'), 'NOT_FOUND');
  });
});

describe('validation', () => {
  it('rejects bad input at the boundary', () => {
    expect(goalInputSchema.safeParse(goal({ title: '  ' })).success).toBe(false);
    expect(milestoneInputSchema.safeParse(milestone({ weight: 0 })).success).toBe(false);
    expect(milestoneInputSchema.safeParse(milestone({ weight: 11 })).success).toBe(false);
    expect(milestoneInputSchema.safeParse(milestone({ weight: 2.5 })).success).toBe(false);
    expect(milestoneInputSchema.safeParse({ ...milestone(), extra: 1 }).success).toBe(false);
    expect(milestoneInputSchema.safeParse(milestone({ dueDate: '2026-02-30' })).success).toBe(
      false,
    );
  });
});

describe('migration', () => {
  it('adds the Phase 4 tables without disturbing tasks', () => {
    const names = db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
      .pluck()
      .all() as string[];
    for (const table of [
      'goals',
      'projects',
      'milestones',
      'milestone_checklists',
      'milestone_dependencies',
      'project_links',
      'project_templates',
    ]) {
      expect(names).toContain(table);
    }
    expect(tasks.create(taskInput({ title: 'Still works' })).title).toBe('Still works');
  });
});
