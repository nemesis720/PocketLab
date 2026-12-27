Unicode True
!include "MUI2.nsh"
!include "x64.nsh"
!include "LogicLib.nsh"
!include "nsDialogs.nsh"
!include "WordFunc.nsh"
!define KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\PocketLabDesktop"
Var Action
Var Previous
Var UpdateRadio
Var RepairRadio
Var RemoveRadio
Name "PocketLab"
OutFile "PocketLab-Setup-0.7.1.exe"
InstallDir "$LOCALAPPDATA\Programs\PocketLab"
RequestExecutionLevel user
SetCompressor /SOLID lzma
BrandingText "PocketLab    /    Windows x64"
VIProductVersion "0.7.1.0"
VIAddVersionKey "ProductName" "PocketLab"
VIAddVersionKey "FileDescription" "PocketLab Desktop"
VIAddVersionKey "LegalCopyright" "PocketLab"
VIAddVersionKey "FileVersion" "0.7.1.0"
VIAddVersionKey "ProductVersion" "0.7.1"
!define MUI_ICON "PocketLab.ico"
!define MUI_UNICON "PocketLab.ico"
!define MUI_WELCOMEPAGE_TITLE "Set up PocketLab"
!define MUI_WELCOMEPAGE_TEXT "Close any running PocketLab session first.$\r$\n$\r$\nSetup checks package sources and prepares Python 3.11, CPU, OpenML and optional NVIDIA CUDA or DirectML runtimes. Your previous Downloads folder stays unchanged.$\r$\n$\r$\nConnect to the internet and allow several GB of free space. The first download can take several minutes.$\r$\n$\r$\nInstall location$\r$\n$INSTDIR"
!define MUI_FINISHPAGE_RUN
!define MUI_FINISHPAGE_RUN_FUNCTION Launch
!define MUI_FINISHPAGE_RUN_TEXT "Open PocketLab"
!define MUI_FINISHPAGE_SHOWREADME "$INSTDIR\ReadMe.txt"
!define MUI_FINISHPAGE_SHOWREADME_NOTCHECKED
!define MUI_FINISHPAGE_SHOWREADME_TEXT "Read the OpenML example and setup notes"
!define MUI_PAGE_CUSTOMFUNCTION_PRE WelcomeOnly
!insertmacro MUI_PAGE_WELCOME
Page custom Options ApplyOptions
!define MUI_PAGE_CUSTOMFUNCTION_SHOW ProgressTitle
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!define MUI_UNCONFIRMPAGE_TEXT_TOP "Close PocketLab first. Uninstall removes the app, shortcuts and its managed Python environments, including extra packages. Your workspace, settings and phone pairing stay on this PC. To revoke pairing, use Runtime > Pair phone before uninstalling."
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"
ShowInstDetails show
Function .onInit
  ${IfNot} ${RunningX64}
    MessageBox MB_ICONSTOP "PocketLab needs 64-bit Windows."
    Abort
  ${EndIf}
  StrCpy $INSTDIR "$LOCALAPPDATA\Programs\PocketLab"
  StrCpy $Action "install"
  ReadRegStr $Previous HKCU "${KEY}" "DisplayVersion"
  IfFileExists "$INSTDIR\.pocketlab-install" known
  ReadRegStr $0 HKCU "${KEY}" "InstallLocation"
  StrCmp $0 "$INSTDIR" known
  IfFileExists "$INSTDIR\*.*" 0 ready
  MessageBox MB_ICONSTOP "An existing folder is already present at $INSTDIR. Move it to a safe location before running setup."
  Abort
  known:
  IfFileExists "$INSTDIR\Uninstall.exe" maintenance
  IfFileExists "$INSTDIR\app.py" maintenance
  StrCmp $Previous "" ready
  maintenance:
  StrCpy $Action "update"
  StrCmp $Previous "" unknown
  ${VersionCompare} "$Previous" "0.7.1" $0
  StrCmp $0 "1" newer
  ; Existing installs default to update, including a repeat run.
  Goto ready
  newer:
  MessageBox MB_ICONSTOP "PocketLab $Previous is newer than this installer. Use the newer setup file."
  Abort
  unknown:
  StrCpy $Previous "version unknown"
  ready:
