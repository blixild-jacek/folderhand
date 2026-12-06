// Copyright (c) 2026 Jacek Garbuliński Blixild, blixild.com
// SPDX-License-Identifier: Apache-2.0
// fallback-agent-os.js   what the agent asks of the computer it runs on, in one place: the key kept for the person (the
// Mac's Keychain, Windows' Credential Manager), a question in a dialog of the system's own, a notification, the folder
// chooser, a file opened with its own app or shown in its folder, and which program holds a local connection. The
// filter (fallback-agent-net.js), the tools and door (fallback-agent-tools.js) and the watcher (fallback-agent-watch.js)
// call these and nothing of the system's directly, so each has one way in for macOS and one for Windows. Part of the
// rules ID: the filter's dialog lives here.
// On Windows every call is Windows PowerShell 5.1 (in every Windows 10 and 11). Its script goes on the command line,
// coded (-EncodedCommand: it holds names and texts, never a key); a key goes alone on its standard input, read there
// with [Console]::In, so no key is ever on a command line (with `-Command -` the input itself is read as commands).
// FALLBACK_AGENT_KEYCHAIN (macOS, tests): another keychain file.
"use strict";
const { spawn, spawnSync } = require("child_process");
const WIN = process.platform === "win32";
const PS = WIN ? `${process.env.SystemRoot || "C:\\Windows"}\\System32\\WindowsPowerShell\\v1.0\\powershell.exe` : "";
const psArgs = (script) => ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-EncodedCommand",
  Buffer.from(script, "utf16le").toString("base64")];
const q = (s) => `'${String(s).replace(/'/g, "''")}'`;   // a PowerShell string literal
// shown: a script that opens a window of its own (a dialog, the chooser, a notice). Windows applies a hidden start to a
// program's first window, which was then the dialog itself (30 Nov 2026: it never showed); so these start PowerShell
// visible and hide only its console (-WindowStyle Hidden).
const psSync = (script, input = "", timeout = 30000, shown = false) =>
  spawnSync(PS, shown ? ["-WindowStyle", "Hidden", ...psArgs(script)] : psArgs(script), { input, encoding: "utf8", timeout, windowsHide: !shown });
function psAsync(script, timeout, shown = false) {
  return new Promise((resolve) => {
    const p = spawn(PS, shown ? ["-WindowStyle", "Hidden", ...psArgs(script)] : psArgs(script), { stdio: ["ignore", "pipe", "ignore"], windowsHide: !shown });
    let out = "";
    const t = timeout ? setTimeout(() => p.kill(), timeout) : null;
    p.stdout.on("data", (d) => (out += d));
    p.on("error", () => resolve(""));
    p.on("close", () => { if (t) clearTimeout(t); resolve(out.trim()); });
  });
}
// Windows' own password store through its WinRT interface (the one Credential Manager shows under "Web Credentials").
const VAULT = "[void][Windows.Security.Credentials.PasswordVault,Windows.Security.Credentials,ContentType=WindowsRuntime]\n$v = New-Object Windows.Security.Credentials.PasswordVault";

