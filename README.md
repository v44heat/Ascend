# ASCEND

An offline-first personal productivity and life management app for Windows. No account, no cloud
service, no telemetry.

**Status:** Phase 1 of 10 (foundation and design system). Task, calendar, reminder, project, habit,
analytics and backup features are not built yet; their pages say which phase delivers them.

## Requirements

- Windows 10 or 11
- Node.js 22.12 or newer (LTS) and npm
- Git
- Internet access once, to install dependencies and download Electron. The app itself runs offline.

## Commands

| Command               | Purpose                                                 |
| --------------------- | ------------------------------------------------------- |
| `npm ci`              | Install the exact locked dependencies                   |
| `npm run dev`         | Run with hot reload (uses port 5173)                    |
| `npm start`           | Build, then run the production bundle                   |
| `npm run check`       | Type check, lint, format check and unit/component tests |
| `npm run test:e2e`    | Build, then run the Playwright Electron test            |
| `npm run package:dev` | Create an unpacked app in `release/win-unpacked/`       |
| `npm run format`      | Apply Prettier                                          |

The Windows installer and application icon belong to Phase 10.

## Keyboard shortcuts

| Keys       | Action                             |
| ---------- | ---------------------------------- |
| Ctrl K     | Search pages and actions           |
| Ctrl B     | Collapse or expand the sidebar     |
| Ctrl 1 – 7 | Open a main page, in sidebar order |
| Ctrl ,     | Open Settings                      |

## Data location

| How it runs                  | Folder                 |
| ---------------------------- | ---------------------- |
| Development (`dev`, `start`) | `%APPDATA%\ASCEND-dev` |
| Packaged app                 | `%APPDATA%\ASCEND`     |

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Phase 1: scope, verification and Git steps](docs/PHASE-01.md)
