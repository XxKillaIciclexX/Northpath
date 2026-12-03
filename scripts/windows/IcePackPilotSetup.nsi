Unicode true
!include "MUI2.nsh"
!include "x64.nsh"
!include "WordFunc.nsh"

!ifdef STREAMER_SETUP
!define PRODUCT "Ice Pack Companion Streamer"
!define INSTALL_PARENT "$LOCALAPPDATA\IcePackCompanionStreamer"
!define INSTALL_FOLDER "${INSTALL_PARENT}\app"
!define SHORTCUT "$SMPROGRAMS\${PRODUCT}.lnk"
!define UNINSTALL_KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\IcePackCompanionStreamer"
!define PREVIOUS_APP "${INSTALL_PARENT}\previous-app"
Var Upgrade
Var SetupMutex
!else
!define PRODUCT "Ice Pack Companion Pilot"
!define INSTALL_PARENT "$LOCALAPPDATA\IcePackCompanionPilot"
!define INSTALL_FOLDER "${INSTALL_PARENT}\v${PILOT_VERSION}"
!define SHORTCUT "$SMPROGRAMS\${PRODUCT} ${PILOT_VERSION}.lnk"
!define UNINSTALL_KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\IcePackCompanionPilot-${PILOT_VERSION}"
!endif

Name "${PRODUCT} ${PILOT_VERSION}"
OutFile "${SETUP_FILE}"
InstallDir "${INSTALL_FOLDER}"
RequestExecutionLevel user
SetCompressor /SOLID lzma
VIProductVersion "${PILOT_VERSION}.0.0"
VIAddVersionKey "ProductName" "${PRODUCT}"
VIAddVersionKey "FileDescription" "${PRODUCT} Windows setup"
VIAddVersionKey "FileVersion" "${PILOT_VERSION}.0.0"
VIAddVersionKey "CompanyName" "Northpath"
VIAddVersionKey "LegalCopyright" "Northpath"

!define MUI_WELCOMEPAGE_TEXT "Install ${PRODUCT} for this Windows user. It includes its own Node.js runtime. Open it from the Start menu after setup."
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!ifdef STREAMER_SETUP
!define MUI_FINISHPAGE_RUN
!define MUI_FINISHPAGE_RUN_TEXT "Open Ice Pack Companion"
!define MUI_FINISHPAGE_RUN_FUNCTION OpenStreamer
!endif
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"

Function .onInit
  ${IfNot} ${RunningX64}
    MessageBox MB_ICONSTOP "This setup requires 64-bit Windows."
    Abort
  ${EndIf}
  SetRegView 64
  SetShellVarContext current
  StrCpy $INSTDIR "${INSTALL_FOLDER}"
  !ifdef STREAMER_SETUP
  System::Call 'kernel32::CreateMutexW(p 0, i 0, w "Local\Northpath.IcePackCompanionSetup") p.r0 ?e'
  Pop $1
  ${If} $0 == 0
  ${OrIf} $1 == 183
    MessageBox MB_ICONSTOP "Close the other Companion setup window and try again."
    Abort
  ${EndIf}
  StrCpy $SetupMutex $0
  StrCpy $Upgrade 0
  IfFileExists "$INSTDIR\*.*" streamer_existing
  IfFileExists "${PREVIOUS_APP}\streamer-install.json" streamer_recover ready
  streamer_recover:
    ClearErrors
    Rename "${PREVIOUS_APP}" "$INSTDIR"
    IfErrors streamer_unavailable
  streamer_existing:
    IfFileExists "$INSTDIR\streamer-install.json" 0 streamer_unavailable
    ReadRegStr $0 HKCU "${UNINSTALL_KEY}" "DisplayVersion"
    ${VersionCompare} "${PILOT_VERSION}" "$0" $1
    ${If} $1 == 2
      MessageBox MB_ICONSTOP "A newer version of Companion is already installed."
      Abort
    ${EndIf}
    StrCpy $Upgrade 1
    StrCpy $2 0
  wait_for_app:
    System::Call 'kernel32::OpenMutexW(i 0x100000, i 0, w "Local\Northpath.IcePackCompanionStreamer") p.r0'
    StrCmp $0 0 ready
    System::Call 'kernel32::CloseHandle(p r0)'
    IntOp $2 $2 + 1
    ${If} $2 >= 25
      MessageBox MB_ICONSTOP "Stop Companion in Operations Center, close the app, then run setup again."
      Abort
    ${EndIf}
    Sleep 200
    Goto wait_for_app
  streamer_unavailable:
    MessageBox MB_ICONSTOP "Setup could not open the existing Companion installation."
    Abort
  !else
  IfFileExists "$INSTDIR\*.*" 0 ready
  MessageBox MB_ICONSTOP "This app is already installed. Open it from the Start menu or uninstall it before reinstalling."
  Abort
  !endif
  ready:
