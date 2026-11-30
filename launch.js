// Copyright (c) 2026 Jacek Garbuliński Blixild, blixild.com
// SPDX-License-Identifier: Apache-2.0
// launch.js [app|check]   Folderhand on Windows: what the folder's "Folderhand.cmd" starts, on the Bun inside opencode
// (BUN_BE_BUN=1). The app's way of the Mac's launch (`launch app`), step for step, with the same door, pages,
// settings line, folder lock, history and conversations (fallback-agent-tools.js), and Windows' own sandbox through
// fallback-agent-win.js: no Terminal; the first start's questions on a page in the browser, then the browser view
// (conversations, chat, files; Stop, Rules, Undo, Settings), its own log (app.log). The chat column is Folderhand's own
// page, each message a task in the sandbox (fallback-agent-chat.js): nothing outside Windows' sandbox can reach
// opencode's own web page inside it.
//   app      the app (Folderhand.cmd)
//   check    the quick check of the sandbox on this computer, its lines printed
// For tests: FALLBACK_AGENT_NO_OPEN=1 (no browser tab), FALLBACK_AGENT_API_PORT (a stand-in for the model service, passed
// to the runner), FALLBACK_AGENT_IDLE_MIN as on a Mac.
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
const { spawn, spawnSync } = require("child_process");

const AGENT = __dirname;                    // FOLDER/.NAME/agent
const KIT = path.dirname(AGENT);            // FOLDER/.NAME
const OWN = path.dirname(KIT);              // the folder this agent came in
const sys = require(path.join(AGENT, "fallback-agent-os.js"));
const NAMES = require(path.join(AGENT, "fallback-agent-names.js"));
const N = NAMES.names();
const prov = require(path.join(AGENT, "fallback-agent-providers.js"));
const BUN = process.execPath;               // opencode.exe, as Bun here
const SETTINGS = path.join(N.AGENT_HOME, "settings");
const CHOSEN = path.join(N.AGENT_HOME, "folder");
const LOGS = N.AGENT_LOGS;
for (const d of [N.AGENT_HOME, LOGS, N.AGENT_DATA_HOME]) fs.mkdirSync(d, { recursive: true });
// Every helper gets the names (as fallback-agent-env.zsh exports them on a Mac), runs on this Bun, finds opencode on PATH.
// (Windows spells it Path: a copy of the environment kept that spelling, and an added PATH was a second variable that
// the programs started from it didn't see, so `opencode` wasn't found and the conversations weren't saved: 30 Nov 2026.)
const ENV = Object.fromEntries(Object.entries(process.env).filter(([k]) => k.toUpperCase() !== "PATH"));
Object.assign(ENV, N, { BUN_BE_BUN: "1", XDG_DATA_HOME: N.AGENT_DATA_HOME, PATH: `${path.dirname(BUN)};${process.env.PATH || ""}` });
const asOpencode = { ...ENV }; delete asOpencode.BUN_BE_BUN;   // opencode as itself, not as Bun
const log = (line) => fs.appendFileSync(path.join(LOGS, "app.log"), `${line}\n`);
const tools = (args, extra = {}) => spawnSync(BUN, [path.join(AGENT, "fallback-agent-tools.js"), ...args],
  { env: { ...ENV, ...extra }, encoding: "utf8", windowsHide: true, timeout: 120000 });
const runner = path.join(AGENT, "fallback-agent-win.js");
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));

// The settings line, as launch writes it on a Mac (read by fallback-agent-names.js, which the runner reads it with too).
const readSettings = () => NAMES.settings(N);
function saveSettings(model, search, local, provider) {
  let line = `MODEL=${model} CONSOLE=0 BROWSER=1 SEARCH=${search} LOCAL=${local}`;
  if (provider !== "blixild") line += ` PROVIDER=${provider} PROVIDERS=${provider}`;
  fs.writeFileSync(SETTINGS, line + "\n");
}
const haveKey = (id) => id === "blixild" ? !!(process.env.FALLBACK_AGENT_API_PORT || sys.readKey(N.AI_KEY_ITEM)) : !!sys.readKey(prov.keyItem(id));
const quickPassed = () => spawnSync(BUN, [runner, "--check"], { env: { ...ENV, FALLBACK_AGENT_ROOT: folderNow }, encoding: "utf8", windowsHide: true, timeout: 180000 });
const free = () => new Promise((ok) => { const s = require("net").createServer().listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => ok(p)); }); });
let folderNow = OWN;

