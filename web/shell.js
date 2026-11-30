// Copyright (c) 2026 Jacek Garbuliński Blixild, blixild.com
// SPDX-License-Identifier: Apache-2.0
// The browser view's page (shell.html): its header, the conversations of the folder, the chat frame and the folder's
// files. Everything it asks goes to the kit's door (fallback-agent-tools.js web-door): the folder's
// files and opening them (/folderhand/files, /folderhand/open), the start's state and Stop, the choice of another
// folder, and opencode's own session list for this folder only. The chat is opencode's page for the folder in a frame;
// the layout it remembers is set here first, so a panel someone opened earlier (the git review, the terminal, the file
// tree) never comes back, and the door's trimming of that page is inner.js.
(() => {
  const $ = (id) => document.getElementById(id);
  const TITLE = "@TITLE@";
  let dir = "", label = "";   // this start's folder: its path and as a person knows it (~/Documents/Office)
  // Windows (the door's status says chat): the middle column is Folderhand's own chat page (chat.html), as opencode's
  // page can't be reached inside Windows' sandbox. (The system's own words, Finder or File Explorer, the door fills in.)
  let chatMode = false;

  // ── the frame ────────────────────────────────────────────────────────────────────────────────────────────────────
  const b64 = (s) => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const shellUrl = (id) => `/${b64(dir)}/session${id ? "/" + id : ""}`;
  const chatUrl = (id) => chatMode ? `/folderhand/chat${id ? "?session=" + encodeURIComponent(id) : ""}` : shellUrl(id);
  function presetLayout() {   // opencode's own memory of its panels, same origin as this page
    try {
      const k = "opencode.global.dat:layout", l = JSON.parse(localStorage.getItem(k) || "{}");
      for (const [part, key] of [["review", "panelOpened"], ["fileTree", "opened"], ["terminal", "opened"], ["sidebar", "opened"], ["mobileSidebar", "opened"]])
        (l[part] = l[part] || {})[key] = false;
      localStorage.setItem(k, JSON.stringify(l));
    } catch {}
  }
  let frame = null;
  function openChat(id) {
    if (!frame) {
      presetLayout();
      frame = document.createElement("iframe");
      frame.title = "Conversation";
      $("chat").append(frame);
    }
    frame.src = chatUrl(id);
  }
  const here = () => { try { const l = frame.contentWindow.location; return l.pathname + l.search; } catch { return ""; } };
  const sessionOf = (p) => ((p || "").match(/\/session\/(ses_[A-Za-z0-9]+)|[?&]session=(ses_[A-Za-z0-9]+)/) || []).slice(1).find(Boolean) || "";

  // ── the header ───────────────────────────────────────────────────────────────────────────────────────────────────
  const page = (html) => { document.body.innerHTML = `<p style="font:18px/1.5 Newsreader,Georgia,serif;color:var(--text);margin:48px;max-width:560px">${html}</p>`; };
  $("settings").onclick = () => { location.href = "/folderhand/settings"; };   // the AI service, the model, web search
  $("stop").onclick = async () => {
    if (!confirm(`Stop ${TITLE}? The conversations are saved in the folder.`)) return;
    await fetch("/folderhand/stop", { method: "POST" }).catch(() => {});
    document.title = `${TITLE}: stopped`;
    page(`${TITLE} has stopped, and the conversations are saved in the folder. You can close this tab.`);
  };
  $("folder").onclick = async () => {   // macOS's chooser; another folder ends this start and opens one on it in a new tab
    const r = await fetch("/folderhand/choose", { method: "POST", headers: { "content-type": "application/json" }, body: '{"open":true}' })
      .then((x) => x.json()).catch(() => ({}));
    if (r.error) alert(r.error);
    else if (r.folder) { document.title = `${TITLE}: another folder`; page(`${TITLE} is opening ${r.label} in a new tab, and the conversations here are saved in ${label}. You can close this tab.`); }
  };
  $("rules").onclick = () => window.open("/folderhand/rules", "folderhand-rules");
  const hhmm = (t) => new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  async function status() {
    const s = await fetch("/folderhand/status").then((x) => x.json()).catch(() => null);
    if (!s) return;
    chatMode = !!s.chat;
    if (s.dir && s.dir !== dir) { dir = s.dir; label = s.folder; $("folder").textContent = label; document.title = `${TITLE}: ${label}`; }
    $("saved").textContent = s.saved ? `Saved ${hhmm(s.saved)}` : "";
    $("saved").title = s.saved ? "Your conversations are saved in the folder as you work, in Conversations" : "";
    $("rules").classList.toggle("on", s.rules === "on");
    $("rules-text").textContent = s.rules === "on" ? "Rules on" : "Rules";
  }
  $("tab-left").onclick = () => { document.body.classList.toggle("show-left"); document.body.classList.remove("show-right"); };
  $("tab-right").onclick = () => { document.body.classList.toggle("show-right"); document.body.classList.remove("show-left"); };

  // ── conversations ────────────────────────────────────────────────────────────────────────────────────────────────
  const ago = (t) => {
    const s = Math.max(0, (Date.now() - t) / 1000);
    if (s < 60) return "just now";
    if (s < 3600) return `${Math.round(s / 60)} min ago`;
    if (s < 86400) return `${Math.round(s / 3600)} h ago`;
    if (s < 172800) return "yesterday";
    return new Date(t).toLocaleDateString([], { day: "numeric", month: "short" });
  };
  let listed = "", active = "";
  async function sessions() {
    if (!dir) return;
    const rows = await fetch(`/session?directory=${encodeURIComponent(dir)}&roots=true&limit=100`).then((x) => x.json()).catch(() => null);
    if (!Array.isArray(rows)) return;
    rows.sort((a, b) => b.time.updated - a.time.updated);
    const key = JSON.stringify([rows.map((r) => [r.id, r.title, r.time.updated]), active]);
    if (key === listed) return;
    listed = key;
    $("session-list").replaceChildren(...(rows.length ? rows.map((r) => {
      const b = document.createElement("button");
      b.className = "row session" + (r.id === active ? " active" : "");
      const title = /^New session - /.test(r.title) ? "New conversation" : r.title;
      b.innerHTML = '<span class="t"></span><span class="m"></span>';
      b.firstChild.textContent = title; b.lastChild.textContent = ago(r.time.updated);
      b.onclick = () => { openChat(r.id); document.body.classList.remove("show-left"); };
      return b;
    }) : [Object.assign(document.createElement("div"), { className: "empty", textContent: "No conversations yet. Say what you need in the box on the right." })]));
  }
  $("new").onclick = () => { openChat(""); document.body.classList.remove("show-left"); };
  // The frame's own address tells which conversation is open (a new one gets its id when its first message goes);
  // this page's address follows it, so a reload comes back to the same conversation.
  setInterval(() => {
    if (!frame) return;
    const p = here(), id = sessionOf(p);
    const own = chatMode ? shellUrl(id) : p;   // (chat mode: the shell's own address, so a reload opens the shell)
    if (id !== active) { active = id; sessions(); if (own && location.pathname !== own) history.replaceState(null, "", own); }
  }, 500);

  // ── the folder's files ───────────────────────────────────────────────────────────────────────────────────────────
  let cur = "", shown = "";
  const SIZE = (b) => (b < 1024 ? `${b} B` : b < 1048576 ? `${Math.round(b / 1024)} KB` : `${(b / 1048576).toFixed(1)} MB`);
  const FOLDER_ICO = '<svg width="18" height="15" viewBox="0 0 32 28" aria-hidden="true"><path d="M0 2a2 2 0 0 1 2-2h10l4 4h14a2 2 0 0 1 2 2v20a2 2 0 0 1-2 2H2a2 2 0 0 1-2-2Z" fill="#5DCAA5"/></svg>';
  const FILE_ICO = '<svg width="14" height="18" viewBox="0 0 28 36" aria-hidden="true"><path d="M2 1h16l8 8v26H2Z" fill="none" stroke="currentColor" stroke-width="2" opacity=".55"/><path d="M18 1v8h8" fill="none" stroke="currentColor" stroke-width="2" opacity=".55"/></svg>';
  async function files() {
    const r = await fetch(`/folderhand/files?dir=${encodeURIComponent(cur)}`).then((x) => (x.ok ? x.json() : null)).catch(() => null);
    if (!r) { if (cur) { cur = ""; files(); } return; }
    const key = JSON.stringify(r);
    if (key === shown) return;
    shown = key;
    const parts = r.dir ? r.dir.split("/") : [];
    $("crumbs").replaceChildren(...[["", label.split("/").pop() || TITLE], ...parts.map((p, i) => [parts.slice(0, i + 1).join("/"), p])].flatMap(([path, name], i) => {
      const b = document.createElement("button"); b.textContent = name; b.onclick = () => { cur = path; shown = ""; files(); };
      return i ? [Object.assign(document.createElement("span"), { textContent: "/" }), b] : [b];
    }));
    $("file-list").replaceChildren(...(r.items.length ? r.items.map((it) => {
      const b = document.createElement("button");
      b.className = "row";
      b.innerHTML = '<span class="ico"></span><span class="t"></span><span class="m"></span>';
      b.children[0].innerHTML = it.dir ? FOLDER_ICO : FILE_ICO;
      b.children[1].textContent = it.name;
      b.children[2].textContent = it.dir ? "" : SIZE(it.size);
      b.title = it.dir ? "Open this folder here" : it.opens ? "Open with @OWNAPP@" : "Show in @FILER@";
      b.onclick = () => (it.dir ? (cur = (r.dir ? r.dir + "/" : "") + it.name, shown = "", files()) : open((r.dir ? r.dir + "/" : "") + it.name, !it.opens, it.name));
      return b;
    }) : [Object.assign(document.createElement("div"), { className: "empty", textContent: `Nothing here yet. Drop your files into this folder in @FILER@, or ask ${TITLE} to make one.` })]));
  }
  let toastTimer = 0;
  const toast = (t) => { $("toast").textContent = t; $("toast").style.display = "block"; clearTimeout(toastTimer); toastTimer = setTimeout(() => { $("toast").style.display = "none"; }, 3500); };
  async function open(path, reveal, name) {
    const r = await fetch("/folderhand/open", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ path, reveal }) })
      .then((x) => x.json()).catch(() => ({ error: "The page lost its connection." }));
    toast(r.error ? r.error : r.revealed ? `${name || "It"} shown in @FILER@.` : `Opening ${name}...`);
  }
  $("reveal").onclick = () => open(cur, false, label);
  $("reveal").title = "Show this folder in @FILER@";

  // ── going ────────────────────────────────────────────────────────────────────────────────────────────────────────
  (async () => {
    for (let i = 0; i < 40 && !dir; i++) { await status(); if (!dir) await new Promise((ok) => setTimeout(ok, 250)); }
    if (!dir) { page(`${TITLE} lost its connection. Double-click it again.`); return; }
    const start = location.pathname;
    openChat(sessionOf(start));   // the conversation the address names, else a new one
    sessions(); files();
    setInterval(status, 10000); setInterval(sessions, 5000); setInterval(() => { if (!document.hidden) files(); }, 3000);
  })();
})();
