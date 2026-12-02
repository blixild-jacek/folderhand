// Copyright (c) 2026 Jacek Garbuliński Blixild, blixild.com
// SPDX-License-Identifier: Apache-2.0
// The folder's own history, for Undo. People
// see only "Undo last task" (the app's bar, `zsh start undo`); the history behind it is kept by the launcher, the door
// and the 24/7 watcher, all outside the sandbox, in FOLDER/.NAME/history, which the sandbox keeps every program of the
// agent from writing (fallback-agent.sb: the folder's own part), so it travels with the folder. A git store (loose
// objects, one branch, main), written here in JavaScript because a Mac without the Command Line Tools has no git; where
// git is there, `git --git-dir=FOLDER/.NAME/history log --stat` reads it.
//
// A task is a snapshot before it and one after it. Undo takes the last task that changed files and isn't undone yet:
// the files it changed go back to how they were, if nobody has changed them again since; the files it made, and its
// versions of the ones it changed, move to "Removed by undo/DATE TIME" in the folder, visible, never deleted (the
// sandbox's promise: nothing is deleted). A folder the task made that is empty afterwards goes. Undo again: the task
// before. Not in the history: the folder's own part (.NAME), the kit's top files (start, the app, the guide), .git,
// node_modules, __pycache__, .pytest_cache, .DS_Store, caches (SKIP's cache names, and any folder marked by a
// CACHEDIR.TAG); files over KEEP_MAX are noted, not kept (Undo moves one the task made aside, but can't bring back an
// older copy).
//
// Used through fallback-agent-tools.js:
//   history snap FOLDER start          at a start: closes a task left open (a start that didn't end), then a snapshot
//   history snap FOLDER before [TITLE] a task begins (TITLE: its words, shown by Undo); nothing when one is open
//   history snap FOLDER after|close    it ended; nothing when none is open
//   history show FOLDER                what Undo would do, for a person; its last line is "task ID"; exit 1: nothing
//   history undo FOLDER ID             does it, after a fresh look (ID from show, or the bar's)

const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
const zlib = require("zlib");

const KEEP_MAX = 100 * 1024 * 1024;
const SKIP = new Set([".git", "node_modules", "__pycache__", ".pytest_cache", ".DS_Store",
  // caches: thousands of files a program makes again by itself, which Undo has no reason to bring back, and which made a
  // first start take many minutes in a folder holding a browser's profile (2 Dec 2026). A tool's own (.cache, Python's
  // checkers'), and the cache folders of a Chrome or Electron profile.
  ".cache", ".mypy_cache", ".ruff_cache", "Cache", "Code Cache", "GPUCache", "ShaderCache", "GrShaderCache",
  "DawnCache", "DawnGraphiteCache", "DawnWebGPUCache", "GraphiteDawnCache", "CacheStorage"]);
// A folder that says it is a cache by the standard tag (bford.info/cachedir: its first line is this), whatever its name.
const CACHEDIR_TAG = "Signature: 8a477f597d28d172789f06886806bc55";
const taggedCache = (dir) => { try { const fd = fs.openSync(path.join(dir, "CACHEDIR.TAG"), "r"), b = Buffer.alloc(43);
  try { return fs.readSync(fd, b, 0, 43, 0) === 43 && b.toString() === CACHEDIR_TAG; } finally { fs.closeSync(fd); } } catch { return false; } };
const ASIDE = "Removed by undo";
const DIR = "40000", LINK = "120000";

