#!/usr/bin/env python3
# Copyright (c) 2026 Jacek Garbuliński Blixild, blixild.com
# SPDX-License-Identifier: Apache-2.0
"""decks/make.py   the pictures and screenshots of Folderhand's two presentations (getting-started.html and
use-cases.html beside this).

It reuses the guide's machinery (guide/make.py: the demo Mac in /Users/Shared/Anna, its environment, the guide's
own key, Playwright), and the agent's own image command for every picture (agent-image.js, the model service's
image model). Each screenshot is taken from a real session of the folder as built (dist), and the place of every
element a slide points at is measured on the page as it is shot and kept in shots.js, so the slides' marks sit on it.

    PATH=/opt/homebrew/Caskroom/miniconda/base/bin:$PATH python3 decks/make.py [STEP ...]
    steps: pictures (the image model's pictures in pictures.json, skipping those already made)
           portal (steps 1 and 2: the key on the dashboard copied, needs a local dev copy of the dashboard: PORTAL_DEV_SCRIPT)
           start (getting-started.html's screenshots, on the newest build in dist, with the guide's own key)
           signin (the first start signing in with Google or GitHub, on the newest build in dist, a stand-in portal)
           folder (only the Finder views of Folderhand's own folder, after a build that took in start's pictures)
           ucfinder (only the use-cases' web folder in Finder, from what the cases run left)
           cases (use-cases.html's screenshots: a bakery's folder from sample/, on the model service's key)
"""

import contextlib
import json
import os
import re
import subprocess
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
KIT = os.path.dirname(HERE)
BLX = os.path.join(KIT, "agent")
sys.path.insert(0, os.path.join(KIT, "guide"))
if "cases" in sys.argv[1:]:   # the use cases' person works in a bakery's folder; run `cases` on its own, not with `start`
    os.environ["GUIDE_WORKDIR"] = "/Users/Shared/Anna/Documents/Bakery"
import make as guide   # noqa: E402  (the demo Mac, its names, environment and key; Playwright)

N = guide.N
IMG = os.path.join(HERE, "img")


def service_key():
    """The model service's key in this Mac's Keychain (the same item the guide's main() reads)."""
    key = subprocess.run(["security", "find-generic-password", "-s", N["AI_KEY_ITEM"], "-w"], capture_output=True,
                         text=True).stdout.strip()
    if not key:
        raise SystemExit(f"no {N['AI_NAME']} key in this Mac's Keychain ({N['AI_KEY_ITEM']})")
    return key


def pictures(wanted=None):
    """The pictures in pictures.json, each drawn by the model service's image model through the agent's own image
    command, run here outside the sandbox with the key in its environment (never printed). One already made is kept.
    PICTURES=LIST.json draws another list of the same form instead, its files beside it (e.g. the brand's mark
    concepts, 6 Dec 2026); a "seed" in an entry is passed on."""
    env = {**os.environ, "BLIXILD_API_BASE": f"{N['AI_API']}/v1", "BLIXILD_API_KEY": service_key(), "BUN_BE_BUN": "1"}
    listing = os.path.abspath(os.environ.get("PICTURES") or os.path.join(HERE, "pictures.json"))
    for p in json.load(open(listing)):
        out = os.path.join(os.path.dirname(listing), p["out"])
        if os.path.exists(out) or (wanted and p["out"] not in wanted):
            continue
        os.makedirs(os.path.dirname(out), exist_ok=True)
        seed = ["--seed", str(p["seed"])] if "seed" in p else []
        r = subprocess.run(["opencode", os.path.join(BLX, "agent-image.js"), p["prompt"], "--size", p["size"],
                            "--out", out, *seed], env=env, capture_output=True, text=True)
        print(f"  {p['out']}: {(r.stdout or r.stderr).strip()}", flush=True)


TITLE = N["AGENT_TITLE"]
HOME_IN = os.path.join(guide.HOME, N["AGENT_HOME_IN"])
APP = f"{guide.FOLDER}/{TITLE}.app/Contents/MacOS/{N['AGENT_NAME']}"
KC = f"{guide.HOME}/demo.keychain-db"
SHOTS_JS = os.path.join(HERE, "shots.js")
VIEW = {"width": 1440, "height": 900}


def load_shots():
    if not os.path.exists(SHOTS_JS):
        return {}
    return json.loads(open(SHOTS_JS).read().split("=", 1)[1].rstrip().rstrip(";"))


def save_shots(rec):
    with open(SHOTS_JS, "w") as f:
        f.write("// Written by make.py: each screenshot's page size and the places of the elements its slides mark.\n")
        f.write("window.SHOTS = " + json.dumps(rec, indent=1, sort_keys=True) + ";\n")


def loc(page, sel):
    """A selector on the page, or inside the chat frame (opencode's page in the shell) when it begins with 'chat '."""
    return page.frame_locator("iframe").locator(sel[5:]) if sel.startswith("chat ") else page.locator(sel)


def chat_frame(page):
    return page.query_selector("iframe").content_frame()


def measure(page, boxes):
    """{label: selector} -> {label: [x, y, w, h]} in the page's pixels, for the elements that show. The last match, or
    the first where the selector ends in " @first"."""
    out = {}
    for label, sels in boxes.items():
        b = None
        for sel in sels if isinstance(sels, list) else [sels]:
            try:
                first = sel.endswith(" @first")
                l = loc(page, sel[:-7] if first else sel)
                b = (l.first if first else l.last).bounding_box(timeout=2000)
            except Exception:
                b = None
            if b and b["width"] > 0:
                break
        if b and b["width"] > 0:
            out[label] = [round(b["x"]), round(b["y"]), round(b["width"]), round(b["height"])]
        else:
            print(f"    (no {label}: {sels})", flush=True)
    return out


