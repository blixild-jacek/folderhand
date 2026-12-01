# Copyright (c) 2026 Jacek Garbuliński Blixild, blixild.com
# SPDX-License-Identifier: Apache-2.0
# windows-setup.ps1   the Folderhand Windows test's tools in %USERPROFILE%\folderhand-test, as the VM's own user
# (winps.sh, not --system): opencode's Windows ARM64 build from its GitHub release and MXC's runner (wxc-exec.exe) from
# Microsoft's npm package, each checked against its published checksum before anything is unpacked. Downloaded by the
# VM itself, so nothing passes through the Mac's shared folders. Run again: what is there and checks out is kept.
$ErrorActionPreference = "Stop"
$T = if ($env:FH_TEST_DIR) { $env:FH_TEST_DIR } else { Join-Path $env:USERPROFILE "folderhand-test" }   # FH_TEST_DIR: elsewhere (as SYSTEM: C:\folderhand-test)
New-Item -ItemType Directory -Force $T | Out-Null
Set-Location $T

function Get-Checked([string]$url, [string]$file, [string]$algo, [string]$want) {
  # curl.exe (in Windows since 1803), not Invoke-WebRequest: on 28 Nov the latter wrote nothing in 6 minutes
  if (-not (Test-Path $file)) { curl.exe -fsSL --retry 2 -o $file $url; if ($LASTEXITCODE) { throw "${file}: download failed ($LASTEXITCODE)" } }
  $hex = (Get-FileHash -Algorithm $algo $file).Hash
  # npm publishes SHA-512 as base64 of the bytes; GitHub publishes SHA-256 as hex
  $got = if ($want -match '^[0-9a-fA-F]+$') { $hex } else {
    [Convert]::ToBase64String([byte[]] ($hex -split '(..)' -ne '' | ForEach-Object { [Convert]::ToByte($_, 16) })) }
  if ($got -ne $want) { Remove-Item $file; throw "${file}: checksum $got, want $want (removed)" }
  "$file checks out ($algo)"
}

Get-Checked "https://github.com/anomalyco/opencode/releases/download/v1.14.33/opencode-windows-arm64.zip" `
  "opencode-windows-arm64.zip" SHA256 "639d6d2a914b07b9961c238cf39c6378a35a2f41280103199f97bf2b6dddea0d"
if (-not (Test-Path "opencode\opencode.exe")) { Expand-Archive -Force "opencode-windows-arm64.zip" "opencode" }

Get-Checked "https://registry.npmjs.org/@microsoft/mxc-sdk/-/mxc-sdk-1.1.0.tgz" "mxc-sdk-1.1.0.tgz" SHA512 `
  "tSOPZ14ddCiXHc4hVNQp5Yi22HSQEfXh58Z4O/tLzERi+23rfRmMrJoxVK5jZYhlll68u4eF/UlQSaXWyUMj4w=="
if (-not (Test-Path "mxc\wxc-exec.exe")) {
  New-Item -ItemType Directory -Force "mxc" | Out-Null
  tar -xzf "mxc-sdk-1.1.0.tgz" -C "mxc" --strip-components 3 "package/bin/arm64"
}

"opencode: " + (& "$T\opencode\opencode.exe" --version 2>&1)
"wxc-exec: " + ((& "$T\mxc\wxc-exec.exe" --help 2>&1 | Select-Object -First 3) -join " / ")
$v = Get-ItemProperty "HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion"
"Windows build $($v.CurrentBuild).$($v.UBR)"
