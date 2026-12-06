// Copyright (c) 2026 Jacek Garbuliński Blixild, blixild.com
// SPDX-License-Identifier: Apache-2.0
// fallback-agent-win.js [OPENCODE ARGS]   the agent on Windows: opencode on the model service's models in Windows'
// own process isolation (Microsoft's MXC, wxc-exec.exe), the counterpart of fallback-agent.sh on a Mac, run on the Bun
// inside opencode (BUN_BE_BUN=1). What it does, in fallback-agent.sh's order:
//   1. Refuses the home folder or a drive as the work folder; refuses to start until the quick check (--check) has
//      passed on this computer for these rules (the rules ID: opencode's version and the files that make the walls).
//   2. The keys from Windows' Credential Manager (fallback-agent-os.js): Blixild AI's goes to the network filter only,
//      the sandbox gets a placeholder; another provider's to the filter's environment only.
//   3. fallback-agent-net.js on 127.0.0.1, outside the sandbox: the model route, local models and web search where the
//      settings turn them on, a dialog for any other site (the same filter as on a Mac).
//   4. opencode under MXC: the work folder and the agent's own data read-write; the folder's own part (.NAME: history,
//      saved conversations), the agent, opencode and this start's settings read-only; everything else not granted;
//      no network but the filter, as MXC's loopback proxy (every connection, local or not, lands on it; tested 30 Nov
//      2026, windows-test/). Unlike the Mac's sandbox, MXC can't keep a file in the work folder from being deleted: the
//      folder's history (Undo) is the safety net there.
// Switches, as fallback-agent.sh's: FALLBACK_AGENT_ROOT, FALLBACK_AGENT_ASK=0, FALLBACK_AGENT_GATE=0, FALLBACK_AGENT_EXEC=1
// (run the given command in the sandbox instead of opencode, for the check), FALLBACK_AGENT_ALLOW, FALLBACK_AGENT_LOCAL,
// FALLBACK_AGENT_SEARCH, FALLBACK_AGENT_PROVIDERS, FALLBACK_AGENT_CHOICE, FALLBACK_AGENT_API_PORT (a stand-in for the
// service on that port, for checks). --rules-id prints what the gate compares; --check runs the quick check.
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
const { spawn, spawnSync } = require("child_process");
const sys = require("./fallback-agent-os.js");
const prov = require("./fallback-agent-providers.js");
const N = require("./fallback-agent-names.js").names();

const AGENT = __dirname;                                   // FOLDER/.NAME/agent
const KIT = path.dirname(AGENT);                           // FOLDER/.NAME
const ARCH = process.env.FALLBACK_AGENT_ARCH || (process.arch === "arm64" ? "windows-arm64" : "windows-x64");
const OPENCODE_DIR = path.join(KIT, "opencode", ARCH);
const OPENCODE = path.join(OPENCODE_DIR, "opencode.exe");
const WXC = path.join(KIT, "mxc", ARCH, "wxc-exec.exe");
const PLACEHOLDER = "fallback-agent-filter-adds-the-key";
const PASSED = path.join(N.AGENT_HOME, "fence-passed");
const LOGS = N.AGENT_LOGS;
const env = { ...process.env };
// FALLBACK_AGENT_SETTINGS=1 (the chat's tasks): the person's saved settings say the providers, the model, web search and
// local models, read at this start, so a change on the settings page holds from the next message.
if (env.FALLBACK_AGENT_SETTINGS === "1") {
  const st = require("./fallback-agent-names.js").settings(N);
  if (st) {
    const choice = `${st.PROVIDER}/${st.MODEL}`;
    Object.assign(env, { FALLBACK_AGENT_PROVIDERS: st.PROVIDERS, FALLBACK_AGENT_CHOICE: choice, FALLBACK_AGENT_SEARCH: st.SEARCH, FALLBACK_AGENT_LOCAL: st.LOCAL,
      OPENCODE_CONFIG_CONTENT: `{"model":"${choice}"${st.PROVIDER === "blixild" ? "" : `,"small_model":"${choice}"`}}` });
  }
}
const die = (msg, code = 2) => { console.error(`${N.AGENT_NAME}: ${msg}`); process.exit(code); };

