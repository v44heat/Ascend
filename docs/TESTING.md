# Testing

Run everything with `npm run check` (type check, lint, format check and all unit and component tests),
then `npm run test:e2e` (builds the app and drives the real Electron window; the reminder test takes
about a minute).

## What is covered

- **Unit tests (`tests/unit`)** run the real services over a real SQLite database. They cover each
  module on its own, and these cross-cutting suites:
  - `system.test.ts`: restarts, notification recovery, database integrity, upgrades and backups.
  - `ipc-security.test.ts`: the whole IPC surface against untrusted senders and hostile input.
  - `scale.test.ts`: speed with 5,000 tasks, a long habit history and 20 projects.
  - `security.test.ts`: sender trust, CSP, asset paths.
- **Component tests (`tests/renderer`)** render the real app in jsdom, over a bridge that calls the
  real main-process services, so a click goes through the same validation and database as in the
  app. They include an `axe-core` accessibility check of every main page and three dialogs.
- **Electron tests (`tests/e2e`)** start the packaged build output with a temporary data folder and
  restart it to prove data survives. One test opens every page, searches every kind of record and
  records the network log, which must contain no outside address, and checks that a development
  copy says it cannot update.

## What each Phase 9 requirement is tested by

- **Database integrity.** After a workload that touches every module, `integrity_check` is `ok` and
  `foreign_key_check` is empty. Rows that break a rule (a bad weekday mask, an empty title, a time
  without a date, a completed task without a completion time, a subtask without a task) are refused
  by the database itself. A failed multi-step change leaves nothing half written. An uncommitted
  transaction vanishes on restart. A truncated or overwritten file is refused and left exactly as it
  was.
- **Upgrades.** For every earlier schema version, a database is created at that version with real
  rows, opened by the current code, and checked: data intact, a `before-vN` copy kept, new rules
  working.
- **Restart behaviour.** Every module's visible state is identical after one restart and after five.
  A copy of the files taken without closing the database (a killed process) recovers the last write.
- **Notification recovery.** What came due while ASCEND was closed is reported once, grouped, and not
  again after another restart, yet stays waiting for a decision. A snoozed reminder survives a
  restart and fires only when its time ends. A reminder that fired before a kill is not announced
  twice. Without Windows notifications it is still kept inside ASCEND. Reminders of completed or
  deleted tasks stay quiet.
- **Offline operation.** The whole workload runs with `fetch`, `XMLHttpRequest` and `WebSocket`
  replaced by functions that throw, and the Electron journey test fails on any non-local address in
  Chromium's network log. The app needs no account or telemetry (there are none in the code). Its one
  optional network feature, the update check, is off by default and is tested in the section below.
- **Backup and restore.** Every module is restored exactly as it was at backup time, the safety copy
  brings later changes back, an older backup is upgraded after restoring, and a newer one is
  refused with the current data untouched.
- **IPC security.** See `docs/SECURITY.md`.
- **Modules together.** The journey test links a task to a project, a milestone to the calendar and
  a habit, then finds all of them from one search.

## Performance budgets

`scale.test.ts` fails if any of these exceed their budget on 5,000 tasks: listing tasks (400 ms),
searching (100 ms), analytics for all time (400 ms), filtering and sorting in the window (150 ms),
building every calendar event (150 ms). Measured on the development machine they run in 0.1 to 30 ms.

## Not covered here

Windows-only behaviour (the tray, the system-wide shortcut, Start with Windows, native
notifications, the installer) cannot run on Linux. `docs/PHASE-09.md` lists the manual steps.
Colour contrast is judged by eye, because jsdom has no layout engine.

## Version 1.1: updates and release files

- **Update service (`tests/unit/updater.test.ts`).** Starts idle and loads nothing; an unavailable
  copy refuses every action; a check never downloads; progress is whole numbers from 0 to 100; a
  failed check or download becomes a plain sentence and can be retried; a downloaded update survives
  another check; install is refused out of order, backs up first and does not run when the backup
  fails; error text never carries addresses or paths.
- **GitHub driver (`tests/unit/update-driver.test.ts`).** Over a stand-in for `electron-updater`:
  automatic download, automatic install on quit, pre-releases and downgrades are all switched off,
  progress is forwarded, and install is silent and restarts ASCEND.
- **Channels (`tests/unit/ipc-security.test.ts`).** The four update channels refuse any payload and
  any untrusted page, and walk check, download, install in order.
- **Setting and window (`settings-service.test.ts`, `tests/renderer/app.test.tsx`).** The check is off
  by default and for older databases; the Updates card, the sidebar badge, the two-step install and
  the plain error message are exercised in the real app, with an accessibility check.
- **Release files (`tests/unit/release.test.ts`).** The GitHub project in the build settings, no
  upload by the build, and `npm run release:verify` catching a missing or mismatched installer,
  `latest.yml`, blockmap or checksum.

**Not testable here.** The real download and install need an installed Windows copy and a real
GitHub release. Steps are in `docs/UPDATES.md`.
