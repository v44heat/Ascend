# Phase 2: database and task management

## Delivered

- SQLite through better-sqlite3, with versioned migrations, an integrity check and a repository layer
- Tasks: create, edit, delete with Undo, complete, reopen, cancel
- Priorities, statuses, start date, due date and time, subtasks
- Daily, weekly and monthly repetition with an interval
- Categories with colours: create, rename, recolour, delete
- Search across titles, descriptions and subtasks; filters by status, priority and category
- Sorting by deadline, priority, newest and oldest
- Open, Today, Upcoming, Overdue, Completed and All views
- Board view with drag and drop, plus a status menu on each card for keyboard use
- Completion history and a per-task activity history
- Overview panels driven by your tasks, and deadline markers on the day timeline
- Preferences moved into the database, including a default priority and the list or board choice
- Ctrl N to add a task, Ctrl Enter to save it

## Limits of this phase

- Reminders arrive in Phase 3.
- Linking tasks to projects arrives with projects in Phase 4.
- The weekly completions chart is a simple bar display. Recharts arrives with analytics in Phase 6.
- A deleted task can be restored only from the Undo message. There is no deleted-items screen.
- The Overview layout cannot yet be rearranged.
- Search filters and sort order reset when the app restarts.

## Manual verification (Windows)

1. `npm ci`, then `npm run check`. Everything should pass.
2. `npm run dev`. If you ran Phase 1, your theme and sidebar choice are still applied, and
   `%APPDATA%\ASCEND-dev` now holds `ascend.db` and `settings.json.imported`.
3. Press Ctrl N. Save with an empty title: an error appears. Add a title, priority Critical, today's
   date and two subtasks, then press Ctrl Enter.
4. Open **Tasks**. Expand the subtasks and tick one.
5. Add a task due yesterday. It appears under **Overdue** in red.
6. Add a task due today that repeats weekly, then complete it. A copy due in seven days appears.
   Choose **Undo**: the original is open again and the copy is gone.
7. Delete a task, confirm, then choose **Undo**. It returns.
8. Open **Categories**, add two, and assign one to a task. Filter by it. Delete it: the filter
   clears and the task remains, uncategorised.
9. Search for a word that appears only in a subtask. Try each filter and sort order.
10. Switch to **Board** and drag a card between columns. Change another with its status menu.
11. Open a task. Its history lists what happened. Change something and press Escape: ASCEND asks
    before discarding.
12. Close the app and run `npm run dev` again. Tasks, categories and the board choice are unchanged.
13. Check Overview in the dark and light themes, and at the minimum window size.
14. `npm run package:dev`, then run `release\win-unpacked\ASCEND.exe`. Create a task, restart the
    app, and confirm it is still there. The packaged app uses `%APPDATA%\ASCEND`.
15. `npm run test:e2e` should report 2 passing tests.

## Known build warnings

`npm audit` reports advisories in `electron-builder` and the packages it uses to build the app.
`npm audit --omit=dev` reports none for what ships as a dependency. Do not run
`npm audit fix --force`: it replaces electron-builder with an older major version. Libraries bundled
into the app are listed as development dependencies, so use plain `npm audit` to see them too.

## Files

Removed: none.

### Created

```
.npmrc
docs/PHASE-02.md
src/main/db/database.ts
src/main/db/migrations.ts
src/main/errors.ts
src/main/repositories/activity-repository.ts
src/main/repositories/category-repository.ts
src/main/repositories/settings-repository.ts
src/main/repositories/task-repository.ts
src/main/services/category-service.ts
src/main/services/recurrence.ts
src/main/services/task-service.ts
src/renderer/src/components/ui/Field.tsx
src/renderer/src/features/overview/TaskPanels.tsx
src/renderer/src/features/tasks/CategoryManager.tsx
src/renderer/src/features/tasks/CompleteToggle.tsx
src/renderer/src/features/tasks/TaskBoard.tsx
src/renderer/src/features/tasks/TaskEditor.tsx
src/renderer/src/features/tasks/TaskGate.tsx
src/renderer/src/features/tasks/TaskHistory.tsx
src/renderer/src/features/tasks/TaskMeta.tsx
src/renderer/src/features/tasks/TaskRow.tsx
src/renderer/src/features/tasks/TaskToolbar.tsx
src/renderer/src/features/tasks/TasksPage.tsx
src/renderer/src/features/tasks/filters.ts
src/renderer/src/features/tasks/form.ts
src/renderer/src/features/tasks/labels.ts
src/renderer/src/stores/taskView.ts
src/renderer/src/stores/tasks.ts
src/shared/dates.ts
src/shared/tasks.ts
tests/renderer/filters.test.ts
tests/support.ts
tests/unit/database.test.ts
tests/unit/task-service.test.ts
```

