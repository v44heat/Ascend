# Architecture

## Processes

```
Renderer (React, sandboxed)
   │  window.ascend            typed, named operations only
Preload (contextBridge)
   │  ipcRenderer.invoke
Main process
   ├─ ipc/            sender check → Zod validation → operation → safe result
   ├─ services/       business rules, one transaction per change
   ├─ repositories/   all SQL
   ├─ db/             connection, integrity check, migrations
   └─ scheduler, notifier, tray    reminders, with or without a window
          │
       ascend.db (SQLite)
```

## Layout

| Path                          | Contents                                               |
| ----------------------------- | ------------------------------------------------------ |
| `src/shared/`                 | IPC contract, Zod schemas, date helpers, CSP           |
| `src/main/`                   | App lifecycle, window, security, protocol, IPC         |
| `src/main/db/`                | Opening the database and its migrations                |
| `src/main/repositories/`      | Parameterised SQL, row mapping                         |
| `src/main/services/`          | Business rules                                         |
| `src/preload/`                | The restricted bridge                                  |
| `src/renderer/src/components` | Design system (`ui/`), shell (`layout/`), brand        |
| `src/renderer/src/features`   | One folder per application feature                     |
| `src/renderer/src/stores`     | Zustand stores (renderer cache and UI state)           |
| `src/renderer/src/styles`     | Colour, type and motion tokens                         |
| `tests/`                      | `unit/` (Node), `renderer/` (React), `e2e/` (Electron) |

## Security

- `contextIsolation` and `sandbox` on, `nodeIntegration` off, DevTools off when packaged.
- The renderer is served from `app://ascend/`, with path traversal refused.
- Content Security Policy: no remote content, no inline scripts and no network connections in
  production. The dev server policy is relaxed only for Vite's hot reload.
- Navigation away from the app, new windows, webviews and web permissions are denied.
- The Chromium spell checker is disabled because it downloads dictionaries from Google.
- Every IPC call verifies the sender's URL and validates its payload. Expected failures (not found,
  conflict) return a readable message. Other error text is logged in the main process and never
  returned to the renderer.
- The database is only reachable through named operations. All values are bound as SQL parameters.

See `docs/SECURITY.md` for the full security model and `docs/TESTING.md` for how it is tested.

## Adding an operation

1. Add the channel and types in `src/shared/ipc.ts`, and a Zod schema for its input.
2. Implement it in a service under `src/main/services/`, with SQL in a repository.
3. Register it in `src/main/ipc/register.ts`.
4. Expose it in `src/preload/index.ts`.

## Persistence

SQLite is the source of truth. The renderer keeps a copy for display and reads it again after every
change.

**Opening.** An existing database must pass `quick_check`. It runs in WAL mode with
`synchronous = FULL` and foreign keys on. A file that fails the check, or was written by a newer
version of ASCEND, is left untouched and the app explains why it cannot start.

**Migrations.** `db/migrations.ts` is an ordered list; the position in it is the database's
`user_version`. A released migration is never edited. Pending ones run in a single transaction.
Before an existing database is upgraded, a copy is written to `ascend.db.before-vN`. Phase 8 adds
the fifth entry (schema version 5): `recurrence_days` and `recurrence_until` on `tasks`.

**Tables.** `settings`, `categories`, `tasks`, `subtasks`, `task_completions`, `activity_logs`,
`reminders`, `notification_logs`. Later phases add their own (projects in Phase 4, habits in Phase 5).

**Deletion and history.** Deleting a task sets `deleted_at`, so it can be undone and its history
survives. Reopening a task marks its completion record reverted rather than removing it. Deleting a
category leaves its tasks uncategorised.

**Preferences.** Stored in the `settings` table, each value validated on its own. A `settings.json`
left by Phase 1 is imported once and renamed to `settings.json.imported`.

## Dates

Due and start dates are calendar days (`YYYY-MM-DD`) with an optional time (`HH:MM`), both in local
time, so a deadline does not move when the time zone changes. Moments such as "completed at" are UTC
timestamps.

A timed task is overdue once its time has passed; an untimed one once its day has ended.

## Repeating tasks

- Completing a repeating task creates the next occurrence, with the same subtasks unchecked.
- A task creates at most one successor, however often it is completed and reopened.
- Occurrences already in the past are skipped.
- Monthly tasks remember their day of the month: 31 January is followed by the end of February, then
  31 March.
- Reopening a task withdraws its successor if the successor has not been changed.
- A weekly task can repeat on chosen weekdays (`recurrence_days`, a bit mask with bit 0 = Sunday).
  With an interval of 2 or more, the weeks are counted from the week of the due date, Monday first.
