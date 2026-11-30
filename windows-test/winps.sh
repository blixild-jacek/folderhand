#!/bin/bash
# Copyright (c) 2026 Jacek Garbuliński Blixild, blixild.com
# SPDX-License-Identifier: Apache-2.0
# winps.sh [--system] SCRIPT.ps1|-   runs PowerShell in the Parallels VM "Windows 11" (WINDOWS_VM: another), as its
# logged-in user, or as SYSTEM with --system (no login needed); quietly: no progress records, CLIXML left out. For the
# Windows test of Folderhand's sandbox, in a Parallels virtual machine.
# A long script doesn't fit one `prlctl exec` command line (a 7 KB one never ran, 28 Nov): it goes in pieces into a
# file in the VM's TEMP, 1,000 characters a command (a 4.6 KB command ran, 6.7 KB didn't), then a short command runs it.
set -uo pipefail
vm=${WINDOWS_VM:-Windows 11}; who=(--current-user)
[ "${1:-}" = --system ] && { who=(); shift; }
src=${1:?usage: winps.sh [--system] SCRIPT.ps1|-}
if [ "$src" = - ]; then body=$(cat); else body=$(cat "$src"); fi
# Errors as plain text: PowerShell sends them as CLIXML, which the filter below drops with the progress records.
script="\$ProgressPreference = 'SilentlyContinue'
try {
$body
} catch { 'winps error: ' + \$_.Exception.Message + ' (line ' + \$_.InvocationInfo.ScriptLineNumber + ')' }"

run() {   # one short PowerShell command in the VM
  prlctl exec "$vm" ${who[@]+"${who[@]}"} powershell -NoProfile -NonInteractive -EncodedCommand \
    "$(printf '%s' "$1" | iconv -f UTF-8 -t UTF-16LE | base64)" 2>&1 | grep -v -E '^#< CLIXML|^<Objs |</Objs>$'
  return "${PIPESTATUS[0]}"
}

if [ ${#script} -le 1500 ]; then run "$script"; exit $?; fi
f="winps-$$.b64"
b64=$(printf '%s' "$script" | base64 | tr -d '\n')
verb=Set-Content
while [ -n "$b64" ]; do
  run "$verb -NoNewline -Path (Join-Path \$env:TEMP '$f') -Value '${b64:0:1000}'" > /dev/null || { echo "winps: sending the script failed"; exit 1; }
  b64=${b64:1000}; verb=Add-Content
done
run "& ([ScriptBlock]::Create([Text.Encoding]::UTF8.GetString([Convert]::FromBase64String((Get-Content -Raw (Join-Path \$env:TEMP '$f'))))))"
