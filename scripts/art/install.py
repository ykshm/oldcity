# Old City, a modified version of micropolisJS.
#
# This code is released under the GNU GPL v3, with some additional terms.
# Please see the files LICENSE and COPYING for details.
#
# Draws the border on accepted pictures and puts them into a copy of the picture of the tiles. See README.md
# usage: python3 -I install.py images/tiles.png OUT.png ID=PICTURE.png ...
#        python3 -I install.py --compare images/tiles.png OUT.png ID ...

import os
import sys

# python3 -I does not look in the folder of the script. Last in the list, so that nothing here hides a library
sys.path.append(os.path.dirname(os.path.abspath(__file__)))

from artlib import COLUMNS, GIFTS, LETTER_OF, T, ArtError, Tiles, open_png, problems, run, tile_box, with_border


def places(ids, tiles):
    """The tiles of the buildings, as (number, building, place in the building)."""
    out = []
    for i in ids:
        if i not in GIFTS:
            raise ArtError(f'there is no building {i!r} in gifts.json')
        out += [(GIFTS[i]['firstTile'] + n, i, n) for n in range(COLUMNS ** 2)]
    numbers = [n for n, _, _ in out]
    if len(set(numbers)) != len(numbers):
        raise ArtError('a tile is used twice')
    if max(numbers) >= tiles.count:
        raise ArtError('there are not enough tiles')
    return out


def compare(before, after, ids):
    """Fails unless the two differ only in the tiles of these buildings."""
    if before.im.size != after.im.size:
        raise ArtError('the pictures of the tiles have different sizes')
    may_change = {n for n, _, _ in places(ids, before)}
    changed = 0
    for n in range(before.count):
        box = tile_box(n, before.per_row)
        a, b = before.im.crop(box), after.im.crop(box)
        if n in may_change:
            changed += a.tobytes() != b.tobytes()
            if any(p[3] != 255 or p[:3] not in LETTER_OF for p in zip(*[iter(b.tobytes())] * 4)):
                raise ArtError(f'tile {n} has other colours than the 14')
        elif a.tobytes() != b.tobytes():
            raise ArtError(f'tile {n} changed, but it is not part of {", ".join(ids)}')
    print(f'ok: {changed} of {len(may_change)} tiles changed, the other {before.count - len(may_change)} are the same')


def main():
    args = sys.argv[1:]
    if args[:1] == ['--compare'] and len(args) > 3:
        compare(Tiles(args[1]), Tiles(args[2]), args[3:])
        return 0
    if len(args) < 3 or not all('=' in a for a in args[2:]):
        print('usage: python3 -I install.py images/tiles.png OUT.png ID=PICTURE.png ...\n'
              '       python3 -I install.py --compare images/tiles.png OUT.png ID ...', file=sys.stderr)
        return 2
    source, target = args[:2]
    if os.path.realpath(source) == os.path.realpath(target) or (
            os.path.exists(target) and os.path.samefile(source, target)):
        raise ArtError('write to another file first; replace the original by hand after looking at the result')
    tiles = Tiles(source)
    chosen = [a.split('=', 1) for a in args[2:]]
    ids = [i for i, _ in chosen]
    where = places(ids, tiles)
    arts = {}
    for i, path in chosen:
        im, _ = open_png(path)
        found = problems(im)
        if found:
            raise ArtError(f'{path}: ' + '; '.join(found))
        arts[i] = with_border(im).convert('RGBA')
    result = tiles.im.copy()
    for number, i, n in where:
        x, y = n % COLUMNS * T, n // COLUMNS * T
        result.paste(arts[i].crop((x, y, x + T, y + T)), tile_box(number, tiles.per_row))
    result.save(target, format='PNG', optimize=True)
    # Read again from the disk, to check what was really written
    compare(tiles, Tiles(target), ids)


if __name__ == '__main__':
    run(main)
