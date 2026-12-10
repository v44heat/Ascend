# Phase 7: advanced desktop integration

## Delivered

- **Minimise to the tray.** An option in Settings. Minimising hides ASCEND from the taskbar; the tray
  icon brings it back. Closing the window is still controlled on the Reminders page.
- **Start with Windows.** In Settings as well as on the Reminders page. It opens quietly in the tray.
  It only works in the installed app, and Settings says so while developing.
- **Quick add from anywhere.** A system-wide shortcut (Ctrl+Alt+A by default, with three alternatives)
  opens ASCEND on a new task from any program. If another program already uses the combination,
  Settings tells you and you can pick another or turn it off.
- **Notification preferences.** A switch for Windows notifications (reminders still appear inside
  ASCEND when it is off), a switch to hide task names from notifications, and the existing sound
  switch.
- **Personalisation.** Five accent colours, and 12-hour or 24-hour time and four date styles that
  apply across the header, overview and history records.
- **Window management.** ASCEND reopens where and how big you left it, including maximised, and
  ignores a saved position that is no longer on a connected screen. Optional keep-on-top.
- **Backup and restore** (the Backup & Restore page):
  - Create a timestamped backup, or save a copy anywhere (for example a USB drive).
  - Every backup is opened and checked before it is reported as made.
  - Restore from the list or from a chosen file. The file is checked first and you see what it
    contains. A clear confirmation names what will happen. A copy of your current data is saved
    first, then ASCEND restarts and loads the backup.
  - Delete old backups, open the backup folder, check database integrity, and export database
    information.
- Windows integration is tested as far as Linux allows (see Verified here). The Windows-only parts
  are in the manual steps below.

## How restore stays safe

Restoring never edits the database while it is open. ASCEND saves a `before-restore` backup, stages
the file as `restore-pending.db`, and restarts. At the next start, before the database opens, it
checks the file again and swaps it in, keeping the replaced file as `ascend.db.replaced`. If the swap
fails, your current data is kept and a message explains why. A backup from an older ASCEND is
restored and then upgraded automatically. A backup from a newer ASCEND is refused.

## Limits of this phase

- Backups are manual. There is no automatic schedule.
- Backups are not encrypted. Keep them somewhere private.
- Restoring replaces all data; there is no partial restore.
- Starting with Windows, the tray, the global shortcut and minimise-to-tray cannot be fully
  exercised on Linux. They need the Windows steps below.
- Windows may hold notifications back while Focus Assist is on. Reminders still wait in ASCEND.
- Notifications cannot appear while the PC is off or asleep.
- Verified on Linux only. Windows verification is for you.

## Manual verification (Windows)

1. `npm ci`, `npm run check`. Everything should pass.
2. `npm run dev`. Your data is still there. There is no database change in this phase.
3. **Settings > Appearance:** choose each accent colour. Buttons, highlights and the sidebar change at
   once and stay after you restart.
4. **Settings > Date and time:** choose 24-hour and Year first. The clock in the header changes
   immediately.
5. **Quick add from anywhere:** open Notepad, press Ctrl+Alt+A. ASCEND comes forward with the new
   task form open. Pick another shortcut, confirm the old one no longer works and the new one does.
   Turn the switch off: the shortcut stops working.
6. To see the conflict message, start another program that uses Ctrl+Alt+A (or choose a combination
   Windows already uses). Settings explains it is taken.
7. **Minimise to the tray:** turn it on, minimise ASCEND. It leaves the taskbar and the tray icon
   restores it. Turn it off and minimising works as usual.
8. Move and resize the window, close ASCEND, start it again: same place and size. Maximise, close,
   start: still maximised. Turn **Remember window position** off and restart: default size.
9. Turn **Keep on top** on and click another program: ASCEND stays above.
10. Reminders page: turn **Windows notifications** off, add a task due in two minutes with a
    reminder at 0 minutes. Nothing appears from Windows; the reminder shows inside ASCEND. Turn it
    on and repeat: a notification appears. Turn **Show task names in notifications** off: the
    notification says "A reminder is due." without the task title.
11. **Backup & Restore:** select **Create backup**. It appears in the list with a time.
12. Add a task called _After backup_. Select **Restore…** on the backup. The dialog explains your
    current data is saved first. Select **Restore and restart**. ASCEND restarts without _After
    backup_. A **Before a restore** entry is in the list; restoring it brings the task back.
13. **Save a copy elsewhere:** save to a USB drive or Desktop. Then **Choose a backup file…** and pick
    it: it shows a healthy backup with counts.
14. Choose a text file renamed to `.db`: ASCEND says it is not a database and offers no restore.
15. **Check integrity now** reports no problems. **Export database information** saves a JSON file.
16. `npm run package:dev`, install nothing, run `release\\win-unpacked\\ASCEND.exe`. In **Settings**,
    turn **Start with Windows** on, sign out and in: ASCEND starts in the tray. Turn it off again.
