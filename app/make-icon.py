#!/usr/bin/env python3
# Copyright (c) 2026 Jacek Garbuliński Blixild, blixild.com
# SPDX-License-Identifier: Apache-2.0
"""app/make-icon.py OUT.icns   draws the Folderhand app's icon (a folder held from behind, four fingertips over its
top edge, light on a deep green square) at every size macOS wants and packs them with iconutil. Brand-neutral, no letters.
Run by build.sh when app/icon.icns is missing; needs Pillow (the miniconda Python has it)."""
import os, subprocess, sys, tempfile
from PIL import Image, ImageDraw

def draw(n):
    s = n / 1024
    im = Image.new("RGBA", (n, n), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle([int(64 * s), int(64 * s), int(960 * s), int(960 * s)], radius=int(200 * s), fill=(15, 110, 86, 255))
    light = (244, 243, 238, 255)
    green = (15, 110, 86, 255)
    shade = (206, 226, 216, 255)
    # a hand holding the folder from behind: four fingertips over its top edge, the middle one longest
    for x0, top, w in ((318, 262, 92), (426, 222, 96), (538, 240, 94), (648, 292, 84)):
        d.rounded_rectangle([int(x0 * s), int(top * s), int((x0 + w) * s), int(470 * s)], radius=int(w / 2 * s), fill=shade)
    d.rounded_rectangle([int(200 * s), int(400 * s), int(824 * s), int(790 * s)], radius=int(48 * s), fill=light)   # the folder
    d.rounded_rectangle([int(200 * s), int(400 * s), int(824 * s), int(452 * s)], radius=int(24 * s), fill=light)
    # and the thumb in front, over its top left
    d.ellipse([int(150 * s), int(430 * s), int(330 * s), int(560 * s)], fill=shade, outline=green, width=max(1, int(12 * s)))
    return im

out = sys.argv[1]
with tempfile.TemporaryDirectory() as t:
    iconset = os.path.join(t, "icon.iconset")
    os.mkdir(iconset)
    for base in (16, 32, 128, 256, 512):
        draw(base).save(os.path.join(iconset, f"icon_{base}x{base}.png"))
        draw(base * 2).save(os.path.join(iconset, f"icon_{base}x{base}@2x.png"))
    subprocess.run(["iconutil", "-c", "icns", iconset, "-o", out], check=True)
print(out)
