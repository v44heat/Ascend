# Phase 5: habit tracking

## Delivered

- **Habits** with a name, description, start date, optional end date and a schedule. Create, edit,
  archive, restore and delete.
- **Four schedules.** Every day; certain days of the week; every few days (2 to 365, counted from
  the start date); or a number of times a week (1 to 7) on any days.
- **Daily check-ins.** Check a habit off for today from My Habits, the overview card or the habit's
  page, and undo it. **Skip** a day on purpose: a skipped day does not break a streak and is left
  out of the completion rate.
- **Past days.** On the habit's calendar, select any day to record it as done or skipped, add a note,
  or clear it. This is how you fill in a day you forgot.
- **Streaks.** Current and longest streak. Days that are not scheduled never break one, and today
  does not break one until the day has passed. A times-a-week habit counts weeks that reached the
  target.
- **Habit calendar.** A month grid per habit showing done, skipped, scheduled-and-not-recorded and
  upcoming days.
- **Weekly statistics.** The last eight weeks as percentages, the last 30 days, this week across
  all habits, and total check-ins.
- **Missed-day history.** A list of scheduled days with nothing recorded, each with a **Record**
  button. It is only a record: a missed habit is never turned into a failed task, and nothing is
  stored for it.
- **Dashboard.** The Overview Habits card shows this week's rate, how many are done today, the best
  streak, and the habits still due with a check button. The calendar has a Habits layer.
- **Quick add** has **New habit**, which opens the form.

## How the numbers work

- Weeks run Monday to Sunday.
- **Completion** is done check-ins divided by expected check-ins. Skipped days and days that have
  not happened yet are not expected. A check-in on a day that was not scheduled is kept but does not
  raise the rate above 100%.
- **Times a week:** a week is met when the number of done days reaches the target. The week in
  progress counts as soon as it is met and is otherwise neutral.
- Changing a schedule keeps old check-ins. They are judged by the new schedule from then on.

## Limits of this phase

- Habits have no reminders or notifications yet.
- Skipping is not offered for times-a-week habits (any day you do not do it is already free).
- A times-a-week habit appears on the calendar only on the days it was done.
- Weeks start on Monday and this is not a setting yet.
- Check-ins are by calendar day. There is no time of day and no count per day (for example,
  eight glasses of water).
- Trends and consistency reports across habits arrive with analytics in Phase 6.
- Verified on Linux only. Windows verification is for you (below).

## Manual verification (Windows)

1. `npm ci`, `npm run check`. Everything should pass.
2. `npm run dev`. Your earlier data is still there. `%APPDATA%\ASCEND-dev` now holds
   `ascend.db.before-v5`.
3. Open **My Habits** (Ctrl 5). Select **New habit**. Name it _Read_, keep **Every day**, and
   set the start date three days ago. Select **Add habit**. Its page opens.
4. Today is not checked. The streak reads **0 days**. Select a day in the calendar from three days
   ago, choose **Done**, add a note and **Save**. Do the same for the two days after it. The streak
   reads **2 days** (today is not over yet) and **Longest streak** is **3 days**.
5. Go back to My Habits. Select the circle beside _Read_. It turns green and the streak reads 3
   days or more. Select it again to undo.
6. Create _Gym_ with **Certain days** (Mon, Wed, Fri). Its calendar marks only those days. Check in
   on Monday, Wednesday and Friday of a past week: the streak counts all three, and the days in
   between do not break it.
7. Create _Water the plants_ with **Every few days**, every 3 days. Only every third day from the
   start date is scheduled.
8. Create _Programming practice_ with **Times a week**, 3 a week. Check it in on three different
   days of a past week. The weekly completion bar reads 100% for that week and the streak is
   counted in weeks. A short week ends the streak once it has passed.
9. On any habit, select **Skip** for today. The row shows **Skipped** and the streak does not drop.
   Select the circle to undo.
10. Leave a scheduled past day empty. It appears under **Days not recorded** with a **Record**
    button, and no task is created anywhere.
11. Open **Calendar** (Ctrl 3). Habit days appear with a repeat icon. Hide them with the **Habits**
    layer button. Select one: its habit opens.
12. **Overview** (Ctrl 1): the Habits card shows this week's percentage, today's count and the
    habits still due. Check one off there.
13. Archive a habit. It leaves the list, appears under **Archived** with its history intact, and
    **Restore habit** brings it back. **Delete** (in Edit habit) asks first and removes the
    history.
14. Press Quick add, then **New habit**: the form opens on My Habits.
15. Try invalid input: an empty name, **Certain days** with no day chosen, an end date before the
    start date. Each shows a message and nothing is saved.