def shot(page, rec, name, boxes=None, clip=None, pad=24, **extra):
    """A screenshot and the places of the elements its slides mark. CLIP: selectors whose joint box (with PAD around it)
    is all the picture shows, for a page whose content is small on a wide window (the first-start and rules pages)."""
    found = measure(page, boxes or {})
    w, h = page.viewport_size["width"], page.viewport_size["height"]
    if clip:
        parts = [loc(page, c).first.bounding_box() for c in ([clip] if isinstance(clip, str) else clip)]
        parts = [b for b in parts if b]
        x0, y0 = max(0, min(b["x"] for b in parts) - pad), max(0, min(b["y"] for b in parts) - pad)
        x1, y1 = min(w, max(b["x"] + b["width"] for b in parts) + pad), max(b["y"] + b["height"] for b in parts) + pad
        area = {"x": round(x0), "y": round(y0), "width": round(x1 - x0), "height": round(y1 - y0)}
        page.screenshot(path=os.path.join(IMG, f"{name}.png"), clip=area, full_page=True)
        found = {k: [b[0] - area["x"], b[1] - area["y"], b[2], b[3]] for k, b in found.items()}
        w, h = area["width"], area["height"]
    else:
        page.screenshot(path=os.path.join(IMG, f"{name}.png"))
    rec[name] = {"w": w, "h": h, "boxes": found, **extra}
    print(f"  img/{name}.png", flush=True)


def listing(folder):
    """The folder as Finder shows it (no hidden files), with what kind each is."""
    items = []
    for name in sorted(os.listdir(folder), key=str.lower):
        if name.startswith("."):
            continue
        p = os.path.join(folder, name)
        if name.endswith(".app"):
            items.append({"name": name, "label": name[:-4], "kind": "app", "icon": "../img/app-icon.png"})
        elif os.path.isdir(p):
            items.append({"name": name, "kind": "folder"})
        else:
            items.append({"name": name, "kind": "doc"})
    return items


def finder(shots, rec, name, title, items, selected=None, favorite="Desktop", marks=(), chooser=False):
    """A Finder window drawn from a folder's contents (tools/finder.html); MARKS: names whose places the slides mark.
    CHOOSER: macOS's folder chooser instead, as the app opens it (its buttons marked as __choose, __cancel)."""
    page = shots.browser.new_page(viewport={"width": 1000, "height": 600}, device_scale_factor=2)
    page.goto(f"{shots.base}/tools/finder.html")
    page.evaluate("(a) => draw(a)", {"title": title, "items": items, "selected": selected, "favorite": favorite,
                                     "chooser": chooser, "prompt": f"Choose the folder {TITLE} works in"})
    win = page.locator("#window")
    page.wait_for_timeout(300)
    win.screenshot(path=os.path.join(IMG, f"{name}.png"))
    w = win.bounding_box()
    boxes = {}
    for m in marks:
        b = page.locator(f'[data-name="{m}"]').bounding_box()
        boxes[m] = [round(b["x"] - w["x"]), round(b["y"] - w["y"]), round(b["width"]), round(b["height"])]
    rec[name] = {"w": round(w["width"]), "h": round(w["height"]), "boxes": boxes}
    page.close()
    print(f"  img/{name}.png", flush=True)


def app_link(env, timeout=90):
    """Start the app's program as a double-click does (no browser here) and wait for its page's address."""
    subprocess.run([APP], env=env, check=True)
    opened = os.path.join(HOME_IN, "open")
    for _ in range(timeout * 2):
        files = os.listdir(opened) if os.path.isdir(opened) else []
        if files:
            return open(os.path.join(opened, files[0])).read().strip()
        time.sleep(0.5)
    raise SystemExit(f"the app gave no page in {timeout} s (its log: {guide.HOME}/{N['AGENT_LOGS_IN']}/app.log)")


def app_gone(timeout=60):
    for _ in range(timeout * 2):
        if subprocess.run(["pgrep", "-f", f"{guide.FOLDER}/{N['AGENT_PART']}/agent/launch app"], capture_output=True).returncode:
            return
        time.sleep(0.5)
    raise SystemExit("the app didn't stop")


def ask(page, text):
    loc(page, VIEW_BOXES["prompt"]).click()
    page.keyboard.type(text, delay=12)


def wait_idle(page, quiet=8, timeout=240):
    """Until the conversation has stopped changing for QUIET seconds (the agent has finished its turn)."""
    end, last, still = time.time() + timeout, None, 0
    while time.time() < end:
        now = chat_frame(page).evaluate("() => document.body.innerText.length")
        still = still + 1 if now == last else 0
        last = now
        if still >= quiet:
            return
        page.wait_for_timeout(1000)


# The view is Folderhand's shell page (web/shell.html): a header, the conversations, the chat (opencode's page in a
# frame: selectors that begin with "chat " are inside it) and the folder's files.
VIEW_BOXES = {"prompt": 'chat [data-component="prompt-input"]', "send": 'chat button[aria-label="Send"]',
              "model": 'chat [data-component="prompt-model-control"]', "mode": 'chat [data-component="prompt-agent-control"]',
              "header": "header", "bar": "header", "stop": "#stop", "folder": "#folder", "saved": "#saved", "rules": "#rules",
              "sessions": "#sessions", "files": "#files", "chat": "#chat", "new": "#new", "reveal": "#reveal",
              "session": "#session-list .row.active", "crumbs": "#crumbs"}
WORK = guide.WORKDIR                        # the person's own folder: Folderhand sits inside it (the one-folder model)
WORK2 = f"{guide.HOME}/Documents/Bakery"    # another project, which the copy of the Folderhand folder is put into
SETUP_CLIP = ["main"]                       # the first-start page's own part of the window
BAR_CLIP = ["header"]                       # the header strip: brand, folder, saved, Rules, Stop
CHAT_CLIP = ["#chat"]                       # the conversation alone: larger on a slide
RULES_SEL = {"state": "#state", "list": "#list", "accept": "#accept", "pause": "#pause", "kind": "#kind", "dir": "#dir",
             "task": "#task", "add": "#add-go", "runs": "#runs", "card": "#rules-card", "form": "#add"}


def header_shot(page, rec, name, boxes):
    """The shell's header strip alone, at a narrower window so a slide shows it large (the header spreads over the
    window's width)."""
    page.set_viewport_size({"width": 940, "height": VIEW["height"]})
    page.wait_for_timeout(700)
    shot(page, rec, name, boxes, clip=["header"], pad=0)
    page.set_viewport_size(VIEW)
    page.wait_for_timeout(700)


def view_ready(page, timeout=180):
    """The shell with its chat frame loaded: the place to type is there."""
    page.wait_for_selector("iframe", timeout=timeout * 1000)
    loc(page, VIEW_BOXES["prompt"]).wait_for(timeout=timeout * 1000)
    page.wait_for_timeout(3000)


