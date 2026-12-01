// Copyright (c) 2026 Jacek Garbuliński Blixild, blixild.com
// SPDX-License-Identifier: Apache-2.0
// The agent's only way out to the network (fallback-agent.sh starts it; the sandbox in fallback-agent.sb lets the
// agent's programs connect to nothing else). It runs on the Bun inside opencode itself (BUN_BE_BUN=1 opencode fallback-agent-net.js), so a Mac needs
// no Python for it. It listens on 127.0.0.1 and does three jobs.
//
// The model route (--route PREFIX URL KEYVAR): a request for http://127.0.0.1:PORT/PREFIXv1/... goes to URL/v1/...
// with "Authorization: Bearer" set here from this process's KEYVAR, so the key never enters the sandbox (opencode there
// has a placeholder, and the filter replaces whatever it sends). Each request and its answer go as one JSON line to
// --request-log DIR/requests-DAY.jsonl: the time, method, path, status, the request body (as JSON where it is JSON)
// and the answer (up to 5 MB, de-chunked), a record of all the agent sent and got that it can't read or change (DIR is
// outside the sandbox). Only /v1/ paths; nothing else on this route. An image in a request (opencode sends each one
// whole, as a data: address, and again at every step, for a model that reads images) is logged as its type,
// size and SHA-256, so the log can name the file it came from without growing by megabytes a step.
//
// Local models (--local PREFIX PORT, where the person turned them on):
// the same kind of route to a model server on this Mac, Ollama (11434) or LM Studio (1234): http://127.0.0.1:PORT,
// no key, logged the same way. Only /v1/ paths, as above: the model servers' own APIs (pulling or deleting models)
// stay out of reach, and the sandbox still keeps the agent from connecting to them, or to anything on this Mac, itself.
//
// Other AI providers (--provider ID): a route /ID/ to
// the service providers.json names, the person's key for it (FOLDERHAND_KEY_ID, in this process alone) put in the way
// that service takes it (a bearer token, x-api-key, x-goog-api-key) whatever the sandbox's placeholder was sent in, and
// only the paths the catalog lists passed: a model can be asked, the account's other calls (files, fine-tunes, keys)
// answer 403 path_not_allowed. Logged like a model request, with the provider's name.
// A server of the person's own (--provider own, providers.json's own entry): the address the person typed on this
// computer (fallback-agent-providers.js ownBase, a file outside the folder and the sandbox), reached as typed: their
// network, their tailnet, this computer or the internet, plain HTTP too. This is the one route to an address off the
// public internet, and only because the person named it outside the agent's reach; the proxy below still refuses such
// addresses whatever the answer. Its key is added when they gave one; only its chat and model-list paths pass.
//
// The service's web search (--web, where the person turned it on in the kit's settings): Blixild AI's /v1/search and /v1/fetch, each call billed to
// the key the route adds. Without --web the route refuses them, 403
// web_search_off, however the path is spelled (in any case, %-coded, with dot segments or doubled slashes: the gateway
// matches paths that way), so a person's no can't be spent around. With it, only those two paths as written; each
// body is read here and sent on as the one field it was checked for, and a page goes through as the search pool's do
// (below): an address a search in this run returned at once, any other decided like the proxy's hosts, 403
// page_not_allowed when refused. Logged like a model request.
//
// The search pool (--search-pool, a setup with its own engine keys only; not in the kit): GET /search-pool/search?q=QUERY, /search-pool/fetch?url=URL (either with &eu=1) and /search-pool/usage
// run the setup's own search_engines.py beside this file (not included), here, outside the sandbox, so the search keys (Keychain) and the count of the
// free allowances stay where the agent can't reach them. Every call goes to the request log like a model request. A
// search needs no question; a page is read by an engine's servers, so its address could carry data out: one a search
// in this run returned goes through as it is, any other is decided like the proxy's hosts below, for its host:port.
//
// The proxy, for everything else: HTTPS through CONNECT, plain HTTP through absolute-URI requests. Each host:port:
//   --allow HOST:PORT   always through, no question
//   --deny-quiet H:P    never, and without a dialog: hosts opencode tries by itself at a start (the npm registry)
//   anything else       a macOS dialog on the user's screen, titled with --title (the agent's name): Deny, Allow
//                       once, Allow this session. It runs here, outside the sandbox, which also refuses the agent
//                       Apple events and osascript, so the agent can't answer it. No answer in 2 minutes is a Deny; a
//                       Deny holds for that host for a minute. --no-ask: Deny without a dialog (the rules check)
// Never, whatever the answer: an address that isn't on the public internet (this Mac, the office network, the
// tailnet, link-local), so an Allow can't open a way to other machines on a private network or to a service on this Mac. The host name is looked
// up only after the decision (a lookup alone can carry data out), and the connection goes to the address that was
// checked. Every proxy decision is one line in --log.
//
//   BUN_BE_BUN=1 opencode fallback-agent-net.js --port-file F --log L [--route /blixild/ https://api.blixild.com
//     BLIXILD_API_KEY --request-log DIR] [--local /ollama/ 11434 ...] [--provider openai ...] [--web] [--search-pool] [--allow H:P ...]
//     [--deny-quiet H:P ...] [--no-ask] [--title "Fallback agent"]

const fs = require("fs");
const net = require("net");
const tls = require("tls");
const dns = require("dns").promises;
const path = require("path");
const { spawn } = require("child_process");
const prov = require("./fallback-agent-providers.js");
const sys = require("./fallback-agent-os.js");   // the system's own dialog and who asked: macOS or Windows