- An optional end date (`recurrence_until`) stops the series: when the next date would be after it,
  no successor is created. The rule lives in `shared/recurrence.ts`, which the editor also uses to
  preview the next dates.

## Reminders

Reminders live in SQLite and are fired by the main process, never the renderer.

- **Model.** A reminder is either an offset before the deadline or a custom date and time. Its
  `fire_at` is a UTC timestamp. Status is `pending`, `fired` (waiting for attention) or `dismissed`.
  Snoozing returns it to `pending` with a new `fire_at`.
- **Scheduler** (`reminder-scheduler.ts`). One timer, set for the next due reminder and never longer
  than 30 seconds, plus a check on resume, unlock and any task or reminder change. Because the timer
  is short, a clock change or a sleep corrects itself.
- **Firing.** `ReminderService.collectDue` marks reminders fired and writes their log rows in one
  transaction, then the notifier is asked to show them. A crash between the two loses a toast, never
  duplicates one. Reminders for finished or deleted tasks are dismissed without a notification.
- **Missed.** A reminder more than five minutes late is logged as missed. This is how reminders
  that came due while the PC was off or asleep are recovered at startup.
- **Grouping.** Four or more due together become one notification.
- **Notifier** (`electron-notifier.ts`). Wraps Electron's `Notification`. If the system cannot show
  one, the failure is logged as `unavailable` and the reminder stays in the app.
- **Background** (`background.ts`, `tray.ts`). On window close ASCEND quits, hides to the tray or
  asks, according to the `backgroundMode` setting. It asks only when reminders are pending. The
  tray is created when first needed. `--hidden` (set by "Start with Windows") starts without a
  window.
- **IPC.** `reminders:snapshot`, `snooze`, `dismiss`, `dismiss-all`; events `reminders-changed` and
  `navigate`. The renderer shows a copy and reloads on `reminders-changed`.

## Calendar

Calendar events are derived in the renderer from tasks and their reminders (`calendar/events.ts`);
nothing about them is stored. Dates are local day keys, so a deadline never changes day. The view,
date and visible layers are held in memory only. Milestone deadlines are added the same way, from the
projects snapshot, as a third layer.

**Moving deadlines.** A deadline chip can be dragged to another day, or moved with Alt and the arrow
keys (one day left or right, one week up or down). Both call `useTasks.reschedule`, which saves the
task through the normal update path, so reminders that count from the due date follow it. The chip is
highlighted for a moment and a toast offers Undo. Done tasks, reminders, milestones and habit days
cannot be moved.

## Search and quick actions

`SearchService` (main process) runs one parameterised `LIKE` query for each of tasks (title,
description and subtasks), projects, goals, milestones and habits. Every word must match; titles that
start with the query rank first, finished and archived items rank last, and each kind returns at most
six results. `%` and `_` in the query are treated as plain characters. Deleted tasks are not found.
The palette waits 150 ms after typing, asks `search.query`, and ignores answers that arrive late.
Choosing a result opens it where it lives; quick actions are plain commands in
`features/search/commands.ts`. Overlays (palette and shortcut help) are held in `stores/overlays.ts`
so any shortcut, command or button can open them.

## Accessibility

- A skip link, a labelled `main`, and focus moved to the page title after each navigation.
- Dialogs trap focus, close on Escape and return focus. Dialog headers and footers are plain
  elements, so they are not announced as page landmarks.
- The task list can be walked with the arrow keys, Home and End; calendar chips have a keyboard
  alternative to dragging.
- Toasts are `status` or `alert` regions; repeated messages become a count instead of a stack.
- `axe-core` runs in the component tests over every main page and over the search, shortcut and task
  dialogs. Colour contrast needs a real layout engine and is not part of that check.
- Animations are short and are reduced to nothing when the system asks for reduced motion.

## Performance

Analytics (with Recharts) and Backup load when first opened, so the first download no longer carries
the charting library. Task rows are memoised and the list renders 100 tasks at a time.

## Goals, projects and milestones

- **Tables** (migration 4). `goals`, `projects` (optional `goal_id`), `milestones`,
  `milestone_checklists`, `milestone_dependencies`, `project_links` and `project_templates`, plus
  `tasks.project_id` (`ON DELETE SET NULL`) and `activity_logs.project_id`. Archive is an
  `archived_at` timestamp. A milestone is done when `completed_at` is set.
- **Progress** (`shared/progress.ts`, pure). Project progress is done ÷ total milestones, or done
  weight ÷ total weight when the project is weighted; rounded to one decimal; no milestones is 0.
  Goal progress is the mean of its non-archived projects. The main process and the interface use the
  same functions, so the numbers agree.
