#!/usr/bin/env python3
# Copyright (c) 2026 Jacek Garbuliński Blixild, blixild.com
# SPDX-License-Identifier: Apache-2.0
"""app/make-icon.py OUT.icns [PICTURE.png]   draws the Folderhand app's icon (the brand's mark, a folder resting on an
open hand, light on the green tile) at every size macOS wants and packs them with iconutil; with PICTURE.png also the
256 px picture the presentations show (decks/img/app-icon.png). The drawing is brand/brand.py's icon_svg, from the mark
the logo uses, so the icon and the logo stay one mark. Run by build.sh when app/icon.icns is missing; needs rsvg-convert
(Homebrew's librsvg) and nothing outside Python's own library."""
import os, subprocess, sys, tempfile

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "brand"))
from brand import icon_svg  # noqa: E402

SVG = icon_svg().encode()


def draw(n, out):
    subprocess.run(["rsvg-convert", "-w", str(n), "-h", str(n), "-o", out], input=SVG, check=True)


out = sys.argv[1]
with tempfile.TemporaryDirectory() as t:
    iconset = os.path.join(t, "icon.iconset")
    os.mkdir(iconset)
    for base in (16, 32, 128, 256, 512):
        draw(base, os.path.join(iconset, f"icon_{base}x{base}.png"))
        draw(base * 2, os.path.join(iconset, f"icon_{base}x{base}@2x.png"))
    subprocess.run(["iconutil", "-c", "icns", iconset, "-o", out], check=True)
if len(sys.argv) > 2:
    draw(256, sys.argv[2])
    print(sys.argv[2])
print(out)