const HOST_RE = /^[A-Za-z0-9.-]{1,253}$|^\[[0-9A-Fa-f:.]+\]$/;
const HOP = new Set(["host", "authorization", "connection", "keep-alive", "proxy-authorization", "proxy-connection",
  "te", "trailer", "transfer-encoding", "upgrade", "content-length", "accept-encoding", "expect"]);
const LOGGED_ANSWER = 5 * 1024 * 1024;
// The dialog names the site first, then why, in the agent's own words, what it is running and the request it is working
// on, all taken from its latest exchange with Blixild AI (Policy.context). The agent's words are
// marked as its own: what a model says can be wrong or steered by what it read, so the site stays the first thing.
// Below the site, always, the program that asked, read from this Mac (asker()), not from the model: a connection
// opencode makes by itself has no conversation behind it (it fetched ripgrep at a first start, and the dialog showed
// the site alone), and the dialog then says the agent gave
// no reason.
const clean = (t, n) => String(t || "").replace(/"/g, "'").replace(/\\/g, "").replace(/\s+/g, " ").trim().slice(0, n);
const DIALOG = (title, target, why, by) => `${title} wants to connect to:

${target}

Asked by: ${clean(by, 200) || "(a program the filter couldn't name)"}
${why ? `The agent says: ${clean(why.said, 320) || "(nothing: it gave no reason)"}
It is running: ${clean(why.tool, 200) || "(no command)"}
Your request: ${clean(why.task, 220)}` : "The agent gave no reason: nothing it said in the last 15 minutes asks for this."}

Allow it only if this fits what you asked.`;

// The program at the other end of a connection to this filter (its client port), as this computer sees it
// (fallback-agent-os.js: lsof and ps on a Mac, the TCP table and the process list on Windows): opencode by its name (its
// own fetches, and its web fetch tool), anything else by its command line. "" if unknown.
async function asker(clientPort) {
  const cmd = await sys.asker(clientPort);
  if (!cmd) return "";
  return /(^|[\/\\])opencode(\.exe)?"?( |$)/i.test(cmd) ? "opencode, the program the agent runs in" : cmd;
}

function stamp(t = new Date()) {
  const p = (n) => String(n).padStart(2, "0");
  return `${t.getFullYear()}-${p(t.getMonth() + 1)}-${p(t.getDate())} ${p(t.getHours())}:${p(t.getMinutes())}:${p(t.getSeconds())}`;
}

// ── Addresses: Python's ipaddress.is_global, kept strict ─────────────────────────────────────────────────────────
function v4Global(ip) {
  const o = ip.split(".").map(Number);
  if (o.length !== 4 || o.some((x) => !Number.isInteger(x) || x < 0 || x > 255)) return false;
  const [a, b, c] = o;
  if (a === 0 || a === 10 || a === 127 || a >= 224) return false;                 // this net, private, loopback, multicast+
  if (a === 100 && b >= 64 && b <= 127) return false;                              // shared address space (CGNAT, tailnets)
  if (a === 169 && b === 254) return false;                                         // link-local
  if (a === 172 && b >= 16 && b <= 31) return false;                                // private
  if (a === 192 && b === 168) return false;                                         // private
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return false;                   // IETF, documentation
  if (a === 198 && (b === 18 || b === 19)) return false;                            // benchmarking
  if (a === 198 && b === 51 && c === 100) return false;                             // documentation
  if (a === 203 && b === 0 && c === 113) return false;                              // documentation
  return true;
}
function v6Words(ip) {
  let s = ip.split("%")[0].toLowerCase();
  const v4 = s.match(/(\d+\.\d+\.\d+\.\d+)$/);
  if (v4) {
    const o = v4[1].split(".").map(Number);
    s = s.slice(0, -v4[1].length) + ((o[0] << 8) | o[1]).toString(16) + ":" + ((o[2] << 8) | o[3]).toString(16);
  }
  const [head, tail] = s.split("::");
  const h = head ? head.split(":") : [], t = tail !== undefined && tail ? tail.split(":") : [];
  const fill = s.includes("::") ? 8 - h.length - t.length : 0;
  const words = [...h, ...Array(fill).fill("0"), ...t].map((w) => parseInt(w || "0", 16));
  return words.length === 8 && words.every((w) => w >= 0 && w <= 0xffff) ? words : null;
}
function v6Global(ip) {
  const w = v6Words(ip);
  if (!w) return false;
  if (w.slice(0, 5).every((x) => x === 0) && w[5] === 0xffff)                       // IPv4-mapped
    return v4Global(`${w[6] >> 8}.${w[6] & 255}.${w[7] >> 8}.${w[7] & 255}`);
  if ((w[0] & 0xe000) !== 0x2000) return false;                                     // only 2000::/3 is global unicast
  if (w[0] === 0x2001 && w[1] === 0x0db8) return false;                             // documentation
  if (w[0] === 0x2001 && w[1] < 0x0200) return false;                               // IETF protocol assignments
  if (w[0] === 0x2002) return false;                                                // 6to4 (can carry a private v4)
  return true;
}
function isIp(host) { return net.isIP(host.split("%")[0]) !== 0; }
// True for a public internet address, and for a name (checked again once looked up).
function publicHost(host) {
  const h = host.replace(/^\[|\]$/g, "");
  const kind = net.isIP(h.split("%")[0]);
  if (kind === 4) return v4Global(h);
  if (kind === 6) return v6Global(h);
  const l = h.toLowerCase();
  return l !== "localhost" && ![".local", ".localhost", ".internal", ".ts.net"].some((s) => l.endsWith(s));
}
async function resolvePublic(host, port) {
  const h = host.replace(/^\[|\]$/g, "");
  const found = isIp(h) ? [{ address: h }] : await dns.lookup(h, { all: true });
  const ips = found.map((a) => a.address);
  if (!ips.length || !ips.every(publicHost)) return null;
  return ips[0];
}

// ── The decisions ─────────────────────────────────────────────────────────────────────────────────────────────────
class Policy {
  constructor(allow, ask, log, quiet, title) {
    Object.assign(this, { allow: new Set(allow), ask, log, quiet: new Set(quiet), title });
    this.session = new Set();   // allowed for this run by the user
    this.denied = new Map();    // target -> time of the last Deny
    this.pending = new Map();   // target -> the dialog's promise, so one dialog serves every waiting connection
    this.shown = Promise.resolve();   // the dialogs, one after another

    this.context = null;        // the agent's latest words, tool call and the person's request (Route.forward)
  }
  note(target, verdict) {
    fs.appendFileSync(this.log, `${stamp()}  ${verdict.padEnd(18)} ${target}\n`);
  }
  why() {   // the context, when it is fresh enough to be about this connection (the tool runs after the answer)
    return this.context && Date.now() - this.context.at < 15 * 60_000 ? this.context : null;
  }
  noteWhy(target, by) {
    const w = this.why();
    fs.appendFileSync(this.log, `${" ".repeat(21)}why: ${w ? `${clean(w.said, 240)} | running: ${clean(w.tool, 160)} | request: ${clean(w.task, 160)}` : "(the agent gave no reason)"} | by: ${clean(by, 160) || "(unknown)"}\n`);
  }
  async decide(target, shown, clientPort) {   // clientPort: to name the program that asked (asker)
    if (this.allow.has(target)) return true;
    if (this.session.has(target)) { this.note(target, "allowed (session)"); return true; }
    if (this.quiet.has(target)) { this.note(target, "denied (quiet)"); return false; }
    const by = await asker(clientPort);
    if (!this.ask || Date.now() - (this.denied.get(target) ?? -1e12) < 60_000) { this.note(target, "denied"); this.noteWhy(target, by); return false; }
    // One dialog on the screen at a time, and no more than a few waiting: the agent can't bury the screen in them.
    if (!this.pending.has(target) && this.pending.size >= 3) { this.note(target, "denied (too many questions waiting)"); this.noteWhy(target, by); return false; }
    if (!this.pending.has(target)) {
      const shownNow = this.shown.then(() => this.dialog(shown || target, this.why(), by));
      this.shown = shownNow.catch(() => {});
      this.pending.set(target, shownNow);
    }
    let answer;
    try { answer = await this.pending.get(target); } finally { this.pending.delete(target); }
    if (answer === "Allow this session") this.session.add(target);
    if (answer !== "Allow once" && answer !== "Allow this session") this.denied.set(target, Date.now());
    this.note(target, answer ? answer.toLowerCase() : "denied (no answer)");
    this.noteWhy(target, by);
    return answer === "Allow once" || answer === "Allow this session";
  }
  dialog(target, why, by) {   // the system's own dialog, gone with no answer after 2 minutes
    return sys.ask({ title: `${this.title}: network`, text: DIALOG(this.title, clean(target, 400), why, by),
      buttons: ["Deny", "Allow once", "Allow this session"], default: "Deny", caution: true, seconds: 120 });
  }
}

// From one exchange with the model: the person's latest request (the last user message the agent sent) and, from the
// answer, the agent's words and the tool call it is about to run. Streamed answers come as "data: {...}" lines.
function textOf(content) {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) return content.filter((p) => p && p.type === "text").map((p) => p.text).join(" ");
  return "";
}
function contextOf(request, answer) {
  const msgs = (request && request.messages) || [];
  const users = msgs.filter((m) => m.role === "user").map((m) => textOf(m.content)).filter(Boolean);
  let said = "", calls = [];
  const take = (msg) => {
    if (!msg) return;
    if (msg.content) said += msg.content;
    for (const t of msg.tool_calls || []) {
      const i = t.index ?? calls.length;
      calls[i] = calls[i] || { name: "", args: "" };
      if (t.function && t.function.name) calls[i].name += t.function.name;
      if (t.function && t.function.arguments) calls[i].args += t.function.arguments;
    }
  };
  if (answer.startsWith("data:")) {
    for (const line of answer.split("\n")) {
      if (!line.startsWith("data: ") || line === "data: [DONE]") continue;
      try { take((JSON.parse(line.slice(6)).choices || [])[0]?.delta); } catch {}
    }
  } else {
    try { take((JSON.parse(answer).choices || [])[0]?.message); } catch {}
  }
  const call = calls.filter(Boolean).pop();
  let tool = "";
  if (call) {
    let a = {};
    try { a = JSON.parse(call.args); } catch {}
    tool = a.command || a.url || a.filePath || a.pattern || `${call.name} ${call.args}`;
    if (a.command || a.url) tool = `${call.name}: ${tool}`;
  }
  return { task: users.pop() || "", said: said.trim(), tool, at: Date.now() };
}

