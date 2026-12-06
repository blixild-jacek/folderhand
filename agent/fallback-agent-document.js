// Copyright (c) 2026 Jacek Garbuliński Blixild, blixild.com
// SPDX-License-Identifier: Apache-2.0
// document read FILE [--pages N[-M]] [--ocr] [--out FILE.md]
// document pictures FILE [--pages N[-M]] --out FOLDER
// The agent's document command (shims/document runs it on the Bun inside opencode, in the sandbox): the text of a
// PDF, a scan or a photo of a page, with nothing installed on the Mac. A PDF page with text of its own gives that text
// (pdf.js); a page that is only a picture, or any page with --ocr, is read by Blixild's OCR converter
// (blixild.com/ocr-pdf-to-word.html: PaddleOCR's text models, a layout model and a table model on ONNX Runtime), its
// worker as blixild.com serves it, in the folder's ocr/ (build.sh), and its assembler (vendor/blixild-ocr/assemble.js)
// for the Markdown. `pictures` draws pages as PNG files for the model to look at: charts, drawings and handwriting,
// which the OCR leaves to a reader with eyes (the converter's page says so; a test on 2 Dec 2026 agreed).
// A run stops after about 90 seconds of reading (the agent's commands have a time limit) and says how to go on.
// Before 0.9.0 the agent read PDFs with Homebrew's pdftotext or wrote a reader of its own, so a task's result depended
// on what a Mac had installed; since 0.9.0 it works the same on every Mac, and since 0.10.0 on Windows too, where
// this file runs from a copy in the start's own folder (fallback-agent-win.js: Bun runs no script from the read-only
// folder under Windows' sandbox) and FOLDERHAND_OCR names the folder's ocr/; the modules it loads from there are copied
// beside it at the start's first document command (code() below).
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync } from "node:fs";
import { basename, dirname, extname, join, resolve } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { pageItems, dropRepeatedFurniture, toMarkdown } from "./vendor/blixild-ocr/assemble.js";

const OCR = process.env.FOLDERHAND_OCR || join(import.meta.dir, "..", "ocr");   // the folder's own part: FOLDER/.NAME/{agent,ocr}
// Where the reader's modules load from: ocr/ itself, or a copy of them beside this file where ocr/ can be read file by
// file but not listed. Windows' sandbox is such a place: there Bun found no module in ocr/ ("Cannot find module"),
// though reading the same file worked (tried 6 Dec 2026). The copy is of the files ocr/code.txt names (build.sh writes
// it: the JavaScript and package files, and ONNX Runtime's folder, whose module reads its wasm from beside itself) and
// of the canvas's build for this computer (its package's files: Bun's require() found no native library in ocr/
// either), made once per start in the start's own folder, which the sandbox lets the agent write and which goes when
// the start ends. The data stays in ocr/, read by its addresses: the models, pdf.js's character maps and fonts.
let CODE;
function code() {
  if (CODE) return CODE;
  try { readdirSync(OCR); return (CODE = OCR); } catch {}
  const copy = join(import.meta.dir, "ocr-code");
  const files = readFileSync(join(OCR, "code.txt"), "utf8").split("\n").filter(Boolean);
  if (!existsSync(join(copy, "code.txt"))) {
    const pkg = files.find((f) => f.startsWith(`node_modules/@napi-rs/canvas-${process.platform}-${process.arch}`) && f.endsWith("/package.json"));
    const native = pkg ? (JSON.parse(readFileSync(join(OCR, pkg), "utf8")).files ?? [])
      .map((f) => `${dirname(pkg)}/${f}`).filter((f) => existsSync(join(OCR, f))) : [];
    for (const f of [...files, ...native]) {
      mkdirSync(dirname(join(copy, f)), { recursive: true });
      writeFileSync(join(copy, f), readFileSync(join(OCR, f)));
    }
    writeFileSync(join(copy, "code.txt"), files.join("\n"));   // last: the copy is whole
  }
  // What the OCR worker fetches from the copy's addresses and the copy hasn't (its models), from ocr/.
  const from = pathToFileURL(copy).href + "/", to = pathToFileURL(OCR).href + "/", plain = globalThis.fetch;
  globalThis.fetch = (u, o) => {
    const s = typeof u === "string" ? u : u instanceof URL ? u.href : u?.url;
    return plain(s?.startsWith(from) && !existsSync(fileURLToPath(s)) ? to + s.slice(from.length) : u, o);
  };
  return (CODE = copy);
}
// As the converter's page (ocr/src/page.js) has them: a page picture's longer side (about 170 dpi for A4), and its
// models. Folderhand ships the small text models with the small layout model (5 Dec 2026), between the page's
// Fast (tiny text models) and Accurate (the large layout model) presets.
const MAX_SIDE = 2000;
const MODELS = { text: "small", layout: "PP-DocLayout-S" };
const MIN_LETTERS = 20;          // a PDF page whose own text has fewer letters than this is read from its picture
const BUDGET_MS = Number(process.env.FOLDERHAND_DOCUMENT_SECONDS || 90) * 1000;   // check.sh shortens it
const PICTURES = /^\.(png|jpe?g|webp|gif|bmp)$/i;
const USAGE = `document read FILE [--pages N[-M]] [--ocr] [--out FILE.md]
  The text of a PDF, a scan or a photo of a page, as Markdown (printed, or saved with --out; its figures then go in a
  folder beside it). A PDF page with text of its own gives that text; a page that is only a picture is read by OCR
  (--ocr: every page). Marks like <!-- page 3: read from its picture --> say which pages were read by OCR.
document pictures FILE [--pages N[-M]] --out FOLDER
  Each PDF page as a PNG in FOLDER, to look at: charts, drawings, handwriting, a page the OCR misread.`;