function need(name) {
  const v = process.env[name];
  if (!v) { console.error(`fallback-agent-history.js: ${name} isn't set (fallback-agent-env.zsh sets it)`); process.exit(2); }
  return v;
}
const words = (text, max) => {   // TEXT on one line, cut after a whole word near MAX characters
  const t = String(text).replace(/\s+/g, " ").trim();
  return t.length <= max ? t : t.slice(0, max).replace(/\s+\S*$/, "") + "…";
};
// The kit folder this agent came in (FOLDER/.NAME/agent, this file's folder: the folder holding the app, the start file and
// the guide, which sits inside the folder it helps with), or "" where there is none (the archive's own use). Not part of
// the person's work: out of Undo's snapshots here, out of the Files column and the searches in the door and the sandbox.
function kitFolder() {
  const part = path.dirname(__dirname);
  return path.basename(part) === need("AGENT_PART") ? path.dirname(part) : "";
}
const me = () => `${os.userInfo().username}@${os.hostname().split(".")[0]}`;
const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
function writeAtomic(file, text) {
  const tmp = `${file}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, text);
  fs.renameSync(tmp, file);
}

// ── the store: git's loose objects ──────────────────────────────────────────────────────────────────────────────────
function store(folder) {
  const dir = path.join(folder, need("AGENT_PART"), "history");
  if (!fs.existsSync(path.join(dir, "HEAD"))) {
    fs.mkdirSync(path.join(dir, "objects"), { recursive: true });
    fs.mkdirSync(path.join(dir, "refs", "heads"), { recursive: true });
    fs.writeFileSync(path.join(dir, "config"), "[core]\n\trepositoryformatversion = 0\n\tfilemode = true\n\tbare = true\n");
    fs.writeFileSync(path.join(dir, "description"), `${need("AGENT_TITLE")}'s history of this folder, for Undo. Leave it as it is.\n`);
    fs.writeFileSync(path.join(dir, "HEAD"), "ref: refs/heads/main\n");
  }
  return dir;
}
const objPath = (dir, sha) => path.join(dir, "objects", sha.slice(0, 2), sha.slice(2));
const has = (dir, sha) => fs.existsSync(objPath(dir, sha));
function put(dir, type, body) {
  const head = Buffer.from(`${type} ${body.length}\0`);
  const sha = crypto.createHash("sha1").update(head).update(body).digest("hex");
  const file = objPath(dir, sha);
  if (!fs.existsSync(file)) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const tmp = `${file}.tmp-${process.pid}`;
    fs.writeFileSync(tmp, zlib.deflateSync(Buffer.concat([head, body]), { level: 1 }), { mode: 0o444 });
    fs.renameSync(tmp, file);
  }
  return sha;
}
function get(dir, sha) {
  try {
    const raw = zlib.inflateSync(fs.readFileSync(objPath(dir, sha)));
    const nul = raw.indexOf(0);
    return { type: raw.subarray(0, nul).toString().split(" ")[0], body: raw.subarray(nul + 1) };
  } catch { return null; }
}
function treeBody(entries) {   // git's order: a folder's name compares as if it ended in "/"
  const key = (e) => Buffer.from(e.name + (e.mode === DIR ? "/" : ""));
  entries.sort((a, b) => Buffer.compare(key(a), key(b)));
  return Buffer.concat(entries.flatMap((e) => [Buffer.from(`${e.mode} ${e.name}\0`), Buffer.from(e.sha, "hex")]));
}
function readTree(dir, sha) {   // name -> { mode, sha }
  const out = new Map(), o = sha && get(dir, sha);
  if (!o || o.type !== "tree") return out;
  for (let b = o.body, i = 0; i < b.length;) {
    const sp = b.indexOf(32, i), nul = b.indexOf(0, sp);
    if (sp < 0 || nul < 0) break;
    const name = b.subarray(sp + 1, nul).toString();
    // The store sits in the folder, which travels: a name that could lead outside it (.., a slash) is never taken.
    if (name && name !== "." && name !== ".." && !/[\/\\]/.test(name))
      out.set(name, { mode: b.subarray(i, sp).toString(), sha: b.subarray(nul + 1, nul + 21).toString("hex") });
    i = nul + 21;
  }
  return out;
}
function inTree(dir, tree, rel) {   // the entry at REL in TREE, or null
  let entry = { mode: DIR, sha: tree };
  for (const name of rel.split("/")) {
    if (entry.mode !== DIR) return null;
    entry = readTree(dir, entry.sha).get(name);
    if (!entry) return null;
  }
  return entry;
}
const headSha = (dir) => { try { return fs.readFileSync(path.join(dir, "refs", "heads", "main"), "utf8").trim() || null; } catch { return null; } };
function info(dir, sha) {   // a commit: its tree, parent, time and our lines (Kind, Before, Undoes, By)
  const o = sha && get(dir, sha);
  if (!o || o.type !== "commit") return null;
  const text = o.body.toString(), c = { sha, kind: "", subject: "" };
  const [head, ...msg] = text.split("\n\n");
  for (const l of head.split("\n")) {
    if (l.startsWith("tree ")) c.tree = l.slice(5);
    else if (l.startsWith("parent ") && !c.parent) c.parent = l.slice(7);
    else if (l.startsWith("committer ")) c.time = Number(l.split(" ").slice(-2)[0]) * 1000;
  }
  const body = msg.join("\n\n");
  c.subject = body.split("\n")[0];
  for (const l of body.split("\n")) {
    const m = /^(Kind|Before|Undoes|By|Title): (.*)$/.exec(l);
    if (m) c[m[1].toLowerCase()] = m[2];
  }
  return c;
}
function commit(dir, tree, subject, lines) {
  const parent = headSha(dir), now = new Date(), off = -now.getTimezoneOffset();
  const tz = (off < 0 ? "-" : "+") + String(Math.floor(Math.abs(off) / 60)).padStart(2, "0") + String(Math.abs(off) % 60).padStart(2, "0");
  const who = `${need("AGENT_TITLE")} <${need("AGENT_NAME")}@localhost> ${Math.floor(now / 1000)} ${tz}`;
  const trailers = Object.entries(lines).filter(([, v]) => v).map(([k, v]) => `${k}: ${String(v).replace(/\s+/g, " ")}`);
  const sha = put(dir, "commit", Buffer.from([`tree ${tree}`, ...(parent ? [`parent ${parent}`] : []), `author ${who}`,
    `committer ${who}`, "", subject, "", ...trailers, ""].join("\n")));
  writeAtomic(path.join(dir, "refs", "heads", "main"), sha + "\n");
  return sha;
}

