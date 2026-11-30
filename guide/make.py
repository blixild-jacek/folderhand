#!/usr/bin/env python3
# Copyright (c) 2026 Jacek Garbuliński Blixild, blixild.com
# SPDX-License-Identifier: Apache-2.0
"""guide/make.py   the screenshots for the kit's getting started guide (index.html beside this), taken from
real sessions on this Mac. Each step runs for real in a pseudo-terminal, in a throwaway home, /Users/Shared/Anna (so no real
name shows) with a fresh copy of the built folder (dist): what the screen received is recorded, and the moments
to show are drawn by xterm.js in a headless browser (tools/term.html) and saved as img/NAME.png. The browser view is
screenshotted live while its step runs. Needs Playwright (the miniconda Python) and the key in this Mac's Keychain
(AI_KEY_ITEM in fallback-agent-env.zsh), given to the agent as an environment variable. The key question's step never uses that key: it types a
throwaway one kept for it in its own Keychain item (guide_key: AI_KEY_ITEM-guide) into the agent's hidden question
itself, and checks it never reached the screen; without that item it stops at the question. Other sites are refused without a dialog (FALLBACK_AGENT_ASK=0).

    PATH=/opt/homebrew/Caskroom/miniconda/base/bin:$PATH python3 guide/make.py [STEP ...]
    ... make.py --render [SCENE ...]     draw the recorded moments again (after a change to tools/term.html)
"""

import contextlib
import fcntl
import functools
import http.server
import json
import os
import pty
import re
import select
import shutil
import signal
import struct
import subprocess
import sys
import termios
import threading
import time

HERE = os.path.dirname(os.path.abspath(__file__))
KIT = os.path.dirname(HERE)
DEMO = "/Users/Shared/Anna"   # the demo person's home: under Shared, so no real name shows
HOME = DEMO


def kit_names():
    """The kit's names as the agent works them out (names.zsh: fallback-agent-env.zsh with the kit's profile; the
    name is written only in NAME)."""
    keys = ("AGENT_TITLE", "AGENT_NAME", "AGENT_PART", "AGENT_HOME_IN", "AGENT_LOGS_IN", "AI_NAME", "AI_API", "AI_KEY_ITEM")
    out = subprocess.run(["/bin/zsh", "-fc", 'source "$1" && print -rl -- ' + " ".join(f'"${k}"' for k in keys), "_",
                          os.path.join(KIT, "names.zsh")], capture_output=True, text=True, check=True).stdout
    return dict(zip(keys, out.split("\n")))


N = kit_names()
WORKDIR = os.environ.get("GUIDE_WORKDIR") or f"{HOME}/Documents/Office"   # the one-folder model: the person's own folder, with the Folderhand folder inside it
FOLDER = f"{WORKDIR}/{N['AGENT_TITLE']}"
CAPTURES = os.path.join(HERE, "captures")
IMG = os.path.join(HERE, "img")
COLS, ROWS = 100, 30
ANSI = re.compile(rb"\x1b\[[0-9;?]*[ -/]*[@-~]|\x1b\][^\x07]*\x07|\x1b[()][0-9A-B]|\r")


