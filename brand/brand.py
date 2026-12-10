#!/usr/bin/env python3
# Copyright (c) 2026 Jacek Garbuliński Blixild, blixild.com
# SPDX-License-Identifier: Apache-2.0
"""brand/brand.py   Folderhand's logo files. Folderhand has one mark, the app icon: an open folder box held in a hand, a
letter, a photo and a calendar in it, on the green tile (since 10 Dec 2026; the folder resting on an open hand of 6 Dec
is gone). The logo is that tile, a gap, then the name in lower case in Bricolage Grotesque ExtraBold. On a dark ground
the green tile would merge with it (2.3:1), so there the mark is the drawing alone, without its tile, and the name is in
paper. The name comes from NAME; the logotype is drawn as outlines from the font itself (fonts/), so the files look
the same anywhere.

    PATH=/opt/homebrew/Caskroom/miniconda/base/bin:$PATH python3 brand/brand.py
    -> folderhand-logo.svg, folderhand-logo-on-dark.svg, folderhand-logo-light.svg, folderhand-mark.svg,
       folderhand-mark-light.svg (the drawing without its tile, for a dark ground) and folderhand-icon.svg (the app
       icon on macOS's 1024 canvas), beside it

The drawing is icon/traced.svg, from the getting-started cover (decks/img/cover-getting-started.jpg, its part from x
1300 to 2590 and y 175 to 1465), chosen from three drafts, then cleaned up and smoothed. Traced with a tracing script
kept outside this repository into Accent, Paper and Light, with a paper edge all round so the drawing stands out on the
green tile, its lines widened to read small, and its edges cleaned, with these settings:

    PART.png -> icon/traced.svg, colors '#24432C=#0F6E56' '#3E5339=#0F6E56' '#898163=#0F6E56' '#DDC8B1=#FBFBF8'
        '#9C7B4D=#5DCAA5', --ground '#BBA38B' --under '#FBFBF8' --smooth 9 --open 9 --fill 25 --outline 90
        --turdsize 1200 --bold 10 --round 24 --edge 30

app/make-icon.py draws the app's icon from icon_svg, which clips the drawing to the tile with an SVG clip path and needs
nothing outside Python's own library. The logo and mark files carry the same tile as plain filled paths, the drawing
already cut to the tile (tile_layers, with skia-pathops), so a reader that takes only filled paths (Blixild's brand
kit) sees the icon as it looks. fontTools and skia-pathops are imported only where those files need them.
"""
import os
import re

HERE = os.path.dirname(os.path.abspath(__file__))
NAME = open(os.path.join(os.path.dirname(HERE), "NAME")).read().strip()
INK, PAPER = "#232B26", "#FBFBF8"            # ink and paper
GREEN, LIGHT = "#0F6E56", "#5DCAA5"          # Folderhand's own: the tile's green, and the drawing's light green
SIZE, TRACK = 48, -1.4                       # the logotype: 48 units, letter-spacing -1.4
MARK_H, GAP = 1.8, 0.45                      # in the logo: the mark's height and the gap after it, in capitals' heights
TILE, RADIUS, ICON_H = (64, 960), 200, 0.86  # the app icon on a 1024 canvas: macOS's tile, its corner; the drawing's height


def drawing_layers():
    """icon/traced.svg, the drawing: its width and height, and its layers as (transform, colour, path)."""
    svg = open(os.path.join(HERE, "icon", "traced.svg")).read()
    w, h = (float(v) for v in re.search(r'viewBox="0 0 (\S+) (\S+)"', svg).groups())
    return w, h, re.findall(r'<g transform="([^"]*)"><path fill="(#[0-9A-Fa-f]{6})" d="([^"]*)"/></g>', svg)


def drawing_at(height):
    """Where the drawing sits on the 1024 canvas: ICON_H of the tile high, in the tile's lower right corner, so the hand
    runs off the tile there as in the picture it is traced from. Its left, top and scale."""
    w, h, _ = drawing_layers()
    b = TILE[1]
    return b - w * height / h, b - height, height / h


def drawing(x, y, s):
    """The drawing at x, y and scale s: one group per layer, its whole transform on it."""
    return "".join(f'<g transform="translate({x:.2f} {y:.2f}) scale({s:.6f}) {t}"><path fill="{c}" d="{d}"/></g>'
                   for t, c, d in drawing_layers()[2])


def icon_svg(size=1024):
    """The app icon: the drawing on the green tile. The tile keeps macOS's rounded shape (the system expects it) and
    clips the drawing."""
    (a, b), h = TILE, ICON_H * (TILE[1] - TILE[0])
    tile = f'x="{a}" y="{a}" width="{b - a}" height="{b - a}" rx="{RADIUS}"'
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="{size}" height="{size}"><title>{NAME}</title>'
            f'<defs><clipPath id="tile"><rect {tile}/></clipPath></defs><rect {tile} fill="{GREEN}"/>'
            f'<g clip-path="url(#tile)">{drawing(*drawing_at(h))}</g></svg>\n')


