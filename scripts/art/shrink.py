# Old City, a modified version of micropolisJS.
#
# This code is released under the GNU GPL v3, with some additional terms.
# Please see the files LICENSE and COPYING for details.
#
# Turns a large picture of a 48x48 grid back into 48x48 pixels of the 14 colours. See README.md
# usage: python3 -I shrink.py IN.png OUT.png [--no-search]

import os
import sys

# python3 -I does not look in the folder of the script. Last in the list, so that nothing here hides a library
sys.path.append(os.path.dirname(os.path.abspath(__file__)))
from collections import Counter

from PIL import Image

from artlib import ArtError, PALETTE, SIZE, is_opaque, open_png, problems, run, save

MAX_WORK = 2048  # Larger pictures are thinned out first


def nearest_indexes(im):
    """One byte per pixel: the number of the nearest of the 14 colours."""
    data, known, out = im.tobytes(), {}, bytearray(im.width * im.height)
    for i in range(len(out)):
        c = data[i * 3:i * 3 + 3]
        n = known.get(c)
        if n is None:
            n = known[c] = min(range(len(PALETTE)),
                               key=lambda k: sum((a - b) ** 2 for a, b in zip(PALETTE[k], c)))
        out[i] = n
    return bytes(out)


def changes(indexes, side):
    """For each column and each row: how many pixels differ from the one before."""
    across, down = [0] * side, [0] * side
    rows = [indexes[y * side:(y + 1) * side] for y in range(side)]
    for y, row in enumerate(rows):
        for x in range(1, side):
            if row[x] != row[x - 1]:
                across[x] += 1
        if y:
            down[y] = sum(a != b for a, b in zip(row, rows[y - 1]))
    return across, down


def find_grid(profile, side):
    """The start and the size of the cells that keep the changes of colour out of the middle of the cells."""
    total = [0]
    for v in profile:
        total.append(total[-1] + v)
    usual = side / SIZE
    best = None
    for step in range(-12, 13):
        size = usual * (1 + step / 200)
        for shift in range(-10, 11):
            start = (side - size * SIZE) / 2 + size * shift / 20
            inside = covered = 0
            for i in range(SIZE):
                a = min(max(round(start + (i + .25) * size), 0), side)
                b = min(max(round(start + (i + .75) * size), a), side)
                # A change belongs to the line before its pixel, so the first pixel does not count
                if b > a + 1:
                    inside += total[b] - total[a + 1]
                    covered += b - a - 1
            score = inside / covered if covered else 0
            # Among equal ones, the one nearest to the plain division
            key = (round(score, 6), abs(step) + abs(shift))
            if best is None or key < best[0]:
                best = (key, start, size)
    return best[1], best[2]


def shrink(im, search=True):
    """Returns (picture, how uniform the cells were: 0 to 1, grid across, grid down)."""
    if im.width != im.height:
        raise ArtError(f'the picture is {im.width}x{im.height}; it must be square')
    if im.width < SIZE:
        raise ArtError(f'the picture is smaller than {SIZE}x{SIZE}')
    if not is_opaque(im):
        raise ArtError('there are transparent pixels')
    im = im.convert('RGB')
    if im.width > MAX_WORK:
        im = im.resize((MAX_WORK, MAX_WORK), Image.NEAREST)
    side = im.width
    indexes = nearest_indexes(im)
    grids = [(0, side / SIZE)] * 2
    if search and side >= SIZE * 4:
        grids = [find_grid(p, side) for p in changes(indexes, side)]

    def middles(grid):
        start, size = grid
        for i in range(SIZE):
            a = min(max(int(start + (i + .25) * size), 0), side - 1)
            yield a, min(max(int(start + (i + .75) * size), a + 1), side)
    columns, out, agree = list(middles(grids[0])), [], 0
    for top, bottom in middles(grids[1]):
        for left, right in columns:
            cell = b''.join(indexes[y * side + left:y * side + right] for y in range(top, bottom))
            colour, votes = Counter(cell).most_common(1)[0]
            out.append(PALETTE[colour])
            agree += votes / len(cell)
    result = Image.new('RGB', (SIZE, SIZE))
    result.putdata(out)
    return result, agree / SIZE ** 2, grids[0], grids[1]


def main():
    args = [a for a in sys.argv[1:] if a != '--no-search']
    if len(args) != 2:
        print('usage: python3 -I shrink.py IN.png OUT.png [--no-search]', file=sys.stderr)
        return 2
    im, _ = open_png(args[0])
    result, agree, across, down = shrink(im, len(args) == len(sys.argv) - 1)
    save(result, args[1])
    print(f'grid: x from {across[0]:.1f} by {across[1]:.2f}, y from {down[0]:.1f} by {down[1]:.2f}; '
          f'uniform cells: {agree:.1%}')
    if agree < .97:
        print(f'WARNING: the cells are not uniform. The picture was probably not drawn on a {SIZE}x{SIZE} grid. '
              'Look at the result enlarged, and redraw or use from_text.py if details are lost')
    for p in problems(result.convert('RGBA')):
        print(f'to fix before check.py passes: {p}')


if __name__ == '__main__':
    run(main)