// The rules ID: opencode's version and every file that makes the walls on Windows (the Mac's has its own list).
function rulesId() {
  const quiet = { ...process.env }; delete quiet.BUN_BE_BUN;   // (with it set, opencode answers as Bun: 1.3.13)
  const v = spawnSync(OPENCODE, ["--version"], { encoding: "utf8", windowsHide: true, env: quiet }).stdout.trim();
  const h = crypto.createHash("sha256").update(N.AGENT_TITLE);
  for (const f of ["opencode.json", "fallback-agent-net.js", "fallback-agent-win.js", "fallback-agent-os.js", "fallback-agent-names.js",
    "service.env", "providers.json", "fallback-agent-providers.js"]) h.update(fs.readFileSync(path.join(AGENT, f)));
  h.update(fs.readFileSync(WXC));
  return `opencode ${v} rules ${h.digest("hex").slice(0, 12)}`;
}
const passed = (id) => { try { return fs.readFileSync(PASSED, "utf8").includes(`winquick ${id} `); } catch { return false; } };

const parents = (dir) => { const out = []; for (let d = path.dirname(dir); ; d = path.dirname(d)) { out.push(d); if (d === path.dirname(d)) return out; } };
// MXC's request for one command in the sandbox. Every path given must exist.
function request(commandLine, { root, work, data, readOnly, env: vars }) {
  return {
    version: "1.0.0", containment: "processcontainer",
    process: { commandLine, cwd: root, timeout: 7 * 24 * 3600 * 1000, inheritDefaultEnv: false, env: vars },
    filesystem: { readwritePaths: [root, data, path.join(work, "tmp"), path.join(work, "tools")], readonlyPaths: readOnly },
    // The filter as MXC's identity-less loopback proxy: it needs hostLoopback allow, and then every connection the
    // agent makes goes to the proxy (not to the port it named): no other local server is reachable.
    network: { egress: { default: "deny" }, ingress: { default: "allow", hostLoopback: "allow" } },
    runtimeConfig: { networkProxy: vars.find((v) => v.startsWith("HTTPS_PROXY=")).slice(12) },
    telemetry: { enabled: false },
    ui: { disable: false },   // Win32k on: without it opencode dies at start (STATUS_DLL_INIT_FAILED, 28 Nov 2026)
    // The work folder's parents seen, not read: opencode looks up from it for a project's root, and stopped at
    // "EPERM: lstat 'C:\\'" without this (30 Nov 2026).
    processContainer: { filesystem: { enumeratePaths: parents(root) } },
  };
}
// Runs a command in the sandbox: resolves with its exit code; its output to OUT (a stream) or this process's.
// A process and all it started, ended (Windows ends a process without letting it tidy up, so the tree goes at once).
const endTree = (pid) => { if (pid) spawnSync(`${env.SystemRoot || "C:\\Windows"}\\System32\\taskkill.exe`, ["/PID", String(pid), "/T", "/F"], { stdio: "ignore", windowsHide: true }); };
let inside = null;   // the sandbox runner's process, for stop()
function contained(req, work, out) {
  const file = path.join(work, "request.json");
  fs.writeFileSync(file, JSON.stringify(req));   // UTF-8, no byte-order mark (wxc-exec refuses one)
  return new Promise((resolve) => {
    const p = inside = spawn(WXC, [file], { stdio: ["ignore", out ? "pipe" : "inherit", out ? "pipe" : "inherit"], windowsHide: true });
    if (out) { p.stdout.pipe(out, { end: false }); p.stderr.pipe(out, { end: false }); }
    const stop = () => endTree(p.pid);
    process.on("SIGINT", stop); process.on("SIGTERM", stop);
    p.on("error", (e) => { console.error(`${N.AGENT_NAME}: the sandbox runner didn't start (${e.message})`); resolve(2); });
    p.on("close", (code) => resolve(code ?? 2));
  });
}

