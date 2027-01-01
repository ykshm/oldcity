# Old City, a modified version of micropolisJS.
#
# This code is released under the GNU GPL v3, with some additional terms.
# Please see the files LICENSE and COPYING for details.
#
# Draws the first picture of the school: a long brick building and a running track. See docs/art-school.md
# usage: python3 -I scripts/art/trial/draw_school_a.py OUTFOLDER

import os
import sys

# python3 -I does not look in the folder of the script
sys.path.append(os.path.dirname(os.path.abspath(__file__)))

from draw_bank import SIZE, Block, Canvas

CLOCK = [
    '...wwwww...',
    '.wwwwkwwww.',
    '.wwwwkwwww.',
    'wwwwwkwwwww',
    'wwwwwkwwwww',
    'wwwwwkkkkww',
    'wwwwwwwwwww',
    'wwwwwwwwwww',
    '.wwwwwwwww.',
    '.wwwwwwwww.',
    '...wwwww...',
]


def mark(c, x, y, rows):
    """A mark on the roof with one pixel of shadow to the left and below, as at the police station."""
    for dx, dy, k in ((-1, 0, 'd'), (0, 1, 'd'), (-1, 1, 'd'), (0, 0, None)):
        for j, row in enumerate(rows):
            for i, q in enumerate(row):
                if q != '.':
                    c.dot(x + i + dx, y + j + dy, k or q)


def border(c):
    """One black line, cut by the two paths at the front: the same pixels as at the hospital."""
    last = SIZE - 1
    for i in range(SIZE):
        for x, y in ((i, 0), (last, i), (0, i), (i, last)):
            path = (x == 0 and 38 <= y <= 40) or (y == last and 8 <= x <= 10)
            c.dot(x, y, 'm' if path else 'k')


def oval(c, x0, y0, x1, y1, corner, k):
    """A track: straight sides and cut corners."""
    n = len(corner)
    for x in range(x0 + n, x1 - n + 1):
        c.dot(x, y0, k)
        c.dot(x, y1, k)
    for y in range(y0 + corner[0], y1 - corner[0] + 1):
        c.dot(x0, y, k)
        c.dot(x1, y, k)
    for i in range(n):
        low = corner[i]
        high = corner[i - 1] if i else corner[0] + 1
        for v in range(low, max(low + 1, high)):
            for x in (x0 + i, x1 - i):
                c.dot(x, y0 + v, k)
                c.dot(x, y1 - v, k)


def door(b):
    """The way in, leaning with the wall, just above the path that goes down to the street."""
    for u in range(3, 9):
        b.front(u, 3, 'w')
    for v in range(4, 8):
        for u in range(4, 8):
            b.front(u, v, 'd' if u == 7 else 'k')


def windows(b, depth, width, k, first=2):
    """Two floors, as at the hospital: high windows on the left wall, wide ones on the front."""
    for v in (2, 5):
        for u in range(2, depth):
            if u % 4 in (2, 3):
                b.left(u, v, k)
        for u in range(first, width):
            if (u - first) % 5 < 3:
                b.front(u, v, k)


def grass(c, places):
    for x, y in places:
        c.dot(x, y, 't')


def school_a(rows=CLOCK):
    c = Canvas()
    grass(c, ((3, 4), (7, 3), (3, 8), (4, 44), (6, 42), (3, 30), (4, 34)))
    # the paths, then the playground
    c.rect(8, 27, 10, 47, 'm')
    c.rect(0, 38, 10, 40, 'm')
    c.rect(13, 27, 45, 45, 't')
    oval(c, 15, 30, 43, 43, (4, 2, 1, 1), 'w')
    for y in range(33, 41):
        cut = 1 if y in (33, 40) else 0
        c.rect(18 + cut, y, 40 - cut, y, 'g')
    for x, y in ((22, 35), (35, 38), (29, 36)):
        c.dot(x, y, 'G')

    b = Block(c, 12, 3, 44, 18, 8)
    b.walls('t', 's')
    windows(b, 14, 33, 'w', 11)
    door(b)
    b.roof('m', 'l', 'k', 'k')
    mark(c, 23, 6, rows)
    for x, y in ((16, 8), (17, 8), (17, 14), (38, 7), (39, 13), (40, 13)):
        c.dot(x, y, 'd')
    c.shadow(3, right=46, bottom=46)
    border(c)
    return c


if __name__ == '__main__':
    folder = sys.argv[1]
    os.makedirs(folder, exist_ok=True)
    school_a().save(os.path.join(folder, 'school-a.png'))
