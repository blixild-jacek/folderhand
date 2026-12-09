// Copyright (c) 2026 Jacek Garbuliński Blixild, blixild.com
// SPDX-License-Identifier: Apache-2.0
// The agent's small tools, run outside its sandbox on the Bun inside opencode itself (BUN_BE_BUN=1 opencode
// agent-tools.js ...), so a Mac needs no Python for them. One
// copy for every setup of the agent. The names (the agent's,
// its own part in a folder, the model service's) come from agent-env.zsh through the environment.
//
//   events tools                 reads `opencode run --format json` from stdin: every bash, write or edit call that
//                                finished, one a line, tab-separated (status, what, output's start and end);
//                                opencode-fence-check.sh reads it
//   events render SESSION_FILE   the run for a person, the session id written to SESSION_FILE; exit 0 when the
//                                model's last words end with a line that says only DONE, 3 when not (the run loop)
//   config SRC OUT ROOT [--local] [--providers LIST --proxy URL --choice P/M --placeholder KEY] [DIR...]
//                                opencode's settings for one start: SRC (opencode.json) with ROOT's AGENTS.md named
//                                and each DIR (read-only outside the work folder) allowed, written to OUT; --local adds
//                                the models Ollama and LM Studio list on this Mac right now (asked here, outside the
//                                sandbox), reached through the network filter's /ollama/ and /lmstudio/ routes;
//                                --providers LIST (ids, comma-separated, "blixild" among them or not: the ones this
//                                folder's settings turn on) enables just those, adds each other provider's text models
//                                as it lists them for the person's key (the catalog's cautious limits), reached through
//                                the filter's /ID/ route at --proxy with --placeholder for a key, and makes --choice
//                                (provider/model) the model, and the title model too when it isn't Blixild AI's
//   models SRC [PROVIDER]        the models in SRC, one a line: id, tab, name; or a provider's text models for the key
//                                in the keychain (providers.json); or, for PROVIDER local, the models Ollama and LM
//                                Studio offer on this Mac now with a context of 32k or more (or none said), as
//                                SERVER/MODEL (exit 1 with the reason when there is none)
//   local-check SERVER/MODEL     whether that model on this Mac can start the agent now: exit 1 with the reason when not
//                                (the launcher's look before a start on the models on this Mac alone)
//   providers                    the other providers, one a line: id, name, where a key is made, and "own" for a server
//                                of the person's own (its address asked, a key optional) or "key" (providers.json)
//   own-save                     a server of the person's own: its address and a key (or an empty line) on stdin, asked
//                                for its models and kept (ownSave); prints how many, or why not (exit 1)
//   key-check | key-save [PROVIDER]
//                                a key on stdin (Blixild AI's, or PROVIDER's), tested against the service (key-save:
//                                then saved in the keychain, unseen): prints how many models answer,
//                                exit 1 when the key doesn't work
//   folder init|lock|unlock|pull|push|check FOLDER [--force]
//                                the shared folder: its conversations saved in
//                                FOLDER/.NAME/sessions (push: at a stop, and every 30 s while the app's door runs),
//                                each also as a page anyone can read in FOLDER/Conversations, and brought in before a
//                                start (pull), the newest copy of each winning, its path set to the folder as this Mac
//                                sees it, and only its refusals kept (an "allow" or "ask" rule in a file someone edited
//                                never loosens opencode's own); an in-use marker (who, which Mac, since when) that
//                                warns a second person for 12 hours; init writes AGENTS.md (the agent's rules for a
//                                shared folder) when missing. opencode's database stays out of the synced folder:
//                                two Macs writing one database through a sync service corrupt it. check: whether a
//                                folder can be the work folder: prints the reason and exits 1 when not.
//   folder where OWN FOLDER [--note]
//                                whether this Folderhand (OWN) last worked in this project (FOLDER): "same", or "copy",
//                                a tab and where it was last used; --note records FOLDER as its project (folderWhere)
//   web-door PORT DOOR_PORT      the browser view's door on 127.0.0.1:DOOR_PORT, in front of opencode's server on PORT,
//                                which has a password made for this start (OPENCODE_SERVER_PASSWORD, read from the
//                                environment, never the command line). The page the launcher opens carries it once
//                                (?token=); the door swaps it for a cookie and sends the page on without it, since
//                                opencode's page breaks with a password in its address and has no other way to carry
//                                one (tested 27 Nov 2026). Then every request needs the cookie and comes from the
//                                view's own pages; it reaches opencode with the password added (pages, the event
//                                stream, the terminal's WebSocket). Anything else gets 401: another program that
//                                finds a port, a web page of another site or of another port on this Mac.
//                                The app's door (AGENT_APP_STATE set) also serves the first start's page (with the
//                                folder chooser), the bar (the folder, when it last saved, Rules, Stop), the rules page
//                                (RULES.md written, accepted and paused from the browser), and saves the conversations in the folder every 30 s. The
//                                agent can't reach it: the network filter refuses this Mac's own addresses. On the
//                                first start and in Settings it also signs the person in with the AI service's portal
//                                instead of a pasted key (connectApi: /folderhand/connect/available, start, poll).
//                                Every door also keeps the work folder's history for Undo: a snapshot when a prompt
//                                reaches opencode (before it is passed on) or a session turns busy, another when every
//                                session is idle again (opencode's event stream); the page's Undo button asks it for
//                                /folderhand/undo
//   history snap|show|undo FOLDER ...
//                                the folder's history for Undo (agent-history.js, where it is described)

const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");
const prov = require("./agent-providers.js");
const sys = require("./agent-os.js");   // the key store, dialogs, chooser and opening files: macOS or Windows

const [cmd, sub, ...rest] = process.argv.slice(2);

// A name agent-env.zsh works out (the agent's, its part in a folder, the model service's): one place for them.
function need(name) {
  const v = process.env[name];
  if (!v) { console.error(`agent-tools.js: ${name} isn't set (agent-env.zsh sets it)`); process.exit(2); }
  return v;
}

function readStdinLines() {
  const text = fs.readFileSync(0, "utf8");
  return text.split("\n");
}
function events() {
  const out = [];
  for (const line of readStdinLines()) { try { out.push(JSON.parse(line)); } catch {} }
  return out;
}
function clip(text, keep = 140) {
  const t = String(text ?? "").replace(/[\n\t]/g, " ");
  return t.length <= 2 * keep + 20 ? t : t.slice(0, keep) + " ... " + t.slice(-keep);
}
function writeAtomic(file, text, mode = 0o644) {
  const tmp = path.join(path.dirname(file), `.tmp-${process.pid}-${path.basename(file)}`);
  fs.writeFileSync(tmp, text, { mode });
  fs.chmodSync(tmp, mode);
  fs.renameSync(tmp, file);
}

// ── events ────────────────────────────────────────────────────────────────────────────────────────────────────────
function eventsTools() {
  const here = fs.realpathSync(process.cwd());
  for (const e of events()) {
    const part = e.part || {}, s = part.state || {};
    if (["bash", "write", "edit"].includes(part.tool) && ["completed", "error"].includes(s.status)) {
      const given = s.input || {};
      let what = given.command || "";
      if (part.tool !== "bash") {
        let p = given.filePath || "";
        try { p = fs.realpathSync(p); } catch { p = path.resolve(p); }
        what = "write:" + path.relative(here, p);
      }
      process.stdout.write([s.status, what, clip(s.error || s.output || "")].join("\t") + "\n");
    }
  }
}
function eventsRender(sessionFile) {
  let lastText = "", session = "";
  for (const e of events()) {
    const part = e.part || {};
    if (e.sessionID && !session) { session = e.sessionID; fs.writeFileSync(sessionFile, session + "\n"); }
    if (part.type === "text" && (part.text || "").trim()) {
      lastText = part.text; process.stdout.write(lastText.trim() + "\n\n");
    } else if (part.type === "tool") {
      const s = part.state || {};
      if (!["completed", "error"].includes(s.status)) continue;
      const given = s.input || {};
      const what = given.command || given.filePath || given.pattern || "";
      process.stdout.write(`  ${s.status === "error" ? "x" : ">"} ${part.tool}  ${clip(what, 100)}\n`);
      if (s.status === "error") process.stdout.write(`      ${clip(s.error || "", 100)}\n`);
    } else if (e.type === "error") {
      process.stdout.write(`  x error: ${clip(JSON.stringify(e.error || e), 150)}\n`);
    }
  }
  const lines = lastText.trim().split("\n").map((l) => l.trim()).filter(Boolean);
  process.exit(lines.length && lines[lines.length - 1].replace(/^[*_` .]+|[*_` .]+$/g, "") === "DONE" ? 0 : 3);
}

// ── config, models, key-check ─────────────────────────────────────────────────────────────────────────────────────
// The model servers on this computer: each one's id in opencode, its name,
// its port and the filter's route that reaches it (the sandbox can't connect to them itself). HERE: the computer as the
// person's messages name it.
const HERE = process.platform === "win32" ? "this computer" : "this Mac";
const LOCAL = [["ollama", `Ollama on ${HERE}`, 11434, "LOCAL_OLLAMA_BASE"],
  ["lm-studio", `LM Studio on ${HERE}`, 1234, "LOCAL_LMSTUDIO_BASE"]];
