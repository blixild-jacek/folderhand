// Copyright (c) 2026 Jacek Garbuliński Blixild, blixild.com
// SPDX-License-Identifier: Apache-2.0
// launch.js [app|check]   Folderhand on Windows: what the folder's "Folderhand.cmd" starts, on the Bun inside opencode
// (BUN_BE_BUN=1). The app's way of the Mac's launch (`launch app`), step for step, with the same door, pages,
// settings line, folder lock, history and conversations (agent-tools.js), and Windows' own sandbox through
// agent-win.js: no Terminal; the first start's questions on a page in the browser, then the browser view
// (conversations, chat, files; Stop, Rules, Undo, Settings), its own log (app.log). The chat column is Folderhand's own
// page, each message a task in the sandbox (agent-chat.js): nothing outside Windows' sandbox can reach
// opencode's own web page inside it.
//   app      the app (Folderhand.cmd)
//   check    the quick check of the sandbox on this computer, its lines printed
// For tests: FOLDERHAND_NO_OPEN=1 (no browser tab), FOLDERHAND_API_PORT (a stand-in for the model service, passed
// to the runner), FOLDERHAND_IDLE_MIN as on a Mac.
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
const { spawn, spawnSync } = require("child_process");

const AGENT = __dirname;                    // FOLDER/.NAME/agent
const KIT = path.dirname(AGENT);            // FOLDER/.NAME
const OWN = path.dirname(KIT);              // the Folderhand folder: its Folderhand.cmd, start file and guide
const FOLDER = path.dirname(OWN);           // the work folder: the project folder the Folderhand folder sits in
const sys = require(path.join(AGENT, "agent-os.js"));
const NAMES = require(path.join(AGENT, "agent-names.js"));
const N = NAMES.names();
process.env.AGENT_HOME = N.AGENT_HOME;   // where agent-providers.js finds a server of the person's own (ownBase)
const prov = require(path.join(AGENT, "agent-providers.js"));
const BUN = process.execPath;               // opencode.exe, as Bun here
const SETTINGS = path.join(N.AGENT_HOME, "settings");
const LOGS = N.AGENT_LOGS;
for (const d of [N.AGENT_HOME, LOGS, N.AGENT_DATA_HOME]) fs.mkdirSync(d, { recursive: true });
// Every helper gets the names (as agent-env.zsh exports them on a Mac), runs on this Bun, finds opencode on PATH.
// (Windows spells it Path: a copy of the environment kept that spelling, and an added PATH was a second variable that
// the programs started from it didn't see, so `opencode` wasn't found and the conversations weren't saved: 30 Nov 2026.)
const ENV = Object.fromEntries(Object.entries(process.env).filter(([k]) => k.toUpperCase() !== "PATH"));
Object.assign(ENV, N, { BUN_BE_BUN: "1", XDG_DATA_HOME: N.AGENT_DATA_HOME, PATH: `${path.dirname(BUN)};${process.env.PATH || ""}` });
const asOpencode = { ...ENV }; delete asOpencode.BUN_BE_BUN;   // opencode as itself, not as Bun
const log = (line) => fs.appendFileSync(path.join(LOGS, "app.log"), `${line}\n`);
const tools = (args, extra = {}) => spawnSync(BUN, [path.join(AGENT, "agent-tools.js"), ...args],
  { env: { ...ENV, ...extra }, encoding: "utf8", windowsHide: true, timeout: 120000 });
const runner = path.join(AGENT, "agent-win.js");
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));

