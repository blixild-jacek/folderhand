// Copyright (c) 2026 Jacek Garbuliński Blixild, blixild.com
// SPDX-License-Identifier: Apache-2.0
// win-launcher-check.js PROJECT   on Windows: Folderhand.exe (app/launcher.cs, not shipped yet), beside PROJECT's
// Folderhand.cmd, starts the app as a double-click on the .cmd does, and the app ends on Stop. win-app-run.ps1 builds the
// exe and runs this when $env:FH_LAUNCHER names launcher.cs; run on opencode's Bun, beside win-door.js.
"use strict";
const path = require("path");
const { sleep, checker, startApp, opened } = require("./win-door.js");
const { check, done } = checker();

(async () => {
  const top = path.join(path.resolve(process.argv[2]), "Folderhand");
  const [exe, run] = await startApp(path.join(top, ".folderhand", "agent"), {}, [path.join(top, "Folderhand.exe")]);
  check(!!run, "Folderhand.exe starts the app through Folderhand.cmd", run || "no page in 30 s");
  if (run) {
    const { get, status } = await opened(run);
    check(status === 303, "the start's link gives the cookie", status);
    const stopped = await get("/folderhand/stop", { method: "POST" });
    check(stopped.ok, "Stop", stopped.status);
    await sleep(3000);
    const after = await get("/folderhand/status").then((r) => r.status, () => "no answer");
    check(after === "no answer", "the app ended after Stop", after);
  }
  check(exe.exitCode === 0, "Folderhand.exe itself ended, with no error box", exe.exitCode);
  done();
})();
