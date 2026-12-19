#!/usr/bin/env python3
"""Compile one OpenType MATH face into a web font, CSS and a KaTeX profile.

Requires Python 3 and fonttools. The font license must allow modification and
embedding. Use a distinct CSS family for each profile.
"""

import argparse
import json
from pathlib import Path
import re
import unicodedata
from urllib.parse import quote

from fontTools.pens.boundsPen import BoundsPen
from fontTools.ttLib import TTFont, TTLibError
from fontTools.ttLib.tables._c_m_a_p import CmapSubtable


def script_alternates(font):
    """Resolve the single and alternate substitutions used by GSUB ssty."""
    if 'GSUB' not in font:
        return {}
    gsub = font['GSUB'].table
    if not gsub.FeatureList:
        return {}
    result = {}
    for feature in gsub.FeatureList.FeatureRecord:
        if feature.FeatureTag != 'ssty':
            continue
        for index in feature.Feature.LookupListIndex:
            for subtable in gsub.LookupList.Lookup[index].SubTable:
                subtable = getattr(subtable, 'ExtSubTable', subtable)
                for name, alternate in getattr(subtable, 'mapping', {}).items():
                    result[name] = [alternate]
                result.update(getattr(subtable, 'alternates', {}))
    return result


def constructions(coverage, records, char, em):
    result = {}
    if coverage:
        for name, record in zip(coverage.glyphs, records):
            item = {'variants': [
                [char(v.VariantGlyph), em(v.AdvanceMeasurement)]
                for v in record.MathGlyphVariantRecord
            ]}
            assembly = record.GlyphAssembly
            if assembly:
                item['italic'] = em(assembly.ItalicsCorrection.Value)
                item['parts'] = [
                    [char(p.glyph), em(p.StartConnectorLength),
                     em(p.EndConnectorLength), em(p.FullAdvance),
                     bool(p.PartFlags & 1)]
                    for p in assembly.PartRecords
                ]
            result[name] = item
    return result


def kerns(info, em):
    result = {}
    if info and info.MathKernCoverage:
        for name, record in zip(info.MathKernCoverage.glyphs,
                                info.MathKernInfoRecords):
            corners = {}
            for corner in ('TopLeft', 'TopRight', 'BottomLeft', 'BottomRight'):
                table = getattr(record, corner + 'MathKern')
                if table:
                    corners[corner] = [
                        [em(v.Value) for v in table.CorrectionHeight],
                        [em(v.Value) for v in table.KernValue],
                    ]
            if corners:
                result[name] = corners
    return result


def profile(font, family):
    if 'MATH' not in font or not font['MATH'].table.MathConstants:
        raise ValueError('font has no OpenType MATH constants')
    cmap = dict(font.getBestCmap() or {})
    if not cmap:
        raise ValueError('font has no Unicode cmap')
    math = font['MATH'].table
    upem = font['head'].unitsPerEm

    def em(value):
        return round(value / upem, 7)

    constants = {}
    for key, record in vars(math.MathConstants).items():
        value = getattr(record, 'Value', record)
        constants[key] = value / 100 if 'Percent' in key else em(value)
    if min(constants['ScriptPercentScaleDown'],
           constants['ScriptScriptPercentScaleDown']) <= 0:
        raise ValueError('MATH script scale factors must be positive')

    # Unlike direct font shapers, HTML text cannot select glyphs by ID.
    # Give unencoded variants and assembly parts stable supplementary PUA
    # characters. Preserve existing aliases and private-use mappings.
    chars = {}
    for code, name in sorted(cmap.items()):
        chars.setdefault(name, chr(code))
    vacant = (cp for start in (0xF0000, 0x100000)
              for cp in range(start, start + 0xFFFE) if cp not in cmap)

    def char(name):
        if name not in chars:
            code = next(vacant)
            cmap[code] = name
            chars[name] = chr(code)
        return chars[name]

    variants = math.MathVariants
    vertical, horizontal = {}, {}
    constants['MinConnectorOverlap'] = 0
    if variants:
        constants['MinConnectorOverlap'] = em(variants.MinConnectorOverlap)
        vertical = constructions(variants.VertGlyphCoverage,
                                 variants.VertGlyphConstruction, char, em)
        horizontal = constructions(variants.HorizGlyphCoverage,
                                   variants.HorizGlyphConstruction, char, em)
    alternates = {name: [char(alt) for alt in alts[:2]]
                  for name, alts in script_alternates(font).items()
                  if name in chars}

    # Isolated combining characters may acquire a dotted circle or attach
    # to a previous character. Give KaTeX a standalone alias for accents.
    marks = {}
    for cp, name in list(cmap.items()):
        if unicodedata.category(chr(cp)) in ('Mn', 'Me'):
            code = next(vacant)
            cmap[code] = name
            marks[chr(cp)] = chr(code)

    info = math.MathGlyphInfo
    italics, accents, extended = {}, {}, {}
    if info:
        correction = info.MathItalicsCorrectionInfo
        if correction and correction.Coverage:
            italics = dict(zip(correction.Coverage.glyphs,
                               correction.ItalicsCorrection))
        attachment = info.MathTopAccentAttachment
        if attachment and attachment.TopAccentCoverage:
            accents = dict(zip(attachment.TopAccentCoverage.glyphs,
                               attachment.TopAccentAttachment))
        if info.ExtendedShapeCoverage:
            extended = dict.fromkeys(info.ExtendedShapeCoverage.glyphs, True)

    # Shapers zero the advance of GDEF marks even for standalone PUA
    # aliases. Some fonts (e.g. Lete Sans Math and Libertinus Math) store
    # positive hmtx advances for them. Use the shaped width both for
    # horizontal construction positions and for the accent offset.
    classes = font['GDEF'].table.GlyphClassDef if 'GDEF' in font else None
    glyph_classes = classes.classDefs if classes else {}
    glyph_set = font.getGlyphSet()
    glyphs = {}
    for name in chars:
        pen = BoundsPen(glyph_set)
        glyph_set[name].draw(pen)
        left, bottom, right, top = pen.bounds or (0, 0, 0, 0)
        width = 0 if glyph_classes.get(name) == 3 else font['hmtx'][name][0]
        italic = italics[name].Value if name in italics else 0
        skew = 0 if width else (left + right) / 2
        if name in accents:
            skew = accents[name].Value - width / 2
        glyphs[name] = [em(-bottom), em(top), em(italic), em(skew), em(width)]

    # Fan out aliases so every Unicode character gets the same glyph info.
    def by_char(mapping):
        return {chr(cp): mapping[name] for cp, name in cmap.items()
                if name in mapping}

    glyphs = by_char(glyphs)
    constants['XHeight'] = (em(getattr(font.get('OS/2'), 'sxHeight', 0))
                            or ('x' in glyphs and glyphs['x'][1])
                            or constants['AccentBaseHeight'])
    return {
        'family': family, 'constants': constants, 'glyphs': glyphs,
        'vertical': by_char(vertical), 'horizontal': by_char(horizontal),
        'extended': by_char(extended),
        'kern': by_char(kerns(info and info.MathKernInfo, em)),
        'scriptAlternates': by_char(alternates), 'marks': marks,
    }, cmap