def svg_affine(transform):
    """An SVG transform list of translate and scale steps (the trace's, and drawing's) as one affine transform."""
    from fontTools.misc.transform import Transform
    t = Transform()
    for op, args in re.findall(r"(translate|scale)\(([^)]*)\)", transform):
        v = [float(a) for a in re.split(r"[\s,]+", args.strip())]
        t = t.translate(*v) if op == "translate" else t.scale(*(v if len(v) == 2 else v * 2))
    return t


def tile_layers():
    """The app icon's tile alone, as plain filled paths in the canvas's units with the tile's top left at 0, 0: the
    tile, then each layer of the drawing cut to the tile. The same picture icon_svg draws with a clip path. Its side,
    and the layers as (colour, path)."""
    import pathops
    from fontTools.pens.svgPathPen import SVGPathPen
    from fontTools.pens.transformPen import TransformPen
    from fontTools.svgLib.path import parse_path
    (a, b), r = TILE, RADIUS
    side, k = b - a, RADIUS * 0.5522847498  # a quarter circle as one cubic
    tile = pathops.Path()
    pen = tile.getPen()
    pen.moveTo((r, 0))
    for corner, (x, y) in enumerate(((side, 0), (side, side), (0, side), (0, 0))):
        dx, dy = ((1, 0), (0, 1), (-1, 0), (0, -1))[corner]   # the edge's direction, then the corner turns right
        ex, ey = -dy, dx
        pen.lineTo((x - dx * r, y - dy * r))
        pen.curveTo((x - dx * (r - k), y - dy * (r - k)), (x + ex * (r - k), y + ey * (r - k)), (x + ex * r, y + ey * r))
    pen.closePath()

    def d_of(path):
        out = SVGPathPen(None, ntos=lambda v: f"{v:.1f}".rstrip("0").rstrip("."))
        path.draw(out)
        return out.getCommands()

    x, y, s = drawing_at(ICON_H * side)
    layers = [(GREEN, d_of(tile))]
    for t, colour, d in drawing_layers()[2]:
        path = pathops.Path()
        parse_path(d, TransformPen(path.getPen(), svg_affine(f"translate({x - a} {y - a}) scale({s}) {t}")))
        layers.append((colour, d_of(pathops.op(path, tile, pathops.PathOp.INTERSECTION))))
    return side, layers


def mark(x, y, height, tile=True):
    """The mark, the app icon's tile, with its top-left corner at x, y and the given height; without the tile (the
    drawing alone, in the same square) for a dark ground. One group per layer, its whole transform on it, as the brand
    kit's reader wants."""
    side, layers = tile_layers()
    return "".join(f'<g transform="translate({x:.2f} {y:.2f}) scale({height / side:.6f})"><path fill="{c}" d="{d}"/></g>'
                   for c, d in layers[0 if tile else 1:])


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
    mh = round(cap * MARK_H, 2)                    # the mark, a square tile centred on the capitals; the file as high
    base, tx = (mh + cap) / 2, mh + cap * GAP
    w, h = tx + width, mh
    # logo: on light ground, the tile; logo-on-dark: with its dark ground, to hand out, and logo-light: no ground, for
    # a page's dark mode: the drawing alone and the name in paper
    for name, ink, ground in (("logo", INK, None), ("logo-on-dark", PAPER, INK), ("logo-light", PAPER, None)):
        bg = f'<rect width="{w:.2f}" height="{h:.2f}" fill="{ground}"/>' if ground else ""
        svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w:.2f} {h:.2f}" width="{w:.0f}" height="{h:.0f}">'
               f'<title>{NAME}</title>{bg}{mark(0, 0, mh, tile=ink == INK)}'
               f'<path transform="translate({tx:.2f} {base:.2f})" d="{path}" fill="{ink}"/></svg>\n')
        open(os.path.join(HERE, f"{NAME.lower()}-{name}.svg"), "w").write(svg)
    m = 64
    for name, tile in (("mark", True), ("mark-light", False)):
        svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {m} {m}" width="{m}" height="{m}">'
               f'<title>{NAME}</title>{mark(0, 0, m, tile)}</svg>\n')
        open(os.path.join(HERE, f"{NAME.lower()}-{name}.svg"), "w").write(svg)
    open(os.path.join(HERE, f"{NAME.lower()}-icon.svg"), "w").write(icon_svg())
    print(f"{NAME}: logo {w:.0f} x {h:.0f}, mark {mh} high ({MARK_H} capitals of {cap}), files beside brand.py")


if __name__ == "__main__":
    main()
