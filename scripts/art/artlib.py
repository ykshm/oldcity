# Old City, a modified version of micropolisJS.
#
# This code is released under the GNU GPL v3, with some additional terms.
# Please see the files LICENSE and COPYING for details.
#
# What the scripts in this folder share: colours, reading pictures safely, the border, tiles.

import json
import os
import stat
import struct
import sys
import zlib
from collections import Counter
from io import BytesIO

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
with open(os.path.join(HERE, 'gifts.json'), encoding='utf-8') as f:
    CONFIG = json.load(f)

T = CONFIG['tileSize']
COLUMNS = CONFIG['columns']
SIZE = T * COLUMNS
BORDER = CONFIG['border']['width']
GIFTS = {g['id']: g for g in CONFIG['gifts']}

# The letter of each colour in a text picture, its value, its use
COLOURS = [
    ('k', '000000', 'black: windows, openings, short edge lines'),
    ('d', '3f3f3f', 'dark gray: roofs, roads, dark faces'),
    ('m', '7f7f7f', 'mid gray: paving, paths, walls'),
    ('l', 'bfbfbf', 'light gray: walls in the light'),
    ('w', 'ffffff', 'white: marks, lines, small highlights'),
    ('t', 'cc7f66', 'reddish brown: earth, dots'),
    ('s', '997f4c', 'brown: shadow on earth, wood'),
    ('g', '00e600', 'green: lawn'),
    ('G', '007f00', 'dark green: shadow on lawn, trees, dots'),
    ('b', '6666e6', 'light blue: water, blue walls in the light'),
    ('B', '0000e6', 'blue: blue walls in the shade'),
    ('y', 'ffff00', 'yellow: letters, small marks'),
    ('o', 'ff7f00', 'orange: small marks'),
    ('r', 'ff0000', 'red: red walls, small marks'),
]


def rgb(h):
    h = h.lstrip('#')
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


PALETTE = [rgb(h) for _, h, _ in COLOURS]
LETTERS = ''.join(c for c, _, _ in COLOURS)
OF_LETTER = dict(zip(LETTERS, PALETTE))
LETTER_OF = dict(zip(PALETTE, LETTERS))
GROUND = {OF_LETTER['g'], OF_LETTER['G']}
ROAD = {OF_LETTER['m'], OF_LETTER['d']}

MAX_BYTES = 20 * 1024 * 1024
MAX_SIDE = 4096


class ArtError(Exception):
    """A picture or a text that can not be used. The message is for the person who runs the script."""


def read_file(path, limit=MAX_BYTES):
    try:
        # A link in a received folder could point at any file of this computer
        if not stat.S_ISREG(os.lstat(path).st_mode):
            raise ArtError('not a regular file')
        with open(path, 'rb') as f:
            data = f.read(limit + 1)
    except OSError as e:
        raise ArtError(f'can not be read ({e.strerror})')
    if len(data) > limit:
        raise ArtError(f'the file is larger than {limit // 1024} KB')
    return data


def png_chunks(data):
    """The names of the chunks of a PNG, in order. Also checks that nothing follows the end."""
    if data[:8] != b'\x89PNG\r\n\x1a\n':
        raise ArtError('not a PNG file (convert it to PNG; renaming it is not enough)')
    names, at = [], 8
    while at < len(data):
        if at + 12 > len(data):
            raise ArtError('broken PNG (it ends too early)')
        length, name = struct.unpack('>I4s', data[at:at + 8])
        end = at + 12 + length
        if end > len(data):
            raise ArtError('broken PNG (it ends too early)')
        if zlib.crc32(data[at + 4:end - 4]) != struct.unpack('>I', data[end - 4:end])[0]:
            raise ArtError('broken PNG (a checksum is wrong)')
        names.append(name.decode('latin-1'))
        at = end
        if name == b'IEND':
            break
    if not names or names[0] != 'IHDR' or names[-1] != 'IEND':
        raise ArtError('broken PNG (its beginning or end is missing)')
    if at != len(data):
        raise ArtError('there is extra data after the end of the PNG')
    return names


