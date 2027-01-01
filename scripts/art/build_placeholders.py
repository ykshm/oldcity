# Old City, a modified version of micropolisJS.
#
# This code is released under the GNU GPL v3, with some additional terms.
# Please see the files LICENSE and COPYING for details.
#
# Draws the pictures that stand in for the buildings of gifts.json until the real ones are there: two letters on a plate, on
# striped ground. Without the border, which install.py draws. See README.md
# usage: python3 -I build_placeholders.py OUT_FOLDER

import os
import sys

# python3 -I does not look in the folder of the script. Last in the list, so that nothing here hides a library
sys.path.append(os.path.dirname(os.path.abspath(__file__)))

from PIL import Image

from artlib import GIFTS, OF_LETTER, SIZE, ArtError, problems, run, save

LETTERS = {
    'mayor-house': 'MH',
    'library': 'LB',
    'zoo': 'ZO',
    'police-hq': 'PH',
    'fire-hq': 'FH',
    'amusement-park': 'AP',
    'expo': 'EX',
    'monument': 'MT',
    'clock-tower': 'CT',
    'bank': 'BK',
    'casino': 'CS',
    'crab-statue': 'CR',
    'large-park': 'LP',
    'windmill': 'WM',
    'station': 'ST',
}

# 5 by 7 dots each
SHAPES = {
    'A': '.###. #...# #...# ##### #...# #...# #...#',
    'B': '####. #...# #...# ####. #...# #...# ####.',
    'C': '.#### #.... #.... #.... #.... #.... .####',
    'E': '##### #.... #.... ####. #.... #.... #####',
    'F': '##### #.... #.... ####. #.... #.... #....',
    'H': '#...# #...# #...# ##### #...# #...# #...#',
    'K': '#...# #..#. #.#.. ##... #.#.. #..#. #...#',
    'L': '#.... #.... #.... #.... #.... #.... #####',
    'M': '#...# ##.## #.#.# #.#.# #...# #...# #...#',
    'O': '.###. #...# #...# #...# #...# #...# .###.',
    'P': '####. #...# #...# ####. #.... #.... #....',
    'R': '####. #...# #...# ####. #.#.. #..#. #...#',
    'S': '.#### #.... #.... .###. ....# ....# ####.',
    'T': '##### ..#.. ..#.. ..#.. ..#.. ..#.. ..#..',
    'W': '#...# #...# #...# #.#.# #.#.# ##.## #...#',
    'X': '#...# #...# .#.#. ..#.. .#.#. #...# #...#',
    'Z': '##### ....# ...#. ..#.. .#... #.... #####',
}

DOT = 3        # Pixels for each dot of a letter
LAWN = 4       # Pixels of lawn around the stripes. Must be wider than the border
STRIPE = 4
PLATE = (5, 11, SIZE - 5, SIZE - 11)


def draw(letters):
    c = OF_LETTER
    im = Image.new('RGB', (SIZE, SIZE), c['g'])
    for y in range(SIZE):
        for x in range(SIZE):
            if min(x, y, SIZE - 1 - x, SIZE - 1 - y) < LAWN:
                if (x * 5 + y * 3) % 11 == 0:
                    im.putpixel((x, y), c['G'])
            else:
                im.putpixel((x, y), c['y'] if (x + y) // STRIPE % 2 else c['d'])
    left, top, right, bottom = PLATE
    for y in range(top, bottom):
        for x in range(left, right):
            im.putpixel((x, y), c['w'])
    width = 2 * 5 * DOT + DOT
    x0, y0 = (SIZE - width) // 2, (SIZE - 7 * DOT) // 2
    for n, letter in enumerate(letters):
        for row, dots in enumerate(SHAPES[letter].split()):
            for column, dot in enumerate(dots):
                if dot == '#':
                    x, y = x0 + (n * 6 + column) * DOT, y0 + row * DOT
                    im.paste(c['k'], (x, y, x + DOT, y + DOT))
    return im


def main():
    if len(sys.argv) != 2:
        print('usage: python3 -I build_placeholders.py OUT_FOLDER', file=sys.stderr)
        return 2
    if set(LETTERS) != set(GIFTS):
        raise ArtError('the buildings here and in gifts.json are not the same')
    os.makedirs(sys.argv[1], exist_ok=True)
    for i, letters in LETTERS.items():
        im = draw(letters)
        found = problems(im.convert('RGBA'))
        if found:
            raise ArtError(f'{i}: ' + '; '.join(found))
        save(im, os.path.join(sys.argv[1], f'{i}.png'))
    print(f'ok: {len(LETTERS)} pictures')
    return 0


if __name__ == '__main__':
    run(main)