const started = Date.now();
const say = (m) => process.stderr.write(m + "\n");
function fail(m) { say(`document: ${m}`); process.exit(1); }

// The arguments.
const [cmd, file, ...rest] = process.argv.slice(2);
if (!cmd || cmd === "--help" || cmd === "-h" || !["read", "pictures"].includes(cmd) || !file) {
  (cmd && !["--help", "-h"].includes(cmd) ? say : console.log)(USAGE);
  process.exit(cmd && !["--help", "-h"].includes(cmd) ? 2 : 0);
}
const opt = { pages: null, ocr: false, out: null };
for (let i = 0; i < rest.length; i++) {
  if (rest[i] === "--ocr") opt.ocr = true;
  else if (rest[i] === "--pages" && rest[i + 1]) opt.pages = rest[++i];
  else if (rest[i] === "--out" && rest[i + 1]) opt.out = rest[++i];
  else fail(`didn't understand ${rest[i]}\n${USAGE}`);
}
if (cmd === "pictures" && !opt.out) fail("pictures needs --out FOLDER");
const ext = extname(file).toLowerCase();
const others = process.platform === "win32" ? {   // what to do instead on Windows, with no program of its own for them
  ".docx": "a .docx is a zip: Expand-Archive a copy of FILE into a folder of your own and read word/document.xml",
  ".odt": "an .odt is a zip: Expand-Archive a copy of FILE into a folder of your own and read content.xml",
  ".html": "read FILE with Get-Content", ".htm": "read FILE with Get-Content",
  ".doc": "ask the person for FILE as a PDF", ".rtf": "ask the person for FILE as a PDF",
  ".heic": "ask the person for FILE as a JPEG or PNG", ".heif": "ask the person for FILE as a JPEG or PNG",
  ".tif": "ask the person for FILE as a PNG or PDF", ".tiff": "ask the person for FILE as a PNG or PDF",
} : {   // what macOS's own programs read instead
  ".docx": "textutil -convert txt -stdout FILE", ".doc": "textutil -convert txt -stdout FILE",
  ".rtf": "textutil -convert txt -stdout FILE", ".odt": "textutil -convert txt -stdout FILE",
  ".html": "textutil -convert txt -stdout FILE", ".htm": "textutil -convert txt -stdout FILE",
  ".heic": "sips -s format jpeg FILE --out FILE.jpg, then document read FILE.jpg",
  ".heif": "sips -s format jpeg FILE --out FILE.jpg, then document read FILE.jpg",
  ".tif": "sips -s format png FILE --out FILE.png, then document read FILE.png",
  ".tiff": "sips -s format png FILE --out FILE.png, then document read FILE.png",
};
if (others[ext]) fail(`not for ${ext} files: ${others[ext].replaceAll("FILE", file)}`);
if (ext !== ".pdf" && !PICTURES.test(ext)) fail(`reads PDFs and pictures (PNG, JPEG, WebP, GIF, BMP), not ${ext || "this file"}`);
if (cmd === "pictures" && ext !== ".pdf") fail(`${file} is already a picture: look at it directly`);
let bytes;
try { bytes = readFileSync(file); } catch (e) { fail(`can't read ${file}: ${e.code || e.message}`); }

// Written out whole before the command ends (process.exit doesn't wait for a pipe to take it).
const write = (stream, data) => new Promise((done) => stream.write(data, done));