def open_png(path, max_side=MAX_SIDE):
    """Returns (picture as RGBA, names of the chunks). Looks at the size before decoding anything."""
    data = read_file(path)
    names = png_chunks(data)
    if len(data) < 33:
        raise ArtError('broken PNG')
    width, height = struct.unpack('>II', data[16:24])
    if not (0 < width <= max_side and 0 < height <= max_side):
        raise ArtError(f'the picture is {width}x{height}; the limit is {max_side}x{max_side}')
    try:
        im = Image.open(BytesIO(data), formats=['PNG'])
        im.load()
        if getattr(im, 'n_frames', 1) != 1:
            raise ArtError('an animated PNG can not be used')
        im = im.convert('RGBA')
    except ArtError:
        raise
    except Exception as e:  # A damaged picture can make the decoder fail in many ways
        raise ArtError(f'broken PNG ({type(e).__name__})')
    return im, names


def pixels(im):
    data = im.convert('RGB').tobytes()
    return [tuple(data[i:i + 3]) for i in range(0, len(data), 3)]


def is_opaque(im):
    return im.getchannel('A').getextrema() == (255, 255)


def problems(im):
    """What is wrong with a finished picture (without its border). An empty list means it can be used."""
    if im.size != (SIZE, SIZE):
        return [f'the size is {im.width}x{im.height}, not {SIZE}x{SIZE}']
    found = []
    if not is_opaque(im):
        found.append('there are transparent pixels')
    px = pixels(im)
    other = Counter(p for p in px if p not in LETTER_OF)
    if other:
        p, _ = other.most_common(1)[0]
        i = px.index(p)
        found.append(f'{len(other)} colours are not among the 14 ({sum(other.values())} pixels; for example '
                     f'#{bytes(p).hex()} at x={i % SIZE}, y={i // SIZE})')
    for side in SIDES:
        # For each pixel along the side: the colours from the edge inwards, as deep as the border
        across = [[px[y * SIZE + x] for x, y in line] for line in side_lines(side)]
        bad = [q for line, colours in zip(side_lines(side), across)
               for q, c in zip(line, colours) if c not in GROUND | ROAD]
        if bad:
            found.append(f'{side} edge: {len(bad)} pixels among the outer {BORDER} are neither lawn (g, G) nor '
                         f'path (m, d); the first is x={bad[0][0]}, y={bad[0][1]}')
        # The border is cut where a path crosses it, so paths must look like paths there
        broken = [i for i, colours in enumerate(across)
                  if BORDER <= i < SIZE - BORDER and len({c in ROAD for c in colours}) > 1]
        if broken:
            found.append(f'{side} edge: a path does not go straight through the outer {BORDER} pixels '
                         f'(at {"x" if side in ("top", "bottom") else "y"}={broken[0]})')
        runs, start = [], None
        for i, colours in enumerate(across + [[None]]):
            on_path = any(c in ROAD for c in colours)
            if on_path and start is None:
                start = i
            elif not on_path and start is not None:
                runs.append((start, i))
                start = None
        for a, b in runs:
            if a < BORDER or b > SIZE - BORDER:
                found.append(f'{side} edge: a path touches the corner')
            elif not 3 <= b - a <= 8:
                found.append(f'{side} edge: a path is {b - a} pixels wide (from {side_lines(side)[a][0]}), not 3 to 8')
        if len(runs) > 2:
            found.append(f'{side} edge: {len(runs)} paths reach it, more than 2')
    return found


SIDES = ('top', 'right', 'left', 'bottom')


def side_lines(side):
    """For each pixel along a side, the places from the edge inwards, as deep as the border."""
    last = SIZE - 1
    at = {'top': lambda i, k: (i, k), 'right': lambda i, k: (last - k, i),
          'left': lambda i, k: (k, i), 'bottom': lambda i, k: (i, last - k)}[side]
    return [[at(i, k) for k in range(BORDER)] for i in range(SIZE)]


