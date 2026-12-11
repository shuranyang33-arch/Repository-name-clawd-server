!macro customInstall
  ClearErrors
  CreateShortCut "$newDesktopLink" "$appExe" "" "$appExe" 0 "" "" "${APP_DESCRIPTION}"
  IfErrors 0 +3
    MessageBox MB_ICONSTOP "无法创建桌面快捷方式。$\nCould not create the desktop shortcut.$\nDesktop-Verknüpfung konnte nicht erstellt werden."
    Abort
  WinShell::SetLnkAUMI "$newDesktopLink" "${APP_ID}"
  ClearErrors
  CreateShortCut "$SMPROGRAMS\小钳（下载版）.lnk" "$appExe" "" "$appExe" 0 "" "" "${APP_DESCRIPTION}"
  IfErrors 0 +3
    MessageBox MB_ICONSTOP "无法创建开始菜单快捷方式。$\nCould not create the Start menu shortcut.$\nStartmenü-Verknüpfung konnte nicht erstellt werden."
    Abort
  WinShell::SetLnkAUMI "$SMPROGRAMS\小钳（下载版）.lnk" "${APP_ID}"
  StrCpy $launchLink "$appExe"
!macroend

!macro customUnInstall
  ${ifNot} ${isUpdated}
    WinShell::UninstShortcut "$SMPROGRAMS\小钳（下载版）.lnk"
    Delete "$SMPROGRAMS\小钳（下载版）.lnk"
  ${endIf}
!macroend
