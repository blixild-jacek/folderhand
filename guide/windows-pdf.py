#!/usr/bin/env python3
# Copyright (c) 2026 Jacek Garbuliński Blixild, blixild.com
# SPDX-License-Identifier: Apache-2.0
"""guide/windows-pdf.py OUT.pdf   prints guide/windows.html (Folderhand on Windows, getting started) to a PDF, A4, its
links kept clickable, the brand's fonts loaded first. Needs Python's Playwright with its Chromium."""
import pathlib, sys
from playwright.sync_api import sync_playwright

page_file = pathlib.Path(__file__).resolve().parent / "windows.html"
out = pathlib.Path(sys.argv[1]).resolve()
with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page()
    pg.goto(page_file.as_uri(), wait_until="networkidle")
    pg.evaluate("document.fonts.ready")
    pg.pdf(path=str(out), format="A4", print_background=True, prefer_css_page_size=True)
    b.close()
print(out)
