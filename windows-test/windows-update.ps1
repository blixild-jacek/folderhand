# Copyright (c) 2026 Jacek Garbuliński Blixild, blixild.com
# SPDX-License-Identifier: Apache-2.0
# windows-update.ps1   pending Windows software updates through Windows Update's own COM interface, as SYSTEM
# (winps.sh --system): searched, then downloaded and installed unless $env:WU_MODE is "search" (set it in a line before). Updates that
# would need a licence accepted are left out and listed. Prints REBOOT when one needs a restart. For the Folderhand
# Windows test: Windows' process isolation needs build 26200.9278 or later.
$s = New-Object -ComObject Microsoft.Update.Session
$found = $s.CreateUpdateSearcher().Search("IsInstalled=0 and IsHidden=0 and Type='Software'").Updates
"found $($found.Count)"
$todo = New-Object -ComObject Microsoft.Update.UpdateColl
foreach ($u in $found) {
  $mb = [math]::Round($u.MaxDownloadSize / 1MB)
  if (-not $u.EulaAccepted) { "  left out (licence to accept): $($u.Title)"; continue }
  [void]$todo.Add($u); "  $($u.Title) ($mb MB)"
}
if ($env:WU_MODE -eq "search" -or $todo.Count -eq 0) { return }
$d = $s.CreateUpdateDownloader(); $d.Updates = $todo; "download: result $($d.Download().ResultCode)"
$i = $s.CreateUpdateInstaller(); $i.Updates = $todo; $r = $i.Install()
"install: result $($r.ResultCode) (2 = done, 3 = done with errors, 4 = failed)"
for ($k = 0; $k -lt $todo.Count; $k++) { "  {0}: {1}" -f $todo.Item($k).Title, $r.GetUpdateResult($k).ResultCode }
if ($r.RebootRequired) { "REBOOT" }