// The pages asked for: N, N-M or N- (to the end), within 1..count.
function range(count) {
  if (!opt.pages) return [1, count];
  const m = /^(\d+)(?:-(\d*))?$/.exec(opt.pages);
  if (!m) fail(`--pages takes N, N-M or N-, not ${opt.pages}`);
  const a = Math.max(1, +m[1]), b = Math.min(count, m[2] === undefined ? a : m[2] === "" ? count : +m[2]);
  if (a > b) fail(`${file} has ${count} page${count === 1 ? "" : "s"}`);
  return [a, b];
}

// The browser pieces the converter's worker uses, from @napi-rs/canvas (MIT), loaded only when a page is drawn.
let napi;
async function canvasLib() {
  if (napi) return napi;
  try {
    const m = await import(pathToFileURL(join(code(), "node_modules/@napi-rs/canvas/index.js")).href);
    napi = m.default ?? m;
  } catch (e) {
    fail(`the reader isn't in this folder for this computer (${process.platform} ${process.arch}): ${e.message}`);
  }
  return napi;
}
function blank(c, w, h) {
  const k = c.createCanvas(Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
  const ctx = k.getContext("2d");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, k.width, k.height);
  return k;
}

// The converter's worker (blixild.com/assets/ocr/ocr-worker.js), run here instead of in a browser's Web Worker: its
// messages go through self.onmessage and postMessage, one page at a time.
let send;
async function reader() {
  if (send) return send;
  const c = await canvasLib();
  globalThis.ImageData = c.ImageData;
  globalThis.OffscreenCanvas = class { constructor(w, h) { return c.createCanvas(w, h); } };
  globalThis.createImageBitmap = async (img) => {
    const k = c.createCanvas(img.width, img.height);
    k.getContext("2d").putImageData(img, 0, 0);
    k.close = () => {};
    return k;
  };
  globalThis.self = globalThis;
  // PaddleOCR's library refuses a page opened from a file; the models still come from the folder (file: addresses).
  globalThis.location = new URL("http://localhost/");
  globalThis.crossOriginIsolated = false;
  globalThis.caches = { open: async () => { throw new Error("no Cache Storage"); } };
  let answer = null;
  globalThis.postMessage = (m) => { if (m.type === "ready" || m.type === "page" || m.type === "error") answer?.(m); };
  await import(pathToFileURL(join(code(), "assets/ocr-worker.js")).href);
  const ask = (msg) => new Promise((done) => { answer = done; self.onmessage({ data: msg }); });
  const ready = await ask({ type: "init", base: pathToFileURL(join(code(), "assets")).href + "/", ...MODELS, threads: 1 });
  if (ready.type === "error") fail(`the OCR reader didn't start: ${ready.message}`);
  send = ask;
  return send;
}

// One page's picture read by the OCR: its items (assemble.js), the figures cut out where the Markdown is saved.
async function ocrPage(k, index, figures) {
  const ask = await reader();
  const res = await ask({ type: "page", id: index, image: k.getContext("2d").getImageData(0, 0, k.width, k.height) });
  if (res.type === "error") throw new Error(res.message);
  const items = pageItems({ index, width: k.width, height: k.height, ...res.result }, { keepFurniture: true });
  if (figures) {
    const c = await canvasLib();
    for (const it of items.filter((i) => i.kind === "image")) {
      const [x0, y0, x1, y1] = it.box.map(Math.round);
      const crop = blank(c, x1 - x0, y1 - y0);
      crop.getContext("2d").drawImage(k, x0, y0, x1 - x0, y1 - y0, 0, 0, x1 - x0, y1 - y0);
      mkdirSync(figures, { recursive: true });
      writeFileSync(join(figures, it.name), crop.toBuffer("image/png"));
    }
  }
  return items;
}

// A PDF: pdf.js (legacy build, for Bun as for Node), its character maps and standard fonts from the folder.
async function openPdf() {
  const pdfjs = await import(pathToFileURL(join(code(), "node_modules/pdfjs-dist/legacy/build/pdf.mjs")).href);
  pdfjs.GlobalWorkerOptions.workerSrc = pathToFileURL(join(code(), "node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs")).href;
  const dist = join(OCR, "node_modules/pdfjs-dist");
  try {
    return await pdfjs.getDocument({ data: new Uint8Array(bytes), isEvalSupported: false, verbosity: 0,
      cMapUrl: dist + "/cmaps/", cMapPacked: true, standardFontDataUrl: dist + "/standard_fonts/" }).promise;
  } catch (e) {
    if (e?.name === "PasswordException") fail(`${file} has a password: ask the person for a copy without one`);
    fail(`${file} isn't a PDF that can be opened: ${e?.message || e}`);
  }
}
async function drawPdfPage(doc, p) {
  const c = await canvasLib();
  const page = await doc.getPage(p);
  const v1 = page.getViewport({ scale: 1 });
  const v = page.getViewport({ scale: Math.min(4, MAX_SIDE / Math.max(v1.width, v1.height)) });
  const k = blank(c, v.width, v.height);
  await page.render({ canvasContext: k.getContext("2d"), viewport: v }).promise;
  page.cleanup();
  return k;
}
async function pdfText(doc, p) {
  const page = await doc.getPage(p);
  const text = (await page.getTextContent()).items.map((i) => (i.str ?? "") + (i.hasEOL ? "\n" : "")).join("");
  page.cleanup();
  return text.replace(/[ \t]+\n/g, "\n").trim();
}