class Session:
    """A zsh in a pseudo-terminal: what it shows is kept as bytes, with named moments to draw later."""
    open = []   # closed by main() if a step fails, so no agent is left running

    def __init__(self, name, env, cols=COLS, rows=ROWS):
        self.name, self.cols, self.rows, self.buf, self.snaps = name, cols, rows, bytearray(), {}
        pid, fd = pty.fork()
        if pid == 0:
            os.chdir(HOME)
            os.execve("/bin/zsh", ["zsh", "-f", "-i"], env)
        self.pid, self.fd = pid, fd
        Session.open.append(self)
        fcntl.ioctl(fd, termios.TIOCSWINSZ, struct.pack("HHHH", rows, cols, 0, 0))
        self.alive = True
        threading.Thread(target=self._read, daemon=True).start()
        self.expect(rb"% $", 10)

    def _read(self):
        while self.alive:
            r, _, _ = select.select([self.fd], [], [], 0.2)
            if r:
                try:
                    data = os.read(self.fd, 65536)
                except OSError:
                    break
                if not data:
                    break
                self.buf += data

    def plain(self, start=0):
        return ANSI.sub(b"", bytes(self.buf[start:]))

    def type(self, text, delay=0.03):
        for ch in text:
            os.write(self.fd, ch.encode())
            time.sleep(delay)

    def key(self, raw):
        os.write(self.fd, raw)

    def expect(self, pattern, timeout, since=0):
        end = time.time() + timeout
        while time.time() < end:
            if re.search(pattern, self.plain(since)):
                return True
            time.sleep(0.3)
        raise SystemExit(f"{self.name}: no {pattern!r} after {timeout} s; the screen ends with:\n"
                         f"{self.plain()[-600:].decode(errors='replace')}")

    def mark(self):
        return len(self.buf)

    def snap(self, name):
        time.sleep(0.6)
        self.snaps[name] = len(self.buf)

    def snap_before(self, name, pattern, since=0):
        """The screen just before PATTERN first shows after SINCE, at the end of opencode's last whole frame (it draws
        in synchronized updates, ESC[?2026h ... ESC[?2026l), so a moment can't be cut mid-frame or come a frame late."""
        b = bytes(self.buf)
        m = re.compile(pattern).search(b, since)
        pos = m.start() if m else len(b)
        ends = [x.end() for x in re.finditer(rb"\x1b\[\?2026l", b[:pos])]
        self.snaps[name] = ends[-1] if ends else pos   # no frame yet: the plain shell's lines up to PATTERN

    def close(self):
        if self in Session.open:
            Session.open.remove(self)
        try:
            os.kill(self.pid, signal.SIGHUP)
        except ProcessLookupError:
            pass
        self.alive = False
        os.makedirs(CAPTURES, exist_ok=True)
        with open(os.path.join(CAPTURES, f"{self.name}.bin"), "wb") as f:
            f.write(self.buf)
        with open(os.path.join(CAPTURES, f"{self.name}.json"), "w") as f:
            json.dump({"cols": self.cols, "rows": self.rows, "snaps": self.snaps}, f)


def environment(key):
    env = {k: v for k, v in os.environ.items() if k in ("USER", "LOGNAME", "SHELL")}
    # A plain Mac's temporary folder, not the caller's: a TMPDIR another tool set in the caller's
    # terminal is outside what the sandbox reads, and the quick check failed there (28 Nov 2026).
    env["TMPDIR"] = subprocess.run(["getconf", "DARWIN_USER_TEMP_DIR"], capture_output=True, text=True).stdout.strip()
    env.update(HOME=HOME, PATH="/usr/bin:/bin:/usr/sbin:/sbin", TERM="xterm-256color", COLORTERM="truecolor",
               LANG="en_US.UTF-8", PS1="%% ", FALLBACK_AGENT_KEYCHAIN=f"{HOME}/demo.keychain-db", FALLBACK_AGENT_NO_OPEN="1",
               FALLBACK_AGENT_NO_NOTIFY="1", FALLBACK_AGENT_ASK="0")   # other sites refused without a dialog on this screen
    if key:
        env["BLIXILD_API_KEY"] = key
    return env


START = "zsh " + FOLDER.replace(" ", "\\ ") + "/start"   # what dragging the start file into Terminal types


def fresh_folder():
    """The person's Mac before the first start: the folder as it came (dist), two sample files, nothing else."""
    if os.path.isdir(DEMO):
        shutil.rmtree(DEMO)
    os.makedirs(f"{HOME}/Desktop")
    os.makedirs(WORKDIR)
    for d in ("Library",):
        os.makedirs(f"{HOME}/{d}")
    dist = os.path.join(KIT, "dist")   # the newest build
    zips = sorted((f for f in os.listdir(dist) if f.endswith(".zip")), key=lambda f: os.path.getmtime(os.path.join(dist, f)))
    subprocess.run(["ditto", "-x", "-k", os.path.join(dist, zips[-1]), WORKDIR], check=True)
    for name in ("meeting-notes.txt", "orders.csv"):
        shutil.copy(os.path.join(HERE, "sample", name), WORKDIR)
    kc = f"{HOME}/demo.keychain-db"
    subprocess.run(["security", "create-keychain", "-p", "demo", kc], check=True)
    subprocess.run(["security", "unlock-keychain", "-p", "demo", kc], check=True)
    subprocess.run(["security", "set-keychain-settings", kc], check=True)


GUIDE_KEY_ITEM = N["AI_KEY_ITEM"] + "-guide"   # the key step's own throwaway key, in this Mac's Keychain


