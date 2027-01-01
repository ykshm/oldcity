# Old City, a modified version of micropolisJS.
#
# This code is released under the GNU GPL v3, with some additional terms.
# Please see the files LICENSE and COPYING for details.
#
# Draws the second trial picture of the bank: a dollar sign on the roof. See docs/art-trial-bank.md
# usage: python3 -I scripts/art/trial/draw_bank_b.py OUTFOLDER [truck|garden]
# Without a second word it writes the chosen picture, bank-opus-b.png

import os
import sys

# python3 -I does not look in the folder of the script
sys.path.append(os.path.dirname(os.path.abspath(__file__)))

from draw_bank import Block, Canvas

# Strokes of 2 pixels and cut corners, as in the letters of the police and fire stations
DOLLAR = [
    '....yy....',
    '....yy....',
    '..yyyyyy..',
    '.yyyyyyyy.',
    'yyy....yyy',
    'yy......yy',
    'yyy.......',
    '.yyyyyyy..',
    '..yyyyyyy.',
    '.......yyy',
    'yy......yy',
    'yyy....yyy',
    '.yyyyyyyy.',
    '..yyyyyy..',
    '....yy....',
    '....yy....',
]

# A box for the money and a cab, seen as the buildings are
TRUCK = [
    '.llllllbbb',
    'wllllllbbb',
    'wllllllkkB',
    'wGGGGGGBBB',
    'GGGGGGGBBB',
    'dkkdddkkd.',
]


def sign(c, x, y, rows, colour, shade):
    """A shadow of one pixel to the left and below, as at the police station."""
    for dx, dy, k in ((-1, 0, shade), (0, 1, shade), (-1, 1, shade), (0, 0, colour)):
        for j, row in enumerate(rows):
            for i, r in enumerate(row):
                if r != '.':
                    c.dot(x + i + dx, y + j + dy, k)


def bed(c, x0, y0, x1, y1):
    """A low hedge with a few flowers, not in straight rows."""
    c.rect(x0, y0, x1, y1, 'G')
    for n, x in enumerate(range(x0 + 1, x1, 2)):
        c.dot(x, y0 + 1 + n * 2 % (y1 - y0), 'yw'[n % 3 == 1])


def bank_b(yard):
    c = Canvas()
    for x, y in ((5, 4), (9, 6), (3, 9), (6, 11), (11, 3), (4, 7), (39, 38), (44, 37), (28, 45)):
        c.dot(x, y, 'G')
    X0, Y0, X1, Y1, H = 15, 2, 43, 21, 12
    b = Block(c, X0, Y0, X1, Y1, H)
    b.walls('w', 'd')
    for u in range(Y1 - Y0 + 1):
        b.left(u, 1, 'l')
        b.left(u, H - 1, 'l')
    for first in (3, 9, 15):
        for u in range(first, first + 3):
            for v in range(4, 8):
                b.left(u, v, 'd')
    for u in range(1, X1 - X0 + 2):
        b.front(u, 0, 'l')
        b.front(u, 1, 'm')
        b.front(u, H - 1, 'l')
    for first in (2, 8, 20, 26):
        for v in range(2, H - 1):
            for n, k in enumerate('lll' if first == 2 else 'wll'):
                b.front(first + n, v, k)
        for v in (2, H - 2):
            for n in range(-1, 4):
                b.front(first + n, v, 'l')
    for v in range(3, H - 2):  # the corners are wider, without a dark line outside
        b.front(1, v, 'l')
        b.front(X1 - X0 + 1, v, 'l')
    for v in range(3, H - 1):
        for u in range(13, 18):
            b.front(u, v, 'k' if v == 3 or u in (13, 17) else 's')
    b.roof('m', 'w', 'k', 'k')
    sign(c, 24, 4, DOLLAR, 'y', 'd')
    # Steps: a light tread, then a dark riser one pixel further to the left
    c.rect(13, 40, 27, 43, 'm')
    c.rect(14, 44, 20, 47, 'm')
    y = Y1 + 1 + H
    for n in range(3):
        for dy, k in enumerate('ld'):
            c.rect(X0 - H + 10 - n - dy, y + 2 * n + dy, X0 - H + 20 - n - dy, y + 2 * n + dy, k, True)
    if yard == 'truck':
        c.rect(28, 40, 47, 43, 'm')
        c.rect(30, 44, 43, 44, 'm')
    c.shadow(4, right=45)
    if yard == 'truck':
        c.stamp(32, 38, TRUCK)
        bed(c, 3, 41, 11, 44)
    else:
        bed(c, 3, 41, 11, 44)
        bed(c, 29, 40, 43, 44)
    return c


if __name__ == '__main__':
    folder = sys.argv[1]
    os.makedirs(folder, exist_ok=True)
    yard = sys.argv[2] if len(sys.argv) > 2 else None
    bank_b(yard or 'truck').save(os.path.join(folder, f'bank-opus-b{"-" + yard if yard else ""}.png'))
