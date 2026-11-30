#!/usr/bin/env python3
# Copyright (c) 2026 Jacek Garbuliński Blixild, blixild.com
# SPDX-License-Identifier: Apache-2.0
"""decks/check_decks.py   look at the presentations as a viewer gets them: each slide of getting-started.html and
use-cases.html shot at 1280 x 720 (into OUT), with the page's warnings (a mark whose element wasn't measured, a picture
that didn't load) and any slide whose words run past its bottom edge.

    PATH=/opt/homebrew/Caskroom/miniconda/base/bin:$PATH python3 decks/check_decks.py OUT [DECK ...]
"""
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(os.path.dirname(HERE), "guide"))
import make as guide   # noqa: E402  (its Shots: Playwright and a local server)


def main():
    out = sys.argv[1]
    decks = sys.argv[2:] or ["getting-started.html", "use-cases.html"]
    os.makedirs(out, exist_ok=True)
    shots = guide.Shots(directory=os.path.dirname(HERE))   # kit/: the decks and the guide's pictures they use
    try:
        browser = shots.browser
        for deck in decks:
            page = browser.new_page(viewport={"width": 1280, "height": 760})
            said = []
            page.on("console", lambda m: said.append(f"{m.type}: {m.text}") if m.type in ("warning", "error") else None)
            page.on("pageerror", lambda e: said.append(f"error: {e}"))
            page.goto(f"{shots.base}/decks/{deck}#1")
            page.wait_for_timeout(1500)
            n = page.evaluate("window.deck.count")
            for i in range(n):
                page.evaluate(f"window.deck.show({i})")
                page.wait_for_timeout(250)
                over = page.evaluate("""() => { const s = document.querySelector('.slide.on'), b = s.getBoundingClientRect();
                    return [...s.querySelectorAll('p, li, h1, h2, figure, table, pre, img, .dialog')].some(e => {
                      const r = e.getBoundingClientRect(); return r.height && r.bottom > b.bottom - 2; }); }""")
                broken = page.evaluate("""() => [...document.querySelectorAll('.slide.on img')].filter(i => !i.naturalWidth).map(i => i.getAttribute('src'))""")
                page.locator("#stage").screenshot(path=os.path.join(out, f"{deck[:-5]}-{i + 1:02d}.png"))
                if over or broken:
                    print(f"{deck} slide {i + 1}: {'runs past the bottom' if over else ''} {'missing ' + ', '.join(broken) if broken else ''}")
            for s in sorted(set(said)):
                print(f"{deck}: {s}")
            print(f"{deck}: {n} slides")
    finally:
        shots.close()


if __name__ == "__main__":
    main()
