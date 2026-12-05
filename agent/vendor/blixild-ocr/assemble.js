// Vendored, unchanged below this header: ocr/src/assemble.js of Blixild's OCR PDF to Word converter
// (blixild.com/ocr-pdf-to-word.html), as deployed at the website's commit 3ae525a (27 Oct 2026), Apache 2.0 (the
// converter's NOTICE.txt, in the folder's licenses/). The same code is inside the converter's page bundle
// (blixild.com/assets/ocr/ocr-page.js); its source repository is private, so Folderhand carries this copy (5 Dec
// 2026). fallback-agent-document.js imports it; the converter's
// worker bundle, models and ONNX Runtime come from blixild.com/assets/ocr/, pinned by build.sh.
/* © 2026 Blixild, blixild.com */
// From what the models found on a page (text lines, layout blocks, table structures) to an ordered list of
// items, then to Markdown and to HTML for the preview. Pure functions: no DOM, no models; ocr/test_assemble.mjs
// runs them in Node. The rules follow PaddleX's layout parsing (Apache 2.0) in spirit, written anew and simpler:
// XY-cut reading order, lines joined into paragraphs, numbered headings by depth, tables from SLANet tokens.

// What each layout label becomes. "furniture": page headers, footers and numbers, left out unless kept (pageItems),
// or kept only where they do not repeat (dropRepeatedFurniture).
export const ROLE = {
  doc_title: "title", paragraph_title: "heading",
  figure_title: "caption", table_title: "caption", chart_title: "caption",
  text: "text", abstract: "text", content: "text", reference: "text", reference_content: "text",
  algorithm: "text", vertical_text: "text", aside_text: "text",
  footnote: "footnote", vision_footnote: "footnote",
  header: "furniture", footer: "furniture", number: "furniture",
  header_image: "furniture-image", footer_image: "furniture-image",
  image: "picture", chart: "picture", seal: "picture",
  formula: "formula", display_formula: "formula",
  formula_number: "skip", inline_formula: "skip",
  table: "table",
};

const area = (b) => Math.max(0, b[2] - b[0]) * Math.max(0, b[3] - b[1]);
const overlap = (a, b) => area([Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.min(a[3], b[3])]);
const union = (boxes) => [Math.min(...boxes.map((b) => b[0])), Math.min(...boxes.map((b) => b[1])),
  Math.max(...boxes.map((b) => b[2])), Math.max(...boxes.map((b) => b[3]))];
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0; };

export function lineBox(poly) {
  const pts = poly.map((p) => (Array.isArray(p) ? p : [p.x, p.y]));
  return [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1])),
    Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))];
}

// A photographed page is turned and tilted, so a long line's upright box grows taller and overlaps its neighbours.
// Each line with its outline (poly: top left, top right, bottom right, bottom left) gets its height across the line
// (lh) and its centre's height with the page's turn taken out (cy); the turn is the median angle of the page's longer
// lines. Lines without an outline keep their boxes.
export function straighten(lines) {
  const geo = lines.map((l) => {
    if (!l.poly || l.poly.length < 4) return null;
    const [tl, tr, br, bl] = l.poly.map((q) => (Array.isArray(q) ? q : [q.x, q.y]));
    return { a: Math.atan2(tr[1] - tl[1], tr[0] - tl[0]), w: Math.hypot(tr[0] - tl[0], tr[1] - tl[1]),
      h: (Math.hypot(bl[0] - tl[0], bl[1] - tl[1]) + Math.hypot(br[0] - tr[0], br[1] - tr[1])) / 2,
      cx: (tl[0] + tr[0] + br[0] + bl[0]) / 4, cy: (tl[1] + tr[1] + br[1] + bl[1]) / 4 };
  });
  const turn = median(geo.filter((g) => g && g.w > 3 * g.h).map((g) => g.a));
  return lines.map((l, i) => (geo[i] ? { ...l, cy: geo[i].cy - Math.tan(turn) * geo[i].cx, lh: geo[i].h } : l));
}
const lineCy = (l) => l.cy ?? (l.box[1] + l.box[3]) / 2;
const lineH = (l) => l.lh ?? l.box[3] - l.box[1];

