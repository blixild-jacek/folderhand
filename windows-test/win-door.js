// Copyright (c) 2026 Jacek Garbuliński Blixild, blixild.com
// SPDX-License-Identifier: Apache-2.0
// win-door.js   on Windows: what the Windows checks (win-app-check.js, win-carried-check.js) do as the browser would with
// Folderhand's app: start it on a Folderhand folder, open its link for the cookie, ask its door, read a sent message's
// events; and their PASS or FAIL lines. Run on opencode's Bun, beside the checks.
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawn } = require("child_process");

const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
// The checks' lines, PASS or FAIL per case, and the count at the end.
function checker() {
  const results = [];
  const check = (ok, name, got) => { const l = `${ok ? "PASS" : "FAIL"}  ${name}   <- ${String(got).replace(/\s+/g, " ").slice(0, 150)}`; results.push(l); console.log(l); };
  const done = () => { console.log(`${results.filter((l) => l.startsWith("PASS")).length} of ${results.length} passed`); setTimeout(() => process.exit(0), 500); };
  return { check, done };
}
// The app on a Folderhand folder (FOLDER/Folderhand/.folderhand/agent): [the process, its run folder once its page is
// written, or ""]. env: what else it gets (the stand-in's port for the service). program: what starts it, when not its
// launcher on this Bun (win-launcher-check.js: Folderhand.exe).
async function startApp(agentDir, env = {}, program = [process.execPath, path.join(agentDir, "launch.js"), "app"]) {
  const run = `${require(path.join(agentDir, "agent-names.js")).names().AGENT_RUN}.`;   // its run folders: AGENT_RUN.*
  const seen = new Set(fs.readdirSync(os.tmpdir()).filter((n) => n.startsWith(run)));
  const a = spawn(program[0], program.slice(1),
    { env: { ...process.env, BUN_BE_BUN: "1", FOLDERHAND_NO_OPEN: "1", ...env }, stdio: "ignore" });
  let r = "";
  for (let i = 0; i < 60 && !r; i++) {
    await sleep(500);
    r = fs.readdirSync(os.tmpdir()).find((n) => n.startsWith(run) && !seen.has(n) && fs.existsSync(path.join(os.tmpdir(), n, "page"))) || "";
  }
  return [a, r];
}
// The start's link and its cookie: { get (a request to its door, with the cookie), status (the link's answer), cookie }.
async function opened(run) {
  const l = fs.readFileSync(path.join(os.tmpdir(), run, "page"), "utf8").trim(), v = l.slice(0, l.indexOf("/", 8));
  const f = await fetch(l, { redirect: "manual" }), cookie = (f.headers.get("set-cookie") || "").split(";")[0];
  return { get: (p, o = {}) => fetch(v + p, { ...o, headers: { cookie, ...(o.headers || {}) } }), status: f.status, cookie };
}
// The door's status until it is in one of the states named (2 minutes at most); seen(status) for each answer.
async function stateOf(get, until, seen = () => {}, every = 1000) {
  let x = {};
  for (const stop = Date.now() + 120000; Date.now() < stop && !until.includes(x.state);) {
    await sleep(every);
    x = await get("/folderhand/status").then((r) => r.json()).catch(() => ({}));
    seen(x);
  }
  return x;
}
// A sent message's events, as the chat page reads them (3 minutes at most).
async function streamed(res) {
  const events = [];
  if (!res.ok) return events;
  const reader = res.body.getReader(), dec = new TextDecoder();
  for (let buf = "", stop = Date.now() + 180000; Date.now() < stop;) {
    const { value, done: end } = await reader.read();
    if (end) break;
    buf += dec.decode(value, { stream: true });
    for (let i; (i = buf.indexOf("\n\n")) >= 0; buf = buf.slice(i + 2)) try { events.push(JSON.parse(buf.slice(5, i))); } catch {}
  }
  return events;
}
// A message sent to the chat (into the conversation ID, or a new one): its events.
const send = async (get, text, session = "") => streamed(await get("/folderhand/chat/send",
  { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(session ? { text, session } : { text }) }));

module.exports = { sleep, checker, startApp, opened, stateOf, streamed, send };