async function main(argv) {
  if (argv[0] === "--rules-id") { console.log(rulesId()); return 0; }
  if (process.platform !== "win32") die("this is the Windows runner; on a Mac, fallback-agent.sh");
  const check = argv[0] === "--check";
  if (!fs.existsSync(WXC)) die(`the sandbox runner is missing (${WXC})`);
  const root = fs.realpathSync(path.resolve(env.FALLBACK_AGENT_ROOT || process.cwd()));
  if (root === fs.realpathSync(os.homedir()) || root === path.parse(root).root) die(`start it in a project folder, not in ${root}`);
  if (!check && env.FALLBACK_AGENT_GATE !== "0" && !passed(rulesId()))
    die(`not started: the sandbox hasn't been checked on this computer for these rules (${rulesId()}). Start ${N.AGENT_TITLE} again: its first start runs the check.`, 3);

  // 2. the keys. "local" among the providers: the models on this computer (Ollama, LM Studio), which need no key: the
  // filter's routes to them, as with FALLBACK_AGENT_LOCAL=1 (fallback-agent.sh does the same on a Mac).
  const named = (env.FALLBACK_AGENT_PROVIDERS || "blixild").split(",").filter(Boolean);
  if (named.includes("local")) env.FALLBACK_AGENT_LOCAL = "1";
  const providers = named.filter((p) => p !== "local");
  const blixild = providers.includes("blixild") && !check;
  const filterEnv = { ...env, BUN_BE_BUN: "1", AGENT_HOME: N.AGENT_HOME };   // (AGENT_HOME: where a server of the person's own is kept)
  delete filterEnv.BLIXILD_API_KEY;
  if (blixild) {
    const key = env.BLIXILD_API_KEY || sys.readKey(N.AI_KEY_ITEM);
    if (!key && !env.FALLBACK_AGENT_API_PORT) die(`no ${N.AI_NAME} key in Credential Manager (${N.AI_KEY_ITEM})`);
    filterEnv.BLIXILD_API_KEY = key;
  }
  for (const id of providers.filter((p) => p !== "blixild")) {
    const key = sys.readKey(prov.keyItem(id));
    if (!key && !(prov.providers[id] || {}).keyOptional) die(`no key for ${id} in Credential Manager (${prov.keyItem(id)})`);
    filterEnv[prov.keyVar(id)] = key;
  }

  // this start's own folder: the filter's port, the settings, the request, a temporary folder for the agent
  fs.mkdirSync(LOGS, { recursive: true });
  fs.mkdirSync(N.AGENT_DATA_HOME, { recursive: true });
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "fallback-agent-run."));
  fs.mkdirSync(path.join(work, "tmp"));
  fs.mkdirSync(path.join(work, "config", "opencode"), { recursive: true });
  // The scripts the agent runs inside the sandbox (its web and image commands, the check's probes), copied here: Bun
  // runs no script from a read-only folder under MXC, nor can a program even enter one ("CouldntReadCurrentDirectory",
  // "Access is denied", 30 Nov 2026), while programs (.exe) start from one. Harmless where the agent can change them:
  // they guard nothing, the walls are MXC and the filter, outside. web.cmd, image.cmd and document.cmd: Windows' shims/web,
  // image and document. The document reader (0.10.0) with its assembler beside it, as in the agent's folder; its OCR's
  // models and native libraries stay in the folder's ocr/ (FOLDERHAND_OCR), read from there, and the reader copies its
  // modules beside itself at its first run (its code()); with the Mac's JavaScriptCore setting (shims/document says why).
  const tools = path.join(work, "tools");
  fs.mkdirSync(path.join(tools, "vendor", "blixild-ocr"), { recursive: true });
  for (const f of ["fallback-agent-web.js", "fallback-agent-image.js", "fallback-agent-win-check.js", "fallback-agent-document.js",
    path.join("vendor", "blixild-ocr", "assemble.js")]) fs.copyFileSync(path.join(AGENT, f), path.join(tools, f));
  for (const cmd of ["web", "image"])
    fs.writeFileSync(path.join(tools, `${cmd}.cmd`), `@echo off\r\nset BUN_BE_BUN=1\r\n"${OPENCODE}" "%~dp0fallback-agent-${cmd}.js" %*\r\n`);
  fs.writeFileSync(path.join(tools, "document.cmd"), `@echo off\r\nset BUN_BE_BUN=1\r\nset BUN_JSC_useBaselineJIT=0\r\n` +
    `set "FOLDERHAND_OCR=${path.join(AGENT, "..", "ocr")}"\r\n"${OPENCODE}" "%~dp0fallback-agent-document.js" %*\r\n`);
  let filter = null;
  const cleanup = () => { if (inside) endTree(inside.pid); if (filter) endTree(filter.pid); try { fs.rmSync(work, { recursive: true, force: true }); } catch {} };
  process.on("exit", cleanup);
  // Stopped by whoever started it closing this program's standard input (the launcher holds it open, and says so): Windows has no
  // signal a program can tidy up after, so this is the way to end the sandbox and the filter with it.
  // Only where asked (FALLBACK_AGENT_STDIN_STOP=1): a caller that gives no input closes it at once, and the runner then
  // ended before its check ran (30 Nov 2026).
  if (env.FALLBACK_AGENT_STDIN_STOP === "1") { process.stdin.on("end", () => process.exit(0)); process.stdin.on("error", () => process.exit(0)); process.stdin.resume(); }

  // 3. the network filter
  const local = env.FALLBACK_AGENT_LOCAL === "1";
  const fargs = [path.join(AGENT, "fallback-agent-net.js"), "--port-file", path.join(work, "port"), "--log", path.join(LOGS, "net.log"),
    "--title", N.AGENT_TITLE, "--request-log", LOGS, "--deny-quiet", "registry.npmjs.org:443"];
  if (blixild) fargs.push(...(/^\d{4,5}$/.test(env.FALLBACK_AGENT_API_PORT || "") ? ["--local", "/blixild/", env.FALLBACK_AGENT_API_PORT] : ["--route", "/blixild/", N.AI_API, "BLIXILD_API_KEY"]));
  if (local) fargs.push("--local", "/ollama/", "11434", "--local", "/lmstudio/", "1234");
  if (env.FALLBACK_AGENT_SEARCH === "1") fargs.push("--web");
  for (const id of providers.filter((p) => p !== "blixild")) fargs.push("--provider", id);
  for (const t of (env.FALLBACK_AGENT_ALLOW || "").split(/\s+/)) if (/^[a-z0-9.-]+:[0-9]+$/.test(t)) fargs.push("--allow", t);
  if (env.FALLBACK_AGENT_ASK === "0" || check) fargs.push("--no-ask");
  const errLog = fs.openSync(path.join(LOGS, "net-errors.log"), "a");
  filter = spawn(process.execPath, fargs, { env: filterEnv, stdio: ["ignore", "ignore", errLog], windowsHide: true });
  for (let i = 0; i < 50 && !fs.existsSync(path.join(work, "port")); i++) await new Promise((r) => setTimeout(r, 100));
  if (!fs.existsSync(path.join(work, "port"))) die("the network filter didn't start");
  const proxy = `http://127.0.0.1:${fs.readFileSync(path.join(work, "port"), "utf8").trim()}`;

  // opencode's settings for this start, read-only to it
  const settings = path.join(work, "config", "opencode", "opencode.json");
  const cargs = [path.join(AGENT, "fallback-agent-tools.js"), "config", path.join(AGENT, "opencode.json"), settings, root];
  if (local) cargs.push("--local");
  if (env.FALLBACK_AGENT_PROVIDERS) cargs.push("--providers", env.FALLBACK_AGENT_PROVIDERS, "--proxy", proxy, "--placeholder", PLACEHOLDER,
    ...(env.FALLBACK_AGENT_CHOICE ? ["--choice", env.FALLBACK_AGENT_CHOICE] : []));
  const c = spawnSync(process.execPath, cargs, { env: { ...filterEnv, ...N }, stdio: "inherit", windowsHide: true });
  if (c.status !== 0) die("couldn't write the agent's settings");
  fs.writeFileSync(path.join(work, "config", "opencode", ".gitignore"), "node_modules\npackage.json\npackage-lock.json\nbun.lock\n.gitignore\n");

  // 4. opencode in the sandbox. Its environment is only what is given here (inheritDefaultEnv off): no key, no other
  // variable of the person's.
  const sysRoot = env.SystemRoot || "C:\\Windows";
  const vars = [
    `SystemRoot=${sysRoot}`, `windir=${sysRoot}`, `ComSpec=${sysRoot}\\System32\\cmd.exe`, `PATHEXT=.COM;.EXE;.BAT;.CMD`,
    `PATH=${tools};${OPENCODE_DIR};${sysRoot}\\System32;${sysRoot};${sysRoot}\\System32\\WindowsPowerShell\\v1.0`,
    `TEMP=${path.join(work, "tmp")}`, `TMP=${path.join(work, "tmp")}`, `USERPROFILE=${root}`, `HOME=${root}`,
    // MXC needs LOCALAPPDATA present (any value, 30 Nov 2026); the agent's own temporary folder, so nothing points out
    `LOCALAPPDATA=${path.join(work, "tmp")}`, `APPDATA=${path.join(work, "tmp")}`,
    `NUMBER_OF_PROCESSORS=${env.NUMBER_OF_PROCESSORS || os.cpus().length}`, `PROCESSOR_ARCHITECTURE=${env.PROCESSOR_ARCHITECTURE || ""}`,
    `HTTPS_PROXY=${proxy}`, `HTTP_PROXY=${proxy}`, `https_proxy=${proxy}`, `http_proxy=${proxy}`, `NO_PROXY=`,
    `XDG_CONFIG_HOME=${path.join(work, "config")}`, `XDG_DATA_HOME=${N.AGENT_DATA_HOME}`,
    `XDG_CACHE_HOME=${path.join(work, "tmp")}`, `XDG_STATE_HOME=${N.AGENT_DATA_HOME}`,
    "OPENCODE_DISABLE_AUTOUPDATE=1", "OPENCODE_DISABLE_MODELS_FETCH=1", "OPENCODE_DISABLE_SHARE=1", "OPENCODE_DISABLE_LSP_DOWNLOAD=1",
    "OPENCODE_DISABLE_DEFAULT_PLUGINS=1", "OPENCODE_DISABLE_PROJECT_CONFIG=1", "OPENCODE_DISABLE_CLAUDE_CODE=1",
  ];
  if (blixild) vars.push(`BLIXILD_API_KEY=${PLACEHOLDER}`, `BLIXILD_API_BASE=${proxy}/blixild/v1`);
  if (local) vars.push(`LOCAL_OLLAMA_BASE=${proxy}/ollama/v1`, `LOCAL_LMSTUDIO_BASE=${proxy}/lmstudio/v1`);
  for (const k of ["OPENCODE_SERVER_PASSWORD", "OPENCODE_CONFIG_CONTENT"]) if (env[k]) vars.push(`${k}=${env[k]}`);
  if (env.FALLBACK_AGENT_EXEC === "1" || check) vars.push("BUN_BE_BUN=1");
  const part = path.join(root, N.AGENT_PART);
  fs.mkdirSync(part, { recursive: true });
  // (the document reader's models and libraries, ocr/ beside the agent, named here wherever the agent sits)
  const readOnly = [part, AGENT, path.join(AGENT, "..", "ocr"), OPENCODE_DIR, path.join(work, "config")];
  // The Folderhand folder this agent came in (FOLDER/.NAME/agent: its Folderhand.cmd, start file and guide), which sits
  // in the folder it helps with: read-only like its own part, as on a Mac (fallback-agent.sb's @OWN@), and left out of
  // the agent's searches (opencode's grep and glob run ripgrep), since it is the app, not the person's files.
  const own = path.basename(path.dirname(AGENT)) === N.AGENT_PART ? path.dirname(path.dirname(AGENT)) : "";
  if (own && path.dirname(own).toLowerCase() === root.toLowerCase()) {
    readOnly.push(own);
    const rg = path.join(work, "config", "rg.conf");
    fs.writeFileSync(rg, `--glob=!/${path.basename(own)}\n--glob=!/${path.basename(own)}/**\n`);
    vars.push(`RIPGREP_CONFIG_PATH=${rg}`);
  }
  // One argument as Windows' programs read their command line (CommandLineToArgvW): quoted unless plain, a quote
  // escaped, and the backslashes before a quote or at the end doubled (30 Nov 2026: a message ending in "\\" ran into
  // the next argument).
  const quote = (a) => /^[A-Za-z0-9_\-.,:\\/=+@]+$/.test(a) ? a
    : `"${a.replace(/(\\*)"/g, '$1$1\\"').replace(/(\\+)$/, "$1$1")}"`;
  // A task (opencode run) names the model chosen now: without -m, `run -s ID` carries on with the conversation's own
  // last model whatever the settings say, and a conversation brought from a Mac on another service, or one whose model
  // has since gone, failed with "Model not found" (the chat's tasks, 5 Dec 2026).
  const given = argv[0] === "run" && env.FALLBACK_AGENT_CHOICE && !argv.includes("-m") && !argv.includes("--model")
    ? ["run", "-m", env.FALLBACK_AGENT_CHOICE, ...argv.slice(1)] : argv;
  const program = check ? [OPENCODE, path.join(tools, "fallback-agent-win-check.js"), root, proxy, os.homedir(), N.AGENT_PART, ...(own ? [own] : [])] :
    env.FALLBACK_AGENT_EXEC === "1" ? argv : [OPENCODE, ...given];
  const req = request(program.map(quote).join(" "), { root, work, data: N.AGENT_DATA_HOME, readOnly, env: vars });
  if (!check) return contained(req, work);
  // the quick check: the probes run inside, their lines come out here; a pass is kept for these rules
  let text = "";
  const sink = new (require("stream").Writable)({ write(ch, _e, cb) { text += ch; cb(); } });
  const code = await contained(req, work, sink);
  const lines = text.split(/\r?\n/).filter((l) => /^(PASS|FAIL) /.test(l));
  for (const l of lines) console.log(l);
  const ok = code === 0 && lines.length > 0 && lines.every((l) => l.startsWith("PASS"));
  if (ok) { fs.mkdirSync(N.AGENT_HOME, { recursive: true }); fs.appendFileSync(PASSED, `winquick ${rulesId()} ${new Date().toISOString()}\n`); }
  else if (!lines.length) console.log(text.trim().slice(-2000));
  return ok ? 0 : 1;
}

main(process.argv.slice(2)).then((code) => process.exit(code), (e) => die(e.stack || String(e)));
