// Copyright (c) 2026 Jacek Garbuliński Blixild, blixild.com
// SPDX-License-Identifier: Apache-2.0
// win-carried-check.js PROJECT STUB_PORT   on Windows: a project carried from a Mac, with its Folderhand folder and the
// conversations had there (check.sh's person A's project, zipped and unzipped here), opened with the models on this
// computer alone: a stand-in on LM Studio's port (local-model-stub.js on 1234) answers. What a person would notice:
// Undo's first look drawn as a bar on the first-start page (10,000 small files added, so the look takes a while), the
// Mac's conversations listed and read back with each step's file as in the folder (never the sender's /Users/... path),
// a message into the Mac's latest conversation answered by the model chosen here (not "Model not found" for the Mac's
// service), Stop. PASS or FAIL per case. Run on opencode's Bun: BUN_BE_BUN=1 opencode.exe win-carried-check.js PROJECT 1234.
"use strict";
const fs = require("fs");
const path = require("path");
const { checker, startApp, opened, stateOf, send } = require("./win-door.js");
const [folder, stubPort] = [path.resolve(process.argv[2]), process.argv[3]];
const agent = path.join(folder, "Folderhand", ".folderhand", "agent");
const N = require(path.join(agent, "fallback-agent-names.js")).names();
const { check, done } = checker();

(async () => {
  fs.mkdirSync(N.AGENT_HOME, { recursive: true });
  fs.writeFileSync(path.join(N.AGENT_HOME, "settings"), "MODEL=check-stub PROVIDER=lm-studio PROVIDERS=local CONSOLE=0 BROWSER=1 SEARCH=0 LOCAL=0\n");
  const many = path.join(folder, "many");
  if (!fs.existsSync(many)) { fs.mkdirSync(many); for (let i = 0; i < 10000; i++) fs.writeFileSync(path.join(many, `${i}.txt`), `${i}\n`); }
  const [app, run] = await startApp(agent);
  check(!!run, "the app starts its door", run || "no page written");
  if (!run) { app.kill(); return done(); }
  const { get } = await opened(run);
  let bar = null, words = "";
  const st = await stateOf(get, ["ready", "failed"], (s) => {
    if (s.state === "starting" && s.progress) { bar = bar && bar[1] >= s.progress[1] && bar[0] >= s.progress[0] ? bar : s.progress; words = s.message; }
  }, 100);
  check(st.state === "ready", "ready, on the models on this computer", `${st.state} ${st.message || ""} ${stubPort === "1234" ? "" : "(stand-in not on 1234)"}`);
  check(!!bar && bar[1] >= 10000, "Undo's first look drawn as a bar while starting", `${JSON.stringify(bar)} ${words}`);
  const list = await get(`/session?directory=${encodeURIComponent(folder)}`).then((r) => r.json()).catch(() => []);
  check(Array.isArray(list) && list.length > 0, "the Mac's conversations listed", `${list.length} listed`);
  const steps = [];
  for (const s of list) {
    const back = await get(`/folderhand/chat/messages?session=${s.id}`).then((r) => r.json()).catch(() => ({}));
    for (const m of back.messages || []) for (const p of m.parts) if (p.type === "tool") steps.push(`${p.tool} ${p.what}`);
  }
  const leaked = steps.filter((l) => /\/Users\/|[A-Za-z]:\\Users\\/i.test(l));
  check(steps.length > 0 && !leaked.length, "the conversations' steps name files as in the folder, no sender's path", (leaked[0] || steps.slice(0, 3).join(" | ")) || "no steps");
  const latest = [...list].sort((a, b) => (b.time?.updated || 0) - (a.time?.updated || 0))[0] || {};
  const events = latest.id ? await send(get, "Say hello from Windows.", latest.id) : [];
  const errs = events.filter((e) => e.type === "error");
  check(events.some((e) => e.type === "text" && e.text.includes("LOCAL-STUB-OK")) && !errs.length, "the Mac's latest conversation carried on with the model chosen here",
    `${latest.title || latest.id} ${JSON.stringify(events.find((e) => e.type === "done") || {})} ${JSON.stringify(errs).slice(0, 160)}`);
  const stopped = await get("/folderhand/stop", { method: "POST" });
  await new Promise((ok) => { app.on("exit", ok); setTimeout(ok, 60000); });
  check(stopped.ok && app.exitCode !== null, "Stop, and the app ended", `${stopped.status} ${app.exitCode}`);
  done();
})().catch((e) => { check(false, "the check ran", e.stack || e.message); done(); });
