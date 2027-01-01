# Old City, a modified version of micropolisJS.
#
# This code is released under the GNU GPL v3, with some additional terms.
# Please see the files LICENSE and COPYING for details.
#
# Draws the second trial picture of the windmill: a mill that stands upright at the water. See docs/art-windmill.md
# usage: python3 -I scripts/art/trial/draw_windmill_b.py OUTFOLDER

import os
import sys

# python3 -I does not look in the folder of the script
sys.path.append(os.path.dirname(os.path.abspath(__file__)))

from draw_bank import Canvas
from draw_windmill_a import bed, cap, tower, tree

CX, CY = 24, 19


def sails(c, cx, cy, inner, outer, width):
    """Four sails seen from the front, along the diagonals. The cloth is on one side of the spar only."""
    def put(x, y, k):
        for _ in range(4):
            c.dot(cx + x, cy + y, k)
            x, y = -y, x
    for n in range(outer, -1, -1):
        for side in range(width, 0, -1):
            if n >= inner:
                k = 'l' if (n - inner) % 3 == 2 else 'w'
                # a diagonal needs two dots for each step
                put(n + (side + 1) // 2, -n + side // 2, k)
        put(n, -n, 'k')


def windmill_b():
    c = Canvas()
    for x, y in ((5, 4), (20, 3), (3, 9), (9, 23), (27, 4), (43, 6), (41, 3), (4, 17), (43, 27), (40, 13), (13, 6), (5, 28), (11, 29), (38, 29), (3, 24), (5, 45), (38, 45)):
        c.dot(x, y, 'G')
    # the water in front
    c.rect(3, 39, 44, 43, 'b')
    c.rect(6, 38, 15, 38, 'b')
    c.rect(34, 38, 42, 38, 'b')
    c.rect(8, 44, 18, 44, 'b')
    for x, y in ((5, 40), (12, 42), (33, 40), (40, 42), (37, 39), (9, 39)):
        c.dot(x, y, 'B')
        c.dot(x + 1, y, 'B')
    c.rect(22, 36, 26, 47, 'm')
    bed(c, 3, 32, 12, 'ry')
    bed(c, 36, 32, 44, 'yr')
    tree(c, 4, 12)
    c.stamp(39, 19, ['.GGG.', 'GgGGG', 'GGGgG', '.GGG.'])
    tower(c, CX, CY - 5, 36, 5, 9, 'b', 'B')
    for x in range(CX - 9, CX + 10):
        for y in (35, 36):
            c.dot(x, y, 'w' if x < CX - 4 else 'l', True)
    for x, y in ((CX - 5, 28), (CX + 2, 27)):
        c.rect(x, y, x, y + 1, 'k')
    c.rect(CX - 1, 33, CX + 1, 36, 'k')
    cap(c, CX, CY - 9, ['....rrrrr....', '..rrrrrrrrr..', '.rrrrrrrrrrr.', '.rrrrrrrrrrr.', '.rrrrrrrrrrr.'])
    c.shadow(6)
    c.rect(21, 38, 21, 44, 'w')
    c.rect(27, 38, 27, 44, 'w')
    sails(c, CX, CY, 3, 13, 5)
    c.rect(CX - 1, CY - 1, CX + 1, CY + 1, 'y')
    return c


if __name__ == '__main__':
    folder = sys.argv[1]
    os.makedirs(folder, exist_ok=True)
    windmill_b().save(os.path.join(folder, 'windmill-opus-b.png'))
