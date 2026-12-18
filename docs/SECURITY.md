# Security

ASCEND is offline and local, with one optional exception: update checks (see below). Its security model is: the window shows only the app's own files, and
everything it can do goes through a small, validated set of operations in the main process.

## Window

`contextIsolation` and `sandbox` are on and `nodeIntegration` is off. DevTools are off in a packaged
build. The renderer loads from the `app://ascend/` scheme, and a path that tries to leave the
renderer folder is refused. Navigation away from the app, new windows, `<webview>` and every web
permission request are denied. The Content Security Policy allows no remote content, no inline
scripts and no connections in production. The spell checker is off because it would download
dictionaries.

## IPC

There are 71 channels. For each one the main process:

1. checks that the sender's URL is the bundled app (or the development server, in development only);
2. validates the payload with a Zod schema. Channels that take no input reject any input. Unknown
   keys are refused;
3. runs the operation and returns a message written for the person. An unexpected error is logged
   in the main process and the window only sees "ASCEND could not complete that action."

The renderer never receives a file path it can use on its own. Restoring a backup accepts only a file
in ASCEND's backup folder or one a real file dialog returned and that proved to be a valid backup.
Opening a saved link takes only a link id; the address or path is read from the database.

`tests/unit/ipc-security.test.ts` enforces this: every channel has a handler and nothing else does;
every channel refuses six kinds of untrusted page and does nothing; every channel survives hostile
payloads (path traversal, a Windows path, a polluted object, a 200 KB string, a nested object, wrong
types) without an internal error; read-only channels refuse any payload; file channels refuse a file
outside the backup folder, a `..` path and a chosen file that is not a valid backup. The update
channels refuse any input, refuse a download or install out of order, and back up before installing. The three planned-time channels validate a block strictly (a task id, a
day, a start time and a length from 15 minutes to 12 hours that cannot pass midnight, and no other
keys), and the service refuses unknown, deleted or finished tasks and days that have passed.

## Data

All SQL values are bound parameters. The few dynamic statements interpolate only column lists built
from constants in the code, or a table name taken from a backup file and quoted. Backups are plain
SQLite files and are not encrypted: keep them somewhere private. Restores never touch the open
database; a validated copy replaces it at the next start, and the replaced file is kept.

## What ASCEND does not do

No account, no cloud service and no telemetry. The window itself has no network access at all (the
Content Security Policy allows no connections), and the journey Electron test and a packaged-build
network log verify that a normal session makes no outside request.

## Updates

The one thing that can reach the internet is the update check, and it runs in the main process, never
in the window.

- **Off by default.** ASCEND contacts GitHub only when the person presses **Check for updates** or
  turns on **Check when ASCEND starts** (the `checkForUpdates` setting, `false` by default).
- **Where.** Only the GitHub releases of the project named in the build (`publish` in
  `electron-builder.yml`, written into the installed copy as `resources/app-update.yml`). The window
  cannot name a server, a file or a version: the four update channels take no input, and a page that
  sends any is refused.
- **What is sent.** An ordinary HTTPS request for the release's `latest.yml`. No account, no id, no
  data from ASCEND.
- **Step by step.** A check never downloads. A download never installs. Installing needs a separate
  choice, makes a backup first and is refused if the backup fails. Automatic install on quit, pre-release
  versions and downgrades are all off.
- **Integrity.** The downloaded installer must match the SHA-512 in `latest.yml`. When the installer
  is code-signed, the build also records the certificate's publisher name and an installed copy
  accepts only updates signed by that publisher. **Until a certificate is used, that second check is
  absent**: an unsigned update is protected by HTTPS and the checksum only, so whoever controls the
  GitHub release controls what gets installed. Protect the GitHub account (two-factor sign-in) and
  see `docs/UPDATES.md` for signing.
- **Errors.** A failed check shows a short sentence. Addresses, paths and raw errors never reach
  the window (`tests/unit/ipc-security.test.ts`, `tests/unit/updater.test.ts`).

## Known limits

- Reminder and task text is stored and shown as typed, with no encryption on disk.
- Anyone who can use your Windows account can read the data folder.
- `npm audit` reports advisories in build-time packages (`electron-builder` and its dependencies).
  They are not part of the shipped app. Do not run `npm audit fix --force`.
