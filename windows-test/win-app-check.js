// Copyright (c) 2026 Jacek Garbuliński Blixild, blixild.com
// SPDX-License-Identifier: Apache-2.0
// win-app-check.js PROJECT STUB_PORT   on Windows: Folderhand's app from start to Stop, as a person would use it, with
// a stand-in for the model service on STUB_PORT (check.sh's local-model stand-in: answers "LOCAL-STUB-OK ... DONE").
// PROJECT is a project folder with the Folderhand folder unzipped into it (one folder: PROJECT is the work folder).
// Starts PROJECT/Folderhand/.folderhand/agent/launch.js app (no browser tab), then, as the browser would: the start's link and its
// cookie, the shell page once ready, a message in the chat and its answer streamed back, the folder's conversation
// list, the conversation read back, Undo's history of the task, Stop; the Folderhand folder out of the agent's reach;
// Folderhand copied into another project asks "Start fresh here?", the project renamed doesn't; then that nothing of
// it is left running. PASS or
// FAIL per case. Run on opencode's Bun: BUN_BE_BUN=1 opencode.exe win-app-check.js FOLDER PORT.
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawn, spawnSync } = require("child_process");
const [folder, stubPort] = [path.resolve(process.argv[2]), process.argv[3]];
const own = path.join(folder, "Folderhand"), agent = path.join(own, ".folderhand", "agent");
const N = require(path.join(agent, "fallback-agent-names.js")).names();
const results = [];
const check = (ok, name, got) => { const l = `${ok ? "PASS" : "FAIL"}  ${name}   <- ${String(got).replace(/\s+/g, " ").slice(0, 150)}`; results.push(l); console.log(l); };
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));