function shrinkImages(v) {
  if (typeof v === "string") {
    const m = v.match(/^data:([^;,]+);base64,/);
    if (!m || v.length < 1024) return v;
    const bytes = Buffer.from(v.slice(m[0].length), "base64");
    const sha = require("crypto").createHash("sha256").update(bytes).digest("hex");
    return `data:${m[1]} (${bytes.length} bytes, sha256 ${sha}, not logged)`;
  }
  if (Array.isArray(v)) return v.map(shrinkImages);
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, shrinkImages(x)]));
  return v;
}

function writeRequestLog(dir, entry) {
  fs.mkdirSync(dir, { recursive: true });
  const day = stamp().slice(0, 10);
  fs.appendFileSync(path.join(dir, `requests-${day}.jsonl`), JSON.stringify(entry) + "\n");
}

// ── One connection's bytes: read the head, the body, and pass the rest on ────────────────────────────────────────
const MAX_HELD = 256 * 1024 * 1024;   // a request with many images inside is still far below this
class Conn {
  constructor(sock) {
    this.sock = sock; this.buf = Buffer.alloc(0); this.waiters = []; this.ended = false;
    sock.on("data", (d) => {
      this.buf = Buffer.concat([this.buf, d]);
      // Nothing the agent sends is held here past MAX_HELD (a request's head and body, before they go on): more ends
      // the connection, so the sandbox can't fill this process's memory.
      if (this.buf.length > MAX_HELD) { this.buf = Buffer.alloc(0); sock.destroy(); }
      this.wake();
    });
    sock.on("end", () => { this.ended = true; this.wake(); });
    sock.on("error", () => { this.ended = true; this.wake(); });
    sock.on("close", () => { this.ended = true; this.wake(); });
  }
  wake() { const w = this.waiters; this.waiters = []; w.forEach((f) => f()); }
  more() { return new Promise((r) => this.waiters.push(r)); }
  async until(sep, ms) {
    const deadline = ms ? Date.now() + ms : Infinity;
    for (;;) {
      const i = this.buf.indexOf(sep);
      if (i >= 0) { const out = this.buf.subarray(0, i + sep.length); this.buf = this.buf.subarray(i + sep.length); return out; }
      if (this.ended || Date.now() > deadline) return null;
      await Promise.race([this.more(), new Promise((r) => setTimeout(r, Math.min(1000, Math.max(1, deadline - Date.now()))))]);
    }
  }
  async exactly(n) {
    while (this.buf.length < n && !this.ended) await this.more();
    if (this.buf.length < n) return null;
    const out = this.buf.subarray(0, n); this.buf = this.buf.subarray(n); return out;
  }
  async body(headers) {
    if ((headers["transfer-encoding"] || "").toLowerCase() === "chunked") {
      const parts = [];
      for (;;) {
        const line = await this.until(Buffer.from("\r\n"));
        if (line === null) return Buffer.concat(parts);
        const size = parseInt(line.toString("latin1").split(";")[0], 16);
        if (!size) { await this.until(Buffer.from("\r\n")); return Buffer.concat(parts); }
        parts.push(await this.exactly(size)); await this.exactly(2);
      }
    }
    const n = parseInt(headers["content-length"] || "0", 10) || 0;
    return n ? (await this.exactly(n)) || Buffer.alloc(0) : Buffer.alloc(0);
  }
  // Whatever is still buffered goes to `to`, then the rest of the stream.
  pipeTo(to) {
    if (this.buf.length) to.write(this.buf);
    this.buf = Buffer.alloc(0);
    this.sock.removeAllListeners("data");
    this.sock.on("data", (d) => to.write(d));
    this.sock.on("end", () => to.end());
    this.sock.on("error", () => to.destroy());
    this.sock.on("close", () => to.end());
  }
}

