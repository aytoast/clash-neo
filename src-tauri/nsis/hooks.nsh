!macro NSIS_HOOK_PREINSTALL
  nsExec::ExecToLog `taskkill /F /T /IM clash-neo.exe`
  nsExec::ExecToLog `powershell -NoProfile -WindowStyle Hidden -Command "Get-Process -Name mihomo -ErrorAction SilentlyContinue | Where-Object { $$_.Path -like '$INSTDIR*' } | Stop-Process -Force -ErrorAction SilentlyContinue"`
  Sleep 600
  !insertmacro CheckIfAppIsRunning "$INSTDIR\sidecar\mihomo.exe" "Mihomo"
!macroend

!macro NSIS_HOOK_PREUNINSTALL
  nsExec::ExecToLog `taskkill /F /T /IM clash-neo.exe`
  nsExec::ExecToLog `powershell -NoProfile -WindowStyle Hidden -Command "Get-Process -Name mihomo -ErrorAction SilentlyContinue | Where-Object { $$_.Path -like '$INSTDIR*' } | Stop-Process -Force -ErrorAction SilentlyContinue"`
  Sleep 600
  !insertmacro CheckIfAppIsRunning "$INSTDIR\sidecar\mihomo.exe" "Mihomo"
!macroend