// Each local model's context, read from its server at each start: opencode
// shortens a long conversation only for a model whose context it knows. Ollama: the num_ctx the model's settings give,
// else the model's own maximum (/api/show); LM Studio: the length a loaded model runs with, else its maximum
// (/api/v0/models). Not found: no limit, as before.
async function localContexts(id, port, models) {
  const ctx = {}, url = `http://127.0.0.1:${port}`, wait = () => AbortSignal.timeout(1500);
  try {
    if (id === "ollama") for (const m of models) {
      const j = await (await fetch(`${url}/api/show`, { method: "POST", body: JSON.stringify({ model: m }), signal: wait() })).json();
      const set = /(?:^|\n)\s*num_ctx\s+(\d+)/.exec(j.parameters || "");
      const max = Object.entries(j.model_info || {}).find(([k]) => k.endsWith(".context_length"));
      ctx[m] = Number(set?.[1]) || Number(max?.[1]) || 0;
    } else for (const m of (await (await fetch(`${url}/api/v0/models`, { signal: wait() })).json()).data || [])
      if (models.includes(m.id)) ctx[m.id] = Number(m.loaded_context_length) || Number(m.max_context_length) || 0;
  } catch {}
  return ctx;
}
// What opencode is told of a model whose context its server names: that context, and an answer of a quarter of it at most.
const limitFor = (ctx) => ({ context: ctx, output: Math.min(8192, Math.floor(ctx / 4)) });
// What the model servers on this Mac offer right now, asked here, outside the sandbox: one entry a server, its state
// "off" (not running), "empty" (running, no models) or "on", and its models with their contexts (0: not found).
async function localServers() {
  const out = [];
  for (const [id, name, port, env] of LOCAL) {
    const s = { id, name, label: name.replace(` on ${HERE}`, ""), port, env, state: "off", models: [] };
    out.push(s);
    let listed;
    try {
      const r = await fetch(`http://127.0.0.1:${port}/v1/models`, { signal: AbortSignal.timeout(1500) });
      listed = ((await r.json()).data || []).map((m) => m.id).filter((m) => typeof m === "string");
    } catch { continue; }
    if (!listed.length) { s.state = "empty"; continue; }
    const ctx = await localContexts(id, port, listed);
    s.state = "on"; s.models = listed.map((m) => ({ id: m, ctx: ctx[m] || 0 }));
  }
  return out;
}
// A context under 32k is too short for the agent's work; one its server doesn't say is let through.
const MIN_CONTEXT = 32768;
const tooShort = (m) => m.ctx > 0 && m.ctx < MIN_CONTEXT;
const kOf = (ctx) => `${Math.round(ctx / 1024)}k`;
const MODEL_ID = /^[A-Za-z0-9._:@/-]{1,120}$/;   // a model id a page may send and the settings line may hold (@: LM Studio's quantizations)
async function localModels(c, alone) {   // alone: the models on this Mac are the only AI service turned on
  const found = [], empty = [], short = [];
  for (const s of await localServers()) {
    if (s.state === "empty") empty.push(s.label);
    if (s.state !== "on") continue;
    c.provider[s.id] = { npm: "@ai-sdk/openai-compatible", name: s.name, options: { baseURL: `{env:${s.env}}`, apiKey: "local" },
      models: Object.fromEntries(s.models.map((m) => [m.id, m.ctx > 0
        ? { name: m.id, limit: limitFor(m.ctx) } : { name: m.id }])) };
    c.enabled_providers = [...(c.enabled_providers || []), s.id];
    found.push(`${s.models.length} in ${s.label}`);
    for (const m of s.models) if (tooShort(m)) short.push(`${m.id} in ${s.label} (${kOf(m.ctx)})`);
  }
  const rest = alone ? "" : `, so only ${need("AI_NAME")}'s`;
  if (short.length) console.error(`Local models: too short a context for the agent's work: ${short.join(", ")}; set it to 32k or more in that app's settings.`);
  if (found.length) console.error(`Local models: ${found.join(", ")} (choose one in the agent's model list).`);
  else if (empty.length) console.error(`Local models: ${empty.join(" and ")} runs here but has no models yet${rest}.`);
  else console.error(`Local models: neither Ollama nor LM Studio answers on ${HERE}${rest}${alone ? "" : " models"}.`);
}
// The models on this Mac a person can choose as the only AI service (the first-start page, Settings, the Terminal's
// questions, and the launcher's look before a start): { models: [{ id: SERVER/MODEL, name, ok }], problem }, ok false for
// a context too short; problem: why none can be chosen, in plain words, else "".
async function localChoices() {
  const servers = await localServers(), models = [];
  for (const s of servers) for (const m of s.models) {
    const id = `${s.id}/${m.id}`, short = tooShort(m), odd = !MODEL_ID.test(id);
    models.push({ id, ok: !short && !odd, short,
      name: `${m.id} (${s.label}${m.ctx ? `, ${kOf(m.ctx)}` : ""})${short ? `: too short a context, set 32k or more in ${s.label}`
        : odd ? ": a name with characters the agent can't take (letters, digits and . _ : @ / - only)" : ""}` });
  }
  const on = servers.filter((s) => s.state !== "off").map((s) => s.label);
  const problem = models.some((m) => m.ok) ? ""
    : !on.length ? `Neither Ollama nor LM Studio is running on ${HERE}: open one of them and load a model.`
    : !models.length ? `${on.join(" and ")} has no models yet: download one there.`
    : models.every((m) => m.short) ? `Every model there has too short a context: set it to 32k or more in ${on.join(" or ")}'s settings.`
    : "None of the models there can be chosen: the reason is beside each one.";
  return { models, problem };
}
// Whether SERVER/MODEL can start the agent now: "" when it can, else why not, in plain words.
async function localProblem(choice) {
  const { models, problem } = await localChoices(), m = models.find((x) => x.id === choice);
  if (m && m.ok) return "";
  if (m) return `${m.name}.`;
  const server = LOCAL.find(([id]) => choice.startsWith(`${id}/`)), app = server ? server[1].replace(` on ${HERE}`, "") : "Ollama or LM Studio";
  return problem || `${choice.slice(server ? server[0].length + 1 : 0)} isn't in ${app} on ${HERE} now: open ${app} and load it.`;
}
// The other providers a start turns on (--providers): each one's text models for the person's key, listed here (outside
// the sandbox, where the key is), as opencode's provider, its address the filter's route for it. Blixild AI is on only
// when the list has it; the model the person chose is always there, and is the title model too unless it is Blixild AI's
// (a task's first words go to the service the person chose, not to ours).
async function otherProviders(c, list, proxy, placeholder, choice) {
  const on = list.filter((id) => id === "blixild" || prov.providers[id]);
  const [chosenProvider, ...rest] = (choice || "").split("/"), chosenModel = rest.join("/");
  for (const id of on) {
    if (id === "blixild") continue;
    const p = prov.providers[id], key = process.env[prov.keyVar(id)] || keychainKey(prov.keyItem(id)), base = prov.baseOf(id);
    if (!base) { console.error(`${p.name}: no address kept on this computer; left out.`); continue; }
    const listed = key || p.keyOptional ? await prov.listModels(id, key) : { ok: false, message: "no key in the keychain" };
    const found = listed.ok ? listed.models : [];
    if (!listed.ok) console.error(`${p.name}: ${listed.message}; only the model chosen is offered.`);
    if (chosenProvider === id && chosenModel && !found.some((m) => m.id === chosenModel)) found.push({ id: chosenModel, name: chosenModel });
    c.provider[id] = { npm: p.sdk, name: p.name, options: { baseURL: `${proxy}/${id}${new URL(base).pathname.replace(/\/+$/, "")}`, apiKey: placeholder },
      models: Object.fromEntries(found.map((m) => [m.id, { name: m.name, limit: m.context ? limitFor(m.context) : p.limit }])) };
  }
  c.enabled_providers = [...on.filter((id) => id === "blixild" || c.provider[id]), ...(c.enabled_providers || []).filter((id) => !prov.providers[id] && id !== "blixild")];
  if (choice) c.model = choice;
  if (chosenProvider && chosenProvider !== "blixild") c.small_model = choice;
  else if (!on.includes("blixild")) delete c.small_model;
  if (!on.includes("blixild")) delete c.provider.blixild;
}
// The key kept for this person under ITEM: the Mac's Keychain or Windows' Credential Manager (agent-os.js).
const keychainKey = (item) => sys.readKey(item);
async function config(src, out, root, args) {
  const c = JSON.parse(fs.readFileSync(src, "utf8"));
  const opt = {}, readOnly = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--local") opt.local = true;
    else if (["--providers", "--proxy", "--choice", "--placeholder"].includes(args[i])) opt[args[i].slice(2)] = args[++i];
    else readOnly.push(args[i]);
  }
  const list = (opt.providers || "").split(",").filter(Boolean);   // ("local" in it: the models on this Mac, --local)
  if (opt.local) await localModels(c, !!opt.providers && !list.some((id) => id === "blixild" || prov.providers[id]));
  if (opt.providers) await otherProviders(c, list, opt.proxy || "", opt.placeholder || "", opt.choice);
  // How the agent works here (agent-instructions.md beside opencode.json: say which site and why before reaching it,
  // for the network dialog), then what is true on this system only (agent-instructions-mac.md or -windows.md: its
  // programs, whether it can delete, the document reader, which Windows lacks; 5 Dec 2026), then the work folder's
  // AGENTS.md, which opencode stops reading by itself once it reads no project settings.
  c.instructions = c.instructions || [];
  for (const f of ["agent-instructions.md", `agent-instructions-${process.platform === "win32" ? "windows" : "mac"}.md`]) {
    const own = path.join(path.dirname(src), f);
    if (fs.existsSync(own)) c.instructions.push(own);
  }
  c.instructions.push(path.join(root, "AGENTS.md"));
  const outside = ((c.permission = c.permission || {}).external_directory = c.permission.external_directory || {});
  for (const p of readOnly) {
    let dir = false;
    try { dir = fs.statSync(p).isDirectory(); } catch { continue; }
    outside[dir ? p + "/*" : p] = "allow";
  }
  fs.writeFileSync(out, JSON.stringify(c, null, 2));
}
const modelList = (src) => Object.entries(JSON.parse(fs.readFileSync(src, "utf8")).provider.blixild.models)
  .map(([id, v]) => ({ id, name: v.name || id }));
