# Old City, a modified version of micropolisJS.
#
# This code is released under the GNU GPL v3, with some additional terms.
# Please see the files LICENSE and COPYING for details.
#
# Draws the first trial picture of the casino: two playing cards on the roof. See docs/art-trial-casino.md
# usage: python3 -I scripts/art/trial/draw_casino_a.py OUTFOLDER

import os
import sys

# python3 -I does not look in the folder of the script
sys.path.append(os.path.dirname(os.path.abspath(__file__)))

from draw_bank import Block, Canvas

HEART = [
    '.rr...rr.',
    'rrrr.rrrr',
    'rrrrrrrrr',
    'rrrrrrrrr',
    '.rrrrrrr.',
    '..rrrrr..',
    '...rrr...',
    '....r....',
]

SPADE = [
    '....k....',
    '...kkk...',
    '..kkkkk..',
    '.kkkkkkk.',
    'kkkkkkkkk',
    'kkkkkkkkk',
    '.kk.k.kk.',
    '....k....',
    '...kkk...',
]


def lights(c, x0, y0, x1, y1, pattern='ykok'):
    """Small lamps along the edge of a board, clockwise from the top left."""
    edge = ([(x, y0) for x in range(x0, x1)] + [(x1, y) for y in range(y0, y1)]
            + [(x, y1) for x in range(x1, x0, -1)] + [(x0, y) for y in range(y1, y0, -1)])
    for n, (x, y) in enumerate(edge):
        c.dot(x, y, pattern[n % len(pattern)], True)


def card(c, x, y, width, height, mark, dx, dy):
    for ox, oy, k in ((-1, 1, 'd'), (0, 0, 'w')):
        for j in range(height):
            for i in range(width):
                if (i in (0, width - 1)) + (j in (0, height - 1)) < 2:
                    c.dot(x + i + ox, y + j + oy, k)
    c.stamp(x + dx, y + dy, mark)


def cars(c, places):
    for x, y, k in places:
        c.rect(x, y, x + 1, y + 2, k)


def porch(c, x0, y0, x1, y1, height):
    """The roof over the way in: a red board with lamps, and the doors under it."""
    a = Block(c, x0, y0, x1, y1, height)
    a.walls('r', 'd')
    for u in range(1, x1 - x0 + 2):
        a.front(u, 0, 'k')
        if 2 < u < x1 - x0:
            for v in range(1, height):
                a.front(u, v, 'k' if u % 5 == 2 else 's')
    a.roof('r', 'k', 'r', 'r')
    lights(c, x0, y0, x1, y1)


def tree(c, x, y):
    c.stamp(x, y, ['.GGG.', 'GgyGG', 'GGGgG', '.GGG.'])


def casino_a():
    c = Canvas()
    for x, y in ((5, 4), (9, 6), (3, 9), (6, 11), (11, 3), (4, 7), (44, 36), (5, 37), (3, 35)):
        c.dot(x, y, 'G')
    X0, Y0, X1, Y1, H = 14, 3, 42, 21, 11
    b = Block(c, X0, Y0, X1, Y1, H)
    b.walls('r', 'B')
    for v in range(2, H - 1, 3):
        for u in range(1, Y1 - Y0 + 1, 3):
            b.left(u, v, 'y')
    for v in range(2, H - 1, 2):
        for u in range(2, X1 - X0 + 1, 3):
            b.front(u, v, 'k')
    b.roof('m', 'k', 'k', 'k')
    lights(c, X0, Y0, X1, Y1)
    card(c, 17, 5, 11, 15, HEART, 1, 4)
    card(c, 30, 5, 11, 15, SPADE, 1, 3)
    # the way in
    c.rect(9, 36, 30, 41, 'm')
    c.rect(13, 42, 19, 47, 'm')
    c.rect(31, 37, 47, 41, 'm')
    porch(c, 15, 28, 30, 33, 5)
    c.shadow(4, right=45)
    cars(c, ((33, 38, 'r'), (36, 38, 'w'), (42, 38, 'b')))
    for x in (24, 31, 38):
        tree(c, x, 42)
    return c


if __name__ == '__main__':
    folder = sys.argv[1]
    os.makedirs(folder, exist_ok=True)
    casino_a().save(os.path.join(folder, 'casino-opus-a.png'))