def key_way(page, between=None):
    """From the first-start page's sign-in (0.10.0) to the model service's key among the other ways (BETWEEN, if
    given, runs with the list of ways open)."""
    page.click("#other")
    page.wait_for_selector("#ways-list button", state="visible", timeout=10000)
    if between:
        between()
    page.click('#ways-list [data-way="blixild"]')
    page.wait_for_selector("#key", state="visible", timeout=10000)


def wait_saved(page, timeout=60):
    """Until the bar says the conversations were saved in the folder (every 30 s while the app runs)."""
    page.wait_for_function("() => /Saved/.test((document.getElementById('saved') || {}).textContent || '')",
                           timeout=timeout * 1000)


def folder_pictures(shots, rec):
    """Folderhand's own folder in Finder, as the newest build unzips (the zip in Downloads, what's inside, the app)."""
    version = open(os.path.join(KIT, "VERSION")).read().strip()
    zip_name = f"{TITLE}-{version}.zip"
    finder(shots, rec, "finder-downloads", "Downloads", [{"name": zip_name, "kind": "doc"}, {"name": TITLE, "kind": "folder"}],
           selected=TITLE, favorite="Downloads", marks=(zip_name, TITLE))
    items = listing(guide.FOLDER)
    finder(shots, rec, "finder-folder", TITLE, items, marks=[i["name"] for i in items])
    finder(shots, rec, "finder-app", TITLE, items, selected=f"{TITLE}.app", marks=(f"{TITLE}.app",))


def folder():
    """Only Folderhand's folder in Finder, again: after a build that took in pictures start made (the folder's guide
    shows some of them), so the Finder views show the folder as it now ships (the guide's two sample files out of it:
    in this presentation they're in the person's own folder)."""
    guide.fresh_folder()
    for name in ("meeting-notes.txt", "orders.csv"):
        os.remove(os.path.join(guide.WORKDIR, name))
    rec = load_shots()
    shots = guide.Shots(directory=HERE)
    try:
        folder_pictures(shots, rec)
    finally:
        save_shots(rec)
        shots.close()