// One writer at a time (the door and a Terminal command could meet): a lock file with this Mac's name and the
// process; one whose process has gone, or from another Mac, is stale.
function locked(dir, fn) {
  const lock = path.join(dir, "lock"), mine = `${os.hostname()} ${process.pid}`;
  for (let i = 0; ; i++) {
    try { fs.writeFileSync(lock, mine, { flag: "wx" }); break; } catch (e) { if (e.code !== "EEXIST") throw e; }
    let held = ""; try { held = fs.readFileSync(lock, "utf8"); } catch {}
    const [host, pid] = held.split(" ");
    let alive = host === os.hostname() && Number(pid) > 0;
    if (alive) try { process.kill(Number(pid), 0); } catch (e) { alive = e.code === "EPERM"; }
    if (!alive || i > 600) { try { fs.unlinkSync(lock); } catch {} continue; }
    sleep(100);
  }
  try { return fn(); } finally { try { fs.unlinkSync(lock); } catch {} }
}

// ── snapshots ─────────────────────────────────────────────────────────────────────────────────────────────────────
// What a file is now ({ mode, sha }), its blob written when kept. Files are read again only when their size, times or
// inode changed (the stat cache), and not cached while still within 2 s of a write (it may change in the same tick).
// Over KEEP_MAX: a stand-in id from those, never read.
function walker(folder, dir) {
  const cacheFile = path.join(dir, "stat-cache.json");
  let cache = {};
  try { cache = JSON.parse(fs.readFileSync(cacheFile, "utf8")); } catch {}
  const fresh = {}, now = Date.now();
  let top = new Set();
  try { top = new Set(fs.readFileSync(path.join(folder, need("AGENT_PART"), "agent", "top-files"), "utf8").split("\n").filter(Boolean)); } catch {}
  let kit = "";   // the kit folder's name, when it sits directly in this folder
  try { const k = kitFolder(); if (k && fs.realpathSync(path.dirname(k)) === fs.realpathSync(folder)) kit = path.basename(k); } catch {}
  const skipped = (rel) => { const parts = rel.split("/"); return parts.some((n) => SKIP.has(n)) || parts[0] === need("AGENT_PART") || top.has(parts[0]) || (kit && parts[0] === kit); };
  function entry(rel, st) {
    const abs = path.join(folder, rel);
    if (st.isSymbolicLink()) return { mode: LINK, sha: put(dir, "blob", Buffer.from(fs.readlinkSync(abs))) };
    if (!st.isFile()) return null;
    const mode = st.mode & 0o111n ? "100755" : "100644", sig = `${st.size}:${st.mtimeNs}:${st.ctimeNs}:${st.ino}`;
    let sha = cache[rel]?.[0] === sig ? cache[rel][1] : null;
    if (!sha) sha = st.size > BigInt(KEEP_MAX) ? crypto.createHash("sha1").update(`large ${sig}`).digest("hex")
      : put(dir, "blob", fs.readFileSync(abs));
    if (now - Number(st.mtimeNs / 1000000n) > 2000) fresh[rel] = [sig, sha];
    return { mode, sha };
  }
  function current(rel) {   // a path as it is now: { mode, sha }, { mode: DIR } or null
    if (skipped(rel)) return null;
    try {
      const st = fs.lstatSync(path.join(folder, rel), { bigint: true });
      return st.isDirectory() ? { mode: DIR } : entry(rel, st);
    } catch { return null; }
  }
  // FALLBACK_AGENT_PROGRESS=FILE (the launcher's first look at a start): "DONE TOTAL files" written there as the files
  // are looked at, for the first-start page's bar; the total from a count of names first, which reads no file.
  const progressFile = process.env.FALLBACK_AGENT_PROGRESS;
  let looked = 0, total = 0, shown = 0;
  const count = (rel = "") => {
    let n = 0, items = [];
    try { items = fs.readdirSync(path.join(folder, rel), { withFileTypes: true }); } catch {}
    for (const d of items) {
      const r = rel ? `${rel}/${d.name}` : d.name;
      if (!skipped(r)) n += d.isDirectory() ? (taggedCache(path.join(folder, r)) ? 0 : count(r)) : 1;
    }
    return n;
  };
  const progress = (last) => {
    if (!progressFile || (!last && Date.now() - shown < 250)) return;
    shown = Date.now();
    try { writeAtomic(progressFile, `${Math.min(looked, total)} ${total} files\n`); } catch {}
  };
  function tree(rel = "") {   // the folder as a tree, written; null when empty
    if (!rel && progressFile) { total = count(); looked = 0; progress(true); }
    let names = [];
    try { names = fs.readdirSync(path.join(folder, rel)); } catch {}
    const entries = [];
    for (const name of names) {
      const r = rel ? `${rel}/${name}` : name;
      if (skipped(r)) continue;
      try {
        const st = fs.lstatSync(path.join(folder, r), { bigint: true });
        if (st.isDirectory() && taggedCache(path.join(folder, r))) continue;
        const e = st.isDirectory() ? (() => { const t = tree(r); return t && { mode: DIR, sha: t }; })() : entry(r, st);
        if (!st.isDirectory()) { looked++; progress(); }
        if (e) entries.push({ name, ...e });
      } catch {}   // gone meanwhile, or unreadable: not in this snapshot
    }
    if (!rel) progress(true);
    return entries.length ? put(dir, "tree", treeBody(entries)) : null;
  }
  // After a full pass the cache holds only what it saw (files gone since drop out); after a look at some paths, it adds them.
  const save = (full) => { try { writeAtomic(cacheFile, JSON.stringify(full ? fresh : { ...cache, ...fresh })); } catch {} };
  return { current, tree: () => tree() || put(dir, "tree", Buffer.alloc(0)), save };
}
const SUBJECT = { start: "Started", before: "Before a task", after: "After the task", "before-undo": "Before Undo", undo: "Undo" };
function snapLocked(folder, dir, kind, lines = {}) {
  const w = walker(folder, dir);
  const tree = w.tree();
  w.save(true);
  return commit(dir, tree, SUBJECT[kind] + (lines.Title ? `: ${lines.Title}` : ""), { Kind: kind, By: me(), ...lines });
}
const isOpen = (dir) => info(dir, headSha(dir))?.kind === "before";
// kind: start | before | after | close (= after). Returns the commit made, or null when there was nothing to do.
function snap(folder, kind, title = "") {
  const dir = store(folder);
  return locked(dir, () => {
    const open = isOpen(dir);
    if (kind === "close" || kind === "after") return open ? snapLocked(folder, dir, "after", { Before: headSha(dir) }) : null;
    if (kind === "before") return open ? null : snapLocked(folder, dir, "before", { Title: words(title, 100) });
    if (open) snapLocked(folder, dir, "after", { Before: headSha(dir) });
    return snapLocked(folder, dir, "start");
  });
}