17. `npm run test:e2e` reports 8 passing tests (the reminder test takes about a minute).

## Verified here

On Linux under a virtual display: type check, lint, format, 301 unit and component tests (including
backup creation, validation of bad, damaged, newer and older files, staged restores, window-position
fitting, the shortcut controller, notification switches and the new pages), eight Electron tests
(including restoring a backup at the next start and remembering the window size), screenshots in
dark, light and a small window with no horizontal overflow and no console errors, a packaged Linux
build that creates a backup, checks integrity and rejects an arbitrary restore path, and a Windows
`--dir` build.

## Known build warnings

Unchanged: `npm audit` reports advisories in `electron-builder` and the packages it uses to build the
app. Do not run `npm audit fix --force`. The build also warns that one JavaScript chunk is over 500 kB
(Recharts).

## Database

No migration. Backups are plain SQLite files. New files in the data folder: `backups/`,
`window-state.json`, and during a restore `restore-pending.db` and `ascend.db.replaced`.

## Files

Removed: `src/renderer/src/features/modules/` (the placeholder page is no longer used). Version is
now 0.7.0.

### Created

- `src/shared/backup.ts`
- `src/main/backup/`: `backup-service.ts`, `inspect.ts`, `pending-restore.ts`
- `src/main/shortcut.ts`, `src/main/window-state.ts`
- `src/renderer/src/features/backup/BackupPage.tsx`
- `tests/unit/backup-service.test.ts`, `tests/unit/desktop.test.ts`
- `docs/PHASE-07.md`

### Modified

- `package.json`, `package-lock.json` (version)
- `README.md`, `docs/ARCHITECTURE.md`
- `src/main/`: `background.ts`, `index.ts`, `tray.ts`, `window.ts`, `ipc/register.ts`,
  `services/notification-text.ts`, `services/reminder-scheduler.ts`
- `src/preload/index.ts`, `src/shared/ipc.ts`, `src/shared/settings.ts`
- `src/renderer/src/components/layout/`: `AppShell.tsx`, `Clock.tsx`, `PageContent.tsx`
- `src/renderer/src/features/reminders/RemindersPage.tsx`,
  `src/renderer/src/features/settings/SettingsPage.tsx`,
  `src/renderer/src/features/tasks/labels.ts`
- `src/renderer/src/lib/datetime.ts`, `src/renderer/src/lib/useTheme.ts`
- `src/renderer/src/stores/settings.ts`, `src/renderer/src/styles/index.css`
- `tests/e2e/app.spec.ts`, `tests/renderer/app.test.tsx`, `tests/unit/reminders.test.ts`

### Removed

- `src/renderer/src/features/modules/ModulePage.tsx`, `src/renderer/src/features/modules/modules.ts`

## Git (run these yourself)

Run all commands in the project folder. Phase 6 should already be merged into `main`.

### 1. Create the phase branch, then add the files

```bash
git status
git switch main
git pull origin main
git switch -c phase-07/desktop-integration
```

`git status` should report a clean tree before you switch. Now extract `ascend-phase-07.zip` and
copy the contents of its `ascend` folder over your project folder, replacing files. The zip holds no
`.git` folder. Then delete the two removed files listed above (the `modules` folder). Then:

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
git commit -m "feat: implement phase 07 - desktop integration, backup and restore" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01C2EwZv3Md9jf1SchdUmpYK"
```

### C. Push the branch

```bash
git push -u origin phase-07/desktop-integration
```

### D. Open a pull request

On GitHub, choose **Compare & pull request** (or Pull requests > New pull request). Set base to
`main` and compare to `phase-07/desktop-integration`. Title it "Phase 7: desktop integration, backup
and restore" and review **Files changed**. For the description, you can use:

```
Minimise to tray, a system-wide quick-add shortcut, window position memory, notification
preferences, accent colours and date/time formats, and a Backup & Restore page with validated
backups, a safety copy before every restore, and database health checks. No database change.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01C2EwZv3Md9jf1SchdUmpYK
```

### E. Merge into main

Preferred: on the pull request, choose **Merge pull request** > **Confirm merge**.

Alternative from the terminal (use one method, not both):

```bash
git switch main
git pull origin main
git merge --no-ff phase-07/desktop-integration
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
git branch -d phase-07/desktop-integration
git push origin --delete phase-07/desktop-integration
git fetch --prune
```

Skip the second command if GitHub already deleted the remote branch.

### If there are conflicts

1. `git switch phase-07/desktop-integration`, then `git pull origin main`.
2. `git status` lists the conflicted files. In each, keep the correct content and delete the
   `<<<<<<<`, `=======` and `>>>>>>>` markers.
3. For `package-lock.json`, resolve `package.json` first, then run `npm install`.
4. `npm run check`.
5. `git add <file>` for each resolved file, `git commit`, `git push`.

To back out before committing the merge: `git merge --abort`. Never force push or rewrite history.