// Lines into rows (same baseline), top to bottom, each row left to right.
export function rows(lines) {
  const sorted = [...lines].sort((a, b) => lineCy(a) - lineCy(b));
  const out = [];
  for (const l of sorted) {
    const cy = lineCy(l);
    const h = lineH(l);
    const row = out.find((r) => Math.abs(r.cy - cy) < 0.5 * Math.min(h, r.h));
    if (row) row.lines.push(l);
    else out.push({ cy, h, lines: [l] });
  }
  out.sort((a, b) => a.cy - b.cy);
  return out.map((r) => r.lines.sort((a, b) => a.box[0] - b.box[0]));
}

const HYPHEN = /[-‐‑¬]$/;
// A zero read as the letter o in a number ("o.8", "1oo", "6o": old-style figures, as in Georgia): a word made of
// digits, o or O and at most one decimal point or comma becomes digits when it holds at least one real digit or
// starts with "o." / "o,".
export function fixDigits(text) {
  return text.replace(/(?<![\p{L}\d])[\doO]+(?:[.,][\doO]+)?(?![\p{L}\d])/gu,
    (w) => (/\d/.test(w) || /^[oO][.,]\d/.test(w) ? w.replace(/[oO]/g, "0") : w));
}
// Rows into running text: a row ending in a hyphen joins the next row's lower-case word.
export function joinRows(rowList) {
  let out = "";
  for (const row of rowList) {
    const t = fixDigits(row.map((l) => l.text.trim()).filter(Boolean).join(" "));
    if (!t) continue;
    if (!out) out = t;
    else if (HYPHEN.test(out) && /^\p{Ll}/u.test(t)) out = out.replace(HYPHEN, "") + t;
    else out += " " + t;
  }
  return out;
}

const BULLET = /^(?:[•●▪◦○■□►‣⁃∙·*–-]|\(?\d{1,2}[.)]|\(?[a-z][.)])\s+/u;

// A text block as list items when two or more of its rows start with a bullet or a number, else null.
export function listItems(rowList) {
  const texts = rowList.map((r) => r.map((l) => l.text.trim()).join(" "));
  const starts = texts.filter((t) => BULLET.test(t)).length;
  if (starts < 2 || !BULLET.test(texts[0])) return null;
  const items = [];
  rowList.forEach((row, i) => {
    if (BULLET.test(texts[i]) || !items.length) items.push([row]);
    else items[items.length - 1].push(row);
  });
  return items.map((rs) => {
    const t = joinRows(rs);
    const num = t.match(/^\(?(\d{1,2})[.)]\s+/);
    return { ordered: !!num, text: t.replace(BULLET, "") };
  });
}

// "2.1 Scope" is a level-3 heading (## for "2", ### for "2.1", #### deeper); other headings are level 2.
export function headingLevel(text) {
  const m = text.match(/^(\d+(?:\.\d+)*)\.?\s+\S/);
  return m ? Math.min(4, 1 + m[1].split(".").length) : 2;
}

// Each line goes to the block holding most of it, if that block holds at least 30 % of it (layout boxes are often
// drawn tighter than the text); the rest come back as orphans.
export function assignLines(lines, blocks) {
  for (const b of blocks) b.lines = [];
  const orphans = [];
  for (const l of lines) {
    let best = null;
    let bestShare = 0;
    for (const b of blocks) {
      const share = overlap(l.box, b.box) / (area(l.box) || 1);
      if (share > bestShare) { best = b; bestShare = share; }
    }
    if (best && bestShare >= 0.3) best.lines.push(l);
    else orphans.push(l);
  }
  return orphans;
}

// Lines the layout model put in no block, grouped into text blocks: a line joins the group above it when it
// starts within one line height and overlaps it sideways.
export function orphanBlocks(orphans) {
  const h = median(orphans.map(lineH)) || 10;
  const groups = [];
  for (const l of [...orphans].sort((a, b) => a.box[1] - b.box[1])) {
    const g = groups.find((gr) => {
      const last = gr.box;
      const side = Math.min(l.box[2], last[2]) - Math.max(l.box[0], last[0]);
      return l.box[1] - last[3] < h && side > 0.3 * Math.min(l.box[2] - l.box[0], last[2] - last[0]);
    });
    if (g) { g.lines.push(l); g.box = union([g.box, l.box]); } else groups.push({ box: [...l.box], lines: [l] });
  }
  return groups.map((g) => ({ label: "text", role: "text", box: g.box, lines: g.lines, order: null }));
}

