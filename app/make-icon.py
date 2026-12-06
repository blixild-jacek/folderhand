#!/usr/bin/env python3
# Copyright (c) 2026 Jacek Garbuliński Blixild, blixild.com
# SPDX-License-Identifier: Apache-2.0
"""app/make-icon.py OUT.icns [PICTURE.png]   draws the Folderhand app's icon (the logo's folder block, light on a deep
green tile) at every size macOS wants and packs them with iconutil; with PICTURE.png also the 256 px picture the
presentations show (decks/img/app-icon.png). The block's shape and the colours come from brand/brand.py, so the icon and
the logo stay one mark. The tile keeps macOS's rounded shape (the system expects it); the block has square corners like
the logo's. Brand-neutral, no letters. Run by build.sh when app/icon.icns is missing; needs Pillow (the miniconda
Python has it)."""
import os, subprocess, sys, tempfile
from PIL import Image, ImageDraw

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "brand"))
from brand import GREEN, PAPER, block_points  # noqa: E402

TILE, RADIUS, SIDE = (64, 960), 200, 440  # on a 1024 canvas: macOS's tile, its corner, the block's side
SUPER = 4  # drawn at 4 times the size and scaled down, for smooth edges


def rgb(hex_):
    return tuple(int(hex_[i:i + 2], 16) for i in (1, 3, 5)) + (255,)


def draw(n):
    s = n * SUPER / 1024
    im = Image.new("RGBA", (n * SUPER, n * SUPER), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    a, b = TILE
    d.rounded_rectangle([a * s, a * s, b * s, b * s], radius=RADIUS * s, fill=rgb(GREEN))
    x, base = 512 - SIDE / 2, 512 + SIDE / 2  # the block in the tile's middle
    d.polygon([(px * s, py * s) for px, py in block_points(x, base, SIDE)], fill=rgb(PAPER))
    return im.resize((n, n), Image.LANCZOS)


out = sys.argv[1]
with tempfile.TemporaryDirectory() as t:
    iconset = os.path.join(t, "icon.iconset")
    os.mkdir(iconset)
    for base in (16, 32, 128, 256, 512):
        draw(base).save(os.path.join(iconset, f"icon_{base}x{base}.png"))
        draw(base * 2).save(os.path.join(iconset, f"icon_{base}x{base}@2x.png"))
    subprocess.run(["iconutil", "-c", "icns", iconset, "-o", out], check=True)
if len(sys.argv) > 2:
    draw(256).save(sys.argv[2])
    print(sys.argv[2])
print(out)