// The settings line, as launch writes it on a Mac (read by agent-names.js, which the runner reads it with too).
const readSettings = () => NAMES.settings(N);
function saveSettings(model, search, local, provider, providers = provider) {
  let line = `MODEL=${model} CONSOLE=0 BROWSER=1 SEARCH=${search} LOCAL=${local}`;
  if (provider !== "blixild") line += ` PROVIDER=${provider} PROVIDERS=${providers}`;
  fs.writeFileSync(SETTINGS, line + "\n");
}
// The page's choices (setup.json, settings.json) saved, as launch's choices does on a Mac: the provider the agent starts
// with and those turned on are words of the catalog's ids, the servers' (ollama, lm-studio) and local (the models on this
// computer alone); anything else is Blixild AI's.
function saveChoices(c, local) {
  const ok = /^[a-z][a-z0-9-]*$/.test(c.provider || "") && /^[a-z][a-z0-9-]*(,[a-z][a-z0-9-]*)*$/.test(c.providers || c.provider || "");
  saveSettings(c.model, c.search ? 1 : 0, local, ok ? c.provider : "blixild", ok ? c.providers || c.provider : "blixild");
}
// (a server of the person's own is ready when its address is kept: its key is optional; the models on this computer
// need nothing)
const haveKey = (id) => id === "local" ? true : id === "blixild" ? !!(process.env.FOLDERHAND_API_PORT || sys.readKey(N.AI_KEY_ITEM))
  : (prov.providers[id] || {}).own ? !!prov.ownBase() : !!sys.readKey(prov.keyItem(id));
const quickPassed = () => spawnSync(BUN, [runner, "--check"], { env: { ...ENV, FOLDERHAND_ROOT: folderNow }, encoding: "utf8", windowsHide: true, timeout: 180000 });
const free = () => new Promise((ok) => { const s = require("net").createServer().listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => ok(p)); }); });
const folderNow = FOLDER;

