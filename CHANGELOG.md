# Changelog

Dates are release dates. Versions follow the build phases: 0.1.0 to 0.9.0 were the nine development phases, and 1.0.0 is the first production release.

## 1.2.0

A daily plan.

- **Today** is now the page ASCEND opens on. It pulls together what is overdue, due today and planned for today in a suggested order (with a short reason for each), today's timeline of planned time, timed deadlines and reminders, the habits still open, and milestones that are due.
- **Plan time.** Set aside a day, a start and a length for a task, separately from its deadline. In the Day view, drag a task from the "To plan" strip onto an hour, drag a planned block to move it, or use Alt with the arrow keys (up and down move 30 minutes, left and right move a day) and Delete to remove it. Overlaps are flagged but allowed.
- **Weekly Review.** What you finished and added in the last seven days, what slipped (move one task or all of them to today, tomorrow or next Monday, with Undo), planned time you did not use, habits for the week and a look at the week ahead.
- A new **Planned time** layer in the calendar.
- Sidebar order and shortcuts: Today is Ctrl 1, Overview Ctrl 2, and so on to Weekly Review on Ctrl 9.
- Database version 6 adds one table for planned time. A copy of your database is kept before the upgrade.
- Three more channels to the main process (71 in all). See `docs/SECURITY.md`.
- Documentation: `docs/VERSION-1.2.md`, `docs/RELEASE-NOTES-1.2.0.md`.

## 1.1.0

Signing and updates.

- Update checks from the project's GitHub releases. Off by default: ASCEND contacts GitHub only when you press **Check for updates** or turn on **Check when ASCEND starts**. It sends nothing about you or your data.
- Updates download only when you choose, and install only when you choose to restart. ASCEND makes a backup first and does not install if the backup fails.
- A badge on Settings in the sidebar while a newer version is waiting.
- Code signing through `CSC_LINK` and `CSC_KEY_PASSWORD`, off until a certificate is supplied. A signed build records its publisher, and installed copies then accept only updates signed by the same publisher.
- `npm run release:verify` checks the installer, `latest.yml`, the blockmap and the checksums agree before upload.
- Documentation: `docs/UPDATES.md`, `docs/VERSION-1.1.md`.
- The window now has four more channels to the main process (68 in all), each taking no input. See `docs/SECURITY.md`.

## 1.0.0

First production release: a Windows installer for ASCEND.

- Windows installer (`ASCEND-Setup-1.0.0.exe`, 64-bit) with a choice of install folder, desktop and Start menu shortcuts, and an uninstaller.
- Installs for the current user, so no administrator rights are needed. The default folder is `%LOCALAPPDATA%\Programs\ASCEND`.
- Application icon for the program, installer, shortcuts and tray.
- Running a newer installer upgrades in place. Data is migrated on first start and a copy of the old database is kept first.
- Uninstalling keeps your data in `%APPDATA%\ASCEND`. It removes the start-with-Windows entry.
- `npm run dist` builds the installer; `npm run release:checksums` writes `SHA256SUMS.txt`.
- Release documentation: `docs/RELEASE.md` and `docs/PHASE-10.md`.

## 0.9.0

Testing and optimization: IPC security tests, long-term data and scale tests, an end-to-end journey, `docs/SECURITY.md` and `docs/TESTING.md`.

## 0.8.0

UX polish: global search, quick actions, shortcut help, weekday recurrence, calendar drag and keyboard moves, template duplicate and rename.

## 0.1.0 to 0.7.0

Foundation, tasks, projects and milestones, habits, calendar, analytics, reminders and tray, backup and restore. See `docs/PHASE-01.md` to `docs/PHASE-07.md`.
