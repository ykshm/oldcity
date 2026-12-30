# Old City, a modified version of micropolisJS.
#
# This code is released under the GNU GPL v3, with some additional terms.
# Please see the files LICENSE and COPYING for details.
#
# Shows new buildings, with their border, next to the existing ones and in a town. See README.md
# usage: python3 -I preview.py images/tiles.png OUTFOLDER PICTURE.png ...

import os
import sys

# python3 -I does not look in the folder of the script. Last in the list, so that nothing here hides a library
sys.path.append(os.path.dirname(os.path.abspath(__file__)))

from PIL import Image

from artlib import NEIGHBOURS, SIZE, T, ArtError, Tiles, enlarge, open_png, problems, run, save, town, with_border

GAP = 8


def side_by_side(tiles, art):
    pictures = [art] + [tiles.building(first, 3) for _, first in NEIGHBOURS]
    out = Image.new('RGB', (len(pictures) * (SIZE + GAP) + GAP, SIZE + 2 * GAP))
    for x in range(0, out.width, T):
        for y in range(0, out.height, T):
            out.paste(tiles.tile(0), (x, y))
    for i, im in enumerate(pictures):
        out.paste(im, (GAP + i * (SIZE + GAP), GAP))
    return out


def main():
    if len(sys.argv) < 4:
        print('usage: python3 -I preview.py images/tiles.png OUTFOLDER PICTURE.png ...', file=sys.stderr)
        return 2
    tiles, folder = Tiles(sys.argv[1]), sys.argv[2]
    os.makedirs(folder, exist_ok=True)
    failed = False
    for path in sys.argv[3:]:
        try:
            im, _ = open_png(path)
            if im.size != (SIZE, SIZE):
                raise ArtError(problems(im)[0])
        except ArtError as e:
            print(f'NG: {path}: {e}', file=sys.stderr)
            failed = True
            continue
        for p in problems(im):
            print(f'{path}: {p}')
        name = os.path.splitext(os.path.basename(path))[0]
        art = with_border(im)
        for kind, picture in (('building', art), ('compare', side_by_side(tiles, art)), ('town', town(tiles, art))):
            save(picture, os.path.join(folder, f'{name}-{kind}-1x.png'))
            save(enlarge(picture, 8), os.path.join(folder, f'{name}-{kind}-8x.png'))
        print(f'{name}: 6 pictures in {folder}')
    return 1 if failed else 0


if __name__ == '__main__':
    run(main)