// ── the key ─────────────────────────────────────────────────────────────────────────────────────────────────────────
// readKey(ITEM) -> the key kept under that name for this person, "" when there is none.
function readKey(item) {
  if (WIN) {
    const r = psSync(`${VAULT}\ntry { $c = $v.FindAllByResource(${q(item)})[0]; $c.RetrievePassword(); [Console]::Out.Write($c.Password) } catch {}`);
    return r.status === 0 ? String(r.stdout || "").trim() : "";
  }
  const kc = process.env.FALLBACK_AGENT_KEYCHAIN || "";
  const r = spawnSync("/usr/bin/security", ["find-generic-password", "-s", item, "-w", ...(kc ? [kc] : [])], { encoding: "utf8" });
  return r.status === 0 ? r.stdout.trim() : "";
}
// savedKeys([ITEM...]) -> the Set of those that have a key kept, in one look (never the keys themselves).
function savedKeys(items) {
  if (WIN) {
    const r = psSync(`${VAULT}\ntry { foreach ($c in $v.RetrieveAll()) { [Console]::Out.WriteLine($c.Resource) } } catch {}`);
    const have = new Set(String(r.stdout || "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean));
    return new Set(items.filter((i) => have.has(i)));
  }
  return new Set(items.filter((i) => readKey(i)));
}
// saveKey(ITEM, ACCOUNT, KEY) -> true when kept (the one before under that name replaced). Never on a command line.
function saveKey(item, account, key) {
  if (WIN) {
    const r = psSync(`${VAULT}\n$k = [Console]::In.ReadLine()\ntry { foreach ($c in $v.FindAllByResource(${q(item)})) { $v.Remove($c) } } catch {}\n` +
      `$v.Add((New-Object Windows.Security.Credentials.PasswordCredential(${q(item)}, ${q(account)}, $k)))\n'saved'`, `${key}\r\n`);
    return r.status === 0 && /saved/.test(r.stdout || "");
  }
  const kc = process.env.FALLBACK_AGENT_KEYCHAIN || "";
  return spawnSync("/usr/bin/security", ["-i"], { input: `add-generic-password -U -s ${item} -a ${account} -w ${key} ${kc}\n` }).status === 0;
}
// deleteKey(ITEM) -> true when no key is kept under that name any more (there was none, or it was removed). For a server
// of the person's own given a new address without a key: the old server's key must not go to the new one.
function deleteKey(item) {
  if (WIN) {
    const r = psSync(`${VAULT}\ntry { foreach ($c in $v.FindAllByResource(${q(item)})) { $v.Remove($c) } } catch {}\n'done'`);
    return r.status === 0 && !readKey(item);
  }
  const kc = process.env.FALLBACK_AGENT_KEYCHAIN || "";
  spawnSync("/usr/bin/security", ["delete-generic-password", "-s", item, ...(kc ? [kc] : [])], { stdio: "ignore" });
  // gone only when the keychain says so (44: no such item); a locked or refused keychain is not a key removed
  return spawnSync("/usr/bin/security", ["find-generic-password", "-s", item, ...(kc ? [kc] : [])], { stdio: "ignore" }).status === 44;
}

// ── questions and notices ───────────────────────────────────────────────────────────────────────────────────────────
// ask({ title, text, buttons, default, seconds, caution }) -> the button pressed, "" for none in time (or no answer).
// The text is plain: shown as it is, never read as script by either system (macOS: quotes and backslashes escaped).
function ask({ title, text, buttons, seconds = 0, caution = false, ...o }) {
  const dflt = o.default || buttons[0];
  if (WIN) {
    // A small window of its own (Windows' message box has no named buttons and no time-out); every text in it a quoted
    // literal (q: single quotes doubled), so nothing in it can break out of the script.
    const btns = buttons.map((b, i) => `$b${i} = New-Object Windows.Forms.Button; $b${i}.Text = ${q(b)}; $b${i}.AutoSize = $true; ` +
      `$b${i}.Add_Click({ $w = $this.FindForm(); $w.Tag = $this.Text; $w.Close() }); $p.Controls.Add($b${i})${b === dflt ? `; $f.AcceptButton = $b${i}` : ""}`).join("\n");
    return psAsync(`Add-Type -AssemblyName System.Windows.Forms
[Windows.Forms.Application]::EnableVisualStyles()   # (buttons that look, and read to a screen reader, as buttons)
$text = ${q(text)}
$f = New-Object Windows.Forms.Form; $f.Text = ${q(title)}; $f.TopMost = $true; $f.StartPosition = 'CenterScreen'
$f.AutoSize = $true; $f.AutoSizeMode = 'GrowAndShrink'; $f.FormBorderStyle = 'FixedDialog'; $f.MaximizeBox = $false; $f.MinimizeBox = $false
$l = New-Object Windows.Forms.Label; $l.Text = $text; $l.AutoSize = $true; $l.MaximumSize = New-Object Drawing.Size(560, 0); $l.Margin = New-Object Windows.Forms.Padding(12, 12, 12, 6)
$p = New-Object Windows.Forms.FlowLayoutPanel; $p.AutoSize = $true; $p.FlowDirection = 'LeftToRight'; $p.Margin = New-Object Windows.Forms.Padding(8, 6, 8, 10)
${btns}
# One column, the text then the buttons, the window sized to both (a row docked at the bottom collapsed to nothing in a
# window sized to its content: no buttons showed, 30 Nov 2026).
$all = New-Object Windows.Forms.FlowLayoutPanel; $all.FlowDirection = 'TopDown'; $all.AutoSize = $true; $all.WrapContents = $false
$all.Controls.Add($l); $all.Controls.Add($p); $f.Controls.Add($all)
${seconds ? `$t = New-Object Windows.Forms.Timer; $t.Interval = ${seconds * 1000}; $t.Add_Tick({ $f.Close() }); $t.Start()` : ""}
${caution ? "[Media.SystemSounds]::Exclamation.Play()" : ""}
[void]$f.ShowDialog()
# the answer on the window itself (each button writes its own label there): a variable set in a click's handler was
# not the one read here (30 Nov 2026)
if ($f.Tag) { [Console]::Out.Write([string]$f.Tag) }
`, seconds ? (seconds + 15) * 1000 : 0, true);
  }
  const clean = (t) => String(t).replace(/\\/g, "\\\\").replace(/"/g, '\\"');
  const script = `display dialog "${clean(text)}" with title "${clean(title)}" buttons {${buttons.map((b) => `"${clean(b)}"`).join(", ")}} ` +
    `default button "${clean(dflt)}"${caution ? " with icon caution" : ""}${seconds ? ` giving up after ${seconds}` : ""}`;
  return new Promise((resolve) => {
    const p = spawn("/usr/bin/osascript", ["-e", script], { stdio: ["ignore", "pipe", "ignore"] });
    let out = "";
    p.stdout.on("data", (d) => (out += d));
    p.on("error", () => resolve(""));
    p.on("close", () => {
      const m = out.match(/button returned:([^,]*)/);
      resolve(m && !out.includes("gave up:true") ? m[1].trim() : "");
    });
  });
}
// notify(TITLE, TEXT): a notice in the corner of the screen, gone by itself.
function notify(title, text) {
  if (WIN) {
    psSync(`Add-Type -AssemblyName System.Windows.Forms\n$n = New-Object Windows.Forms.NotifyIcon; $n.Icon = [Drawing.SystemIcons]::Information; $n.Visible = $true\n` +
      `$n.ShowBalloonTip(8000, ${q(title)}, ${q(text)}, 'Info'); Start-Sleep -Seconds 8; $n.Dispose()`, "", 15000, true);
    return;
  }
  spawnSync("/usr/bin/osascript", ["-e", `display notification ${JSON.stringify(text)} with title ${JSON.stringify(title)}`]);
}
// openPath(ABS, reveal): a document opened with its own app, or (reveal) shown selected in Finder / File Explorer.
function openPath(abs, reveal = false) {
  const [cmd, args] = WIN ? ["explorer.exe", reveal ? [`/select,${abs}`] : [abs]] : ["/usr/bin/open", reveal ? ["-R", abs] : [abs]];
  spawn(cmd, args, { stdio: "ignore", detached: true, windowsHide: false }).unref();
}
// openUrl(URL): the person's browser at an address.
function openUrl(url) {
  const [cmd, args] = WIN ? ["rundll32.exe", ["url.dll,FileProtocolHandler", url]] : ["/usr/bin/open", [url]];
  spawn(cmd, args, { stdio: "ignore", detached: true }).unref();
}

// computerName() -> this computer's name as its person knows it ("Anna's MacBook Air"; on Windows the PC's name), at
// most 40 characters: an AI service's portal names the key it makes for this computer after it.
function computerName() {
  const host = () => require("os").hostname().split(".")[0];
  if (WIN) return String(process.env.COMPUTERNAME || host()).slice(0, 40);
  const r = spawnSync("/usr/sbin/scutil", ["--get", "ComputerName"], { encoding: "utf8", timeout: 3000 });
  return ((r.status === 0 && r.stdout.trim()) || host()).slice(0, 40);
}

// ── who is at the other end ─────────────────────────────────────────────────────────────────────────────────────────
// asker(PORT) -> the command line of the program connected from 127.0.0.1:PORT to this process, "" if unknown.
function run(cmd, args) {
  return new Promise((resolve) => {
    let out = "";
    const p = spawn(cmd, args, { stdio: ["ignore", "pipe", "ignore"], windowsHide: true });
    const t = setTimeout(() => p.kill(), 3000);
    p.stdout.on("data", (d) => (out += d));
    p.on("error", () => resolve(""));
    p.on("close", () => { clearTimeout(t); resolve(out); });
  });
}
async function asker(clientPort) {
  if (!clientPort) return "";
  if (WIN) {   // netstat and tasklist (PowerShell's own look took 7.6 s on its first use, 30 Nov 2026): the program's name
    const sys32 = `${process.env.SystemRoot || "C:\\Windows"}\\System32`;
    const row = (await run(`${sys32}\\netstat.exe`, ["-ano", "-p", "TCP"])).split(/\r?\n/).map((l) => l.trim().split(/\s+/))
      .find((c) => c[1] === `127.0.0.1:${Number(clientPort)}` && c[3] === "ESTABLISHED" && c[4] !== String(process.pid));
    if (!row) return "";
    const csv = (await run(`${sys32}\\tasklist.exe`, ["/FI", `PID eq ${Number(row[4])}`, "/FO", "CSV", "/NH"])).trim();
    const m = csv.match(/^"([^"]+)"/);
    return m ? m[1] : "";
  }
  const listed = await run("/usr/sbin/lsof", ["-nP", `-iTCP@127.0.0.1:${clientPort}`, "-sTCP:ESTABLISHED", "-Fp"]);
  const pid = listed.split("\n").filter((l) => l.startsWith("p")).map((l) => l.slice(1)).find((p) => p !== String(process.pid));
  if (!pid) return "";
  return (await run("/bin/ps", ["-ww", "-o", "command=", "-p", pid])).replace(/\\012/g, " ").trim();   // ps: a newline as \012
}

module.exports = { WIN, readKey, savedKeys, saveKey, deleteKey, ask, notify, openPath, openUrl, computerName, asker };
