// Copyright (c) 2026 Jacek Garbuliński Blixild, blixild.com
// SPDX-License-Identifier: Apache-2.0
// The AI providers besides Blixild AI, as one module, loaded by
// the network filter (fallback-agent-net.js: which paths of which service pass, and how its key goes in) and by the
// agent's tools (fallback-agent-tools.js: testing a key, listing a provider's models, opencode's settings), both on the
// Bun inside opencode. What each provider is lives in providers.json beside this file; nothing about a provider is
// written anywhere else.
//
//   require("./fallback-agent-providers.js")
//     .providers           id -> its catalog entry (providers.json)
//     .keyItem(id)         the Keychain item a provider's key is kept in: NAME-ID, from AGENT_KEY_PREFIX (the Blixild AI key keeps its own item)
//     .keyVar(id)          the environment variable the filter and the tools read that key from: FOLDERHAND_KEY_ID
//                          (set for those two programs alone; the sandbox never sees it)
//     .authHeaders(p, key) the headers that carry a key to provider p
//     .authNames           every header name an agent's own request could carry a key in (the filter drops them all)
//     .bodyRefusal(obj)    why a request body may not pass to a provider, or null: only the agent's own tools (functions),
//                          never a provider's server-side tool (web search or fetch, code execution, MCP, plugins), which
//                          would have the provider's servers reach any address for the agent, outside the filter's dialog
//     .normalPath(path)    a request path as a server would see it: decoded, dot segments and empty segments dropped
//     .pathAllowed(p, up)  whether the upstream path may pass (p.paths)
//     .baseOf(id)          the address of a provider's service: the catalog's, or, for check.sh, a stand-in on this
//                          Mac when FALLBACK_AGENT_PROVIDER_PORT_ID names its port (plain HTTP, same path, still a key)
//     .listModels(id, key) the text models a provider lists for a key: { ok, models: [{ id, name }] } or { ok: false, message }

const fs = require("fs");
const path = require("path");

const catalog = JSON.parse(fs.readFileSync(path.join(__dirname, "providers.json"), "utf8"));
// No prototype: an id such as "constructor" or "__proto__" is no provider (a lookup on a plain object would find one).
const providers = Object.assign(Object.create(null), catalog.providers);
for (const [id, p] of Object.entries(providers)) {
  if (!/^[a-z][a-z0-9]*$/.test(id) || !/^https:\/\/[a-z0-9.-]+(\/[A-Za-z0-9._/-]*)?$/.test(p.base) ||
      !["bearer", "x-api-key", "x-goog-api-key"].includes(p.auth) || !Array.isArray(p.paths) || !p.paths.length)
    throw new Error(`providers.json: ${id} is not a usable entry`);
}