def start():
    """The getting-started presentation's screenshots: Folderhand unzipped, the person's own folder (~/Documents/Office)
    chosen on the first-start page, a first task and a file, the conversation saved in the folder as it goes, Stop, the
    second start, the rules page (a rule written, accepted, run), another folder opened from the bar, and the words of
    the folder-in-use question."""
    import shutil
    guide.fresh_folder()
    os.makedirs(WORK2, exist_ok=True)   # (the person's files are in their folder already: fresh_folder puts them beside Folderhand)
    rec = load_shots()
    shots = guide.Shots(directory=HERE)
    try:
        folder_pictures(shots, rec)
        docs = listing(os.path.dirname(WORK))
        finder(shots, rec, "finder-documents", "Documents", docs, selected="Office", favorite="Documents", marks=("Office",))
        work = listing(WORK)
        finder(shots, rec, "finder-work", "Office", work, favorite="Documents", marks=[i["name"] for i in work])

        # The first start on a Mac: no settings, no key, no folder chosen yet.
        for f in ("settings",):
            with contextlib.suppress(FileNotFoundError):
                os.remove(os.path.join(HOME_IN, f))
        subprocess.run(["security", "delete-generic-password", "-s", N["AI_KEY_ITEM"], KC], capture_output=True)
        env = {**guide.environment(None), "FOLDERHAND_NO_OPEN": "1"}
        link = app_link(env)
        page = shots.browser.new_page(viewport=VIEW, device_scale_factor=2, color_scheme="light")
        page.goto(link)
        page.wait_for_selector("#models input:visible, #providers .provider:visible", timeout=30000)
        if page.is_visible("#providers .provider"):
            # The portal offers signing in (0.10.0): the key is one of the other ways, and the setup pictures (the
            # whole form at once) aren't there to take; signin shoots this page.
            print("  setup pictures not shot: the first start offers signing in", flush=True)
            key_way(page)
            page.fill("#key", guide.guide_key())   # the guide's own throwaway key, typed here, never shown
        else:
            setup = {"promise": "#card > p", "models": "#models",
                     "key": "#key", "hint": "#key + .hint", "search": "label.choice:has(#search)", "start": "#go"}
            shot(page, rec, "setup", setup, clip=SETUP_CLIP)
            # Each step after the whole page: only its own part, so the slide can show it large.
            page.locator("#models label").first.click()
            shot(page, rec, "setup-model", {"qwen": "#models label >> nth=0", "models": "#models"}, clip=["#models"], pad=12)
            page.fill("#key", guide.guide_key())   # the guide's own throwaway key, typed here, never shown
            shot(page, rec, "setup-key", {"key": "#key", "hint": "#key + .hint"}, clip=["label.title", "#key + .hint"], pad=12)
            shot(page, rec, "setup-search", {"search": "label.choice:has(#search)", "start": "#go"}, clip=["label.title", "#go"], pad=12)
            shot(page, rec, "setup-filled", {"start": "#go"}, clip=SETUP_CLIP)   # the whole page, answered
        page.click("#go")
        shot(page, rec, "setup-checking-key", {"say": "#say"}, clip=SETUP_CLIP)
        page.wait_for_function("() => /only this folder/.test(document.getElementById('say').textContent)", timeout=60000)
        shot(page, rec, "setup-sandbox", {"say": "#say"}, clip=SETUP_CLIP)
        view_ready(page)
        shot(page, rec, "view", {k: VIEW_BOXES[k] for k in ("header", "sessions", "chat", "files", "prompt", "send", "model",
                                                             "folder", "saved", "rules", "stop", "new", "reveal")})
        shot(page, rec, "view-files", {"files": "#files", "hint": "#files .hint", "reveal": "#reveal", "crumbs": "#crumbs",
                                       "notes": '#file-list .row:has-text("meeting-notes.txt")',
                                       "orders": '#file-list .row:has-text("orders.csv")'}, clip=["#files h2", "#file-list .row:last-child"], pad=12)

        # A first task, and a file made.
        ask(page, "Read meeting-notes.txt and list what we decided, in three short points.")
        shot(page, rec, "task-typed", {"prompt": VIEW_BOXES["prompt"], "send": VIEW_BOXES["send"]}, clip=CHAT_CLIP, pad=0)
        loc(page, VIEW_BOXES["send"]).click()
        page.wait_for_timeout(1200)
        shot(page, rec, "task-working", {"asked": "chat text=Read meeting-notes.txt and list"}, clip=CHAT_CLIP, pad=0)
        loc(page, "chat text=Thursday").first.wait_for(timeout=240000)
        wait_done(page, folder=WORK)
        shot(page, rec, "task-answer", {"answer": "chat ul:has-text('Thursday')", "read": "chat text=Explored"}, clip=CHAT_CLIP, pad=0)
        ask(page, "Total the orders in orders.csv for each customer and save the totals to totals.csv.")
        loc(page, VIEW_BOXES["send"]).click()
        for _ in range(120):
            if os.path.exists(os.path.join(WORK, "totals.csv")):
                break
            page.wait_for_timeout(2000)
        wait_done(page, folder=WORK)
        # (the Write line: its label is a few wrappers inside the row, which is what is marked; the first one in the conversation)
        shot(page, rec, "file-made", {"write": 'chat :text-is("Write") >> xpath=../../../.. @first'}, clip=CHAT_CLIP, pad=0)
        # Saved as it goes: the header's time, then the folder column, which lists what was made and the folder's
        # Conversations/ (a page for this conversation).
        page.wait_for_timeout(31000)
        wait_saved(page, timeout=240)
        page.wait_for_timeout(4500)   # (the column reads the folder every 3 s)
        shot(page, rec, "files-after", {"files": "#files", "totals": '#file-list .row:has-text("totals.csv")',
                                        "convs": '#file-list .row:has-text("Conversations")'}, clip=["#files h2", "#file-list .row:last-child"], pad=12)
        header_shot(page, rec, "saved-bar", {"saved": VIEW_BOXES["saved"], "folder": VIEW_BOXES["folder"]})
        shot(page, rec, "view-sessions", {"sessions": "#sessions", "session": VIEW_BOXES["session"], "new": "#new"},
             clip=["#sessions .colhead", "#session-list .row:last-child"], pad=14)
        work = listing(WORK)
        finder(shots, rec, "finder-after", "Office", work, selected="totals.csv", favorite="Documents",
               marks=[i["name"] for i in work if i["name"] in ("totals.csv", "AGENTS.md", "Conversations")])
        convs = sorted(os.listdir(os.path.join(WORK, "Conversations")))
        finder(shots, rec, "finder-conversations", "Conversations", [{"name": c, "kind": "doc"} for c in convs],
               selected=convs[-1] if convs else None, favorite="Documents", marks=convs[-1:])
        rec["conversation-page"] = {"w": 0, "h": 0, "boxes": {}, "name": convs[-1] if convs else "",
                                    "text": open(os.path.join(WORK, "Conversations", convs[-1])).read() if convs else ""}

        # Stop with the bar.
        header_shot(page, rec, "stop-bar", {"stop": VIEW_BOXES["stop"]})
        said = {}
        page.on("dialog", lambda d: (said.update(text=d.message), d.accept()))
        page.locator(VIEW_BOXES["stop"]).click()
        page.wait_for_timeout(1500)
        shot(page, rec, "stopped", {"words": "body p"}, confirm=said.get("text", ""))
        page.close()
        app_gone()

        # The second start: the choices, key and folder are kept, so it opens the last conversation in Office.
        link = app_link(env)
        page = shots.browser.new_page(viewport=VIEW, device_scale_factor=2, color_scheme="light")
        page.goto(link)
        view_ready(page)
        shot(page, rec, "again", {"session": VIEW_BOXES["session"], "folder": VIEW_BOXES["folder"],
                                  "asked": "chat text=Read meeting-notes.txt and list"})

        # The rules page, from the bar: a rule written, accepted, on, and run on a dropped file.
        with page.context.expect_page() as opened:
            page.locator(VIEW_BOXES["rules"]).click()
        rules = opened.value
        rules.set_viewport_size({"width": 1280, "height": 1100})
        rules.wait_for_function("() => /No rules|Waiting|On:/.test(document.getElementById('state-title').textContent)", timeout=20000)
        shot(rules, rec, "rules-empty", RULES_SEL, clip=["#rules-card", "#add"])
        rules.select_option("#kind", "added")
        rules.fill("#dir", "inbox")
        rules.fill("#task", "Read the new file and write a short summary of it to summaries/, named like the file. "
                            "If it asks us to do something, list what and by when at the end.")
        shot(rules, rec, "rules-add", RULES_SEL, clip=["#add"])
        rules.click("#add-go")
        rules.wait_for_function("() => /Waiting/.test(document.getElementById('state-title').textContent)", timeout=20000)
        rules.evaluate("() => window.scrollTo(0, 0)")
        shot(rules, rec, "rules-waiting", RULES_SEL, clip=["#rules-card"])
        rules.click("#accept")
        rules.wait_for_function("() => /On:/.test(document.getElementById('state-title').textContent)", timeout=30000)
        shot(rules, rec, "rules-on", RULES_SEL, clip=["#rules-card"])
        page.bring_to_front()
        page.wait_for_function("() => /Rules on/.test(document.getElementById('rules-text').textContent)", timeout=30000)
        header_shot(page, rec, "bar-rules-on", {"rules": VIEW_BOXES["rules"]})
        shutil.copy(os.path.join(HERE, "..", "guide", "sample", "supplier-letter.txt"), os.path.join(WORK, "inbox"))
        for _ in range(150):
            if [f for f in os.listdir(WORK) if f == "summaries"] and os.listdir(os.path.join(WORK, "summaries")):
                runs = os.path.join(WORK, N["AGENT_PART"], "runs")
                if os.path.isdir(runs) and any("supplier-letter" in open(os.path.join(runs, r)).read() for r in os.listdir(runs)):
                    break
            time.sleep(2)
        rules.bring_to_front()
        rules.wait_for_timeout(6000)   # the page reads the rules every 5 s
        shot(rules, rec, "rules-ran", RULES_SEL, clip=[".card:has(#runs)"])
        summaries = sorted(os.listdir(os.path.join(WORK, "summaries"))) if os.path.isdir(os.path.join(WORK, "summaries")) else []
        finder(shots, rec, "finder-summaries", "summaries", [{"name": f, "kind": "doc"} for f in summaries],
               selected=summaries[0] if summaries else None, favorite="Documents", marks=summaries[:1])
        rec["summary-text"] = {"w": 0, "h": 0, "boxes": {}, "name": summaries[0] if summaries else "",
                               "text": open(os.path.join(WORK, "summaries", summaries[0])).read() if summaries else ""}
        rules.click("#pause")
        rules.wait_for_timeout(1500)
        rules.close()

        page.bring_to_front()
        page.wait_for_function("() => document.getElementById('rules-text').textContent === 'Rules'", timeout=30000)   # paused
        page.evaluate("fetch('/folderhand/stop', { method: 'POST' })")
        page.wait_for_timeout(1000)
        page.close()
        app_gone()
        copy_shots(shots, rec, env)

        # Someone else has the folder open: the words the app's question shows (the folder's own lock tool).
        with open(os.path.join(WORK, N["AGENT_PART"], "in-use"), "w") as f:
            f.write(json.dumps({"who": "tom@toms-macbook-air", "since": int(time.time()) - 1800}) + "\n")
        agent = os.path.join(guide.FOLDER, N["AGENT_PART"], "agent")
        held = subprocess.run(["/bin/zsh", "-fc", 'BLX=$1; source "$1/agent-env.zsh" && BUN_BE_BUN=1 opencode '
                               '"$1/agent-tools.js" folder lock "$2"', "_", agent, WORK],
                              env={**guide.environment(None),
                                   "PATH": f"{guide.FOLDER}/{N['AGENT_PART']}/opencode/{os.uname().machine}:/usr/bin:/bin"},
                              capture_output=True, text=True)
        tail = re.search(r'dialog "\$held (.*?)"', open(os.path.join(KIT, "launch")).read()).group(1)   # the dialog's words, as launch passes them to its dialog
        rec["in-use-words"] = {"w": 0, "h": 0, "boxes": {}, "text": f"{(held.stdout or held.stderr).strip()} {tail}"}
        os.remove(os.path.join(WORK, N["AGENT_PART"], "in-use"))
    finally:
        save_shots(rec)
        for s in list(guide.Session.open):
            s.close()
        shots.close()
        subprocess.run(["pkill", "-f", f"{guide.FOLDER}/{N['AGENT_PART']}/agent/launch app"])