def guide_key():
    """The key step's throwaway key, from its own Keychain item, typed into the start's hidden question by this script:
    nobody pastes it and it never shows. Made once: create a
    separate key on the Blixild AI dashboard and store it in that item without showing it, e.g.
        security add-generic-password -U -s "<AI_KEY_ITEM>-guide" -a "$USER" -w
    Missing: the step stops at the key question and says so."""
    key = subprocess.run(["security", "find-generic-password", "-s", GUIDE_KEY_ITEM, "-w"], capture_output=True,
                         text=True).stdout.strip()
    if not key:
        print(f"  no {GUIDE_KEY_ITEM} in the Keychain: the key step stops at the question (guide_key says how to make it)",
              flush=True)
    return key


def step_first_start(key, shots):
    """The start command typed (the start file dragged in), the first start's questions, and with the guide's throwaway
    key, the key accepted. The step starts from no settings and no key on the demo Mac, so it can run on its own."""
    throwaway = guide_key()
    kc = f"{HOME}/demo.keychain-db"
    with contextlib.suppress(FileNotFoundError):
        os.remove(f"{HOME}/{N['AGENT_HOME_IN']}/settings")
    subprocess.run(["security", "delete-generic-password", "-s", N["AI_KEY_ITEM"], kc], capture_output=True)
    s = Session("first-start", environment(None))
    s.type(START)
    s.snap("start-command")
    s.key(b"\r")
    s.expect(rb"Choose 1-\d+", 30)
    s.type("\r")
    s.expect(rb"Console:.*\[Y/n\] $", 10); s.type("\r")
    s.expect(rb"Browser:.*\[Y/n\] $", 10); s.type("\r")
    s.expect(rb"Web search.*\[Y/n\] $", 10); s.type("n\r")
    s.expect(rb"Local models too\?.*\[y/N\] $", 10); s.type("\r")   # 0.4.0's question; Return keeps no
    s.expect(rb"Other AI providers too\?.*\[y/N\] $", 10); s.type("\r")   # 0.7.0's question; Return keeps Blixild AI only
    s.expect(rb"Copy API key", 30)
    s.snap("first-start")
    if throwaway:
        m = s.mark()
        s.type(throwaway + "\r", delay=0.005)
        s.expect(rb"the key works", 40, since=m)
        s.snap("key-accepted")
    s.key(b"\x03")
    s.close()
    subprocess.run(["security", "delete-generic-password", "-s", N["AI_KEY_ITEM"], kc], capture_output=True)
    if throwaway and throwaway.encode() in open(os.path.join(CAPTURES, "first-start.bin"), "rb").read():
        os.remove(os.path.join(CAPTURES, "first-start.bin"))
        raise SystemExit("first-start: the key reached the screen; the recording is deleted, nothing drawn")


def step_running(key, shots):
    """The start with a key: the sandbox check, the browser view and the console; a question asked in the console."""
    s = Session("running", environment(key), cols=110, rows=34)
    s.type(START + "\r", delay=0.005)
    s.expect(rb"browser view is at (http://127\.0\.0\.1:\d+/\S+/session)", 120)
    found = re.search(rb"browser view is at (http://127\.0\.0\.1:\d+/\S+/session)\?token=([0-9a-f]+)", s.plain())
    url, token = found.group(1).decode(), found.group(2).decode()
    time.sleep(6)
    s.snap_before("checking", rb"\x1b\[\?1049h")   # the start's lines, before the console takes the whole window
    s.type("Read meeting-notes.txt and list what we decided, in three short points.", delay=0.02)
    s.key(b"\r")
    m = s.mark()
    s.expect(rb"(?i)(catalog|contact form|email)", 180, since=m)
    time.sleep(25)
    # The answer, before the agent's handoff note (the folder's AGENTS.md asks for one) pushes it off the screen.
    answered = re.compile(rb"(?i)email").search(bytes(s.buf), m).end()   # the answer's first word that shows
    s.snap_before("console", rb"Wrote|Edit ", since=answered)
    shots.browser_view(url, token, "browser-view")
    s.type("Total the orders in orders.csv for each customer and save the totals to totals.csv.", delay=0.02)
    s.key(b"\r")
    m = s.mark()
    for _ in range(60):
        if os.path.exists(os.path.join(WORKDIR, "totals.csv")):
            break
        time.sleep(3)
    time.sleep(15)
    s.snap("console-file")
    # A site other than Blixild AI: the agent says which and why first, and the filter logs that with the refusal (the
    # words the dialog would show; refused here without one). The guide's dialog example takes them from captures/why.txt.
    log = f"{HOME}/{N['AGENT_LOGS_IN']}/net.log"
    s.type("What is the title of the home page at example.com?", delay=0.02)
    s.key(b"\r")
    for _ in range(60):
        if os.path.exists(log) and "why: " in open(log, errors="replace").read():
            break
        time.sleep(3)
    time.sleep(30)
    s.snap("console-web")
    whys = [l for l in open(log, errors="replace") if "why: " in l] if os.path.exists(log) else []
    os.makedirs(CAPTURES, exist_ok=True)
    with open(os.path.join(CAPTURES, "why.txt"), "w") as f:
        f.write(whys[-1] if whys else "(no reason logged)\n")
    s.key(b"\x03"); time.sleep(1); s.key(b"\x03"); time.sleep(3)
    s.close()


