// Copyright (c) 2026 Jacek Garbuliński Blixild, blixild.com
// SPDX-License-Identifier: Apache-2.0
// agent-names.js   the agent's names and places on Windows, worked out as agent-env.zsh works them out
// on a Mac: the name from NAME beside this file (written only in the repository's NAME), the model service from
// service.env (the same file the Mac reads). names(env) -> the variables the helpers read (agent-tools.js
// need(), the door, the watcher), to put in their environment. The two rules (lower case, spaces to hyphens) are
// agent-env.zsh's.
"use strict";
const fs = require("fs");
const path = require("path");

function service(dir = __dirname) {   // service.env: KEY="value" lines
  const out = {};
  for (const line of fs.readFileSync(path.join(dir, "service.env"), "utf8").split(/\r?\n/)) {
    const m = line.match(/^([A-Z_]+)="([^"]*)"\s*$/);
    if (m) out[m[1]] = m[2];
  }
  for (const k of ["AI_NAME", "AI_API", "AI_SITE", "AI_KEY_ITEM"]) if (!out[k]) throw new Error(`service.env: no ${k}`);
  return out;
}

function names(env = process.env, dir = __dirname) {
  const title = fs.readFileSync(path.join(dir, "NAME"), "utf8").trim();
  const name = title.toLowerCase().replace(/ /g, "-");
  if (!/^[a-z0-9][a-z0-9-]*$/.test(name)) throw new Error(`NAME: "${title}" makes no usable name`);
  // Its own places under the person's local application data (Windows' counterpart of ~/Library/Application Support
  // and ~/Library/Logs): settings, the record of passed checks, the conversations' database, the logs.
  const base = env.LOCALAPPDATA || path.join(env.USERPROFILE || require("os").homedir(), "AppData", "Local");
  const home = path.join(base, name);
  return { AGENT_TITLE: title, AGENT_NAME: name, AGENT_PART: `.${name}`, AGENT_HOME: home,
    AGENT_LOGS: env.FOLDERHAND_LOGS || path.join(home, "logs"), AGENT_DATA_HOME: path.join(home, "data"),
    AGENT_KEY_PREFIX: `${name}-`, AGENT_RUN: `${name}-agent-run`, AGENT_PLACEHOLDER: `${name}-filter-adds-the-key`,
    ...service(dir) };
}

// The person's settings line on this computer (AGENT_HOME/settings, as launch writes it on a Mac):
// MODEL= CONSOLE= BROWSER= SEARCH= LOCAL= [PROVIDER= PROVIDERS=]. null when there is none yet.
function settings(n = names()) {
  const s = { MODEL: "", CONSOLE: "0", BROWSER: "1", SEARCH: "1", LOCAL: "0", PROVIDER: "blixild", PROVIDERS: "blixild" };
  let line;
  try { line = fs.readFileSync(path.join(n.AGENT_HOME, "settings"), "utf8"); } catch { return null; }
  for (const w of line.trim().split(/\s+/)) { const i = w.indexOf("="); if (i > 0) s[w.slice(0, i)] = w.slice(i + 1); }
  return s;
}

module.exports = { names, service, settings };
if (require.main === module) for (const [k, v] of Object.entries(names())) process.stdout.write(`${k}=${v}\n`);
