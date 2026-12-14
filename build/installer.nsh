; Extra steps for the ASCEND installer (included by electron-builder).
; Starting with Windows is stored as a per-user value; remove it when the program is uninstalled so no
; entry is left pointing at a missing file. The person's data in %APPDATA%\ASCEND is not touched.
!macro customUnInstall
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "ASCEND"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "com.ascend.desktop"
!macroend