def write_font(font, cmap, destination):
    # Update both full-Unicode platforms. Leave BMP, variation sequences,
    # and other original encodings in place.
    tables = font['cmap'].tables
    for platform, encoding in ((0, 4), (3, 10)):
        old = font['cmap'].getcmap(platform, encoding)
        if old:
            tables.remove(old)
        subtable = CmapSubtable.newSubtable(12)
        subtable.platformID = platform
        subtable.platEncID = encoding
        subtable.language = 0
        subtable.cmap = cmap
        tables.append(subtable)
    if 'DSIG' in font:
        del font['DSIG']  # The original signature is no longer valid.
    font.flavor = None
    font.save(destination)


def compile_font(source, stem, family, face_index=0):
    if face_index < 0:
        raise ValueError('face index must be non-negative')
    if not re.fullmatch(r'[A-Za-z][A-Za-z0-9 _-]*', family):
        raise ValueError('family must start with an ASCII letter and contain '
                         'only ASCII letters, digits, spaces, "-" or "_"')

    def output(suffix):
        return stem.parent / (stem.name + suffix)

    with TTFont(source, fontNumber=face_index) as font:
        data, cmap = profile(font, family)
        destination = output('.otf' if font.sfntVersion == 'OTTO' else '.ttf')
    if source.resolve() in {p.resolve() for p in
                            (destination, output('.css'), output('.json'))}:
        raise ValueError('choose a different output stem to protect the source font')

    stem.parent.mkdir(parents=True, exist_ok=True)
    # Reopen so fontTools can copy the original outlines and layout tables
    # verbatim, without round-tripping the data decoded for measurement.
    with TTFont(source, fontNumber=face_index, recalcTimestamp=False) as font:
        write_font(font, cmap, destination)
    output('.json').write_text(json.dumps(data, ensure_ascii=False,
                                         separators=(',', ':')), encoding='utf8')
    output('.css').write_text(f"""@font-face {{
    font-family: "{family}";
    src: url("./{quote(destination.name)}");
    font-display: swap;
}}
.katex .katex-html .katex-ot,
.katex .katex-html .katex-math-fallback {{
    font-style: normal;
    font-weight: normal;
    font-kerning: none;
    font-optical-sizing: none;
    font-variant-ligatures: none;
    font-synthesis: none;
}}
""", encoding='utf8')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path, help='input OpenType font')
    parser.add_argument('stem', type=Path, help='output path without extension')
    parser.add_argument('--family', required=True, help='CSS family for this face')
    parser.add_argument('--face-index', type=int, default=0,
                        help='zero-based font index in a TTC or OTC (default: 0)')
    args = parser.parse_args()
    try:
        compile_font(args.source, args.stem, args.family, args.face_index)
    except (OSError, ValueError, TTLibError) as error:
        parser.error(str(error))


if __name__ == '__main__':
    main()
