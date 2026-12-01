#!/usr/bin/env python3
# Copyright (c) 2026 Jacek Garbuliński Blixild, blixild.com
# SPDX-License-Identifier: Apache-2.0
"""decks/pdf.py   the two presentations as PDFs, one slide to a page (the decks' own print styles), beside the
pages: Folderhand-getting-started.pdf and Folderhand-use-cases.pdf.

    python3 decks/pdf.py [DECK ...]
"""
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(os.path.dirname(HERE), "guide"))
import make as guide   # noqa: E402  (its Shots: Playwright and a local server)

NAMES = {"getting-started.html": "Folderhand-getting-started.pdf", "use-cases.html": "Folderhand-use-cases.pdf"}


def main():
    shots = guide.Shots(directory=os.path.dirname(HERE))   # kit/: the decks and the pictures they use
    try:
        for deck in sys.argv[1:] or list(NAMES):
            page = shots.browser.new_page(viewport={"width": 1280, "height": 720})
            page.goto(f"{shots.base}/decks/{deck}")
            page.wait_for_load_state("networkidle")
            page.wait_for_timeout(2000)   # the marks are placed by deck.js after the pictures load
            out = os.path.join(HERE, NAMES[deck])
            page.pdf(path=out, width="1280px", height="720px", print_background=True, prefer_css_page_size=True)
            print(f"  {os.path.relpath(out, os.path.dirname(HERE))}  {os.path.getsize(out) // 1024} kB", flush=True)
            page.close()
    finally:
        shots.close()


if __name__ == "__main__":
    main()
