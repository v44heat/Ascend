# Version 1.1: signing and updates

This is the first release after the ten build phases, so it is not a numbered phase and has no phase branch name from the original spec. The branch below follows the same pattern.

## Delivered

- **Update checks from GitHub releases.** `electron-updater` reads the latest release of `v44heat/Ascend`. The work happens in the main process (`src/main/updater.ts`, `src/main/electron-update-driver.ts`). The window only asks for four steps and gets a short state back.
- **Opt-in, and step by step.** Off by default (`checkForUpdates` setting). A check never downloads, a download never installs, and installing needs its own choice. Automatic install on quit, pre-releases and downgrades are off.
- **Backup before install.** The install makes a backup first and is refused if the backup fails.
- **Settings, Updates card** with the version, one button for the current step, a progress bar, plain-language errors and the start-up check switch. A badge on Settings in the sidebar while an update is waiting.
- **Signing support.** `CSC_LINK` and `CSC_KEY_PASSWORD` sign the program and installer and pin the publisher for updates. Nothing changes for an unsigned build. Azure Trusted Signing is documented.
- **Release files.** The build now writes `latest.yml` and a blockmap beside the installer, and `npm run release:verify` checks that the installer, `latest.yml`, blockmap and checksums agree before you upload.
- **Documentation.** `docs/UPDATES.md` (user flow, how it works, signing, the update test plan), `docs/RELEASE-NOTES-1.1.0.md`, and updates to `docs/SECURITY.md`, `docs/TESTING.md`, `docs/RELEASE.md`, the README and the changelog.
- Version 1.1.0. Four new IPC channels (68 in all). One new dependency: `electron-updater`. No database change.

## Limits and honest caveats

- **The real update has not been run.** It needs an installed Windows copy and two published releases. Here, the service, the GitHub wrapper (over a stand-in), the IPC rules, the window and the release-file checks are tested, and a packaged Linux build was shown to load the updater and refuse politely. The first real update is the test: follow "Test the update path" in `docs/UPDATES.md` on a spare account or VM before telling anyone.
- **The installer is still not built or run here**, for the reason given in `docs/PHASE-10.md`: Wine crashes in this sandbox, so `latest.yml` and the blockmap come out of your Windows build, not mine. `app-update.yml` (the GitHub project written into the program) was produced here and checked.
- **Unsigned means a weaker update check.** Without a certificate an update is protected by HTTPS and the SHA-512 only, so whoever controls the GitHub release controls what installs. Use two-factor sign-in on the GitHub account and sign releases as soon as you can.
- **1.0.0 cannot update itself.** People on 1.0.0 install 1.1.0 by hand once.
- Azure Trusted Signing fields in `docs/UPDATES.md` are from the tool's documented options and were not exercised.
- `npm audit` still lists advisories in the build tooling. They do not ship. Do not run `npm audit fix --force`.

## Manual verification (Windows)

1. `npm ci`, `npm run check` (475 tests), `npm run test:e2e`.
2. Run the app from `npm run package:dev`: Settings shows **Updates**, and since that copy is not installed it says updates work in the installed app.
3. `npm run dist`, `npm run release:checksums`, `npm run release:verify`. The last must print "ready to upload".
4. Install the 1.1.0 installer over 1.0.0: data intact, Settings, Updates shows version 1.1.0 and **Check for updates** says it has not looked yet.
5. Follow "Test the update path" in `docs/UPDATES.md` with a 1.1.1 test release.
6. Publish 1.1.0 with the four files (`docs/RELEASE.md`).

## Verified here

On Linux under a virtual display: type check, lint, format check and all unit and component tests; the Electron suite; the packaged Linux build (search, lazy pages, no outside requests, the updater loads and an update check is refused with a clear message); the install, upgrade, uninstall and reinstall life cycle on the packaged build; the Windows folder build with the GitHub update settings written; and a clean install from the zip.

## Files

### Created

- `src/main/updater.ts`, `src/main/electron-update-driver.ts`, `src/shared/updates.ts`
- `src/renderer/src/stores/updates.ts`, `src/renderer/src/features/settings/UpdatesCard.tsx`, `src/renderer/src/features/settings/Row.tsx`
- `scripts/verify-release.mjs`
- `docs/UPDATES.md`, `docs/VERSION-1.1.md`, `docs/RELEASE-NOTES-1.1.0.md`
- `tests/unit/updater.test.ts`, `tests/unit/update-driver.test.ts`