16. Switch to the light theme and shrink the window: no horizontal scrolling.
17. Close and reopen ASCEND. Everything is as you left it.
18. `npm run test:e2e` reports 5 passing tests (the reminder test takes about 40 seconds).
19. `npm run package:dev`, run `release\win-unpacked\ASCEND.exe`, and repeat steps 3 to 5.

## Verified here

On Linux under a virtual display: type check, lint, format, 241 unit and component tests (including
streaks, schedules, completion rates, check-in rules and the UI), five Electron tests (including
habits and check-ins surviving a restart), screenshots in dark, light and a small window with no
horizontal overflow and no console errors, a packaged Linux build that starts, creates a task and
makes no network request, and a Windows `--dir` build.

## Known build warnings

Unchanged: `npm audit` reports advisories in `electron-builder` and the packages it uses to build the
app. Do not run `npm audit fix --force`.

## Database

Migration 5 adds `habits` and `habit_logs`. Existing data is untouched. A copy of the database is
written to `ascend.db.before-v5` before the upgrade.

## Files

Removed: none. Version is now 0.5.0.

### Created

- `src/shared/habits.ts`, `src/shared/habit-stats.ts`
- `src/main/repositories/habit-repository.ts`, `src/main/services/habit-service.ts`
- `src/renderer/src/stores/habits.ts`, `src/renderer/src/stores/habitView.ts`
- `src/renderer/src/features/habits/`: `DayDialog.tsx`, `HabitDetail.tsx`, `HabitDialog.tsx`,
  `HabitsPage.tsx`, `Parts.tsx`, `model.ts`
- `src/renderer/src/features/overview/HabitPanel.tsx`
- `tests/unit/habit-stats.test.ts`, `tests/unit/habit-service.test.ts`
- `docs/PHASE-05.md`

### Modified

- `package.json`, `package-lock.json` (version)
- `README.md`, `docs/ARCHITECTURE.md`
- `src/main/db/migrations.ts`, `src/main/index.ts`, `src/main/ipc/register.ts`
- `src/preload/index.ts`, `src/shared/ipc.ts`
- `src/renderer/src/components/layout/`: `AppShell.tsx`, `PageContent.tsx`, `QuickAdd.tsx`
- `src/renderer/src/features/calendar/`: `CalendarPage.tsx`, `EventChip.tsx`, `events.ts`
- `src/renderer/src/features/modules/modules.ts`
- `src/renderer/src/features/overview/OverviewPage.tsx`
- `src/renderer/src/stores/calendar.ts`
- `tests/e2e/app.spec.ts`, `tests/renderer/app.test.tsx`, `tests/renderer/calendar.test.ts`

## Git (run these yourself)

Run all commands in the project folder. Phase 4 should already be merged into `main`.

### 1. Create the phase branch, then add the files

```bash
git status
git switch main
git pull origin main
git switch -c phase-05/habit-tracker
```

`git status` should report a clean tree before you switch. Now extract `ascend-phase-05.zip` and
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
git commit -m "feat: implement phase 05 - habit tracking" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01C2EwZv3Md9jf1SchdUmpYK"
```

### C. Push the branch

```bash
git push -u origin phase-05/habit-tracker
```

### D. Open a pull request

On GitHub, choose **Compare & pull request** (or Pull requests > New pull request). Set base to
`main` and compare to `phase-05/habit-tracker`. Title it "Phase 5: habit tracking" and review
**Files changed**. For the description, you can use:

```
Habit creation with daily, weekday, interval and times-a-week schedules, daily check-ins with skip,
streak calculations, a habit calendar, weekly statistics, a missed-day record that never becomes a
task, and habit data on the calendar and overview.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01C2EwZv3Md9jf1SchdUmpYK
```

### E. Merge into main

Preferred: on the pull request, choose **Merge pull request** > **Confirm merge**.

Alternative from the terminal (use one method, not both):

```bash
git switch main
git pull origin main
git merge --no-ff phase-05/habit-tracker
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
git branch -d phase-05/habit-tracker
git push origin --delete phase-05/habit-tracker
git fetch --prune
```

Skip the second command if GitHub already deleted the remote branch.

### If there are conflicts

1. `git switch phase-05/habit-tracker`, then `git pull origin main`.
2. `git status` lists the conflicted files. In each, keep the correct content and delete the
   `<<<<<<<`, `=======` and `>>>>>>>` markers.
3. For `package-lock.json`, resolve `package.json` first, then run `npm install`.
4. `npm run check`.
5. `git add <file>` for each resolved file, `git commit`, `git push`.

To back out before committing the merge: `git merge --abort`. Never force push or rewrite history.