function refuse(sock, code, text) {
  const body = Buffer.from(text + "\n");
  try { sock.end(`HTTP/1.1 ${code} ${text.split(":")[0]}\r\nContent-Length: ${body.length}\r\nConnection: close\r\n\r\n` + body); } catch {}
}
function reply(sock, code, data) {
  const body = Buffer.from(JSON.stringify(data));
  try { sock.end(Buffer.concat([Buffer.from(`HTTP/1.1 ${code} ${code === 200 ? "OK" : "Refused"}\r\nContent-Type: application/json\r\nContent-Length: ${body.length}\r\nConnection: close\r\n\r\n`), body])); } catch {}
}
function dechunk(raw) {
  const out = []; let i = 0;
  try {
    for (;;) {
      const j = raw.indexOf("\r\n", i);
      if (j < 0) break;
      const size = parseInt(raw.subarray(i, j).toString("latin1").split(";")[0], 16);
      if (!(size >= 0)) break;
      if (size === 0) return Buffer.concat(out);
      out.push(raw.subarray(j + 2, j + 2 + size)); i = j + 2 + size + 2;
    }
  } catch {}
  return out.length ? Buffer.concat(out) : raw;
}
function connect(ip, port, opts) {
  return new Promise((resolve, reject) => {
    const s = opts ? tls.connect({ host: ip, port, servername: opts.servername }) : net.connect({ host: ip, port });
    const t = setTimeout(() => { s.destroy(); reject(new Error("timed out")); }, 30_000);
    s.once(opts ? "secureConnect" : "connect", () => { clearTimeout(t); resolve(s); });
    s.once("error", (e) => { clearTimeout(t); reject(e); });
  });
}

