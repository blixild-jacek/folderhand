// Copyright (c) 2026 Jacek Garbuliński Blixild, blixild.com
// SPDX-License-Identifier: Apache-2.0
// portal-stub.js PORTFILE   on the Bun inside opencode (BUN_BE_BUN=1):
// a stand-in for the AI service portal's sign-in (its connect API: ai-endpoint, portal/src/lib/connect.ts), for check.sh
// (step 27) and windows-test/win-app-check.js. A GET at /api/connect/start answers 405 as the real route does; a POST
// starts a connection (its answer as the portal's); a poll answers pending, denied, or the key once (STUB_KEY, from the
// environment, never printed). The person's buttons are /approve and /deny; /foreign makes the next start name a page on
// another site, which the door must refuse to open. Listens on a free port of 127.0.0.1, written to PORTFILE.
const fs = require("fs");
const DEVICE = "stub-device-code-0123456789abcdef";
let state = "pending", taken = false, foreign = false;
const server = Bun.serve({ hostname: "127.0.0.1", port: 0, async fetch(req) {
  const u = new URL(req.url), json = (o, status = 200) => Response.json(o, { status, headers: { "cache-control": "no-store" } });
  if (u.pathname === "/api/connect/start") {
    if (req.method !== "POST") return new Response(null, { status: 405 });
    const b = await req.json().catch(() => ({}));
    if (b.app !== "folderhand" || typeof b.name !== "string" || !b.name) return json({ error: "unknown_app" }, 400);
    state = "pending"; taken = false;
    const site = foreign ? "http://example.invalid" : `http://127.0.0.1:${server.port}`;
    foreign = false;
    return json({ device_code: DEVICE, user_code: "BCDFGHJK", app: "Folderhand", expires_in: 600, interval: 2,
      verification_uri: `${site}/connect?code=BCDFGHJK` });
  }
  if (u.pathname === "/api/connect/poll") {
    const b = await req.json().catch(() => ({}));
    if (b.device_code !== DEVICE || taken) return json({ status: "expired" });
    if (state === "denied") return json({ status: "denied" });
    if (state === "approved") { taken = true; return json({ status: "approved", key: process.env.STUB_KEY || "" }); }
    return json({ status: "pending" });
  }
  if (u.pathname === "/approve") { state = "approved"; return json({ ok: true }); }
  if (u.pathname === "/deny") { state = "denied"; return json({ ok: true }); }
  if (u.pathname === "/foreign") { foreign = true; return json({ ok: true }); }
  return new Response("not found", { status: 404 });
} });
fs.writeFileSync(process.argv[2], String(server.port));