FunctionEnd

Function WelcomeOnly
  StrCmp $Action "install" +2
  Abort
FunctionEnd

Function Options
  StrCmp $Action "install" 0 +2
  Abort
  !insertmacro MUI_HEADER_TEXT "Manage PocketLab" "Installed version: $Previous    /    Setup version: 0.7.1"
  nsDialogs::Create 1018
  Pop $0
  ${If} $0 == error
    Abort
  ${EndIf}
  ${NSD_CreateLabel} 0 0 100% 16u "Close PocketLab before continuing. Choose one option."
  Pop $0
  ${NSD_CreateRadioButton} 0 18u 100% 12u "Update to 0.7.1"
  Pop $UpdateRadio
  ${NSD_CreateLabel} 12u 32u 94% 20u "Apply the files in this installer and reuse working Python environments."
  Pop $0
  ${NSD_CreateRadioButton} 0 54u 100% 12u "Repair PocketLab"
  Pop $RepairRadio
  ${NSD_CreateLabel} 12u 68u 94% 23u "Restore app files and shortcuts. Reinstall required packages and test CPU and GPU. Internet required."
  Pop $0
  ${NSD_CreateRadioButton} 0 93u 100% 12u "Uninstall PocketLab"
  Pop $RemoveRadio
  ${NSD_CreateLabel} 12u 107u 94% 21u "Remove PocketLab and its Python environments after confirmation."
  Pop $0
  ${NSD_CreateLabel} 0 132u 100% 16u "All three options keep your notebooks and settings."
  Pop $0
  ${If} $Action == "repair"
    ${NSD_Check} $RepairRadio
  ${Else}
    ${NSD_Check} $UpdateRadio
  ${EndIf}
  ${NSD_OnClick} $UpdateRadio ChangeAction
  ${NSD_OnClick} $RepairRadio ChangeAction
  ${NSD_OnClick} $RemoveRadio ChangeAction
  Push $UpdateRadio
  Call ChangeAction
  nsDialogs::Show
FunctionEnd

Function ChangeAction
  Pop $1
  GetDlgItem $0 $HWNDPARENT 1
  ${If} $1 == $RepairRadio
    SendMessage $0 ${WM_SETTEXT} 0 "STR:Repair"
  ${ElseIf} $1 == $RemoveRadio
    SendMessage $0 ${WM_SETTEXT} 0 "STR:Uninstall..."
  ${Else}
    SendMessage $0 ${WM_SETTEXT} 0 "STR:Update"
  ${EndIf}
FunctionEnd

Function ProgressTitle
  ${If} $Action == "update"
    !insertmacro MUI_HEADER_TEXT "Updating PocketLab" "Applying version 0.7.1 and checking your runtimes."
  ${ElseIf} $Action == "repair"
    !insertmacro MUI_HEADER_TEXT "Repairing PocketLab" "Restoring application files and packages."
  ${EndIf}
FunctionEnd

Function ApplyOptions
  ${NSD_GetState} $RemoveRadio $0
  ${If} $0 == ${BST_CHECKED}
    SetOutPath "$INSTDIR"
    ClearErrors
    WriteUninstaller "$INSTDIR\Uninstall.exe"
    IfErrors failed
    Exec '"$INSTDIR\Uninstall.exe"'
    IfErrors failed
    Quit
    failed:
    MessageBox MB_ICONSTOP "Could not launch the uninstaller. Close PocketLab and try again."
    Abort
  ${EndIf}
  StrCpy $Action "update"
  ${NSD_GetState} $RepairRadio $0
  ${If} $0 == ${BST_CHECKED}
    StrCpy $Action "repair"
  ${EndIf}
FunctionEnd
Function Launch
  SetOutPath "$INSTDIR"
  ExecShell "open" "$INSTDIR\Start.bat"