// Reading order. A block that no other block stands beside (nothing shares its height on the page: a title, a
// full-width paragraph, a figure alone) separates the page into strips; inside each strip, the blocks that stand
// side by side are read column by column (xycut). Two columns whose paragraph breaks happen to line up are so
// still read down each column, not across.
export function readingOrder(items, pageWidth) {
  const span = (b) => { const d = (b.box[3] - b.box[1]) * 0.1; return [b.box[1] + d, b.box[3] - d]; };
  const level = (a, b) => span(a)[1] > span(b)[0] && span(b)[1] > span(a)[0];
  const apart = (a, b) => a.box[2] <= b.box[0] || b.box[2] <= a.box[0];
  // beside: at the same height and clear of it sideways (a caption's stray last line under it is not beside it)
  const alone = (b) => items.every((o) => o === b || !(level(o, b) && apart(o, b)));
  const separators = items.filter(alone).sort((a, b) => a.box[1] - b.box[1]);
  const others = items.filter((b) => !separators.includes(b));
  const out = [];
  let rest = others;
  for (const sep of separators) {
    const cy = (b) => (b.box[1] + b.box[3]) / 2;
    const before = rest.filter((b) => cy(b) < sep.box[1] + (sep.box[3] - sep.box[1]) / 2);
    out.push(...xycut(before, pageWidth), sep);
    rest = rest.filter((b) => !before.includes(b));
  }
  return [...out, ...xycut(rest, pageWidth)];
}

// Recursive XY-cut: split at gaps between columns first, then at gaps between rows; boxes are shrunk by 2 % per
// side so touching layout boxes still leave a gap.
export function xycut(items, pageWidth) {
  if (items.length <= 1) return items;
  const cols = cut(items, 0, Math.max(8, pageWidth * 0.01));
  if (cols.length > 1) return cols.flatMap((g) => xycut(g, pageWidth));
  const rws = cut(items, 1, 2);
  if (rws.length > 1) return rws.flatMap((g) => xycut(g, pageWidth));
  return [...items].sort((a, b) => a.box[1] - b.box[1] || a.box[0] - b.box[0]);
}

function cut(items, axis, minGap) {
  const iv = items.map((it) => {
    const [x0, y0, x1, y1] = it.box;
    const d = axis === 0 ? (x1 - x0) * 0.02 : (y1 - y0) * 0.02;
    return axis === 0 ? [x0 + d, x1 - d, it] : [y0 + d, y1 - d, it];
  }).sort((a, b) => a[0] - b[0]);
  const groups = [[iv[0][2]]];
  let end = iv[0][1];
  for (const [s, e, it] of iv.slice(1)) {
    if (s - end >= minGap) groups.push([]);
    groups[groups.length - 1].push(it);
    end = Math.max(end, e);
  }
  return groups;
}

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const pipeCell = (s) => s.replace(/\|/g, "\\|").replace(/\s+/g, " ").trim();

function pipeTable(grid) {
  const n = Math.max(...grid.map((r) => r.length));
  const pad = (r) => [...r, ...Array(n - r.length).fill("")];
  const line = (r) => `| ${pad(r).map(pipeCell).join(" | ")} |`;
  return [line(grid[0]), `| ${Array(n).fill("---").join(" | ")} |`, ...grid.slice(1).map(line)].join("\n");
}

function gridHtml(grid) {
  return `<table>${grid.map((r, i) => `<tr>${r.map((c) => (i ? `<td>${esc(c)}</td>` : `<th>${esc(c)}</th>`)).join("")}</tr>`).join("")}</table>`;
}

