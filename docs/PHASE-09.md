# Phase 9: testing, security and optimization

## Delivered

Phase 9 adds no features. It audits and proves what Phases 1 to 8 built.

- **IPC security suite.** All 64 channels are checked against six kinds of untrusted page, ten kinds
  of hostile payload and file paths outside the backup folder. No defect was found: every channel
  already refused what it should.
- **System suite.** Restarts, notification recovery, database integrity, upgrades from every earlier
  schema version, backup and restore across all modules, and offline operation (23 tests).
- **Scale suite.** A database of 5,000 tasks with subtasks and reminders, 20 projects and 700 habit
  check-ins, with a time budget for each operation that the window or the main process runs
  (16 tests).
- **Whole-app Electron test.** Opens every page, links a task, milestone, project and habit, finds all
  of them from one search, and fails if Chromium's network log holds any outside address.
- **Security review.** `docs/SECURITY.md` documents the model: window settings, CSP, the IPC rules,
  how files are handled, and what the app does not do.
- **Code review.** An unused type (`ThemePreference`) was removed. A scan for unused exports, unused
  source files and unused dependencies found nothing else (entry files and type packages excepted).
- **One fix found while testing.** In a crowded month cell, a habit or milestone with no time could
  push a task's deadline behind "+1 more". Open deadlines now take the visible places first, and what
  is shown stays in day order.

## Measured

On 5,000 tasks (development machine, best of three): listing tasks 23 ms, searching 4 to 12 ms,
analytics for all time 6 ms, filtering and sorting in the window 22 to 28 ms, building every
calendar event 25 ms. Inserting 5,000 tasks takes 1.1 s. The task list the window loads is
2.2 MB. No optimization was needed beyond Phase 8's on-demand loading of Analytics and Backup, so
none was made; changing fast code without a measured problem would only add risk.

## Limits and honest caveats

- The window reloads all tasks after each change. That is fine at 5,000 tasks (2.2 MB) but would be
  the first thing to change for far larger databases.
- Verified on Linux only. The tray, the global shortcut, Start with Windows, native notifications
  and the installer cannot be exercised here. Steps for them are below.
- I tried to run an automated unused-code scanner (`knip`) for the review; the environment would not
  run it, so the unused-code review used my own scripts and reading instead.
- Colour contrast is not part of the automated accessibility check.

## Manual verification (Windows)

1. `npm ci`, `npm run check` (414 tests), `npm run test:e2e` (10 tests, about a minute).
2. `npm run package:dev`, then run `release/win-unpacked/ASCEND.exe`. Create a task, close the
   window with the X. The tray icon stays and the task's reminder still fires on time.
3. Quit from the tray, reopen: everything is as you left it.
4. Backup & Restore: create a backup, change a task, restore the backup. After the restart the
   change is gone. Restore the "before restore" copy: the change is back.
5. Turn Wi-Fi off and use the app for a few minutes. Nothing should complain or wait.
6. In a month with a crowded day, check that open tasks appear before habits.
7. `npm run dist` to build the installer. Install it, run it, then uninstall it. Your data folder
   (`%APPDATA%\ASCEND`) stays unless you delete it.

## Verified here

On Linux under a virtual display: type check, lint, format, 414 unit and component tests, 10
Electron tests (including the 45-second background reminder test), a packaged Linux build that
searches, loads Analytics and Backup on demand, starts with no outside request and keeps its data in
its own folder, a Windows `--dir` build, and a clean install from the zip (below).

## Files

Version is now 0.9.0. No new dependencies and no database change.

### Created

- `docs/PHASE-09.md`, `docs/SECURITY.md`, `docs/TESTING.md`
- `tests/unit/ipc-security.test.ts`, `tests/unit/system.test.ts`, `tests/unit/scale.test.ts`

### Modified

- `package.json`, `package-lock.json` (version)
- `README.md`, `docs/ARCHITECTURE.md`
- `src/renderer/src/features/calendar/events.ts`, `src/renderer/src/features/calendar/MonthView.tsx`
- `src/shared/settings.ts`
- `tests/e2e/app.spec.ts`, `tests/renderer/calendar.test.ts`

### Removed

None.

## Git (run these yourself)

Run all commands in the project folder. Phase 8 should already be merged into `main`.

### Create the phase branch, then add the files

```bash
git status
git switch main
git pull origin main
git switch -c phase-09/testing-optimization
```

`git status` should report a clean tree first. Extract `ascend-phase-09.zip` and copy the contents
of its `ascend` folder over your project folder, replacing files. The zip holds no `.git` folder and
nothing needs deleting. Then:

```bash
npm ci
npm run check
```

### A. Inspect the working tree

```bash
git status
git status --ignored
git diff --stat
git diff
```

`node_modules/`, `dist/`, `release/` and `test-results/` must appear only as ignored.

### B. Stage and commit

```bash
git add .
git status
git commit -m "test: implement phase 09 - testing, security review and optimization audit" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01C2EwZv3Md9jf1SchdUmpYK"
```

### C. Push the branch

```bash
git push -u origin phase-09/testing-optimization
```

### D. Open a pull request

On GitHub choose **Compare & pull request**. Set base to `main` and compare to
`phase-09/testing-optimization`. Title it "Phase 9: testing, security and optimization" and review
**Files changed**. For the description you can use:

```
Security and integrity review with new test suites (IPC security, restart, notification recovery,
database integrity, upgrades from every schema version, backup and restore, offline operation,
5,000-task scale, whole-app Electron journey), security and testing documentation, one calendar fix
that keeps open deadlines visible in crowded cells, and removal of one unused type. No new
features, dependencies or database changes.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01C2EwZv3Md9jf1SchdUmpYK
```

### E. Merge into main

Preferred: on the pull request choose **Merge pull request** > **Confirm merge**.

Alternative from the terminal (use one method, not both):

```bash
git switch main
git pull origin main
git merge --no-ff phase-09/testing-optimization
git push origin main
```

### F. Update your local main

```bash
git switch main
git pull origin main
git log --oneline -5
```

### G. Clean up, after confirming the merge

```bash
git branch -d phase-09/testing-optimization
git push origin --delete phase-09/testing-optimization
git fetch --prune
```

Skip the second command if GitHub already deleted the remote branch.

### If there are conflicts

1. `git switch phase-09/testing-optimization`, then `git pull origin main`.
2. `git status` lists the conflicted files. In each, keep the correct content and delete the
   `<<<<<<<`, `=======` and `>>>>>>>` markers.
3. For `package-lock.json`, resolve `package.json` first, then run `npm install`.
4. `npm run check`, then `git add <file>` for each resolved file, `git commit`, `git push`.

To back out before committing the merge: `git merge --abort`. Never force push or rewrite history.