FunctionEnd
Section "PocketLab Desktop"
  SetShellVarContext current
  SetOutPath "$INSTDIR"
  FileOpen $0 "$INSTDIR\.pocketlab-install" w
  FileWrite $0 "PocketLab per-user installer"
  FileClose $0
  File "PocketLab\app.py"
  File "PocketLab\assistant.py"
  File "PocketLab\assistant.css"
  File "PocketLab\assistant.js"
  File "PocketLab\hardware.py"
  File "PocketLab\projects.py"
  File "PocketLab\verify.py"
  File "PocketLab\studio.js"
  File "PocketLab\studio.css"
  File "PocketLab\wireless.py"
  File "PocketLab\worker.py"
  File "PocketLab\notebook_pdf.py"
  File "PocketLab\requirements.txt"
  File "PocketLab\index.html"
  File "PocketLab\ui.js"
  File "PocketLab\Runtime-check.ipynb"
  SetOverwrite off
  File "PocketLab\runtimes.json"
  SetOverwrite on
  File "Start.bat"
  File "ReadMe.txt"
  File "prepare.py"
  File "PocketLab.ico"
  File "uv.exe"
  File "LICENSE-APACHE"
  File "LICENSE-MIT"
  File "/oname=cpu.in" "notebook.in"
  File "gpu.in"
  File "cuda.in"
  File "Containerfile"
  File ".dockerignore"
  File "Project.bat"
  File "Launch-Local-AI.bat"
  File "Remote.bat"
  File "Verify-RTX.bat"
  File "Windows-Guide.md"
  CreateDirectory "$INSTDIR\workspace"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\PocketLabDesktop" "DisplayName" "PocketLab Desktop"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\PocketLabDesktop" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\PocketLabDesktop" "DisplayVersion" "0.7.1"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\PocketLabDesktop" "DisplayIcon" "$INSTDIR\PocketLab.ico"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\PocketLabDesktop" "InstallLocation" "$INSTDIR"
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\PocketLabDesktop" "NoModify" 1
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\PocketLabDesktop" "NoRepair" 1
  DetailPrint "Finding 64-bit Python 3.11 and creating the server environment..."
  IfFileExists "$INSTDIR\.venv\Scripts\python.exe" 0 bootstrap
  nsExec::ExecToLog '"$INSTDIR\.venv\Scripts\python.exe" -I -c "import sys,struct,ssl,venv,subprocess;sys.exit(0 if sys.version_info[:2]==(3,11) and sys.maxsize>2**32 else 1)"'
  Pop $0
  StrCmp $0 "0" libraries
  bootstrap:
  IfFileExists "$INSTDIR\.venv\*.*" 0 createServer
  System::Call 'kernel32::GetTickCount() i.r1'
  ClearErrors
  Rename "$INSTDIR\.venv" "$INSTDIR\.venv-backup-$1"
  IfErrors 0 createServer
  MessageBox MB_ICONSTOP "Cannot back up the damaged server environment. Close PocketLab and try again."
  SetErrorLevel 1
  Abort
  createServer:
  nsExec::ExecToLog '"$INSTDIR\uv.exe" venv --no-config --no-project --no-progress --python 3.11 "$INSTDIR\.venv"'
  Pop $0
  StrCmp $0 "0" libraries
  MessageBox MB_ICONSTOP "Python setup failed. Check the download details and run setup again."
  SetErrorLevel 1
  Abort
  libraries:
  DetailPrint "PocketLab 0.7.1 - $Action"
  nsExec::ExecToLog '"$INSTDIR\.venv\Scripts\python.exe" -I -u "$INSTDIR\prepare.py" "$Action"'
  Pop $0
  StrCmp $0 "0" shortcuts
  MessageBox MB_ICONSTOP "Setup could not finish. Check Setup.log, then run the installer again."
  ExecShell "open" "$INSTDIR\Setup.log"
  SetErrorLevel 1
  Abort
  shortcuts:
  CreateShortcut "$DESKTOP\PocketLab.lnk" "$INSTDIR\Start.bat" "" "$INSTDIR\PocketLab.ico"
  CreateDirectory "$SMPROGRAMS\PocketLab"
  CreateShortcut "$SMPROGRAMS\PocketLab\PocketLab.lnk" "$INSTDIR\Start.bat" "" "$INSTDIR\PocketLab.ico"
  CreateShortcut "$SMPROGRAMS\PocketLab\Workspace.lnk" "$INSTDIR\workspace"
  CreateShortcut "$SMPROGRAMS\PocketLab\Verify RTX.lnk" "$INSTDIR\Verify-RTX.bat" "" "$INSTDIR\PocketLab.ico"
  CreateShortcut "$SMPROGRAMS\PocketLab\Launch Local AI.lnk" "$INSTDIR\Launch-Local-AI.bat" "" "$INSTDIR\PocketLab.ico"
  CreateShortcut "$SMPROGRAMS\PocketLab\OpenML example.lnk" "$INSTDIR\ReadMe.txt"
