# Architecture

## Processes

```
Renderer (React, sandboxed)
   │  window.ascend            typed, named operations only
Preload (contextBridge)
   │  ipcRenderer.invoke
Main process
   ├─ ipc/        sender check → Zod validation → operation → safe result
   └─ services/   business logic and persistence
```

## Layout

| Path                          | Contents                                               |
| ----------------------------- | ------------------------------------------------------ |
| `src/shared/`                 | IPC contract, Zod schemas, CSP. Imported by all sides  |
| `src/main/`                   | App lifecycle, window, security, protocol, IPC         |
| `src/main/services/`          | Main-process services                                  |
| `src/preload/`                | The restricted bridge                                  |
| `src/renderer/src/components` | Design system (`ui/`), shell (`layout/`), brand        |
| `src/renderer/src/features`   | One folder per application feature                     |
| `src/renderer/src/stores`     | Zustand stores (renderer cache and UI state)           |
| `src/renderer/src/styles`     | Colour, type and motion tokens                         |
| `tests/`                      | `unit/` (Node), `renderer/` (React), `e2e/` (Electron) |

## Security

- `contextIsolation` and `sandbox` on, `nodeIntegration` off, DevTools off when packaged.
- The renderer is served from `app://ascend/`, with path traversal refused.
- Content Security Policy: no remote content, no inline scripts and no network connections in
  production. The dev server policy is relaxed only for Vite's hot reload.
- Navigation away from the app, new windows, webviews and web permissions are denied.
- The Chromium spell checker is disabled because it downloads dictionaries from Google.
- Every IPC call verifies the sender's URL and validates its payload. Internal error text is logged
  in the main process and never returned to the renderer.

## Adding an operation

1. Add the channel and types in `src/shared/ipc.ts`, and a Zod schema for its input.
2. Implement it in a service under `src/main/services/`.
3. Register it in `src/main/ipc/register.ts`.
4. Expose it in `src/preload/index.ts`.

## Design system

Colours are CSS variables in `styles/index.css`, defined once for light and once for `.dark`, and
exposed to Tailwind through `@theme`. Components use tokens (`bg-surface`, `text-muted`), never raw
colours. Green, amber and red are reserved for success, approaching and overdue states. Type uses
Segoe UI Variable, which ships with Windows 11 (Windows 10 falls back to Segoe UI), so nothing is
downloaded.

## Persistence

Phase 1 stores two preferences (theme, sidebar) in `settings.json`, written atomically by the main
process. An unreadable file is renamed, not deleted. In Phase 2, SQLite becomes the single source of
truth: `SettingsService` moves to the `settings` table and imports the existing JSON values once.

## Dependencies

Vite bundles every library into `dist/`, so all packages are `devDependencies` and the packaged app
contains no `node_modules`. Native modules (`better-sqlite3`, Phase 2) must go in `dependencies`,
and `npmRebuild` in `electron-builder.yml` must then be enabled. React Hook Form and Recharts are
added in the phases that first use them.
