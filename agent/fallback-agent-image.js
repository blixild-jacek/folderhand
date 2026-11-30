// Copyright (c) 2026 Jacek Garbuliński Blixild, blixild.com
// SPDX-License-Identifier: Apache-2.0
// fallback-agent-image.js   the agent's image command (shims/image runs it on the Bun inside opencode): one picture
// drawn by the model service's image model from a description, saved as a new file in the work folder. It runs in
// the sandbox like any command of the agent's and reaches the service only through the network filter's model route,
// which adds the key (the sandbox holds a placeholder). Billed per picture, only when one comes back; every picture
// carries the service's marks (a watermark, XMP "trainedAlgorithmicMedia", C2PA). It never replaces a file.
//
//   image "DESCRIPTION" [--size WxH] [--format jpeg|webp|png] [--seed N] [--out FILE]
//
// The size and format are the service's to accept (1024x1024 by default; 1024x768 and 768x1024 on 28 Nov 2026), so a
// value it refuses comes back as its own message. Prints the new file's path; exit 1 with the reason when no picture
// came back.

const fs = require("fs");
const path = require("path");

const MODEL = "sensenova-u1.6";   // the service's image model
const USAGE = 'usage: image "DESCRIPTION" [--size WxH] [--format jpeg|webp|png] [--seed N] [--out FILE]';
const fail = (msg) => { console.error(`image: ${msg}`); process.exit(1); };

const opts = { size: "1024x1024", format: "jpeg" }, words = [];
const args = process.argv.slice(2);
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (["--size", "--format", "--seed", "--out"].includes(a)) {
    if (i + 1 >= args.length) fail(`${a} needs a value\n${USAGE}`);
    opts[a.slice(2)] = args[++i];
  } else if (a === "-h" || a === "--help") { console.log(USAGE); process.exit(0); }
  else words.push(a);
}
const prompt = words.join(" ").trim();
if (!prompt) fail(`no description\n${USAGE}`);
if (opts.seed !== undefined && !/^\d+$/.test(opts.seed)) fail("--seed takes a whole number");
const base = process.env.BLIXILD_API_BASE, key = process.env.BLIXILD_API_KEY;
if (!base || !key) fail("pictures need a Blixild AI key, and this folder isn't using Blixild AI now (it is set to the models on this Mac or another AI service; Settings, or `zsh start settings`, changes that); nothing was billed");
// Before anything is asked of the service: a picture made for a file that then can't be written would be billed and
// lost (found in the first test, 28 Nov 2026).
if (opts.out && fs.existsSync(opts.out)) fail(`${opts.out} already exists: give another --out (nothing was made or billed)`);

// A new file: the one asked for (refused if it exists), or images/ a name from the description and the time.
function target(ext) {
  if (opts.out) return opts.out;
  const slug = prompt.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "image";
  const t = new Date(), p2 = (n) => String(n).padStart(2, "0");
  const stamp = `${t.getFullYear()}${p2(t.getMonth() + 1)}${p2(t.getDate())}-${p2(t.getHours())}${p2(t.getMinutes())}${p2(t.getSeconds())}`;
  return path.join("images", `${slug}-${stamp}.${ext}`);
}

(async () => {
  const body = { model: MODEL, prompt, size: opts.size, output_format: opts.format };
  if (opts.seed !== undefined) body.seed = Number(opts.seed);
  let r, data;
  try {
    r = await fetch(`${base}/images/generations`, {
      method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
      body: JSON.stringify(body), signal: AbortSignal.timeout(180000) });
    data = await r.json().catch(() => ({}));
  } catch (e) { fail(`the service didn't answer (${e.name})`); }
  const said = (data.error && (data.error.message || data.error.code)) || "";
  if (r.status === 403) fail("pictures aren't open for this key yet; nothing was billed");
  if (r.status === 400 && data.error && data.error.code === "content_policy_violation")
    fail("refused by the service's content check (the description or the picture); nothing was billed");
  if (r.status === 503) fail("the image model is busy: try again in a minute; nothing was billed");
  if (r.status !== 200) fail(`the service answered ${r.status}${said ? `: ${said}` : ""}`);
  const item = (data.data || [])[0];
  if (!item || !item.b64_json) fail("the answer had no picture in it");
  const fmt = data.output_format || opts.format;
  const file = target(fmt === "jpeg" ? "jpg" : fmt);
  fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
  try { fs.writeFileSync(file, Buffer.from(item.b64_json, "base64"), { flag: "wx" }); }
  catch (e) { fail(e.code === "EEXIST" ? `${file} already exists: give another --out` : `couldn't save ${file} (${e.code || e.message})`); }
  console.log(file);
})();
