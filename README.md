# ASCEND

An offline-first personal productivity and life management app for Windows. No account, no cloud
service, no telemetry.

**Status:** version 1.2.0 (the ten build phases are complete; 1.0.0 was the first production release). Adds a Today page with a suggested order, time-blocking on the calendar and a Weekly Review, on top of opt-in update checks from GitHub releases. Tasks, a calendar, Windows reminders, goals and projects, habits,
analytics, desktop integration, backup and restore, search and keyboard polish, and a tested, security-reviewed core work, stored in a
local SQLite database.

## Install

Download `ASCEND-Setup-<version>.exe` from the latest GitHub release, run it, choose a folder (the default is
`%LOCALAPPDATA%\Programs\ASCEND`) and finish. No administrator rights are needed. Windows
SmartScreen may warn on the first run because the installer is not code-signed: choose **More info**,
then **Run anyway**, after checking the file against `SHA256SUMS.txt` from the same release.

- **Upgrade:** use **Settings, Updates, Check for updates**, or run a newer installer. Either way the
  program is replaced and your data is kept. The first start migrates the database and keeps a copy
  of the old one next to it (`ascend.db.before-vN`). ASCEND never checks by itself unless you turn
  on **Check when ASCEND starts**, and it never installs without your choice. See
  [docs/UPDATES.md](docs/UPDATES.md).
- **Uninstall:** Settings, Apps, ASCEND, Uninstall. Your data in `%APPDATA%\ASCEND` stays, so a later
  install picks up where you left off. Delete that folder yourself to remove everything.

See [docs/RELEASE.md](docs/RELEASE.md) for building, testing and publishing a release.

## What works now

- Tasks with priority, status, category, start date, due date and time, subtasks and repetition
- List view with Open, Today, Upcoming, Overdue, Completed and All, plus search, filters and sorting
- Board view with drag and drop between statuses, and a keyboard alternative
- Complete, reopen, delete with Undo, and a history for each task
- Overview with today's counts, priorities, deadlines, weekly completions and recent activity
- Month, week and day calendar with task deadlines and reminders
- Several reminders per task, Windows notifications from the background, snooze, dismiss and history
- Optional run in the system tray, so reminders arrive with the window closed
- Goals, projects and milestones with checklists, dependencies, equal or weighted progress,
  templates, notes, links, archive and history; milestone deadlines on the calendar
- Optional link from a task to a project; project progress cards on the overview
- Habits with daily, certain-day, every-few-days and times-a-week schedules, daily check-ins,
  streaks, a habit calendar, weekly completion and a record of missed days; habits on the calendar
  and overview
- Analytics from your real records, over 7, 30 or 90 days, this year, all time or a custom range:
  weekly, monthly and daily completion, on-time rate, task status, project comparison and habit
  consistency, with what happened in the range kept apart from what is outstanding right now
- Backup and restore: timestamped, validated backups, a safety copy before every restore, database
  health checks and exportable database information
- Desktop integration: minimise to the tray, start with Windows, a system-wide quick-add shortcut,
  remembered window position, and notification choices (on or off, hide task names)
- Search everything with Ctrl K: tasks (including subtasks and descriptions), projects, milestones,
  goals and habits, plus pages and quick actions (new project, goal or habit, today on the calendar,
  create a backup now, keyboard shortcuts). Ctrl / lists every shortcut
- Repeat a task on chosen weekdays, with an optional end date and a preview of the next dates
- Calendar: drag a deadline to another day or move it with Alt and the arrow keys, with Undo; add a
  task straight onto a day
- Arrow-key movement through the task list, a skip link, and focus that follows page changes
- Project templates you can duplicate (built in or your own), rename and describe, with a milestone
  preview showing days, checklists and dependencies
- Dark, light and system themes, five accent colours, and 12 or 24-hour time and date formats

## Reminders and the PC being off

ASCEND shows reminders itself, so it has to be running. With the window closed it can keep running in
the system tray (choose this on the Reminders page). **No reminder can appear while the PC is off,
asleep or hibernating.** ASCEND lists what it missed the next time it runs. Windows Focus Assist may
hold notifications back; they still wait in ASCEND.

## Requirements

- Windows 10 or 11
- Node.js 22.12 or newer (LTS) and npm
- Git
- Internet access once, to install dependencies and download Electron. The app itself runs offline.

No C++ build tools are needed: the SQLite library ships a ready-made Windows binary, and `.npmrc`
turns off dependency install scripts so npm does not try to compile it. Electron itself downloads the
first time the app is run.

## Commands

| Command                     | Purpose                                                 |
| --------------------------- | ------------------------------------------------------- |
| `npm ci`                    | Install the exact locked dependencies                   |
| `npm run dev`               | Run with hot reload (uses port 5173)                    |
| `npm start`                 | Build, then run the production bundle                   |
| `npm run check`             | Type check, lint, format check and unit/component tests |
| `npm run test:e2e`          | Build, then run the Playwright Electron tests           |
| `npm run package:dev`       | Create an unpacked app in `release/win-unpacked/`       |
| `npm run dist`              | Build the Windows installer in `release/`               |
| `npm run release:checksums` | Write `release/SHA256SUMS.txt` for the installer        |
| `npm run format`            | Apply Prettier                                          |

## Keyboard shortcuts

| Keys       | Action                                                                 |
| ---------- | ---------------------------------------------------------------------- |
| Ctrl K     | Search pages and actions                                               |
| Ctrl N     | Add a task                                                             |
| Ctrl Enter | Save the task being edited                                             |
| Ctrl B     | Collapse or expand the sidebar                                         |
| Ctrl 1 – 9 | Open a main page, in sidebar order                                     |
| Ctrl ,     | Open Settings                                                          |
| Ctrl Alt A | Add a task from any program (can be changed or turned off in Settings) |

## Data location

| How it runs                  | Database                         |
| ---------------------------- | -------------------------------- |
| Development (`dev`, `start`) | `%APPDATA%\ASCEND-dev\ascend.db` |
| Packaged app                 | `%APPDATA%\ASCEND\ascend.db`     |

While ASCEND is running, `ascend.db-wal` and `ascend.db-shm` sit beside the database. To copy your
data by hand, close ASCEND first. Use **Backup & Restore** in the app to make backups instead.

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Security](docs/SECURITY.md)
- [Testing](docs/TESTING.md)
- [Release guide](docs/RELEASE.md)
- [Updates and signing](docs/UPDATES.md)
- [Version 1.1: signing and updates](docs/VERSION-1.1.md)
- [Version 1.2: daily plan and weekly review](docs/VERSION-1.2.md)
- [Changelog](CHANGELOG.md)
- [Phase 1: foundation and design system](docs/PHASE-01.md)
- [Phase 2: database and task management](docs/PHASE-02.md)
- [Phase 3: calendar and reminders](docs/PHASE-03.md)
- [Phase 4: goals, projects and milestones](docs/PHASE-04.md)
- [Phase 5: habit tracking](docs/PHASE-05.md)
- [Phase 6: analytics](docs/PHASE-06.md)
- [Phase 7: desktop integration, backup and restore](docs/PHASE-07.md)
- [Phase 8: UX polish and productivity](docs/PHASE-08.md)
- [Phase 9: testing, security and optimization](docs/PHASE-09.md)
- [Phase 10: production build and release](docs/PHASE-10.md)
