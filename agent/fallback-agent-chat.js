// Copyright (c) 2026 Jacek Garbuliński Blixild, blixild.com
// SPDX-License-Identifier: Apache-2.0
// fallback-agent-chat.js   Folderhand's own chat, for Windows: what the browser view's chat column shows where opencode's
// page can't be reached. Under Windows' sandbox (MXC) with the filter as its only way out, nothing outside can reach a
// server inside, not even another program inside (tested 30 Nov 2026), so opencode's own web view can't be used there;
// each message is one task instead: `opencode run --format json` through the runner (fallback-agent-win.js), inside
// the same walls, its steps streamed to the page as they come.
// The door (fallback-agent-tools.js web-door) passes the shell's and the page's requests here (chatApi); the
// conversations are opencode's own, read outside the sandbox from its database (session list, export), so the left
// column, the saved Conversations/ pages and Undo work as on a Mac.
//   GET  /session?directory=...      the folder's conversations, as opencode's own /session answers (the shell's list)
//   GET  /folderhand/chat            the page (web/chat.html)
//   GET  /folderhand/chat/messages?session=ID   one conversation's messages, plain
//   POST /folderhand/chat/send {session, text}  a message: the task's steps as server-sent events, its end last
//   POST /folderhand/chat/stop       ends the task under way
"use strict";
const { spawn } = require("child_process");

// One message's parts as the page shows them: the agent's words, and each step it took (a command, a file it read or
// changed) in a line, its paths as in the folder (at: the door's inFolderPaths for the message), so a conversation
// brought from someone else's computer doesn't show their paths and user name (5 Dec 2026).
function partView(part, at = { named: (f) => f, unrooted: (s) => s }) {
  if (part.type === "text" && (part.text || "").trim()) return { type: "text", text: part.text };
  if (part.type === "tool") {
    const s = part.state || {}, given = s.input || {};
    const what = given.filePath ? at.named(String(given.filePath)) : at.unrooted(String(given.command || given.pattern || given.url || ""));
    return { type: "tool", tool: part.tool, status: s.status || "", what: what.slice(0, 200),
      error: s.status === "error" ? at.unrooted(String(s.error || "")).slice(0, 300) : "" };
  }
  return null;
}

function chatApi({ folder, runner, opencode, begin, after, json, asset, env, paths }) {
  let task = null;   // the task under way: one at a time, as the folder's conversations are one database
  const sessions = () => {
    const r = opencode(folder, ["session", "list", "--format", "json"]);
    let rows = [];
    try { rows = JSON.parse(r.stdout || "[]"); } catch {}
    const same = (d) => { try { return require("fs").realpathSync(d) === folder; } catch { return d === folder; } };
    return rows.filter((s) => same(s.directory || "")).map((s) => ({ id: s.id, title: s.title || "New conversation", time: { updated: s.updated || 0 } }));
  };
  return async function (p, req, url) {
    if (p === "/session" && req.method === "GET") return json(sessions());
    if (p === "/folderhand/chat" && req.method === "GET") return asset("chat.html", "text/html; charset=utf-8");
    if (p === "/folderhand/chat/messages" && req.method === "GET") {
      const id = url.searchParams.get("session") || "";
      if (!/^ses_[A-Za-z0-9]+$/.test(id) || !sessions().some((s) => s.id === id)) return json({ error: "No such conversation in this folder." }, 404);
      let data;
      try { data = JSON.parse(opencode(folder, ["export", id]).stdout); } catch { return json({ error: "The conversation didn't read." }, 500); }
      return json({ title: data.info?.title || "", busy: !!task, messages: (data.messages || []).map((m) => ({
        role: m.info?.role || "", parts: (m.parts || []).map((x) => partView(x, paths(m))).filter(Boolean) })).filter((m) => m.parts.length) });
    }
    if (p === "/folderhand/chat/stop" && req.method === "POST") { if (task) task.stop(); return json({ ok: true }); }
    if (p === "/folderhand/chat/send" && req.method === "POST") {
      if (task) return json({ error: "The agent is still working on the last message." }, 409);
      const b = await req.json().catch(() => ({}));
      const text = String(b.text || "").trim(), id = String(b.session || "");
      if (!text) return json({ error: "Say what you need first." }, 400);
      if (id && !/^ses_[A-Za-z0-9]+$/.test(id)) return json({ error: "No such conversation." }, 400);
      begin(text);   // the folder's snapshot before the task (Undo), its words as the task's title
      // Without the door's password: `opencode run` given one answers "Session not found" (29 Nov 2026 on a Mac, again
      // here 30 Nov), and a task needs no server.
      const taskEnv = { ...env, FALLBACK_AGENT_ROOT: folder, FALLBACK_AGENT_STDIN_STOP: "1", FALLBACK_AGENT_SETTINGS: "1", BUN_BE_BUN: "1" };
      delete taskEnv.OPENCODE_SERVER_PASSWORD;
      const child = spawn(process.execPath, [runner, "run", "--format", "json", ...(id ? ["-s", id] : []), text],
        { env: taskEnv, stdio: ["pipe", "pipe", "pipe"], windowsHide: true });
      let stopped = false;
      task = { stop: () => { stopped = true; try { child.stdin.end(); } catch {} } };
      const enc = new TextEncoder();
      const stream = new ReadableStream({
        start(c) {
          const send = (o) => { try { c.enqueue(enc.encode(`data: ${JSON.stringify(o)}\n\n`)); } catch {} };
          let buf = "", err = "", session = id;
          child.stdout.on("data", (d) => {
            buf += d;
            for (let i; (i = buf.indexOf("\n")) >= 0; buf = buf.slice(i + 1)) {
              let e; try { e = JSON.parse(buf.slice(0, i)); } catch { continue; }
              if (e.sessionID && e.sessionID !== session) { session = e.sessionID; send({ type: "session", id: session }); }
              const v = partView(e.part || {}, paths());
              if (v && (v.type === "text" || ["completed", "error"].includes(v.status))) send(v);
              else if (e.type === "error") send({ type: "error", message: String(e.error?.data?.message || e.error?.message || JSON.stringify(e.error || e)).slice(0, 400) });
            }
          });
          child.stderr.on("data", (d) => { err = (err + d).slice(-2000); });
          child.on("close", (code) => {
            task = null;
            after();
            if (code && !stopped) send({ type: "error", message: err.trim().split("\n").filter(Boolean).slice(-3).join(" ") || `The task ended with code ${code}.` });
            send({ type: "done", code, stopped, session });
            try { c.close(); } catch {}
          });
        },
        cancel() { /* the page went away: the task carries on and is saved; the page reads it back */ },
      });
      return new Response(stream, { headers: { "content-type": "text/event-stream", "cache-control": "no-store" } });
    }
    return undefined;
  };
}

module.exports = { chatApi, partView };
