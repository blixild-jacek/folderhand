// Copyright (c) 2026 Jacek Garbuliński Blixild, blixild.com
// SPDX-License-Identifier: Apache-2.0
// The agent's 24/7 mode: it watches a folder and acts on the rules its person wrote in the folder's RULES.md:
// on a file change or on a schedule, only while a Terminal (or the app) is open, rules accepted and run on a given
// person's computer, reaching only the sites listed in RULES.md, with no default limit. Runs outside the sandbox on the Bun
// inside opencode: BUN_BE_BUN=1 opencode fallback-agent-watch.js FOLDER AGENT_DIR (the kit's `start watch`, whose
// launch passes the names fallback-agent-env.zsh works out in the environment).
//
// RULES.md, one rule a heading, its task the text under it:
//   ## When a file is added to inbox/          a new file under inbox/ (a dropped or synced one, once it stops changing)
//   ## When a file changes in orders/          a new or changed file under orders/
//   ## Every 30 minutes | Every 2 hours
//   ## Every day at 08:00 | Every weekday at 08:00 | Every Monday at 09:00
//   Sites: supplier.com, example.org           sites unattended runs may reach, besides Blixild AI (port 443)
//   Limit: 40 runs a day                       optional; none by default
// A heading it can't read is shown and never run. The rules run only once this Mac's person has accepted exactly this
// RULES.md (its SHA-256, kept on this Mac); a change pauses them until the person accepts again, here or by Enter.
// Each run: one at a time; the folder's conversations brought in, the in-use marker taken (a colleague working in the
// folder defers it), a snapshot for Undo (fallback-agent-history.js; another after the run); fallback-agent.sh run, with no dialogs (FALLBACK_AGENT_ASK=0) and the accepted sites allowed
// (FALLBACK_AGENT_ALLOW); then the conversations saved, a line in .NAME/runs/DAY.md (the agent can't write
// there) and a Mac notification. Files a run changes in its own watched folder don't fire it again; a rule that fires
// three times in an hour on the same file is paused (a loop), since there is no limit by default.
//
// In the app: the launcher starts this with AGENT_APP_STATE set
// (the start's own folder) and no Terminal. Nothing is asked here: the person reads the rules and accepts or pauses
// them on the rules page, whose door runs this same file for that (--status, --accept HASH, --pause; the acceptance
// is the same record either way, re-read at every scan, so a pause on the page stops a Terminal's watcher too). Its
// state goes to AGENT_APP_STATE/rules.json for the door (no idle stop while the rules are on). The app holds the
// folder, and its conversations are live in this Mac's opencode: a run neither takes the folder nor brings
// conversations in.
//   fallback-agent-watch.js FOLDER AGENT_DIR --status      RULES.md as read, whether accepted here, the latest runs (JSON)
//   fallback-agent-watch.js FOLDER AGENT_DIR --accept HASH accept RULES.md on this Mac if it is still what HASH says
//   fallback-agent-watch.js FOLDER AGENT_DIR --pause       take this Mac's acceptance back

const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
const { spawn, spawnSync } = require("child_process");
const sys = require("./fallback-agent-os.js");

const [folderArg, agentDir, command, commandArg] = process.argv.slice(2);
if (!folderArg || !agentDir) { console.error("usage: fallback-agent-watch.js FOLDER AGENT_DIR [--status|--accept HASH|--pause]"); process.exit(2); }
const APP_STATE = process.env.AGENT_APP_STATE || "";   // the app's start: no Terminal, the rules page instead
const FOLDER = fs.realpathSync(folderArg);
// The agent's names and places, worked out in one place (fallback-agent-env.zsh) and passed in the environment.
const NAMES = Object.fromEntries(["AGENT_TITLE", "AGENT_NAME", "AGENT_PART", "AGENT_HOME"].map((k) => {
  if (!process.env[k]) { console.error(`fallback-agent-watch.js: ${k} isn't set (fallback-agent-env.zsh sets it)`); process.exit(2); }
  return [k, process.env[k]];
}));
const STATE_DIR = NAMES.AGENT_HOME;
const ACCEPTED = path.join(STATE_DIR, "rules-accepted.json");
const RUNS = path.join(FOLDER, NAMES.AGENT_PART, "runs");
const OWN_LINE = new RegExp(`^${NAMES.AGENT_NAME}:|^>|^\\s*x `);   // the launcher's own lines, not the agent's words
const SCAN_MS = 5000, QUIET_MS = 10000, LOOP_RUNS = 3, LOOP_MS = 3600 * 1000;
const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const cut = (t, n) => (t.length > n ? t.slice(0, n - 1).trimEnd() + "…" : t);   // shortened, and shown to be
const env = { ...process.env };
delete env.BUN_BE_BUN;   // its children are opencode and the launcher, not Bun