async function app() {
  log(`--- ${new Date().toISOString()} ${OWN}`);
  // The work folder: the one last chosen on this computer while it can still be used, else this one.
  let folder = OWN;
  try { const c = fs.readFileSync(CHOSEN, "utf8").trim(); if (c && tools(["folder", "check", c]).status === 0) folder = c; } catch {}
  folderNow = folder;
  const appdir = fs.mkdtempSync(path.join(os.tmpdir(), "fallback-agent-run."));
  let settings = readSettings();
  const st = (state, message = "", page = "") => {
    const tmp = path.join(appdir, "status.tmp");
    fs.writeFileSync(tmp, JSON.stringify({ state, message, page, model: settings?.MODEL || "", provider: settings?.PROVIDER || "blixild" }));
    fs.renameSync(tmp, path.join(appdir, "status.json"));
  };
  let setup = !settings || settings.PROVIDERS.split(",").some((id) => !haveKey(id));
  setup ? st("setup") : st("checking", "Checking the sandbox on this computer (about 20 seconds)...");

  // The door: the first-start page, the rules page, and the browser view with its own chat (no opencode server: the
  // first port is unused).
  const [ocPort, doorPort] = [await free(), await free()];
  const password = crypto.randomBytes(32).toString("hex");
  const pageFor = (f) => `http://127.0.0.1:${doorPort}/${Buffer.from(f).toString("base64url")}/session`;
  const webLog = fs.openSync(path.join(LOGS, "web.log"), "a");
  const door = spawn(BUN, [path.join(AGENT, "fallback-agent-tools.js"), "web-door", String(ocPort), String(doorPort)], {
    env: { ...ENV, OPENCODE_SERVER_PASSWORD: password, AGENT_CHAT_RUNNER: runner, AGENT_APP_STATE: appdir, AGENT_WEB: path.join(AGENT, "web"),
      AGENT_MODELS: path.join(AGENT, "opencode.json"), AGENT_FOLDER: folder, AGENT_DIR: AGENT, AI_SITE: N.AI_SITE, AI_KEY_ITEM: N.AI_KEY_ITEM },
    stdio: ["ignore", webLog, webLog], windowsHide: true });
  const doorGone = new Promise((ok) => door.on("exit", ok));
  for (let i = 0; i < 60; i++) { try { await fetch(`http://127.0.0.1:${doorPort}/`); break; } catch { await sleep(250); } }
  let page = pageFor(folder);
  if (process.env.FALLBACK_AGENT_NO_OPEN !== "1") sys.openUrl(`${page}?token=${password}`);
  log(`the browser view is at ${page}`);
  fs.writeFileSync(path.join(appdir, "page"), `${page}?token=${password}\n`);   // (tests read it here)

  let watcher = null, taken = false, left = false;
  const leave = () => {
    if (left) return; left = true;
    log(`stopping${taken ? ": saving the conversations in the folder" : ""}`);
    if (watcher) spawnSync(`${process.env.SystemRoot || "C:\\Windows"}\\System32\\taskkill.exe`, ["/PID", String(watcher.pid), "/T", "/F"], { stdio: "ignore", windowsHide: true });
    if (taken) for (const args of [["history", "snap", folder, "close"], ["folder", "push", folder], ["folder", "unlock", folder]]) {
      const r = tools(args);   // the conversations saved in the folder, the folder given back: what each said, in app.log
      const said = `${r.stdout || ""}${r.stderr || ""}`.trim();
      if (said || r.status !== 0) log(`${args.slice(0, 2).join(" ")}: ${said || `exit ${r.status}`}${r.error ? ` (${r.error.message})` : ""}`);
    }
    try { fs.rmSync(appdir, { recursive: true, force: true }); } catch {}
  };
  try {
    if (setup) {   // the page's choices; the key went from the page into Credential Manager, through the door
      while (!fs.existsSync(path.join(appdir, "setup.json"))) { if (door.exitCode !== null) return; await sleep(500); }
      const c = JSON.parse(fs.readFileSync(path.join(appdir, "setup.json"), "utf8"));
      const provider = /^[a-z][a-z0-9]*$/.test(c.provider || "") ? c.provider : "blixild";
      saveSettings(c.model, c.search ? 1 : 0, settings?.LOCAL || 0, provider);
      settings = readSettings();
      if (c.folder && c.folder !== folder && tools(["folder", "check", c.folder]).status === 0) {
        fs.writeFileSync(CHOSEN, c.folder + "\n"); folder = folderNow = c.folder; page = pageFor(folder);
      }
      st("checking", "Checking the sandbox on this computer (about 20 seconds)...");
    }
    // The folder taken: its rules for the agent, who has it open (a dialog if someone else has), its conversations in.
    tools(["folder", "init", folder]);
    const held = tools(["folder", "lock", folder]);
    if (held.status !== 0) {
      const a = await sys.ask({ title: N.AGENT_TITLE, text: `${(held.stdout || "").trim()} Two people working at once overwrite each other's conversations.`,
        buttons: ["Cancel", "Open anyway"], default: "Cancel" });
      if (a !== "Open anyway") { st("failed", `${N.AGENT_TITLE} didn't open the folder: someone else has it open.`); await sleep(3000); return; }
      tools(["folder", "lock", folder, "--force"]);
    }
    taken = true;
    tools(["folder", "pull", folder]);
    // The quick check, once for these rules on this computer (the runner keeps its pass).
    const q = quickPassed();
    log((q.stdout || "") + (q.stderr || ""));
    if (q.status !== 0) {
      st("failed", `The sandbox check didn't pass on this computer, so ${N.AGENT_TITLE} won't start. Send its log to ${N.AI_NAME}: ${path.join(LOGS, "app.log")}`);
      await doorGone; return;
    }
    tools(["history", "snap", folder, "start"]);
    // The folder's latest conversation (the view's list hides those of a folder that isn't a git repository).
    let latest = "";
    try {
      const l = JSON.parse(spawnSync(BUN, ["session", "list", "--format", "json"], { env: asOpencode, encoding: "utf8", windowsHide: true, timeout: 20000 }).stdout || "[]")
        .filter((x) => x.directory === folder).sort((a, b) => b.updated - a.updated);
      if (l[0] && /^ses_[A-Za-z0-9]+$/.test(l[0].id)) latest = `/${l[0].id}`;
    } catch {}
    // The folder's rules while the app runs (fallback-agent-watch.js, the app's way).
    const rulesLog = fs.openSync(path.join(LOGS, "rules.log"), "a");
    watcher = spawn(BUN, [path.join(AGENT, "fallback-agent-watch.js"), folder, AGENT], { env: { ...ENV, AGENT_APP_STATE: appdir },
      stdio: ["ignore", rulesLog, rulesLog], windowsHide: true });
    st("ready", "", `/${Buffer.from(folder).toString("base64url")}/session${latest}`);
    const how = await doorGone;   // Stop on the page, nothing open for 30 minutes (and no rules on), another folder chosen, Settings
    let why = ""; try { why = fs.readFileSync(path.join(appdir, "stop"), "utf8").trim(); } catch {}
    log(`the door ended (${why || `exit ${how}`})`);
    const sw = path.join(appdir, "switch"), set = path.join(appdir, "settings.json");
    if (fs.existsSync(set)) {
      const c = JSON.parse(fs.readFileSync(set, "utf8"));
      saveSettings(c.model, c.search ? 1 : 0, settings.LOCAL, /^[a-z][a-z0-9]*$/.test(c.provider || "") ? c.provider : "blixild");
    }
    const next = fs.existsSync(sw) ? fs.readFileSync(sw, "utf8").trim() : fs.existsSync(set) ? folder : "";
    if (next) fs.writeFileSync(CHOSEN, next + "\n");
    leave();
    if (next) spawn(BUN, [__filename, "app"], { env: ENV, detached: true, stdio: "ignore", windowsHide: true }).unref();   // the app again, there
    return;
  } finally { leave(); try { door.kill(); } catch {} }
}

async function main(cmd) {
  if (process.platform !== "win32") { console.error(`${N.AGENT_TITLE}: this is the Windows start; on a Mac, zsh start`); return 2; }
  if (cmd === "check") { const q = quickPassed(); process.stdout.write((q.stdout || "") + (q.stderr || "")); return q.status ?? 1; }
  if (cmd === "app") { await app(); return 0; }
  console.error("launch.js app|check"); return 2;
}
main(process.argv[2]).then((c) => process.exit(c), (e) => { log(e.stack || String(e)); process.exit(1); });