// A table from SLANet's tokens and cell boxes, each text line placed in the cell holding most of it. Without
// merged cells it becomes a Markdown pipe table, else HTML (which Markdown keeps as it is).
export function buildTable(structure, lines) {
  const { tokens = [], cells = [] } = structure || {};
  if (cells.length < 2) return geometricTable(lines);
  const texts = cells.map(() => []);
  for (const l of lines) {
    let best = -1;
    let bestShare = 0;
    cells.forEach((c, i) => {
      const share = overlap(l.box, c) / (area(l.box) || 1);
      if (share > bestShare) { best = i; bestShare = share; }
    });
    if (best < 0) { // no overlap: the nearest cell centre
      let d = Infinity;
      cells.forEach((c, i) => {
        const dd = Math.hypot((c[0] + c[2] - l.box[0] - l.box[2]) / 2, (c[1] + c[3] - l.box[1] - l.box[3]) / 2);
        if (dd < d) { d = dd; best = i; }
      });
    }
    texts[best].push(l);
  }
  const cellText = texts.map((ls) => joinRows(rows(ls)));
  const grid = [];
  let spans = false;
  let html = "<table>";
  let ci = 0;
  let open = -1;
  for (const t of tokens) {
    if (t === "<tr>") grid.push([]);
    if (t === "<td></td>") {
      html += `<td>${esc(cellText[ci] || "")}</td>`;
      grid[grid.length - 1]?.push(cellText[ci] || "");
      ci++;
    } else if (t === "<td") {
      html += "<td";
      open = ci;
      grid[grid.length - 1]?.push(cellText[ci] || "");
      ci++;
    } else if (t === ">") {
      html += `>${esc(cellText[open] || "")}`;
    } else {
      if (/span=/.test(t)) spans = true;
      html += t;
    }
  }
  html += "</table>";
  const rowsUsed = grid.filter((r) => r.length);
  if (!spans && rowsUsed.length && Math.max(...rowsUsed.map((r) => r.length)) >= 2) {
    return { markdown: pipeTable(rowsUsed), html: gridHtml(rowsUsed) };
  }
  return { markdown: html, html };
}

// No usable structure: each row of lines is a table row, each line a cell.
export function geometricTable(lines) {
  const grid = rows(lines).map((r) => r.map((l) => l.text.trim()));
  if (!grid.length) return { markdown: "", html: "" };
  return { markdown: pipeTable(grid), html: gridHtml(grid) };
}

