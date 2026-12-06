// Copyright (c) 2026 Jacek Garbuliński Blixild, blixild.com
// SPDX-License-Identifier: Apache-2.0
// What opencode's page shows inside Folderhand's frame (shell.html), trimmed to the chat. The kit's door adds this script to every page of opencode's it serves in the app.
// No header (its sidebar and project switchers, search, terminal, git review and file tree buttons: the shell has the
// conversations, the folder's files and the header instead), no sidebars, no panels at the right; opencode's empty page in
// Folderhand's words with its mark in place of opencode's, and a prompt that doesn't speak of code. What this hides is
// also refused by the door (another folder's address or `directory`), so it is not what keeps a person in their folder.
(() => {
  if (window.__folderhandInner) return;
  window.__folderhandInner = true;
  const style = document.createElement("style");
  style.textContent = `
    #root header, [data-component="sidebar-nav-desktop"], [data-component="sidebar-nav-mobile"],
    [data-component="session-review"], [data-component="resize-handle"], .fh-hide { display: none !important; }
    #root aside { display: none !important; }   /* the panel at the right: git review, file tree, terminal */
    #root [style*="width: calc(100% - "] { width: 100% !important; }   /* the chat keeps that panel's room otherwise */
  `;
  document.head.append(style);
  const MARK = '<img src="/folderhand/mark.svg" alt="" aria-hidden="true" data-fh="mark" style="display:block;height:64px;width:auto">';   // brand/brand.py's mark, by build.sh
  const ASK = "Say what you need, as you would to a colleague";
  function trim() {
    // The empty page: opencode's mark and its words about a project, a branch and the last change.
    const lm = document.querySelector('[data-component="logo-mark"]');
    if (lm) {
      const info = lm.parentElement && lm.parentElement.parentElement && lm.parentElement.parentElement.children[1];
      if (info && /Main branch|Last modified/.test(info.textContent)) info.classList.add("fh-hide");
      lm.outerHTML = MARK;
    }
    for (const el of document.querySelectorAll("div")) {
      if (!el.children.length && el.textContent.trim() === "Build anything") el.textContent = "What do you need done?";
    }
    // Its example prompts are about code.
    const p = document.querySelector('[data-component="prompt-input"]');
    if (p && /Ask anything/.test(p.getAttribute("aria-label") || "")) p.setAttribute("aria-label", ASK);
    for (const el of document.querySelectorAll("div,span")) {
      if (!el.children.length && /^Ask anything\.\.\./.test(el.textContent.trim()) && el.textContent.trim() !== ASK) el.textContent = ASK;
    }
  }
  trim();
  new MutationObserver(trim).observe(document.body, { childList: true, subtree: true, characterData: true });
})();