def step_someone_else(key, shots):
    """A colleague has the folder open: who and since when, and the question."""
    with open(os.path.join(WORKDIR, N["AGENT_PART"], "in-use"), "w") as f:
        f.write(json.dumps({"who": "tom@toms-macbook-air", "since": int(time.time()) - 1800}) + "\n")
    s = Session("someone-else", environment(key))
    s.type(START + "\r", delay=0.005)
    s.expect(rb"Open it anyway\?.*\[y/N\] $", 60)
    s.snap("in-use")
    s.type("n\r")
    time.sleep(1)
    s.close()
    os.remove(os.path.join(WORKDIR, N["AGENT_PART"], "in-use"))


def step_watch(key, shots):
    """24/7 mode: the rules shown, accepted by typing yes, a dropped file acted on."""
    shutil.copy(os.path.join(HERE, "sample", "RULES.md"), WORKDIR)
    os.makedirs(os.path.join(WORKDIR, "inbox"), exist_ok=True)
    s = Session("watch", environment(key))
    s.type(START + " watch\r", delay=0.005)
    s.expect(rb"Type yes and press Enter: $", 60)
    s.snap("watch-rules")
    s.type("yes\r")
    s.expect(rb"watching ", 30)
    shutil.copy(os.path.join(HERE, "sample", "supplier-letter.txt"), os.path.join(WORKDIR, "inbox"))
    s.expect(rb"done \(", 240)
    s.snap("watch-run")
    s.key(b"\x03")
    time.sleep(1)
    s.close()


def step_app(key, shots):
    """The app double-clicked (its program run as macOS runs it; it opens no browser here), its first start on the page,
    the view with its Stop bar, then Stop. The demo Mac starts with no settings and no key, so the step stands alone."""
    kc = f"{HOME}/demo.keychain-db"
    with contextlib.suppress(FileNotFoundError):
        os.remove(f"{HOME}/{N['AGENT_HOME_IN']}/settings")
    subprocess.run(["security", "delete-generic-password", "-s", N["AI_KEY_ITEM"], kc], capture_output=True)
    env = {**environment(None), "FALLBACK_AGENT_NO_OPEN": "1"}
    subprocess.run([f"{FOLDER}/{N['AGENT_TITLE']}.app/Contents/MacOS/{N['AGENT_NAME']}"], env=env, check=True)
    opened = os.path.join(HOME, N["AGENT_HOME_IN"], "open")
    for _ in range(120):
        files = os.listdir(opened) if os.path.isdir(opened) else []
        if files:
            break
        time.sleep(0.5)
    else:
        raise SystemExit(f"app: no page after 60 s (its log: {HOME}/{N['AGENT_LOGS_IN']}/app.log)")
    shots.app_pages(open(os.path.join(opened, files[0])).read().strip(), guide_key())
    subprocess.run(["security", "delete-generic-password", "-s", N["AI_KEY_ITEM"], kc], capture_output=True)


STEPS = {"first-start": step_first_start, "running": step_running, "someone-else": step_someone_else,
         "watch": step_watch, "app": step_app}


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):   # no line per request in the run's output
        pass


