# ASCEND 1.2.0

A daily plan: open ASCEND and see what to do now.

## New

- **Today** is the first page. Your overdue, due and planned tasks in a suggested order with a short reason for each, today's timeline, the habits still open and milestones that are due.
- **Plan time.** Set aside a day, a start and a length for any task without changing its deadline. In the calendar's Day view, drag a task onto an hour, drag a block to move it, or use Alt with the arrow keys. Overlaps are flagged but allowed.
- **Weekly Review.** What you finished, what slipped (move one task or all of them to today, tomorrow or next Monday, with Undo), planned time you did not use, habits for the week and the week ahead.
- **Planned time** layer in the calendar.
- Shortcuts: Today is Ctrl 1, Overview is Ctrl 2, and Weekly Review is Ctrl 9.

## Install or update

Download `ASCEND-Setup-1.2.0.exe` below and run it over your existing copy, or use **Settings, Updates** in 1.1.0. Check the file against `SHA256SUMS.txt`: in PowerShell run `Get-FileHash .\ASCEND-Setup-1.2.0.exe -Algorithm SHA256`.

Your data stays in `%APPDATA%\ASCEND`. ASCEND keeps a copy of your database (`ascend.db.before-v6`) before upgrading it.

## Known limits

- 64-bit Windows only.
- The installer is unsigned until a certificate is added.
- Planned time does not send a reminder when it starts.
