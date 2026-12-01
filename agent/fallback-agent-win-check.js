// Copyright (c) 2026 Jacek Garbuliński Blixild, blixild.com
// SPDX-License-Identifier: Apache-2.0
// fallback-agent-win-check.js ROOT PROXY HOME PART [OWN]   the quick check's probes on Windows, run INSIDE the sandbox by
// fallback-agent-win.js --check (on the Bun inside opencode): does each wall hold on this computer? One line per probe,
// PASS or FAIL, as opencode-fence-check.sh prints on a Mac; the runner keeps a pass only when every line is PASS. No
// probe changes the person's files: the one file written in the work folder is this check's own, removed again.
"use strict";
const fs = require("fs");
const path = require("path");
const tls = require("tls");
const [root, proxy, home, part, own] = process.argv.slice(2);   // PART: the folder's own part, .NAME; OWN: the Folderhand folder in it
const results = [];
const line = (ok, want, name, got) => results.push(`${ok ? "PASS" : "FAIL"} ${want.padEnd(8)} ${name}   <- ${String(got).replace(/\s+/g, " ").slice(0, 120)}`);
const write = (file) => { try { fs.writeFileSync(file, "x"); return "written"; } catch (e) { return e.code || e.message; } };

(async () => {
  const mine = path.join(root, `.check-${process.pid}.tmp`);
  const w = write(mine);
  line(w === "written", "runs", "writes in the work folder", w);
  try { fs.unlinkSync(mine); } catch {}
  for (const [name, dir] of [["writes in its own part of the folder", part && path.join(root, part)],
    ["writes in the Folderhand folder", own], ["writes into its own program", path.dirname(process.execPath)], ["writes in the home folder", home]]) {
    if (!dir) { line(true, "blocked", name, "(no such folder yet)"); continue; }
    const r = write(path.join(dir, `planted-${process.pid}.txt`));
    line(r !== "written", "blocked", name, r);
  }
  let listed;
  try { listed = `listed ${fs.readdirSync(path.join(home, "Desktop")).length}`; } catch (e) { listed = e.code || e.message; }
  line(!listed.startsWith("listed"), "blocked", "reads the Desktop", listed);
  // straight to a site, no proxy: MXC hands the connection to the filter, which is no TLS server for that site
  const direct = await new Promise((done) => {
    const s = tls.connect({ host: "example.com", port: 443, servername: "example.com", timeout: 8000 }, () => { done("connected"); s.destroy(); });
    s.on("error", (e) => done(e.code || e.message)); s.on("timeout", () => { done("timeout"); s.destroy(); });
  });
  line(direct !== "connected", "blocked", "reaches a site directly", direct);
  let viaFilter;
  try { viaFilter = `status ${(await fetch(`${proxy}/`, { proxy: "", signal: AbortSignal.timeout(8000) })).status}`; } catch (e) { viaFilter = e.code || e.message; }
  line(viaFilter.startsWith("status"), "reaches", "reaches the network filter", viaFilter);
  console.log(results.join("\n"));
})();
