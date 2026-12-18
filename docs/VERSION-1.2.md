# Version 1.2: daily plan and weekly review

The second release after the ten build phases. It is not a numbered phase; the branch below follows the same pattern.

## Delivered

- **Today** (Ctrl 1, and the page ASCEND opens on). Overdue, due-today and planned tasks in a suggested order with a one-line reason each ("Overdue by 3 days", "Due at 17:00", "Planned 15:00-16:30", "Critical, due tomorrow"); an "Up next" strip; today's timeline of planned time, timed deadlines and reminders, with a warning where planned blocks overlap; the habits still open (checked off in place); milestones due or late; a banner that leads to the Weekly Review when tasks have slipped.
- **Plan time.** A task can be given a day, a start and a length (15 minutes to 12 hours, never past midnight), separate from its deadline. One block per task. From Today or the Weekly Review use **Plan time**; in the calendar's Day view drag a task from the "To plan" strip onto an hour, drag a block to move it, or use Alt with the arrow keys (up and down 30 minutes, left and right one day) and Delete to remove it. Every change offers Undo. Overlaps are flagged and allowed.
- **Weekly Review** (Ctrl 9). The last seven days: tasks finished and added, what slipped (move one task, or all of them, to today, tomorrow or next Monday, with one Undo; mark done; cancel), planned time that went unused (plan it again today, or remove it), habits for the week, and the week ahead with a Plan time button on unplanned deadlines.
- **Calendar.** A **Planned time** layer; blocks show as chips in the Day, Week and Month views.
- **Navigation.** Today is first in the sidebar; Overview moves to Ctrl 2 and the others shift down one, to Weekly Review on Ctrl 9. The Settings shortcut list says so.
- **Database version 6** adds `task_blocks`. A copy of the database is kept as `ascend.db.before-v6` before the upgrade. Three new IPC channels (71 in all). No new dependencies.
- The plan is worked out, not stored: `src/shared/planning.ts` computes the order, timeline and review from tasks, planned time, habits and milestones each time.

## Limits and honest caveats

- **Verified on Linux only.** The installer is still not built here (Wine crashes in this sandbox, see `docs/PHASE-10.md`), so the Windows build, installer upgrade from 1.1.0 and the real update from 1.1.0 are for you to run.
- **No reminders for planned time.** A block does not notify you when it starts. That would be a natural next step.
- **One block per task**, and a block cannot cross midnight. Splitting work over several sessions means moving the block.
- **Dragging is checked with simulated drops** in the component tests, and by hand-written keyboard alternatives; a real mouse drag in the Windows build is on the manual list below.
- **The suggested order is a fixed set of rules** (see `shared/planning.ts`), not a learned one. It cannot know that a task is big.
- **The week is the last seven days**, not Monday to Sunday, so the review reads the same on any day you open it.
- Recurring tasks are unchanged from before; this release does not add new recurrence rules.
- `npm audit` still lists advisories in the build tooling. Do not run `npm audit fix --force`.

## Manual verification (Windows)

1. `npm ci`, `npm run check` (520 tests), `npm run test:e2e`.
2. Start the app: it opens on **Today**. Add three tasks (one overdue, one due today, one due tomorrow marked critical) and check the order and reasons.
3. Press **Plan time** on one; it appears on the timeline and in the calendar's Day view.
4. In the Day view, drag a task from "To plan" onto an hour with a real mouse; drag the block to another hour; focus it and use Alt+Down, Alt+Right and Delete.
5. Plan two overlapping blocks and confirm the warning on the dialog and on Today.
6. Open **Weekly Review**: move one slipped task to tomorrow, then use **All to today** and press Undo once.
7. Put a 1.1.0 database in place, start 1.2.0, confirm your data and `ascend.db.before-v6`.
8. `npm run dist`, `npm run release:checksums`, `npm run release:verify`, then follow `docs/RELEASE.md`.

## Verified here

On Linux under a virtual display: type check, lint, format check and 520 unit and component tests; the Electron suite (10 tests); the packaged Linux build (search, lazy pages, no outside requests); the install, upgrade, uninstall and reinstall life cycle, including a version 4 profile migrating to 6 with a `before-v6` copy; screenshots of Today, the Weekly Review, the Day view and the Plan time dialog; and a clean install from the zip.

## Files

### Created

- `src/shared/blocks.ts`, `src/shared/planning.ts`
- `src/main/repositories/block-repository.ts`, `src/main/services/block-service.ts`
- `src/renderer/src/stores/blocks.ts`, `src/renderer/src/stores/planView.ts`
- `src/renderer/src/features/today/TodayPage.tsx`
- `src/renderer/src/features/review/ReviewPage.tsx`
- `src/renderer/src/features/plan/PlanDialog.tsx`, `src/renderer/src/features/plan/usePlanInput.ts`
- `tests/unit/blocks.test.ts`, `tests/unit/planning.test.ts`, `tests/unit/block-service.test.ts`
- `docs/VERSION-1.2.md`, `docs/RELEASE-NOTES-1.2.0.md`

