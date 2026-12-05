@echo off
rem Copyright (c) 2026 Jacek Garbuliński Blixild, blixild.com
rem SPDX-License-Identifier: Apache-2.0
rem @TITLE@.cmd   @TITLE@ on Windows: double-click to start (start.cmd, filled by build.sh). It starts the agent's
rem own launcher (.@NAME@\agent\launch.js) on the engine for this computer's processor, with no console window; the
rem first start's questions and then the agent open in the browser. Running this file is the person's consent to run
rem the folder's own programs: Windows' "downloaded from the internet" mark goes from the folder's own part and from
rem this file, so Windows' security box ("Unknown Publisher") asks at the first start only (it asked at every start
rem until 5 Dec 2026); never from the files people put in the folder (as `zsh start` does on a Mac).
setlocal
set "KIT=%~dp0.@NAME@"
set "SELF=%~f0"
set "ARCH=windows-x64"
if /i "%PROCESSOR_ARCHITECTURE%"=="ARM64" set "ARCH=windows-arm64"
if /i "%PROCESSOR_ARCHITEW6432%"=="ARM64" set "ARCH=windows-arm64"
if not exist "%KIT%\opencode\%ARCH%\opencode.exe" (
  echo @TITLE@ couldn't find its engine for this computer in "%KIT%". Unzip the whole folder and try again.
  pause
  exit /b 2
)
powershell -NoProfile -NonInteractive -ExecutionPolicy Bypass -Command "Get-ChildItem -LiteralPath $env:KIT -Recurse -File | Unblock-File; Unblock-File -LiteralPath $env:SELF" >nul 2>&1
set "BUN_BE_BUN=1"
start "" /b powershell -NoProfile -NonInteractive -WindowStyle Hidden -Command "Start-Process -WindowStyle Hidden -FilePath ($env:KIT + '\opencode\' + $env:ARCH + '\opencode.exe') -ArgumentList ([char]34 + $env:KIT + '\agent\launch.js' + [char]34 + ' app')"
endlocal
