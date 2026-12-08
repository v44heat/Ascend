# Phase 4: goals, projects and milestones

## Delivered

- **Goals, projects and milestones.** Create, edit, archive, restore and delete. A project can sit
  under a goal or stand alone. A goal has a colour and an optional target date.
- **Milestones** have a description, instructions, priority, deadline, weight, notes, links and a
  checklist of actions. Milestone order is shown with Up and Down buttons.
- **Dependencies.** A milestone can wait for other milestones in the same project. Waiting
  milestones show a lock. Breaking a dependency needs an explicit confirmation (see below).
- **Progress.** Project progress is completed milestones divided by all milestones. A project can
  instead be **weighted** (weights 1 to 10): completed weight divided by total weight. A goal's
  progress is the average of its projects. A project or goal with nothing in it is 0%, not 100%.
- **Project detail page** with a progress ring, counts, a milestone timeline, notes, links, history
  and the tasks linked to the project.
- **Templates.** Four built in (software release, research paper, learn a skill, event planning) and
  your own, saved from any project. Milestone deadlines are counted in days from the start date you
  choose.
- **Notes, links and file references.** Web links open in your browser. File references are
  _shown in Explorer_; ASCEND never runs them.
- **Archive and history.** Archived goals and projects move to the Archived tab and can be restored.
  Each project keeps a history of what changed, including overrides.
- **Calendar.** Milestone deadlines appear on the calendar as their own layer. Selecting one opens
  its project.
- **Overview.** The Goals card shows active goals, active projects, overall progress and a progress
  card for each project.
- **Tasks.** A task can optionally belong to a project (Project field in the task editor). The
  project page lists its tasks. Deleting a project keeps its tasks and unlinks them.

## Dependency rules

| Action                                                         | Result                                |
| -------------------------------------------------------------- | ------------------------------------- |
| Complete a milestone whose prerequisites are open              | Asks first; allowed with **override** |
| Reopen a milestone that a finished milestone relied on         | Asks first; allowed with **override** |
| Make a finished milestone wait for an open one                 | Asks first; allowed with **override** |
| Depend on itself, or create a loop (A waits for B waits for A) | Always refused                        |
| Depend on a milestone from another project                     | Refused                               |

The main process enforces these rules, not just the interface. Every override is written to the
project's history.

## Limits of this phase

- Progress counts milestones only. Linked tasks are listed but not counted.
- Milestone order is changed with Up and Down; there is no drag and drop.
- Archiving a goal does not change its projects. They appear under Archived and stop counting as
  active.
- A project is **active** while it is not archived, its goal is not archived, and it has an
  unfinished milestone. It is **complete** when it has at least one milestone and all are done.
- Templates keep milestones as validated JSON in one column, so a template cannot be queried by
  milestone. This is deliberate: templates are only ever read whole.
- Habits (Phase 5) and analytics (Phase 6) are still placeholders.
- Verified on Linux only. Windows verification is for you (below).

## Manual verification (Windows)

1. `npm ci`, `npm run check`. Everything should pass.
2. `npm run dev`. Your tasks are still there. `%APPDATA%\ASCEND-dev` now holds
   `ascend.db.before-v4`.
3. Open **Goals & Projects** (Ctrl 4). Select **New goal**, name it, save. Select **+ Project** on
   the goal, name it, save. The project page opens.
4. Select **Add milestone** three times: _Research_, _Write_ (waits for Research), _Publish_ (waits
   for Write). Give Research a checklist of two actions and a deadline a few days ahead.
5. _Write_ and _Publish_ show a lock and **Waiting**. Check off both Research actions: ASCEND offers
   **Mark milestone complete**. Use it. The ring reads 33%, and _Write_ becomes **Ready**.
6. Expand _Publish_ and select **Mark complete**. A dialog warns it is waiting for _Write_. Cancel:
   nothing changes. Try again and choose **Complete anyway**. The ring reads 67% and History records
   the override.
7. Reopen _Write_. A warning says _Publish_ relied on it. Cancel.
8. Edit _Research_ and make it depend on _Publish_. It is refused as a loop, with no override.
9. Edit the project, switch on weighted progress, and give _Publish_ weight 8. The ring changes.
10. Add a web link (`https://example.com`) to the project and select it: your browser opens. Add a
    file reference (`C:\Windows\notepad.exe`) and select it: Explorer opens with the file selected;
    Notepad does **not** start. A path that is not absolute, or an `ftp://` address, is rejected in
    the form.
11. Open **Calendar** (Ctrl 3). The milestone deadline shows as a green milestone chip; the
    **Milestones** layer button hides it. Select it: the project opens.
12. Press Ctrl N, create a task and set **Project**. It appears on the project page and as a badge
    on the task.
13. **From template**: choose _Research paper_, set a title and start date. The milestones and their
    deadlines appear. Use **Save as template** on your project, then create another from it.
14. Archive the project. It moves to **Archived**. Restore it. Delete a project: its tasks remain.
15. **Overview** (Ctrl 1): the Goals card shows the counts and each project's progress.
16. Switch to the light theme and shrink the window: no horizontal scrolling.
17. `npm run test:e2e` reports 4 passing tests (the reminder test takes about 40 seconds).
18. `npm run package:dev`, run `release\win-unpacked\ASCEND.exe`, and repeat steps 3 to 6.

