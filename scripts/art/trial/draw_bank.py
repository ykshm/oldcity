# Old City, a modified version of micropolisJS.
#
# This code is released under the GNU GPL v3, with some additional terms.
# Please see the files LICENSE and COPYING for details.
#
# Draws the trial pictures of the bank (48x48, 14 colours). See docs/art-trial-bank.md
# usage: python3 -I scripts/art/trial/draw_bank.py OUTFOLDER

import os
import sys

from PIL import Image

COLOURS = {
    'k': '000000', 'd': '3f3f3f', 'm': '7f7f7f', 'l': 'bfbfbf', 'w': 'ffffff', 't': 'cc7f66', 's': '997f4c',
    'g': '00e600', 'G': '007f00', 'b': '6666e6', 'B': '0000e6', 'y': 'ffff00', 'o': 'ff7f00', 'r': 'ff0000',
}
SIZE = 48


class Canvas:
    def __init__(self):
        self.p = [['g'] * SIZE for _ in range(SIZE)]
        self.solid = set()  # what a building covers. It casts the shadow

    def dot(self, x, y, c, solid=False):
        if 0 <= x < SIZE and 0 <= y < SIZE:
            self.p[y][x] = c
            if solid:
                self.solid.add((x, y))

    def rect(self, x0, y0, x1, y1, c, solid=False):
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                self.dot(x, y, c, solid)

    def stamp(self, x, y, rows):
        for j, row in enumerate(rows):
            for i, c in enumerate(row):
                if c != '.':
                    self.dot(x + i, y + j, c)

    def shadow(self, length, right=SIZE - 3, bottom=SIZE - 3):
        """Down and to the right: one dark tone for each kind of ground."""
        for x, y in list(self.solid):
            for n in range(1, length + 1):
                q = (x + n, y + n)
                if q not in self.solid and q[0] <= right and q[1] <= bottom:
                    self.p[q[1]][q[0]] = {'g': 'G', 'm': 'd', 'l': 'm', 't': 's'}.get(self.p[q[1]][q[0]],
                                                                                 self.p[q[1]][q[0]])

    def save(self, path):
        im = Image.new('RGB', (SIZE, SIZE))
        for y, row in enumerate(self.p):
            for x, c in enumerate(row):
                im.putpixel((x, y), tuple(int(COLOURS[c][i:i + 2], 16) for i in (0, 2, 4)))
        im.save(path)


class Block:
    """A box seen as the old buildings are: the roof as it is, the height drawn down to the left at 45 degrees."""

    def __init__(self, canvas, x0, y0, x1, y1, height):
        self.c, self.x0, self.y0, self.x1, self.y1, self.h = canvas, x0, y0, x1, y1, height

    def left(self, u, v, c):   # u from the back to the front, v from the roof down
        self.c.dot(self.x0 - 1 - v, self.y0 + 1 + u + v, c, True)

    def front(self, u, v, c):  # u from the left to the right, v from the roof down
        self.c.dot(self.x0 - 1 - v + u, self.y1 + 1 + v, c, True)

    def walls(self, left, front):
        for v in range(self.h):
            for u in range(self.y1 - self.y0 + 1):
                self.left(u, v, left)
            for u in range(1, self.x1 - self.x0 + 2):
                self.front(u, v, front)

    def roof(self, fill, edge, top, right):
        self.c.rect(self.x0, self.y0, self.x1, self.y1, edge, True)
        self.c.rect(self.x0 + 1, self.y0 + 1, self.x1 - 1, self.y1 - 1, fill, True)
        self.c.rect(self.x0 + 1, self.y0 + 1, self.x1 - 1, self.y0 + 1, top, True)
        self.c.rect(self.x1 - 1, self.y0 + 1, self.x1 - 1, self.y1 - 1, right, True)


# Gold bars as boxes, seen the way the buildings are: light top, lighter left end, darker front
BAR = [
    '...yyyyyyy',
    '..wyyyyyyy',
    '.wwyyyyyyy',
    'wwooooooo.',
    'wooooooo..',
    'ooooooo...',
]

DOOR = [
    '..mmmmm..',
    '.mlllllm.',
    'mlllklllm',
    'mlllklllm',
    'mlkkykklm',
    'mlllklllm',
    'mlllklllm',
    '.mlllllm.',
    '..mmmmm..',
]


def bars(c, x, y):
    for dx, dy in ((0, 7), (9, 7), (6, 1)):
        for j, row in enumerate(BAR):
            for i, k in enumerate(row):
                if k != '.':
                    c.dot(x + dx + i - 1, y + dy + j + 1, 'k')
        c.stamp(x + dx, y + dy, BAR)


def bank_a():
    c = Canvas()
    for x, y in ((5, 4), (9, 7), (3, 11), (6, 15), (11, 3), (4, 40), (29, 44), (43, 38), (11, 45),
                 (4, 7), (12, 9), (8, 12), (20, 2), (33, 3), (39, 2), (43, 5), (3, 42), (28, 42), (41, 37)):
        c.dot(x, y, 'G')
    # the way in, with a square in front of the door and flowers on both sides
    c.rect(8, 36, 27, 41, 'm')
    c.rect(9, 42, 26, 42, 'm')
    c.rect(14, 43, 20, 47, 'm')
    for x0 in (5, 22):
        c.rect(x0, 43, x0 + 5, 45, 'G')
        for x in range(x0, x0 + 6, 2):
            c.dot(x + 1, 44, 'y')
            c.dot(x, 43, 'y')
    # the car park
    c.rect(32, 39, 43, 44, 'm')
    c.rect(44, 40, 47, 43, 'm')
    for x, k in ((33, 'r'), (36, 'B'), (42, 'w')):
        c.rect(x, 42, x + 1, 44, k)

    b = Block(c, 16, 4, 42, 22, 13)
    b.walls('w', 'd')
    for u in (2, 6, 10, 14):
        for v in range(3, 10):
            b.left(u, v, 'm')
    for v in range(13):
        for u in range(1, 28):
            if v < 2 or v == 12:
                b.front(u, v, 'l' if v else 'm')
            elif u in (1, 5, 21, 25):
                b.front(u, v, 'w')
            elif u in (4, 24):
                b.front(u, v, 'k')
            elif u in (2, 3, 6, 7, 22, 23, 26, 27):
                b.front(u, v, 'l')
    c.stamp(19, 25, DOOR)
    b.roof('d', 'm', 'k', 'k')
    bars(c, 21, 7)
    for x, y in ((18, 7), (18, 10), (39, 19)):
        c.dot(x, y, 'l')
        c.dot(x + 1, y, 'k')
    c.shadow(4, right=44)
    return c


if __name__ == '__main__':
    folder = sys.argv[1]
    os.makedirs(folder, exist_ok=True)
    for letter, draw in (('a', bank_a),):
        draw().save(os.path.join(folder, f'bank-opus-{letter}.png'))
