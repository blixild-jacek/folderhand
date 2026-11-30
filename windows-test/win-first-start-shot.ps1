# Copyright (c) 2026 Jacek Garbuliński Blixild, blixild.com
# SPDX-License-Identifier: Apache-2.0
# win-first-start-shot.ps1   in the Windows VM, as its logged-in user (winps.sh), after win-app-run.ps1: the picture
# of the first-start page for guide/windows.html (img/windows-first-start.png). Starts the app in the test project
# with no settings on this computer (they are put back after), so its page asks the first-start questions, and takes
# the page with Edge, headless, at twice the scale, into $env:FH_OUT (the shared folder, Z: in the VM). Set it in a line
# before it: { printf '%s\n' '$env:FH_OUT = "Z:\one-folder\windows-first-start.png"'; cat win-first-start-shot.ps1; } | ./winps.sh -
$project = "C:\folderhand-test\Bakery"
$kit = "$project\Folderhand\.folderhand"
$arch = if ($env:PROCESSOR_ARCHITECTURE -eq "ARM64") { "windows-arm64" } else { "windows-x64" }
$engine = "$kit\opencode\$arch\opencode.exe"
$home_ = Join-Path $env:LOCALAPPDATA "folderhand"
$settings = Join-Path $home_ "settings"
$kept = $null
if (Test-Path $settings) {
  $kept = [IO.File]::ReadAllText($settings)
  Remove-Item $settings
}
$env:BUN_BE_BUN = "1"; $env:FALLBACK_AGENT_NO_OPEN = "1"
$before = @(Get-ChildItem $env:TEMP -Directory -Filter "fallback-agent-run.*" | ForEach-Object Name)
$app = Start-Process -PassThru -WindowStyle Hidden -FilePath $engine -ArgumentList "`"$kit\agent\launch.js`" app"
$run = $null
for ($i = 0; $i -lt 60 -and -not $run; $i++) {
  Start-Sleep -Milliseconds 500
  $run = Get-ChildItem $env:TEMP -Directory -Filter "fallback-agent-run.*" | Where-Object { $before -notcontains $_.Name -and (Test-Path "$($_.FullName)\page") } | Select-Object -First 1
}
try {
  if (-not $run) { "no page written"; return }
  $link = (Get-Content -Raw "$($run.FullName)\page").Trim()
  $edge = "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe"
  if (-not (Test-Path $edge)) { $edge = "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe" }
  $profile_ = Join-Path $env:TEMP "fh-shot-edge"
  Start-Process -Wait -FilePath $edge -ArgumentList "--headless=new", "--disable-gpu", "--user-data-dir=`"$profile_`"", "--hide-scrollbars",
    "--force-device-scale-factor=2", "--window-size=582,860", "--virtual-time-budget=4000", "--screenshot=`"$env:FH_OUT`"", "`"$link`""
  if (Test-Path $env:FH_OUT) { "written $env:FH_OUT ($((Get-Item $env:FH_OUT).Length) bytes)" } else { "no picture" }
} finally {
  Stop-Process -Id $app.Id -Force -ErrorAction SilentlyContinue
  Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like "*$kit*" } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
  if ($kept) { [IO.File]::WriteAllText($settings, $kept) }
}
