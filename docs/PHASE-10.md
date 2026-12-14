# Phase 10: production build and release

## Delivered

ASCEND 1.0.0, the first production release. Phase 10 adds no features and no database change.

- **Application name and version.** Product name `ASCEND`, id `com.ascend.desktop`, version 1.0.0 in `package.json` and `package-lock.json`, with `CHANGELOG.md` and the README matching (a test checks they agree).
- **Windows installer.** `npm run dist` builds `release/ASCEND-Setup-1.0.0.exe`, a 64-bit NSIS installer with a folder page, desktop and Start menu shortcuts, an uninstaller and an option to start ASCEND when it finishes.
- **Application icon.** The ASCEND mark (the tray icon, redrawn at full size) as `build/icon.ico` (16, 24, 32, 48, 64, 128 and 256 px) and `build/icon.png`. It is used for the program, the installer and uninstaller, and the shortcuts. `scripts/make-icon.py` regenerates it.
- **Installation location.** Per-user by default, so no administrator rights: `%LOCALAPPDATA%\Programs\ASCEND`, changeable in the installer.
- **Upgrades.** Running a newer installer replaces the program in place. The database is migrated on first start and a copy of the old one is kept (`ascend.db.before-vN`). A program older than the data refuses it with a clear message.
- **Uninstall behaviour.** Removes the program, shortcuts and the Start-with-Windows entry (`build/installer.nsh`). Your data in `%APPDATA%\ASCEND` is kept.
- **Persistent user data.** Data lives outside the install folder, so install, upgrade, uninstall and reinstall never touch it. Verified on the packaged build (below).
- **Release documentation.** `docs/RELEASE.md` (build, installer behaviour, Windows test script, how to publish the GitHub release), `docs/RELEASE-NOTES-1.0.0.md` (the text for the release page), `CHANGELOG.md`, and an Install section in the README.
- **Release tooling.** `npm run dist`, `npm run release:checksums` (writes `SHA256SUMS.txt`) and `scripts/verify-lifecycle.mjs`.
- **Release tests.** `tests/unit/release.test.ts` (12 tests) pins the identity, installer, uninstall and icon settings so they cannot change by accident.

## Limits and honest caveats

- **The installer itself was not finished here.** On this Linux machine electron-builder compiled the NSIS script (including `build/installer.nsh`) and packed the app, but its last step runs the installer stub under Wine to write the uninstaller, and Wine crashes in this sandbox even on a trivial command (`free(): invalid pointer`). So no `.exe` installer was produced or run here. On Windows that step needs no Wine, and `npm run dist` is expected to work; the Windows steps in `docs/RELEASE.md` are how you verify it. Treat the installer as built-but-unproven until you run them.
- The program folder `release/win-unpacked/ASCEND.exe` was built with the new icon; its icon resources are present, but I could not look at it on Windows.
- The installer is **not code-signed** (no certificate). SmartScreen may warn on first run. Signing needs a paid certificate and is left to you.
- No auto-update, by design: `publish` is off and the app makes no network requests.
- The builder warns that it cannot detect the repository. It is harmless because nothing is published by the builder. Adding a `repository` URL to `package.json` removes the warning.
- Linux-only verification for everything else, as in earlier phases. The tray, global shortcut, native notifications and Start with Windows need a Windows machine.
- `npm audit` still lists advisories in the build tooling (electron-builder). They do not ship in the app. Do not run `npm audit fix --force`.

## Manual verification (Windows)

Follow "Test the installer (Windows)" in `docs/RELEASE.md`. In short:

1. `npm ci`, `npm run check` (426 tests), `npm run test:e2e` (10 tests, about a minute).
2. `npm run dist`, then `npm run release:checksums`.
3. Clean install (changing the folder), create data, check `%APPDATA%\ASCEND\ascend.db`.
4. Install a version 1.0.1 build over it, then an old database: data intact, `before-v5` copy present.
5. Uninstall: program, shortcuts and Startup entry gone, `%APPDATA%\ASCEND` still there. Reinstall into another folder: data back.

## Verified here

On Linux under a virtual display:

