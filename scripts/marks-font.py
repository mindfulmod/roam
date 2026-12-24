"""Draws fonts/tandem-marks.woff2: the arrows and the star that sit in a line of words, in the
two lanes of the app's icons, so no phone puts its own there.
    pip install fonttools brotli && python3 scripts/marks-font.py
"""

from math import cos, pi, sin
from pathlib import Path

from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen

W = 860  # every mark is as wide as this, on a 1000-unit line
MID = 360  # the middle of a lower-case line


def arrow(cx=430, cy=MID, size=1.0, turn=0.0):
    """An arrow pointing right, turned: two lanes that end at one chevron."""
    lane, gap, half, tip = 72, 58, 300, 215
    bars = [
        [(-half, y), (half - 105, y), (half - 105, y + lane), (-half, y + lane)]
        for y in (gap / 2, -gap / 2 - lane)
    ]
    w = 84  # the chevron's band, measured along the line
    head = [
        (half - tip, tip),
        (half - tip + w * 1.41, tip),
        (half + w * 0.41, 0),
        (half - tip + w * 1.41, -tip),
        (half - tip, -tip),
        (half - w, 0),
    ]
    c, s = cos(turn) * size, sin(turn) * size
    return [[(cx + x * c - y * s, cy + x * s + y * c) for x, y in shape] for shape in [*bars, head]]


def star():
    def points(r, k=0.46):
        return [
            (430 + cos(pi / 2 + i * pi / 5) * r * (1 if i % 2 == 0 else k),
             MID + sin(pi / 2 + i * pi / 5) * r * (1 if i % 2 == 0 else k))
            for i in range(10)
        ]

    # An outline, a gap and a solid star inside it.
    return [points(420), points(320)[::-1], points(235)]


GLYPHS = {
    0x2190: arrow(turn=pi),
    0x2191: arrow(turn=pi / 2),
    0x2192: arrow(),
    0x2193: arrow(turn=-pi / 2),
    0x2197: arrow(turn=pi / 4, size=0.94),
    0x21C4: arrow(cy=MID + 190, size=0.8) + arrow(cy=MID - 190, size=0.8, turn=pi),
    0x2605: star(),
}


def area(shape):
    return sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(shape, shape[1:] + shape[:1]))


def draw(shapes, keep=False):
    pen = TTGlyphPen(None)
    for shape in shapes:
        if not keep and area(shape) > 0:
            shape = shape[::-1]
        pen.moveTo(tuple(map(round, shape[0])))
        for p in shape[1:]:
            pen.lineTo(tuple(map(round, p)))
        pen.closePath()
    return pen.glyph()


names = {code: f'uni{code:04X}' for code in GLYPHS}
fb = FontBuilder(1000, isTTF=True)
fb.setupGlyphOrder(['.notdef', *names.values()])
fb.setupCharacterMap(names)
glyphs = {'.notdef': TTGlyphPen(None).glyph()}
glyphs.update({names[c]: draw(s, keep=c == 0x2605) for c, s in GLYPHS.items()})
fb.setupGlyf(glyphs)
fb.setupHorizontalMetrics({n: (W, glyphs[n].xMin if hasattr(glyphs[n], 'xMin') else 0) for n in glyphs})
fb.setupHorizontalHeader(ascent=960, descent=-240)
fb.setupNameTable({'familyName': 'Tandem Marks', 'styleName': 'Regular'})
fb.setupOS2(sTypoAscender=960, sTypoDescender=-240, usWinAscent=960, usWinDescent=240)
fb.setupPost()
fb.font.flavor = 'woff2'
fb.font['head'].created = fb.font['head'].modified = 0
out = Path(__file__).resolve().parent.parent / 'fonts' / 'tandem-marks.woff2'
fb.save(out)
print(out.stat().st_size, 'bytes')
