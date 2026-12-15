# ASCEND 1.1.0

Updates from inside the app, and support for signing the installer.

## New

- **Settings, Updates.** Check for a newer version, download it and install it from inside ASCEND. Nothing happens until you choose: a check does not download, and a download does not install.
- **Safe installs.** ASCEND makes a backup of your data before installing and does not install if the backup fails. Your data stays in `%APPDATA%\ASCEND`.
- **Still offline unless you ask.** ASCEND contacts GitHub only when you press **Check for updates** or turn on **Check when ASCEND starts**, which is off by default. It sends nothing about you or your data.
- **A badge on Settings** shows when a newer version is waiting.
- **Signing support.** Releases can now be signed, so Windows can show the publisher and installed copies accept only updates from the same publisher. Releases stay unsigned until a certificate is in place, so SmartScreen may still warn on first install.

## Install or update

Download `ASCEND-Setup-1.1.0.exe` below and run it over your existing copy. Check the file against `SHA256SUMS.txt`: in PowerShell run `Get-FileHash .\ASCEND-Setup-1.1.0.exe -Algorithm SHA256`. From the next release on, Settings, Updates can do this for you.

Copies of 1.0.0 cannot update themselves. Install 1.1.0 by hand once.

## Known limits

- 64-bit Windows only.
- The installer is unsigned until a certificate is added (see above).