- **Dependencies.** Same-project only. Cycles and self-dependencies are always refused. Completing a
  milestone with open prerequisites, reopening one that a finished milestone relied on, or making a
  finished milestone wait for an open one raises a `CONFLICT` error unless the call carries
  `override: true`. Overrides are logged as `dependency_overridden`. The interface asks first, but
  the service is what enforces the rule.
- **Service shape.** `ProjectService` validates with the Zod schemas in `shared/projects.ts`, runs
  each change in one transaction, and returns the whole updated project. The renderer store reloads
  the snapshot after every change rather than patching it.
- **Links.** `links:open` takes a link id only. The main process loads the link, validates it again
  and either opens an `http(s)` address with `shell.openExternal` or reveals a file with
  `shell.showItemInFolder`. Files are never launched. Both actions sit behind the `LinkActions`
  interface so tests cannot open anything.
- **Templates.** The four built-in templates are code (`shared/templates.ts`, ids `builtin-*`).
  Saved templates keep their milestones as JSON in `project_templates.structure`, validated on write
  and read. Deadlines are day offsets from the chosen start date; dependencies are positions in the
  list. The trade-off is that templates cannot be queried by milestone, which nothing needs.
- **Tasks.** `projectId` on a task is optional. The service checks the project exists.

## Habits

- **Tables** (migration 5). `habits` holds the schedule as a `kind` (`daily`, `weekdays`, `interval`,
  `weekly_count`), a weekday bit mask (bit 0 is Sunday), `interval_days`, `weekly_target`, a start
  date and an optional end date, with `CHECK` constraints so a row cannot hold a schedule that
  does not match its kind. `habit_logs` has one row per habit per day (`UNIQUE (habit_id, log_date)`,
  `ON DELETE CASCADE`) with a status of `done` or `skipped` and a note.
- **A missed day is never stored.** It is a scheduled past day with no row, worked out when needed.
  Nothing creates a task, an activity entry or a notification for it.
- **Calculations** (`shared/habit-stats.ts`, pure). The main process and the interface use the same
  functions, as for project progress. Weeks start on Monday.
  - _Day state_: done, skipped, missed, due, upcoming or off (not scheduled).
  - _Streak_: a run of scheduled days that were all done. Unscheduled days do not break it, a
    skipped day is neutral, and today is neutral until it has passed. A times-a-week habit counts
    consecutive weeks that reached the target, and the current week counts once it is met.
  - _Completion_: done ÷ expected over a period. Skipped days and days after today are not expected,
    and a check-in on an unscheduled day never pushes a rate above 100%. A times-a-week habit
    expects its target for each week that touches the period.
- **Rules in the service** (`HabitService`). Earlier days can be filled in, but not the future,
  days before the start date or after the end date; skipping does not apply to a times-a-week habit.
  Editing a schedule does not rewrite history: old check-ins stay and are counted by the new
  schedule.
- **Renderer.** `useHabits` keeps a copy of the habits and every check-in, and re-reads after each
  change. `useHabitView` holds which habit is open, and whether the new-habit form was requested by
  Quick add.
- **Calendar.** Habit days are built only for the days on screen (`visibleRange`), because a habit
  repeats forever. A times-a-week habit appears on the days it was done.

## Analytics

- **Read-only, no migration.** `AnalyticsService.report({ from, to })` only reads. It composes
  `AnalyticsRepository` (task history), `ProjectService` (progress) and `HabitService` (check-ins)
  and returns one `AnalyticsReport`. Nothing is cached or stored, so a number can never drift from
  the records behind it.
- **History and "right now" are separate.** The range decides `daily`, `totals`, the habit rates
  and the milestones completed. `outstanding` (open, overdue, due today), `statuses` and the
  project comparison are the position at this moment and ignore the range. The page labels the two
  groups separately.
- **What counts.** A completion is a `task_completions` row that has not been reverted, on its
  local day. It is on time when that day is on or before the due date. Tasks with no due date are
  counted as completed but are neither on time nor late. History includes tasks that were later
  deleted; current views exclude them.
- **Range rules.** `to` is limited to today. `from: null` means the first record, falling back to
  the last 30 days, and the span is capped at 3660 days. The shared Zod schema
  (`shared/analytics.ts`) validates the range in the interface and again in the main process.
- **Aggregation.** `byWeek`, `byMonth` and `onTimeRate` are pure functions in `shared/analytics.ts`
  (weeks start on Monday). Charts (`features/analytics/Charts.tsx`, Recharts) take their colours
  from the theme variables, and each chart has a "Show the numbers" table with the same data.