## Verified here

On Linux under a virtual display: type check, lint, format, 196 unit and component tests, four
Electron tests, screenshots in dark, light and a small window with no horizontal overflow and no
console errors, a packaged Linux build that starts, creates a task and makes no network request, and
a Windows `--dir` build whose archive contains the compiled app and unpacked `better-sqlite3`.

## Known build warnings

Unchanged: `npm audit` reports advisories in `electron-builder` and the packages it uses to build the
app. Do not run `npm audit fix --force`.

## Database

Migration 4 adds `goals`, `projects`, `milestones`, `milestone_checklists`, `milestone_dependencies`,
`project_links` and `project_templates`, plus `tasks.project_id` (deleting a project sets it to
null) and `activity_logs.project_id`. Existing data is untouched. A copy of the database is written
to `ascend.db.before-v4` before the upgrade.

## Security notes

- A link is opened by **id**. The renderer never sends a path or address to open: the main process
  reads the saved link, checks it again, then opens `http(s)` addresses in the browser or reveals a
  file in Explorer. Other schemes and non-absolute paths are refused.
- All input is validated with Zod in the main process, and the context bridge exposes only named
  functions.

## Files

Removed: none. Version is now 0.4.0.

### Created

- `src/shared/progress.ts`, `src/shared/projects.ts`, `src/shared/templates.ts`
- `src/main/repositories/project-repository.ts`, `src/main/services/project-service.ts`,
  `src/main/link-actions.ts`
- `src/renderer/src/stores/projects.ts`, `src/renderer/src/stores/projectView.ts`
- `src/renderer/src/features/projects/`: `GoalDialog.tsx`, `Links.tsx`, `MilestoneEditor.tsx`,
  `MilestoneItem.tsx`, `ProgressRing.tsx`, `ProjectDetail.tsx`, `ProjectDialog.tsx`,
  `ProjectsPage.tsx`, `TemplateDialogs.tsx`, `model.ts`
- `src/renderer/src/features/overview/ProjectPanel.tsx`
- `tests/unit/progress.test.ts`, `tests/unit/project-service.test.ts`
- `docs/PHASE-04.md`

### Modified

- `package.json`, `package-lock.json` (version)
- `README.md`, `docs/ARCHITECTURE.md`
- `src/main/db/migrations.ts`, `src/main/index.ts`, `src/main/ipc/register.ts`
- `src/main/repositories/task-repository.ts`, `src/main/services/task-service.ts`
- `src/preload/index.ts`, `src/shared/ipc.ts`, `src/shared/tasks.ts`
- `src/renderer/src/components/layout/`: `AppShell.tsx`, `PageContent.tsx`, `QuickAdd.tsx`
- `src/renderer/src/features/calendar/`: `CalendarPage.tsx`, `EventChip.tsx`, `events.ts`
- `src/renderer/src/features/modules/modules.ts`
- `src/renderer/src/features/overview/OverviewPage.tsx`
- `src/renderer/src/features/tasks/`: `TaskEditor.tsx`, `TaskMeta.tsx`, `form.ts`
- `src/renderer/src/stores/calendar.ts`, `src/renderer/src/stores/taskView.ts`
- `tests/support.ts`, `tests/e2e/app.spec.ts`, `tests/renderer/app.test.tsx`,
  `tests/renderer/calendar.test.ts`, `tests/renderer/filters.test.ts`

## Git (run these yourself)

Run all commands in the project folder. Phase 3 should already be merged into `main`.

### 1. Create the phase branch, then add the files

```bash
git status
git switch main
git pull origin main
git switch -c phase-04/goals-projects
```

`git status` should report a clean tree before you switch. Now extract `ascend-phase-04.zip` and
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
git commit -m "feat: implement phase 04 - goals, projects and milestones" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01C2EwZv3Md9jf1SchdUmpYK"
```

### C. Push the branch

```bash
git push -u origin phase-04/goals-projects
```

### D. Open a pull request

On GitHub, choose **Compare & pull request** (or Pull requests > New pull request). Set base to
`main` and compare to `phase-04/goals-projects`. Title it "Phase 4: goals, projects and milestones"
and review **Files changed**. For the description, you can use:

```
Goals, projects and milestones with checklists, dependencies that need an explicit override,
weighted or equal progress, templates, notes, links and file references, archive and history,
calendar milestone events, overview cards and optional task-to-project links.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01C2EwZv3Md9jf1SchdUmpYK
```

### E. Merge into main

Preferred: on the pull request, choose **Merge pull request** > **Confirm merge**.

Alternative from the terminal (use one method, not both):

```bash
git switch main
git pull origin main
git merge --no-ff phase-04/goals-projects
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
git branch -d phase-04/goals-projects
git push origin --delete phase-04/goals-projects
git fetch --prune
```

Skip the second command if GitHub already deleted the remote branch.

### If there are conflicts

1. `git switch phase-04/goals-projects`, then `git pull origin main`.
2. `git status` lists the conflicted files. In each, keep the correct content and delete the
   `<<<<<<<`, `=======` and `>>>>>>>` markers.
3. For `package-lock.json`, resolve `package.json` first, then run `npm install`.
4. `npm run check`.
5. `git add <file>` for each resolved file, `git commit`, `git push`.

To back out before committing the merge: `git merge --abort`. Never force push or rewrite history.
