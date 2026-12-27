"""Regenerate the two template glyphs from the repo root with Python and fontTools."""

from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.pens.transformPen import TransformPen

# Keep the full outline while tightening the space occupied by each pair.
outline = 220
width = 160
bearing = (width - outline) // 2
f = FontBuilder(1000, isTTF=True)
order = ['.notdef', 'braceleft', 'braceright']
f.setupGlyphOrder(order)
f.setupCharacterMap({123: 'braceleft', 125: 'braceright'})
gly = {'.notdef': TTGlyphPen(None).glyph()}

# Mirror the same outline around the centre of the advance.
for name in order[1:]:
    pen = TTGlyphPen(None)
    scale = outline / 200
    left = name == "braceleft"
    transform = (scale if left else -scale, 0, 0, 1, bearing if left else width - bearing, 0)
    p = TransformPen(pen, transform)
    p.moveTo((200, 780))
    p.lineTo((200, 710))
    p.qCurveTo((151, 710), (151, 624))
    p.lineTo((151, 430))
    p.qCurveTo((151, 327), (85, 297))
    p.qCurveTo((151, 267), (151, 164))
    p.lineTo((151, -30))
    p.qCurveTo((151, -116), (200, -116))
    p.lineTo((200, -186))
    p.qCurveTo((65, -186), (65, -30))
    p.lineTo((65, 164))
    p.qCurveTo((65, 262), (0, 262))
    p.lineTo((0, 332))
    p.qCurveTo((65, 332), (65, 430))
    p.lineTo((65, 624))
    p.qCurveTo((65, 780), (200, 780))
    p.closePath()
    gly[name] = pen.glyph()

f.setupGlyf(gly)
f.setupHorizontalMetrics({n: (width, bearing) for n in order})
f.setupHorizontalHeader(ascent=900, descent=-235)
f.setupNameTable({'familyName': 'JR Braces', 'styleName': 'Regular'})
f.setupOS2(sTypoAscender=900, sTypoDescender=-235, usWinAscent=900, usWinDescent=235)
f.setupPost()
f.font.flavor = 'woff'
f.save('src/ui/braces.woff')