// ── Undo ──────────────────────────────────────────────────────────────────────────────────────────────────────────
function diffTrees(dir, a, b, prefix = "", out = []) {   // [{ path, before, after }], files only
  if (a === b) return out;
  const A = readTree(dir, a), B = readTree(dir, b);
  for (const name of new Set([...A.keys(), ...B.keys()])) {
    const x = A.get(name), y = B.get(name), p = prefix + name;
    if (x && y && x.sha === y.sha && x.mode === y.mode) continue;
    const xd = x?.mode === DIR, yd = y?.mode === DIR;
    if (xd || yd) diffTrees(dir, xd ? x.sha : null, yd ? y.sha : null, p + "/", out);
    if ((x && !xd) || (y && !yd)) out.push({ path: p, before: x && !xd ? x : null, after: y && !yd ? y : null });
  }
  return out;
}
// The last task that changed files and isn't undone: { after, before, changes }.
function lastTask(dir) {
  const undone = new Set();
  for (let c = info(dir, headSha(dir)), n = 0; c && n < 5000; c = info(dir, c.parent), n++) {
    if (c.kind === "undo" && c.undoes) undone.add(c.undoes);
    if (c.kind !== "after" || undone.has(c.sha)) continue;
    const before = info(dir, c.before);
    if (!before) continue;
    const changes = diffTrees(dir, before.tree, c.tree);
    if (changes.length) return { after: c, before, changes };
  }
  return null;
}
const same = (x, y) => (!x && !y) || (!!x && !!y && x.mode === y.mode && x.sha === y.sha);
function planLocked(folder, dir, t = lastTask(dir)) {
  if (!t) return { none: "No task has changed a file in this folder yet, or every task that did is undone already." };
  const w = walker(folder, dir), p = { restore: [], aside: [], edited: [], lost: [] };
  for (const c of t.changes) {
    const now = w.current(c.path);
    if (!c.before) { if (now && now.mode !== DIR) p.aside.push(c.path); }   // made by the task: aside, whatever happened since
    else if (!same(now, c.after)) p.edited.push(c.path);                   // changed again since (or gone): left as it is
    else if (!has(dir, c.before.sha)) p.lost.push(c.path);                 // too large to have been kept
    else p.restore.push(c.path);
  }
  w.save(false);
  return { task: { id: t.after.sha, title: t.before.title || "", started: t.before.time, ended: t.after.time, by: t.before.by || "" }, ...p };
}
function plan(folder) {
  const dir = store(folder);
  return locked(dir, () => planLocked(folder, dir));
}
// A folder inside FOLDER at REL, made where missing; refused where any part of the way is a link or a file, so nothing
// Undo moves or writes can land outside the folder (the agent may leave links behind).
function realDir(folder, rel) {
  let at = folder;
  for (const name of rel.split("/").filter(Boolean)) {
    at = path.join(at, name);
    let st = null;
    try { st = fs.lstatSync(at); } catch {}
    if (!st) fs.mkdirSync(at);
    else if (!st.isDirectory()) throw new Error(`${path.relative(folder, at)} isn't a folder`);
  }
  return at;
}
function undo(folder, id) {
  const dir = store(folder);
  return locked(dir, () => {
    const t = lastTask(dir), p = planLocked(folder, dir, t);
    if (!p.task || p.task.id !== id) return { error: "The last task isn't the one shown any more. Look again." };
    const byPath = new Map(t.changes.map((c) => [c.path, c]));
    snapLocked(folder, dir, "before-undo");
    // "Removed by undo", or "Removed by undo 2" ... where something else (a link the agent left) has the name.
    let root = ASIDE;
    for (let n = 2; ; n++) {
      let st = null;
      try { st = fs.lstatSync(path.join(folder, root)); } catch {}
      if (!st || st.isDirectory()) break;
      root = `${ASIDE} ${n}`;
    }
    const d = new Date(), two = (n) => String(n).padStart(2, "0");
    const aside = `${root}/${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}.${two(d.getMinutes())}.${two(d.getSeconds())}`;
    const out = { restored: [], moved: [], failed: [], edited: p.edited, lost: p.lost, aside: "" };
    const moveAside = (rel) => {
      const to = path.join(realDir(folder, path.posix.dirname(`${aside}/${rel}`)), path.basename(rel));
      if (fs.existsSync(to)) throw new Error("already there");
      fs.renameSync(path.join(realDir(folder, path.posix.dirname(rel)), path.basename(rel)), to);
      out.moved.push(rel);
    };
    for (const rel of p.aside) try { moveAside(rel); } catch (e) { out.failed.push(`${rel}: ${e.message}`); }
    for (const rel of p.restore) try {
      const was = byPath.get(rel).before, body = get(dir, was.sha).body;
      const parent = realDir(folder, path.posix.dirname(rel)), abs = path.join(parent, path.basename(rel));
      let there = false;
      try { fs.lstatSync(abs); there = true; } catch {}
      if (there) moveAside(rel);   // the task's version, kept with the files it made
      if (was.mode === LINK) fs.symlinkSync(body.toString(), abs);
      else {
        const tmp = path.join(parent, `.${path.basename(rel)}.undo-${process.pid}`);
        fs.writeFileSync(tmp, body, { flag: "wx", mode: was.mode === "100755" ? 0o755 : 0o644 });
        fs.renameSync(tmp, abs);
      }
      out.restored.push(rel);
    } catch (e) { out.failed.push(`${rel}: ${e.message}`); }
    // Folders the task made that are empty now: they held only what went aside.
    for (const rel of p.aside) {
      for (let up = path.posix.dirname(rel); up !== "."; up = path.posix.dirname(up)) {
        if (inTree(dir, t.before.tree, up)) break;
        try { fs.rmdirSync(path.join(folder, up)); } catch { break; }
      }
    }
    if (out.moved.length) out.aside = aside;
    // Undone only when all of it went through: otherwise the task stays, and Undo again does the rest (what went back
    // already then counts as changed since, and is left as it is).
    snapLocked(folder, dir, out.failed.length ? "before-undo" : "undo", out.failed.length ? {} : { Undoes: id });
    return out;
  });
}

