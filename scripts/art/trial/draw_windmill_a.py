# Old City, a modified version of micropolisJS.
#
# This code is released under the GNU GPL v3, with some additional terms.
# Please see the files LICENSE and COPYING for details.
#
# Draws the first trial picture of the windmill: a brick tower in a field of rows of flowers. See docs/art-windmill.md
# usage: python3 -I scripts/art/trial/draw_windmill_a.py OUTFOLDER

import os
import sys

# python3 -I does not look in the folder of the script
sys.path.append(os.path.dirname(os.path.abspath(__file__)))

from draw_bank import Canvas

CX, CY = 28, 18


def sails(c, cx, cy, inner, outer, width, lean):
    """Four sails seen from the front, a little turned: one step to the side for every `lean` pixels. The cloth is on
    one side of the spar only, so that they do not look like a plus sign."""
    def put(along, side, k):
        x, y = side + along // lean, -along
        for _ in range(4):
            c.dot(cx + x, cy + y, k)
            x, y = -y, x
    for along in range(outer + 1):
        put(along, 0, 'k')
        if along >= inner:
            for side in range(1, width + 1):
                put(along, side, 'l' if (along - inner) % 3 == 2 else 'w')


def tower(c, cx, top, bottom, half0, half1, light, dark):
    """A tower that gets wider to the ground. One third of it is the lit side."""
    for y in range(top, bottom + 1):
        half = half0 + (half1 - half0) * (y - top) // (bottom - top)
        edge = cx - half0 // 3 - (half1 - half0) * (y - top) // (bottom - top) // 3
        for x in range(cx - half, cx + half + 1):
            c.dot(x, y, light if x < edge else dark, True)


def cap(c, cx, y, rows):
    for j, row in enumerate(rows):
        for i, k in enumerate(row):
            if k != '.':
                c.dot(cx - len(row) // 2 + i, y + j, k, True)


def bed(c, x0, y0, x1, rows):
    """Rows of flowers: tufts of 2x2 dots, and a line of leaves."""
    for n, colour in enumerate(rows):
        for x in range(x0, x1 + 1):
            c.dot(x, y0 + 3 * n, 'G' if (x + n) % 3 == 0 else colour)
            c.dot(x, y0 + 3 * n + 1, 'G' if (x + n) % 3 == 0 else colour)
            c.dot(x, y0 + 3 * n + 2, 'G')


def tree(c, x, y):
    c.stamp(x, y, ['..GGG..', '.GgGGG.', 'GGGGgGG', 'GgGGGGG', 'GGGgGGG', '.GGGGG.', '..GGG..'])


def windmill_a(walls='ts', top='d'):
    c = Canvas()
    for x, y in ((5, 4), (11, 3), (3, 9), (15, 6), (13, 11), (19, 3), (43, 6), (41, 3), (4, 17), (44, 30), (3, 22), (7, 27), (12, 29), (43, 17), (42, 27), (22, 4), (5, 30), (40, 30)):
        c.dot(x, y, 'G')
    tree(c, 4, 9)
    c.stamp(10, 22, ['.GGG.', 'GgGGG', 'GGGgG', '.GGG.'])
    c.stamp(39, 9, ['.GGG.', 'GgGGG', 'GGGgG', '.GGG.'])
    bed(c, 3, 33, 44, 'ryry')
    tower(c, CX, CY - 5, 39, 5, 9, *walls)
    c.rect(CX, 35, CX + 2, 39, 'k')
    for x, y in ((CX + 3, 29), (CX + 1, 24)):
        c.rect(x, y, x, y + 1, 'k')
    cap(c, CX, CY - 9, [q.replace('r', top) for q in (
        '....rrrrr....', '..rrrrrrrrr..', '.rrrrrrrrrrr.', 'rrrrrrrrrrrrr', 'rrrrrrrrrrrrr')])
    c.shadow(6)
    sails(c, CX, CY, 4, 15, 4, 4)
    c.rect(CX - 1, CY - 1, CX + 1, CY + 1, 'y')
    c.rect(CX - 1, 40, CX + 3, 47, 'm')
    c.rect(CX - 1, 40, CX + 3, 41, 'd')
    return c


if __name__ == '__main__':
    folder = sys.argv[1]
    os.makedirs(folder, exist_ok=True)
    windmill_a().save(os.path.join(folder, 'windmill-opus-a.png'))
