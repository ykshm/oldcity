# Old City, a modified version of micropolisJS.
#
# This code is released under the GNU GPL v3, with some additional terms.
# Please see the files LICENSE and COPYING for details.
#
# Adds rows of empty tiles below a copy of the picture of the tiles, for buildings with higher numbers. See README.md
# usage: python3 -I extend.py images/tiles.png OUT.png TILES
#        python3 -I extend.py --compare images/tiles.png OUT.png

import os
import sys

# python3 -I does not look in the folder of the script. Last in the list, so that nothing here hides a library
sys.path.append(os.path.dirname(os.path.abspath(__file__)))

from PIL import Image

from artlib import T, ArtError, Tiles, run, tile_box


def compare(before, after):
    """Fails unless every tile that was there still looks the same, and has kept its place."""
    if after.im.width != before.im.width or after.im.height < before.im.height:
        raise ArtError('the second picture is not the first one with more rows')
    for n in range(before.count):
        box = tile_box(n, before.per_row)
        if before.im.crop(box).tobytes() != after.im.crop(box).tobytes():
            raise ArtError(f'tile {n} changed')
    print(f'ok: the first {before.count} tiles are the same, {after.count - before.count} were added')


def main():
    args = sys.argv[1:]
    if args[:1] == ['--compare'] and len(args) == 3:
        compare(Tiles(args[1]), Tiles(args[2]))
        return 0
    if len(args) != 3 or not args[2].isdigit():
        print('usage: python3 -I extend.py images/tiles.png OUT.png TILES\n'
              '       python3 -I extend.py --compare images/tiles.png OUT.png', file=sys.stderr)
        return 2
    source, target, wanted = args[0], args[1], int(args[2])
    if os.path.realpath(source) == os.path.realpath(target) or (
            os.path.exists(target) and os.path.samefile(source, target)):
        raise ArtError('write to another file first; replace the original by hand after looking at the result')
    tiles = Tiles(source)
    if wanted <= tiles.count or wanted % tiles.per_row:
        raise ArtError(f'the number of tiles must be more than {tiles.count}, and fill rows of {tiles.per_row}')
    # Empty tiles look like the last one, which nothing uses
    empty = tiles.im.crop(tile_box(tiles.count - 1, tiles.per_row))
    result = Image.new('RGBA', (tiles.im.width, wanted // tiles.per_row * T))
    for n in range(tiles.count, wanted):
        result.paste(empty, tile_box(n, tiles.per_row))
    result.paste(tiles.im, (0, 0))
    result.save(target, format='PNG', optimize=True)
    # Read again from the disk, to check what was really written
    compare(tiles, Tiles(target))


if __name__ == '__main__':
    run(main)
