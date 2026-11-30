// Copyright (c) 2026 Jacek Garbuliński Blixild, blixild.com
// SPDX-License-Identifier: Apache-2.0
// Folderhand's presentations: one slide at a time, scaled to the window; arrows, space, Home and End move, the
// address keeps the slide (#7). The marks on a screenshot sit where make.py measured the element on the page as it
// was shot (shots.js: SHOTS[name] = {w, h, boxes: {label: [x, y, w, h]}} in the page's own pixels), or where a slide
// says (data-at="x,y,w,h" in percent of the picture). A mark's number matches the slide's numbered notes.
(() => {
  const slides = [...document.querySelectorAll(".slide")];
  const stage = document.getElementById("stage");
  const shots = window.SHOTS || {};

  for (const fig of document.querySelectorAll("figure.shot")) {
    const shot = shots[fig.dataset.shot];
    // As wide as the column allows, but no taller than the slide has room for (data-maxh, 540 px by default): a tall
    // picture (a page cut to its own part) narrower, so the marks, placed in percent of the picture, stay on it.
    if (shot && shot.w && shot.h) fig.style.width = `min(100%, ${Math.round(Number(fig.dataset.maxh || 540) * shot.w / shot.h)}px)`;
    for (const m of fig.querySelectorAll("[data-box], [data-at]")) {
      let at;
      if (m.dataset.at) at = m.dataset.at.split(",").map(Number);
      else {
        const b = shot && shot.boxes[m.dataset.box];
        if (!b) { console.warn("no box", fig.dataset.shot, m.dataset.box); continue; }
        const pad = Number(m.dataset.pad || 6);
        at = [(b[0] - pad) / shot.w * 100, (b[1] - pad) / shot.h * 100, (b[2] + 2 * pad) / shot.w * 100,
          (b[3] + 2 * pad) / shot.h * 100];
      }
      const box = document.createElement("div");
      box.className = "box";
      Object.assign(box.style, { left: at[0] + "%", top: at[1] + "%", width: at[2] + "%", height: at[3] + "%" });
      if (m.dataset.nobox !== undefined) box.style.border = "0";
      const badge = document.createElement("div");
      badge.className = "badge";
      badge.textContent = m.dataset.n || m.textContent;
      // The number outside the box: left of it by default; data-side="right|top|bottom" moves it.
      const side = m.dataset.side || "left", cx = at[0] + at[2] / 2, cy = at[1] + at[3] / 2;
      const pos = { left: [`calc(${at[0]}% - 40px)`, `calc(${cy}% - 15px)`],
        right: [`calc(${at[0] + at[2]}% + 10px)`, `calc(${cy}% - 15px)`],
        top: [`calc(${cx}% - 15px)`, `calc(${at[1]}% - 40px)`],
        bottom: [`calc(${cx}% - 15px)`, `calc(${at[1] + at[3]}% + 10px)`] }[side];
      Object.assign(badge.style, { left: pos[0], top: pos[1] });
      fig.append(box, badge);
      m.remove();
    }
  }

  // Files the agent wrote, shown as text (make.py keeps their words in shots.js: data-text="shot-name" or "shot-name:file").
  for (const pre of document.querySelectorAll("pre.file[data-text]")) {
    const [key, file] = pre.dataset.text.split(":");
    const rec = shots[key] || {};
    const text = file ? (rec.text || {})[file] : rec.text;
    const name = document.createElement("span"); name.className = "name"; name.textContent = file || rec.name || "";
    pre.replaceChildren(name, document.createTextNode((text || "(not made)").trim()));
  }

  // Every slide but the covers and section openers carries the logo and the presentation's name at its foot.
  slides.forEach((s, i) => {
    if (s.classList.contains("cover") || s.classList.contains("section")) return;
    s.insertAdjacentHTML("beforeend", `<div class="foot"><img src="../brand/folderhand-logo.svg" alt="Folderhand">` +
      `<span>${document.title}, ${i + 1}</span></div>`);
  });

  const fit = () => {
    const s = Math.min(window.innerWidth / 1280, (window.innerHeight - 40) / 720);
    stage.style.transform = `translate(-50%, -50%) scale(${s})`;
  };
  let at = 0;
  const show = (i) => {
    at = Math.max(0, Math.min(slides.length - 1, i));
    slides.forEach((s, j) => s.classList.toggle("on", j === at));
    document.getElementById("count").textContent = `${at + 1} / ${slides.length}`;
    if (location.hash !== `#${at + 1}`) history.replaceState(null, "", `#${at + 1}`);
  };
  document.addEventListener("keydown", (e) => {
    if (["ArrowRight", "PageDown", " "].includes(e.key)) { e.preventDefault(); show(at + 1); }
    else if (["ArrowLeft", "PageUp"].includes(e.key)) { e.preventDefault(); show(at - 1); }
    else if (e.key === "Home") show(0);
    else if (e.key === "End") show(slides.length - 1);
  });
  document.getElementById("prev").onclick = () => show(at - 1);
  document.getElementById("next").onclick = () => show(at + 1);
  window.addEventListener("resize", fit);
  window.addEventListener("hashchange", () => show((parseInt(location.hash.slice(1), 10) || 1) - 1));
  fit();
  show((parseInt(location.hash.slice(1), 10) || 1) - 1);
  window.deck = { show, count: slides.length };
})();
