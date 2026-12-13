import {
  copyFileSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BackupService } from '../../src/main/backup/backup-service';
import { applyPendingRestore } from '../../src/main/backup/pending-restore';
import { MIGRATIONS } from '../../src/main/db/migrations';
import { DatabaseError, openDatabase, type Db } from '../../src/main/db/database';
import { SettingsRepository } from '../../src/main/repositories/settings-repository';
import { AnalyticsService } from '../../src/main/services/analytics-service';
import { HabitService } from '../../src/main/services/habit-service';
import { ProjectService } from '../../src/main/services/project-service';
import { ReminderScheduler, type Notifier } from '../../src/main/services/reminder-scheduler';
import { ReminderService } from '../../src/main/services/reminder-service';
import { SearchService } from '../../src/main/services/search-service';
import { SettingsService } from '../../src/main/services/settings-service';
import { TaskService } from '../../src/main/services/task-service';
import { taskInput } from '../support';

const VERSION = MIGRATIONS.length;
let dir: string;
let clock: Date;
const at = (day: number, hour: number, minute = 0) => new Date(2026, 0, day, hour, minute);

/** Everything the main process builds over one database file, as it would at application start. */
function boot(path = join(dir, 'ascend.db')) {
  const db = openDatabase(path);
  return {
    db,
    tasks: new TaskService(db, () => clock),
    reminders: new ReminderService(db, () => clock),
    projects: new ProjectService(db, () => clock),
    habits: new HabitService(db, () => clock),
    analytics: new AnalyticsService(db),
    search: new SearchService(db),
    settings: new SettingsService(new SettingsRepository(db)),
    backup: new BackupService({
      db,
      userDataDir: dir,
      schemaVersion: VERSION,
      appVersion: '0.9.0',
      now: () => clock,
    }),
  };
}
type App = ReturnType<typeof boot>;

/** One realistic workload that touches every module. */
function populate(app: App) {
  const goal = app.projects.createGoal({
    title: 'Graduate',
    description: 'Finish the degree',
    color: 'violet',
    targetDate: '2026-12-01',
  });
  const project = app.projects.createProject({
    title: 'Dissertation',
    description: '',
    goalId: goal.id,
    priority: 'high',
    startDate: '2026-01-05',
    dueDate: '2026-06-01',
    weighted: true,
    notes: 'Supervisor: Dr Otieno',
    links: [{ kind: 'web', label: 'Rubric', target: 'https://example.com/rubric' }],
  });
  const withMilestone = app.projects.createMilestone(project.id, {
    title: 'Literature review',
    description: '',
    instructions: '',
    priority: 'medium',
    dueDate: '2026-02-01',
    weight: 3,
    notes: '',
    checklist: [
      { title: 'Find sources', done: false },
      { title: 'Summarise', done: true },
    ],
    dependsOn: [],
    links: [],
  });
  app.projects.createMilestone(project.id, {
    title: 'Draft',
    description: '',
    instructions: '',
    priority: 'medium',
    dueDate: '2026-04-01',
    weight: 1,
    notes: '',
    checklist: [],
    dependsOn: [withMilestone.milestones[0]!.id],
    links: [],
  });
  app.projects.saveAsTemplate(project.id, 'My thesis', 'Reusable');

  const report = app.tasks.create(
    taskInput({
      title: 'Write report',
      projectId: project.id,
      dueDate: '2026-01-11',
      dueTime: '10:00',
      reminders: [
        { kind: 'offset', offsetMinutes: 60 },
        { kind: 'offset', offsetMinutes: 0 },
      ],
      subtasks: [{ title: 'Outline', done: true }],
    }),
  );
  app.tasks.create(
    taskInput({
      title: 'Gym',
      dueDate: '2026-01-12',
      recurrence: { frequency: 'weekly', interval: 1, weekdays: [1, 3], until: '2026-03-01' },
    }),
  );
  app.tasks.create(taskInput({ title: 'Done already', status: 'completed' }));

  const habit = app.habits.create({
    name: 'Read',
    description: 'Twenty pages',
    kind: 'daily',
    weekdays: [],
    intervalDays: null,
    weeklyTarget: null,
    startDate: '2026-01-01',
    endDate: null,
  });
  app.habits.checkIn({ habitId: habit.id, date: '2026-01-08', status: 'done', note: 'Ch. 3' });
  app.settings.update({ theme: 'light', accentColor: 'teal' });
  return { report, project, goal, habit };
}