### Modified

```
README.md
docs/ARCHITECTURE.md
electron-builder.yml
package-lock.json
package.json
src/main/index.ts
src/main/ipc/create-handler.ts
src/main/ipc/register.ts
src/main/services/settings-service.ts
src/preload/index.ts
src/renderer/src/components/layout/AppShell.tsx
src/renderer/src/components/layout/PageContent.tsx
src/renderer/src/components/layout/QuickAdd.tsx
src/renderer/src/components/ui/Dialog.tsx
src/renderer/src/components/ui/Toaster.tsx
src/renderer/src/features/about/AboutPage.tsx
src/renderer/src/features/modules/modules.ts
src/renderer/src/features/overview/DayHorizon.tsx
src/renderer/src/features/overview/OverviewPage.tsx
src/renderer/src/features/search/CommandPalette.tsx
src/renderer/src/features/search/commands.ts
src/renderer/src/features/settings/SettingsPage.tsx
src/renderer/src/features/settings/shortcuts.ts
src/renderer/src/lib/useShortcuts.ts
src/renderer/src/stores/toasts.ts
src/renderer/src/styles/index.css
src/shared/ipc.ts
src/shared/settings.ts
tests/e2e/app.spec.ts
tests/renderer/app.test.tsx
tests/unit/settings-service.test.ts
tsconfig.base.json
tsconfig.node.json
tsconfig.web.json
vite.electron.ts
```

## Git (run these yourself)

Run all commands in the project folder. Phase 1 should already be merged into `main`.

### 1. Create the phase branch, then add the files

```bash
git status
git switch main
git pull origin main
git switch -c phase-02/task-management
```

`git status` should report a clean tree before you switch. Now extract `ascend-phase-02.zip` and
copy the contents of its `ascend` folder over your project folder, replacing files. The zip holds no
`.git` folder. Then:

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
git commit -m "feat: implement phase 02 - task management" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01C2EwZv3Md9jf1SchdUmpYK"
```

### C. Push the branch

```bash
git push -u origin phase-02/task-management
```

### D. Open a pull request

On GitHub, choose **Compare & pull request** (or Pull requests > New pull request). Set base to
`main` and compare to `phase-02/task-management`. Title it "Phase 2: database and task management"
and review **Files changed**. For the description, you can use:

```
SQLite persistence with migrations, task and category management, subtasks, repetition,
search and filters, list and board views, and completion history.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01C2EwZv3Md9jf1SchdUmpYK
```

### E. Merge into main

Preferred: on the pull request, choose **Merge pull request** > **Confirm merge**.

Alternative from the terminal (use one method, not both):

```bash
git switch main
git pull origin main
git merge --no-ff phase-02/task-management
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
git branch -d phase-02/task-management
git push origin --delete phase-02/task-management
git fetch --prune
```

Skip the second command if GitHub already deleted the remote branch.

### If there are conflicts

1. `git switch phase-02/task-management`, then `git pull origin main`.
2. `git status` lists the conflicted files. In each, keep the correct content and delete the
   `<<<<<<<`, `=======` and `>>>>>>>` markers.
3. For `package-lock.json`, resolve `package.json` first, then run `npm install`.
4. `npm run check`.
5. `git add <file>` for each resolved file, `git commit`, `git push`.

To back out before committing the merge: `git merge --abort`. Never force push or rewrite history.
