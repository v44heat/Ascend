# Phase 1: project foundation and design system

## Delivered

- Electron, React, TypeScript and Vite, with separate main and preload builds
- Secure IPC with sender verification and Zod validation
- Sidebar (collapsible), header (title, search, quick add, notifications, clock, settings)
- Windows title bar integrated with the theme
- Design system: buttons, icon buttons, tooltips, cards, badges, segmented control, switch, popover,
  dialog, confirmation dialog, toasts, skeletons, empty states
- Dark, light and system themes, saved across restarts
- Overview, Settings and About pages; clearly labelled pages for modules still to come
- ESLint, Prettier, Vitest, React Testing Library, Playwright

## Limits of this phase

- Search covers pages and actions. Searching records arrives in Phase 8.
- Quick add opens the relevant module; creation forms arrive with each module.
- Preferences are stored in JSON until SQLite arrives in Phase 2.
- Accent colour customisation and window position memory arrive in Phase 7.

## Manual verification (Windows)

1. `npm ci`, then `npm run check`. Everything should pass.
2. `npm run dev`. The window opens on Overview in the dark theme, with window controls drawn over
   ASCEND's own title bar. The window can be dragged by that bar.
3. Click each sidebar item. The header title follows. Try Ctrl 1 to Ctrl 7 and Ctrl ,.
4. Press Ctrl K, type `light`, press Enter. The theme, including the window controls, turns light.
5. In Settings choose System, then change Windows Settings > Personalisation > Colours. ASCEND follows.
6. Press Ctrl B. Hover an icon to see its tooltip.
7. Close the app and run `npm run dev` again. Theme and sidebar state are unchanged.
8. Settings > Restore defaults. Cancel has focus; confirming shows a message.
9. About ASCEND shows version 0.1.0 and the data folder.
10. Resize to the minimum size. Nothing should overlap or scroll sideways.
11. Disconnect from the internet and run `npm start`. The app works normally.
12. `npm run package:dev`, then run `release\win-unpacked\ASCEND.exe`. About shows "Packaged".
13. `npm run test:e2e` should report 1 passing test.

Windows SmartScreen may warn about the unsigned development build.

## Files

Phase 1 is the first phase: every file below is new. Nothing was modified or removed.