FunctionEnd

!ifdef STREAMER_SETUP
Function OpenStreamer
  ; The new Operations Center checks this handle before starting.
  System::Call 'kernel32::CloseHandle(p $SetupMutex)'
  ClearErrors
  ExecShell "open" "${SHORTCUT}"
  IfErrors 0 opened
    MessageBox MB_ICONEXCLAMATION "Open Ice Pack Companion Streamer from the Start menu."
  opened:
FunctionEnd
!endif

Section "Install Companion"
  CreateDirectory "${INSTALL_PARENT}"
  ClearErrors
  GetTempFileName $0 "${INSTALL_PARENT}"
  IfErrors failed
  Delete "$0"
  CreateDirectory "$0"
  SetOutPath "$0"
  ClearErrors
  File /r "${PAYLOAD_FILES}"
  IfErrors cleanup
  WriteUninstaller "$0\Uninstall.exe"
  IfErrors cleanup
  SetOutPath "${INSTALL_PARENT}"
  !ifdef STREAMER_SETUP
  ${If} $Upgrade == 1
    System::Call 'kernel32::CreateFileW(w "$INSTDIR\runtime\node.exe", i 0x40000000, i 0, p 0, i 3, i 0x80, p 0) p.r1'
    ${If} $1 == -1
      MessageBox MB_ICONSTOP "Stop Companion services before upgrading."
      Goto cleanup
    ${EndIf}
    System::Call 'kernel32::CloseHandle(p r1)'
    ClearErrors
    IfFileExists "${PREVIOUS_APP}\streamer-install.json" 0 preserve_app
    RMDir /r "${PREVIOUS_APP}"
    IfErrors cleanup
    preserve_app:
    Rename "$INSTDIR" "${PREVIOUS_APP}"
    IfErrors cleanup
  ${EndIf}
  !endif
  Rename "$0" "$INSTDIR"
  IfErrors replace_failed

  SetOutPath "$INSTDIR"
  !ifdef STREAMER_SETUP
  CreateShortCut "${SHORTCUT}" "$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" '-NoProfile -STA -WindowStyle Hidden -ExecutionPolicy Bypass -File "$INSTDIR\scripts\Open-IcePackControlCenter.ps1"' "$INSTDIR\runtime\node.exe"
  !else
  CreateShortCut "${SHORTCUT}" "$INSTDIR\runtime\node.exe" '"$INSTDIR\Start-IcePackPilot.mjs"'
  !endif
  IfErrors rollback
  WriteRegStr HKCU "${UNINSTALL_KEY}" "DisplayName" "${PRODUCT} ${PILOT_VERSION}"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "Publisher" "Northpath"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "DisplayVersion" "${PILOT_VERSION}"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegDWORD HKCU "${UNINSTALL_KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNINSTALL_KEY}" "NoRepair" 1
  IfErrors rollback
  !ifdef STREAMER_SETUP
  ${If} $Upgrade == 1
    RMDir /r "${PREVIOUS_APP}"
  ${EndIf}
  !endif
  Goto done

  rollback:
    SetOutPath "${INSTALL_PARENT}"
    !ifdef STREAMER_SETUP
    ${If} $Upgrade == 1
      RMDir /r "$INSTDIR"
      Rename "${PREVIOUS_APP}" "$INSTDIR"
      Goto failed
    ${EndIf}
    !endif
    Delete "${SHORTCUT}"
    DeleteRegKey HKCU "${UNINSTALL_KEY}"
    RMDir /r "$INSTDIR"
    Goto failed
  replace_failed:
    !ifdef STREAMER_SETUP
    ${If} $Upgrade == 1
      Rename "${PREVIOUS_APP}" "$INSTDIR"
    ${EndIf}
    !endif
  cleanup:
    SetOutPath "${INSTALL_PARENT}"
    RMDir /r "$0"
  failed:
    SetErrorLevel 1
    Abort "Setup could not install ${PRODUCT}."
  done:
SectionEnd

Function un.onInit
  SetRegView 64
  SetShellVarContext current
  ${If} $INSTDIR != "${INSTALL_FOLDER}"
    MessageBox MB_ICONSTOP "Open the Companion uninstaller from Windows Installed apps."
    Abort
  ${EndIf}
FunctionEnd

Section "Uninstall"
  SetOutPath "${INSTALL_PARENT}"
  Delete "$INSTDIR\runtime\node.exe"
  IfFileExists "$INSTDIR\runtime\node.exe" running
  ClearErrors
  RMDir /r "$INSTDIR"
  IfErrors running
  Delete "${SHORTCUT}"
  DeleteRegKey HKCU "${UNINSTALL_KEY}"
  RMDir "${INSTALL_PARENT}"
  Goto done
  running:
    SetErrorLevel 1
    Abort "Stop Companion from its app window, close the window, then retry uninstall."
  done:
SectionEnd