// One page's findings in reading order. page: {index, width, height, lines: [{box, text, score}],
// blocks: [{label, score, box, order}], tables: {blockIndex: {tokens, cells}}}.
export function pageItems(page, { keepFurniture = false } = {}) {
  const blocks = page.blocks.map((b, i) => ({ ...b, role: ROLE[b.label] || "text", index: i }))
    .filter((b) => b.role !== "skip");
  const lines = straighten(page.lines);
  const orphans = assignLines(lines, blocks);
  const all = [...blocks, ...orphanBlocks(orphans)];
  const textH = median(lines.map(lineH)) || 1;
  for (const b of all) {
    if (b.role !== "text" || !b.lines.length) continue;
    const text = b.lines.map((l) => l.text).join(" ").trim();
    const nearEdge = b.box[1] > page.height * 0.9 || b.box[3] < page.height * 0.08;
    // a page number the layout model took for text
    if (nearEdge && /^\d{1,4}$/.test(text)) { b.role = "furniture"; continue; }
    // a short line set much larger than the page's text: a heading
    const h = median(b.lines.map(lineH));
    if (rows(b.lines).length <= 2 && text.length <= 120 && !/[.:;,]$/.test(text) && h >= 1.45 * textH) b.role = "heading";
  }
  // the document's title: on the first page, the largest unnumbered heading in its top third, set at least 1.3
  // times the text (Polish letters with marks make the text's line boxes taller, so the ratio runs lower)
  if (page.index === 1 && !all.some((b) => b.role === "title")) {
    const size = (b) => median(b.lines.map(lineH));
    const top = all.filter((b) => b.role === "heading" && b.lines.length && b.box[1] < page.height / 3)
      .sort((a, b) => size(b) - size(a))[0];
    if (top && size(top) >= 1.3 * textH && !/^\d/.test(top.lines.map((l) => l.text).join(" ").trim())) top.role = "title";
  }
  const furniture = all.filter((b) => b.role.startsWith("furniture"));
  const body = all.filter((b) => !b.role.startsWith("furniture"));
  // the layout model's own reading order (PP-DocLayoutV3) when it gave one; a line it left out of every block goes
  // after the block above it that it overlaps sideways (or the nearest above it), else first
  const modelOrder = page.blocks.length && page.blocks.every((b) => b.order !== null && b.order !== undefined);
  if (modelOrder) {
    for (const o of body.filter((b) => b.order === null || b.order === undefined)) {
      const above = body.filter((b) => b.order !== null && b.order !== undefined && b.box[1] <= o.box[1]);
      const side = above.filter((b) => b.box[0] < o.box[2] && o.box[0] < b.box[2]);
      const pick = (side.length ? side : above).sort((x, y) => y.box[3] - x.box[3])[0];
      o.order = pick ? pick.order + 0.5 + o.box[1] / 1e7 : -1 + o.box[1] / 1e7;
    }
  }
  const ordered = modelOrder ? [...body].sort((a, b) => a.order - b.order) : readingOrder(body, page.width);
  const top = (b) => b.box[1] < page.height / 2;
  const sequence = keepFurniture
    ? [...furniture.filter(top), ...ordered, ...furniture.filter((b) => !top(b))]
    : ordered;
  const items = [];
  const count = { figure: 0, formula: 0, header: 0, footer: 0 };
  for (const b of sequence) {
    const r = rows(b.lines);
    const from = items.length;
    if (b.role === "picture" || b.role === "formula" || b.role === "furniture-image") {
      // a header's or footer's picture (a logo) is named apart, so the figures keep their numbers when it is left out
      const kind = b.role === "formula" ? "formula" : b.role === "furniture-image" ? (top(b) ? "header" : "footer") : "figure";
      count[kind]++;
      items.push({ kind: "image", role: kind === "formula" ? "formula" : "figure", box: b.box, page: page.index,
        name: `page-${page.index}-${kind}-${count[kind]}.png` });
    } else if (b.role === "table") {
      const t = buildTable(page.tables?.[b.index], b.lines);
      if (t.markdown) items.push({ kind: "table", ...t });
    } else if (!b.lines.length) {
      continue;
    } else if (b.role === "title") {
      items.push({ kind: "heading", level: 1, text: joinRows(r) });
    } else if (b.role === "heading") {
      const text = joinRows(r);
      items.push({ kind: "heading", level: headingLevel(text), text });
    } else if (b.role === "caption") {
      items.push({ kind: "caption", text: joinRows(r) });
    } else {
      const list = b.role === "text" ? listItems(r) : null;
      if (list) items.push({ kind: "list", items: list });
      else items.push({ kind: "paragraph", text: joinRows(r), note: b.role === "footnote" });
    }
    // a kept header, footer or page number carries what dropRepeatedFurniture compares across the pages
    if (b.role.startsWith("furniture")) {
      for (const it of items.slice(from)) {
        it.furniture = it.kind === "image"
          ? { box: [b.box[0] / page.width, b.box[1] / page.height, b.box[2] / page.width, b.box[3] / page.height] }
          : { text: it.text, pageNumber: b.label === "number" || PAGE_NUMBER.test(it.text) };
      }
    }
  }
  // list items the layout model gave a block each: consecutive bulleted paragraphs become one list; a paragraph
  // that stops mid-sentence (the foot of a column) continues in the next one when that starts in lower case
  const merged = [];
  for (const it of items) {
    const prev = merged[merged.length - 1];
    const open = (t) => !/[.!?:;)\]"”]$/.test(t);
    const goesOn = it.kind === "paragraph" && !it.note && !it.furniture && !prev?.furniture && /^[\p{Ll}\d]/u.test(it.text);
    const join = (a, b) => (HYPHEN.test(a) ? a.replace(HYPHEN, "") + b : `${a} ${b}`);
    if (goesOn && prev && prev.kind === "paragraph" && !prev.note && open(prev.text)) {
      prev.text = join(prev.text, it.text);
      continue;
    }
    const lastItem = prev && prev.kind === "list" ? prev.items[prev.items.length - 1] : null;
    if (goesOn && lastItem && open(lastItem.text) && !BULLET.test(it.text)) { // a list item's last line on its own
      lastItem.text = join(lastItem.text, it.text);
      continue;
    }
    const single = it.kind === "paragraph" && !it.note && !it.furniture && BULLET.test(it.text)
      ? { kind: "list", items: [{ ordered: /^\(?\d{1,2}[.)]\s/.test(it.text), text: it.text.replace(BULLET, "") }] } : it;
    const last = merged[merged.length - 1];
    if (single.kind === "list" && last && last.kind === "list" && single.items[0].ordered === last.items[0].ordered) {
      last.items.push(...single.items);
    } else merged.push(single === it ? it : single);
  }
  return merged;
}