```
.editorconfig
.gitattributes
.gitignore
.nvmrc
.prettierignore
.prettierrc.json
README.md
docs/ARCHITECTURE.md
docs/PHASE-01.md
electron-builder.yml
eslint.config.js
package-lock.json
package.json
playwright.config.ts
scripts/build.mjs
scripts/dev.mjs
src/main/index.ts
src/main/ipc/create-handler.ts
src/main/ipc/register.ts
src/main/protocol.ts
src/main/security.ts
src/main/services/settings-service.ts
src/main/trusted-origin.ts
src/main/window.ts
src/preload/index.ts
src/renderer/index.html
src/renderer/src/App.tsx
src/renderer/src/components/brand/Mark.tsx
src/renderer/src/components/layout/AppShell.tsx
src/renderer/src/components/layout/Clock.tsx
src/renderer/src/components/layout/ErrorBoundary.tsx
src/renderer/src/components/layout/Header.tsx
src/renderer/src/components/layout/Notifications.tsx
src/renderer/src/components/layout/PageContent.tsx
src/renderer/src/components/layout/QuickAdd.tsx
src/renderer/src/components/layout/Sidebar.tsx
src/renderer/src/components/layout/TitleBar.tsx
src/renderer/src/components/ui/Badge.tsx
src/renderer/src/components/ui/Button.tsx
src/renderer/src/components/ui/Card.tsx
src/renderer/src/components/ui/ConfirmDialog.tsx
src/renderer/src/components/ui/Dialog.tsx
src/renderer/src/components/ui/EmptyState.tsx
src/renderer/src/components/ui/IconButton.tsx
src/renderer/src/components/ui/Popover.tsx
src/renderer/src/components/ui/SegmentedControl.tsx
src/renderer/src/components/ui/Skeleton.tsx
src/renderer/src/components/ui/Switch.tsx
src/renderer/src/components/ui/Toaster.tsx
src/renderer/src/components/ui/Tooltip.tsx
src/renderer/src/env.d.ts
src/renderer/src/features/about/AboutPage.tsx
src/renderer/src/features/modules/ModulePage.tsx
src/renderer/src/features/modules/modules.ts
src/renderer/src/features/overview/DayHorizon.tsx
src/renderer/src/features/overview/OverviewPage.tsx
src/renderer/src/features/search/CommandPalette.tsx
src/renderer/src/features/search/commands.ts
src/renderer/src/features/settings/SettingsPage.tsx
src/renderer/src/features/settings/shortcuts.ts
src/renderer/src/lib/api.ts
src/renderer/src/lib/cn.ts
src/renderer/src/lib/datetime.ts
src/renderer/src/lib/useDismiss.ts
src/renderer/src/lib/useNow.ts
src/renderer/src/lib/useShortcuts.ts
src/renderer/src/lib/useTheme.ts
src/renderer/src/main.tsx
src/renderer/src/navigation.ts
src/renderer/src/stores/navigation.ts
src/renderer/src/stores/settings.ts
src/renderer/src/stores/toasts.ts
src/renderer/src/styles/index.css
src/shared/csp.ts
src/shared/ipc.ts
src/shared/settings.ts
tests/e2e/app.spec.ts
tests/renderer/app.test.tsx
tests/renderer/commands.test.ts
tests/renderer/datetime.test.ts
tests/unit/security.test.ts
tests/unit/settings-service.test.ts
tsconfig.base.json
tsconfig.node.json
tsconfig.web.json
vite.config.ts
vite.electron.ts
vitest.config.ts
```

## Git (run these yourself)

Run all commands in the project folder.

### 1. Initial repository setup (once)

Create an **empty** repository on GitHub first (no README, licence or .gitignore). The first commit
holds only the repository basics, so that the Phase 1 pull request has the actual work to review.

```bash
git init
git branch -M main
git add .gitignore .gitattributes .editorconfig README.md
git commit -m "chore: initialize ASCEND desktop application"
git remote add origin YOUR_GITHUB_REPOSITORY_URL
git push -u origin main
```

### 2. Create the phase branch

```bash
git switch -c phase-01/foundation
```

(From Phase 2 onwards, run `git switch main` and `git pull origin main` first.)

### A. Inspect the working tree

```bash
git status
git status --ignored
git diff --stat
```

`node_modules/`, `dist/` and `release/` must appear only as ignored.

### B. Stage and commit

```bash
git add .
git status
git commit -m "feat: implement phase 01 - foundation"
```

### C. Push the branch

```bash
git push -u origin phase-01/foundation
```

### D. Open a pull request

On GitHub, choose **Compare & pull request** (or Pull requests > New pull request). Set base to
`main` and compare to `phase-01/foundation`. Title it "Phase 1: foundation and design system",
review **Files changed**, then create the pull request.

### E. Merge into main

Preferred: on the pull request, choose **Merge pull request** > **Confirm merge**.

Alternative from the terminal (use one method, not both):

```bash
git switch main
git pull origin main
git merge --no-ff phase-01/foundation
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
git branch -d phase-01/foundation
git push origin --delete phase-01/foundation
git fetch --prune
```

Skip the second command if GitHub already deleted the remote branch.

### If there are conflicts

1. `git switch phase-01/foundation`, then `git pull origin main`.
2. `git status` lists the conflicted files. In each, keep the correct content and delete the
   `<<<<<<<`, `=======` and `>>>>>>>` markers.
3. `npm run check`.
4. `git add <file>` for each resolved file, `git commit`, `git push`.

To back out before committing the merge: `git merge --abort`. Never force push or rewrite history.
