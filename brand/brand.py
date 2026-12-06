#!/usr/bin/env python3
# Copyright (c) 2026 Jacek Garbuliński Blixild, blixild.com
# SPDX-License-Identifier: Apache-2.0
"""brand/brand.py   Folderhand's logo files: a block as high as the logotype's capitals, a folder (a square with a
tab) in the app icon's green, a gap of the same width, then the name in lower case in Bricolage Grotesque ExtraBold. The
name comes from NAME; the logotype is drawn as outlines from the font itself (fonts/), so the files look the same
anywhere.

    PATH=/opt/homebrew/Caskroom/miniconda/base/bin:$PATH python3 brand/brand.py
    -> folderhand-logo.svg, folderhand-logo-on-dark.svg, folderhand-logo-light.svg, folderhand-mark.svg (beside it)

The folder block's shape (block_points) and the colours are also what app/make-icon.py draws the app icon from, so
the icon and the logo stay one mark; fontTools is imported only where the logotype needs it, so that script can
import this file with Pillow alone.
"""
import os

HERE = os.path.dirname(os.path.abspath(__file__))
NAME = open(os.path.join(os.path.dirname(HERE), "NAME")).read().strip()
INK, PAPER = "#232B26", "#FBFBF8"            # ink and paper
GREEN, LIGHT = "#0F6E56", "#5DCAA5"          # Folderhand's own: the app icon's green, and its light form on dark
SIZE, TRACK = 48, -1.4                       # the logotype: 48 units, letter-spacing -1.4


def logotype(text):
    """The text's outlines at SIZE with TRACK, baseline at 0: (svg path, width)."""
    from fontTools.pens.svgPathPen import SVGPathPen
    from fontTools.pens.transformPen import TransformPen
    from fontTools.ttLib import TTFont
    from fontTools.varLib import instancer
    font = TTFont(os.path.join(HERE, "fonts", "bricolage-grotesque-latin-85f55a58.woff2"))
    font = instancer.instantiateVariableFont(font, {"wght": 800, "opsz": 96} if "opsz" in [a.axisTag for a in font["fvar"].axes] else {"wght": 800})
    glyphs, cmap, upm = font.getGlyphSet(), font.getBestCmap(), font["head"].unitsPerEm
    scale, x, parts = SIZE / upm, 0.0, []
    for ch in text:
        name = cmap[ord(ch)]
        pen = SVGPathPen(glyphs)
        glyphs[name].draw(TransformPen(pen, (scale, 0, 0, -scale, x, 0)))
        parts.append(pen.getCommands())
        x += glyphs[name].width * scale + TRACK
    return " ".join(parts), x - TRACK


def cap_height():
    from fontTools.ttLib import TTFont
    font = TTFont(os.path.join(HERE, "fonts", "bricolage-grotesque-latin-85f55a58.woff2"))
    return font["OS/2"].sCapHeight * SIZE / font["head"].unitsPerEm


def block_points(x, base, side):
    """The folder block: a square of SIDE standing on the baseline, its top-left corner a tab. Its six corners, clockwise
    from the top left (y grows downwards)."""
    top, tab, step = base - side, side * 0.42, side * 0.16
    return [(x, top), (x + tab, top), (x + tab + step, top + step), (x + side, top + step), (x + side, base), (x, base)]


def block(x, base, side):
    """The folder block as an SVG path."""
    (a, top), (b, _), (c, step), (d, _), (_, base), _ = block_points(x, base, side)
    return f"M{a:.2f} {top:.2f}H{b:.2f}L{c:.2f} {step:.2f}H{d:.2f}V{base:.2f}H{a:.2f}Z"


def main():
    side = round(cap_height(), 2)
    path, width = logotype(NAME.lower())
    base, pad = 48, side / 2                   # baseline 48, the protected margin half the side
    w, h = side * 2 + width + pad, base + 14
    # logo: on light ground; logo-on-dark: with its dark ground, to hand out; logo-light: no ground, for a page's dark mode
    for name, ink, green, ground in (("logo", INK, GREEN, None), ("logo-on-dark", PAPER, LIGHT, INK), ("logo-light", PAPER, LIGHT, None)):
        bg = f'<rect width="{w:.2f}" height="{h}" fill="{ground}"/>' if ground else ""
        svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w:.2f} {h}" width="{w:.0f}" height="{h}">'
               f'<title>{NAME}</title>{bg}<path d="{block(0, base, side)}" fill="{green}"/>'
               f'<path transform="translate({side * 2:.2f} {base})" d="{path}" fill="{ink}"/></svg>\n')
        open(os.path.join(HERE, f"{NAME.lower()}-{name}.svg"), "w").write(svg)
    m = 64
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {m} {m}" width="{m}" height="{m}"><title>{NAME}</title>'
           f'<path d="{block(8, 56, 48)}" fill="{GREEN}"/></svg>\n')
    open(os.path.join(HERE, f"{NAME.lower()}-mark.svg"), "w").write(svg)
    print(f"{NAME}: logo {w:.0f} x {h}, block {side} (the capitals' height), files beside brand.py")


if __name__ == "__main__":
    main()
