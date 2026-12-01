# Folderhand in Windows' process isolation (MXC): how far the test got, 28 Nov 2026

The test machine: a Parallels virtual machine "Windows 11" (ARM64, Windows 11 25H2, a standard user).

Done:
1. Windows Update through its own COM interface as SYSTEM ([windows-update.ps1](windows-update.ps1) via
   [winps.sh](winps.sh) `--system`): 2026-10 Security Update KB5127648 and two Defender updates, all result 2 (done),
   one restart: build 26200.8246 -> **26200.9711**, past the 26200.9278 that process isolation needs.
2. [windows-setup.ps1](windows-setup.ps1): opencode 1.14.33 `opencode-windows-arm64.zip` from its GitHub release
   (SHA-256 639d6d2a...ea0d checked) and Microsoft's MXC runner `wxc-exec.exe` from `@microsoft/mxc-sdk` 1.1.0 on npm
   (its SHA-512 checked), downloaded by the VM itself with curl.exe (PowerShell's own downloader wrote nothing in 6
   minutes) into C:\folderhand-test. opencode runs there outside the container.
3. MXC accepts the request Folderhand would make ([windows-mxc-test.ps1](windows-mxc-test.ps1)): the work folder
   read-write, opencode read-only, outbound traffic denied, `runtimeConfig.networkProxy` = the filter's address, and
   `processContainer.network.allowedProxyPeer` = that same address only. Learned on the way: a proxy needs
   `network.ingress.default = allow`; without allowedProxyPeer it needs `ingress.hostLoopback = allow`, which opens
   every local port, so the peer is the narrow choice; `ui.disable = false` (Win32k) or programs die at start; the
   request file without a byte-order mark (Windows PowerShell's `Set-Content -Encoding UTF8` writes one, which the
   runner refuses); `telemetry.enabled = false` is accepted.
4. As SYSTEM (session 0, the only account that runs without anyone logged in): a process **does** run inside the
   container (`cmd.exe /c echo` printed from inside), but every program that loads Windows' UI library dies at start
   with STATUS_DLL_INIT_FAILED (0xC0000142): `whoami` and opencode alike, under all four UI isolation levels
   (container, desktop, handles, atoms). Session 0 has no desktop.

Not done: everything that needs opencode running inside (its Bun, writes in and outside the folder, reads of the
Desktop, direct internet, the filter's address, opencode's server). That needs a logged-in user's session: logging in
needs the user's own password. With the user logged in to the VM, from this folder on the Mac:

    ./winps.sh windows-setup.ps1 && ./winps.sh windows-mxc-test.ps1

(as the user, into %USERPROFILE%\folderhand-test; about 5 minutes; prints PASS/FAIL per case and "N of 9 passed").
Known before it runs: MXC has read-write, read-only and denied paths only, so "write but never delete" can't be kept
by it; on Windows the restore points would be the safety net, or an ACL of our own.

[winps.sh](winps.sh) sends a long script in 1,000-character pieces (a 6.7 KB `prlctl exec` command line never ran)
and prints PowerShell errors as text.

## 30 Nov 2026: with the user logged in, 12 of 12

Windows build 26200.9974, as the VM's standard user, `./winps.sh windows-setup.ps1 && ./winps.sh windows-mxc-test.ps1`: **12 of 12 passed**. opencode 1.14.33
and its server start inside; its Bun writes in the work folder; writes outside it and into opencode's folder, reads of
the Desktop: EPERM; the internet directly and another local server (a stand-in on the next port, as Ollama or another
start's opencode would be): both land on the filter instead (the stand-in's answer names the address asked for).

Learned (the first run was 6 of 9):
- `processContainer.network.allowedProxyPeer` names an AppContainer profile or package family, not an address (the SDK's
  types.d.ts): "127.0.0.1:PORT" there named nobody and every connection to the filter was refused.
- The filter is reached as MXC's identity-less loopback proxy: `runtimeConfig.networkProxy` = the filter, with
  `ingress.hostLoopback = allow` (the host's `--probe` reports `baseContainerSupportsIdentitylessLoopbackProxy`). That
  does NOT open other local ports: MXC hands every connection, local or not, to the proxy, and sets HTTP(S)_PROXY.
- `BUN_BE_BUN=1` only for a script's case: set for all, `opencode --version` printed Bun's 1.3.13 and `opencode serve`
  ran as Bun's own serve ("CouldntReadCurrentDirectory").
- Deletes and renames inside the work folder are allowed (MXC has read-write, read-only and denied only): the folder's
  history (Undo) is the safety net on Windows.

## 30 Nov 2026, later: Folderhand runs on Windows

Built: `agent/fallback-agent-win.js` (the runner: filter, settings, MXC), `launch.js`
(the app), `start.cmd` (Folderhand.cmd at the folder's top), `agent/fallback-agent-chat.js` + `web/chat.html` (the
chat), `fallback-agent-win-check.js` (the quick check's probes), `fallback-agent-os.js` (every system call, macOS and
Windows), `fallback-agent-names.js` + `service.env` (names, places, settings, written once). Checks, in this VM:
the quick check 7 of 7; `win-app-check.js` on the built, unzipped folder 15 of 15 (start, ready, a message answered
in the sandbox through the filter by a stand-in model, the conversation listed, read back and saved in the folder,
Stop, a delete in the folder undone by Undo, nothing left running); Folderhand.cmd opens the first-start page; the
network question shown and answered by a click.

Learned:
- **Nothing outside MXC's sandbox can reach a server inside it, and with the filter as its proxy not even another
  program inside can** (every TCP connection, 127.0.0.1, ::1 or 127.0.0.2, goes to the proxy). opencode's own web view
  can't be used, and a tunnel can't reach it (opencode ignores BUN_OPTIONS' --preload). Without the proxy the view
  works but every local port is open to the agent, and egress rules, default or explicit, don't cover loopback.
  Chosen: the strong wall and Folderhand's own chat page, each message `opencode run --format json` in the sandbox.
- Bun runs no script from a read-only folder under MXC, nor can a program enter one ("CouldntReadCurrentDirectory",
  "Access is denied"); programs (.exe) start from one. The sandbox's own scripts go in the start's writable folder.
- opencode looks up from the work folder for a project root: its parents need `processContainer.filesystem
  .enumeratePaths` ("EPERM: lstat 'C:\'" otherwise). MXC wants LOCALAPPDATA present when inheritDefaultEnv is false.
- wxc-exec holds the sandboxed program's output until it ends.
- `opencode run` given OPENCODE_SERVER_PASSWORD answers "Session not found" (as on a Mac, 29 Nov).
- Windows spells PATH as Path: a copy of process.env plus an added PATH is two variables; set it once.
- Arguments into the sandbox follow CommandLineToArgvW: backslashes before a quote and at the end doubled.
- A WinForms dialog started with windowsHide never shows; a row docked at the bottom of an AutoSize form collapses;
  a click handler's `$script:` variable isn't the script's own under -EncodedCommand (the answer goes on the form).
- ditto's zip stores extended attributes as ._ files, stray files on Windows: `--norsrc --noextattr`.