## Desktop integration

- **Settings** (all in the `settings` table, validated by one strict Zod schema; a bad stored value
  falls back to its default on its own). Phase 7 adds accent colour, time and date format,
  notification switches, minimise to tray, remember window, keep on top, and the quick-add shortcut.
- **Global shortcut** (`main/shortcut.ts`). `QuickAddShortcutController` registers one of four
  offered combinations through an injected registry. If another program already holds it, the
  controller reports `blocked` and Settings says so, instead of pretending it works. Pressing it
  shows the window and sends the `new-task` navigation target, which opens the task editor.
- **Tray and minimise** (`background.ts`, `tray.ts`). Closing and minimising are separate choices.
  Minimising to the tray hides the window and creates the tray icon.
- **Window memory** (`window-state.ts`). Bounds and maximised state are saved to
  `window-state.json` (debounced) and restored only if enough of the window is still on a connected
  screen. A write failure is logged and never interrupts the app.
- **Notifications.** With Windows notifications off, the scheduler still records and shows the
  reminder in ASCEND and only skips the system notification. With task names hidden, a generic
  message is shown.
- **Accent and formats.** Accent is a `data-accent` attribute on `<html>` that overrides the theme
  variables for light and dark. Date and time formats are held in one module and read by the shared
  formatters; the settings store updates it before React draws.

## Backup and restore

- **Backups** (`main/backup/`). `VACUUM INTO` writes a consistent copy while the app runs, into
  `backups/ascend-backup-YYYYMMDD-HHMMSS.db`. A backup counts as made only after it has been opened
  and checked (`inspectBackup`).
- **Checking a file.** A candidate is copied to a temporary folder and opened read-only there, so
  checking never changes it. It must be a SQLite file, pass `quick_check`, contain the core tables,
  and not come from a newer schema. An older file is accepted and upgraded by the normal migrations
  after restoring.
- **Restoring never edits the open database.** `stageRestore` validates the file, saves a
  `before-restore` safety backup of the current data, and copies the file to `restore-pending.db`.
  The app then restarts. At startup, before the database opens, `applyPendingRestore` validates it
  again, keeps the old file as `ascend.db.replaced`, removes the old write-ahead log, and renames
  the staged file into place. If anything fails the current data stays and the person is told.
- **Paths.** The interface never supplies a free path to restore. Only files in the backup folder
  or files picked in a main-process dialog this session are accepted.
- **Health.** The existing start-up `quick_check` stays. The page adds a full `integrity_check` and
  `foreign_key_check`, and exports database information (size, schema version, row counts) as JSON.

## Design system

Colours are CSS variables in `styles/index.css`, defined once for light and once for `.dark`, and
exposed to Tailwind through `@theme`. Components use tokens (`bg-surface`, `text-muted`), never raw
colours. Green, amber and red are reserved for success, approaching and overdue states. Type uses
Segoe UI Variable, which ships with Windows 11 (Windows 10 falls back to Segoe UI), so nothing is
downloaded.

## Dependencies

Vite bundles the libraries used by the app into `dist/`, so they are `devDependencies`.
`better-sqlite3` is a native module: it stays in `dependencies`, is left out of the bundle, and is
unpacked from the app archive. It is built on Node-API and ships its binaries, so the same file
works under Node (tests) and Electron, and `npmRebuild` is off.

`.npmrc` sets `ignore-scripts=true`. Without it, `npm ci` runs `node-gyp rebuild` for
`better-sqlite3`, which needs Python and C++ build tools even though nothing has to be compiled. A
dependency added later that really needs its install script must be rebuilt by name with
`npm rebuild <name> --ignore-scripts=false`.

Forms use React Hook Form with the shared Zod schemas. Recharts is added with analytics in Phase 6. `axe-core` (development only) checks accessibility in
the component tests.

## Daily plan (version 1.2)

Planned time is one table, `task_blocks` (migration 6): at most one row per task, holding a day, a
start and a length, and deleted with its task. It is separate from the deadline, so planning a task
never changes when it is due. `main/services/block-service.ts` is the only writer.

The suggested order, today's timeline and the weekly review are not stored. `shared/planning.ts`
works them out from the tasks, planned time, habits and milestones each time a page is shown, so the
screens and the tests use the same rules. Today and Weekly Review (`features/today`,
`features/review`) only render that result; the Plan time dialog (`features/plan`) and the Day view
call the blocks store, which talks to the three `blocks:*` channels.
