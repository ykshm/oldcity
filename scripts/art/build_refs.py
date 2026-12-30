# Old City, a modified version of micropolisJS.
#
# This code is released under the GNU GPL v3, with some additional terms.
# Please see the files LICENSE and COPYING for details.
#
# Makes the reference pictures of docs/art-brief/reference/ from images/tiles.png. See README.md
# usage: python3 -I build_refs.py images/tiles.png docs/art-brief/reference

import os
import sys

# python3 -I does not look in the folder of the script. Last in the list, so that nothing here hides a library
sys.path.append(os.path.dirname(os.path.abspath(__file__)))

from PIL import Image, ImageDraw, ImageFont

from artlib import (COLOURS, GROUND, NEIGHBOURS, OF_LETTER, PALETTE, ROAD, SIZE, Tiles, enlarge, problems, run, save,
                    to_text, town, with_border)

STYLE_ONLY = [('stadium', 779, 4), ('nuclear-plant', 811, 4), ('coal-plant', 745, 4), ('port', 693, 4),
              ('airport', 709, 6)]
# How wide the border of each of the three is
BORDER = {'police-station': 2, 'fire-station': 2, 'hospital': 1}


def both(im, folder, name):
    save(im, os.path.join(folder, name + '-1x.png'))
    save(enlarge(im, 8), os.path.join(folder, name + '-8x.png'))


def without_border(im, width):
    """The building as it would be delivered: lawn where the border was, paths up to the edge."""
    out = im.copy()
    for y in range(SIZE):
        for x in range(SIZE):
            if min(x, y, SIZE - 1 - x, SIZE - 1 - y) < width and im.getpixel((x, y)) not in GROUND | ROAD:
                out.putpixel((x, y), OF_LETTER['g'])
    return out


def palette_picture():
    out = Image.new('RGB', (620, 14 * 36 + 8), 'white')
    draw = ImageDraw.Draw(out)
    draw.fontmode = '1'
    font = ImageFont.load_default(18)
    for i, ((letter, value, use), colour) in enumerate(zip(COLOURS, PALETTE)):
        y = 4 + i * 36
        draw.rectangle((4, y, 72, y + 33), fill=colour, outline='black')
        draw.text((86, y + 5), f'{letter}   #{value}   {use}', fill='black', font=font)
    return out


def main():
    if len(sys.argv) != 3:
        print('usage: python3 -I build_refs.py images/tiles.png OUTFOLDER', file=sys.stderr)
        return 2
    tiles, folder = Tiles(sys.argv[1]), sys.argv[2]
    style, delivery = os.path.join(folder, 'style-only'), os.path.join(folder, 'delivery-form')
    for f in (folder, style, delivery):
        os.makedirs(f, exist_ok=True)
    for name, first in NEIGHBOURS:
        im = tiles.building(first, 3)
        both(im, folder, name)
        plain = without_border(im, BORDER[name])
        found = problems(plain.convert('RGBA'))
        if found:
            print(f'{name}: {found}')
        both(plain, delivery, name)
        with open(os.path.join(delivery, name + '.txt'), 'w', encoding='ascii', newline='\n') as f:
            f.write(to_text(plain))
        if name == 'hospital':
            # What is delivered, and what this side makes of it
            pair = Image.new('RGB', (SIZE * 2 + 8, SIZE), 'white')
            pair.paste(plain, (0, 0))
            pair.paste(with_border(plain), (SIZE + 8, 0))
            save(enlarge(pair, 8), os.path.join(folder, 'border-example-8x.png'))
    for name, first, columns in STYLE_ONLY:
        both(tiles.building(first, columns), style, f'{name}-{columns}x{columns}')
    both(town(tiles), folder, 'town-sample')
    save(palette_picture(), os.path.join(folder, 'palette.png'))
    with open(os.path.join(folder, 'palette.txt'), 'w', encoding='ascii', newline='\n') as f:
        f.writelines(f'{letter} #{value} {use}\n' for letter, value, use in COLOURS)


if __name__ == '__main__':
    run(main)