// Out of time with pages left: say where it stopped and how to go on.
function outOfTime(p, last, count) {
  if (p >= last || Date.now() - started < BUDGET_MS) return false;
  say(`document: stopped after page ${p} of ${count} (about ${Math.round(BUDGET_MS / 1000)} seconds of reading); the rest: ` +
    `document ${cmd} "${file}" --pages ${p + 1}-${last}${cmd === "read" && opt.ocr ? " --ocr" : ""}${opt.out ? ` --out "${opt.out}"` : ""}`);
  return true;
}

async function pictures() {
  const doc = await openPdf();
  const [a, b] = range(doc.numPages);
  mkdirSync(opt.out, { recursive: true });
  const stem = basename(file, extname(file));
  for (let p = a; p <= b; p++) {
    const out = join(opt.out, `${stem}-page-${p}.png`);
    writeFileSync(out, (await drawPdfPage(doc, p)).toBuffer("image/png"));
    console.log(out);
    if (outOfTime(p, b, doc.numPages)) break;
  }
}

async function read() {
  // Figures go beside a saved Markdown file (NAME-figures/), named as the Markdown names them; printed, they're
  // left out and the line says how to look at the page.
  const figures = opt.out ? join(dirname(resolve(opt.out)), `${basename(opt.out, extname(opt.out))}-figures`) : null;
  const pages = [];   // {p, text} (the PDF's own text) or {p, items} (read by the OCR)
  let count = 1;
  if (ext === ".pdf") {
    const doc = await openPdf();
    count = doc.numPages;
    const [a, b] = range(count);
    for (let p = a; p <= b; p++) {
      const text = opt.ocr ? "" : await pdfText(doc, p);
      if ((text.match(/\p{L}/gu) || []).length >= MIN_LETTERS) pages.push({ p, text });
      else {
        say(`document: page ${p} of ${count}: reading its picture`);
        pages.push({ p, items: await ocrPage(await drawPdfPage(doc, p), p, figures) });
      }
      if (outOfTime(p, b, count)) break;
    }
  } else {
    const c = await canvasLib();
    let img;
    try { img = await c.loadImage(bytes); } catch (e) { fail(`${file} isn't a picture that can be opened: ${e.message}`); }
    const s = Math.min(1, MAX_SIDE / Math.max(img.width, img.height));
    const k = blank(c, img.width * s, img.height * s);
    k.getContext("2d").drawImage(img, 0, 0, k.width, k.height);
    pages.push({ p: 1, items: await ocrPage(k, 1, figures) });
  }
  // Headers, footers and page numbers that repeat across the pages the OCR read are left out, as the converter does.
  const read = pages.filter((x) => x.items);
  dropRepeatedFurniture(read.map((x) => x.items)).forEach((items, i) => { read[i].items = items; });
  const parts = pages.map(({ p, text, items }) => {
    if (text !== undefined) return (count > 1 ? `<!-- page ${p} -->\n\n` : "") + text + "\n";
    let md = toMarkdown([items]);
    if (!figures) md = md.replace(/!\[(Figure|Formula)\]\(images\/[^)]+\)/g,
      (m, what) => `[${what.toLowerCase()} on this page: document pictures "${file}" --pages ${p} --out FOLDER shows it]`);
    else md = md.replaceAll("](images/", `](${basename(figures)}/`);
    return `<!-- page ${p}: read from its picture -->\n\n` + md;
  });
  const markdown = parts.join("\n");
  if (opt.out) {
    mkdirSync(dirname(resolve(opt.out)), { recursive: true });
    writeFileSync(opt.out, markdown);
    console.log(`${opt.out}: ${pages.length} page${pages.length === 1 ? "" : "s"}, ${read.length} read from ${read.length === 1 ? "its picture" : "their pictures"}`);
  } else await write(process.stdout, markdown);
}

try {
  await (cmd === "read" ? read() : pictures());
} catch (e) {
  fail(e?.message || String(e));
}
process.exit(0);   // pdf.js and ONNX Runtime keep handles open that would hold the command after its answer
