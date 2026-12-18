/**
 * Schema changes in order. A released migration is never edited: add a new one instead.
 * The position in this list (starting at 1) is the database's `user_version`.
 * Tables for later modules are created by the phase that introduces them.
 */
export const MIGRATIONS: readonly string[] = [
  `
  CREATE TABLE settings (
    key        TEXT PRIMARY KEY,
    value      TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE categories (
    id         TEXT PRIMARY KEY,
    name       TEXT NOT NULL UNIQUE COLLATE NOCASE,
    color      TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE tasks (
    id                  TEXT PRIMARY KEY,
    title               TEXT NOT NULL CHECK (length(title) > 0),
    description         TEXT NOT NULL DEFAULT '',
    category_id         TEXT REFERENCES categories(id) ON DELETE SET NULL,
    priority            TEXT NOT NULL CHECK (priority IN ('low','medium','high','critical')),
    status              TEXT NOT NULL CHECK (status IN ('pending','in_progress','completed','cancelled')),
    start_date          TEXT,
    due_date            TEXT,
    due_time            TEXT,
    recurrence          TEXT CHECK (recurrence IN ('daily','weekly','monthly')),
    recurrence_interval INTEGER CHECK (recurrence_interval BETWEEN 1 AND 365),
    recurrence_anchor   INTEGER,
    next_task_id        TEXT REFERENCES tasks(id) ON DELETE SET NULL,
    created_at          TEXT NOT NULL,
    updated_at          TEXT NOT NULL,
    completed_at        TEXT,
    deleted_at          TEXT,
    CHECK (due_time IS NULL OR due_date IS NOT NULL),
    CHECK ((recurrence IS NULL) = (recurrence_interval IS NULL)),
    CHECK ((status = 'completed') = (completed_at IS NOT NULL))
  );
  CREATE INDEX idx_tasks_active_due ON tasks(due_date) WHERE deleted_at IS NULL;
  CREATE INDEX idx_tasks_status ON tasks(status);
  CREATE INDEX idx_tasks_category ON tasks(category_id);

  CREATE TABLE subtasks (
    id           TEXT PRIMARY KEY,
    task_id      TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    title        TEXT NOT NULL CHECK (length(title) > 0),
    is_done      INTEGER NOT NULL DEFAULT 0 CHECK (is_done IN (0, 1)),
    position     INTEGER NOT NULL,
    created_at   TEXT NOT NULL,
    completed_at TEXT
  );
  CREATE INDEX idx_subtasks_task ON subtasks(task_id, position);

  -- Every completion is kept. Reopening a task marks its record reverted rather than erasing it.
  CREATE TABLE task_completions (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    task_id      TEXT NOT NULL REFERENCES tasks(id) ON DELETE RESTRICT,
    completed_at TEXT NOT NULL,
    due_date     TEXT,
    reverted_at  TEXT
  );
  CREATE INDEX idx_completions_time ON task_completions(completed_at);
  CREATE UNIQUE INDEX idx_completions_open ON task_completions(task_id) WHERE reverted_at IS NULL;

  CREATE TABLE activity_logs (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    entity_type TEXT NOT NULL,
    entity_id   TEXT NOT NULL,
    title       TEXT NOT NULL,
    action      TEXT NOT NULL,
    occurred_at TEXT NOT NULL
  );
  CREATE INDEX idx_activity_entity ON activity_logs(entity_type, entity_id);
  CREATE INDEX idx_activity_time ON activity_logs(occurred_at);
  `,
  // Phase 3: reminders and the record of every notification.
  `
  CREATE TABLE reminders (
    id             TEXT PRIMARY KEY,
    task_id        TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    kind           TEXT NOT NULL CHECK (kind IN ('offset','custom')),
    offset_minutes INTEGER CHECK (offset_minutes BETWEEN 0 AND 43200),
    custom_date    TEXT,
    custom_time    TEXT,
    fire_at        TEXT NOT NULL,
    status         TEXT NOT NULL CHECK (status IN ('pending','fired','dismissed')),
    snooze_count   INTEGER NOT NULL DEFAULT 0,
    fired_at       TEXT,
    created_at     TEXT NOT NULL,
    updated_at     TEXT NOT NULL,
    CHECK ((kind = 'offset') = (offset_minutes IS NOT NULL)),
    CHECK ((kind = 'custom') = (custom_date IS NOT NULL AND custom_time IS NOT NULL))
  );
  -- A task cannot hold the same reminder twice.
  CREATE UNIQUE INDEX idx_reminders_identity ON reminders(
    task_id, kind, COALESCE(offset_minutes, -1), COALESCE(custom_date, ''), COALESCE(custom_time, '')
  );
  CREATE INDEX idx_reminders_due ON reminders(fire_at) WHERE status = 'pending';
  CREATE INDEX idx_reminders_task ON reminders(task_id);

  -- Kept even after a reminder or task changes, so it stores the title it showed.
  CREATE TABLE notification_logs (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    reminder_id   TEXT REFERENCES reminders(id) ON DELETE SET NULL,
    task_id       TEXT,
    task_title    TEXT NOT NULL,
    event         TEXT NOT NULL CHECK (event IN ('delivered','missed','unavailable','snoozed','dismissed')),
    scheduled_for TEXT,
    occurred_at   TEXT NOT NULL,
    detail        TEXT NOT NULL DEFAULT ''
  );
  CREATE INDEX idx_notification_time ON notification_logs(occurred_at);
  `,
  // Phase 4: goals, projects, milestones, checklists, dependencies, links and templates.
  `
  CREATE TABLE goals (
    id          TEXT PRIMARY KEY,
    title       TEXT NOT NULL CHECK (length(title) > 0),
    description TEXT NOT NULL DEFAULT '',
    color       TEXT NOT NULL,
    target_date TEXT,
    created_at  TEXT NOT NULL,
    updated_at  TEXT NOT NULL,
    archived_at TEXT
  );

  -- A project may belong to a goal or stand alone. Deleting a goal leaves its projects standing.
  CREATE TABLE projects (
    id          TEXT PRIMARY KEY,
    goal_id     TEXT REFERENCES goals(id) ON DELETE SET NULL,
    title       TEXT NOT NULL CHECK (length(title) > 0),
    description TEXT NOT NULL DEFAULT '',
    priority    TEXT NOT NULL CHECK (priority IN ('low','medium','high','critical')),
    start_date  TEXT,
    due_date    TEXT,
    weighted    INTEGER NOT NULL DEFAULT 0 CHECK (weighted IN (0, 1)),
    notes       TEXT NOT NULL DEFAULT '',
    created_at  TEXT NOT NULL,
    updated_at  TEXT NOT NULL,
    archived_at TEXT,
    CHECK (start_date IS NULL OR due_date IS NULL OR start_date <= due_date)
  );
  CREATE INDEX idx_projects_goal ON projects(goal_id);

  -- Whether a milestone is done is stored as completed_at, so the two cannot disagree.
  CREATE TABLE milestones (
    id           TEXT PRIMARY KEY,
    project_id   TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    title        TEXT NOT NULL CHECK (length(title) > 0),
    description  TEXT NOT NULL DEFAULT '',
    instructions TEXT NOT NULL DEFAULT '',
    priority     TEXT NOT NULL CHECK (priority IN ('low','medium','high','critical')),
    due_date     TEXT,
    weight       INTEGER NOT NULL DEFAULT 1 CHECK (weight BETWEEN 1 AND 10),
    position     INTEGER NOT NULL,
    notes        TEXT NOT NULL DEFAULT '',
    completed_at TEXT,
    created_at   TEXT NOT NULL,
    updated_at   TEXT NOT NULL
  );
  CREATE INDEX idx_milestones_project ON milestones(project_id, position);
  CREATE INDEX idx_milestones_due ON milestones(due_date) WHERE completed_at IS NULL;

  CREATE TABLE milestone_checklists (
    id           TEXT PRIMARY KEY,
    milestone_id TEXT NOT NULL REFERENCES milestones(id) ON DELETE CASCADE,
    title        TEXT NOT NULL CHECK (length(title) > 0),
    is_done      INTEGER NOT NULL DEFAULT 0 CHECK (is_done IN (0, 1)),
    position     INTEGER NOT NULL,
    created_at   TEXT NOT NULL,
    completed_at TEXT
  );
  CREATE INDEX idx_checklists_milestone ON milestone_checklists(milestone_id, position);

  CREATE TABLE milestone_dependencies (
    milestone_id   TEXT NOT NULL REFERENCES milestones(id) ON DELETE CASCADE,
    depends_on_id  TEXT NOT NULL REFERENCES milestones(id) ON DELETE CASCADE,
    PRIMARY KEY (milestone_id, depends_on_id),
    CHECK (milestone_id <> depends_on_id)
  );
  CREATE INDEX idx_dependencies_target ON milestone_dependencies(depends_on_id);

  -- Web addresses and file references, on a project (milestone_id is NULL) or on a milestone.
  CREATE TABLE project_links (
    id           TEXT PRIMARY KEY,
    project_id   TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    milestone_id TEXT REFERENCES milestones(id) ON DELETE CASCADE,
    kind         TEXT NOT NULL CHECK (kind IN ('web','file')),
    label        TEXT NOT NULL DEFAULT '',
    target       TEXT NOT NULL CHECK (length(target) > 0),
    position     INTEGER NOT NULL
  );
  CREATE INDEX idx_links_project ON project_links(project_id, milestone_id, position);

  -- A template is read and written as a whole and never searched inside, so its milestones are
  -- kept as validated JSON rather than as more tables.
  CREATE TABLE project_templates (
    id         TEXT PRIMARY KEY,
    name       TEXT NOT NULL UNIQUE COLLATE NOCASE,
    structure  TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  ALTER TABLE tasks ADD COLUMN project_id TEXT REFERENCES projects(id) ON DELETE SET NULL;
  CREATE INDEX idx_tasks_project ON tasks(project_id);

  -- Project and milestone events carry their project, so a project's history survives a milestone
  -- being removed.
  ALTER TABLE activity_logs ADD COLUMN project_id TEXT;
  CREATE INDEX idx_activity_project ON activity_logs(project_id);
  `, // Phase 5: habits and their day-by-day check-ins.
  `
  -- A habit's schedule is one of four kinds; the columns that do not apply are NULL (or 0 for the
  -- weekday mask, bit 0 = Sunday ... bit 6 = Saturday).
  CREATE TABLE habits (
    id            TEXT PRIMARY KEY,
    name          TEXT NOT NULL CHECK (length(name) > 0),
    description   TEXT NOT NULL DEFAULT '',
    kind          TEXT NOT NULL CHECK (kind IN ('daily','weekdays','interval','weekly_count')),
    weekday_mask  INTEGER NOT NULL DEFAULT 0 CHECK (weekday_mask BETWEEN 0 AND 127),
    interval_days INTEGER CHECK (interval_days IS NULL OR interval_days BETWEEN 2 AND 365),
    weekly_target INTEGER CHECK (weekly_target IS NULL OR weekly_target BETWEEN 1 AND 7),
    start_date    TEXT NOT NULL,
    end_date      TEXT,
    created_at    TEXT NOT NULL,
    updated_at    TEXT NOT NULL,
    archived_at   TEXT,
    CHECK (end_date IS NULL OR end_date >= start_date),
    CHECK (kind <> 'weekdays' OR weekday_mask > 0),
    CHECK (kind <> 'interval' OR interval_days IS NOT NULL),
    CHECK (kind <> 'weekly_count' OR weekly_target IS NOT NULL)
  );

  -- One row per habit per day that was checked off or deliberately skipped. A scheduled day with no
  -- row is "missed", which is worked out when needed and never stored.
  CREATE TABLE habit_logs (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    habit_id   TEXT NOT NULL REFERENCES habits(id) ON DELETE CASCADE,
    log_date   TEXT NOT NULL,
    status     TEXT NOT NULL CHECK (status IN ('done','skipped')),
    note       TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE (habit_id, log_date)
  );
  CREATE INDEX idx_habit_logs_date ON habit_logs(log_date);
  `,
  `
  -- Phase 8: a repeating task can name the days of the week it repeats on (bit 0 = Sunday ...
  -- bit 6 = Saturday, 0 = every interval) and a date after which it stops repeating.
  ALTER TABLE tasks ADD COLUMN recurrence_days INTEGER NOT NULL DEFAULT 0
    CHECK (recurrence_days BETWEEN 0 AND 127);
  ALTER TABLE tasks ADD COLUMN recurrence_until TEXT;
  `,
  `
  -- Version 1.2: planned work time. A task has at most one block: the day, start and length the
  -- person set aside to work on it. This is separate from the deadline. A block goes with its task.
  CREATE TABLE task_blocks (
    task_id    TEXT PRIMARY KEY REFERENCES tasks(id) ON DELETE CASCADE,
    block_date TEXT NOT NULL,
    start_time TEXT NOT NULL,
    minutes    INTEGER NOT NULL CHECK (minutes BETWEEN 15 AND 720),
    updated_at TEXT NOT NULL
  );
  CREATE INDEX idx_task_blocks_date ON task_blocks(block_date);
  `,
];
