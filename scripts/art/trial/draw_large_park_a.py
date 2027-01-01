# Old City, a modified version of micropolisJS.
#
# This code is released under the GNU GPL v3, with some additional terms.
# Please see the files LICENSE and COPYING for details.
#
# Draws the first trial picture of the large park: a great round fountain. See docs/art-large-park.md
# usage: python3 -I scripts/art/trial/draw_large_park_a.py OUTFOLDER

import os
import sys

# python3 -I does not look in the folder of the script
sys.path.append(os.path.dirname(os.path.abspath(__file__)))

from draw_bank import Canvas

CX, CY = 23.5, 22.5

TREE = [
    '..GGGG..',
    '.GgGGGG.',
    'GgGgGGGG',
    'GGgGGGGG',
    'GGGGGgGk',
    'GGGGGGGk',
    '.GGGGkk.',
    '..kkk...',
]


def disc(c, x0, y0, radius, colour, solid=False):
    for y in range(48):
        for x in range(48):
            if (x - x0) ** 2 + (y - y0) ** 2 <= radius ** 2:
                c.dot(x, y, colour, solid)


def raised(c, x0, y0, radius, height, left, front, rim):
    """A round wall: the height goes down to the left at 45 degrees, light on the left, dark in front."""
    for v in range(height, 0, -1):
        for y in range(48):
            for x in range(48):
                dx, dy = x - (x0 - v), y - (y0 + v)
                if dx * dx + dy * dy <= radius ** 2:
                    c.dot(x, y, left if dy < -dx * 0.7 else front, True)
    disc(c, x0, y0, radius, rim, True)


def flowers(c, inner, outer):
    """Beds of flowers around the square: small spots of colour on dark green."""
    for y in range(48):
        for x in range(48):
            r = (x - CX) ** 2 + (y - CY) ** 2
            if inner ** 2 < r <= outer ** 2 and c.p[y][x] != 'm':
                inside = (inner + 1) ** 2 < r <= (outer - 1) ** 2 and min(abs(x - CX), abs(y - CY)) > 4
                n = (x * 7 + y * 11 + x * y * 3) % 8
                c.dot(x, y, 'rGryGrGw'[n] if inside else 'G')


# Water thrown up in the middle and falling to both sides, as at the small park but on both sides
JETS = [
    '....www...www....',
    '..ww...w.w...ww..',
    '.w......w......w.',
    '.w....w.w.w....w.',
    'w....w..w..w....w',
    'w...w...w...w...w',
    '.......www.......',
    'w...w..www..w...w',
    '.......www.......',
    'w..w...www...w..w',
    '.w....wwwww....w.',
    '..w.wwlllllww.w..',
    '.....wwwwwww.....',
]


def large_park_a():
    c = Canvas()
    for x, y in ((14, 4), (17, 3), (31, 4), (35, 3), (4, 14), (3, 31), (44, 15), (43, 30), (14, 43), (33, 44),
                 (16, 9), (40, 17), (6, 29), (30, 40), (11, 15), (36, 30),
                 (6, 44), (5, 33), (10, 44), (11, 4), (37, 44), (41, 44), (44, 33), (31, 44)):
        c.dot(x, y, 'G')
    c.rect(21, 0, 26, 47, 'm')
    c.rect(0, 20, 47, 25, 'm')
    disc(c, CX, CY, 14.4, 'm')
    flowers(c, 14.4, 19.5)
    for x, y in ((3, 4), (37, 4), (3, 35), (37, 35)):
        c.stamp(x, y, TREE)
    # the basin and the water
    raised(c, CX + .5, CY - .5, 11.2, 2, 'w', 'd', 'l')
    c.shadow(2)
    disc(c, CX + .5, CY - .5, 9.8, 'b')
    for x, y in ((18, 26), (22, 30), (28, 29), (31, 25), (25, 28)):
        c.dot(x, y, 'B')
    c.stamp(16, 12, JETS)
    return c


if __name__ == '__main__':
    folder = sys.argv[1]
    os.makedirs(folder, exist_ok=True)
    large_park_a().save(os.path.join(folder, 'large-park-opus-a.png'))
