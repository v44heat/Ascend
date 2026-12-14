# Changelog

Dates are release dates. Versions follow the build phases: 0.1.0 to 0.9.0 were the nine development phases, and 1.0.0 is the first production release.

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
