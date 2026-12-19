"""Refresh the review page's six font pairs after running mathfont.py.

Run from the repository root with fonttools and brotli installed. When
updating any face, also review its license and update math/licenses/NOTICE.txt.
"""

import json
from pathlib import Path

from fontTools.ttLib import TTFont

SOURCE = Path('build/math')
TARGET = Path('examples/review/math')
# Keep the identifiers stable. These are the modified fonts' internal names.
FACES = {'fira': '01', 'lete': '02', 'stix': '03', 'latinmodern': '04',
         'libertinus': '05', 'garamond': '06'}


def export(key):
    profile = (SOURCE / (key + '.json')).read_bytes()
    data = json.loads(profile)
    family = 'KaTeX Web ' + FACES[key]
    ps_name = family.replace(' ', '') + '-Regular'
    destination = TARGET / (key + '.woff2')
    with TTFont(SOURCE / (key + '.otf'), recalcTimestamp=False) as font:
        # The CSS alias labels the source on the comparison page. Give the
        # modified font its own family, full, unique and PostScript names.
        names = font['name']
        source = names.getBestFamilyName()
        if source.replace('-', ' ') != data['family']:
            raise ValueError(f'{key}: profile and font family differ')
        replacements = {1: family, 3: ps_name + ' ' + names.getDebugName(5),
                        4: family + ' Regular', 6: ps_name, 16: family}
        for record in names.names:
            if record.nameID in replacements:
                record.string = replacements[record.nameID]
        description = (f'Modified from {source} for the KaTeX font comparison. '
                       'Added private character mappings, changed font names '
                       'and packaged as WOFF2. See licenses/NOTICE.txt.')
        names.setName(description + ' ' + (names.getDebugName(10) or ''), 10, 3, 1, 1033)
        cff = font['CFF '].cff
        cff.fontNames[0] = ps_name
        cff.topDictIndex[0].FullName = replacements[4]
        cff.topDictIndex[0].FamilyName = family
        font.flavor = 'woff2'
        font.save(destination)

    with TTFont(destination) as web, TTFont(SOURCE / (key + '.otf')) as original:
        if set(web.getBestCmap()) != {ord(char) for char in data['glyphs']}:
            raise ValueError(f'{key}: profile and font cmap differ')
        for tag in ('cmap', 'MATH', 'GDEF', 'GSUB', 'GPOS', 'hmtx'):
            if original.reader[tag] != web.reader[tag]:
                raise ValueError(f'{key}: {tag} changed')
    (TARGET / (key + '.json')).write_bytes(profile)


if __name__ == '__main__':
    TARGET.mkdir(parents=True, exist_ok=True)
    for key in FACES:
        export(key)
