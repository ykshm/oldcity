# Old City, a modified version of micropolisJS.
#
# This code is released under the GNU GPL v3, with some additional terms.
# Please see the files LICENSE and COPYING for details.
#
# Makes the font in fonts/ from PixelMplus12. See README.md

import hashlib
import io
import re
import sys
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent.parent
SOURCES = {
    'PixelMplus12-Regular.ttf': '02f19467ea7cc235cc06c570b7f6c3b0a12a6f682bc8d74c43f2d323d97bcd12',
    'PixelMplus12-Bold.ttf': '7276753dc80861e2f45257b7b1a54c967c160065f5d40e10fb48aabd5648a2a6',
}
NOTE = ('Modified for Old City on 2026-12-30: the outlines were moved onto a grid of exactly 12 dots, the character set '
        'was reduced, and U+2212 and U+301C were added. Not the original PixelMplus12.')

DOTS = 12         # In the height of a character
DOT = 100         # Units per dot
DESCENT = 2       # Dots below the baseline
SHIFT = 0.6       # Dots by which the original is too high
TOLERANCE = 0.05  # Dots


def read(path):
    data = path.read_bytes()
    if hashlib.sha256(data).hexdigest() != SOURCES[path.name]:
        sys.exit(f'{path} is not the expected version')
    return TTFont(io.BytesIO(data), recalcTimestamp=False)


# In the original, a dot is 1000/12 units, rounded, and the rows of dots don't begin at the baseline
def align(font):
    units = font['head'].unitsPerEm
    glyphs = font['glyf']

    def to_dots(value, shift=0.0):
        dots = value * DOTS / units - shift
        # The box that stands for missing characters isn't made of dots
        if abs(dots - round(dots)) > TOLERANCE and name != '.notdef':
            sys.exit(f'{name} is not on the grid: {dots}')
        return round(dots)

    for name in font.getGlyphOrder():
        glyph = glyphs[name]
        if glyph.isComposite():
            sys.exit(f'{name} is made of other glyphs')
        if glyph.numberOfContours > 0:
            for i, (x, y) in enumerate(glyph.coordinates):
                glyph.coordinates[i] = (to_dots(x) * DOT, to_dots(y, SHIFT) * DOT)
            glyph.recalcBounds(glyphs)
        width = to_dots(font['hmtx'][name][0]) * DOT
        font['hmtx'][name] = (width, glyph.xMin if glyph.numberOfContours > 0 else 0)

    ascent = (DOTS - DESCENT) * DOT
    descent = DESCENT * DOT
    font['head'].unitsPerEm = DOTS * DOT
    header, metrics, post = font['hhea'], font['OS/2'], font['post']
    header.ascent, header.descent, header.lineGap = ascent, -descent, 0
    metrics.sTypoAscender, metrics.sTypoDescender, metrics.sTypoLineGap = ascent, -descent, 0
    metrics.usWinAscent, metrics.usWinDescent = ascent, descent
    post.underlinePosition, post.underlineThickness = -DOT, DOT


def add_characters(font):
    for table in font['cmap'].tables:
        if table.isUnicode() and table.format != 14:
            # A minus as wide as the digits. The only one there is, U+FF0D, is twice as wide
            table.cmap[0x2212] = table.cmap[0x002D]
            table.cmap[0x301C] = table.cmap[0xFF5E]


def describe(font, style):
    names = font['name']
    version = names.getDebugName(5).strip()
    for record in list(names.names):
        if record.nameID in (1, 3, 4, 5, 6, 10, 13, 16, 17):
            names.removeNames(record.nameID, record.platformID, record.platEncID, record.langID)
    for id, text in {
        0: 'Copyright (C) 2013 itouhiro. Copyright (C) 2002-2013 M+ FONTS PROJECT',
        1: 'PixelMplus12 for Old City',
        3: f'PixelMplus12 for Old City {style}, 2026-12-30',
        4: f'PixelMplus12 for Old City {style}',
        5: f'{version}, modified for Old City 2026-12-30',
        6: f'PixelMplus12ForOldCity-{style}',
        10: NOTE,
        13: 'M+ FONT LICENSE. See PixelMplus-LICENSE.txt, which comes with this font',
    }.items():
        names.setName(text, id, 3, 1, 0x409)


# The rows of the national standard's table (JIS X 0208): symbols, kana etc., then the kanji of the first level
def get_characters():
    characters = {chr(code) for code in range(0x20, 0x7F)}
    characters |= {chr(code) for code in range(0xFF61, 0xFFA0)}  # Half-width kana
    characters |= set('−〜－～')
    for row in [*range(1, 9), *range(16, 48)]:
        for cell in range(1, 95):
            try:
                characters.add(bytes([0xA0 + row, 0xA0 + cell]).decode('euc_jp'))
            except UnicodeDecodeError:
                pass  # Not every place in the table is taken
    return characters


# Whatever the game says must be among them
def check(font):
    texts = [ROOT / 'index.html', *(ROOT / 'src/ui').glob('*.ts')]
    present = font.getBestCmap()
    used = {c for path in texts for c in re.sub(r'\s', '', path.read_text('utf-8'))}
    missing = sorted(c for c in used if ord(c) not in present)
    if missing:
        sys.exit(f'The game uses characters that are missing: {"".join(missing)}')


def main():
    if len(sys.argv) != 2:
        sys.exit('Usage: build.py <folder with the original fonts>')
    for file in SOURCES:
        font = read(Path(sys.argv[1]) / file)
        style = file[:-4].split('-')[1]
        align(font)
        add_characters(font)
        describe(font, style)

        options = subset.Options()
        options.flavor = 'woff2'
        options.hinting = False
        options.name_IDs = ['*']
        options.drop_tables += ['FFTM']
        options.recalc_timestamp = False
        subsetter = subset.Subsetter(options)
        subsetter.populate(text=''.join(get_characters()))
        subsetter.subset(font)
        check(font)

        target = ROOT / 'fonts' / f'PixelMplus12-OldCity-{style}.woff2'
        subset.save_font(font, str(target), options)
        print(f'{target.relative_to(ROOT)}: {target.stat().st_size} bytes, {len(font.getGlyphOrder())} glyphs')


main()