def with_border(im):
    """Draws the border as at the police station: one line of colour, one black. A path cuts both."""
    im = im.convert('RGB')
    out = im.copy()
    colour, shade = rgb(CONFIG['border']['colour']), rgb(CONFIG['border']['shade'])
    # The left and the bottom come last and own their corners, as in the existing buildings
    for side in SIDES:
        # From the edge inwards
        lines = (colour, shade) if side in ('top', 'right') else (shade, colour)
        for i, line in enumerate(side_lines(side)):
            if all(im.getpixel(q) in ROAD for q in line) and BORDER <= i < SIZE - BORDER:
                continue
            for k, q in enumerate(line):
                if k <= i < SIZE - k:  # The lines meet at the corners along a diagonal
                    out.putpixel(q, lines[k])
    return out


def tile_box(number, per_row):
    x, y = number % per_row * T, number // per_row * T
    return x, y, x + T, y + T


class Tiles:
    """images/tiles.png"""

    def __init__(self, path):
        self.im, _ = open_png(path)
        if self.im.width % T or self.im.height % T:
            raise ArtError('this is not a picture of tiles')
        self.per_row = self.im.width // T
        self.count = self.per_row * (self.im.height // T)

    def tile(self, number):
        if not 0 <= number < self.count:
            raise ArtError(f'there is no tile {number}')
        return self.im.crop(tile_box(number, self.per_row)).convert('RGB')

    def building(self, first, columns, rows=None):
        rows = rows or columns
        out = Image.new('RGB', (columns * T, rows * T))
        for i in range(columns * rows):
            out.paste(self.tile(first + i), (i % columns * T, i // columns * T))
        return out


def enlarge(im, times):
    return im.resize((im.width * times, im.height * times), Image.NEAREST)


def save(im, path):
    """Writes only what is needed to show the picture: no texts, no times."""
    Image.frombytes('RGB', im.size, im.convert('RGB').tobytes()).save(path, format='PNG', optimize=True)


def to_text(im):
    px = pixels(im)
    letters = [LETTER_OF.get(p) for p in px]
    if None in letters:
        raise ArtError('the picture has colours that are not among the 14')
    return '\n'.join(''.join(letters[i:i + im.width]) for i in range(0, len(letters), im.width)) + '\n'


# The existing buildings that the new ones stand next to
NEIGHBOURS = [('police-station', 770), ('fire-station', 761), ('hospital', 405)]


def town(tiles, art=None):
    """A piece of a town. The new building, if there is one, takes the place of the shop at the top left."""
    width, height = 12, 9
    grid = [[0] * width for _ in range(height)]
    for y in range(height):
        for x in (0, width - 1):
            grid[y][x] = 37
    for x in range(width):
        grid[4][x] = 66
    for y in range(height):
        grid[y][4] = 67
    grid[4][4] = 76

    def put(first, x, y):
        for i in range(9):
            grid[y + i // 3][x + i % 3] = first + i
    put(531, 1, 1)
    put(770, 5, 1)
    put(761, 8, 1)
    put(405, 1, 5)
    put(333, 5, 5)
    put(531, 8, 5)
    out = Image.new('RGB', (width * T, height * T))
    for y, row in enumerate(grid):
        for x, number in enumerate(row):
            out.paste(tiles.tile(number), (x * T, y * T))
    if art:
        out.paste(art, (T, T))
    return out


def run(main):
    """Runs a script and shows an expected failure as one line instead of a traceback."""
    try:
        sys.exit(main() or 0)
    except ArtError as e:
        print(f'NG: {e}', file=sys.stderr)
        sys.exit(1)
    except OSError as e:
        print(f'NG: {e.filename}: {e.strerror}', file=sys.stderr)
        sys.exit(1)
