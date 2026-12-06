# Copyright (c) 2026 Jacek Garbuliński Blixild, blixild.com
# SPDX-License-Identifier: Apache-2.0
# win-app-run.ps1   in the Windows VM, as its logged-in user (winps.sh, no --system): the built Folderhand folder
# tried end to end. Unzips $env:FH_ZIP (the zip build.sh wrote) into a fresh project folder C:\folderhand-test\Bakery
# (Folderhand lives in the project it helps with), starts the stand-in model service (local-model-stub.js, as check.sh
# step 16 does) on the folder's own engine, and runs win-app-check.js from $env:FH_TESTS on it. The VM reaches the Mac
# through its one shared folder (Parallels' WindowsTunnel, ~/Desktop/WindowsTunnel on the Mac, Z: in the VM): copy the
# zip, win-app-check.js, win-door.js, win-carried-check.js and local-model-stub.js there (and check/documents/ as documents\
# for the document command's case), then set both in lines before it, for example:
#   { printf '%s\n' '$env:FH_ZIP = "Z:\one-folder\Folderhand-0.8.0.zip"' '$env:FH_TESTS = "Z:\one-folder"';
#     cat win-app-run.ps1; } | ./winps.sh -
# $env:FH_PROJECT_ZIP as well (a project carried from a Mac, zipped with its Folderhand folder and conversations: check.sh's
# person A's ~/Documents/Project): unzipped into C:\folderhand-test\Carried and tried with win-carried-check.js after.
# $env:FH_LAUNCHER as well (app/launcher.cs, not shipped yet): compiled with Windows' own C# compiler into Folderhand.exe
# beside the project's Folderhand.cmd and tried with win-launcher-check.js after (copy it to the shared folder too).
$zip = (Resolve-Path $env:FH_ZIP).ProviderPath; $tests = (Resolve-Path $env:FH_TESTS).ProviderPath
$project = "C:\folderhand-test\Bakery"
if (Test-Path $project) { Remove-Item -Recurse -Force $project }
if (Test-Path "$project 2") { Remove-Item -Recurse -Force "$project 2" }
New-Item -ItemType Directory -Force $project | Out-Null
Expand-Archive -Force $zip $project
Set-Content -Encoding UTF8 "$project\notes.txt" "Orders for Saturday: 40 rye loaves."
# check.sh's three documents (check/documents/) in a documents folder beside the checks, for the document command's case
if (Test-Path "$tests\documents") { New-Item -ItemType Directory -Force "$project\letters" | Out-Null; Copy-Item -Force "$tests\documents\*.pdf" "$project\letters" }
$kit = "$project\Folderhand\.folderhand"
Get-ChildItem -LiteralPath $kit -Recurse -File | Unblock-File   # as Folderhand.cmd does
$arch = if ($env:PROCESSOR_ARCHITECTURE -eq "ARM64") { "windows-arm64" } else { "windows-x64" }
$engine = "$kit\opencode\$arch\opencode.exe"
$work = "C:\folderhand-test\checks"; New-Item -ItemType Directory -Force $work | Out-Null
Copy-Item -Force "$tests\win-app-check.js", "$tests\win-door.js", "$tests\win-carried-check.js", "$tests\local-model-stub.js" $work
$env:BUN_BE_BUN = "1"
$stub = Start-Process -PassThru -WindowStyle Hidden -FilePath $engine -ArgumentList "`"$work\local-model-stub.js`" 1234"
Start-Sleep 2
& $engine "$work\win-app-check.js" $project 1234 2>&1 | ForEach-Object { "$_" }
if ($env:FH_PROJECT_ZIP) {
  $carried = "C:\folderhand-test\Carried"
  if (Test-Path $carried) { Remove-Item -Recurse -Force $carried }
  Expand-Archive -Force (Resolve-Path $env:FH_PROJECT_ZIP).ProviderPath $carried
  Get-ChildItem -LiteralPath "$carried\Folderhand\.folderhand" -Recurse -File | Unblock-File
  & $engine "$work\win-carried-check.js" $carried 1234 2>&1 | ForEach-Object { "$_" }
}
if ($env:FH_LAUNCHER) {
  $csc = "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
  & $csc /nologo /target:winexe /optimize "/out:$project\Folderhand\Folderhand.exe" (Resolve-Path $env:FH_LAUNCHER).ProviderPath 2>&1 | ForEach-Object { "csc: $_" }
  Copy-Item -Force "$tests\win-launcher-check.js" $work
  & $engine "$work\win-launcher-check.js" $project 2>&1 | ForEach-Object { "$_" }
}
Stop-Process -Id $stub.Id -Force -ErrorAction SilentlyContinue
