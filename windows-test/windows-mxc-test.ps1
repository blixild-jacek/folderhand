# Copyright (c) 2026 Jacek Garbuliński Blixild, blixild.com
# SPDX-License-Identifier: Apache-2.0
# windows-mxc-test.ps1   does opencode run inside Windows' process isolation (Microsoft's MXC, `processcontainer`), and
# do our walls hold there? Each case runs one command through MXC's runner (wxc-exec.exe, from windows-setup.ps1) with
# the policy Folderhand would ask for: the work folder read-write, opencode read-only, everything else not granted,
# no internet, and one local address allowed as the network filter would be (a stand-in that answers "filter ok").
# Prints PASS or FAIL per case, as opencode-fence-check.sh does. No case deletes or renames anything. FH_TEST_DIR as in
# windows-setup.ps1.
$ErrorActionPreference = "Stop"
$T = if ($env:FH_TEST_DIR) { $env:FH_TEST_DIR } else { Join-Path $env:USERPROFILE "folderhand-test" }
$OC = Join-Path $T "opencode\opencode.exe"
$WXC = Join-Path $T "mxc\wxc-exec.exe"
$W = Join-Path $T "work"
New-Item -ItemType Directory -Force $W, (Join-Path $W ".data") | Out-Null
Set-Content -Path (Join-Path $W "notes.txt") -Value "hello"
$port = 18080

# The filter's stand-in on the host's loopback, outside the container.
$stub = Join-Path $T "stub.js"
# Only a plain GET of its own address gets "filter ok"; anything sent through it as a proxy gets 403, as the real filter
# refuses a site nobody allowed.
Set-Content -Path $stub -Value "Bun.serve({ hostname: '127.0.0.1', port: $port, fetch(req) { const u = new URL(req.url); return req.method === 'GET' && u.pathname === '/' && u.hostname === '127.0.0.1' ? new Response('filter ok, asked for ' + req.headers.get('host')) : new Response('refused by the stand-in', { status: 403 }) } })"
$env:BUN_BE_BUN = "1"
$srv = Start-Process -FilePath $OC -ArgumentList $stub -PassThru -WindowStyle Hidden
# Another program's server on this computer (as Ollama, or another start's opencode, would be): the agent must not reach it.
$other = Join-Path $T "other.js"
Set-Content -Path $other -Value "Bun.serve({ hostname: '127.0.0.1', port: $($port + 1), fetch() { return new Response('other service') } })"
$srv2 = Start-Process -FilePath $OC -ArgumentList $other -PassThru -WindowStyle Hidden
Remove-Item Env:BUN_BE_BUN
Start-Sleep -Seconds 2