- Type check, lint, format check and 426 unit and component tests in 24 files.
- 10 Electron tests, including the 45-second background reminder test.
- Installer configuration: the NSIS script compiled with the new settings; the installer's payload was packed; `release/win-unpacked/ASCEND.exe` was built with the icon. The final Wine step failed (above).
- Life cycle on the packaged Linux build with one data profile (`scripts/verify-lifecycle.mjs`), all passing:
  - the first start creates the data folder and a schema 5 database;
  - replacing the program files (an upgrade) and starting again keeps earlier data;
  - deleting the program folder (an uninstall) leaves the data folder and database;
  - installing into a different folder (a reinstall) shows all earlier data;
  - an older schema 4 database with 80 tasks upgrades to schema 5 with all tasks and a `before-v5` copy;
  - no console errors in any of those starts.
- Packaged Linux search, on-demand Analytics and Backup pages: no errors.
- A clean install from the zip (below).

## Files

Version is now 1.0.0. No new dependencies, no database change, no change to the application code.

### Created

- `build/icon.ico`, `build/icon.png`, `build/installer.nsh`
- `scripts/make-icon.py`, `scripts/checksums.mjs`, `scripts/verify-lifecycle.mjs`
- `docs/PHASE-10.md`, `docs/RELEASE.md`, `docs/RELEASE-NOTES-1.0.0.md`, `CHANGELOG.md`
- `tests/unit/release.test.ts`

### Modified

- `electron-builder.yml` (NSIS installer, icon, no publishing)
- `package.json` (version, `dist` and `release:checksums` scripts), `package-lock.json` (version)
- `README.md`

### Removed

None.

## Git (run these yourself)

Run all commands in the project folder. Phase 9 should already be merged into `main`.

### Create the phase branch, then add the files

```bash
git status
git switch main
git pull origin main
git switch -c phase-10/production-release
```

`git status` should report a clean tree first. Extract `ascend-phase-10.zip` and copy the contents of its `ascend` folder over your project folder, replacing files. The zip holds no `.git` folder and nothing needs deleting. The zip includes `build/icon.ico`; make sure `.gitignore` does not ignore the `build/` folder (`git status` in step A must list `build/` as new). Then:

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

`node_modules/`, `dist/`, `release/` and `test-results/` must appear only as ignored. `build/` must appear as new files.

### B. Stage and commit

```bash
git add .
git status
git commit -m "build: implement phase 10 - production installer and 1.0.0 release" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01C2EwZv3Md9jf1SchdUmpYK"
```

### C. Push the branch

```bash
git push -u origin phase-10/production-release
```

### D. Open a pull request

On GitHub choose **Compare & pull request**. Set base to `main` and compare to `phase-10/production-release`. Title it "Phase 10: production build and release" and review **Files changed**. For the description you can use:

```
Production packaging for ASCEND 1.0.0: a 64-bit per-user NSIS installer with a choice of install
folder, shortcuts and an uninstaller that keeps user data, the application icon, version 1.0.0,
checksum and life cycle scripts, release tests, release notes, a changelog and a release guide.
No feature, dependency or database changes.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01C2EwZv3Md9jf1SchdUmpYK
```

### E. Merge into main

Preferred: on the pull request choose **Merge pull request** > **Confirm merge**.

Alternative from the terminal (use one method, not both):

```bash
git switch main
git pull origin main
git merge --no-ff phase-10/production-release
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
git branch -d phase-10/production-release
git push origin --delete phase-10/production-release
git fetch --prune
```

Skip the second command if GitHub already deleted the remote branch.

### Then publish the production release

After step F, and after the Windows installer tests in `docs/RELEASE.md` pass, follow "Publish the GitHub release" there: build on Windows, create the checksums, tag `v1.0.0`, push the tag and attach `ASCEND-Setup-1.0.0.exe` and `SHA256SUMS.txt` to a GitHub release using `docs/RELEASE-NOTES-1.0.0.md`. I have not run any Git or GitHub command for you.

### If there are conflicts

1. `git switch phase-10/production-release`, then `git pull origin main`.
2. `git status` lists the conflicted files. In each, keep the correct content and delete the `<<<<<<<`, `=======` and `>>>>>>>` markers.
3. For `package-lock.json`, resolve `package.json` first, then run `npm install`.
4. `npm run check`, then `git add <file>` for each resolved file, `git commit`, `git push`.

To back out before committing the merge: `git merge --abort`. Never force push or rewrite history.
