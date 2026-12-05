# Copyright (c) 2026 Jacek Garbuliński Blixild, blixild.com
# SPDX-License-Identifier: Apache-2.0
# win-security-box.ps1   in the Windows VM, as its logged-in user (winps.sh, no --system): Windows' security box ("Open
# File - Security Warning", Unknown Publisher) at a downloaded Folderhand's first start, and not at its second (it came
# back at every start until 5 Dec 2026). $env:FH_ZIP: the zip build.sh wrote. The zip goes to Downloads with the mark a
# browser gives a download (ZoneId=3) and is unzipped with Explorer, which marks every file, into a new project; then
# Folderhand.cmd is double-clicked through Explorer and Run answered, the start ended, and it is double-clicked again.
# Prints what it saw; the screen at each moment with prlctl capture on the Mac.
$zip = (Resolve-Path $env:FH_ZIP).ProviderPath
$dl = "$env:USERPROFILE\Downloads\Folderhand.zip"
Copy-Item -Force $zip $dl
Set-Content -Path $dl -Stream Zone.Identifier -Value "[ZoneTransfer]`r`nZoneId=3`r`nHostUrl=https://github.com/blixild-jacek/folderhand/releases/latest/download/Folderhand.zip"
$proj = "$env:USERPROFILE\Documents\Garden club"
if (Test-Path $proj) { Remove-Item -Recurse -Force $proj }
New-Item -ItemType Directory $proj | Out-Null
$sh = New-Object -ComObject Shell.Application
$sh.NameSpace($proj).CopyHere($sh.NameSpace($dl).Items(), 4 + 16)
$last = -1
for ($i = 0; $i -lt 120; $i++) {   # Explorer copies in the background: until the count stops growing
  Start-Sleep 5
  $n = (Get-ChildItem -LiteralPath $proj -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object).Count
  if ($n -eq $last -and $n -gt 100) { break }
  $last = $n
}
$cmd = "$proj\Folderhand\Folderhand.cmd"
$mark = { ((Get-Content -LiteralPath $cmd -Stream Zone.Identifier -ErrorAction SilentlyContinue) -join " ") }
$apps = { Get-Process opencode -ErrorAction SilentlyContinue | Where-Object { $_.Path -like "$proj\*" } }
"unzipped: $n files; Folderhand.cmd mark: " + (& $mark)
$ws = New-Object -ComObject WScript.Shell
Start-Process explorer.exe -ArgumentList "`"$cmd`""
Start-Sleep 5
"first double-click, box shown: " + $ws.AppActivate("Open File - Security Warning")
Start-Sleep -Milliseconds 500
$ws.SendKeys("%r")
Start-Sleep 15
"after Run: Folderhand.cmd mark: [" + (& $mark) + "], app processes: " + (& $apps | Measure-Object).Count
& $apps | Stop-Process -Force
Start-Sleep 3
Start-Process explorer.exe -ArgumentList "`"$cmd`""
Start-Sleep 5
"second double-click, box shown: " + $ws.AppActivate("Open File - Security Warning")
Start-Sleep 10
"after the second: app processes: " + (& $apps | Measure-Object).Count
