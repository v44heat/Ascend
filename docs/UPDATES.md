# Updates and signing

## What the person sees

**Settings, Updates** shows the installed version and one button.

1. **Check for updates** asks GitHub for the newest release. Nothing is downloaded.
2. If a newer version exists, **Download update** appears, with its version number. Settings in the sidebar gets an "Update" badge.
3. When the download is finished, **Restart and install** appears. Choosing it makes a backup of your data, closes ASCEND, installs the new version and opens it again. If the backup fails, nothing is installed.

**Check when ASCEND starts** is off by default. Turned on, ASCEND checks once, about 15 seconds after it opens, and shows the badge if there is something newer. It never downloads or installs by itself, and it never checks while it starts hidden in the tray.

ASCEND contacts GitHub at no other time. A copy that is not the installed Windows program (a development run, for instance) says so and offers nothing.

## How it works

- The installer writes `resources/app-update.yml` into the program. It names the GitHub project (`v44heat/Ascend`, set under `publish` in `electron-builder.yml`).
- On a check, ASCEND reads `latest.yml` from the newest non-draft, non-pre-release GitHub release. That file names the installer, its size and its SHA-512.
- A download fetches the installer (using the blockmap to fetch only what changed, when it can) and checks the SHA-512 before keeping it.
- Installing runs that installer silently, in the same folder and for the same user. Your data in `%APPDATA%\ASCEND` is not touched, and the database upgrade works exactly as for a manual install (a `before-vN` copy is kept).
- The main process does all of this. The window can only ask for the four steps and receives a short summary of the state.

## Signing

Signing proves the installer came from you and was not changed. Unsigned installers still work, but Windows SmartScreen warns on first run, and updates are protected by HTTPS and the checksum only (see `docs/SECURITY.md`).

Signing is off until a certificate is supplied, so nothing in the build breaks without one.

### Option 1: a certificate file (.pfx)

Buy a code-signing certificate from a certificate authority. Then, in the same PowerShell window you build in:

```powershell
$env:CSC_LINK = "C:\path\to\certificate.pfx"
$env:CSC_KEY_PASSWORD = "the password"
npm run dist
```

electron-builder signs the program and the installer, and records the certificate's publisher name in `app-update.yml`. From then on, installed copies accept only updates signed by that publisher. Never commit the `.pfx` or the password. A new certificate with a different publisher name will make older installed copies reject its updates, so keep one identity for the life of the app.

### Option 2: Azure Trusted Signing

A cloud service with no certificate file. Create the account and certificate profile in Azure, sign in as the service principal through the `AZURE_TENANT_ID`, `AZURE_CLIENT_ID` and `AZURE_CLIENT_SECRET` environment variables, and add the account to `electron-builder.yml` under `win`:

```yaml
azureSignOptions:
  publisherName: <the publisher name on your certificate profile>
  endpoint: https://<region>.codesigning.azure.net
  certificateProfileName: <profile>
  codeSigningAccountName: <account>
```

Check electron-builder's current documentation for the exact fields before relying on this; I could not exercise Azure signing here.

### Check that a build is signed

In PowerShell, on the built installer:

```powershell
Get-AuthenticodeSignature .\release\ASCEND-Setup-1.1.0.exe | Format-List Status, SignerCertificate
```

`Status` must be `Valid`. Do the same for `release\win-unpacked\ASCEND.exe`.

## Test the update path (Windows)

The real download and install cannot be tested without two published versions, so use the first real update as the test, on a spare Windows account or VM before telling anyone:

1. Install 1.1.0 from its GitHub release. Create some data.
2. Build 1.1.1 (`package.json` version, `CHANGELOG.md` and `docs/RELEASE-NOTES-1.1.1.md`), run `npm run dist`, `npm run release:checksums`, `npm run release:verify`, and publish it as a normal release with all four files.
3. In the installed 1.1.0: Settings, Updates, **Check for updates**. It shows "Version 1.1.1 is available" and the Settings badge.
4. **Download update**, then **Restart and install**. ASCEND closes and reopens as 1.1.1 with your data intact. A backup made just before the install is in the Backup & Restore list, and `ascend.db.before-vN` exists only if the database version changed.
5. Check again: "You have the latest version".
6. With Wi-Fi off, **Check for updates** shows "Could not reach GitHub".
7. Turn on **Check when ASCEND starts**, publish a 1.1.2, and restart 1.1.1: after about 15 seconds the badge appears and nothing downloads.

If an update fails, run the new installer by hand. It upgrades the same way.

## If something goes wrong

- **"No release information was found"**: the newest release has no `latest.yml`, or is a draft or pre-release. Upload the file or publish the release.
- **"did not pass its safety check"**: the installer and `latest.yml` disagree, or a signed app got an update signed by someone else. Run `npm run release:verify`, rebuild and upload again.
- **Never edit or replace the installer of a published release.** The checksum is in `latest.yml`. Publish a new version instead.