def signin():
    """The first start signing in in place of a key: the first-start page offering Continue with Google or GitHub, the
    start going on by itself once the browser is back, and the ready view. The portal is the stand-in of check.sh's
    step 27 (windows-test/portal-stub.js): it stands in for Google's account page too and sends the browser straight
    back, so that page is not among these pictures. It hands out the guide's own key for the code, and the door checks
    that key with the model service as it would a real one."""
    key = guide.guide_key()
    if not key:
        raise SystemExit("signin: the stand-in portal hands out the guide's own key (guide_key says how to make it)")
    guide.fresh_folder()
    rec = load_shots()
    shots = guide.Shots(directory=HERE)
    portfile = os.path.join(guide.HOME, "portal.port")
    stub = subprocess.Popen([os.path.join(guide.FOLDER, N["AGENT_PART"], "opencode", os.uname().machine, "opencode"),
                             os.path.join(KIT, "windows-test", "portal-stub.js"), portfile],
                            env={**guide.environment(None), "STUB_KEY": key, "BUN_BE_BUN": "1"},
                            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        for _ in range(40):
            if os.path.isfile(portfile) and os.path.getsize(portfile):
                break
            time.sleep(0.25)
        with open(portfile) as f:
            portal_at = f"http://127.0.0.1:{f.read().strip()}"
        link = app_link({**guide.environment(None), "FOLDERHAND_PORTAL": portal_at})
        page = shots.browser.new_page(viewport=VIEW, device_scale_factor=2, color_scheme="light")
        page.goto(link)
        page.wait_for_selector("#providers .provider", state="visible", timeout=30000)
        shot(page, rec, "signin-offered", {"providers": "#providers", "google": '#providers [data-provider="google"]',
                                           "github": '#providers [data-provider="github"]', "terms": "#connect-hint",
                                           "other": "#other-line"}, clip=SETUP_CLIP)
        key_way(page, lambda: shot(page, rec, "signin-ways", {"ways": "#ways-list", "back": "#ways-back"}, clip=SETUP_CLIP))
        shot(page, rec, "signin-key", {"key": "#key", "start": "#go", "back": "#back-ways"}, clip=SETUP_CLIP)
        page.click("#back-ways")
        page.click("#ways-back")
        page.click('#providers [data-provider="google"]')
        page.wait_for_function("() => /only this folder/.test(document.getElementById('say').textContent)", timeout=60000)
        shot(page, rec, "signin-starting", {"signed": "#signed-in", "say": "#say"}, clip=SETUP_CLIP)
        # A build without the full rules check's passes (not a release build) stops here, at the start's guard.
        page.wait_for_function("() => document.querySelector('iframe') || /didn't start|haven't been checked/.test("
                               "(document.getElementById('say') || {}).textContent || '')", timeout=180000)
        if page.query_selector("iframe"):
            view_ready(page)
            shot(page, rec, "signin-ready", {k: VIEW_BOXES[k] for k in ("header", "model", "prompt")})
        else:
            print(f"  signin-ready not shot, the start stopped: {page.text_content('#say')[:160]}", flush=True)
        page.evaluate("fetch('/folderhand/stop', { method: 'POST' })")
        page.wait_for_timeout(1000)
        page.close()
        app_gone()
    finally:
        stub.terminate()
        save_shots(rec)
        shots.close()
        subprocess.run(["pkill", "-f", f"{guide.FOLDER}/{N['AGENT_PART']}/agent/launch app"])


def copy_shots(shots, rec, env):
    """The Folderhand folder copied into another project (~/Documents/Bakery): the copy notices and asks before it
    starts fresh there. The Office start has ended; any earlier copy and its state are cleared first."""
    import shutil
    copy = os.path.join(WORK2, TITLE)
    subprocess.run(["pkill", "-f", f"{copy}/{N['AGENT_PART']}/agent/launch app"])
    shutil.rmtree(copy, ignore_errors=True)
    shutil.rmtree(os.path.join(WORK2, N["AGENT_PART"]), ignore_errors=True)
    for f in ("AGENTS.md", "Conversations"):   # what an earlier start there left
        shutil.rmtree(os.path.join(WORK2, f), ignore_errors=True)
        if os.path.isfile(os.path.join(WORK2, f)):
            os.remove(os.path.join(WORK2, f))
    subprocess.run(["ditto", guide.FOLDER, copy], check=True)
    items = listing(WORK2)
    finder(shots, rec, "finder-copied", "Bakery", items, selected=TITLE, favorite="Documents", marks=(TITLE,))
    shutil.rmtree(os.path.join(HOME_IN, "open"), ignore_errors=True)
    subprocess.run([f"{copy}/{TITLE}.app/Contents/MacOS/{N['AGENT_NAME']}"], env=env, check=True)
    link = None
    for _ in range(180):
        files = os.listdir(os.path.join(HOME_IN, "open")) if os.path.isdir(os.path.join(HOME_IN, "open")) else []
        if files:
            link = open(os.path.join(HOME_IN, "open", files[0])).read().strip()
            break
        time.sleep(0.5)
    page = shots.browser.new_page(viewport=VIEW, device_scale_factor=2, color_scheme="light")
    page.goto(link)
    page.wait_for_selector("#fresh:visible", timeout=60000)
    shot(page, rec, "copy-asks", {"say": "#copy-say", "fresh": "#fresh", "cancel": "#no-fresh"}, clip=SETUP_CLIP)
    page.click("#fresh")
    page.close()
    view = None   # the start writes the view's own address (with its token) to the open file once it is ready
    for _ in range(240):
        files = os.listdir(os.path.join(HOME_IN, "open")) if os.path.isdir(os.path.join(HOME_IN, "open")) else []
        text = open(os.path.join(HOME_IN, "open", files[0])).read().strip() if files else ""
        if "/session" in text:
            view = text
            break
        time.sleep(1)
    page = shots.browser.new_page(viewport=VIEW, device_scale_factor=2, color_scheme="light")
    page.goto(view)
    view_ready(page)
    shot(page, rec, "copied", {"folder": VIEW_BOXES["folder"], "files": "#files", "prompt": VIEW_BOXES["prompt"]})
    page.evaluate("fetch('/folderhand/stop', { method: 'POST' })")
    page.wait_for_timeout(1000)
    page.close()
    for _ in range(60):
        if subprocess.run(["pgrep", "-f", f"{copy}/{N['AGENT_PART']}/agent/launch app"], capture_output=True).returncode:
            break
        time.sleep(0.5)


def copyonly():
    """Only the copy pictures (finder-copied, copy-asks, copied), on the demo Mac as `start` left it."""
    rec = load_shots()
    shots = guide.Shots(directory=HERE)
    try:
        copy_shots(shots, rec, {**guide.environment(None), "FOLDERHAND_NO_OPEN": "1"})
    finally:
        save_shots(rec)
        shots.close()


def portal(port=3107):
    """Steps 1 and 2: the key a new account comes with, copied on the Blixild AI dashboard, run on this Mac by the dashboard's
    own dev script, named in PORTAL_DEV_SCRIPT (not part of this repository: a throwaway database deleted when it stops, made-up model replies, no email or
    payments), signed in as its made-up Dev User. The key shown once is blurred before the screenshot."""
    import signal
    script = os.environ.get("PORTAL_DEV_SCRIPT")
    if not script:
        raise SystemExit("portal: set PORTAL_DEV_SCRIPT to the dashboard's dev script (its pictures are already in img/)")
    proc = subprocess.Popen(["sh", script, "--real-models", str(port)], stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                            text=True, start_new_session=True)
    rec = load_shots()
    shots = None
    try:
        cookie = None
        for line in proc.stdout:
            m = re.search(r'better-auth\.session_token=([^;"]+)', line)
            if m:
                cookie = m.group(1)
                break
        if not cookie:
            raise SystemExit("portal: no session cookie from dev-signed-in.sh")
        threading_drain(proc)
        base = f"http://localhost:{port}"
        for _ in range(180):
            if subprocess.run(["curl", "-s", "-o", "/dev/null", "-m", "5", base], capture_output=True).returncode == 0:
                break
            time.sleep(1)
        shots = guide.Shots(directory=HERE)
        ctx = shots.browser.new_context(viewport=VIEW, device_scale_factor=2, color_scheme="light")
        ctx.add_cookies([{"name": "better-auth.session_token", "value": cookie, "url": base}])
        page = ctx.new_page()
        page.goto(f"{base}/dashboard", timeout=180000)
        page.wait_for_selector('h2:text-is("API key")', timeout=180000)
        # Development mode's own badge off; the clipboard stood in for (a headless browser has none to write to).
        page.add_style_tag(content="nextjs-portal { display: none !important; }")
        page.evaluate("() => { Object.defineProperty(navigator, 'clipboard', { value: { writeText: async () => {}, write: async () => {} } }); }")
        page.wait_for_timeout(1500)
        keys = 'section:has(h2:text-is("API key"))'
        copy = 'button:has-text("Copy API key")'
        shot(page, rec, "portal-dashboard", {"keys": keys, "copy": copy})
        # The key a new account comes with, copied as it is.
        page.click(copy)
        # The full key comes from the portal first (the dev server builds that call the first time: seconds, not 0.4 s).
        page.wait_for_selector('button:has-text("Copied")', timeout=60000)
        shot(page, rec, "portal-copied", {"copy": ['button:has-text("Copied") >> nth=0', copy], "newest": f'{keys} code >> nth=0'})
        ctx.close()
    finally:
        save_shots(rec)
        if shots:
            shots.close()
        with contextlib.suppress(ProcessLookupError):
            os.killpg(proc.pid, signal.SIGTERM)
        proc.wait(timeout=60)


def wait_done(page, timeout=900, folder=None):
    """Until the agent's turn is over: opencode's own record of the conversation (through the browser view) has a last
    reply that finished with no more tool calls to make; where that can't be read, the page quiet for 20 s. FOLDER: the
    work folder (the Folderhand folder unless another was chosen)."""
    end = time.time() + timeout
    while time.time() < end:
        sid = re.search(r"/session/(ses_[A-Za-z0-9]+)", page.url)
        state = None
        if sid:
            state = page.evaluate("""async ([id, dir]) => { try {
                const r = await fetch(`/session/${id}/message`, { headers: { "x-opencode-directory": dir } });
                const m = await r.json(); const last = m[m.length - 1];
                if (!last || last.info.role !== "assistant") return "busy";
                return last.info.time && last.info.time.completed && last.info.finish !== "tool-calls" ? "done" : "busy";
              } catch (e) { return null; } }""", [sid.group(1), folder or guide.FOLDER])
        if state == "done":
            page.wait_for_timeout(3000)
            return
        if state is None and sid:
            return wait_idle(page, quiet=20, timeout=max(30, int(end - time.time())))
        page.wait_for_timeout(2000)
    print("    (the agent was still working at the time limit)", flush=True)


CASES = [
    ("uc-photos", "Make smaller copies of the photos in photos/ for our website: 1200 pixels wide, as JPEGs in a new "
     "folder web/. Then look at each photo and write a one-sentence description of it for people who can't see it, "
     "in web/alt-text.md.", "web/alt-text.md"),
    ("uc-expenses", "expenses.csv is messy: dates in different formats, amounts with $ signs and commas, categories "
     "spelled differently and a row typed twice. Make a clean copy, expenses-clean.csv, with dates as YYYY-MM-DD, "
     "amounts as plain numbers, one spelling per category and the duplicate removed. Then make monthly.csv with the "
     "total for each month and category, and draw a simple bar chart of the monthly totals as chart.svg.", "chart.svg"),
    ("uc-letters", "Read the letters in letters/ and make deadlines.md: a table with the date, who it's from, what "
     "they want us to do and what happens if we miss it, soonest first.", "deadlines.md"),
    ("uc-flyer", "We're holding a bake sale at the shop on Saturday 12 December, 9:00 to 13:00, at 14 Linden Street. "
     "Make a picture for the flyer with the image command: bread and cakes on a table, warm morning light, no text in "
     "the picture. Then make flyer.html with the picture, a headline, the date, time and place, ready to print on A4.",
     "flyer.html"),
]


def cases():
    """The use-cases presentation's screenshots: a bakery's own folder (~/Documents/Bakery, from sample/), chosen for the
    app on this Mac; four tasks in the browser view on the model service's key (the picture needs its image route),
    each typed, at work and answered; their results; then a rule for new orders written and accepted on the rules page
    and run while nobody watches. Every result shown is the file the agent made."""
    import shutil
    guide.fresh_folder()
    for name in ("meeting-notes.txt", "orders.csv"):
        os.remove(os.path.join(guide.WORKDIR, name))
    sample = os.path.join(HERE, "sample")
    F = guide.WORKDIR   # the bakery's folder, with Folderhand inside it
    os.makedirs(F, exist_ok=True)
    for name in ("photos", "letters"):
        shutil.copytree(os.path.join(sample, name), os.path.join(F, name))
    shutil.copy(os.path.join(sample, "expenses.csv"), F)
    os.makedirs(HOME_IN, exist_ok=True)
    with open(os.path.join(HOME_IN, "settings"), "w") as f:
        f.write("MODEL=qwen3.8-27b CONSOLE=0 BROWSER=1 SEARCH=0 LOCAL=0\n")
    results = os.path.join(IMG, "results")
    os.makedirs(results, exist_ok=True)
    rec = load_shots()
    shots = guide.Shots(directory=HERE)
    key = service_key()
    try:
        items = [i for i in listing(F) if i["name"] != TITLE]
        finder(shots, rec, "uc-folder", "Bakery", items, favorite="Documents", marks=[i["name"] for i in items])
        inputs = rec.setdefault("inputs", {"w": 0, "h": 0, "boxes": {}})
        inputs["text"] = {"expenses.csv": open(os.path.join(sample, "expenses.csv")).read(),
                          "RULES.md": open(os.path.join(sample, "RULES.md")).read(),
                          "orders/hill-street-cafe.txt": open(os.path.join(sample, "orders", "hill-street-cafe.txt")).read()}
        rec["asks"] = {"w": 0, "h": 0, "boxes": {}, "text": {name: text for name, text, _ in CASES}}
        inputs["letters"] = {f: open(os.path.join(sample, "letters", f)).read() for f in sorted(os.listdir(os.path.join(sample, "letters")))}
        photos = sorted(os.listdir(os.path.join(F, "photos")))
        finder(shots, rec, "uc-photos-finder", "photos", [{"name": p, "kind": "image", "thumb": f"../sample/photos/{p}"}
                                                          for p in photos], favorite="Documents")
        link = app_link({**guide.environment(key), "FOLDERHAND_NO_OPEN": "1"})
        page = shots.browser.new_page(viewport=VIEW, device_scale_factor=2, color_scheme="light")
        page.goto(link)
        view_ready(page)
        new = page.url.split("?")[0]
        new = re.sub(r"/session/.*", "/session", new)   # a new conversation for each job
        for name, text, made in CASES:
            print(f"  {name}", flush=True)
            page.goto(new)
            view_ready(page)
            ask(page, text)
            shot(page, rec, f"{name}-typed", {"prompt": VIEW_BOXES["prompt"], "send": VIEW_BOXES["send"]}, clip=CHAT_CLIP, pad=0)
            loc(page, VIEW_BOXES["send"]).click()
            page.wait_for_timeout(25000)
            shot(page, rec, f"{name}-working", {"asked": f"chat text={text[:40]}"}, clip=CHAT_CLIP, pad=0)
            wait_done(page, folder=F)
            shot(page, rec, f"{name}-answer", {"asked": f"chat text={text[:40]}"}, clip=CHAT_CLIP, pad=0,
                 made=os.path.exists(os.path.join(F, made)))
            chat_frame(page).evaluate("() => { const s = [...document.querySelectorAll('*')].find(e => e.scrollHeight > e.clientHeight + 50 && getComputedStyle(e).overflowY !== 'visible' && e.getBoundingClientRect().width > 400); if (s) s.scrollTop = 0; }")
            page.wait_for_timeout(800)
            shot(page, rec, f"{name}-steps", {"asked": f"chat text={text[:40]}"}, clip=CHAT_CLIP, pad=0)
        # Job 5, while nobody watches: a rule for new orders written and accepted on the rules page, an order dropped in.
        rule = open(os.path.join(sample, "RULES.md")).read().split("## When a file is added to orders/", 1)[1].strip()
        with page.context.expect_page() as opened:
            page.locator(VIEW_BOXES["rules"]).click()
        rules = opened.value
        rules.set_viewport_size({"width": 1280, "height": 1100})
        rules.wait_for_function("() => /No rules|Waiting|On:/.test(document.getElementById('state-title').textContent)", timeout=20000)
        rules.select_option("#kind", "added")
        rules.fill("#dir", "orders")
        rules.fill("#task", rule)
        shot(rules, rec, "uc-rules-add", RULES_SEL, clip=["#add"])
        rules.click("#add-go")
        rules.wait_for_function("() => /Waiting/.test(document.getElementById('state-title').textContent)", timeout=20000)
        rules.evaluate("() => window.scrollTo(0, 0)")
        shot(rules, rec, "uc-rules-waiting", RULES_SEL, clip=["#rules-card"])
        rules.click("#accept")
        rules.wait_for_function("() => /On:/.test(document.getElementById('state-title').textContent)", timeout=30000)
        shot(rules, rec, "uc-rules-on", RULES_SEL, clip=["#rules-card"])
        shutil.copy(os.path.join(sample, "orders", "hill-street-cafe.txt"), os.path.join(F, "orders"))
        for _ in range(200):
            runs = os.path.join(F, N["AGENT_PART"], "runs")
            if os.path.isdir(runs) and any("hill-street-cafe" in open(os.path.join(runs, r)).read() for r in os.listdir(runs)):
                break
            time.sleep(2)
        rules.wait_for_timeout(6000)
        shot(rules, rec, "uc-rules-ran", RULES_SEL, clip=[".card:has(#runs)"])
        rules.close()
        page.bring_to_front()
        page.evaluate("fetch('/folderhand/stop', { method: 'POST' })")
        page.wait_for_timeout(1500)
        page.close()
        app_gone()

        # What the agent made, as files: copied beside the slides, and their words kept in shots.js.
        made = rec.setdefault("files", {"w": 0, "h": 0, "boxes": {}})
        made["text"] = {}
        for rel in ("web/alt-text.md", "expenses-clean.csv", "monthly.csv", "deadlines.md", "flyer.html", "HANDOFF.md"):
            p = os.path.join(F, rel)
            if os.path.exists(p):
                made["text"][rel] = open(p, encoding="utf-8", errors="replace").read()
        sizes = {}
        for d in ("photos", "web"):
            folder = os.path.join(F, d)
            for f in sorted(os.listdir(folder)) if os.path.isdir(folder) else []:
                if f.lower().endswith((".jpg", ".jpeg", ".png")):
                    px = subprocess.run(["sips", "-g", "pixelWidth", "-g", "pixelHeight", os.path.join(folder, f)],
                                        capture_output=True, text=True).stdout.split()
                    sizes[f"{d}/{f}"] = {"bytes": os.path.getsize(os.path.join(folder, f)), "w": int(px[-3]), "h": int(px[-1])}
                    if d == "web":
                        os.makedirs(os.path.join(results, "web"), exist_ok=True)
                        shutil.copy(os.path.join(folder, f), os.path.join(results, "web", f))
        made["sizes"] = sizes
        if os.path.exists(os.path.join(F, "chart.svg")):
            shutil.copy(os.path.join(F, "chart.svg"), os.path.join(results, "chart.svg"))
        pictures_made = [f for f in os.listdir(os.path.join(F, "images"))] if os.path.isdir(os.path.join(F, "images")) else []
        for f in pictures_made:
            shutil.copy(os.path.join(F, "images", f), os.path.join(results, f))
        made["pictures"] = pictures_made
        webs = sorted(os.listdir(os.path.join(results, "web"))) if os.path.isdir(os.path.join(results, "web")) else []
        finder(shots, rec, "uc-web-finder", "web", [{"name": w, "kind": "image" if w.endswith(".jpg") else "doc",
                                                     "thumb": f"../img/results/web/{w}"} for w in webs] +
               ([{"name": "alt-text.md", "kind": "doc"}] if "web/alt-text.md" in made["text"] else []), favorite="Documents")
        if os.path.exists(os.path.join(F, "flyer.html")):
            page = shots.browser.new_page(viewport={"width": 794, "height": 1123}, device_scale_factor=2)
            page.goto("file://" + os.path.join(F, "flyer.html"))
            page.wait_for_timeout(2500)
            page.screenshot(path=os.path.join(IMG, "uc-flyer-page.png"))
            rec["uc-flyer-page"] = {"w": 794, "h": 1123, "boxes": {}}
            print("  img/uc-flyer-page.png", flush=True)
            page.close()

        p = os.path.join(F, "baking-list.md")
        if os.path.exists(p):
            made["text"]["baking-list.md"] = open(p, encoding="utf-8").read()
        convs = sorted(os.listdir(os.path.join(F, "Conversations"))) if os.path.isdir(os.path.join(F, "Conversations")) else []
        finder(shots, rec, "uc-after", "Bakery", listing(F), favorite="Documents",
               marks=[i["name"] for i in listing(F) if i["name"] in ("web", "deadlines.md", "flyer.html", "baking-list.md", "Conversations")])
        made["conversations"] = convs
    finally:
        save_shots(rec)
        for s in list(guide.Session.open):
            s.close()
        if shots:
            shots.close()
        subprocess.run(["pkill", "-f", f"{guide.FOLDER}/{N['AGENT_PART']}/agent/launch app"])


def ucfinder():
    """Only the use-cases' web folder in Finder, again, from the files the run left (img/results/web) and the words of
    its alt-text.md in shots.js: for a change to how the Finder views are drawn, without another run of the jobs."""
    rec = load_shots()
    shots = guide.Shots(directory=HERE)
    try:
        webs = sorted(os.listdir(os.path.join(IMG, "results", "web")))
        has_alt = "web/alt-text.md" in rec.get("files", {}).get("text", {})
        finder(shots, rec, "uc-web-finder", "web", [{"name": w, "kind": "image", "thumb": f"../img/results/web/{w}"} for w in webs] +
               ([{"name": "alt-text.md", "kind": "doc"}] if has_alt else []), favorite="Documents")
    finally:
        save_shots(rec)
        shots.close()


def threading_drain(proc):
    """Keep reading the dev server's output, so it never blocks on a full pipe."""
    import threading
    threading.Thread(target=lambda: [None for _ in proc.stdout], daemon=True).start()


STEPS = {"pictures": pictures, "portal": portal, "start": start, "signin": signin, "copyonly": copyonly, "folder": folder, "cases": cases, "ucfinder": ucfinder}


def main():
    for name in sys.argv[1:] or list(STEPS):
        print(f"step {name}", flush=True)
        STEPS[name]()


if __name__ == "__main__":
    main()
