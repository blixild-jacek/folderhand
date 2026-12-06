// Copyright (c) 2026 Jacek Garbuliński Blixild, blixild.com
// SPDX-License-Identifier: Apache-2.0
// portal-stub.js PORTFILE   on the Bun inside opencode (BUN_BE_BUN=1):
// a stand-in for the AI service portal's sign-in (ai-endpoint, portal/src/lib/connect.ts), for check.sh (step 27). A
// GET at /api/connect/token answers 405 as the real route does. /api/connect/authorize checks what the app sends as the
// portal does (the app, a provider, the computer's name, the way back exactly http://127.0.0.1:PORT/folderhand/connect/
// return, a state, an S256 challenge), and stands in for the provider's page too: it sends the browser straight back
// with a one-time code and the state, or with ?error=not_signed_in after /deny. /api/connect/token trades that code, with
// the verifier whose hash was the challenge, once, for the key (STUB_KEY, from the environment, never printed). /last
// is what the last authorize was sent (its query). Listens on a free port of 127.0.0.1, written to PORTFILE.
const fs = require("fs"), crypto = require("crypto");
const RETURN = /^http:\/\/127\.0\.0\.1:\d{4,5}\/folderhand\/connect\/return$/;
let issued = null, deny = false, last = {};
const server = Bun.serve({ hostname: "127.0.0.1", port: 0, async fetch(req) {
  const u = new URL(req.url), json = (o, status = 200) => Response.json(o, { status, headers: { "cache-control": "no-store" } });
  const q = Object.fromEntries(u.searchParams);
  if (u.pathname === "/api/connect/authorize") {
    last = q;
    if (q.app !== "folderhand" || !RETURN.test(q.return || "") || !/^[A-Za-z0-9_-]{22,128}$/.test(q.state || ""))
      return new Response(null, { status: 302, headers: { location: `http://127.0.0.1:${server.port}/connect` } });
    const back = new URL(q.return);
    if (!["google", "github"].includes(q.provider) || !q.name || !/^[A-Za-z0-9_-]{43}$/.test(q.challenge || "")) back.searchParams.set("error", "bad_request");
    else if (deny) { deny = false; back.searchParams.set("error", "not_signed_in"); }
    else { issued = { code: crypto.randomBytes(32).toString("base64url"), challenge: q.challenge }; back.searchParams.set("code", issued.code); }
    back.searchParams.set("state", q.state);
    return new Response(null, { status: 302, headers: { location: back.href } });
  }
  if (u.pathname === "/api/connect/token") {
    if (req.method !== "POST") return new Response(null, { status: 405 });
    const b = await req.json().catch(() => ({})), mine = issued;
    issued = null;   // (a code works once, whatever the verifier)
    const hash = typeof b.code_verifier === "string" ? crypto.createHash("sha256").update(b.code_verifier).digest("base64url") : "";
    if (!mine || b.code !== mine.code || hash !== mine.challenge) return json({ error: "invalid_grant" }, 400);
    return json({ key: process.env.STUB_KEY || "" });
  }
  if (u.pathname === "/deny") { deny = true; return json({ ok: true }); }
  if (u.pathname === "/last") return json(last);
  return new Response("not found", { status: 404 });
} });
fs.writeFileSync(process.argv[2], String(server.port));
