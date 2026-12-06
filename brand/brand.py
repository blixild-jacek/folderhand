#!/usr/bin/env python3
# Copyright (c) 2026 Jacek Garbuliński Blixild, blixild.com
# SPDX-License-Identifier: Apache-2.0
"""brand/brand.py   Folderhand's logo files: the mark (a folder resting on an open hand, in the app's green with a light
cuff), a gap, then the name in lower case in Bricolage Grotesque ExtraBold. The name comes from NAME; the logotype is
drawn as outlines from the font itself (fonts/), so the files look the same anywhere.

    PATH=/opt/homebrew/Caskroom/miniconda/base/bin:$PATH python3 brand/brand.py
    -> folderhand-logo.svg, folderhand-logo-on-dark.svg, folderhand-logo-light.svg, folderhand-mark.svg,
       folderhand-mark-light.svg (for a dark ground) and folderhand-icon.svg (the app icon: the mark, light, on the green
       tile), beside it

The mark is mark/traced.svg, traced from mark/source.jpg (drawn by Blixild AI's image model, sensenova-u1.6, on 6 Dec
2026; Jacek chose it from twelve) with blixild-website's tools/trace_mark.py into the two greens:

    python3 tools/trace_mark.py brand/mark/source.jpg brand/mark/traced.svg '#0F6E56' '#5DCAA5'

Every file here takes it from that one file, and so does app/make-icon.py (icon_svg), so the icon and the logo stay one
mark. fontTools is imported only where the logotype needs it, so that script can import this file without it.
"""
import os
import re

HERE = os.path.dirname(os.path.abspath(__file__))
NAME = open(os.path.join(os.path.dirname(HERE), "NAME")).read().strip()
INK, PAPER = "#232B26", "#FBFBF8"            # ink and paper
GREEN, LIGHT = "#0F6E56", "#5DCAA5"          # Folderhand's own: the app icon's green, and its light form on dark
ON_DARK = {GREEN: LIGHT, LIGHT: PAPER}       # the mark on a dark ground: the hand and folder light green, the cuff paper
SIZE, TRACK = 48, -1.4                       # the logotype: 48 units, letter-spacing -1.4
MARK_H, GAP = 1.8, 0.45                      # in the logo: the mark's height and the gap after it, in capitals' heights
TILE, RADIUS, MARK_W = (64, 960), 200, 0.66  # the app icon on a 1024 canvas: macOS's tile, its corner; the mark's width in it


def mark_layers():
    """mark/traced.svg: its width and height, and its layers as (transform, colour, path)."""
    svg = open(os.path.join(HERE, "mark", "traced.svg")).read()
    w, h = (float(v) for v in re.search(r'viewBox="0 0 (\S+) (\S+)"', svg).groups())
    return w, h, re.findall(r'<g transform="([^"]*)"><path fill="(#[0-9A-Fa-f]{6})" d="([^"]*)"/></g>', svg)


def mark(x, y, height, colours=None):
    """The mark with its top-left corner at x, y and the given height, each layer's colour through COLOURS (a traced
    colour to the one wanted). One group per layer, its whole transform on it, as the brand kit's reader wants."""
    w, h, layers = mark_layers()
    s, colours = height / h, colours or {}
    return "".join(f'<g transform="translate({x:.2f} {y:.2f}) scale({s:.6f}) {t}"><path fill="{colours.get(c, c)}" d="{d}"/></g>'
                   for t, c, d in layers)


def mark_width(height):
    w, h, _ = mark_layers()
    return w * height / h


def icon_svg(size=1024):
    """The app icon: the mark on the green tile, the folder and hand in paper, the cuff light. The tile keeps macOS's
    rounded shape (the system expects it)."""
    (a, b), (w, h, _) = TILE, mark_layers()
    mh = MARK_W * (b - a) * h / w
    x, y = 512 - MARK_W * (b - a) / 2, 512 - mh / 2
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="{size}" height="{size}"><title>{NAME}</title>'
            f'<rect x="{a}" y="{a}" width="{b - a}" height="{b - a}" rx="{RADIUS}" fill="{GREEN}"/>'
            f'{mark(x, y, mh, {GREEN: PAPER})}</svg>\n')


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


def main():
    cap = round(cap_height(), 2)
    path, width = logotype(NAME.lower())
    mh = round(cap * MARK_H, 2)                    # the mark, centred on the capitals; the file as high as the mark
    mw, base = mark_width(mh), (mh + cap) / 2
    tx = mw + cap * GAP
    w, h = tx + width, mh
    # logo: on light ground; logo-on-dark: with its dark ground, to hand out; logo-light: no ground, for a page's dark mode
    for name, ink, colours, ground in (("logo", INK, {}, None), ("logo-on-dark", PAPER, ON_DARK, INK), ("logo-light", PAPER, ON_DARK, None)):
        bg = f'<rect width="{w:.2f}" height="{h:.2f}" fill="{ground}"/>' if ground else ""
        svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w:.2f} {h:.2f}" width="{w:.0f}" height="{h:.0f}">'
               f'<title>{NAME}</title>{bg}{mark(0, 0, mh, colours)}'
               f'<path transform="translate({tx:.2f} {base:.2f})" d="{path}" fill="{ink}"/></svg>\n')
        open(os.path.join(HERE, f"{NAME.lower()}-{name}.svg"), "w").write(svg)
    m = 64
    for name, colours in (("mark", {}), ("mark-light", ON_DARK)):
        svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {mark_width(m):.2f} {m}" width="{mark_width(m):.0f}" height="{m}">'
               f'<title>{NAME}</title>{mark(0, 0, m, colours)}</svg>\n')
        open(os.path.join(HERE, f"{NAME.lower()}-{name}.svg"), "w").write(svg)
    open(os.path.join(HERE, f"{NAME.lower()}-icon.svg"), "w").write(icon_svg())
    print(f"{NAME}: logo {w:.0f} x {h:.0f}, mark {mh} high ({MARK_H} capitals of {cap}), files beside brand.py")


if __name__ == "__main__":
    main()