// ── for a person in a Terminal ──────────────────────────────────────────────────────────────────────────────────
const when = (ms) => new Date(ms).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
function list(head, files) {
  if (!files.length) return "";
  const shown = files.slice(0, 20).map((f) => `  ${f}`);
  if (files.length > 20) shown.push(`  ... and ${files.length - 20} more`);
  return `${head} (${files.length}):\n${shown.join("\n")}\n`;
}
function show(folder) {
  const p = plan(folder);
  if (p.none) { console.log(p.none); process.exit(1); }
  const t = p.task;
  process.stdout.write(`The last task: ${t.title ? `"${t.title}", ` : ""}${when(t.started)} to ${when(t.ended)}${t.by ? `, by ${t.by}` : ""}\n` +
    list("Back to how they were before it", p.restore) +
    list(`Made by it: moved to the folder "${ASIDE}"`, p.aside) +
    list("Changed again since: left as they are", p.edited) +
    list("Too large to have been kept: can't be brought back", p.lost) +
    (p.restore.length ? `The task's versions of the files that go back are moved to "${ASIDE}" too. Nothing is deleted.\n` : "") +
    `task ${t.id}\n`);
}
function undoCli(folder, id) {
  const r = undo(folder, id);
  if (r.error) { console.log(r.error); process.exit(1); }
  console.log(`✓ undone: ${r.restored.length} file(s) back as they were${r.aside ? `; ${r.moved.length} moved to "${r.aside}"` : ""}`);
  for (const f of r.failed) console.log(`  not done: ${f}`);
  if (r.failed.length) process.exit(1);
}

module.exports = { snap, plan, undo, show, undoCli, kitFolder };