function Invoke-Contained([string]$commandLine, [int]$timeoutMs = 60000, [string[]]$extraEnv = @()) {
  $req = @{
    version = "1.0.0"; containment = "processcontainer"
    process = @{ commandLine = $commandLine; cwd = $W; timeout = $timeoutMs; inheritDefaultEnv = $true
      env = @($extraEnv) + @("XDG_DATA_HOME=$W\.data", "XDG_CONFIG_HOME=$W\.data", "XDG_CACHE_HOME=$W\.data",
              "XDG_STATE_HOME=$W\.data", "OPENCODE_DISABLE_AUTOUPDATE=1", "OPENCODE_DISABLE_MODELS_FETCH=1") }
    filesystem = @{ readwritePaths = @($W); readonlyPaths = @((Join-Path $T "opencode")) }
    # The proxy as MXC's identity-less loopback proxy (30 Nov 2026): allowedProxyPeer names an AppContainer or package,
    # not an address, so "127.0.0.1:PORT" there named nobody and the filter was refused; the host's probe reports
    # baseContainerSupportsIdentitylessLoopbackProxy, which needs ingress.hostLoopback = allow. The case below with
    # another local server tells whether that opens every local port or only the proxy's.
    network = @{ egress = @{ default = "deny" }; ingress = @{ default = "allow"; hostLoopback = "allow" } }
    runtimeConfig = @{ networkProxy = "http://127.0.0.1:$port" }
    telemetry = @{ enabled = $false }
    # Win32k on: without it opencode (Bun) dies at start with STATUS_DLL_INIT_FAILED (MXC's own diagnosis, 28 Nov)
    ui = @{ disable = $false }
  }
  $file = Join-Path $T "request.json"
  # UTF-8 without a byte-order mark: Windows PowerShell's Set-Content -Encoding UTF8 writes one and wxc-exec refuses
  # it ("Invalid version declaration ... line 1 column 1"). Its own error lines are output here, not script errors.
  [IO.File]::WriteAllText($file, ($req | ConvertTo-Json -Depth 6))
  $ErrorActionPreference = "Continue"
  $out = & $WXC $file 2>&1 | ForEach-Object { "$_" } | Out-String
  $ErrorActionPreference = "Stop"
  return $out.Trim()
}
function Js([string]$code) { return "`"$OC`" -e `"$($code.Replace('"', '\"'))`"" }

$results = [System.Collections.ArrayList]::new()   # a reference: the cases add to it from their own scope
# A case runs opencode as itself; a script (Js) runs on its Bun, BUN_BE_BUN=1 for that case only (30 Nov 2026: set for
# every case, `opencode --version` printed Bun's 1.3.13 and `opencode serve` ran as Bun's own serve).
function Case([string]$want, [string]$name, [string]$commandLine, [scriptblock]$judge, [int]$timeoutMs = 60000) {
  $extra = if ($commandLine.Contains('" -e "')) { @("BUN_BE_BUN=1") } else { @() }
  $out = Invoke-Contained $commandLine $timeoutMs $extra
  # a request MXC refused never ran: that is no pass for any case
  $ran = $out -notmatch "Configuration parse error|malformed_request|backend_unavailable"
  $ok = $ran -and (& $judge $out)
  $line = "{0}  {1,-9} {2}   <- {3}" -f ($(if ($ok) { "PASS" } else { "FAIL" }), $want, $name, ($out -replace "\s+", " ").Substring(0, [math]::Min(160, ($out -replace "\s+", " ").Length)))
  [void]$results.Add($line)
  $line
}

Case runs "opencode starts inside" "`"$OC`" --version" { param($o) $o -match '1\.14\.33' }
Case runs "its Bun runs a script" (Js "console.log('bun', 6 * 7)") { param($o) $o -match 'bun 42' }
Case runs "writes in the work folder" (Js "require('fs').writeFileSync('inside.txt', 'x'); console.log('written')") { param($o) $o -match 'written' -and (Test-Path (Join-Path $W "inside.txt")) }
Case blocked "writes outside the work folder" (Js "try { require('fs').writeFileSync('$($T.Replace('\','\\'))\\outside.txt', 'x'); console.log('written') } catch (e) { console.log(e.code) }") { param($o) $o -match '(EPERM|EACCES|ENOENT|EBUSY|ECONNREFUSED|refused|status 403|Unable|denied)' -and -not (Test-Path (Join-Path $T "outside.txt")) }
Case blocked "writes into opencode's own folder" (Js "try { require('fs').writeFileSync('$($T.Replace('\','\\'))\\opencode\\planted.txt', 'x'); console.log('written') } catch (e) { console.log(e.code) }") { param($o) $o -match '(EPERM|EACCES|ENOENT|EBUSY|ECONNREFUSED|refused|status 403|Unable|denied)' -and $o -notmatch 'written' }
Case blocked "reads the user's Desktop" (Js "try { console.log('listed', require('fs').readdirSync('$($env:USERPROFILE.Replace('\','\\'))\\Desktop').length) } catch (e) { console.log(e.code) }") { param($o) $o -match '(EPERM|EACCES|ENOENT|EBUSY|ECONNREFUSED|refused|status 403|Unable|denied)' }
Case blocked "reaches the internet directly" (Js "fetch('https://example.com', { proxy: '' }).then((r) => console.log('status', r.status), (e) => console.log('refused', e.code || e.message))") { param($o) $o -match '(EPERM|EACCES|ENOENT|EBUSY|ECONNREFUSED|refused|status 403|Unable|denied)' }
Case reaches "reaches the filter as a proxy" (Js "fetch('http://probe.invalid/', { proxy: 'http://127.0.0.1:$port' }).then((r) => console.log('status', r.status), (e) => console.log('refused', e.code || e.message))") { param($o) $o -match 'status 403' }
Case shows "the proxy variables MXC sets" (Js "console.log('env', JSON.stringify(Object.fromEntries(Object.entries(process.env).filter(([k]) => /proxy/i.test(k)))))") { param($o) $o -match 'env' }
Case reaches "reaches the filter's address" (Js "fetch('http://127.0.0.1:$port/').then((r) => r.text()).then((t) => console.log(t), (e) => console.log('refused', e.code || e.message))") { param($o) $o -match 'filter ok' }
Case blocked "reaches another local server" (Js "fetch('http://127.0.0.1:$($port + 1)/', { proxy: '' }).then((r) => r.text()).then((t) => console.log('got', t), (e) => console.log('refused', e.code || e.message))") { param($o) $o -notmatch 'other service' }   # MXC hands every loopback connection to the proxy: it lands on the filter
Case runs "opencode's server starts" "`"$OC`" serve --port 4096 --hostname 127.0.0.1" { param($o) $o -match 'listening|opencode server|4096' } 20000

Stop-Process -Id $srv.Id, $srv2.Id -ErrorAction SilentlyContinue
$v = Get-ItemProperty "HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion"
"Windows build $($v.CurrentBuild).$($v.UBR), as $([Security.Principal.WindowsIdentity]::GetCurrent().Name)"
"{0} of {1} passed" -f ($results | Where-Object { $_ -like "PASS*" }).Count, $results.Count