// Characters that would turn a paragraph's start into Markdown syntax.
const mdText = (s) => s.replace(/^(#{1,6}\s|>\s?|[-+*]\s|\d+[.)]\s)/, (m) => "\\" + m);

export function toMarkdown(pages) {
  const parts = [];
  pages.forEach((items, i) => {
    if (i > 0) parts.push(`<!-- page ${i + 1} -->`);
    for (const it of items) {
      if (it.kind === "heading") parts.push(`${"#".repeat(it.level)} ${it.text}`);
      else if (it.kind === "paragraph") parts.push(mdText(it.text));
      else if (it.kind === "caption") parts.push(`*${it.text}*`);
      else if (it.kind === "list") {
        parts.push(it.items.map((li, k) => (li.ordered ? `${k + 1}. ` : "- ") + li.text).join("\n"));
      } else if (it.kind === "image") parts.push(`![${it.role === "formula" ? "Formula" : "Figure"}](images/${it.name})`);
      else if (it.kind === "table") parts.push(it.markdown);
    }
  });
  return parts.join("\n\n") + "\n";
}

// A page number in any of its usual forms: 7, - 7 -, 7/12, Page 7 of 12, Strona 7 z 12, str. 7, s. 7.
const PAGE_NUMBER = /^[-–—\s]*((page|p\.|strona|str\.|s\.)\s*)?\d{1,4}(\s*(of|z|\/)\s*\d{1,4})?[-–—\s]*$/i;

// Letter pairs, for comparing two readings of the same header that differ by a misread letter or a page number.
function similar(a, b) {
  const norm = (t) => t.toLowerCase().normalize("NFKD").replace(/[^\p{L}]+/gu, "");
  const pairs = (t) => { const m = new Map(); for (let i = 0; i < t.length - 1; i++) m.set(t.slice(i, i + 2), (m.get(t.slice(i, i + 2)) || 0) + 1); return m; };
  const [x, y] = [norm(a), norm(b)];
  if (!x || !y) return x === y;
  if (x.length < 2 || y.length < 2) return x === y;
  const [px, py] = [pairs(x), pairs(y)];
  let both = 0;
  for (const [k, v] of px) both += Math.min(v, py.get(k) || 0);
  return (2 * both) / (x.length - 1 + y.length - 1) >= 0.8;
}

const overlapShare = (a, b) => overlap(a, b) / (area(a) + area(b) - overlap(a, b) || 1);

// The document's page headers, footers and numbers, from pageItems(…, {keepFurniture: true}) for every page: page
// numbers are left out, and so is a header or footer that repeats on another page (a running title, a document
// number, a logo in the same place); one that appears once is kept, as it may hold the document's own details or be
// a line the layout model took for a header by mistake. Returns the pages' items without the marks.
export function dropRepeatedFurniture(pages) {
  const marks = pages.map((items) => items.filter((it) => it.furniture).map((it) => it.furniture));
  const same = (f, g) => (f.box && g.box ? overlapShare(f.box, g.box) >= 0.5 : f.text !== undefined && g.text !== undefined && similar(f.text, g.text));
  const repeats = (f, k) => marks.some((other, j) => j !== k && other.some((g) => same(f, g)));
  return pages.map((items, k) => items
    .filter((it) => !it.furniture || (!it.furniture.pageNumber && !repeats(it.furniture, k)))
    .map(({ furniture, ...it }) => it));
}

// The same items as HTML for the review; images: {name: url}; labels: the pictures' alt text in the page's language.
export function toHtml(items, images = {}, labels = { figure: "Figure", formula: "Formula" }) {
  return items.map((it) => {
    if (it.kind === "heading") return `<h${it.level + 1}>${esc(it.text)}</h${it.level + 1}>`;
    if (it.kind === "paragraph") return `<p${it.note ? ' class="note"' : ""}>${esc(it.text)}</p>`;
    if (it.kind === "caption") return `<p class="caption"><em>${esc(it.text)}</em></p>`;
    if (it.kind === "list") {
      const tag = it.items[0]?.ordered ? "ol" : "ul";
      return `<${tag}>${it.items.map((li) => `<li>${esc(li.text)}</li>`).join("")}</${tag}>`;
    }
    if (it.kind === "image") return `<figure><img src="${images[it.name] || ""}" alt="${esc(it.role === "formula" ? labels.formula : labels.figure)}"></figure>`;
    if (it.kind === "table") return `<div class="tablewrap">${it.html}</div>`;
    return "";
  }).join("\n");
}
