# Security

ASCEND is offline and local. Its security model is: the window shows only the app's own files, and
everything it can do goes through a small, validated set of operations in the main process.

## Window

`contextIsolation` and `sandbox` are on and `nodeIntegration` is off. DevTools are off in a packaged
build. The renderer loads from the `app://ascend/` scheme, and a path that tries to leave the
renderer folder is refused. Navigation away from the app, new windows, `<webview>` and every web
permission request are denied. The Content Security Policy allows no remote content, no inline
scripts and no connections in production. The spell checker is off because it would download
dictionaries.

## IPC

There are 64 channels. For each one the main process:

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
outside the backup folder, a `..` path and a chosen file that is not a valid backup.

## Data

All SQL values are bound parameters. The few dynamic statements interpolate only column lists built
from constants in the code, or a table name taken from a backup file and quoted. Backups are plain
SQLite files and are not encrypted: keep them somewhere private. Restores never touch the open
database; a validated copy replaces it at the next start, and the replaced file is kept.

## What ASCEND does not do

No account, no cloud service, no telemetry, no update check and no network request. The journey
Electron test and a packaged-build network log verify the last point.

## Known limits

- Reminder and task text is stored and shown as typed, with no encryption on disk.
- Anyone who can use your Windows account can read the data folder.
- `npm audit` reports advisories in build-time packages (`electron-builder` and its dependencies).
  They are not part of the shipped app. Do not run `npm audit fix --force`.