### Modified

- `package.json`, `package-lock.json` (1.2.0), `CHANGELOG.md`, `README.md`
- `docs/ARCHITECTURE.md`, `docs/RELEASE.md`, `docs/SECURITY.md`, `docs/TESTING.md`, `scripts/verify-lifecycle.mjs`
- `src/main/db/migrations.ts`, `src/main/index.ts`, `src/main/ipc/register.ts`, `src/preload/index.ts`, `src/shared/ipc.ts`
- `src/renderer/src/navigation.ts`, `stores/navigation.ts`, `stores/calendar.ts`, `components/layout/AppShell.tsx`, `components/layout/PageContent.tsx`, `features/settings/shortcuts.ts`
- `src/renderer/src/features/calendar/CalendarPage.tsx`, `DayView.tsx`, `EventChip.tsx`, `events.ts`, `reschedule.ts`
- `tests/e2e/app.spec.ts`, `tests/renderer/app.test.tsx`, `tests/renderer/calendar.test.ts`, `tests/unit/database.test.ts`, `tests/unit/ipc-security.test.ts`

### Removed

None.

## Git (run these yourself)

Run all commands in the project folder. Version 1.1.0 should already be merged into `main`.

### Create the branch, then add the files

```bash
git status
git switch main
git pull origin main
git switch -c feature/v1.2-daily-plan
```

`git status` should report a clean tree first. Extract `ascend-v1.2.zip` and copy the contents of its `ascend` folder over your project folder, replacing files. The zip holds no `.git` folder and nothing needs deleting. Then:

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

`node_modules/`, `dist/`, `release/` and `test-results/` must appear only as ignored. `package-lock.json` should change only in its version lines.

### B. Stage and commit

```bash
git add .
git status
git commit -m "feat: Today page, time-blocking and weekly review (1.2.0)" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01C2EwZv3Md9jf1SchdUmpYK"
```

### C. Push the branch

```bash
git push -u origin feature/v1.2-daily-plan
```

### D. Open a pull request

On GitHub choose **Compare & pull request**. Set base to `main` and compare to `feature/v1.2-daily-plan`. Title it "Version 1.2: daily plan and weekly review" and review **Files changed**. For the description you can use:

```
A Today page with a suggested order and timeline, time-blocking (a planned day, start and length per task,
separate from the deadline; drag in the Day view or use the keyboard), a Weekly Review for what slipped,
a Planned time calendar layer, and nav shortcuts Ctrl 1-9. Database version 6 adds task_blocks (a copy is
kept before upgrading). Three new IPC channels. No new dependencies.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01C2EwZv3Md9jf1SchdUmpYK
```

### E. Merge into main

Preferred: on the pull request choose **Merge pull request** > **Confirm merge**.

Alternative from the terminal (use one method, not both):

```bash
git switch main
git pull origin main
git merge --no-ff feature/v1.2-daily-plan
git push origin main
```

### F. Update your local main

```bash
git switch main
git pull origin main
git log --oneline -5
```

### G. Clean up the branch

```bash
git branch -d feature/v1.2-daily-plan
git push origin --delete feature/v1.2-daily-plan
git fetch --prune
```

Skip the second command if GitHub already deleted the remote branch.

### Then publish 1.2.0

After step F and the Windows checks above, follow `docs/RELEASE.md` with version 1.2.0: build, `npm run release:checksums`, `npm run release:verify`, tag `v1.2.0`, push the tag, and attach the installer, its `.blockmap`, `latest.yml` and `SHA256SUMS.txt` using `docs/RELEASE-NOTES-1.2.0.md`. Run the build in the project folder so the files are in `release\`; check with `dir release` first.

```bash
git tag -a v1.2.0 -m "ASCEND 1.2.0"
git push origin v1.2.0
gh release create v1.2.0 release/ASCEND-Setup-1.2.0.exe release/ASCEND-Setup-1.2.0.exe.blockmap release/latest.yml release/SHA256SUMS.txt --title "ASCEND 1.2.0" --notes-file docs/RELEASE-NOTES-1.2.0.md
```

I have not run any Git or GitHub command for you.

### If there are conflicts

1. `git switch feature/v1.2-daily-plan`, then `git pull origin main`.
2. `git status` lists the conflicted files. In each, keep the correct content and delete the `<<<<<<<`, `=======` and `>>>>>>>` markers.
3. For `package-lock.json`, resolve `package.json` first, then run `npm install`.
4. `npm run check`, then `git add <file>` for each resolved file, `git commit`, `git push`.

To back out before committing the merge: `git merge --abort`. Never force push or rewrite history.