function baseOf(id) {
  // The stand-in only with the check's own switch (FALLBACK_AGENT_YES): a person's start never has it set, so a stray
  // variable could not send their key in plain HTTP to a port the agent listens on.
  const p = providers[id], port = process.env.FALLBACK_AGENT_YES === "1" && process.env[`FALLBACK_AGENT_PROVIDER_PORT_${id.toUpperCase()}`];
  return /^\d{4,5}$/.test(port || "") ? `http://127.0.0.1:${port}${new URL(p.base).pathname.replace(/\/+$/, "")}` : p.base;
}
const keyVar = (id) => `FOLDERHAND_KEY_${id.toUpperCase()}`;
const keyItem = (id) => `${process.env.AGENT_KEY_PREFIX || "agent-"}${id}`;   // fallback-agent-env.zsh's AGENT_KEY_PREFIX
// (OpenAI's organization and project headers too: they could bill another project the key can reach.)
const authNames = ["authorization", "proxy-authorization", "x-api-key", "x-goog-api-key", "api-key", "openai-organization", "openai-project"];
function authHeaders(p, key) {
  if (p.auth === "bearer") return { Authorization: `Bearer ${key}` };
  return { [p.auth]: key };
}
function normalPath(p) {
  let s = p.split("?")[0];
  for (let i = 0; i < 3; i++) {
    let d;
    try { d = decodeURIComponent(s); } catch { break; }
    if (d === s) break;
    s = d;
  }
  const parts = [];
  for (const seg of s.replace(/\\/g, "/").split("/")) {
    if (seg === "..") parts.pop();
    else if (seg && seg !== ".") parts.push(seg);
  }
  return "/" + parts.join("/");
}
// What the agent may ask a provider's model to do: call the agent's own functions. A provider's server-side tools (OpenAI's
// web_search and mcp, Anthropic's web_fetch and mcp_servers, Gemini's google_search and url_context, OpenRouter's web
// plugin and ":online" models) make the provider's servers read any address, so data could leave that way without the
// question the filter asks of any other site; they are refused, and so are tool shapes this doesn't know.
const SERVER_SIDE = ["mcp_servers", "plugins", "web_search_options", "container", "connectors", "server_tools", "tool_resources", "skills"];
function bodyRefusal(obj) {
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return "the request isn't a JSON object";
  for (const k of SERVER_SIDE) if (k in obj) return `"${k}" has the provider's servers reach out for the agent`;
  if (typeof obj.model === "string" && /:online$/.test(obj.model)) return `the model "${obj.model}" searches the web by itself`;
  if (obj.tools !== undefined) {
    if (!Array.isArray(obj.tools)) return "tools isn't a list";
    for (const t of obj.tools) {
      if (!t || typeof t !== "object" || Array.isArray(t)) return "a tool isn't an object";
      if (t.type === "function" || t.type === "custom") continue;      // OpenAI's and Anthropic's typed functions
      if (t.type !== undefined) return `the provider's own tool "${t.type}"`;
      const keys = Object.keys(t);
      if (t.input_schema !== undefined) continue;                      // Anthropic's own (custom) tool, whatever else it says (eager_input_streaming, ...)
      if (keys.length && keys.every((k) => k === "functionDeclarations" || k === "function_declarations")) continue;   // Gemini's
      return `the provider's own tool "${keys.find((k) => k !== "functionDeclarations" && k !== "function_declarations") || "unknown"}"`;
    }
  }
  return null;
}
// The request path as written must equal its normal form: a path with dot segments, doubled slashes or %-coding is
// refused, not read as one that would pass.
function pathAllowed(p, upstream) {
  const bare = upstream.split("?")[0];
  return normalPath(upstream) === bare && p.paths.some((re) => new RegExp(re).test(bare));
}

// A provider's text models for a key, asked outside the sandbox (the key never goes in): { ok, models } or { ok: false,
// message }. Its models' ids kept and dropped by the catalog's regexes; a Google model counts when it can generate content.
async function listModels(id, key) {
  const p = providers[id], m = p.models, url = new URL(baseOf(id).replace(/\/+$/, "") + m.list.path);
  let r;
  try {   // (redirect: error: a key is never sent on to another host)
    r = await fetch(url, { headers: { ...authHeaders(p, key), ...(m.list.headers || {}) }, redirect: "error", signal: AbortSignal.timeout(20000) });
  } catch (e) { return { ok: false, message: `${p.name} didn't answer (${e.name})` }; }
  if (r.status === 401 || r.status === 403) return { ok: false, message: `${p.name} refused the key (${r.status})` };
  if (r.status !== 200) return { ok: false, message: `${p.name} answered ${r.status}` };
  let data;
  try { data = await r.json(); } catch { return { ok: false, message: `${p.name} answered in a form this doesn't know` }; }
  let found;
  if (m.list.shape === "google") {
    found = (data.models || []).filter((x) => (x.supportedGenerationMethods || []).includes("generateContent"))
      .map((x) => ({ id: String(x.name || "").replace(/^models\//, ""), name: x.displayName }));
  } else found = (data.data || []).map((x) => ({ id: x.id, name: x.display_name }));
  const keep = new RegExp(m.keep), drop = new RegExp(m.drop);
  const models = found.filter((x) => typeof x.id === "string" && /^[A-Za-z0-9._:/-]{1,120}$/.test(x.id) && keep.test(x.id) && !drop.test(x.id))
    .map((x) => ({ id: x.id, name: x.name || x.id })).sort((a, b) => (a.id < b.id ? 1 : -1));
  if (m.max) models.length = Math.min(models.length, m.max);
  if (!models.length) return { ok: false, message: `${p.name} lists no text models for this key` };
  return { ok: true, models };
}

module.exports = { providers, baseOf, keyItem, keyVar, authHeaders, authNames, bodyRefusal, normalPath, pathAllowed, listModels };
