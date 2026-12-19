"""Run with python3 -B tools/test_mathfont.py (requires fonttools)."""

import json
from pathlib import Path
import tempfile
import unittest

from fontTools.feaLib.builder import addOpenTypeFeaturesFromString
from fontTools.fontBuilder import FontBuilder
from fontTools.otlLib.builder import buildMathTable
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTCollection, TTFont

from mathfont import compile_font


def fixture(path, math=True):
    # Non-1000 UPEM with a Unicode alias and an occupied supplementary PUA.
    builder = FontBuilder(2000, isTTF=True)
    names = ['.notdef', 'x', 'paren', 'big', 'piece', 'script', 'sscript', 'hat']
    builder.setupGlyphOrder(names)
    builder.setupCharacterMap({
        ord('x'): 'x', ord('('): 'paren', 0x1D465: 'x',
        0xF0000: 'x', 0x302: 'hat',
    })
    glyphs = {}
    for name in names:
        pen = TTGlyphPen(None)
        pen.moveTo((0, -100))
        pen.lineTo((0, 900))
        pen.lineTo((400, 900))
        pen.closePath()
        glyphs[name] = pen.glyph()
    builder.setupGlyf(glyphs)
    builder.setupHorizontalMetrics({
        name: (0 if name == 'hat' else 1000, 0) for name in names
    })
    builder.setupHorizontalHeader(ascent=1200, descent=-500)
    builder.setupOS2(sxHeight=900)
    builder.setupPost()
    builder.setupNameTable({'familyName': 'Fixture', 'styleName': 'Regular'})
    if math:
        buildMathTable(
            builder.font,
            constants={'AxisHeight': 400, 'ScriptPercentScaleDown': 72,
                       'ScriptScriptPercentScaleDown': 55,
                       'RadicalDegreeBottomRaisePercent': 60},
            italicsCorrections={'x': 40},
            topAccentAttachments={'x': 600},
            mathKerns={'x': {'TopRight': ([400], [-80, 20])}},
            extendedShapes={'big'}, minConnectorOverlap=60,
            vertGlyphVariants={'paren': [('paren', 1000), ('big', 1600)]},
            horizGlyphVariants={'hat': [('hat', 700)]},
            vertGlyphAssembly={'paren': ([('piece', 1, 100, 200, 1000)], 40)},
        )
        addOpenTypeFeaturesFromString(
            builder.font, 'feature ssty { sub x from [script sscript]; } ssty;')
    builder.save(path)


class MathFontTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.source = Path(tmp.name) / 'source.ttf'
        self.stem = Path(tmp.name) / 'out' / 'test face'

    def test_profile_and_font_agree(self):
        fixture(self.source)
        compile_font(self.source, self.stem, 'Example Math')
        data = json.loads(self.stem.with_suffix('.json').read_text(encoding='utf8'))
        css = self.stem.with_suffix('.css').read_text()
        self.assertIn('url("./test%20face.ttf")', css)
        self.assertIn('font-family: "Example Math"', css)
        self.assertEqual(data['family'], 'Example Math')
        constants = data['constants']
        self.assertEqual(constants['AxisHeight'], 0.2)
        self.assertEqual(constants['XHeight'], 0.45)
        self.assertEqual(constants['MinConnectorOverlap'], 0.03)
        self.assertEqual(constants['ScriptPercentScaleDown'], 0.72)
        self.assertEqual(constants['RadicalDegreeBottomRaisePercent'], 0.6)
        self.assertEqual(data['glyphs']['x'], [0.05, 0.45, 0.02, 0.05, 0.5])
        self.assertEqual(data['glyphs']['𝑥'], data['glyphs']['x'])
        self.assertEqual(data['kern']['𝑥']['TopRight'], [[0.2], [-0.04, 0.01]])
        self.assertEqual(data['horizontal']['\u0302']['variants'], [['\u0302', 0.35]])
        vertical = data['vertical']['(']
        big, advance = vertical['variants'][1]
        self.assertEqual(advance, 0.8)
        self.assertTrue(data['extended'][big])
        piece, *measurements = vertical['parts'][0]
        self.assertEqual(measurements, [0.05, 0.1, 0.5, True])
        self.assertEqual(vertical['italic'], 0.02)
        script, sscript = data['scriptAlternates']['𝑥']
        mark = data['marks']['\u0302']
        self.assertEqual(data['glyphs'][mark][3], 0.1)

        with TTFont(self.stem.with_suffix('.ttf')) as font:
            cmap = font.getBestCmap()
            self.assertEqual(set(cmap), set(map(ord, data['glyphs'])))
            self.assertEqual(cmap[0xF0000], 'x')
            for ch, name in ((big, 'big'), (piece, 'piece'), (script, 'script'),
                             (sscript, 'sscript'), (mark, 'hat')):
                self.assertEqual(cmap[ord(ch)], name)
                self.assertGreater(ord(ch), 0xF0000)
            with TTFont(self.source) as source:
                self.assertEqual(source.getTableData('MATH'), font.getTableData('MATH'))

    def test_mark_alias_uses_shaped_advance(self):
        fixture(self.source)
        with TTFont(self.source) as font:
            font['hmtx']['hat'] = (800, 0)
            addOpenTypeFeaturesFromString(font,
                'table GDEF { GlyphClassDef [x], , [hat], ; } GDEF;',
                tables={'GDEF'})
            font.save(self.source)
        compile_font(self.source, self.stem, 'Example')
        data = json.loads(self.stem.with_suffix('.json').read_text(encoding='utf8'))
        mark = data['marks']['\u0302']
        # The shaped mark is centered at x=200 in the 2000-unit fixture.
        self.assertEqual(data['glyphs'][mark][3:], [0.1, 0.0])
        self.assertEqual(data['glyphs'][mark], data['glyphs']['\u0302'])
        self.assertEqual(data['glyphs']['𝑥'][4], 0.5)
        with TTFont(self.stem.with_suffix('.ttf')) as font:
            self.assertEqual(font['hmtx']['hat'][0], 800)

    def test_collection_face(self):
        fixture(self.source)
        other = self.source.with_name('text.ttf')
        fixture(other, math=False)
        collection = TTCollection()
        path = self.source.with_suffix('.ttc')
        with TTFont(other) as text, TTFont(self.source) as math:
            collection.fonts = [text, math]
            collection.save(path)
        with self.assertRaisesRegex(ValueError, 'MATH'):
            compile_font(path, self.stem, 'Example')
        compile_font(path, self.stem, 'Example', face_index=1)
        with TTFont(self.stem.with_suffix('.ttf')) as face:
            self.assertIn('MATH', face)

    def test_rejects_unsuitable_inputs(self):
        fixture(self.source, math=False)
        with self.assertRaisesRegex(ValueError, 'MATH'):
            compile_font(self.source, self.stem, 'Example')
        with self.assertRaisesRegex(ValueError, 'family'):
            compile_font(self.source, self.stem, 'Example"; color:red;')
        fixture(self.source)
        with self.assertRaisesRegex(ValueError, 'source'):
            compile_font(self.source, self.source.with_suffix(''), 'Example')
        self.assertFalse(self.stem.parent.exists())


if __name__ == '__main__':
    unittest.main()
