# ASCEND 1.0.0

The first production release of ASCEND, a personal productivity and life management app for Windows 10 and 11. It works fully offline: no account, no cloud service, no telemetry.

## Install

1. Download `ASCEND-Setup-1.0.0.exe` below.
2. Check the file against `SHA256SUMS.txt`: in PowerShell run `Get-FileHash .\ASCEND-Setup-1.0.0.exe -Algorithm SHA256` and compare the value.
3. Run the installer. No administrator rights are needed. Choose a folder (default `%LOCALAPPDATA%\Programs\ASCEND`) and finish.

The installer is not code-signed, so Windows SmartScreen may warn on the first run. Choose **More info**, then **Run anyway**, once the checksum matches.

## What is in it

Tasks, a calendar, Windows reminders, goals, projects and milestones, habits, analytics, a system tray mode, backup and restore, and search across everything (Ctrl K).

## Upgrading and uninstalling

- To upgrade, run a newer installer. Your data is kept and migrated on first start, with a copy of the old database saved first.
- Uninstalling keeps your data in `%APPDATA%\ASCEND`. Delete that folder yourself to remove everything.

## Known limits

- 64-bit Windows only.
- The installer is unsigned (see above).
- ASCEND does not update itself; install new versions by running their installer.
