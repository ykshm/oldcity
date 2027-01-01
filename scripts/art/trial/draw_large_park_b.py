# Old City, a modified version of micropolisJS.
#
# This code is released under the GNU GPL v3, with some additional terms.
# Please see the files LICENSE and COPYING for details.
#
# Draws the second trial picture of the large park: a pond with a bridge. See docs/art-large-park.md
# usage: python3 -I scripts/art/trial/draw_large_park_b.py OUTFOLDER

import os
import sys

# python3 -I does not look in the folder of the script
sys.path.append(os.path.dirname(os.path.abspath(__file__)))

from draw_bank import Canvas

TREE = [
    '.GGGG..',
    'GgGGGG.',
    'GGgGGGG',
    'GgGGGGk',
    'GGGGGGk',
    '.GGGkk.',
    '..kk...',
]

# Ovals that make the water: the middle and half of the width and of the height
WATER = ((11, 15, 8, 9), (15, 24, 11.4, 9.4), (30, 15.5, 13.4, 12), (35, 22.4, 9.4, 11), (25, 26, 14, 7.4))
ISLAND = ((28, 15, 8.5, 7.5), (25, 19, 8.5, 6.6))


def inside(parts, x, y):
    return any(((x - a) / w) ** 2 + ((y - b) / h) ** 2 <= 1 for a, b, w, h in parts)


def ovals(c, parts, colour, shore):
    for y in range(48):
        for x in range(48):
            if inside(parts, x, y):
                c.dot(x, y, colour)
            elif any(inside(parts, x + i, y + j) for i, j in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                c.dot(x, y, shore)


def bridge(c, x0, x1, y0, y1):
    """Planks from the back to the front, with a white rail on both sides."""
    for y in range(y0, y1 + 1):
        for x in (x1 + 1, x1 + 2):
            if c.p[y + 2][x] == 'b':
                c.dot(x, y + 2, 'B')
    for y in range(y0, y1 + 1):
        c.rect(x0, y, x1, y, 's' if y % 3 == 0 else 't')
        c.dot(x0, y, 'w')
        c.dot(x1, y, 'w')


ROOF = [
    '...ooooo...',
    '..orrrrrr..',
    '.orrrrrrrr.',
    'orrrrrrrrrr',
    'orrrrrrrrrr',
    'orrrryyrrrr',
    'orrrryyrrrr',
    'orrrrrrrrrr',
    '.rrrrrrrrr.',
    '..rrrrrrr..',
    '...rrrrr...',
]


def pavilion(c, x, y):
    """A round house for music: the wall goes down to the left at 45 degrees, light on the left, dark in front."""
    for v in (4, 3, 2, 1):
        for j, row in enumerate(ROOF):
            for i, k in enumerate(row):
                if k != '.':
                    c.dot(x + i - v, y + j + v, 'w' if j < i + 4 else 'm', True)
    for i in range(1, 11, 3):  # the openings lean as the wall does
        lowest = max(j for j, row in enumerate(ROOF) if row[i] != '.')
        for v in (2, 3):
            c.dot(x + i - v, y + lowest + v, 'k')
    for j, row in enumerate(ROOF):
        for i, k in enumerate(row):
            if k != '.':
                c.dot(x + i, y + j, k, True)


def boat(c, x, y, colour):
    c.stamp(x, y, ['.wwwww.', 'wss' + colour + 'ssw', '.wwwww.'])


def large_park_b():
    c = Canvas()
    for x, y in ((4, 42), (8, 44), (15, 42), (31, 43), (43, 37), (40, 44), (3, 33), (44, 4), (4, 4),
                 (7, 4), (20, 4), (17, 6), (24, 3), (11, 43), (34, 44), (36, 36), (18, 36), (16, 3),
                 (18, 18), (43, 6), (40, 35), (6, 35), (9, 3), (29, 44), (22, 3), (11, 36), (18, 40)):
        c.dot(x, y, 'G')
    ovals(c, WATER, 'b', 's')
    for x, y in ((6, 12), (10, 9), (13, 13), (8, 17), (12, 21), (17, 7), (35, 8), (39, 17), (36, 22), (41, 20),
                 (31, 27), (39, 12), (17, 26), (9, 23), (14, 30), (33, 31), (28, 24), (24, 6)):
        if c.p[y][x] == 'b':
            c.dot(x, y, 'B')
    ovals(c, ISLAND, 'g', 's')
    c.rect(21, 34, 26, 47, 'm')
    bridge(c, 20, 27, 24, 35)
    pavilion(c, 25, 7)
    c.shadow(3)
    boat(c, 8, 21, 'r')
    boat(c, 32, 28, 'y')
    for x in (4, 12, 29, 37):
        c.stamp(x, 37, TREE)
    return c


if __name__ == '__main__':
    folder = sys.argv[1]
    os.makedirs(folder, exist_ok=True)
    large_park_b().save(os.path.join(folder, 'large-park-opus-b.png'))