// ── Pages a search engine reads for the agent (the pool's fetch, the service's /v1/fetch) ───────────────────────────
// The engine's servers read the page, so its address could carry data out: one a search in this run returned goes
// through as it is, any other is decided like the proxy's hosts, for its host:port. null when it may go, else why
// (a "Forbidden" one is a 403).
const found = new Set();   // every address a search in this run returned, through the pool or the service
async function pageRefused(policy, url, clientPort) {
  let u;
  try { u = new URL(url); } catch { return "Bad Request (not an address)"; }
  const host = u.hostname.toLowerCase(), port = Number(u.port) || (u.protocol === "https:" ? 443 : 80);
  if (!["http:", "https:"].includes(u.protocol) || !host || !HOST_RE.test(host) || u.username || u.password)
    return "Bad Request (only http and https addresses of a host)";
  const target = `${host}:${port}`;
  if (!publicHost(host)) { policy.note(target, "refused (private)"); return `Forbidden: ${target} is not a public internet address`; }
  if (found.has(url)) { policy.note(target, "allowed (search result)"); return null; }
  if (!(await policy.decide(target, `${url.slice(0, 300)} (a page, read for it by a search engine)`, clientPort)))
    return `Forbidden: ${target} is not allowed for the agent (not an address a search returned)`;
  return null;
}

// The service's web routes on a model route's path (after its prefix, "/v1/..."): "search" or "fetch", and whether it
// is spelled exactly /v1/search or /v1/fetch; null for any other path. Decoded, in lower case, with dot segments and
// empty segments dropped, as the gateway's matching would see it (and its /v1/web/ paths too).
function webRoute(rel) {
  let p = rel.split("?")[0];
  for (let i = 0; i < 3; i++) {
    let d;
    try { d = decodeURIComponent(p); } catch { break; }
    if (d === p) break;
    p = d;
  }
  const parts = [];
  for (const s of p.toLowerCase().replace(/\\/g, "/").split("/")) {
    if (s === "..") parts.pop();
    else if (s && s !== ".") parts.push(s);
  }
  const m = parts.join("/").match(/^v1\/(?:web\/)?(search|fetch)(?:\/|$)/);
  return m ? { kind: m[1], exact: rel === `/v1/${m[1]}` } : null;
}
// A web request's one field, checked here and sent on alone: { body } to send, or { status, code, message } refused.
async function webRequest(kind, raw, policy, clientPort) {
  const field = kind === "search" ? "query" : "url";
  let data;
  try { data = JSON.parse(raw.toString("utf8")); } catch {}
  const value = data && typeof data === "object" && !Array.isArray(data) ? data[field] : undefined;
  if (typeof value !== "string" || !value.trim())
    return { status: 400, code: "bad_request", message: `The body takes one field, "${field}", a string.` };
  if (kind === "fetch") {
    const why = await pageRefused(policy, value, clientPort);
    if (why) return { status: why.startsWith("Forbidden") ? 403 : 400, code: why.startsWith("Forbidden") ? "page_not_allowed" : "bad_request", message: why };
  }
  return { body: Buffer.from(JSON.stringify({ [field]: value })) };
}

