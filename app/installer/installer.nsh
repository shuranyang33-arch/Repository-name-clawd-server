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

; 改名过渡：旧版装的是 Clawd.exe。新安装器只会检查 Xiaoqian.exe 是否在运行，
; 这里先把还在运行的旧 Clawd.exe 关掉，免得文件被占用、覆盖失败。
!macro customInit
  nsExec::Exec 'taskkill /F /IM Clawd.exe'
  Pop $0
!macroend

; 安装向导里不出现「为所有用户安装」：只装给当前用户（装到 Program Files 需要管理员权限，自动更新会写不进去）
!macro customInstallMode
  StrCpy $isForceCurrentInstall "1"
!macroend