async function app() {
  log(`--- ${new Date().toISOString()} ${OWN}`);
  // The work folder: the folder this one sits in. Not a place that holds no one project (the user folder, Desktop,
  // Documents, Downloads): then it says what to do, and nothing starts.
  const folder = FOLDER;
  const bad = tools(["folder", "check", folder]);
  if (bad.status !== 0) {
    // (no words: the check itself didn't run, as in a folder unzipped only in part on a full disk; the Mac's says the same)
    const why = (bad.stdout || "").trim() || `${N.AGENT_TITLE} couldn't start: some of its own files are missing or damaged. ` +
      `Download it again and put the new ${N.AGENT_TITLE} folder in place of this one. If the disk is nearly full, make room first.`;
    log(why);
    await sys.ask({ title: N.AGENT_TITLE, text: why, buttons: ["OK"], default: "OK" });
    return;
  }
  // Where this Folderhand was last used (agent-tools.js folder where, as on a Mac): a copy in another project
  // is asked about on the page before anything starts.
  const where = (tools(["folder", "where", OWN, folder]).stdout || "").trim();
  let copyOf = where.startsWith("copy\t") ? where.slice(5) : null;
  const noteWhere = () => tools(["folder", "where", OWN, folder, "--note"]);
  if (copyOf === null) noteWhere();
  const appdir = fs.mkdtempSync(path.join(os.tmpdir(), `${N.AGENT_RUN}.`));
  let settings = readSettings();
  const st = (state, message = "", page = "") => {
    const tmp = path.join(appdir, "status.tmp");
    fs.writeFileSync(tmp, JSON.stringify({ state, message, page, model: settings?.MODEL || "", provider: settings?.PROVIDER || "blixild",
      providers: settings?.PROVIDERS || "blixild" }));
    fs.renameSync(tmp, path.join(appdir, "status.json"));
  };
  let setup = !settings || settings.PROVIDERS.split(",").some((id) => !haveKey(id));
  const checking = () => st("checking", `Making sure ${N.AGENT_TITLE} can reach only this folder (about 20 seconds)...`);
  if (copyOf !== null) st("copy", `This copy was last used in ${copyOf}. Start fresh here?`);
  else setup ? st("setup") : checking();

  // The door: the first-start page, the rules page, and the browser view with its own chat (no opencode server: the
  // first port is unused).
  const [ocPort, doorPort] = [await free(), await free()];
  const password = crypto.randomBytes(32).toString("hex");
  const pageFor = (f) => `http://127.0.0.1:${doorPort}/${Buffer.from(f).toString("base64url")}/session`;
  const webLog = fs.openSync(path.join(LOGS, "web.log"), "a");
  const door = spawn(BUN, [path.join(AGENT, "agent-tools.js"), "web-door", String(ocPort), String(doorPort)], {
    env: { ...ENV, OPENCODE_SERVER_PASSWORD: password, AGENT_CHAT_RUNNER: runner, AGENT_APP_STATE: appdir, AGENT_WEB: path.join(AGENT, "web"),
      AGENT_MODELS: path.join(AGENT, "opencode.json"), AGENT_FOLDER: folder, AGENT_DIR: AGENT, AI_SITE: N.AI_SITE, AI_KEY_ITEM: N.AI_KEY_ITEM },
    stdio: ["ignore", webLog, webLog], windowsHide: true });
  const doorGone = new Promise((ok) => door.on("exit", ok));
  for (let i = 0; i < 60; i++) { try { await fetch(`http://127.0.0.1:${doorPort}/`); break; } catch { await sleep(250); } }
  const page = pageFor(folder);
  if (process.env.FOLDERHAND_NO_OPEN !== "1") sys.openUrl(`${page}?token=${password}`);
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
    if (copyOf !== null) {   // a copy: the page asks; yes starts here fresh, Stop ends this start
      while (!fs.existsSync(path.join(appdir, "fresh"))) { if (door.exitCode !== null) return; await sleep(500); }
      noteWhere(); copyOf = null;
      setup ? st("setup") : checking();
    }
    if (setup) {   // the page's choices; the key went from the page into Credential Manager, through the door
      while (!fs.existsSync(path.join(appdir, "setup.json"))) { if (door.exitCode !== null) return; await sleep(500); }
      const c = JSON.parse(fs.readFileSync(path.join(appdir, "setup.json"), "utf8"));
      saveChoices(c, settings?.LOCAL || 0);
      settings = readSettings();
      checking();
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
    if (settings?.PROVIDERS === "local") {   // the model chosen on this computer must be there now (launch's settled does the same)
      const l = tools(["local-check", `${settings.PROVIDER}/${settings.MODEL}`]);
      if (l.status !== 0) { st("failed", `${(l.stdout || "").trim() || `${N.AGENT_TITLE} couldn't look at the models on this computer.`} Then start ${N.AGENT_TITLE} again.`); await doorGone; return; }
    }
    // Undo's first look at the folder's files, its progress on the first-start page's bar as on a Mac (launch's
    // start_web; not ported until 5 Dec 2026, so a big folder showed only the words).
    const progress = path.join(appdir, "progress");
    st("starting", "Getting Undo ready: a first look at the files in this folder...");
    tools(["history", "snap", folder, "start"], { FOLDERHAND_PROGRESS: progress });
    fs.rmSync(progress, { force: true });
    st("starting", `Starting ${N.AGENT_TITLE}...`);
    // The folder's latest conversation (the view's list hides those of a folder that isn't a git repository).
    let latest = "";
    try {
      const l = JSON.parse(spawnSync(BUN, ["session", "list", "--format", "json"], { env: asOpencode, encoding: "utf8", windowsHide: true, timeout: 20000 }).stdout || "[]")
        .filter((x) => x.directory === folder).sort((a, b) => b.updated - a.updated);
      if (l[0] && /^ses_[A-Za-z0-9]+$/.test(l[0].id)) latest = `/${l[0].id}`;
    } catch {}
    // The folder's rules while the app runs (agent-watch.js, the app's way).
    const rulesLog = fs.openSync(path.join(LOGS, "rules.log"), "a");
    watcher = spawn(BUN, [path.join(AGENT, "agent-watch.js"), folder, AGENT], { env: { ...ENV, AGENT_APP_STATE: appdir },
      stdio: ["ignore", rulesLog, rulesLog], windowsHide: true });
    st("ready", "", `/${Buffer.from(folder).toString("base64url")}/session${latest}`);
    const how = await doorGone;   // Stop on the page, nothing open for 30 minutes (and no rules on), Settings
    let why = ""; try { why = fs.readFileSync(path.join(appdir, "stop"), "utf8").trim(); } catch {}
    log(`the door ended (${why || `exit ${how}`})`);
    const set = path.join(appdir, "settings.json");
    const again = fs.existsSync(set);   // the page's Settings: kept, then the app starts again on this folder with them
    if (again) {
      const c = JSON.parse(fs.readFileSync(set, "utf8"));
      const local = c.local === undefined ? settings.LOCAL : (c.local ? 1 : 0);   // the local-models box; an older page has none
      saveChoices(c, local);
    }
    leave();
    if (again) spawn(BUN, [__filename, "app"], { env: ENV, detached: true, stdio: "ignore", windowsHide: true }).unref();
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