### Modified

- `package.json`, `package-lock.json` (version 1.1.0, `electron-updater`, `dist` passes `--publish never`, `release:verify`)
- `electron-builder.yml`, `vite.electron.ts`
- `src/shared/ipc.ts`, `src/shared/settings.ts`
- `src/main/index.ts`, `src/main/ipc/register.ts`, `src/preload/index.ts`
- `src/renderer/src/components/layout/AppShell.tsx`, `src/renderer/src/components/layout/Sidebar.tsx`, `src/renderer/src/features/settings/SettingsPage.tsx`
- `README.md`, `CHANGELOG.md`, `docs/RELEASE.md`, `docs/SECURITY.md`, `docs/TESTING.md`
- `tests/e2e/app.spec.ts`, `tests/renderer/app.test.tsx`, `tests/unit/ipc-security.test.ts`, `tests/unit/release.test.ts`, `tests/unit/settings-service.test.ts`

### Removed

None.

## Git (run these yourself)

Run all commands in the project folder. Version 1.0.0 (Phase 10) should already be merged into `main`.

### Create the branch, then add the files

```bash
git status
git switch main
git pull origin main
git switch -c feature/v1.1-signing-and-updates
```

`git status` should report a clean tree first. Extract `ascend-v1.1.zip` and copy the contents of its `ascend` folder over your project folder, replacing files. The zip holds no `.git` folder and nothing needs deleting. Then:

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

`node_modules/`, `dist/`, `release/` and `test-results/` must appear only as ignored. `package-lock.json` will show `electron-updater` and its dependencies as added.

### B. Stage and commit

```bash
git add .
git status
git commit -m "feat: opt-in update checks from GitHub releases and signing support (1.1.0)" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01C2EwZv3Md9jf1SchdUmpYK"
```

### C. Push the branch

```bash
git push -u origin feature/v1.1-signing-and-updates
```

### D. Open a pull request

On GitHub choose **Compare & pull request**. Set base to `main` and compare to `feature/v1.1-signing-and-updates`. Title it "Version 1.1: signing and updates" and review **Files changed**. For the description you can use:

```
Opt-in update checks from the project's GitHub releases (off by default; a check never downloads and a
download never installs; a backup is made before installing), a Settings Updates card and sidebar badge,
code-signing support through environment variables, release file verification (latest.yml, blockmap,
checksums), documentation, and tests. Four new IPC channels that take no input. One new dependency:
electron-updater. No database changes.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01C2EwZv3Md9jf1SchdUmpYK
```

### E. Merge into main

Preferred: on the pull request choose **Merge pull request** > **Confirm merge**.

Alternative from the terminal (use one method, not both):

```bash
git switch main
git pull origin main
git merge --no-ff feature/v1.1-signing-and-updates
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
git branch -d feature/v1.1-signing-and-updates
git push origin --delete feature/v1.1-signing-and-updates
git fetch --prune
```

Skip the second command if GitHub already deleted the remote branch.

### Then publish 1.1.0

After step F and the Windows checks above, follow `docs/RELEASE.md` ("Publish the GitHub release") with version 1.1.0: build, `npm run release:checksums`, `npm run release:verify`, tag `v1.1.0`, push the tag, and attach the installer, its `.blockmap`, `latest.yml` and `SHA256SUMS.txt` using `docs/RELEASE-NOTES-1.1.0.md`:

```bash
git tag -a v1.1.0 -m "ASCEND 1.1.0"
git push origin v1.1.0
gh release create v1.1.0 release/ASCEND-Setup-1.1.0.exe release/ASCEND-Setup-1.1.0.exe.blockmap release/latest.yml release/SHA256SUMS.txt --title "ASCEND 1.1.0" --notes-file docs/RELEASE-NOTES-1.1.0.md
```

I have not run any Git or GitHub command for you.

### If there are conflicts

1. `git switch feature/v1.1-signing-and-updates`, then `git pull origin main`.
2. `git status` lists the conflicted files. In each, keep the correct content and delete the `<<<<<<<`, `=======` and `>>>>>>>` markers.
3. For `package-lock.json`, resolve `package.json` first, then run `npm install`.
4. `npm run check`, then `git add <file>` for each resolved file, `git commit`, `git push`.

To back out before committing the merge: `git merge --abort`. Never force push or rewrite history.