async function models(src, provider) {
  if (provider === "local") {   // the models on this Mac that can be chosen, as SERVER/MODEL
    const r = await localChoices();
    if (r.problem) { console.error(r.problem); process.exit(1); }
    for (const m of r.models.filter((x) => x.ok)) process.stdout.write(`${m.id}\t${m.name}\n`);
    return;
  }
  if (provider && provider !== "blixild") {
    const p = prov.providers[provider];
    if (!p) { console.error(`no provider ${provider}`); process.exit(2); }
    const key = process.env[prov.keyVar(provider)] || keychainKey(prov.keyItem(provider));
    const r = key || p.keyOptional ? await prov.listModels(provider, key) : { ok: false, message: "no key in the keychain" };
    if (!r.ok) { console.error(r.message); process.exit(1); }
    for (const m of r.models) process.stdout.write(`${m.id}\t${m.name}\n`);
    return;
  }
  for (const m of modelList(src)) process.stdout.write(`${m.id}\t${m.name}\n`);
}
function providersList() {
  for (const [id, p] of Object.entries(prov.providers)) process.stdout.write(`${id}\t${p.name}\t${p.site}\t${p.own ? "own" : "key"}\n`);
}
// A key tested against the model service: { ok, count } or { ok: false, message }. The Terminal's first start (key-check,
// key-save) and the app's (the door's /folderhand/setup) both use it.
async function checkKey(key, provider = "blixild") {
  if (!/^[A-Za-z0-9_.-]{16,200}$/.test(key)) return { ok: false, message: "not a key" };
  if (provider !== "blixild") {   // another provider's: its own model list for the key, the text models of it
    const p = prov.providers[provider];
    if (!p) return { ok: false, message: `no provider ${provider}` };
    const r = await prov.listModels(provider, key);
    return r.ok ? { ok: true, count: r.models.length, models: r.models } : r;
  }
  try {
    const r = await fetch(`${need("AI_API")}/v1/models`, { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(20000) });
    if (r.status !== 200) return { ok: false, message: `${need("AI_NAME")} answered ${r.status}` };
    return { ok: true, count: ((await r.json()).data || []).length };
  } catch (e) { return { ok: false, message: `${need("AI_NAME")} didn't answer (${e.name})` }; }
}
// The key into this computer's own store, never on a command line (agent-os.js: the Mac's Keychain through
// `security -i` on its standard input, FOLDERHAND_KEYCHAIN another keychain file for tests; Windows' Credential
// Manager through PowerShell's standard input).
function saveKey(key, provider = "blixild") {
  return sys.saveKey(provider === "blixild" ? need("AI_KEY_ITEM") : prov.keyItem(provider), need("AGENT_NAME"), key);
}
// A server of the person's own (providers.json's own entry): its address made plain and asked for its models, with the key
// given, else the one kept for that same address (never an old server's key for a new address); then the address kept and
// the key kept, or removed when a new address came without one. { ok, models } or { ok: false, message }.
async function ownSave(address, key) {
  const a = prov.ownAddress(address);
  if (!a) return { ok: false, message: `that isn't an address ${need("AGENT_TITLE")} can use: write it like http://192.168.1.40:8000/v1` };
  if (key && !/^[A-Za-z0-9_.-]{16,200}$/.test(key)) return { ok: false, message: "that isn't a key: paste only the key itself (letters, digits, - _ .)" };
  const before = prov.ownBase(), same = a === before;
  const useKey = key || (same ? keychainKey(prov.keyItem("own")) : "");
  // Tried at the new address before anything is kept; then the key (kept, or the old one removed for a new address),
  // and the address last, so no start ever pairs the new address with the old server's key.
  const res = await prov.listModels("own", useKey, a);
  if (!res.ok) return res;
  if (key ? !saveKey(key, "own") : !same && !sys.deleteKey(prov.keyItem("own"))) return { ok: false, message: "couldn't keep the key in this computer's keychain, so the address wasn't changed" };
  if (!prov.saveOwnBase(a)) return { ok: false, message: "couldn't keep the address on this computer" };
  return res;
}
async function keyCheck(save, provider = "blixild") {
  const key = fs.readFileSync(0, "utf8").trim(), res = await checkKey(key, provider);
  if (!res.ok) { console.log(res.message); process.exit(1); }
  if (save && !saveKey(key, provider)) { console.log("couldn't save it in the keychain"); process.exit(1); }
  process.stdout.write(String(res.count) + "\n");   // text: Bun colors numbers on a terminal
}

// ── the shared folder ─────────────────────────────────────────────────────────────────────────────────────────────
const STALE = 12 * 3600 * 1000;
const state = () => need("AGENT_PART");   // the folder's own part: .NAME
const agentsText = () => `# This folder and ${need("AGENT_TITLE")}

People drop files into this folder and work on them with ${need("AGENT_TITLE")}, one person at a time, each on their own
computer (a Mac or a Windows PC); the folder is shared through a sync service or passed on as a zip. The conversations
with the agent are saved in ${state()}/sessions, so the next person can carry on where the last one stopped.

- At the start, read HANDOFF.md if it exists: it says where the work stands.
- After each task, update HANDOFF.md: the date, what was asked, what you did and which files hold the results, and
  what is still open.
- Keep the files people dropped in as they are; write your results to new, clearly named files.
- Conversations/ holds a readable copy of each conversation, written by ${need("AGENT_TITLE")} as you talk. Read it
  when someone refers to earlier work; don't edit it.
- RULES.md, if there is one, holds the standing rules a person runs while they're away (Rules in the bar, or zsh
  start watch on a Mac). You can read it but not change it; a run started by a rule tells you which rule and what
  triggered it.
- "Removed by undo" holds the files of tasks a person undid. Leave it alone unless they ask about it.
`;
// Whether the folder Folderhand sits in can be the agent's work folder: "" when it can, else the reason in plain words. Not
// the home folder or the disk (every file in reach; agent.sh refuses them too), not the system's or apps'
// own places; ~/Library only where the cloud drives keep their folders (iCloud Drive, and Dropbox, Google Drive and
// OneDrive in CloudStorage).
function folderProblem(dir) {
  let real;
  try { real = fs.realpathSync(dir); } catch { return "That folder isn't there any more."; }
  try { if (!fs.statSync(real).isDirectory()) return "That isn't a folder."; } catch { return "That folder can't be read."; }
  const home = fs.realpathSync(os.homedir()), lib = path.join(home, "Library");
  const under = (p, base) => p === base || p.startsWith(base + path.sep);
  if (real === "/" || real === home) return "That's your whole Mac or home folder. Move the Folderhand folder into the folder of one piece of work, then start it again.";
  // Folderhand lives in the folder it helps with (the one-folder model): the places a downloaded
  // folder lands, or where apps live, aren't a project, so they are refused with what to do instead.
  const bare = [path.join(home, "Desktop"), path.join(home, "Documents"), path.join(home, "Downloads"), "/Applications", path.join(home, "Applications")];
  if (bare.includes(real)) return "Move the Folderhand folder into the folder you want help with, then double-click it again.";
  if (["/System", "/Library", "/Applications", "/usr", "/bin", "/sbin", "/private", "/opt", "/cores"].some((b) => under(real, b)))
    return "That's one of macOS's own folders. Move the Folderhand folder into a folder of yours, then start it again.";
  const clouds = [path.join(lib, "Mobile Documents", "com~apple~CloudDocs"), path.join(lib, "CloudStorage")];
  if (under(real, lib) && !clouds.some((c) => under(real, c) && real !== c)) return "That's inside Library, where apps keep their own files. Move the Folderhand folder into a folder of yours, then start it again.";
  if (real.split(path.sep).includes(need("AGENT_PART"))) return `That's inside ${need("AGENT_TITLE")}'s own part. Move the Folderhand folder into a folder of yours, then start it again.`;
  try { fs.accessSync(real, fs.constants.W_OK); } catch { return "You can't make changes in that folder."; }
  return "";
}
// A folder as a person knows it: "~/Documents/Bakery", "iCloud Drive/Bakery", "Dropbox/Bakery".
function folderLabel(dir) {
  const home = os.homedir();
  const icloud = path.join(home, "Library", "Mobile Documents", "com~apple~CloudDocs") + path.sep;
  const cloud = path.join(home, "Library", "CloudStorage") + path.sep;
  if (dir.startsWith(icloud)) return "iCloud Drive/" + dir.slice(icloud.length);
  if (dir.startsWith(cloud)) { const [drive, ...rest] = dir.slice(cloud.length).split(path.sep); return [drive.replace(/-.*$/, ""), ...rest].join("/"); }
  return dir.startsWith(home + path.sep) ? "~" + dir.slice(home.length) : dir;
}
// What a person may open from the folder column with their Mac's own app: documents, pictures, sound and video, which the agent writes but can't make run. Anything
// else (programs, scripts, installers, anything unknown) is only shown in Finder, never opened: an agent that wrote a
// file must not get it run by a click.
const OPENABLE = new Set(("txt md csv tsv json xml html htm css svg pdf rtf doc docx xls xlsx ppt pptx odt ods odp pages numbers key " +
  "png jpg jpeg gif webp heic tif tiff bmp ico mp3 wav m4a aac flac aif aiff mp4 mov m4v log yaml yml ics vcf eml zip").split(" "));
