# Old City, a modified version of micropolisJS.
#
# This code is released under the GNU GPL v3, with some additional terms.
# Please see the files LICENSE and COPYING for details.
#
# Draws the second trial picture of the casino: three sevens in a row on the roof. See docs/art-trial-casino.md
# usage: python3 -I scripts/art/trial/draw_casino_b.py OUTFOLDER

import os
import sys

# python3 -I does not look in the folder of the script
sys.path.append(os.path.dirname(os.path.abspath(__file__)))

from draw_bank import Block, Canvas
from draw_casino_a import cars, lights, porch, tree

SEVEN = [
    'rrrrrr',
    'rrrrrr',
    '....rr',
    '...rr.',
    '...rr.',
    '..rr..',
    '..rr..',
    '..rr..',
    '..rr..',
]


def casino_b():
    c = Canvas()
    for x, y in ((5, 4), (9, 6), (3, 9), (6, 11), (11, 3), (4, 7), (14, 5), (7, 8), (3, 13), (4, 44), (10, 45), (42, 44), (34, 45)):
        c.dot(x, y, 'G')
    # the hotel behind
    t = Block(c, 20, 3, 43, 8, 12)
    t.walls('r', 'r')
    for v in range(1, 12, 2):
        for u in range(2, 24, 3):
            t.front(u, v, 'k')
    for v in range(1, 8, 2):
        t.left(2, v, 'y')
    t.roof('d', 'r', 'k', 'k')
    # the hall with the sign
    X0, Y0, X1, Y1, H = 12, 14, 41, 30, 8
    b = Block(c, X0, Y0, X1, Y1, H)
    b.walls('b', 'B')
    for v in range(2, H - 1, 2):
        for u in range(1, Y1 - Y0 + 1, 2):
            b.left(u, v, 'B')
    b.roof('k', 'k', 'k', 'k')
    lights(c, X0, Y0, X1, Y1)
    for n in range(3):
        c.rect(14 + 9 * n, 16, 21 + 9 * n, 28, 'w')
        c.stamp(15 + 9 * n, 18, SEVEN)
    for u in range(2, X1 - X0 + 1, 3):
        b.front(u, 2, 'k')
        b.front(u, 4, 'k')
    c.rect(9, 40, 47, 43, 'm')
    c.rect(13, 44, 19, 47, 'm')
    porch(c, 17, 34, 31, 38, 4)
    c.shadow(4, right=45)
    cars(c, ((35, 40, 'w'), (38, 40, 'b'), (43, 40, 'r')))
    return c


if __name__ == '__main__':
    folder = sys.argv[1]
    os.makedirs(folder, exist_ok=True)
    casino_b().save(os.path.join(folder, 'casino-opus-b.png'))
