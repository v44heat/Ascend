# Phase 3: calendar and reminders

## Delivered

- Calendar with Month, Week and Day views, Previous, Next and Today, weeks starting on Monday
- Task deadlines on the calendar. Selecting any event opens the task behind it, and a day opens its
  Day view
- Distinct event types: deadlines (purple flag, red when overdue, struck through when done) and
  reminders (amber bell). Milestones (Phase 4) and habits (Phase 5) have reserved, labelled slots
- Several reminders on one task: presets before the deadline (at the deadline, 5, 15 and 30 minutes,
  1 and 2 hours, 1 and 2 days) and custom reminders at any future date and time
- Windows notifications, scheduled and shown by the main process. The window does not need to be
  open
- Snooze (10 minutes, 1 hour, 3 hours, tomorrow 09:00) and dismiss, from the Reminders page or the
  bell in the header
- Notification history: shown, missed, not shown, snoozed and dismissed, each with a time
- Missed reminders are found at startup and listed as missed, once
- Running in the background: closing the window can quit, hide to the system tray, or ask (only when
  reminders are waiting). A "Start with Windows" option opens ASCEND in the tray at sign-in
- Notification sound switch and default reminders for new tasks with a due date
- Clicking a notification opens ASCEND on the Reminders page

## How reminders behave

- A reminder fires at most once per scheduled time. It is marked fired and logged in one
  transaction before the notification is requested.
- A reminder that fires stays under "Needs your attention" until you snooze or dismiss it.
- A task without a due time counts offset reminders from 09:00 on the due date.
- Offsets that have already passed are skipped when a task is saved. A custom time in the past is
  refused.
- A completed, cancelled or deleted task never notifies. Its reminders are dismissed without a
  notification when they come due. Reopen the task before then and they still fire.
- Repeating tasks copy their before-the-deadline reminders to the next occurrence.
- Four or more reminders due together are shown as one grouped notification.
- Changing a due date moves its before-the-deadline reminders, except ones you snoozed.

## Limits of this phase

- **Reminders cannot fire while the PC is off, asleep or hibernating.** Nothing can. ASCEND checks
  again when Windows resumes or you unlock it, and lists what it missed. It does not install a
  Windows service or a scheduled task to wake the PC.
- ASCEND must be running. Quitting it (tray menu, Quit) stops reminders until you start it again.
- Snooze buttons are not on the notification itself. Electron cannot add them on Windows without a
  packaged, signed app. Snooze from the Reminders page or the bell.
- Windows Focus Assist and Do Not Disturb may hold a notification back. It still shows under
  "Needs your attention" in ASCEND.
- This phase was built and tested on Linux. Windows notification and tray behaviour, and how an
  unsigned unpackaged build is treated by Windows, are not yet confirmed on a real PC. Follow the
  steps below and tell me what you see. The installer, icon and signing arrive in Phase 10.
- Calendar view, date and layer choices reset when ASCEND restarts.
- Milestones and habits do not appear yet. Events are read-only: change a date by editing the task.

## Manual verification (Windows)

1. `npm ci`, `npm run check`. Everything should pass.
2. `npm run dev`. Your Phase 2 tasks are still there. `%APPDATA%\ASCEND-dev` now holds
   `ascend.db.before-v3`, a copy from before the upgrade.
3. Open **Calendar** (Ctrl 3). Tasks with due dates appear. Switch Month, Week and Day. Use Previous,
   Next and Today. Hide Deadlines, then show them again.
4. Select a deadline. The task opens. Select a day number: its Day view opens.
5. Press Ctrl N. Add a title, a due date today and a due time five minutes from now. Choose
   **At the deadline** and **5 minutes before** if that time is still ahead (a passed preset is
   greyed out). Add a custom reminder two minutes from now. Save.
6. The task shows on the Calendar as a flag, with bell events for its reminders.
7. Wait for the custom time. A Windows notification appears. Open **Reminders** (Ctrl 6): it is
   under **Needs your attention** and the bell in the header shows a count.
8. Click **Snooze**, choose 10 minutes. It moves to **Coming up**. Dismiss another one. **History**
   lists shown, snoozed and dismissed.
9. In **Reminders**, set "When I close the window" to **Keep running in the system tray**. Add a task with
   a custom reminder two minutes ahead and close the window with the X. ASCEND disappears from the
   taskbar and a tray icon remains. When the time comes, the notification appears with no window.
   Click it: ASCEND opens on Reminders. Use the tray menu to quit.
10. Set it back to **Ask me**. Close the window with no reminders waiting: it quits without asking.
    With one waiting it asks, and "Remember my choice" saves your answer.
11. Add a reminder two minutes ahead, quit ASCEND from the tray menu, wait six minutes, then start
    it. The reminder is listed as **Missed** in History and under attention, once.
12. Turn **Notification sound** off and trigger another. It should arrive silently.
13. Turn on **Start with Windows**, sign out and in (packaged build only). ASCEND starts in the tray
    with no window. It does nothing in `npm run dev`.
14. Switch on Focus Assist (priority only). Trigger a reminder: the toast may be held, and the
    reminder is under attention in ASCEND.
