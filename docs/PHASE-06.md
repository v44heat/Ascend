# Phase 6: analytics and reporting

## Delivered

- **Analytics page** (Ctrl 7). Every number comes from your records in the local database.
- **Date range.** 7, 30 or 90 days, this year, all time (from your first record) or a custom range.
  An invalid custom range shows a message and nothing is loaded.
- **In the selected range:** tasks completed, share finished on time, tasks created, milestones
  completed and overall habit consistency.
- **Right now:** open, in progress, due today and overdue tasks. These do not change with the range.
- **Charts (Recharts):** weekly completion (on time against late or undated), monthly productivity
  (created against completed), daily completion, task status distribution, project progress
  comparison, and habit consistency as bars plus a week-by-week heat grid.
- **Historical completion records:** a table by week or by month.
- Each chart has **Show the numbers**, a table with the same data. Empty states, a loading state and
  an error with **Try again** are included.

## How the numbers work

- A **completion** is a recorded completion that has not been reopened, counted on its local day.
- **On time** means completed on or before the due date. Completed tasks with no due date are not
  counted as on time or late, and the on-time rate leaves them out.
- **Created** counts tasks by the day they were added.
- History includes tasks you later deleted. Right-now figures leave deleted tasks out.
- **Habit consistency** is done divided by expected check-ins over the range, using the Phase 5 rules.
  Archived habits are left out.
- **Project progress** is the current milestone progress of active projects, as on the Projects page.
- Weeks start on Monday.

## Limits of this phase

- Reports are calculated each time and are not cached.
- Status, project progress and the right-now figures are the current position. Past progress of a
  project is not stored, so it cannot be charted over time.
- "All time" starts at the first record and is capped at ten years.
- The daily chart shows the most recent 120 days of a range; weekly and monthly views cover all of it.
- The heat grid shows at most the last 26 weeks.
- No export or printable report yet.
- Verified on Linux only. Windows verification is for you (below).

## Manual verification (Windows)

1. `npm ci`, `npm run check`. Everything should pass.
2. `npm run dev`. Your earlier data is still there. There is no database change in this phase.
3. Open **Analytics** (Ctrl 7). With no data it shows zeros and empty states, not errors.
4. Complete two tasks, one with a due date of today and one with a due date in the past. The page
   shows **Tasks completed 2**. **Finished on time** reads 50%.
5. Add a task due yesterday and leave it open. **Overdue** under **Right now** goes up by one.
6. Select **7 days**, then **All time**. The caption under the range shows the dates being reported.
   **Right now** does not change.
7. Select **Custom** and clear the From date. A message appears and nothing reloads. Pick a From
   date after the To date: a message says the range is backwards.
8. Reopen a completed task. **Tasks completed** drops by one.
9. Delete a completed task. **Tasks completed** stays the same (history), while **Task status**
   no longer counts it.
10. Under **Weekly completion**, open **Show the numbers** and compare with the bars.
11. Complete a milestone in a project. **Milestones completed** rises and **Project progress**
    moves.
12. Check a habit off for a few days. **Habit consistency** shows its percentage and the grid fills in.
13. Switch the weekly and monthly toggle under **Historical completion records**.
14. Switch to the light theme and shrink the window: no horizontal scrolling.
15. `npm run test:e2e` reports 6 passing tests (the reminder test takes about 40 seconds).
16. `npm run package:dev`, run `release\win-unpacked\ASCEND.exe` and repeat steps 3 and 4.

## Verified here

On Linux under a virtual display: type check, lint, format, 262 unit and component tests (including
16 for the calculations), six Electron tests (the new one checks real records and a restart),
screenshots in dark, light and a small window with no horizontal overflow and no console errors, a
packaged Linux build that opens the Analytics page, and a Windows `--dir` build.

## Known build warnings

Unchanged: `npm audit` reports advisories in `electron-builder` and the packages it uses to build the
app. Do not run `npm audit fix --force`. The build also warns that one JavaScript chunk is over 500 kB
(Recharts); this is harmless for a local app.

## Database

No migration. Phase 6 only reads existing tables.

## Files

Removed: none. Version is now 0.6.0. `recharts` is a new development dependency (Vite bundles it).

### Created

- `src/shared/analytics.ts`
- `src/main/repositories/analytics-repository.ts`, `src/main/services/analytics-service.ts`
- `src/renderer/src/stores/analytics.ts`
- `src/renderer/src/features/analytics/`: `AnalyticsPage.tsx`, `Charts.tsx`, `format.ts`
- `tests/unit/analytics-service.test.ts`, `tests/unit/analytics-shared.test.ts`
- `docs/PHASE-06.md`

### Modified

- `package.json`, `package-lock.json` (version, `recharts`)
- `README.md`, `docs/ARCHITECTURE.md`
- `src/main/index.ts`, `src/main/ipc/register.ts`, `src/preload/index.ts`, `src/shared/ipc.ts`
- `src/renderer/src/components/layout/PageContent.tsx`
- `src/renderer/src/features/modules/modules.ts`
- `tests/e2e/app.spec.ts`, `tests/renderer/app.test.tsx`

## Git (run these yourself)

Run all commands in the project folder. Phase 5 should already be merged into `main`.

### 1. Create the phase branch, then add the files

```bash
git status
git switch main
git pull origin main
git switch -c phase-06/analytics
```

`git status` should report a clean tree before you switch. Now extract `ascend-phase-06.zip` and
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
git commit -m "feat: implement phase 06 - analytics and reporting" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01C2EwZv3Md9jf1SchdUmpYK"
```

### C. Push the branch

```bash
git push -u origin phase-06/analytics
```

### D. Open a pull request

On GitHub, choose **Compare & pull request** (or Pull requests > New pull request). Set base to
`main` and compare to `phase-06/analytics`. Title it "Phase 6: analytics and reporting" and review
**Files changed**. For the description, you can use:

```
An analytics dashboard built from real records: weekly, monthly and daily completion, on-time rate,
task status, project progress comparison and habit consistency, with date-range filtering and a
clear split between history and what is outstanding right now. No database change.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01C2EwZv3Md9jf1SchdUmpYK
```

### E. Merge into main

Preferred: on the pull request, choose **Merge pull request** > **Confirm merge**.

Alternative from the terminal (use one method, not both):

```bash
git switch main
git pull origin main
git merge --no-ff phase-06/analytics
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
git branch -d phase-06/analytics
git push origin --delete phase-06/analytics
git fetch --prune
```

Skip the second command if GitHub already deleted the remote branch.

### If there are conflicts

1. `git switch phase-06/analytics`, then `git pull origin main`.
2. `git status` lists the conflicted files. In each, keep the correct content and delete the
   `<<<<<<<`, `=======` and `>>>>>>>` markers.
3. For `package-lock.json`, resolve `package.json` first, then run `npm install`.
4. `npm run check`.
5. `git add <file>` for each resolved file, `git commit`, `git push`.

To back out before committing the merge: `git merge --abort`. Never force push or rewrite history.
