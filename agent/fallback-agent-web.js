// Copyright (c) 2026 Jacek Garbuliński Blixild, blixild.com
// SPDX-License-Identifier: Apache-2.0
// fallback-agent-web.js   the agent's web search command (shims/web runs it on the Bun inside opencode): a search of the
// web, or one page's text, for the agent. It runs in the sandbox like any command of the agent's and reaches the network only through the filter:
//   - in the kit, Blixild AI's /v1/search and /v1/fetch on the filter's model route, which adds the person's key (the
//     sandbox holds a placeholder); each answered call billed to their account, a refusal free. The filter passes them only where the person turned web search on in the
//     folder's settings, and a page only if a search returned it or the person allows it (fallback-agent-net.js --web);
//   - in a setup with a search pool of its own engine keys (BLIXILD_SEARCH_POOL; not in the kit), that pool, so the
//     agent has one command in both setups.
//
//   web search "QUERY"           the results: each one's title, address and the passages an engine picked
//   web read URL [--out FILE]    the page's text as Markdown, printed, or saved as a new file (never replacing one)
//
// Exit 1 with the reason, in plain words, when nothing came back; a refusal says that nothing was billed.

const fs = require("fs");
const path = require("path");

const USAGE = 'usage: web search "QUERY"   |   web read URL [--out FILE]';
const fail = (msg) => { console.error(`web: ${msg}`); process.exit(1); };
const FREE = "nothing was billed";

const args = process.argv.slice(2);
if (!args.length || args[0] === "-h" || args[0] === "--help") { console.log(USAGE); process.exit(args.length ? 0 : 1); }
const verb = args[0], opts = {}, words = [];
for (let i = 1; i < args.length; i++) {
  if (args[i] === "--out") { if (i + 1 >= args.length) fail(`--out needs a file\n${USAGE}`); opts.out = args[++i]; }
  else words.push(args[i]);
}
if (!["search", "read"].includes(verb)) fail(`no such command "${verb}"\n${USAGE}`);
const what = words.join(" ").trim();
if (!what) fail(`${verb === "search" ? "no query" : "no address"}\n${USAGE}`);
if (verb === "search" && opts.out) fail("--out is for web read");
if (verb === "read" && words.length !== 1) fail(`one address at a time\n${USAGE}`);
// Before anything is asked of the service: a page read for a file that then can't be written would be billed and lost.
if (opts.out && fs.existsSync(opts.out)) fail(`${opts.out} already exists: give another --out (${FREE})`);

const pool = process.env.BLIXILD_SEARCH_POOL, base = process.env.BLIXILD_API_BASE, key = process.env.BLIXILD_API_KEY;
if (!pool && (!base || !key)) fail("web search needs a Blixild AI key, and this folder isn't using Blixild AI now (it is set to the models on this Mac or another AI service; Settings, or `zsh start settings`, changes that); nothing was billed");

// The service's refusals, said plainly (only a 200 is billed). The filter's own come first: they never left this Mac.
function refusal(status, data) {
  const e = (data && data.error) || {}, said = e.message || (typeof data === "string" ? data.trim() : "");
  const thing = verb === "search" ? "web search" : "page reading";
  if (e.code === "web_search_off") return `web search is off in this folder's settings (the person can turn it on with: zsh start settings); ${FREE}`;
  if (e.code === "page_not_allowed" || (status === 403 && /^Forbidden/.test(said)))   // the filter's (the pool's in plain text)
    return `that page wasn't read (${said.replace(/^Forbidden: /, "")}): only a public address a search returned, or one the person allows, can be read; ${FREE}`;
  if (status === 503) return `${thing} isn't open yet; ${FREE}`;
  if (status === 403) return `${thing} isn't open for this key yet; ${FREE}`;
  if (status === 401) return `the key was refused (401); ${FREE}`;
  if (status === 422) return `the account has no credit left: top it up, then try again; ${FREE}`;
  if (status === 429) return `too many searches at once: try again in a moment; ${FREE}`;
  if (status === 502) return verb === "search" ? `no search engine could answer: try again later; ${FREE}`
    : `the page couldn't be read (it may be unreachable or not a web page); ${FREE}`;
  if (status === 400) return `the service refused it${said ? `: ${said}` : ""}; ${FREE}`;
  return `the service answered ${status}${said ? `: ${said}` : ""}`;
}

async function call() {
  let r, text;
  try {
    if (pool) {
      const q = verb === "search" ? `search?q=${encodeURIComponent(what)}` : `fetch?url=${encodeURIComponent(what)}`;
      r = await fetch(`${pool.replace(/\/+$/, "")}/${q}`, { signal: AbortSignal.timeout(300000) });
    } else {
      r = await fetch(`${base.replace(/\/+$/, "")}/${verb === "search" ? "search" : "fetch"}`, {
        method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
        body: JSON.stringify(verb === "search" ? { query: what } : { url: what }), signal: AbortSignal.timeout(120000) });
    }
    text = await r.text();
  } catch (e) { fail(`the service didn't answer (${e.name}); ${FREE}`); }
  let data;
  try { data = JSON.parse(text); } catch { data = text; }
  if (r.status !== 200) fail(refusal(r.status, data));
  return data;
}

(async () => {
  const data = await call();
  if (verb === "search") {
    const results = (data && data.results) || [];
    if (!results.length) fail(pool ? `no search engine answered (${JSON.stringify(data.tried || [])})` : "no results came back");
    results.forEach((x, i) => {
      console.log(`${i + 1}. ${x.title || "(no title)"}\n   ${x.url}`);
      if (x.text) console.log(`   ${String(x.text).replace(/\s+/g, " ").trim()}`);
      console.log();
    });
    console.log("To read one of these pages: web read URL");
    return;
  }
  const page = data && typeof data === "object" ? data : {};
  if (!page.text) fail(pool ? `no engine could read the page (${JSON.stringify(page.tried || [])})` : "the answer had no text in it");
  const out = `# ${page.title || what}\n\n${what}\n\n${page.text}\n`;
  if (!opts.out) { process.stdout.write(out); return; }
  fs.mkdirSync(path.dirname(path.resolve(opts.out)), { recursive: true });
  try { fs.writeFileSync(opts.out, out, { flag: "wx" }); }
  catch (e) { fail(e.code === "EEXIST" ? `${opts.out} already exists: give another --out` : `couldn't save ${opts.out} (${e.code || e.message})`); }
  console.log(opts.out);
})();
