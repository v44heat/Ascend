# Phase 8: UX polish and productivity features

## Delivered

- **Global search (Ctrl K).** One box finds tasks (title, description and subtasks), projects,
  milestones, goals and habits, grouped by kind and opened where they live, as well as pages and
  actions. Every word you type must match, in any order. Titles that start with your text come
  first; finished and archived items come last.
- **Quick actions.** From the same box: New task, New project, New goal, New habit, Go to today on the
  calendar, Create a backup now, and Keyboard shortcuts. They work from any page.
- **Keyboard navigation.** Ctrl / shows every shortcut (also in the palette). In My Tasks, the Up and
  Down arrows, Home and End move between tasks and Enter opens one. A skip link jumps to the page, and
  focus moves to the page title after you change page.
- **Task repetition.** A weekly task can repeat on chosen weekdays (for example Mon and Thu), every
  week or every few weeks, and can stop after an end date. The editor previews the rule in words and
  the next three dates. Existing repeating tasks are unchanged.
- **Calendar.** Drag a deadline to another day, or focus it and press Alt with an arrow key (one day
  left or right, one week up or down). A toast says what moved and offers Undo. The moved item
  flashes briefly. Every day in the month view has a + to add a task on that day.
- **Project templates.** Duplicate any template (built in or your own), then rename it or change its
  description. The preview now shows each milestone's day, checklist size and dependencies.
- **Toasts.** Everywhere in the app. Repeats of the same message become a count (×3) instead of a
  stack, and messages slide out when dismissed.
- **Accessibility.** Page and dialog landmarks fixed, a labelled main region, a skip link, heading
  order on Analytics, and an automated axe check on every main page and three dialogs.
- **Animations.** A short flash on a moved deadline, toast exit, and a loading placeholder for pages
  that load on demand. All of it stops when the system asks for reduced motion.
- **Loading and rendering.** Analytics (with the charts) and Backup load the first time they are
  opened. Task rows no longer re-render unless their task changes. The task list shows 100 tasks at
  a time; a test renders a 600-task list.
- **Empty states.** My Tasks offers "New task" next to "Clear filters" when a view is empty, and the
  calendar offers a link to add a task when nothing has a date.

## How it works

Search runs in the main process as a parameterised query, so the renderer never holds the whole
database for it. Results are limited to six per kind and the box waits 150 ms after typing. Repeating
rules live in `src/shared/recurrence.ts`, which both the editor preview and the next-task logic use,
so what you see is what is created. Moving a deadline uses the normal task update, so reminders
counted from the due date move with it. See `docs/ARCHITECTURE.md`.

## Limits of this phase

- Search matches text, not meaning: no spelling tolerance. It shows six results per kind.
- Weekday repetition applies to weekly tasks only. Daily and monthly tasks keep their old rules.
- You can drag and move only deadlines of open tasks. Reminders, milestones and habit days are
  shown on the calendar but are changed where they live.
- A moved deadline that falls before the task's start date is refused, and the message says why.
- Colour contrast is not part of the automated accessibility check (it needs a real browser layout).
  Screenshots were reviewed in the dark theme only; the light theme uses the same components.
- Verified on Linux only. Windows verification is for you.

## Database

One migration (schema version 5): `recurrence_days` and `recurrence_until` on `tasks`. Before an
existing database is upgraded, ASCEND saves `ascend.db.before-v5` next to it. Backups made by Phase
7 restore and upgrade normally.

## Manual verification (Windows)

1. `npm ci`, `npm run check`. Everything should pass.
2. `npm run dev`. Your data is still there. A file called `ascend.db.before-v5` appears in your data
   folder.
3. Press **Ctrl K** and type part of a task, project, habit or milestone name. Choose it with the
   arrows and Enter: it opens. Type a word from a subtask: its task is found.
4. In the same box, run **New project**, **New goal**, **New habit** and **Create a backup now**.
   Each works from any page.
