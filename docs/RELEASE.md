# Release guide

How to build, check and publish an ASCEND release. The developer runs every Git and GitHub step by hand.

## What a release is

- Product name `ASCEND`, application id `com.ascend.desktop`, version from `package.json` (the single source; `package-lock.json`, `CHANGELOG.md` and `README.md` must match, and a unit test checks this).
- Files for every release: `ASCEND-Setup-<version>.exe`, a 64-bit NSIS installer; `ASCEND-Setup-<version>.exe.blockmap` and `latest.yml`, which installed copies read to find and download updates; and `SHA256SUMS.txt`. Upload all four.
- Updates are opt-in. An installed copy contacts the project's GitHub releases only when its owner presses **Check for updates** or turns on the start-up check, and installs only when they choose. Running a newer installer by hand also upgrades in place. See `docs/UPDATES.md`.

## Installer behaviour

| Topic          | Behaviour                                                                                                             |
| -------------- | --------------------------------------------------------------------------------------------------------------------- |
| Rights         | Per-user install, no administrator prompt                                                                             |
| Default folder | `%LOCALAPPDATA%\Programs\ASCEND`, changeable on the folder page                                                       |
| Shortcuts      | Desktop and Start menu                                                                                                |
| Upgrade        | Run a newer installer; it replaces the program in the same folder and keeps data                                      |
| Uninstall      | Removes the program, shortcuts and the Start-with-Windows entry. **Keeps** `%APPDATA%\ASCEND`                         |
| Data           | `%APPDATA%\ASCEND\ascend.db`, `settings.json`, backups and `ascend.db.before-vN` copies, outside the install folder   |
| Icon           | `build/icon.ico` (16 to 256 px) for the program, installer, uninstaller and shortcuts; `build/icon.png` is the source |
| Signing        | None. Windows SmartScreen may warn on first run                                                                       |

All of this is set in `electron-builder.yml` and `build/installer.nsh` and pinned by `tests/unit/release.test.ts`. To redraw the icon: `python3 scripts/make-icon.py` (needs Pillow).

## Build on Windows

```powershell
npm ci
npm run check
npm run test:e2e
npm run dist
npm run release:checksums
npm run release:verify
```

`npm run dist` writes `release\ASCEND-Setup-<version>.exe` and `release\win-unpacked\`. The first build downloads NSIS tooling, so it needs internet once. Expect warnings that no code-signing certificate is configured and that the repository cannot be detected; both are harmless here (nothing is published by the builder).

## Test the installer (Windows)

Use a Windows 10 or 11 machine or VM. Back up `%APPDATA%\ASCEND` first if it holds data you care about.

1. **Clean install.** With no `%APPDATA%\ASCEND` folder, run the installer. Change the folder on the folder page, finish, and start ASCEND from the desktop shortcut. The Start menu entry and the icon show the ASCEND mark. About shows "Packaged". Create a task, a habit and a reminder.
2. **Data location.** Close ASCEND (quit from the tray). `%APPDATA%\ASCEND\ascend.db` exists and the install folder holds no data.
3. **Upgrade.** Raise the version (for example 1.0.1 in `package.json`, `npm run dist`) and run that installer over the first. It offers the same folder, finishes without asking to uninstall first, and your task, habit and reminder are still there. Settings > Apps shows one ASCEND entry with the new version.
4. **Upgrade from an older phase.** Put a database from an earlier version at `%APPDATA%\ASCEND\ascend.db` before installing. After the first start your data is intact and `ascend.db.before-v5` sits next to it.
5. **Start with Windows.** Turn it on in Settings, then check Task Manager > Startup shows ASCEND.
6. **Uninstall.** Settings > Apps > ASCEND > Uninstall. The program folder, desktop and Start menu shortcuts and the Startup entry are gone. `%APPDATA%\ASCEND` and its data are still there.
7. **Reinstall.** Install again, even into a different folder. Everything from step 1 is back.
8. **Offline.** With Wi-Fi off, repeat a few steps. Nothing waits for the network.

## Checks already run on Linux

The packaged Linux build was run through the same life cycle with one data profile (`scripts/verify-lifecycle.mjs`): clean first start, program files replaced and started again, program folder deleted, reinstall into a different folder, and an older schema-4 database upgraded to schema 5 with a `before-v5` copy. See `docs/PHASE-10.md` for results and for what could not be exercised.

## Publish the GitHub release

Do this only after the Phase 10 pull request is merged and `main` is up to date locally.

```bash
git switch main
git pull origin main
npm ci
npm run check
npm run dist
npm run release:checksums
npm run release:verify
git tag -a v1.0.0 -m "ASCEND 1.0.0"
git push origin v1.0.0
```

Then create the release, either on GitHub or with the GitHub CLI:

- **On GitHub:** Releases > **Draft a new release**. Choose the tag `v1.0.0`, title it "ASCEND 1.0.0", paste `docs/RELEASE-NOTES-1.0.0.md` as the description, attach `release/ASCEND-Setup-1.0.0.exe`, `release/ASCEND-Setup-1.0.0.exe.blockmap`, `release/latest.yml` and `release/SHA256SUMS.txt`, leave **Set as a pre-release** off, then **Publish release**.
- **With `gh`:**

```bash
gh release create v1.0.0 release/ASCEND-Setup-1.0.0.exe release/ASCEND-Setup-1.0.0.exe.blockmap release/latest.yml release/SHA256SUMS.txt --title "ASCEND 1.0.0" --notes-file docs/RELEASE-NOTES-1.0.0.md
```

Afterwards download the installer from the release page, compare its hash with `SHA256SUMS.txt`, and run the install test once from that download.

If the release is wrong, delete it on GitHub (or `gh release delete v1.0.0`) and delete the tag (`git push origin --delete v1.0.0`, then `git tag -d v1.0.0`) before publishing again. Do not reuse a version number that people have already downloaded; publish 1.0.1 instead.

## Next releases

1. Change `version` in `package.json` and `package-lock.json` (two places), add a `## <version>` section to `CHANGELOG.md`, update the version in `README.md`, and copy `docs/RELEASE-NOTES-1.0.0.md` to a new notes file.
2. Never lower the database version: an older program refuses data made by a newer one and says so.
3. Follow the sections above.

## Versions after 1.0.0

The commands above use 1.0.0 as the example. For any later version, replace the number everywhere, and
use that version's notes file (`docs/RELEASE-NOTES-<version>.md`). `npm run release:verify` must
pass before you upload: it checks the installer, `latest.yml`, the blockmap and the checksums agree.
The release must be a normal release, not a draft or a pre-release, or installed copies will not see it.