SectionEnd
Section "Uninstall"
  SetShellVarContext current
  StrCmp $INSTDIR "$LOCALAPPDATA\Programs\PocketLab" 0 skip
  IfFileExists "$INSTDIR\.pocketlab-install" confirmed
  ReadRegStr $0 HKCU "${KEY}" "InstallLocation"
  StrCmp $0 "$INSTDIR" 0 skip
  confirmed:
  Delete "$DESKTOP\PocketLab.lnk"
  Delete "$SMPROGRAMS\PocketLab\PocketLab.lnk"
  Delete "$SMPROGRAMS\PocketLab\Workspace.lnk"
  Delete "$SMPROGRAMS\PocketLab\Verify RTX.lnk"
  Delete "$SMPROGRAMS\PocketLab\Launch Local AI.lnk"
  Delete "$SMPROGRAMS\PocketLab\OpenML example.lnk"
  RMDir "$SMPROGRAMS\PocketLab"
  ClearErrors
  RMDir /r "$INSTDIR\.venv-cuda"
  RMDir /r "$INSTDIR\.venv-cpu"
  RMDir /r "$INSTDIR\.venv-gpu"
  RMDir /r "$INSTDIR\.venv"
  RMDir /r "$INSTDIR\__pycache__"
  Delete "$INSTDIR\app.py"
  Delete "$INSTDIR\assistant.py"
  Delete "$INSTDIR\assistant.css"
  Delete "$INSTDIR\assistant.js"
  Delete "$INSTDIR\hardware.py"
  Delete "$INSTDIR\projects.py"
  Delete "$INSTDIR\verify.py"
  Delete "$INSTDIR\studio.js"
  Delete "$INSTDIR\studio.css"
  Delete "$INSTDIR\cuda.in"
  Delete "$INSTDIR\Containerfile"
  Delete "$INSTDIR\.dockerignore"
  Delete "$INSTDIR\Project.bat"
  Delete "$INSTDIR\Launch-Local-AI.bat"
  Delete "$INSTDIR\Remote.bat"
  Delete "$INSTDIR\Verify-RTX.bat"
  Delete "$INSTDIR\Windows-Guide.md"
  Delete "$INSTDIR\worker.py"
  Delete "$INSTDIR\wireless.py"
  Delete "$INSTDIR\notebook_pdf.py"
  Delete "$INSTDIR\requirements.txt"
  Delete "$INSTDIR\ui.js"
  Delete "$INSTDIR\index.html"
  Delete "$INSTDIR\Runtime-check.ipynb"
  Delete "$INSTDIR\uv.exe"
  Delete "$INSTDIR\prepare.py"
  Delete "$INSTDIR\Start.bat"
  Delete "$INSTDIR\ReadMe.txt"
  Delete "$INSTDIR\PocketLab.ico"
  Delete "$INSTDIR\cpu.in"
  Delete "$INSTDIR\gpu.in"
  Delete "$INSTDIR\LICENSE-MIT"
  Delete "$INSTDIR\LICENSE-APACHE"
  IfErrors incomplete
  DeleteRegKey HKCU "${KEY}"
  Delete "$INSTDIR\Uninstall.exe"
  Goto done
  incomplete:
  MessageBox MB_ICONSTOP "Some files could not be removed. Close PocketLab and retry uninstall."
  SetErrorLevel 1
  Abort
  skip:
  MessageBox MB_ICONSTOP "This is not a recognized PocketLab installation."
  SetErrorLevel 1
  Abort
  done:
SectionEnd