// ── The model route ───────────────────────────────────────────────────────────────────────────────────────────────
class Route {
  // provider: a catalog entry (providers.json) when this is another AI provider's route (--provider): its key goes in
  // as that provider wants it, and only the paths the catalog lists pass.
  constructor(prefix, url, keyvar, logDir, web, provider) {
    const u = new URL(url);
    Object.assign(this, { prefix, host: u.hostname, base: u.pathname.replace(/\/+$/, ""), port: Number(u.port) || (u.protocol === "http:" ? 80 : 443), logDir, web, provider });
    this.local = keyvar === null;   // a model server on this Mac (--local): plain HTTP to 127.0.0.1, no key
    if (this.local) return;
    this.own = !!(provider && provider.own);   // a server of the person's own: the address as typed, any address, http or https
    this.hostHeader = this.own ? u.host : u.hostname;
    this.tls = u.protocol === "https:";
    this.plain = !this.own && u.protocol === "http:";   // a stand-in for a provider on this Mac (--provider's test address), plain HTTP, still with the key
    this.key = process.env[keyvar] || "";
    if (!this.key && !(provider && provider.keyOptional)) { console.error(`fallback-agent-net: ${keyvar} is empty, so the model route would have no key`); process.exit(2); }
  }
  matches(p) { return p.startsWith(this.prefix + (this.provider ? "" : "v1/")); }
  async forward(conn, method, p, headerLines, policy) {
    const started = Date.now();
    const headers = {};
    for (const h of headerLines) { const i = h.indexOf(":"); headers[h.slice(0, i).trim().toLowerCase()] = h.slice(i + 1).trim(); }
    let body = await conn.body(headers);
    // /blixild/v1/x -> /v1/x; a provider's route is its address's host alone, the SDK's base URL carrying the rest of the path
    const upstreamPath = (this.provider ? "" : this.base) + p.slice(this.prefix.length - 1);
    const entry = { time: stamp(new Date(started)), method, path: upstreamPath, ...(this.local ? { local: this.prefix } : {}),
      ...(this.provider ? { provider: this.prefix.replace(/\//g, "") } : {}) };
    try { entry.request = body.length ? shrinkImages(JSON.parse(body.toString("utf8"))) : null; } catch { entry.request = body.toString("utf8"); }
    if (this.provider && body.length) {   // the agent's own tools only: a provider's server-side ones would reach any address
      let why;
      try { why = prov.bodyRefusal(JSON.parse(body.toString("utf8"))); } catch { why = "the request isn't JSON"; }
      if (why) {
        const message = `${this.provider.name} is used for the agent's own work only (${why}).`;
        Object.assign(entry, { status: 403, error: message });
        writeRequestLog(this.logDir, entry);
        return reply(conn.sock, 403, { error: { message, type: "invalid_request_error", code: "tool_not_allowed" } });
      }
    }
    if (this.provider && !prov.pathAllowed(this.provider, upstreamPath, this.own ? this.base : null)) {
      const message = `${this.provider.name}'s ${upstreamPath.split("?")[0]} isn't open to the agent: only its models can be used, not the account's other calls.`;
      Object.assign(entry, { status: 403, error: message });
      writeRequestLog(this.logDir, entry);
      return reply(conn.sock, 403, { error: { message, type: "invalid_request_error", code: "path_not_allowed" } });
    }
    const web = webRoute(p.slice(this.prefix.length - 1));
    if (web) {   // the service's web search: only where the person turned it on, only as written, a page as the pool's
      const r = !this.web ? { status: 403, code: "web_search_off", message: "Web search is off in this folder's settings." }
        : !web.exact ? { status: 400, code: "bad_request", message: `Only /v1/${web.kind} as written.` }
        : await webRequest(web.kind, body, policy, conn.sock.remotePort);
      if (!r.body) {
        Object.assign(entry, { status: r.status, error: r.message });
        writeRequestLog(this.logDir, entry);
        return reply(conn.sock, r.status, { error: { message: r.message, type: "invalid_request_error", code: r.code } });
      }
      body = r.body;
    }
    // Blixild AI's and the local routes: only /v1/ paths as written. A path with dot segments, doubled slashes or
    // %-coding would be read by the server as another one (/v1/../admin), with the key added here, so it is refused.
    const rel = p.slice(this.prefix.length - 1).split("?")[0];
    if (!this.provider && (prov.normalPath(rel) !== rel || !rel.startsWith("/v1/"))) {
      const message = `Only ${this.local ? "the model server's" : "the service's"} /v1/ paths as written.`;
      Object.assign(entry, { status: 403, error: message });
      writeRequestLog(this.logDir, entry);
      return reply(conn.sock, 403, { error: { message, type: "invalid_request_error", code: "path_not_allowed" } });
    }
    // The sandbox's placeholder key, in whatever header the SDK put it, never goes on; the real one goes in the way this
    // service takes it.
    const own = this.provider ? prov.authHeaders(this.provider, this.key) : { Authorization: `Bearer ${this.key}` };
    const kept = Object.entries(headers).filter(([n]) => !HOP.has(n) && !(this.provider && prov.authNames.includes(n))).map(([n, v]) => `${n}: ${v}`);
    const request = [`${method} ${upstreamPath} HTTP/1.1`, this.local || this.plain ? `Host: 127.0.0.1:${this.port}` : `Host: ${this.hostHeader}`,
      ...(this.local ? [] : Object.entries(own).map(([n, v]) => `${n}: ${v}`)), ...kept, `Content-Length: ${body.length}`, "Connection: close"].join("\r\n") + "\r\n\r\n";
    let up;
    try {
      if (this.local || this.plain) up = await connect("127.0.0.1", this.port);
      else if (this.own) {   // where the person said, private or public (looked up here, outside the sandbox)
        const h = this.host.replace(/^\[|\]$/g, "");
        const ip = isIp(h) ? h : (await dns.lookup(h)).address;
        up = await connect(ip, this.port, this.tls ? { servername: isIp(h) ? undefined : h } : undefined);
      } else {
        const ip = await resolvePublic(this.host, this.port);
        if (!ip) throw new Error(`${this.host} resolves to an address off the public internet`);
        up = await connect(ip, this.port, { servername: this.host });
      }
    } catch (e) {
      Object.assign(entry, { status: 502, error: String(e.message || e) });
      writeRequestLog(this.logDir, entry);
      return refuse(conn.sock, 502, `Bad Gateway: ${e.message || e}`);
    }
    up.write(Buffer.concat([Buffer.from(request, "latin1"), body]));
    const answer = []; let logged = 0, headDone = false, head = Buffer.alloc(0), status = null, chunked = false;
    await new Promise((resolve) => {
      up.on("data", (d) => {
        if (!headDone) {
          head = Buffer.concat([head, d]);
          const i = head.indexOf("\r\n\r\n");
          if (i < 0) return;
          headDone = true;
          const lines = head.subarray(0, i).toString("latin1").split("\r\n");
          status = parseInt((lines[0].split(" ")[1]) || "", 10) || null;
          chunked = lines.some((h) => h.toLowerCase().replace(/ /g, "") === "transfer-encoding:chunked");
          const out = lines.filter((h) => !/^(connection|keep-alive):/i.test(h));
          conn.sock.write(out.join("\r\n") + "\r\nConnection: close\r\n\r\n");
          d = head.subarray(i + 4);
        }
        if (!d.length) return;
        conn.sock.write(d);
        if (logged < LOGGED_ANSWER) { const part = d.subarray(0, LOGGED_ANSWER - logged); answer.push(part); logged += part.length; }
      });
      up.on("error", () => { entry.error = "the connection broke while answering"; resolve(); });
      up.on("close", resolve);
      conn.sock.on("close", () => up.destroy());
    });
    conn.sock.end();
    let raw = Buffer.concat(answer);
    if (chunked) raw = dechunk(raw);
    Object.assign(entry, { status, seconds: Math.round((Date.now() - started) / 10) / 100,
      answer: raw.toString("utf8"), answer_cut: logged >= LOGGED_ANSWER });
    writeRequestLog(this.logDir, entry);
    if (status === 200 && web && web.kind === "search") {   // its results' addresses: pages the agent may then read
      try { for (const x of JSON.parse(entry.answer).results || []) if (x && typeof x.url === "string") found.add(x.url); } catch {}
    }
    if (status === 200 && entry.request && typeof entry.request === "object" && entry.request.messages) {
      const c = contextOf(entry.request, entry.answer);
      if (c.tool || c.said) policy.context = c;
    }
  }
}

// ── The search pool (search_engines.py beside this file, run here with the keys and the count) ──────────────────
class Pool {
  constructor(logDir) { this.logDir = logDir; this.script = path.join(__dirname, "search_engines.py"); }
  run(args) {
    return new Promise((resolve, reject) => {
      const env = { ...process.env }; delete env.BLIXILD_SEARCH_POOL;   // here the pool calls the engines, never a filter
      const p = spawn("python3", ["-I", this.script, ...args, "--json"], { env, stdio: ["ignore", "pipe", "pipe"] });
      let out = "", err = "";
      p.stdout.on("data", (d) => (out += d)); p.stderr.on("data", (d) => (err += d));
      p.on("error", reject);
      p.on("close", (code) => { try { resolve(JSON.parse(out)); } catch { reject(new Error(`search_engines.py: ${(err || out).trim().slice(-200)}`)); } });
    });
  }
  async answer(policy, sock, method, uri) {
    const started = Date.now();
    const u = new URL(uri, "http://filter");
    const kind = u.pathname.slice(Pool.PREFIX.length);
    if (method !== "GET" || !["search", "fetch", "usage"].includes(kind)) return refuse(sock, 404, "Not Found");
    const eu = ["1", "true"].includes(u.searchParams.get("eu") || "");
    const what = u.searchParams.get(kind === "search" ? "q" : "url") || "";
    const entry = { time: stamp(new Date(started)), method, path: Pool.PREFIX + kind };
    if (kind === "usage") {
      try { return reply(sock, 200, { lines: await this.run(["usage"]) }); }
      catch (e) { return refuse(sock, 502, "Bad Gateway: the search pool failed"); }
    }
    entry.request = { [kind === "search" ? "q" : "url"]: what, eu };
    if (!what) return refuse(sock, 400, `Bad Request (${kind === "search" ? "q" : "url"} is empty)`);
    const why = kind === "fetch" ? await pageRefused(policy, what, sock.remotePort) : null;
    if (why) {
      Object.assign(entry, { status: why.startsWith("Forbidden") ? 403 : 400, error: why });
      writeRequestLog(this.logDir, entry);
      return refuse(sock, entry.status, why);
    }
    policy.note(`${kind} ${what.slice(0, 200)}`, "search pool");
    let r;
    try { r = await this.run([kind, what, ...(eu ? ["--eu"] : [])]); }
    catch (e) {
      Object.assign(entry, { status: 502, error: String(e.message || e) });
      writeRequestLog(this.logDir, entry);
      return refuse(sock, 502, "Bad Gateway: the search pool failed");
    }
    delete r.raw;
    let answer;
    if (kind === "search") { for (const x of r.results || []) if (x.url) found.add(x.url); answer = r.results || []; }
    else answer = { title: r.title || "", text: (r.text || "").slice(0, LOGGED_ANSWER) };
    Object.assign(entry, { status: r.status, engine: r.engine, tried: r.tried, seconds: Math.round((Date.now() - started) / 10) / 100, answer });
    writeRequestLog(this.logDir, entry);
    return reply(sock, 200, r);
  }
}
Pool.PREFIX = "/search-pool/";

// ── One connection ────────────────────────────────────────────────────────────────────────────────────────────────
async function handle(policy, routes, pool, port, sock) {
  sock.on("error", () => {});
  const conn = new Conn(sock);
  const head = await conn.until(Buffer.from("\r\n\r\n"), 30_000);
  if (!head) return sock.destroy();
  const text = head.toString("latin1");
  const nl = text.indexOf("\r\n");
  const parts = text.slice(0, nl).split(" ");
  if (parts.length !== 3) return refuse(sock, 400, "Bad Request");
  let [method, uri, version] = parts;
  const headerLines = text.slice(nl + 2).split("\r\n").filter(Boolean);
  // Only a request line and headers a strict server reads the way this reads them: a tab, a bare line feed or another
  // control character in them could make a server see another request than the one checked here, with the key added.
  if (!/^[A-Z]{3,10}$/.test(method) || !/^[\x21-\x7e]+$/.test(uri) || !/^HTTP\/1\.[01]$/.test(version) ||
      headerLines.some((h) => !/^[!#$%&'*+.^_`|~0-9A-Za-z-]+:[^\x00-\x08\x0a-\x1f\x7f]*$/.test(h))) return refuse(sock, 400, "Bad Request");
  const own = uri.match(new RegExp(`^http://(127\\.0\\.0\\.1|localhost):${port}(/.*)$`));
  if (own) uri = own[2];                       // a client that sent the model route through the proxy setting
  if (uri.startsWith("/")) {
    const route = routes.find((r) => r.matches(uri));
    if (route) {
      // here at the start; the request log has it at the end
      policy.note(`${method} ${uri}`, webRoute(uri.slice(route.prefix.length - 1)) ? "web request" : "model request");
      return route.forward(conn, method, uri, headerLines, policy);
    }
    if (pool && uri.startsWith(Pool.PREFIX)) return pool.answer(policy, sock, method, uri);
    return refuse(sock, 404, "Not Found");
  }
  let host, portS, first = Buffer.alloc(0);
  if (method === "CONNECT") {
    const i = uri.lastIndexOf(":"); host = uri.slice(0, i); portS = uri.slice(i + 1);
  } else {
    const m = uri.match(/^http:\/\/([^/:]+|\[[^\]]+\])(?::(\d+))?(\/.*)?$/);
    if (!m) return refuse(sock, 400, "Bad Request (only http:// URLs and CONNECT)");
    host = m[1]; portS = m[2] || "80";
    const kept = headerLines.filter((h) => !/^(proxy-|connection:)/i.test(h));
    first = Buffer.from([`${method} ${m[3] || "/"} ${version}`, ...kept, "Connection: close"].join("\r\n") + "\r\n\r\n", "latin1");
  }
  if (!HOST_RE.test(host) || !/^\d+$/.test(portS)) return refuse(sock, 400, "Bad Request");
  const target = `${host.toLowerCase()}:${portS}`;
  if (!publicHost(host)) { policy.note(target, "refused (private)"); return refuse(sock, 403, `Forbidden: ${target} is not a public internet address`); }
  if (!(await policy.decide(target, null, sock.remotePort))) return refuse(sock, 403, `Forbidden: ${target} is not allowed for the agent`);
  let up;
  try {
    const ip = await resolvePublic(host, Number(portS));
    if (!ip) { policy.note(target, "refused (private)"); return refuse(sock, 403, `Forbidden: ${target} resolves to an address off the public internet`); }
    up = await connect(ip, Number(portS));
  } catch (e) { return refuse(sock, 502, `Bad Gateway: ${e.message || e}`); }
  up.on("error", () => sock.destroy());
  if (method === "CONNECT") sock.write("HTTP/1.1 200 Connection established\r\n\r\n");
  else up.write(first);
  up.on("data", (d) => sock.write(d));
  up.on("end", () => sock.end());
  up.on("close", () => sock.end());
  conn.pipeTo(up);
}

// ── Start ─────────────────────────────────────────────────────────────────────────────────────────────────────────
function args(argv) {
  const a = { allow: [], denyQuiet: [], ask: true, title: "Fallback agent", searchPool: false, web: false, routes: [] };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i];
    if (k === "--port-file") a.portFile = argv[++i];
    else if (k === "--log") a.log = argv[++i];
    else if (k === "--allow") a.allow.push(argv[++i].toLowerCase());
    else if (k === "--deny-quiet") a.denyQuiet.push(argv[++i].toLowerCase());
    else if (k === "--no-ask") a.ask = false;
    else if (k === "--title") a.title = argv[++i];
    else if (k === "--route") { a.routes.push(argv.slice(i + 1, i + 4)); i += 3; }
    else if (k === "--local") {
      const [prefix, p] = argv.slice(i + 1, i + 3); i += 2;
      if (!/^\/[a-z]+\/$/.test(prefix || "") || !/^\d{1,5}$/.test(p || "")) { console.error("fallback-agent-net: --local /NAME/ PORT"); process.exit(2); }
      a.routes.push([prefix, `http://127.0.0.1:${p}`, null]);
    }
    else if (k === "--provider") {   // --provider ID: another AI provider's route /ID/, from providers.json
      const id = argv[++i], p = prov.providers[id];
      if (!p) { console.error(`fallback-agent-net: no provider ${id} in providers.json`); process.exit(2); }
      if (!prov.baseOf(id)) { console.error(`fallback-agent-net: no address kept for ${p.name} on this computer (AGENT_HOME/own-server)`); process.exit(2); }
      a.routes.push([`/${id}/`, prov.baseOf(id), prov.keyVar(id), p]);
    }
    else if (k === "--request-log") a.requestLog = argv[++i];
    else if (k === "--search-pool") a.searchPool = true;
    else if (k === "--web") a.web = true;
    else { console.error(`fallback-agent-net: unknown option ${k}`); process.exit(2); }
  }
  if (!a.portFile || !a.log) { console.error("fallback-agent-net: --port-file and --log are needed"); process.exit(2); }
  if ((a.routes.length || a.searchPool) && !a.requestLog) { console.error("fallback-agent-net: --route, --local and --search-pool need --request-log"); process.exit(2); }
  return a;
}

const a = args(process.argv.slice(2));
const policy = new Policy(a.allow, a.ask, a.log, a.denyQuiet, a.title);
const routes = a.routes.map(([prefix, url, keyvar, provider]) => new Route(prefix, url, keyvar, a.requestLog, a.web, provider));
const pool = a.searchPool ? new Pool(a.requestLog) : null;
const server = net.createServer((sock) => handle(policy, routes, pool, server.address().port, sock).catch(() => sock.destroy()));
server.on("error", (e) => { console.error(`fallback-agent-net: ${e.message}`); process.exit(2); });
server.listen(0, "127.0.0.1", () => {
  const tmp = a.portFile + ".tmp";
  fs.writeFileSync(tmp, `${server.address().port}\n`);
  fs.renameSync(tmp, a.portFile);
});
process.on("SIGTERM", () => process.exit(0));
process.on("SIGINT", () => process.exit(0));