15. Put the PC to sleep across a reminder time, then wake it. The reminder is listed as missed.
16. `npm run package:dev`, run `release\win-unpacked\ASCEND.exe`, and repeat steps 5 to 9. If no toast
    appears in the packaged build, History shows **Not shown** with a reason.
17. `npm run test:e2e` reports 3 passing tests. The third waits about 40 seconds for a reminder.

## Verified here

On Linux under a virtual display: type check, lint, format, 142 unit and component tests, three
Electron tests (including a reminder firing with the window closed and hidden), a packaged build that
starts, creates a task and makes no network request, and a Windows `--dir` build.

## Known build warnings

Unchanged from Phase 2: `npm audit` reports advisories in `electron-builder` and the packages it
uses to build the app. Do not run `npm audit fix --force`.

## Database

Migration 3 adds `reminders` and `notification_logs`. Existing data is untouched. A copy of the
database is written to `ascend.db.before-v3` before the upgrade.

## Files

Removed: none. Version is now 0.3.0.

### Created

```
docs/PHASE-03.md
src/main/background.ts
src/main/electron-notifier.ts
src/main/repositories/reminder-repository.ts
src/main/services/notification-text.ts
src/main/services/reminder-plan.ts
src/main/services/reminder-scheduler.ts
src/main/services/reminder-service.ts
src/main/tray-icon.ts
src/main/tray.ts
src/renderer/src/features/calendar/CalendarPage.tsx
src/renderer/src/features/calendar/DayView.tsx
src/renderer/src/features/calendar/EventChip.tsx
src/renderer/src/features/calendar/MonthView.tsx
src/renderer/src/features/calendar/WeekView.tsx
src/renderer/src/features/calendar/events.ts
src/renderer/src/features/reminders/ReminderItem.tsx
src/renderer/src/features/reminders/RemindersPage.tsx
src/renderer/src/features/reminders/format.ts
src/renderer/src/features/tasks/ReminderPicker.tsx
src/renderer/src/stores/calendar.ts
src/renderer/src/stores/reminders.ts
src/shared/fields.ts
src/shared/reminders.ts
tests/renderer/calendar.test.ts
tests/unit/reminders.test.ts
```

### Modified

```
README.md
docs/ARCHITECTURE.md
package-lock.json
package.json
src/main/db/migrations.ts
src/main/index.ts
src/main/ipc/register.ts
src/main/repositories/task-repository.ts
src/main/services/task-service.ts
src/main/window.ts
src/preload/index.ts
src/renderer/src/components/layout/AppShell.tsx
src/renderer/src/components/layout/Notifications.tsx
src/renderer/src/components/layout/PageContent.tsx
src/renderer/src/components/layout/QuickAdd.tsx
src/renderer/src/features/modules/modules.ts
src/renderer/src/features/tasks/TaskEditor.tsx
src/renderer/src/features/tasks/form.ts
src/renderer/src/stores/taskView.ts
src/shared/ipc.ts
src/shared/settings.ts
src/shared/tasks.ts
tests/e2e/app.spec.ts
tests/renderer/app.test.tsx
tests/renderer/filters.test.ts
```

## Git (run these yourself)

Run all commands in the project folder. Phase 2 should already be merged into `main`.

### 1. Create the phase branch, then add the files

```bash
git status
git switch main
git pull origin main
git switch -c phase-03/calendar-reminders
```

`git status` should report a clean tree before you switch. Now extract `ascend-phase-03.zip` and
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
git commit -m "feat: implement phase 03 - calendar and reminders" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01C2EwZv3Md9jf1SchdUmpYK"
```

### C. Push the branch

```bash
git push -u origin phase-03/calendar-reminders
```

### D. Open a pull request

On GitHub, choose **Compare & pull request** (or Pull requests > New pull request). Set base to
`main` and compare to `phase-03/calendar-reminders`. Title it "Phase 3: calendar and reminders" and
review **Files changed**. For the description, you can use:

```
Month, week and day calendar, several reminders per task, Windows notifications scheduled by the
main process, snooze and dismiss, notification history, missed-reminder recovery and tray mode.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01C2EwZv3Md9jf1SchdUmpYK
```

### E. Merge into main

Preferred: on the pull request, choose **Merge pull request** > **Confirm merge**.

Alternative from the terminal (use one method, not both):

```bash
git switch main
git pull origin main
git merge --no-ff phase-03/calendar-reminders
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
git branch -d phase-03/calendar-reminders
git push origin --delete phase-03/calendar-reminders
git fetch --prune
```

Skip the second command if GitHub already deleted the remote branch.

### If there are conflicts

1. `git switch phase-03/calendar-reminders`, then `git pull origin main`.
2. `git status` lists the conflicted files. In each, keep the correct content and delete the
   `<<<<<<<`, `=======` and `>>>>>>>` markers.
3. For `package-lock.json`, resolve `package.json` first, then run `npm install`.
4. `npm run check`.
5. `git add <file>` for each resolved file, `git commit`, `git push`.

To back out before committing the merge: `git merge --abort`. Never force push or rewrite history.