const p2 = (n) => String(n).padStart(2, "0");
const hhmm = (d = new Date()) => `${p2(d.getHours())}:${p2(d.getMinutes())}`;
const day = (d = new Date()) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
const say = (line) => console.log(`${hhmm()}  ${line}`);

// ── RULES.md ──────────────────────────────────────────────────────────────────────────────────────────────────────
function parseRules(text) {
  const out = { rules: [], unreadable: [], sites: [], limit: null };
  const sections = text.split(/^## +/m);
  for (const line of sections[0].split("\n")) {
    let m;
    if ((m = line.match(/^\s*Sites:\s*(.+)$/i))) out.sites.push(...m[1].split(/[,\s]+/).map((s) => s.trim().toLowerCase()).filter(Boolean));
    if ((m = line.match(/^\s*Limit:\s*(\d+)\s+runs?\s+a\s+day/i))) out.limit = Number(m[1]);
  }
  for (const sec of sections.slice(1)) {
    const [head, ...body] = sec.split("\n");
    const h = head.trim(), task = body.join("\n").trim();
    const rule = { heading: h, task };
    let m;
    if ((m = h.match(/^When a file is added to (.+?)\/?\s*$/i))) Object.assign(rule, { kind: "added", dir: m[1].replace(/^\.?\//, "") });
    else if ((m = h.match(/^When a file changes in (.+?)\/?\s*$/i))) Object.assign(rule, { kind: "changed", dir: m[1].replace(/^\.?\//, "") });
    else if ((m = h.match(/^Every (\d+) (minute|minutes|hour|hours)$/i))) Object.assign(rule, { kind: "every", ms: Number(m[1]) * (m[2].startsWith("hour") ? 3600e3 : 60e3) });
    else if ((m = h.match(/^Every (day|weekday|monday|tuesday|wednesday|thursday|friday|saturday|sunday) at (\d{1,2}):(\d{2})$/i)))
      Object.assign(rule, { kind: "at", on: m[1].toLowerCase(), h: Number(m[2]), m: Number(m[3]) });
    if (!rule.kind || !task || (rule.dir && (rule.dir.includes("..") || path.isAbsolute(rule.dir)))) out.unreadable.push(h);
    else out.rules.push(rule);
  }
  const bad = out.sites.filter((s) => !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(s));
  out.sites = out.sites.filter((s) => !bad.includes(s));
  out.badSites = bad;
  return out;
}
function rulesHash() {
  try { return crypto.createHash("sha256").update(fs.readFileSync(path.join(FOLDER, "RULES.md"))).digest("hex"); }
  catch { return null; }
}
function accepted() { try { return JSON.parse(fs.readFileSync(ACCEPTED, "utf8"))[FOLDER] || null; } catch { return null; } }
function accept(hash) {   // null: taken back (paused)
  let all = {};
  try { all = JSON.parse(fs.readFileSync(ACCEPTED, "utf8")); } catch {}
  if (hash) all[FOLDER] = hash; else delete all[FOLDER];
  fs.mkdirSync(STATE_DIR, { recursive: true });
  fs.writeFileSync(ACCEPTED, JSON.stringify(all, null, 1));
}
function describe(r) {
  return { added: `a file added to ${r.dir}/`, changed: `a file changed in ${r.dir}/`, every: `every ${r.ms >= 3600e3 ? r.ms / 3600e3 + " h" : r.ms / 60e3 + " min"}`,
    at: `every ${r.on} at ${p2(r.h)}:${p2(r.m)}` }[r.kind];
}

// ── The folder's files ────────────────────────────────────────────────────────────────────────────────────────────
function scan(dir) {   // relative path -> "mtime:size", the folder's own part and hidden files left out
  const out = new Map(), root = path.join(FOLDER, dir);
  const walk = (d) => {
    let names;
    try { names = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of names) {
      if (e.name.startsWith(".")) continue;
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.isFile()) { try { const s = fs.statSync(p); out.set(path.relative(FOLDER, p), `${s.mtimeMs}:${s.size}`); } catch {} }
    }
  };
  walk(root);
  return out;
}

// ── Notifications, the run log ────────────────────────────────────────────────────────────────────────────────────
function notify(text) {
  if (process.env.FALLBACK_AGENT_NO_NOTIFY === "1") return;
  sys.notify(NAMES.AGENT_TITLE, cut(text, 200));   // macOS's or Windows' own notice (fallback-agent-os.js)
}
function logRun(line) {
  fs.mkdirSync(RUNS, { recursive: true });
  fs.appendFileSync(path.join(RUNS, `${day()}.md`), `- ${hhmm()} ${line}\n`);
}
function tools(args) {
  return spawnSync("opencode", [path.join(agentDir, "fallback-agent-tools.js"), ...args],
    { env: { ...env, BUN_BE_BUN: "1" }, encoding: "utf8", timeout: 300000, killSignal: "SIGKILL" });   // (never hangs the watching)
}

// ── One run ───────────────────────────────────────────────────────────────────────────────────────────────────────
function runRule(rule, trigger, sites) {
  return new Promise((resolve) => {
    if (!APP_STATE) {   // in the app, the app holds the folder and its conversations are live here already
      const lock = tools(["folder", "lock", FOLDER]);
      if (lock.status !== 0) { say(`  deferred: ${(lock.stdout || "").trim()}`); return resolve("deferred"); }
      tools(["folder", "pull", FOLDER]);
    }
    tools(["history", "snap", FOLDER, "before", `${rule.heading} (${trigger})`]);   // each run is a task for Undo
    const prompt = `This is an automatic run of a rule in RULES.md, with nobody watching: don't ask questions; if something is ` +
      `missing or a site is refused, say so in your last message.\nRule: ${rule.heading}\nTriggered by: ${trigger}\n\n${rule.task}`;
    const started = Date.now();
    // the agent's runner: fallback-agent.sh on a Mac, fallback-agent-win.js on this Bun on Windows
    const [cmd, args] = sys.WIN ? [process.execPath, [path.join(agentDir, "fallback-agent-win.js"), "run", prompt]]
      : [path.join(agentDir, "fallback-agent.sh"), ["run", prompt]];
    const child = spawn(cmd, args, {
      cwd: FOLDER, env: { ...env, FALLBACK_AGENT_ROOT: FOLDER, FALLBACK_AGENT_ASK: "0", FALLBACK_AGENT_ALLOW: sites.map((s) => `${s}:443`).join(" ") },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let out = "";
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (out += d));
    child.on("close", (code) => {
      tools(["history", "snap", FOLDER, "after"]);
      tools(["folder", "push", FOLDER]);
      if (!APP_STATE) tools(["folder", "unlock", FOLDER]);
      const secs = Math.round((Date.now() - started) / 1000);
      const said = out.split("\n").map((l) => l.trim()).filter((l) => l && l !== "DONE" && !OWN_LINE.test(l)).pop() || "";
      const result = code === 0 ? `done (${secs} s)` : `stopped, exit ${code} (${secs} s)`;
      say(`  ${result}: ${cut(said, 160)}`);
      logRun(`· ${rule.heading} · ${trigger} · ${result}: ${cut(said, 300)}`);
      notify(`${rule.heading}: ${result}`);
      resolve(code === 0 ? "done" : "failed");
    });
  });
}

// ── The loop ──────────────────────────────────────────────────────────────────────────────────────────────────────
function nextAt(r, from = new Date()) {
  const d = new Date(from);
  d.setSeconds(0, 0); d.setHours(r.h, r.m);
  for (let i = 0; i < 8; i++) {
    const wd = d.getDay();
    const okDay = r.on === "day" || (r.on === "weekday" && wd >= 1 && wd <= 5) || DAYS[wd] === r.on;
    if (okDay && d > from) return d.getTime();
    d.setDate(d.getDate() + 1); d.setHours(r.h, r.m);
  }
  return Infinity;
}

let state = null;   // { hash, parsed, seen: Map dir -> Map, pending: Map key -> {sig, since}, next: Map rule -> time }
const queue = [], fired = new Map();   // fired: rule|file -> [times]
let running = false, runsToday = { day: day(), n: 0 }, waitingForYes = false;

function load(hash) {
  const parsed = parseRules(fs.readFileSync(path.join(FOLDER, "RULES.md"), "utf8"));
  const seen = new Map(), next = new Map();
  for (const r of parsed.rules) {
    if (r.dir && !seen.has(r.dir)) seen.set(r.dir, scan(r.dir));   // what is there now doesn't fire: only what comes
    if (r.kind === "every") next.set(r, Date.now() + r.ms);
    if (r.kind === "at") next.set(r, nextAt(r));
  }
  state = { hash, parsed, seen, pending: new Map(), next };
  say(`watching ${FOLDER.replace(os.homedir(), "~")}: ${parsed.rules.length} rule(s)` +
    (parsed.sites.length ? `, sites ${parsed.sites.join(", ")}` : "") + (parsed.limit ? `, limit ${parsed.limit} runs a day` : ""));
}
function show(parsed) {
  console.log("\nRULES.md:");
  for (const r of parsed.rules) console.log(`  ✓ ${r.heading}   (${describe(r)})`);
  for (const h of parsed.unreadable) console.log(`  ✗ ${h}   (not understood or no task under it: won't run)`);
  if (parsed.sites.length) console.log(`  Sites unattended runs may reach: ${parsed.sites.join(", ")}`);
  for (const s of parsed.badSites || []) console.log(`  ✗ Site not understood: ${s}`);
  console.log(`  Limit: ${parsed.limit ? parsed.limit + " runs a day" : "none"}`);
}
function askAccept() {
  const hash = rulesHash();
  if (!hash) { say(APP_STATE ? "no RULES.md in the folder yet" : "no RULES.md in the folder: write one, then press Enter"); waitingForYes = true; return; }
  if (accepted() === hash) { load(hash); return; }
  if (APP_STATE) { say("RULES.md waits for a yes on the rules page"); waitingForYes = true; state = null; return; }
  show(parseRules(fs.readFileSync(path.join(FOLDER, "RULES.md"), "utf8")));
  if (process.env.FALLBACK_AGENT_ACCEPT_RULES === "1") { accept(hash); say("rules accepted (FALLBACK_AGENT_ACCEPT_RULES)"); load(hash); return; }
  process.stdout.write("\nRun these rules on this Mac, with your key? Type yes and press Enter: ");
  waitingForYes = true; state = null;
}
// The app's watcher's state, for its door: on (accepted and watched), waiting (a RULES.md not accepted here), none.
let lastStatus = "";
function writeStatus() {
  if (!APP_STATE) return;
  const s = JSON.stringify({ state: state ? "on" : rulesHash() ? "waiting" : "none", rules: state ? state.parsed.rules.length : 0 });
  if (s === lastStatus) return;
  lastStatus = s;
  try { fs.writeFileSync(path.join(APP_STATE, "rules.tmp"), s); fs.renameSync(path.join(APP_STATE, "rules.tmp"), path.join(APP_STATE, "rules.json")); } catch {}
}
// The latest runs, newest first, from the folder's run log (.NAME/runs/DAY.md).
function latestRuns(n = 12) {
  let days = [];
  try { days = fs.readdirSync(RUNS).filter((f) => /^\d{4}-\d\d-\d\d\.md$/.test(f)).sort().reverse(); } catch {}
  const out = [];
  for (const f of days) {
    const lines = fs.readFileSync(path.join(RUNS, f), "utf8").split("\n").filter((l) => l.startsWith("- ")).reverse();
    for (const l of lines) { out.push({ day: f.slice(0, 10), line: l.slice(2) }); if (out.length >= n) return out; }
  }
  return out;
}
// The rules page's three commands (the door runs them), then exit.
if (command) {
  const hash = rulesHash();
  if (command === "--status") {
    const text = hash ? fs.readFileSync(path.join(FOLDER, "RULES.md"), "utf8") : "";
    const parsed = parseRules(text);
    let running = null;   // the app's watcher's own state, when the door asks
    if (APP_STATE) try { running = JSON.parse(fs.readFileSync(path.join(APP_STATE, "rules.json"), "utf8")).state; } catch {}
    process.stdout.write(JSON.stringify({ exists: !!hash, text, hash, accepted: !!hash && accepted() === hash, running,
      rules: parsed.rules.map((r) => ({ heading: r.heading, when: describe(r), task: r.task })), unreadable: parsed.unreadable,
      sites: parsed.sites, badSites: parsed.badSites, limit: parsed.limit, runs: latestRuns() }));
    process.exit(0);
  }
  if (command === "--accept") {
    if (!hash || hash !== commandArg) { console.log("RULES.md has changed since the page showed it: look at it again."); process.exit(1); }
    if (!parseRules(fs.readFileSync(path.join(FOLDER, "RULES.md"), "utf8")).rules.length) { console.log("There's no rule in RULES.md that can run."); process.exit(1); }
    accept(hash);
    process.exit(0);
  }
  if (command === "--pause") { accept(null); process.exit(0); }
  console.error(`fallback-agent-watch.js: unknown command ${command}`);
  process.exit(2);
}
process.stdin.setEncoding("utf8");
process.stdin.on("data", (d) => {
  if (!waitingForYes) return;
  const hash = rulesHash();
  if (hash && d.trim().toLowerCase() === "yes") { accept(hash); waitingForYes = false; say("rules accepted on this Mac"); load(hash); }
  else if (hash) { waitingForYes = false; askAccept(); }
});

async function tick() {
  // RULES.md changed, or this Mac's yes taken back (paused on the rules page): everything waits for a yes again. A yes
  // given on the rules page starts them.
  const hash = rulesHash(), yes = !!hash && accepted() === hash;
  if (state && !yes) {
    const why = hash !== state.hash ? "RULES.md changed: the rules wait for your yes" : "the rules are paused on this Mac";
    say(why); notify(why); state = null; askAccept();
  }
  if (!state && yes && !running) { waitingForYes = false; say("rules accepted on this Mac"); load(hash); }
  writeStatus();
  if (!state || waitingForYes) return;
  const now = Date.now();
  // Files: a new or changed file fires once it has stopped changing for QUIET_MS.
  for (const [dir, before] of state.seen) {
    const nowFiles = scan(dir);
    for (const [f, sig] of nowFiles) {
      if (before.get(f) === sig) continue;
      const p = state.pending.get(f);
      if (!p || p.sig !== sig) { state.pending.set(f, { sig, since: now, isNew: !before.has(f), dir }); continue; }
      if (now - p.since < QUIET_MS) continue;
      state.pending.delete(f);
      before.set(f, sig);
      for (const r of state.parsed.rules) {
        if (r.dir !== dir || (r.kind === "added" && !p.isNew)) continue;
        queue.push({ rule: r, trigger: f });
      }
    }
  }
  // Times.
  for (const [r, t] of state.next) {
    if (now < t) continue;
    queue.push({ rule: r, trigger: r.kind === "every" ? describe(r) : `${describe(r)} (${hhmm()})` });
    state.next.set(r, r.kind === "every" ? now + r.ms : nextAt(r));
  }
  if (running || !queue.length) return;
  // The day's limit, when RULES.md sets one.
  if (runsToday.day !== day()) runsToday = { day: day(), n: 0 };
  if (state.parsed.limit && runsToday.n >= state.parsed.limit) {
    if (queue.length) { say(`limit of ${state.parsed.limit} runs today reached: ${queue.length} waiting until tomorrow`); notify("Limit reached for today"); queue.length = 0; }
    return;
  }
  const job = queue.shift();
  const key = `${job.rule.heading}|${job.trigger}`;
  const times = (fired.get(key) || []).filter((t) => now - t < LOOP_MS);
  if (job.rule.dir && times.length >= LOOP_RUNS) {
    say(`paused: "${job.rule.heading}" fired ${LOOP_RUNS} times this hour on ${job.trigger} (a loop?)`);
    notify(`Paused a rule that keeps firing on ${job.trigger}`);
    return;
  }
  fired.set(key, [...times, now]);
  running = true;
  say(`${job.trigger}: ${job.rule.heading}`);
  const result = await runRule(job.rule, job.trigger, state.parsed.sites);
  if (result === "deferred") { queue.push(job); fired.set(key, times); }
  else runsToday.n++;
  // What the run itself changed in its own watched folder doesn't fire it again.
  if (job.rule.dir && state) state.seen.set(job.rule.dir, scan(job.rule.dir));   // (state: gone if paused meanwhile)
  running = false;
}

const marker = path.join(FOLDER, NAMES.AGENT_PART, "watching");
fs.mkdirSync(path.dirname(marker), { recursive: true });
fs.writeFileSync(marker, JSON.stringify({ who: `${os.userInfo().username}@${os.hostname().split(".")[0]}`, since: Math.floor(Date.now() / 1000) }) + "\n");
const stop = () => { try { fs.unlinkSync(marker); } catch {} process.exit(0); };
process.on("SIGINT", stop); process.on("SIGTERM", stop);
console.log(APP_STATE ? `${NAMES.AGENT_TITLE} is watching this folder while the app runs.` :
  `${NAMES.AGENT_TITLE} is watching this folder. Keep this window open; Ctrl-C stops it.`);
askAccept();
setInterval(() => { tick().catch((e) => say(`error: ${e.message}`)); }, SCAN_MS);