/** The visible state of every module, for comparing before and after something happens. */
function everything(app: App) {
  return {
    tasks: app.tasks.list(),
    activity: app.tasks.summary(),
    projects: app.projects.snapshot(),
    habits: app.habits.snapshot(),
    reminders: app.reminders.snapshot(),
    settings: app.settings.get(),
    analytics: app.analytics.report({ from: '2026-01-01', to: '2026-01-31' }),
    search: ['report', 'dissertation', 'read', 'thesis'].map((text) => app.search.search(text)),
  };
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'ascend-system-'));
  clock = at(10, 9);
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('restarting the application', () => {
  it('shows exactly the same data in every module after a clean restart', () => {
    const first = boot();
    populate(first);
    const before = everything(first);
    first.db.close();

    const second = boot();
    expect(everything(second)).toEqual(before);
    second.db.close();
  });

  it('survives many restarts without drifting, duplicating or losing anything', () => {
    let app = boot();
    populate(app);
    const baseline = everything(app);
    app.db.close();
    for (let round = 0; round < 5; round += 1) {
      app = boot();
      expect(everything(app)).toEqual(baseline);
      app.db.close();
    }
  });

  it('keeps every change made between restarts', () => {
    let app = boot();
    const { report } = populate(app);
    app.tasks.setStatus(report.id, 'completed');
    app.db.close();

    app = boot();
    expect(app.tasks.list().find((task) => task.id === report.id)?.status).toBe('completed');
    app.tasks.create(taskInput({ title: 'Added after restart' }));
    app.db.close();

    app = boot();
    expect(app.tasks.list().map((task) => task.title)).toContain('Added after restart');
    expect(app.search.search('restart').map((hit) => hit.title)).toContain('Added after restart');
    app.db.close();
  });

  it('does not lose a change that was written just before the process was killed', () => {
    const app = boot();
    app.tasks.create(taskInput({ title: 'Saved just before the crash' }));
    // No close(): the process is killed. The write-ahead log must still bring the data back.
    const copyDir = mkdtempSync(join(tmpdir(), 'ascend-crash-'));
    try {
      for (const suffix of ['', '-wal', '-shm']) {
        const source = join(dir, `ascend.db${suffix}`);
        if (existsSync(source)) copyFileSync(source, join(copyDir, `ascend.db${suffix}`));
      }
      const recovered = boot(join(copyDir, 'ascend.db'));
      expect(recovered.tasks.list().map((task) => task.title)).toEqual([
        'Saved just before the crash',
      ]);
      recovered.db.close();
    } finally {
      app.db.close();
      rmSync(copyDir, { recursive: true, force: true });
    }
  });
});

