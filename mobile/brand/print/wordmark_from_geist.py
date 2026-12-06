# Turns the website header's lettering into vector outlines for the print logo: "Fonzkart" in Geist at weight 900,
# letter-spacing -0.035em (app/globals.css .fz-wordmark), "Fonz" and "kart" as separate paths so each takes its colour.
# Writes wordmark_geist.json: {"fonz": d, "kart": d, "left", "right", "top", "bottom" (the ink's extent), "cap",
# "xheight"} in font units (1000 per em), baseline at y = 0, y pointing down as in SVG. make_print_logo.py reads it.
#   pip install fonttools brotli uharfbuzz
#   python wordmark_from_geist.py <Geist variable font, e.g. next/dist/next-devtools/server/font/geist-latin.woff2>
import json, sys
import uharfbuzz as hb
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.boundsPen import BoundsPen

WEIGHT, TRACKING = 900, -0.035

font = instantiateVariableFont(TTFont(sys.argv[1]), {"wght": WEIGHT})
font.flavor = None
font.save("/tmp/geist-black.ttf")
upem = font["head"].unitsPerEm
glyphs = font.getGlyphSet()

blob = hb.Blob.from_file_path("/tmp/geist-black.ttf")
hbfont = hb.Font(hb.Face(blob))
buf = hb.Buffer()
buf.add_str("Fonzkart")
buf.guess_segment_properties()
hb.shape(hbfont, buf, {"kern": True, "liga": False})
order = font.getGlyphOrder()

paths, x = {"fonz": "", "kart": ""}, 0.0
ink = BoundsPen(glyphs)  # the lettering's visible extent
for i, (info, pos) in enumerate(zip(buf.glyph_infos, buf.glyph_positions)):
    name = order[info.codepoint]
    pen = SVGPathPen(glyphs)
    move = (1, 0, 0, -1, x + pos.x_offset, -pos.y_offset)
    glyphs[name].draw(TransformPen(pen, move))
    glyphs[name].draw(TransformPen(ink, move))
    paths["fonz" if info.cluster < 4 else "kart"] += pen.getCommands()
    x += pos.x_advance + (TRACKING * upem if i < 7 else 0)

def bounds(text):
    b = BoundsPen(glyphs)
    glyphs[font.getBestCmap()[ord(text)]].draw(b)
    return b.bounds

left, top, right, bottom = ink.bounds  # y is flipped: top is the most negative
out = {**paths, "left": left, "right": right, "top": top, "bottom": bottom,
       "cap": bounds("F")[3], "xheight": bounds("x")[3]}
json.dump(out, open("wordmark_geist.json", "w"))
print({k: v for k, v in out.items() if k not in paths})
