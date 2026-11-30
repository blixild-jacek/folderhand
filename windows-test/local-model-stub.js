// Copyright (c) 2026 Jacek Garbuliński Blixild, blixild.com
// SPDX-License-Identifier: Apache-2.0
// local-model-stub.js [PORT]   on the Bun inside opencode (BUN_BE_BUN=1):
// a stand-in local model server (LM Studio's port), for check.sh (step 16) and windows-test/win-app-check.js: lists two models, one with an 8k context in
// LM Studio's own list, and answers every chat with a fixed text, streamed the way OpenAI-compatible servers stream.
// Writes each request's path to STUB_LOG.
const fs = require("fs");
const port = Number(process.argv[2] || 1234), log = process.env.STUB_LOG, text = "LOCAL-STUB-OK\n\nDONE";
Bun.serve({ hostname: "127.0.0.1", port, async fetch(req) {
  const u = new URL(req.url);
  if (log) fs.appendFileSync(log, `${req.method} ${u.pathname}\n`);
  if (u.pathname === "/v1/models") return Response.json({ object: "list", data: [{ id: "check-stub", object: "model" }, { id: "short-stub", object: "model" }] });
  if (u.pathname === "/api/v0/models") return Response.json({ data: [{ id: "check-stub", max_context_length: 131072 }, { id: "short-stub", max_context_length: 8192 }] });
  if (u.pathname !== "/v1/chat/completions") return new Response("not found", { status: 404 });
  const body = await req.json().catch(() => ({}));
  const base = { id: "c1", object: "chat.completion.chunk", created: Math.floor(Date.now() / 1000), model: "check-stub" };
  if (!body.stream) return Response.json({ ...base, object: "chat.completion", choices: [{ index: 0, message: { role: "assistant", content: text }, finish_reason: "stop" }], usage: { prompt_tokens: 1, completion_tokens: 3, total_tokens: 4 } });
  const chunks = [{ ...base, choices: [{ index: 0, delta: { role: "assistant", content: text }, finish_reason: null }] },
    { ...base, choices: [{ index: 0, delta: {}, finish_reason: "stop" }], usage: { prompt_tokens: 1, completion_tokens: 3, total_tokens: 4 } }];
  return new Response(chunks.map((c) => `data: ${JSON.stringify(c)}\n\n`).join("") + "data: [DONE]\n\n",
    { headers: { "content-type": "text/event-stream" } });
} });