describe('notification recovery', () => {
  interface Shown {
    title: string;
    body: string;
  }
  const run = (app: App, shown: Shown[], supported = true) => {
    const notifier: Notifier = {
      isSupported: () => supported,
      show: ({ title, body }) => void shown.push({ title, body }),
    };
    const scheduler = new ReminderScheduler({
      service: app.reminders,
      notifier,
      soundEnabled: () => true,
      notificationsEnabled: () => true,
      showDetails: () => true,
      onFired: () => undefined,
      onOpen: () => undefined,
      now: () => clock,
      setTimer: () => 0,
      clearTimer: () => undefined,
      maxDelayMs: 30_000,
    });
    scheduler.start();
    return scheduler;
  };

  const withReminders = () => {
    const app = boot();
    app.tasks.create(
      taskInput({
        title: 'Submit form',
        dueDate: '2026-01-11',
        dueTime: '10:00',
        reminders: [
          { kind: 'offset', offsetMinutes: 1440 },
          { kind: 'offset', offsetMinutes: 0 },
        ],
      }),
    );
    return app;
  };

  it('reports what came due while ASCEND was closed, once, and not again after another restart', () => {
    withReminders().db.close();
    clock = at(11, 14); // Closed from the 10th until after the deadline.

    let app = boot();
    const shown: Shown[] = [];
    run(app, shown).stop();
    expect(shown).toHaveLength(1);
    expect(shown[0]?.title).toMatch(/2 reminders missed/);
    expect(app.reminders.snapshot().attention).toHaveLength(2);
    app.db.close();

    app = boot();
    const again: Shown[] = [];
    run(app, again).stop();
    expect(again).toEqual([]);
    // They keep waiting for a decision until dealt with.
    expect(app.reminders.snapshot().attention).toHaveLength(2);
    app.db.close();
  });

  it('keeps a snoozed reminder across a restart and fires it only when the snooze ends', () => {
    let app = withReminders();
    clock = at(11, 10);
    const [due] = app.reminders.collectDue();
    app.reminders.snooze(due!.id, 30);
    app.db.close();

    clock = at(11, 10, 20);
    app = boot();
    const early: Shown[] = [];
    run(app, early).stop();
    expect(early.filter((item) => item.body.includes('Submit form'))).toEqual([]);
    app.db.close();

    clock = at(11, 10, 31);
    app = boot();
    const later = app.reminders.collectDue();
    expect(later.map((item) => item.taskTitle)).toEqual(['Submit form']);
    app.db.close();
  });

  it('does not notify twice for a reminder that fired just before the app was killed', () => {
    let app = withReminders();
    clock = at(10, 9, 5);
    const shown: Shown[] = [];
    run(app, shown).stop();
    // Killed without closing, then restarted at the same moment.
    app.db.close();
    app = boot();
    const again: Shown[] = [];
    run(app, again).stop();
    expect(again).toEqual([]);
    app.db.close();
  });

  it('records a reminder as delivered inside ASCEND when Windows notifications are unavailable', () => {
    withReminders().db.close();
    clock = at(11, 10, 1);
    const app = boot();
    const shown: Shown[] = [];
    run(app, shown, false).stop();
    expect(shown).toEqual([]);
    expect(app.reminders.snapshot().attention.length).toBeGreaterThan(0);
    app.db.close();
  });

  it('forgets reminders of a task that was completed or deleted while ASCEND was closed', () => {
    let app = withReminders();
    const task = app.tasks.list()[0]!;
    app.tasks.setStatus(task.id, 'completed');
    app.db.close();
    clock = at(12, 9);
    app = boot();
    const shown: Shown[] = [];
    run(app, shown).stop();
    expect(shown).toEqual([]);
    app.db.close();
  });
});

