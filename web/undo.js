// Copyright (c) 2026 Jacek Garbuliński Blixild, blixild.com
// SPDX-License-Identifier: Apache-2.0
// Undo last task, as a part of the browser view. Loaded by the view's page (shell.html) next to its Undo button, #folderhand-undo-button:
// the button asks the door (fallback-agent-tools.js web-door) what the last task changed and made, the panel shows it, and
// on a yes the door has fallback-agent-history.js undo it: nothing is deleted, the task's files move to the folder
// "Removed by undo". The page's own colours (--card, --text, --muted, --line, --accent, --hover; Folderhand's brand)
// colour the panel; @TITLE@ is filled in by the door.
(() => {
  const button = document.getElementById("folderhand-undo-button");
  if (!button || document.getElementById("folderhand-undo")) return;
  const css = (name, fallback) => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
  const sans = "'Bricolage Grotesque',-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif";
  const el = (tag, text, style) => {
    const e = document.createElement(tag);
    if (text != null) e.textContent = text;
    if (style) e.style.cssText = style;
    return e;
  };
  const action = (text, primary) => el("button", text, `font:600 14px ${sans};padding:6px 14px;cursor:pointer;border:1px solid ${css("--line", "#DCE2DD")};` +
    (primary ? `background:${css("--text", "#232B26")};color:${css("--card", "#fff")}` : "background:transparent;color:inherit"));

  // The panel, under the header at the right: what the last task did, then a yes.
  const panel = el("div", null, `position:fixed;right:12px;top:56px;z-index:50;display:none;box-sizing:border-box;width:min(480px,calc(100vw - 24px));` +
    `max-height:calc(100vh - 72px);overflow:auto;padding:16px 18px;background:${css("--card", "#fff")};color:${css("--text", "#232B26")};` +
    `border:1px solid ${css("--line", "#DCE2DD")};font:400 15px/1.45 'Newsreader',Georgia,serif;box-shadow:0 8px 28px rgba(0,0,0,.22)`);
  panel.id = "folderhand-undo";
  const hide = () => { panel.style.display = "none"; };
  const show = (parts, ...actions) => {
    const row = el("div", null, "display:flex;gap:8px;justify-content:flex-end;margin-top:14px");
    row.append(...actions);
    panel.replaceChildren(...parts, ...(actions.length ? [row] : []));
    panel.style.display = "block";
  };
  const heading = (text) => el("p", text, `margin:0 0 6px;font:800 16px ${sans}`);
  const muted = `color:${css("--muted", "#5C665F")}`;
  const files = (head, list) => {
    if (!list || !list.length) return [];
    const ul = el("ul", null, `margin:0;padding-left:18px;font:400 13px/1.55 ${sans};${muted}`);
    for (const f of list.slice(0, 40)) ul.append(el("li", f, "overflow-wrap:anywhere"));
    if (list.length > 40) ul.append(el("li", `and ${list.length - 40} more`));
    return [el("p", `${head} (${list.length})`, `margin:12px 0 3px;font:700 13px ${sans};color:${css("--accent", "#0F6E56")}`), ul];
  };
  const at = (ms) => {
    const d = new Date(ms), today = new Date().toDateString() === d.toDateString();
    return d.toLocaleString([], today ? { hour: "2-digit", minute: "2-digit" } : { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  };
  const ok = () => { const b = action("OK", true); b.onclick = hide; return b; };
  const ask = async (init) => {
    try { return await (await fetch("/folderhand/undo", { cache: "no-store", ...init })).json(); }
    catch { return { error: "@TITLE@ didn't answer. Is it still running?" }; }
  };

  button.onclick = async () => {
    if (panel.style.display === "block") return hide();
    show([el("p", "Looking at the last task...", "margin:0")]);
    const r = await ask();
    if (r.busy) return show([heading("Still working"), el("p", "@TITLE@ is working on a task. Undo it once it has finished.", "margin:0")], ok());
    if (r.error) return show([heading("Undo"), el("p", r.error, "margin:0")], ok());
    if (r.none) return show([heading("Nothing to undo"), el("p", r.none, "margin:0")], ok());
    const t = r.task, no = action("Cancel"), yes = action("Undo", true);
    no.onclick = hide;
    yes.onclick = async () => {
      yes.disabled = no.disabled = true;
      const d = await ask({ method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ task: t.id }) });
      if (d.error || d.busy) return show([heading("Undo"), el("p", d.error || "@TITLE@ is working on a task. Undo it once it has finished.", "margin:0")], ok());
      const said = [`${d.restored.length} file${d.restored.length === 1 ? "" : "s"} back as ${d.restored.length === 1 ? "it was" : "they were"}.`];
      if (d.aside) said.push(`${d.moved.length} moved to the folder “${d.aside}”.`);
      show([heading(d.failed.length ? "Undone in part" : "Undone"), el("p", said.join(" "), "margin:0"), ...files("Not done", d.failed)], ok());
    };
    show([heading("Undo the last task?"),
      el("p", `${t.title ? `“${t.title}”, ` : "The task "}finished at ${at(t.ended)}.`, `margin:0;${muted}`),
      ...files("Back to how they were before it", r.restore),
      ...files("Made by the task: moved to the folder “Removed by undo”", r.aside),
      ...files("Changed again since: left as they are", r.edited),
      ...files("Too large to have been kept: can't be brought back", r.lost),
      el("p", "Nothing is deleted. The files the task made, and its versions of the files that go back, move to the " +
        "folder “Removed by undo”, where you can still open them.", `margin:14px 0 0;font-size:13px;${muted}`)], no, yes);
  };
  document.body.append(panel);
})();