(async () => {
  // a person who chose Blixild AI's first model before; the stand-in plays the service
  fs.mkdirSync(N.AGENT_HOME, { recursive: true });
  const model = Object.keys(JSON.parse(fs.readFileSync(path.join(agent, "opencode.json"), "utf8")).provider.blixild.models)[0];
  fs.writeFileSync(path.join(N.AGENT_HOME, "settings"), `MODEL=${model} CONSOLE=0 BROWSER=1 SEARCH=0 LOCAL=0\n`);
  const startApp = async (agentDir) => {   // the app on a Folderhand folder; its run folder once its page is written
    const seen = new Set(fs.readdirSync(os.tmpdir()).filter((n) => n.startsWith("fallback-agent-run.")));
    const a = spawn(process.execPath, [path.join(agentDir, "launch.js"), "app"],
      { env: { ...process.env, BUN_BE_BUN: "1", FALLBACK_AGENT_NO_OPEN: "1", FALLBACK_AGENT_API_PORT: stubPort }, stdio: "ignore" });
    let r = "";
    for (let i = 0; i < 60 && !r; i++) {
      await sleep(500);
      r = fs.readdirSync(os.tmpdir()).find((n) => n.startsWith("fallback-agent-run.") && !seen.has(n) && fs.existsSync(path.join(os.tmpdir(), n, "page"))) || "";
    }
    return [a, r];
  };
  const opened = async (r) => {   // the start's link, its cookie, and a way to ask its door
    const l = fs.readFileSync(path.join(os.tmpdir(), r, "page"), "utf8").trim(), v = l.slice(0, l.indexOf("/", 8));
    const f = await fetch(l, { redirect: "manual" }), c = (f.headers.get("set-cookie") || "").split(";")[0];
    return (p, o = {}) => fetch(v + p, { ...o, headers: { cookie: c, ...(o.headers || {}) } });
  };
  const stateOf = async (g, until) => {
    let x = {};
    for (let i = 0; i < 120 && !until.includes(x.state); i++) { await sleep(1000); x = await g("/folderhand/status").then((r) => r.json()).catch(() => ({})); }
    return x;
  };
  const [app, run] = await startApp(agent);
  check(!!run, "the app starts its door", run || "no page written");
  if (!run) { app.kill(); return done(); }
  const link = fs.readFileSync(path.join(os.tmpdir(), run, "page"), "utf8").trim(), view = link.slice(0, link.indexOf("/", 8));
  const first = await fetch(link, { redirect: "manual" });
  const cookie = (first.headers.get("set-cookie") || "").split(";")[0];
  check(first.status === 303 && cookie.includes("="), "the start's link gives the cookie", first.status);
  const get = (p, o = {}) => fetch(view + p, { ...o, headers: { cookie, ...(o.headers || {}) } });
  let st = {};
  for (let i = 0; i < 120 && st.state !== "ready" && st.state !== "failed"; i++) { await sleep(1000); st = await get("/folderhand/status").then((r) => r.json()).catch(() => ({})); }
  check(st.state === "ready" && st.chat === true, "ready, in chat mode, after the quick check", JSON.stringify(st).slice(0, 140));
  const shell = await get(st.page || "/", { headers: { accept: "text/html", "sec-fetch-dest": "document" } });
  const html = await shell.text();
  check(shell.status === 200 && html.includes("shell.js"), "the shell page", `${shell.status} ${html.length} bytes`);
  const chat = await get("/folderhand/chat");
  check(chat.status === 200 && (await chat.text()).includes("/folderhand/chat/send"), "the chat page", chat.status);
  // a message, its answer streamed back
  const sent = await get("/folderhand/chat/send", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: "Say hello." }) });
  const events = [];
  if (sent.ok) {
    const reader = sent.body.getReader(), dec = new TextDecoder();
    const stop = Date.now() + 180000;
    for (let buf = ""; Date.now() < stop;) {
      const { value, done: end } = await reader.read();
      if (end) break;
      buf += dec.decode(value, { stream: true });
      for (let i; (i = buf.indexOf("\n\n")) >= 0; buf = buf.slice(i + 2)) try { events.push(JSON.parse(buf.slice(5, i))); } catch {}
    }
  }
  const said = events.filter((e) => e.type === "text").map((e) => e.text).join(" ");
  const session = (events.find((e) => e.type === "session") || {}).id || "";
  const end = events.find((e) => e.type === "done") || {};
  check(sent.ok && said.includes("LOCAL-STUB-OK") && end.code === 0, "a message answered through the sandbox", `${sent.status} said=${said.slice(0, 40)} end=${JSON.stringify(end)} ${JSON.stringify(events.filter((e) => e.type === "error")).slice(0, 200)}`);
  const list = await get(`/session?directory=${encodeURIComponent(folder)}`).then((r) => r.json()).catch(() => []);
  check(Array.isArray(list) && list.some((s) => s.id === session), "the conversation in the folder's list", `${list.length} listed, ${session}`);
  const back = await get(`/folderhand/chat/messages?session=${session}`).then((r) => r.json()).catch(() => ({}));
  const words = JSON.stringify(back.messages || []);
  check(words.includes("Say hello.") && words.includes("LOCAL-STUB-OK"), "the conversation read back", words.slice(0, 120));
  const hist = spawnSync(process.execPath, [path.join(agent, "fallback-agent-tools.js"), "history", "show", folder],
    { env: { ...process.env, ...N, BUN_BE_BUN: "1" }, encoding: "utf8" });
  check(/Say hello|No task has changed a file/.test(hist.stdout || ""), "Undo's history answers (this task changed no file)", (hist.stdout || hist.stderr || "").trim().split("\n")[0]);
  const stopped = await get("/folderhand/stop", { method: "POST" });
  check(stopped.ok, "Stop", stopped.status);
  await new Promise((ok) => { app.on("exit", ok); setTimeout(ok, 60000); });
  check(app.exitCode !== null, "the app ended after Stop", app.exitCode);
  let saved = []; try { saved = fs.readdirSync(path.join(folder, "Conversations")).filter((n) => n.endsWith(".md")); } catch {}
  check(saved.length > 0, "the conversation saved in the folder", saved.slice(-1)[0] || "none");
  // Undo, the safety net on Windows (MXC can't forbid deletes in the folder): a task that
  // deletes a file from inside the sandbox, then Undo brings it back.
  const H = (...a) => spawnSync(process.execPath, [path.join(agent, "fallback-agent-tools.js"), "history", ...a],
    { env: { ...process.env, ...N, BUN_BE_BUN: "1" }, encoding: "utf8" });
  const notes = path.join(folder, "notes.txt"), was = fs.readFileSync(notes, "utf8");
  H("snap", folder, "start"); H("snap", folder, "before", "Delete the notes");
  const del = spawnSync(process.execPath, [path.join(agent, "fallback-agent-win.js"), process.execPath, "-e", "require('fs').unlinkSync('notes.txt'); console.log('deleted')"],
    { env: { ...process.env, BUN_BE_BUN: "1", FALLBACK_AGENT_ROOT: folder, FALLBACK_AGENT_EXEC: "1", FALLBACK_AGENT_API_PORT: stubPort }, encoding: "utf8" });
  H("snap", folder, "after");
  check(!fs.existsSync(notes) && /deleted/.test(del.stdout || ""), "the agent can delete a file in the folder (MXC allows it)", (del.stdout || del.stderr || "").trim().slice(0, 80));
  const plan = H("show", folder), id = ((plan.stdout || "").match(/task (\S+)\s*$/) || [])[1];
  const undone = id ? H("undo", folder, id) : { stdout: "no task to undo", stderr: "" };
  check(fs.existsSync(notes) && fs.readFileSync(notes, "utf8") === was, "Undo brings the deleted file back", ((plan.stdout || "").split("\n")[0] + " / " + (undone.stdout || undone.stderr || "")).trim().slice(0, 140));
  // The Folderhand folder is the app's, not the work: a write there from inside the sandbox is refused.
  const plant = spawnSync(process.execPath, [path.join(agent, "fallback-agent-win.js"), process.execPath, "-e",
    "try { require('fs').writeFileSync('Folderhand/planted.cmd', 'x'); console.log('written') } catch (e) { console.log(e.code || e.message) }"],
    { env: { ...process.env, BUN_BE_BUN: "1", FALLBACK_AGENT_ROOT: folder, FALLBACK_AGENT_EXEC: "1", FALLBACK_AGENT_API_PORT: stubPort }, encoding: "utf8" });
  check(!fs.existsSync(path.join(own, "planted.cmd")) && !/written/.test(plant.stdout || ""), "the agent can't write in the Folderhand folder", (plant.stdout || plant.stderr || "").trim().slice(0, 80));
  // Folderhand copied into another project asks first; yes starts it there. The same project renamed starts quietly.
  const other = path.join(path.dirname(folder), `${path.basename(folder)} 2`);
  fs.rmSync(other, { recursive: true, force: true }); fs.mkdirSync(other);
  fs.cpSync(own, path.join(other, "Folderhand"), { recursive: true });
  let [capp, crun] = await startApp(path.join(other, "Folderhand", ".folderhand", "agent")), cs = {}, fresh = 0, cs2 = {};
  if (crun) {
    const g = await opened(crun);
    cs = await stateOf(g, ["copy", "ready", "failed"]);
    fresh = (await g("/folderhand/fresh", { method: "POST" })).status;
    cs2 = await stateOf(g, ["ready", "failed", "setup"]);
    await g("/folderhand/stop", { method: "POST" });
    await new Promise((ok) => { capp.on("exit", ok); setTimeout(ok, 60000); });
  }
  check(cs.state === "copy" && (cs.message || "").includes(folder) && fresh === 200 && cs2.state === "ready" && fs.existsSync(path.join(other, ".folderhand", "project-id")),
    "Folderhand copied into another project asks where it was last used, then starts there", `${cs.state} ${fresh} ${cs2.state} ${(cs.message || "").slice(0, 80)}`);
  const renamed = `${other} renamed`;
  fs.rmSync(renamed, { recursive: true, force: true }); fs.renameSync(other, renamed);
  let [rapp, rrun] = await startApp(path.join(renamed, "Folderhand", ".folderhand", "agent")), rs = {};
  if (rrun) {
    const g = await opened(rrun);
    rs = await stateOf(g, ["copy", "ready", "failed"]);
    await g("/folderhand/stop", { method: "POST" });
    await new Promise((ok) => { rapp.on("exit", ok); setTimeout(ok, 60000); });
  }
  check(rs.state === "ready", "the project renamed, Folderhand in it, starts without asking", rs.state);
  fs.rmSync(renamed, { recursive: true, force: true });
  await sleep(3000);
  const left = spawnSync("tasklist", ["/FI", "IMAGENAME eq wxc-exec.exe", "/NH"], { encoding: "utf8" }).stdout;
  check(!/wxc-exec/i.test(left), "nothing left running in the sandbox", left.trim().slice(0, 80));
  done();
})().catch((e) => { check(false, "the check ran", e.stack || e.message); done(); });
function done() { console.log(`${results.filter((l) => l.startsWith("PASS")).length} of ${results.length} passed`); setTimeout(() => process.exit(0), 500); }