describe('database integrity', () => {
  const problems = (db: Db) => ({
    integrity: db.pragma('integrity_check', { simple: true }),
    foreignKeys: db.pragma('foreign_key_check'),
  });

  it('stays consistent after a workload across every module', () => {
    const app = boot();
    const { report, project, habit, goal } = populate(app);
    app.tasks.setStatus(report.id, 'completed');
    app.tasks.delete(app.tasks.list().find((task) => task.title === 'Gym')!.id);
    app.habits.clearCheckIn(habit.id, '2026-01-08');
    app.projects.deleteProject(project.id);
    app.projects.deleteGoal(goal.id);
    expect(problems(app.db)).toEqual({ integrity: 'ok', foreignKeys: [] });
    app.db.close();
  });

  it('leaves nothing behind when a project is deleted', () => {
    const app = boot();
    const { project } = populate(app);
    app.projects.deleteProject(project.id);
    const count = (table: string) =>
      (app.db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n;
    expect(count('milestones')).toBe(0);
    expect(count('milestone_checklists')).toBe(0);
    app.db.close();
  });

  it('refuses rows that break the rules the application relies on', () => {
    const app = boot();
    const insert = (sql: string) => () => app.db.exec(sql);
    const base = "'x','T','low','pending','2026-01-01','2026-01-01'";
    expect(
      insert(
        `INSERT INTO tasks (id,title,priority,status,created_at,updated_at,recurrence_days) VALUES (${base},128)`,
      ),
    ).toThrow();
    expect(
      insert(
        `INSERT INTO tasks (id,title,priority,status,created_at,updated_at) VALUES ('y','','low','pending','a','b')`,
      ),
    ).toThrow();
    expect(
      insert(
        `INSERT INTO tasks (id,title,priority,status,created_at,updated_at,due_time) VALUES ('z','T','low','pending','a','b','10:00')`,
      ),
    ).toThrow();
    expect(
      insert(
        `INSERT INTO tasks (id,title,priority,status,created_at,updated_at) VALUES ('w','T','low','completed','a','b')`,
      ),
    ).toThrow();
    expect(
      insert(
        `INSERT INTO subtasks (id,task_id,title,done,position,created_at,updated_at) VALUES ('s','missing','T',0,0,'a','b')`,
      ),
    ).toThrow();
    app.db.close();
  });

  it('discards a transaction that was never committed', () => {
    const app = boot();
    app.tasks.create(taskInput({ title: 'Committed' }));
    app.db.exec('BEGIN');
    app.db.exec(
      "INSERT INTO tasks (id,title,priority,status,created_at,updated_at) VALUES ('p','Half done','low','pending','a','b')",
    );
    app.db.close();
    const reopened = boot();
    expect(reopened.tasks.list().map((task) => task.title)).toEqual(['Committed']);
    reopened.db.close();
  });

  it('rolls a multi-step change back as a whole when one step fails', () => {
    const app = boot();
    const { project } = populate(app);
    const before = app.projects.snapshot();
    // Depending on a milestone from another project must fail and change nothing.
    const other = app.projects.createProject({
      title: 'Other',
      description: '',
      goalId: null,
      priority: 'low',
      startDate: null,
      dueDate: null,
      weighted: false,
      notes: '',
      links: [],
    });
    const foreign = before.projects.find((item) => item.id === project.id)!.milestones[0]!;
    expect(() =>
      app.projects.createMilestone(other.id, {
        title: 'Bad',
        description: '',
        instructions: '',
        priority: 'low',
        dueDate: null,
        weight: 1,
        notes: '',
        checklist: [{ title: 'one', done: false }],
        dependsOn: [foreign.id],
        links: [],
      }),
    ).toThrow();
    const after = app.projects.snapshot().projects.find((item) => item.id === other.id)!;
    expect(after.milestones).toEqual([]);
    expect(problems(app.db)).toEqual({ integrity: 'ok', foreignKeys: [] });
    app.db.close();
  });

  it('opens a truncated or overwritten file safely, leaving it for recovery', () => {
    const app = boot();
    populate(app);
    app.db.close();
    const path = join(dir, 'ascend.db');
    const original = readFileSync(path);
    writeFileSync(path, original.subarray(0, Math.floor(original.length / 2)));
    const damaged = readFileSync(path);
    expect(() => boot(path)).toThrow(DatabaseError);
    expect(readFileSync(path).equals(damaged)).toBe(true);

    writeFileSync(path, Buffer.from('This is not a database at all.'));
    expect(() => boot(path)).toThrow(DatabaseError);
    expect(readFileSync(path, 'utf8')).toBe('This is not a database at all.');
  });
});

describe('upgrading from every earlier schema version', () => {
  it.each(Array.from({ length: VERSION - 1 }, (_, index) => index + 1))(
    'keeps data written by schema version %i and brings it up to date',
    (version) => {
      const path = join(dir, 'old.db');
      const old = openDatabase(path, MIGRATIONS.slice(0, version));
      old.exec(
        "INSERT INTO categories (id,name,color,created_at,updated_at) VALUES ('c1','Study','blue','2026-01-01T00:00:00Z','2026-01-01T00:00:00Z')",
      );
      old.exec(
        "INSERT INTO tasks (id,title,priority,status,category_id,due_date,created_at,updated_at) VALUES ('t1','Old task','high','pending','c1','2026-02-01','2026-01-01T00:00:00Z','2026-01-01T00:00:00Z')",
      );
      expect(old.pragma('user_version', { simple: true })).toBe(version);
      old.close();

      const app = boot(path);
      expect(app.db.pragma('user_version', { simple: true })).toBe(VERSION);
      expect(existsSync(`${path}.before-v${VERSION}`)).toBe(true);
      const [task] = app.tasks.list();
      expect(task).toMatchObject({
        id: 't1',
        title: 'Old task',
        priority: 'high',
        categoryId: 'c1',
        dueDate: '2026-02-01',
        recurrence: null,
      });
      // The new rules work on the upgraded data.
      app.tasks.create(
        taskInput({
          title: 'New repeat',
          dueDate: '2026-02-02',
          recurrence: { frequency: 'weekly', interval: 1, weekdays: [2], until: null },
        }),
      );
      expect(app.db.pragma('integrity_check', { simple: true })).toBe('ok');
      expect(app.db.pragma('foreign_key_check')).toEqual([]);
      app.db.close();
    },
  );
});

describe('backup and restore across modules', () => {
  it('restores every module exactly as it was when the backup was made', () => {
    let app = boot();
    populate(app);
    const backup = app.backup.create();
    const atBackup = everything(app);

    // Later changes in every module, which the restore must undo.
    app.tasks.create(taskInput({ title: 'Added after the backup' }));
    app.habits.create({
      name: 'Meditate',
      description: '',
      kind: 'daily',
      weekdays: [],
      intervalDays: null,
      weeklyTarget: null,
      startDate: '2026-01-02',
      endDate: null,
    });
    app.projects.createGoal({
      title: 'Later goal',
      description: '',
      color: 'rose',
      targetDate: null,
    });
    app.settings.update({ theme: 'dark' });
    const started = app.backup.stageRestore(backup.path);
    expect(app.backup.inspect(started.safetyBackup.path).valid).toBe(true);
    app.db.close();

    expect(applyPendingRestore(dir, VERSION)).toEqual({ applied: true });
    app = boot();
    expect(everything(app)).toEqual(atBackup);
    expect(app.db.pragma('integrity_check', { simple: true })).toBe('ok');

    // The safety backup brings the later changes back.
    const safety = app.backup.list().find((item) => item.kind === 'before-restore')!;
    app.backup.stageRestore(safety.path);
    app.db.close();
    applyPendingRestore(dir, VERSION);
    app = boot();
    expect(app.tasks.list().map((task) => task.title)).toContain('Added after the backup');
    expect(app.settings.get().theme).toBe('dark');
    app.db.close();
  });

  it('restores a backup made by an older schema and upgrades it', () => {
    const old = join(dir, 'old-backup.db');
    const legacy = openDatabase(old, MIGRATIONS.slice(0, 2));
    legacy.exec(
      "INSERT INTO tasks (id,title,priority,status,created_at,updated_at) VALUES ('t1','From long ago','low','pending','2026-01-01T00:00:00Z','2026-01-01T00:00:00Z')",
    );
    legacy.close();

    const app = boot();
    app.tasks.create(taskInput({ title: 'Current' }));
    app.backup.stageRestore(old);
    app.db.close();
    expect(applyPendingRestore(dir, VERSION).applied).toBe(true);

    const restored = boot();
    expect(restored.tasks.list().map((task) => task.title)).toEqual(['From long ago']);
    expect(restored.db.pragma('user_version', { simple: true })).toBe(VERSION);
    restored.db.close();
  });

  it('refuses a backup from a newer ASCEND and keeps the current data', () => {
    const app = boot();
    app.tasks.create(taskInput({ title: 'Current' }));
    const future = join(dir, 'future.db');
    const newer = openDatabase(future, [...MIGRATIONS, 'CREATE TABLE future_feature (id TEXT);']);
    newer.close();
    expect(() => app.backup.stageRestore(future)).toThrow();
    expect(app.tasks.list().map((task) => task.title)).toEqual(['Current']);
    app.db.close();
  });
});

describe('offline operation', () => {
  it('runs the whole workload with every network door shut', () => {
    const blocked = vi.fn(() => {
      throw new Error('The network must not be used.');
    });
    vi.stubGlobal('fetch', blocked);
    vi.stubGlobal('XMLHttpRequest', blocked);
    vi.stubGlobal('WebSocket', blocked);
    try {
      const app = boot();
      populate(app);
      app.backup.create();
      everything(app);
      app.backup.checkIntegrity();
      app.db.close();
      expect(blocked).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