// A path in the folder from a person's relative one: inside the folder after symlinks, no hidden part (the folder's own
// part among them), or null.
// The kit folder (the one holding this app) is not part of the work either: neither listed nor opened from the page.
const inKit = (abs) => { try { const k = require("./agent-history.js").kitFolder(); return !!k && (abs === fs.realpathSync(k) || abs.startsWith(fs.realpathSync(k) + path.sep)); } catch { return false; } };
function inFolder(folder, rel) {
  const parts = String(rel || "").split("/").filter(Boolean);
  if (parts.some((x) => x === ".." || x.startsWith("."))) return null;
  try {
    const abs = fs.realpathSync(path.join(folder, ...parts));
    return (abs === folder || abs.startsWith(folder + path.sep)) && !inKit(abs) ? abs : null;
  } catch { return null; }
}
function listFolder(folder, rel) {
  const abs = inFolder(folder, rel);
  if (!abs || !fs.statSync(abs).isDirectory()) return null;
  const items = [];
  for (const e of fs.readdirSync(abs, { withFileTypes: true })) {
    if (e.name.startsWith(".") || inKit(path.join(abs, e.name))) continue;
    let st;
    try { st = fs.statSync(path.join(abs, e.name)); } catch { continue; }
    const dir = st.isDirectory() && !/\.(app|bundle|pkg|framework|plugin|workflow|action)$/i.test(e.name);
    items.push({ name: e.name, dir, size: st.size, mtime: Math.floor(st.mtimeMs / 1000), opens: !dir && OPENABLE.has(path.extname(e.name).slice(1).toLowerCase()) });
  }
  items.sort((a, b) => (b.dir - a.dir) || a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" }));
  return { dir: path.relative(folder, abs), items: items.slice(0, 500) };
}
// One message's paths named as in the folder, for the Conversations pages and Windows' chat page: a conversation
// brought in from someone else's computer keeps their paths (/Users/joe/Desktop/Folderhand/orders/x.txt), and the
// folder they worked in is the one its message ran in (its path.cwd), so a step says orders/x.txt on any computer and
// never the sender's user name (1 Dec 2026; the chat page since 5 Dec). A file outside the folder is shown by its name
// only, for the same reason. named: a file's path; unrooted: a tool's own title or command, the folder's path taken
// out of it the same way (opencode gives some as the path without its first slash, and Windows' with backslashes), and
// the folder named on its own (ls /Users/joe/Project) said as "." (9 Dec 2026: a command run on the folder itself kept
// the sender's path).
function inFolderPaths(folder, m = {}) {
  const roots = [...new Set([folder, m.info?.path?.cwd].filter((r) => r && r !== "/"))];
  const bare = (r) => new RegExp(`${r.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?=$|[\\s"'\`);,])`, "g");
  return {
    named: (f) => {
      if (!path.isAbsolute(f)) return f;
      for (const r of roots) { const rel = path.relative(r, f); if (rel !== ".." && !rel.startsWith(".." + path.sep)) return rel || "."; }
      return `${path.basename(f)} (outside the folder)`;
    },
    unrooted: (s) => roots.reduce((x, r) =>
      [r + "/", r + "\\", r.slice(1) + "/"].reduce((y, cut) => y.split(cut).join(""), x).replace(bare(r), "."), s),
  };
}
// A conversation as a page anyone can read (Conversations/DATE TITLE.md): what was asked, what the agent did in a word
// a step, and what it answered. Its thinking and the tools' full output stay out; the JSON beside it keeps everything.
function conversationMarkdown(data, folder) {
  const when = (t) => new Date(t).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  const info = data.info || {};
  const out = [`# ${info.title || "Conversation"}`, "",
    `A conversation with ${need("AGENT_TITLE")} in ${folderLabel(folder)}, started ${when(info.time?.created || Date.now())}, ` +
    `saved ${when(info.time?.updated || Date.now())}. ${need("AGENT_TITLE")} writes this page as you talk; the full record is in ` +
    `${need("AGENT_PART")}/sessions.`, ""];
  // Each step in a few plain words, in the order things happened: the tools' own names mean little to a reader.
  const STEP = { write: (f) => `Wrote ${f}`, edit: (f) => `Changed ${f}`, read: (f) => `Read ${f}`, glob: () => "Looked for files",
    grep: () => "Searched the files", list: () => "Listed the folder", webfetch: () => "Opened a web page", todowrite: () => "" };
  const named = (m, f) => inFolderPaths(folder, m).named(f), unrooted = (m, s) => inFolderPaths(folder, m).unrooted(s);
  let last = null, listing = false;
  for (const m of data.messages || []) {
    const role = m.info?.role, who = role === "user" ? "You" : need("AGENT_TITLE");
    const items = [];   // ["step", line] or ["text", paragraph], as the message has them
    for (const p of m.parts || []) {
      if (p.type === "text" && (p.text || "").trim()) items.push(["text", p.text.trim()]);
      if (p.type === "tool") {
        const s = p.state || {}, given = s.input || {};
        const file = given.filePath ? named(m, given.filePath) : "";
        const what = STEP[p.tool] ? STEP[p.tool](file) : (s.title ? unrooted(m, s.title) : "Ran a command");
        if (what) items.push(["step", `- ${what}${s.status === "error" ? " (didn't work)" : ""}`]);
      }
    }
    if (!items.length) continue;
    if (who !== last) { if (listing) out.push(""); out.push(`## ${who}, ${when(m.info?.time?.created || 0)}`, ""); listing = false; }
    last = who;
    for (const [kind, value] of items) {
      if (kind === "step") { out.push(value); listing = true; continue; }
      // A run's own wrapping left out: the request in quotes with the line asking for DONE after it (agent.sh
      // run), and the DONE line that answers it.
      const text = role === "user" ? value.replace(/\s*"[^"]*\bDONE"\s*$/, "").replace(/^"([\s\S]*)"$/, "$1") : value.replace(/\n?\s*DONE\s*$/, "");
      if (!text.trim()) continue;
      if (listing) out.push("");
      out.push(text.trim(), "");
      listing = false;
    }
  }
  return out.join("\n").trimEnd() + "\n";
}
// The page's file name: the conversation's day and title, kept for it in .NAME/sessions/ID.page, so a title opencode
// gives the conversation later renames the page instead of leaving a second one.
function conversationPage(folder, data) {
  const dir = path.join(folder, "Conversations"), named = path.join(folder, state(), "sessions", `${data.info.id}.page`);
  const d = new Date(data.info.time?.created || Date.now());
  const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const title = (data.info.title || "Conversation").replace(/^New session - .*/, "Conversation").replace(/[\/:\\\n\r\t]+/g, " ")
    .replace(/[^\p{L}\p{N} .,'()&+-]/gu, "").replace(/\.[a-z0-9]{1,4}$/i, "").trim().slice(0, 80) || "Conversation";   // (no "x.md.md")
  let name = `${day} ${title}.md`, was = "";
  try { was = fs.readFileSync(named, "utf8").trim(); } catch {}
  fs.mkdirSync(dir, { recursive: true });
  if (was !== name) {
    for (let i = 2; fs.existsSync(path.join(dir, name)); i++) name = `${day} ${title} (${i}).md`;
    if (was && fs.existsSync(path.join(dir, was))) fs.renameSync(path.join(dir, was), path.join(dir, name));
    writeAtomic(named, name + "\n");
  }
  writeAtomic(path.join(dir, name), conversationMarkdown(data, folder));
}
function opencode(folder, args) {
  // opencode itself, not its Bun: this script runs with BUN_BE_BUN=1, which a child would inherit and act on (the
  // conversations' list came back empty that way, 27 Nov 2026).
  const env = { ...process.env };
  delete env.BUN_BE_BUN;
  // A call that hangs (opencode's database busy with another of its processes) is ended after two minutes, so a stuck
  // export never holds the saving or a start for ever (29 Nov 2026).
  return spawnSync("opencode", args, { cwd: folder, env, encoding: "utf8", maxBuffer: 256 * 1024 * 1024, timeout: 120000, killSignal: "SIGKILL" });
}
function localSessions(folder) {
  const r = opencode(folder, ["session", "list", "--format", "json"]);
  let rows;
  try { rows = JSON.parse(r.stdout || "[]"); } catch { console.error(`folder: opencode's session list didn't read: ${(r.stderr || "").trim().slice(0, 200)}`); process.exit(2); }
  const out = new Map();
  for (const s of rows) {
    let dir = s.directory || "";
    try { dir = fs.realpathSync(dir); } catch {}
    out.set(s.id, { updated: s.updated || 0, dir });
  }
  return out;
}
// When anything in each conversation last changed: opencode keeps a conversation's own time for its title and the like,
// and its messages and their steps carry their own, so a conversation saved while it was going on looked unchanged
// after it finished (29 Nov 2026, once saving ran every 30 s). Read from opencode's database, read-only (opencode
// 1.14.33, pinned in the kit); where it can't be read, nothing, and the conversation's own time decides as before.
function activity() {
  try {
    const { Database } = require("bun:sqlite");
    const file = path.join(process.env.XDG_DATA_HOME || path.join(os.homedir(), ".local", "share"), "opencode", "opencode.db");
    const db = new Database(file, { readonly: true });
    const rows = db.query(`select s.id as id, max(s.time_updated,
      coalesce((select max(m.time_updated) from message m where m.session_id = s.id), 0),
      coalesce((select max(p.time_updated) from part p where p.session_id = s.id), 0)) as t from session s`).all();
    db.close();
    return new Map(rows.map((r) => [r.id, Number(r.t) || 0]));
  } catch { return new Map(); }
}
function me() { return `${os.userInfo().username}@${os.hostname().split(".")[0]}`; }
function folderInit(folder) {
  fs.mkdirSync(path.join(folder, state(), "sessions"), { recursive: true });
  if (!fs.existsSync(path.join(folder, "AGENTS.md"))) writeAtomic(path.join(folder, "AGENTS.md"), agentsText());
}
// Where this Folderhand was last used, so a copy put into another project is asked about before it starts. The project
// folder keeps a random ID in its own part (FOLDER/.NAME/project-id, out of the agent's reach on both systems), and
// this Folderhand folder keeps the ID and path of the project it last worked in (OWN/.NAME/where). The same ID is the
// same project, wherever it is now: moved, renamed, or sent to someone on a Mac or on Windows and back, all start
// quietly. Another ID, or none, in a folder this Folderhand has worked in before: a copy of it in another project.
// where: prints "same", or "copy", a tab and the path it was last used in. --note: records this project as its own.
function folderWhere(own, folder, note) {
  const whereFile = path.join(own, state(), "where"), idFile = path.join(folder, state(), "project-id");
  const read = (f) => { try { return fs.readFileSync(f, "utf8").split("\n"); } catch { return null; } };
  const id = (read(idFile) || [""])[0].trim(), was = read(whereFile);
  if (note) {
    let mine = id;
    if (!/^[0-9a-f]{32}$/.test(mine)) { mine = require("crypto").randomBytes(16).toString("hex"); writeAtomic(idFile, mine + "\n"); }
    return writeAtomic(whereFile, `${mine}\n${folder}\n`);
  }
  if (!was || !/^[0-9a-f]{32}$/.test(was[0])) return console.log("same");   // its first start (or a record from before IDs)
  console.log(was[0] === id ? "same" : `copy\t${was[1] || ""}`);
}
function folderLock(folder, force) {
  const file = path.join(folder, state(), "in-use");
  let held = null;
  try { held = JSON.parse(fs.readFileSync(file, "utf8")); } catch {}
  if (held && held.who !== me() && Date.now() - (held.since || 0) * 1000 < STALE && !force) {
    const d = new Date((held.since || 0) * 1000);
    console.log(`${held.who} has had this folder open since ${d.toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}.`);
    process.exit(3);
  }
  writeAtomic(file, JSON.stringify({ who: me(), since: Math.floor(Date.now() / 1000) }) + "\n");
}
function folderUnlock(folder) {
  const file = path.join(folder, state(), "in-use");
  try { if (JSON.parse(fs.readFileSync(file, "utf8")).who === me()) fs.unlinkSync(file); } catch {}
}
function folderPull(folder) {
  const here = localSessions(folder), act = activity();
  const dir = path.join(folder, state(), "sessions");
  let n = 0;
  for (const name of fs.readdirSync(dir).sort()) {
    if (!name.endsWith(".json")) continue;
    let data, id, updated;
    try { data = JSON.parse(fs.readFileSync(path.join(dir, name), "utf8")); id = data.info.id; updated = data.info.time.updated; }
    catch { console.log(`folder: ${name} isn't a saved conversation, left out`); continue; }
    const mine = here.get(id);
    if (mine && Math.max(mine.updated, act.get(id) || 0) >= updated) continue;   // this Mac's copy is as new or newer
    if (mine) opencode(folder, ["session", "delete", id]);   // an older copy here: the newer one from the folder replaces it
    data.info.directory = folder;
    data.info.permission = (data.info.permission || []).filter((p) => p && typeof p === "object" && p.action === "deny");
    const tmp = path.join(os.tmpdir(), `${need("AGENT_NAME")}-import-${process.pid}-${n}.json`);
    fs.writeFileSync(tmp, JSON.stringify(data));
    const r = opencode(folder, ["import", tmp]);
    fs.unlinkSync(tmp);
    if (r.status !== 0) { console.log(`folder: ${name} didn't import: ${((r.stderr || r.stdout) || "").trim().slice(-200)}`); continue; }
    n++;
  }
  if (n) console.log(`${n} conversation(s) brought in from the folder`);
}
function folderPush(folder) {
  const dir = path.join(folder, state(), "sessions"), act = activity();
  let n = 0;
  for (const [id, { updated, dir: d }] of localSessions(folder)) {
    if (d !== folder) continue;
    const file = path.join(dir, `${id}.json`), changed = Math.max(updated, act.get(id) || 0);
    try { if (JSON.parse(fs.readFileSync(file, "utf8")).info.time.updated >= changed) continue; } catch {}
    const r = opencode(folder, ["export", id]);
    let data;
    try { data = JSON.parse(r.stdout); } catch { console.log(`folder: ${id} didn't export: ${(r.stderr || "").trim().slice(-200)}`); continue; }
    data.info.time.updated = Math.max(data.info.time.updated || 0, changed);   // so the next save, and the next Mac, see it
    writeAtomic(file, JSON.stringify(data));
    try { conversationPage(folder, data); } catch (e) { console.log(`folder: ${id}'s readable page wasn't written: ${e.message}`); }
    n++;
  }
  if (n) console.log(`${n} conversation(s) saved in the folder`);
}

// ── the AI providers, for the app's pages ─────────────────────────────────────────────────────────────────────────────
// What the first-start page and the settings page ask of the door about the AI providers: which there are and whether this Mac has a key for each (never the key), a key tested against
// its provider and kept in the keychain, and a provider's text models for the key kept. null for any other request.
async function providerApi(p, req) {
  const j = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
  if (p === "/folderhand/providers" && req.method === "GET") {
    // which keys are kept, in one look (on Windows each look is a PowerShell start: six took several seconds, 30 Nov 2026)
    const kept = sys.savedKeys([need("AI_KEY_ITEM"), ...Object.keys(prov.providers).map((id) => prov.keyItem(id))]);
    const out = [{ id: "blixild", name: need("AI_NAME"), site: process.env.AI_SITE || "", saved: kept.has(need("AI_KEY_ITEM")) },
      { id: "local", name: `Models on ${HERE} (Ollama or LM Studio)`, site: "", keyless: true }];   // no key, no account
    for (const [id, v] of Object.entries(prov.providers)) {
      // a server of the person's own: kept when its address is (a key is optional), the address shown to change it
      if (v.own) { const address = prov.ownBase(); out.push({ id, name: v.name, site: "", own: true, address, saved: !!address }); continue; }
      out.push({ id, name: v.name, site: v.site, saved: kept.has(prov.keyItem(id)) });
    }
    return j({ providers: out });
  }
  if (p === "/folderhand/provider-models" && req.method === "GET" && new URL(req.url).searchParams.get("provider") === "local") {
    const r = await localChoices();   // asked again at each look: a model loaded meanwhile shows up
    return r.problem && !r.models.length ? j({ error: r.problem }, 502) : j(r);
  }
  if (p === "/folderhand/key" && req.method === "POST") {
    const b = await req.json().catch(() => ({}));
    const id = String(b.provider || ""), key = String(b.key || "").trim();
    if (!prov.providers[id]) return j({ error: "No such AI provider." }, 400);
    if (prov.providers[id].own) {
      const res = await ownSave(String(b.address || ""), key);
      return res.ok ? j({ ok: true, models: res.models, address: prov.ownBase() }) : j({ error: `${res.message[0].toUpperCase()}${res.message.slice(1)}.` }, 400);
    }
    const res = await checkKey(key, id);
    if (!res.ok) return j({ error: `The key didn't work (${res.message}). Check it and try again.` }, 400);
    if (!saveKey(key, id)) return j({ error: "Couldn't save the key in this computer's keychain." }, 500);
    return j({ ok: true, models: res.models });
  }
  if (p === "/folderhand/provider-models" && req.method === "GET") {
    const id = new URL(req.url).searchParams.get("provider") || "", p = prov.providers[id], key = p ? keychainKey(prov.keyItem(id)) : "";
    if (p && p.own ? !prov.ownBase() : !key) return j({ error: p && p.own ? "No address for it on this computer yet." : "No key for it on this computer yet." }, 400);
    const res = await prov.listModels(id, key);
    return res.ok ? j({ models: res.models }) : j({ error: res.message }, 502);
  }
  return null;
}

// ── signing in with the AI service's portal ──────────────────────────────────────────────────────────────────────────
// Instead of a pasted key: the person presses Continue with Google (or GitHub) on the first-start page, picks their
// account on that provider's page, and is back on this page, connected, in the same tab (the sign-in of a desktop app as
// RFC 8252 describes it, with PKCE, RFC 7636). Where the portal has it (a GET at its /api/connect/token answers 405; a
// portal without it answers 404, and the pages show the key field alone): the page asks /folderhand/connect/start for the
// portal's address and goes there; the portal sends the browser on to the provider and, signed in, back to this door's
// /folderhand/connect/return with a one-time code and the state the door made; the door trades the code, with the secret
// it kept (the verifier), at the portal's /api/connect/token for a key, checks it with the model service and keeps it as
// a pasted one: it never reaches a page, a file or a log. The page then asks /folderhand/connect/state, and goes on with
// the choices it had. The portal's side is ai-endpoint's portal/src/lib/connect.ts. FOLDERHAND_PORTAL: another portal
// (the check's stand-in).
const portal = () => (process.env.FOLDERHAND_PORTAL || `https://${need("AI_SITE")}`).replace(/\/+$/, "");
const CONNECT_RETURN = "/folderhand/connect/return";   // (the portal takes only this path, on 127.0.0.1)
const SIGNIN_MS = 10 * 60000;   // (the portal's own sign-in lasts as long)
let signin = null, signedIn = false, signinResult = null;   // the sign-in under way; whether a key came from one; the last's end
async function portalPost(p, body) {   // { status, body }; status 0 when the portal didn't answer
  try {
    const r = await fetch(`${portal()}${p}`, { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify(body), signal: AbortSignal.timeout(20000) });
    return { status: r.status, body: await r.json().catch(() => ({})) };
  } catch { return { status: 0, body: {} }; }
}
// What the person is told when a sign-in comes back without a key: the portal's word (?error=) or the trade's.
const SIGNIN_PROBLEM = {
  not_signed_in: "You didn't finish signing in, so nothing was connected. Try again, or paste a key.",
  too_many_keys: "Your account has as many keys as it can have. Delete one on its dashboard, then try again.",
  busy: "Too many sign-ins from this network just now. Wait a few minutes, or paste a key.",
  invalid_grant: "Signing in didn't finish in time. Try again.",
};
// The door's sign-in requests from its own pages (j: its JSON answer; port: this door's); null for others.
async function connectApi(p, req, j, port) {
  if (p === "/folderhand/connect/available" && req.method === "GET") {
    try { return j({ available: (await fetch(`${portal()}/api/connect/token`, { signal: AbortSignal.timeout(6000) })).status === 405 }); }
    catch { return j({ available: false }); }
  }
  if (p === "/folderhand/connect/start" && req.method === "POST") {
    const b = await req.json().catch(() => ({}));
    if (!["google", "github"].includes(b.provider)) return j({ error: "Choose Google or GitHub." }, 400);
    const crypto = require("crypto"), verifier = crypto.randomBytes(32).toString("base64url");
    signin = { state: crypto.randomBytes(32).toString("base64url"), verifier, until: Date.now() + SIGNIN_MS };
    signinResult = null;
    const url = new URL(`${portal()}/api/connect/authorize`);
    for (const [k, v] of Object.entries({ app: need("AGENT_NAME"), provider: b.provider, name: sys.computerName(),
      return: `http://127.0.0.1:${port}${CONNECT_RETURN}`, state: signin.state,
      challenge: crypto.createHash("sha256").update(verifier).digest("base64url") })) url.searchParams.set(k, v);
    return j({ url: url.href });
  }
  if (p === "/folderhand/connect/state" && req.method === "GET")
    return j(signinResult || { state: signedIn ? "connected" : signin && Date.now() < signin.until ? "pending" : "idle" });
  return null;
}
// The browser back from the portal, at http://127.0.0.1:PORT/folderhand/connect/return?code=...&state=... (or ?error=):
// the one request the door takes from another site's page (the portal's redirect) and without its cookie, which a
// browser doesn't send on a way in from another site. So it is taken only with the state of the sign-in under way, made
// here and never on a page; anything else changes nothing (a wrong state leaves the sign-in waiting). The answer is a
// page with nothing in it but the way back to the first-start page, which the browser opens itself, from this door's
// own address, with its cookie. (back: the page to go back to.)
async function connectReturn(url, back, keystore) {
  const page = (status, text, go) => new Response(`<!doctype html><meta charset="utf-8"><title>${need("AGENT_TITLE")}</title>` +
    (go ? `<meta http-equiv="refresh" content="0; url=${go}">` : "") +
    `<p style="font: 17px/1.5 system-ui, sans-serif; margin: 40px auto; max-width: 34em; padding: 0 20px;">${text}</p>`,
    { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "referrer-policy": "no-referrer",
      "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'" } });
  const state = url.searchParams.get("state") || "";
  const crypto = require("crypto"), digest = (s) => crypto.createHash("sha256").update(s).digest();
  if (!signin || Date.now() > signin.until || !crypto.timingSafeEqual(digest(state), digest(signin.state)))
    return page(400, `This isn't a sign-in ${need("AGENT_TITLE")} started just now. Go back to ${need("AGENT_TITLE")}'s page and start again.`);
  const { verifier } = signin;
  signin = null;   // (one answer per sign-in)
  const code = url.searchParams.get("code"), error = url.searchParams.get("error");
  if (!code) signinResult = { state: "error", error: SIGNIN_PROBLEM[error] || "Signing in didn't work. Try again, or paste a key." };
  else {
    const r = await portalPost("/api/connect/token", { code, code_verifier: verifier }), key = String(r.body.key || "").trim();
    const res = key ? await checkKey(key) : null;
    if (!key) signinResult = { state: "error", error: SIGNIN_PROBLEM[r.body.error] ||
      (r.status ? "Signing in didn't finish. Try again, or paste a key." : "The sign-in couldn't be finished: the portal didn't answer. Try again.") };
    else if (!res.ok) signinResult = { state: "error", error: `The key it got didn't work (${res.message}). Paste a key instead.` };
    else if (!saveKey(key)) signinResult = { state: "error", error: `Couldn't keep the key in ${keystore}.` };
    else { signedIn = true; signinResult = { state: "connected" }; }
  }
  return page(200, `Back to <a href="${back}">${need("AGENT_TITLE")}</a>...`, back);
}

// What the first-start page and the Settings page choose: the AI
// service (Blixild AI, the models on this Mac, or another provider of providers.json), its model, web search (Blixild
// AI's only). Blixild AI's key is tested and kept here when the page sent one (it may be kept already); another
// provider's was tested and kept by /folderhand/key before, so only the model is checked here; the models on this Mac
// need no key, only a model their server offers now with context enough. { value, count } or { error, status }; value's
// providers, where it isn't the provider itself, is what the settings line keeps as PROVIDERS ("local": the models on
// this Mac alone, the provider then being the server, ollama or lm-studio).
async function chooseService(b) {
  const provider = String(b.provider || "blixild"), key = String(b.key || "").trim();
  if (provider === "local") {
    const model = String(b.model || ""), why = MODEL_ID.test(model) ? await localProblem(model) : "Choose a model.";
    if (why) return { error: why, status: 400 };
    const [server, ...rest] = model.split("/");
    return { value: { provider: server, providers: "local", model: rest.join("/"), search: false } };
  }
  if (provider === "blixild") {
    const ids = modelList(process.env.AGENT_MODELS).map((m) => m.id);
    let count = null;
    if (key || !keychainKey(need("AI_KEY_ITEM"))) {
      const res = await checkKey(key);
      if (!res.ok) return { error: `The key didn't work (${res.message}). Check it and try again.`, status: 400 };
      if (!saveKey(key)) return { error: "Couldn't save the key in this computer's keychain.", status: 500 };
      count = res.count;
    }
    return { value: { provider, model: ids.includes(b.model) ? b.model : ids[0], search: !!b.search }, count };
  }
  if (!prov.providers[provider]) return { error: "No such AI provider.", status: 400 };
  if (prov.providers[provider].own ? !prov.ownBase() : !keychainKey(prov.keyItem(provider))) return { error: prov.providers[provider].own ? "Check your server first." : "Check its key first.", status: 400 };
  const model = String(b.model || "");
  if (!/^[A-Za-z0-9._:/-]{1,120}$/.test(model)) return { error: "Choose a model.", status: 400 };
  return { value: { provider, model, search: false } };
}

// ── web-door ──────────────────────────────────────────────────────────────────────────────────────────────────────
function webDoor(up, port) {
  const crypto = require("crypto");
  const secret = process.env.OPENCODE_SERVER_PASSWORD || "";
  if (secret.length < 32) { console.error("web-door: no password in OPENCODE_SERVER_PASSWORD"); process.exit(2); }
  const basic = "Basic " + Buffer.from(`opencode:${secret}`).toString("base64");
  const digest = (s) => crypto.createHash("sha256").update(String(s)).digest();
  const mine = digest(secret);
  const same = (s) => crypto.timingSafeEqual(digest(s), mine);   // the same time whatever the guess
  const cookie = `${need("AGENT_NAME")}-${port}`;                        // cookies don't tell 127.0.0.1's ports apart
  // opencode's server on 127.0.0.1:PORT (a Mac's sandbox lets the door reach it). On Windows (AGENT_CHAT_RUNNER, the
  // runner) there is none to reach: nothing outside Windows' sandbox can reach a server inside it (30 Nov 2026), so the
  // chat column is Folderhand's own page, each message a task through the runner (agent-chat.js).
  const chatMode = !!process.env.AGENT_CHAT_RUNNER;
  const upstream = (p, init = {}) => chatMode ? Promise.resolve(new Response("Not Found", { status: 404 })) : fetch(`http://127.0.0.1:${up}${p}`, init);
  const refused = () => new Response(`${need("AGENT_TITLE")}'s browser view opens only from its own start.\n`,
    { status: 401, headers: { "content-type": "text/plain; charset=utf-8" } });
  // The app (app, `launch app`). AGENT_APP_STATE is this
  // start's own folder (AGENT_RUN.*, which the sandbox keeps the agent out of): the launcher writes
  // status.json there, this door writes setup.json (the choices) and stop. AGENT_WEB holds setup.html and bar.js,
  // AGENT_MODELS is opencode.json. While the start isn't ready, a page asked for is the first-start page; once it is,
  // opencode's pages get the bar with Stop. Stop, or nothing open for FOLDERHAND_IDLE_MIN minutes (30), ends
  // this door, and the launcher, which waits on it, saves the conversations and stops the rest. Without
  // AGENT_APP_STATE the door is as it was.
  const appDir = process.env.AGENT_APP_STATE || "", web = process.env.AGENT_WEB || "";
  // The work folder (AGENT_FOLDER: on a first start the one the page suggests, the launcher's choice after it) and the
  // agent's own folder (AGENT_DIR: agent-watch.js for the rules page).
  let folder = process.env.AGENT_FOLDER || "";
  const agentDir = process.env.AGENT_DIR || "";
  // Undo: the folder's history, kept from here, outside the sandbox
  // (agent-history.js). A task begins when a prompt reaches opencode through this door (the snapshot is taken
  // before it is passed on, so the agent can't have touched a file yet) or when opencode says a session is busy (a
  // console attached to opencode directly); it ends when opencode says every session is idle again.
  const history = folder ? require("./agent-history.js") : null;   // (folder: the work folder, above)
  const note = (what, f) => { try { f(); } catch (e) { console.error(`web-door: history ${what}: ${e.message}`); } };
  const opencodeGet = (p) => upstream(p, { headers: { authorization: basic }, signal: AbortSignal.timeout(5000) });
  let begun = 0;   // when this door last began a task: for 5 s it counts as working, before opencode may say it is busy
  const begin = (title) => note("before", () => { if (history.snap(folder, "before", title)) begun = Date.now(); });
  const busyNow = async () => {   // any session busy now (opencode's own list; unreachable: nothing is running)
    try { return Object.values(await (await opencodeGet("/session/status")).json()).some((s) => s && s.type !== "idle"); } catch { return false; }
  };
  let chatBusy = false;   // chat mode: a task under way, told by agent-chat.js
  const working = async () => chatBusy || Date.now() - begun < 5000 || (!chatMode && busyNow());   // for Undo
  if (history && !chatMode) (async () => {   // opencode's event stream, read for as long as the door runs
    const busy = new Set();
    let quiet = null;
    const seen = (e) => {
      const ev = e.payload || e, p = ev.properties || {};
      if (ev.type === "session.status" && p.status?.type && p.status.type !== "idle") {
        busy.add(p.sessionID); clearTimeout(quiet);
        begin("");   // nothing when a task is open already
      } else if (ev.type === "session.status" || ev.type === "session.idle") {
        busy.delete(p.sessionID);
        clearTimeout(quiet);   // a second prompt queued at once stays in the same task
        if (!busy.size) quiet = setTimeout(async () => { if (!busy.size && !(await busyNow())) note("after", () => history.snap(folder, "after")); }, 1500);
      }
    };
    for (;;) {
      try {
        const r = await upstream("/global/event", { headers: { authorization: basic, accept: "text/event-stream" } });
        const reader = r.body.getReader(), text = new TextDecoder();
        for (let buf = "";;) {
          const { value, done } = await reader.read();
          if (done) break;
          buf += text.decode(value, { stream: true });
          for (let i; (i = buf.indexOf("\n\n")) >= 0; buf = buf.slice(i + 2))
            for (const line of buf.slice(0, i).split("\n")) if (line.startsWith("data:")) { try { seen(JSON.parse(line.slice(5))); } catch {} }
        }
      } catch {}
      await Bun.sleep(1000);   // opencode not up yet, or restarted
    }
  })();
  // The system's own words on the pages, filled in here once: what the sandbox promises (on Windows the agent can
  // delete in the folder, and Undo brings it back), where the key is kept, the file manager, a document's own app.
  const win = process.platform === "win32";
  const names = { TITLE: need("AGENT_TITLE"), NAME: need("AGENT_NAME"), AI_NAME: need("AI_NAME"),
    AI_SITE: process.env.AI_SITE || "", FOLDER: folder ? folderLabel(folder) : "",
    PROMISE: win ? "It works only in the folder it sits in, and every task can be undone." : "It works only in the folder it sits in, and it never deletes your files.",
    KEYSTORE: win ? "Windows' Credential Manager" : "this computer's keychain", HERE,
    FILER: win ? "File Explorer" : "Finder", OWNAPP: win ? "its own app" : "your Mac's own app" };
  // The folder's name is the person's (any characters a folder may have): HTML-escaped, as it lands only in the pages'
  // text and attributes; the other names come from the build.
  const html = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const fill = (s) => s.replace(/@(TITLE|NAME|AI_NAME|AI_SITE|FOLDER|PROMISE|KEYSTORE|FILER|OWNAPP|HERE)@/g, (_, k) => (k === "FOLDER" ? html(names[k]) : names[k]));
  const asset = (f, type) => new Response(fill(fs.readFileSync(path.join(web, f), "utf8")),
    { headers: { "content-type": type, "cache-control": "no-store" } });
  const json = (o, status = 200) => new Response(JSON.stringify(o),
    { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
  // The one folder this start is for: opencode's pages and calls name a folder by a base64 first part of the address, a
  // `directory` parameter or an x-opencode-directory header; any other than this one is refused, and a session list asked
  // without one gets this one's only (the sessions of every folder without git share one project in opencode).
  const sameFolder = (d) => { try { return d.replace(/\/+$/, "") === folder.replace(/\/+$/, ""); } catch { return false; } };
  const decode = (v) => { try { return decodeURIComponent(v); } catch { return v; } };
  function guard(req, url) {
    const named = [url.searchParams.get("directory"), req.headers.get("x-opencode-directory")].filter((v) => v).map(decode);
    if (named.some((d) => !sameFolder(d))) return json({ error: "That isn't the folder this start is for." }, 403);
    const first = url.pathname.split("/")[1] || "";
    if (/^[A-Za-z0-9_-]{8,}$/.test(first)) {
      let d = "";
      try { d = Buffer.from(first, "base64url").toString("utf8"); } catch {}
      if (/^\/[^\x00-\x1f\x7f]+$/.test(d) && !sameFolder(d))
        return new Response(null, { status: 303, headers: { location: `/${Buffer.from(folder).toString("base64url")}/session`, "cache-control": "no-store" } });
    }
    return null;
  }
  const appState = () => { try { return JSON.parse(fs.readFileSync(path.join(appDir, "status.json"), "utf8")); } catch { return { state: "starting" }; } };
  // A long step's progress, [done, total, what], as the step writes it to FOLDERHAND_PROGRESS ("DONE TOTAL WHAT"):
  // the sandbox check's cases (opencode-fence-check.sh), the first look at the folder's files (agent-history.js)
  const checkProgress = () => { try { const [a, b, what = ""] = fs.readFileSync(path.join(appDir, "progress"), "utf8").trim().split(" ");
    const d = Number(a), t = Number(b); return t > 0 && d >= 0 && d <= t ? [d, t, what] : null; } catch { return null; } };
  let active = 0, sockets = 0, last = Date.now();
  const leave = (why) => { try { fs.writeFileSync(path.join(appDir, "stop"), why + "\n"); } catch {} setTimeout(() => process.exit(0), 300); };
  const tracked = (body) => {   // a response body counted as open until it ends: the page's event stream keeps the start alive
    if (!body) return body;
    active++;
    const reader = body.getReader();
    let open = true;
    const end = () => { if (open) { open = false; active--; last = Date.now(); } };
    return new ReadableStream({
      async pull(c) { try { const { value, done } = await reader.read(); if (done) { end(); c.close(); } else c.enqueue(value); } catch (e) { end(); c.error(e); } },
      cancel(r) { end(); return reader.cancel(r); },
    });
  };
  // The rules' own state, as the app's watcher writes it (agent-watch.js): while they are on, the start stays
  // up with no page open, since they are what runs while the person is away.
  const rulesOn = () => { try { return JSON.parse(fs.readFileSync(path.join(appDir, "rules.json"), "utf8")).state === "on"; } catch { return false; } };
  // The conversations saved in the folder every 30 s while the agent runs: this script's own folder push, in a process of its own so the view never
  // waits on it; the time of the last save shows in the bar.
  const bun = (script, args) => new Promise((done) => {   // a script of the agent's on this same Bun, its output kept
    const c = require("child_process").spawn(process.execPath, [script, ...args],
      { env: { ...process.env, BUN_BE_BUN: "1" }, stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    c.stdout.on("data", (d) => (out += d)); c.stderr.on("data", () => {});
    const hung = setTimeout(() => c.kill("SIGKILL"), 240000);   // (a push is many small calls, each ended at two minutes)
    c.on("close", (code) => { clearTimeout(hung); done({ code, out }); });
  });
  const self = (args) => bun(process.argv[1], args);
  let saved = 0, saving = false;
  const save = async () => {
    if (saving || !folder || (appDir && appState().state !== "ready")) return;
    saving = true;
    const r = await self(["folder", "push", folder]);
    saving = false;
    if (r.code === 0) saved = Date.now();
    if (r.out.trim()) console.log(r.out.trim());   // what it saved, or couldn't, into web.log
  };
  const watcher = (args) => bun(path.join(agentDir, "agent-watch.js"), [folder, agentDir, ...args]);
  if (appDir) {
    const idle = Number(process.env.FOLDERHAND_IDLE_MIN || 30) * 60000;
    setInterval(() => { if (!active && !sockets && Date.now() - last > idle && !rulesOn()) leave("idle"); }, 15000);
  }
  setInterval(save, Number(process.env.FOLDERHAND_SAVE_S || 30) * 1000);   // the app's start and the Terminal's browser view
  const chat = chatMode && folder ? require("./agent-chat.js").chatApi({ folder, runner: process.env.AGENT_CHAT_RUNNER,
    opencode, json, asset, env: process.env, paths: (m) => inFolderPaths(folder, m),
    begin: (title) => { chatBusy = true; begin(title); }, after: () => { chatBusy = false; note("after", () => history.snap(folder, "after")); } }) : null;
  async function app(req, url, server) {   // the app's own requests; undefined for everything else
    const p = url.pathname;
    if (chat && appState().state === "ready") { const r = await chat(p, req, url); if (r) return r; }
    if (p === "/folderhand/shell.js") return asset("shell.js", "text/javascript; charset=utf-8");
    if (p === "/folderhand/inner.js") return asset("inner.js", "text/javascript; charset=utf-8");
    if (p === "/folderhand/undo.js") return asset("undo.js", "text/javascript; charset=utf-8");   // Undo last task: the button's panel
    if (p === "/folderhand/brand.css") return asset("brand.css", "text/css; charset=utf-8");   // brand, by build.sh
    if (p === "/folderhand/page.css") return asset("page.css", "text/css; charset=utf-8");     // its own pages' style
    if (p === "/folderhand/logo.svg" || p === "/folderhand/logo-dark.svg" || p === "/folderhand/mark.svg" || p === "/folderhand/mark-light.svg") return asset(p.slice(12), "image/svg+xml");
    if (p === "/folderhand/status") return json({ ...appState(), folder: names.FOLDER, dir: folder, saved, rules: rulesOn() ? "on" : "off",
      chat: chatMode, local: appState().local === 1, progress: checkProgress() });
    // The folder column: this folder's files, and opening one with the Mac's own app (or showing it in Finder).
    if (p === "/folderhand/files" && folder) {
      const r = listFolder(folder, url.searchParams.get("dir") || "");
      return r ? json(r) : json({ error: "That folder isn't there." }, 404);
    }
    if (p === "/folderhand/open" && req.method === "POST" && folder) {
      const b = await req.json().catch(() => ({}));
      const abs = inFolder(folder, b.path);
      if (!abs) return json({ error: "That isn't in this folder." }, 400);
      const st = fs.statSync(abs), ext = path.extname(abs).slice(1).toLowerCase();
      // Opened with its app only where it is a plain document (see OPENABLE) or the folder itself; else shown in Finder.
      const open = st.isDirectory() ? abs === folder || !/\.(app|bundle|pkg|framework|plugin|workflow|action)$/i.test(abs)
        : OPENABLE.has(ext) && !b.reveal;
      if (process.env.FOLDERHAND_NO_OPEN !== "1")   // (tests: nothing opens on the Mac's screen)
        sys.openPath(abs, !open);   // its own app, or shown in Finder / File Explorer
      return json({ ok: true, revealed: !open });
    }
    if (p === "/folderhand/models") return json({ models: modelList(process.env.AGENT_MODELS), current: appState().model || "" });
    const providers = await providerApi(p, req);
    if (providers) return providers;
    // Signing in instead of a pasted key: on the first start and from Settings only.
    if (p.startsWith("/folderhand/connect/")) {
      if (!["setup", "ready"].includes(appState().state)) return json({ error: "It's still starting. Try again in a moment." }, 409);
      const r = await connectApi(p, req, json, port);
      if (r) return r;
    }
    // (The launcher saves the conversations as it ends, and again here would only be slower: Bun ends a request left
    // waiting for ten seconds.)
    if (p === "/folderhand/stop" && req.method === "POST") { leave("stopped"); return json({ ok: true }); }
    // A copy of Folderhand asked "Start fresh here?" (the launcher's state "copy"): yes is this file, which the launcher waits for.
    if (p === "/folderhand/fresh" && req.method === "POST") {
      if (appState().state !== "copy") return json({ error: "Nothing is waiting for an answer." }, 409);
      fs.writeFileSync(path.join(appDir, "fresh"), "yes\n");
      return json({ ok: true });
    }
    if (p === "/folderhand/undo" && history) {   // GET: what Undo would do; POST {task}: do it
      if (await working()) return json({ busy: true });
      try {
        history.snap(folder, "close");   // a task whose end the event stream missed
        if (req.method === "POST") return json(history.undo(folder, String((await req.json().catch(() => ({}))).task || "")));
        return json(history.plan(folder));
      } catch (e) { return json({ error: `Undo didn't work: ${e.message}` }, 500); }
    }
    if (p === "/folderhand/setup" && req.method === "POST") {
      if (appState().state !== "setup") return json({ error: "It's set up already." }, 409);
      const b = await req.json().catch(() => ({}));
      const why = folderProblem(folder);   // (the folder Folderhand sits in; the launcher checked it too)
      if (why) return json({ error: why }, 400);
      const c = await chooseService(b);
      if (c.error) return json({ error: c.error }, c.status);
      fs.writeFileSync(path.join(appDir, "setup.json"), JSON.stringify(c.value));   // the launcher takes the choices from here
      return json({ ok: true, models: c.count });
    }
    // Settings, from the page's header (the same page as the first start, without the folder): the AI service, model and
    // web search changed. This start ends and the launcher starts the app again with them, in a new tab (as for another folder).
    if (p === "/folderhand/settings" && req.method === "GET") return asset("setup.html", "text/html; charset=utf-8");
    if (p === "/folderhand/settings" && req.method === "POST") {
      if (appState().state !== "ready") return json({ error: "It's still starting. Try again in a moment." }, 409);
      const b = await req.json().catch(() => ({}));
      const c = await chooseService(b);
      if (c.error) return json({ error: c.error }, c.status);
      fs.writeFileSync(path.join(appDir, "settings.json"), JSON.stringify({ ...c.value, local: b.local === true }));   // (the launcher saves the conversations as it ends)
      leave("settings");
      return json({ ok: true });
    }
    // The rules page: RULES.md as the watcher reads it, written
    // from the page, run on this Mac only once its person accepts exactly what the page showed (its SHA-256), paused.
    // The watcher's own code reads, accepts and pauses; this door only writes the file the person typed.
    if (p === "/folderhand/rules.json") {
      const r = await watcher(["--status"]);
      try { return json({ ...JSON.parse(r.out), folder: names.FOLDER }); } catch { return json({ error: "The rules couldn't be read." }, 500); }
    }
    if (p === "/folderhand/rules" && req.method === "POST") {
      const b = await req.json().catch(() => ({}));
      if (typeof b.text === "string") {
        if (b.text.length > 64000) return json({ error: "That's too long for RULES.md." }, 400);
        writeAtomic(path.join(folder, "RULES.md"), b.text.replace(/\r\n/g, "\n").replace(/\s*$/, "\n"));
      }
      // The folder a new rule watches, made when it isn't there (inside the work folder only, never a hidden one).
      if (typeof b.mkdir === "string" && /^[^./][^]*$/.test(b.mkdir) && !b.mkdir.split("/").some((x) => !x || x === ".." || x.startsWith(".")))
        fs.mkdirSync(path.join(folder, b.mkdir), { recursive: true });
      if (b.accept) { const r = await watcher(["--accept", String(b.accept)]); if (r.code) return json({ error: r.out.trim() || "Not accepted." }, 409); }
      if (b.pause) await watcher(["--pause"]);
      const r = await watcher(["--status"]);
      return json(JSON.parse(r.out));
    }
    if (p === "/folderhand/rules" && req.method === "GET") return asset("rules.html", "text/html; charset=utf-8");
    const html = req.method === "GET" && (req.headers.get("accept") || "").includes("text/html");
    if (appState().state !== "ready" && html) return asset("setup.html", "text/html; charset=utf-8");
    // The page itself is the shell (header, conversations, chat in a frame, files); the frame's own request, and anything
    // that isn't a page, is opencode's.
    if (html && (req.headers.get("sec-fetch-dest") || "document") === "document") {
      const r = asset("shell.html", "text/html; charset=utf-8");
      r.headers.set("content-security-policy", "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; frame-src 'self'");
      return r;
    }
    return undefined;
  }
  Bun.serve({
    hostname: "127.0.0.1", port, idleTimeout: 255,   // the longest Bun allows: a key check or a save can take a while
    async fetch(req, server) {
      const url = new URL(req.url);
      // This address only (a site that points its own name here gets nothing), and only the view's own pages: browsers
      // say where a request comes from (Sec-Fetch-Site, and Origin on anything that sends data; checked on Host and
      // Origin too); a program that doesn't say still needs the cookie.
      if (req.headers.get("host") !== `127.0.0.1:${port}`) return refused();
      const from = req.headers.get("sec-fetch-site"), origin = req.headers.get("origin");
      // The browser back from the portal's sign-in comes from another site and without the cookie: taken with the
      // sign-in's state alone (connectReturn), on the app's door, while it is starting or ready.
      if (appDir && url.pathname === CONNECT_RETURN && req.method === "GET" && ["setup", "ready"].includes(appState().state))
        return connectReturn(url, appState().state === "setup" ? "/" : "/folderhand/settings", names.KEYSTORE);
      if (from && from !== "same-origin" && from !== "none") return refused();
      if (origin && origin !== `http://127.0.0.1:${port}`) return refused();
      const token = url.searchParams.get("token");
      if (token !== null) {
        if (!same(token)) return refused();
        url.searchParams.delete("token");
        return new Response(null, { status: 303, headers: { location: url.pathname + url.search,
          "set-cookie": `${cookie}=${secret}; HttpOnly; SameSite=Strict; Path=/`, "cache-control": "no-store",
          "referrer-policy": "no-referrer" } });
      }
      const held = (req.headers.get("cookie") || "").split(/;\s*/).find((c) => c.startsWith(cookie + "="));
      if (!held || !same(held.slice(cookie.length + 1))) return refused();
      if (folder && appDir) { const stop = guard(req, url); if (stop) return stop; }
      if (appDir) { last = Date.now(); const own = await app(req, url, server); if (own) return own; }
      let search = url.search;
      if (appDir && folder && req.method === "GET" && url.pathname === "/session" && !url.searchParams.get("directory"))
        { url.searchParams.set("directory", folder); search = url.search; }
      const target = `127.0.0.1:${up}${url.pathname}${search}`;
      if ((req.headers.get("upgrade") || "").toLowerCase() === "websocket")
        return chatMode ? refused() : server.upgrade(req, { data: { target: `ws://${target}`, queue: [] } }) ? undefined : refused();
      const headers = new Headers(req.headers);
      for (const h of ["host", "cookie", "authorization", "accept-encoding"]) headers.delete(h);
      headers.set("authorization", basic);
      let body = req.body;
      if (history && req.method === "POST" && /^\/session\/[^/]+\/(message|prompt_async|command|shell)$/.test(url.pathname)) {
        body = await req.arrayBuffer();   // a prompt: the snapshot first, its words as the task's title
        let title = "";
        try {
          const b = JSON.parse(new TextDecoder().decode(body));
          title = url.pathname.endsWith("/shell") ? `!${b.command}` : url.pathname.endsWith("/command") ? `/${b.command} ${b.arguments || ""}`
            : b.parts?.find((x) => x.type === "text")?.text || "";
        } catch {}
        begin(title);
      }
      const r = await upstream(target.slice(target.indexOf("/")), { method: req.method, headers, body, redirect: "manual" });
      const out = new Headers(r.headers);
      out.delete("content-encoding"); out.delete("content-length");   // fetch has unpacked the body already
      if (appDir && (r.headers.get("content-type") || "").includes("text/html")) {   // the trimming on opencode's pages
        const html = (await r.text()).replace(/<\/body>/i, '<script src="/folderhand/inner.js" defer></script></body>');
        return new Response(html, { status: r.status, headers: out });
      }
      return new Response(appDir ? tracked(r.body) : r.body, { status: r.status, headers: out });
    },
    websocket: {   // the terminal in the page
      open(ws) {
        sockets++;
        const u = new WebSocket(ws.data.target, { headers: { authorization: basic } });
        u.binaryType = "arraybuffer";
        ws.data.up = u;
        u.onopen = () => { for (const m of ws.data.queue) u.send(m); ws.data.queue = []; };
        u.onmessage = (e) => ws.send(e.data);
        u.onclose = (e) => ws.close(e.code === 1005 ? 1000 : e.code, e.reason);
        u.onerror = () => ws.close(1011);
      },
      message(ws, m) { if (ws.data.up.readyState === 1) ws.data.up.send(m); else ws.data.queue.push(m); },
      close(ws) { sockets--; last = Date.now(); ws.data.up?.close(); },
    },
  });
}

// ── dispatch ──────────────────────────────────────────────────────────────────────────────────────────────────────
const usage = () => { console.error("usage: see the top of agent-tools.js"); process.exit(2); };
(async () => {
  if (cmd === "events" && sub === "tools") return eventsTools();
  if (cmd === "events" && sub === "render" && rest.length === 1) return eventsRender(rest[0]);
  if (cmd === "config" && sub && rest.length >= 2) return config(sub, rest[0], rest[1], rest.slice(2));
  if (cmd === "models" && sub) return models(sub, rest[0]);
  if (cmd === "local-check" && sub) {
    const why = await localProblem(sub);
    if (why) { console.log(why); process.exit(1); }
    return;
  }
  if (cmd === "providers") return providersList();
  if (cmd === "key-check") return keyCheck(false, sub);
  if (cmd === "key-save") return keyCheck(true, sub);
  if (cmd === "own-save") {
    const [address = "", key = ""] = fs.readFileSync(0, "utf8").split(/\r?\n/).map((l) => l.trim());
    return ownSave(address, key).then((r) => { if (!r.ok) { console.log(r.message); process.exit(1); } process.stdout.write(`${r.models.length}\n`); });
  }
  if (cmd === "web-door" && /^\d+$/.test(sub || "") && /^\d+$/.test(rest[0] || "")) return webDoor(Number(sub), Number(rest[0]));
  if (cmd === "folder" && sub === "check" && rest[0]) {
    const why = folderProblem(rest[0]);
    if (why) { console.log(why); process.exit(1); }
    return console.log(folderLabel(fs.realpathSync(rest[0])));
  }
  if (cmd === "folder" && sub === "where" && rest[0] && rest[1]) {
    let own, folder;
    try { own = fs.realpathSync(rest[0]); folder = fs.realpathSync(rest[1]); } catch { console.error("folder where: no such folder"); process.exit(2); }
    fs.mkdirSync(path.join(folder, state()), { recursive: true });
    return folderWhere(own, folder, rest.includes("--note"));
  }
  if (cmd === "history" && ["snap", "show", "undo"].includes(sub) && rest[0]) {
    const h = require("./agent-history.js");
    let folder;
    try { folder = fs.realpathSync(rest[0]); } catch { console.error(`history: no folder ${rest[0]}`); process.exit(2); }
    if (sub === "show") return h.show(folder);
    if (sub === "undo" && rest[1]) return h.undoCli(folder, rest[1]);
    if (sub === "snap" && ["start", "before", "after", "close"].includes(rest[1])) { h.snap(folder, rest[1], rest[2] || ""); return; }
  }
  if (cmd === "folder" && ["init", "lock", "unlock", "pull", "push"].includes(sub) && rest[0]) {
    let folder;
    try { folder = fs.realpathSync(rest[0]); } catch { console.error(`folder: no folder ${rest[0]}`); process.exit(2); }
    if (sub !== "init" && !fs.existsSync(path.join(folder, state()))) folderInit(folder);
    return { init: folderInit, lock: (f) => folderLock(f, rest.includes("--force")), unlock: folderUnlock, pull: folderPull, push: folderPush }[sub](folder);
  }
  usage();
})();