class Shots:
    """Playwright: the live browser view, and each recorded moment drawn by tools/term.html."""

    def __init__(self, directory=HERE):   # directory: what its local server serves (the presentations': decks)
        from playwright.sync_api import sync_playwright
        self.pw = sync_playwright().start()
        self.browser = self.pw.chromium.launch(args=["--mute-audio"])
        handler = functools.partial(Quiet, directory=directory)
        self.server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
        threading.Thread(target=self.server.serve_forever, daemon=True).start()
        self.base = f"http://127.0.0.1:{self.server.server_address[1]}"
        os.makedirs(IMG, exist_ok=True)

    def browser_view(self, url, token, name):
        """The folder's page (the address start prints) at its newest conversation, in the light look."""
        listed = subprocess.run([f"{FOLDER}/{N['AGENT_PART']}/opencode/{os.uname().machine}/opencode", "session", "list",
                                 "--format", "json"], cwd=WORKDIR, capture_output=True, text=True,
                                env={**environment(None), "XDG_DATA_HOME": f"{HOME}/{N['AGENT_HOME_IN']}/data"})
        newest = json.loads(listed.stdout)[0]["id"]
        page = self.browser.new_page(viewport={"width": 1280, "height": 800}, device_scale_factor=2, color_scheme="light")
        page.goto(f"{url}/{newest}?token={token}")   # the view's door swaps it for a cookie, out of the address
        page.wait_for_timeout(6000)
        page.screenshot(path=os.path.join(IMG, f"{name}.png"))
        page.close()

    def app_pages(self, link, key):
        """The app's first-start page, then (with the guide's key typed in by this script, never shown) the view with
        its Stop bar; then Stop, as the bar does."""
        page = self.browser.new_page(viewport={"width": 1280, "height": 800}, device_scale_factor=2, color_scheme="light")
        page.goto(link)
        page.wait_for_selector("#models input", timeout=30000)
        page.screenshot(path=os.path.join(IMG, "app-first-start.png"))
        print("  img/app-first-start.png", flush=True)
        if key:
            page.fill("#key", key)
            page.click("#go")
            page.wait_for_selector("header #stop", timeout=180000)
            page.wait_for_timeout(5000)
            page.screenshot(path=os.path.join(IMG, "app-view.png"))
            print("  img/app-view.png", flush=True)
        page.evaluate("fetch('/folderhand/stop', { method: 'POST' })")
        page.wait_for_timeout(1000)
        page.close()

    def terminal(self, scene, snap, name):
        page = self.browser.new_page(viewport={"width": 1400, "height": 1000}, device_scale_factor=2)
        page.goto(f"{self.base}/tools/term.html?scene={scene}&snap={snap}")
        page.wait_for_function("window.rendered === true", timeout=20000)
        page.locator("#window").screenshot(path=os.path.join(IMG, f"{name}.png"))
        page.close()

    def close(self):
        self.browser.close()
        self.pw.stop()
        self.server.shutdown()


def main():
    if sys.argv[1:2] == ["--render"]:   # only draw what is already recorded (captures/), after a change to term.html
        shots = Shots()
        try:
            for scene in sys.argv[2:] or [f[:-5] for f in sorted(os.listdir(CAPTURES)) if f.endswith(".json")]:
                for snap in json.load(open(os.path.join(CAPTURES, f"{scene}.json")))["snaps"]:
                    shots.terminal(scene, snap, snap)
                    print(f"  img/{snap}.png", flush=True)
        finally:
            shots.close()
        return
    wanted = sys.argv[1:] or list(STEPS)
    key = subprocess.run(["security", "find-generic-password", "-s", N["AI_KEY_ITEM"], "-w"], capture_output=True,
                         text=True).stdout.strip()
    if not key:
        raise SystemExit(f"no {N['AI_NAME']} key in this Mac's Keychain ({N['AI_KEY_ITEM']})")
    if wanted == list(STEPS):
        fresh_folder()
    shots = Shots()
    try:
        for name in wanted:
            print(f"step {name}", flush=True)
            STEPS[name](key, shots)
        for scene in wanted:
            if not os.path.exists(os.path.join(CAPTURES, f"{scene}.json")):   # a browser-only step (app)
                continue
            meta = json.load(open(os.path.join(CAPTURES, f"{scene}.json")))
            for snap in meta["snaps"]:
                shots.terminal(scene, snap, snap)
                print(f"  img/{snap}.png", flush=True)
    finally:
        for s in list(Session.open):
            s.close()
        shots.close()


if __name__ == "__main__":
    main()