5. Press **Ctrl /**. The shortcut list opens; Esc closes it.
6. **My Tasks:** click a task title, then use Up, Down, Home and End. Enter opens the task.
7. Add a task due on a Monday, repeat Weekly, tick Mon and Thu, set an end date a month later. The
   editor shows the rule and the next dates. Complete the task: the next one is on the following
   Thursday. Complete it again until after the end date: no new task is created.
8. **Calendar:** drag a deadline to another day. A toast offers Undo and the task keeps its time. Use
   Undo. Focus a deadline with Tab and press Alt+Right, then Alt+Down. Hover a day: a + appears and
   opens a new task for that day.
9. **Goals & Projects > From template:** duplicate Software release. Edit the copy's name. Create a
   project from it. Remove the copy.
10. Cause the same error twice (for example restore a missing file). One message with ×2 shows.
11. Turn on **Reduce motion** in Windows (Settings > Accessibility > Visual effects > Animation
    effects off). Dialogs and toasts appear and disappear without movement.
12. Press Tab from a fresh window: **Skip to content** appears. Press Enter and focus lands on the
    page title.
13. `npm run test:e2e` reports 9 passing tests (the reminder test takes about a minute).

## Verified here

On Linux under a virtual display: type check, lint, format, 356 unit and component tests (including
recurrence rules, search ranking and escaping, template duplicate and rename, an axe check of every
main page and three dialogs, keyboard moves and drag and drop on the calendar), nine Electron tests
(including searching real records and saving weekday repetition), screenshots in dark and a small
window with no horizontal overflow and no console errors, an existing profile upgraded in place with
its data intact, a packaged Linux build that searches, loads Analytics and Backup on demand and makes
no network request, and a Windows `--dir` build.

## Known build warnings

Unchanged: `npm audit` reports advisories in `electron-builder` and the packages it uses to build the
app. Do not run `npm audit fix --force`. The build still reports one JavaScript chunk over 500 kB:
the main bundle (React, forms and icons, 580 kB). The charting library, previously the cause, now
loads separately (495 kB) and only when Analytics is opened.

## Files

Version is now 0.8.0. New development dependency: `axe-core`.

### Created

- `src/shared/recurrence.ts`, `src/shared/search.ts`
- `src/main/services/search-service.ts`
- `src/renderer/src/features/calendar/reschedule.ts`
- `src/renderer/src/features/search/ShortcutsDialog.tsx`
- `src/renderer/src/stores/overlays.ts`
- `tests/unit/recurrence.test.ts`, `tests/unit/search-service.test.ts`
- `docs/PHASE-08.md`

### Modified

- `package.json`, `package-lock.json` (version and `axe-core`)
- `README.md`, `docs/ARCHITECTURE.md`
- `src/main/`: `db/migrations.ts`, `index.ts`, `ipc/register.ts`,
  `repositories/project-repository.ts`, `repositories/task-repository.ts`,
  `services/project-service.ts`, `services/recurrence.ts`, `services/task-service.ts`
- `src/preload/index.ts`, `src/shared/ipc.ts`, `src/shared/projects.ts`, `src/shared/tasks.ts`
- `src/renderer/src/components/layout/`: `AppShell.tsx`, `Header.tsx`, `PageContent.tsx`,
  `Sidebar.tsx`, `TitleBar.tsx`
- `src/renderer/src/components/ui/`: `Card.tsx`, `Toaster.tsx`
- `src/renderer/src/features/analytics/AnalyticsPage.tsx`
- `src/renderer/src/features/calendar/`: `CalendarPage.tsx`, `EventChip.tsx`, `MonthView.tsx`,
  `WeekView.tsx`
- `src/renderer/src/features/habits/`: `DayDialog.tsx`, `HabitDialog.tsx`
- `src/renderer/src/features/projects/`: `GoalDialog.tsx`, `MilestoneEditor.tsx`,
  `ProjectDialog.tsx`, `ProjectsPage.tsx`, `TemplateDialogs.tsx`
- `src/renderer/src/features/reminders/RemindersPage.tsx`
- `src/renderer/src/features/search/`: `CommandPalette.tsx`, `commands.ts`
- `src/renderer/src/features/settings/shortcuts.ts`
- `src/renderer/src/features/tasks/`: `TaskEditor.tsx`, `TaskRow.tsx`, `TasksPage.tsx`, `form.ts`,
  `labels.ts`
- `src/renderer/src/lib/useShortcuts.ts`
- `src/renderer/src/stores/`: `calendar.ts`, `projectView.ts`, `projects.ts`, `tasks.ts`, `toasts.ts`
- `src/renderer/src/styles/index.css`
- `tests/e2e/app.spec.ts`, `tests/renderer/app.test.tsx`, `tests/unit/project-service.test.ts`

### Removed

None.

## Git (run these yourself)

Run all commands in the project folder. Phase 7 should already be merged into `main`.

### 1. Create the phase branch, then add the files

```bash
git status
git switch main
git pull origin main
git switch -c phase-08/ux-polish
```

`git status` should report a clean tree before you switch. Now extract `ascend-phase-08.zip` and
copy the contents of its `ascend` folder over your project folder, replacing files. The zip holds no
`.git` folder. Nothing needs deleting. Then:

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
git commit -m "feat: implement phase 08 - UX polish, global search and productivity features" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01C2EwZv3Md9jf1SchdUmpYK"
```

### C. Push the branch

```bash
git push -u origin phase-08/ux-polish
```

### D. Open a pull request

On GitHub, choose **Compare & pull request** (or Pull requests > New pull request). Set base to
`main` and compare to `phase-08/ux-polish`. Title it "Phase 8: UX polish and productivity features"
and review **Files changed**. For the description, you can use:

```
Global search across tasks, projects, milestones, goals and habits, quick actions, a shortcuts list
and task-list keyboard navigation, weekday repetition with an end date, calendar drag and keyboard
rescheduling with Undo, template duplicate and rename, toast counts, accessibility fixes with an
automated axe check, and on-demand loading of Analytics and Backup. One small migration (schema
version 5).

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01C2EwZv3Md9jf1SchdUmpYK
```

### E. Merge into main

Preferred: on the pull request, choose **Merge pull request** > **Confirm merge**.

Alternative from the terminal (use one method, not both):

```bash
git switch main
git pull origin main
git merge --no-ff phase-08/ux-polish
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
git branch -d phase-08/ux-polish
git push origin --delete phase-08/ux-polish
git fetch --prune
```

Skip the second command if GitHub already deleted the remote branch.

### If there are conflicts

1. `git switch phase-08/ux-polish`, then `git pull origin main`.
2. `git status` lists the conflicted files. In each, keep the correct content and delete the
   `<<<<<<<`, `=======` and `>>>>>>>` markers.
3. For `package-lock.json`, resolve `package.json` first, then run `npm install`.
4. `npm run check`.
5. `git add <file>` for each resolved file, `git commit`, `git push`.

To back out before committing the merge: `git merge --abort`. Never force push or rewrite history.
