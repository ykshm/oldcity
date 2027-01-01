# Old City, a modified version of micropolisJS.
#
# This code is released under the GNU GPL v3, with some additional terms.
# Please see the files LICENSE and COPYING for details.
#
# Draws the first trial picture of the station: a long platform roof, a train, and a house with a train sign.
# See docs/art-station.md
# usage: python3 -I scripts/art/trial/draw_station_a.py OUTFOLDER

import os
import sys

# python3 -I does not look in the folder of the script
sys.path.append(os.path.dirname(os.path.abspath(__file__)))

from draw_bank import Block, Canvas

# One sleeper of the straight rail tiles of the game, from the top to the bottom (11 rows) or the left to the right
TRACK_ACROSS = ['ksst', 'ksst', 'mmmm', 'kssd', 'ksst', 'ksst', 'ksst', 'mmmm', 'kssd', 'ksst', 'kkkt']
TRACK_DOWN = ['kssmssssmss', 'kssmssssmss', 'kkkmkkkkmkk', 'tttmdtttmdt']

SIGN = [
    '..yyyy.....yyyyyyy',
    '...yy......yyyyyyy',
    '...yy..yy..yy...yy',
    '...yy..yy..yy...yy',
    '.yyyyyyyyyyyy...yy',
    'yyyyyyyyyyyyyyyyyy',
    'yyyyyyyyyyyyyyyyyy',
    '.yyyyyyyyyyyyyyyyy',
    '..................',
    '..yyy..yyy...yyy..',
    '.yy.y..y.y...y.y..',
    'yyyyy..yyy...yyy..',
]


def track_across(c, x0, x1, y):
    for j, row in enumerate(TRACK_ACROSS):
        for x in range(x0, x1 + 1):
            c.dot(x, y + j, row[x % 4])


def track_down(c, x, y0, y1):
    for y in range(y0, y1 + 1):
        for i, k in enumerate(TRACK_DOWN[y % 4]):
            c.dot(x + i, y, k)


def sign(c, x, y, rows):
    for j, row in enumerate(rows):
        for i, k in enumerate(row):
            if k != '.':
                c.dot(x + i - 1, y + j + 1, 'd')
    c.stamp(x, y, rows)


def carriage(c, x, y, length):
    """A carriage across, built as the train of the game: white roof, windows in the front, dark ends."""
    c.rect(x + 2, y, x + length - 1, y + 3, 'w', True)
    c.rect(x + 1, y + 4, x + length - 2, y + 6, 'm', True)
    for i in range(1, length - 2):
        c.dot(x + 1 + i, y + 4, 'd' if i % 4 in (1, 2) else 'm')
        c.dot(x + i, y + 5, 'd' if i % 4 in (1, 2) else 'm')
    for j, (a, b) in enumerate(((1, 2), (1, 1), (0, 1), (0, 1), (0, 1), (0, 1), (0, 0))):
        c.rect(x + a, y + j, x + b, y + j, 'k', True)
    c.dot(x + 4, y + 1, 'r')
    c.dot(x + length - 2, y + 1, 'r')


def station_a(left='y', front='o', edge='w'):
    c = Canvas()
    for x, y in ((3, 22), (5, 27), (3, 33), (7, 24)):
        c.dot(x, y, 'G')
    c.rect(2, 2, 45, 13, 't')
    track_across(c, 2, 45, 3)
    # the platform and its roof
    c.rect(2, 14, 45, 22, 'm')
    for x in range(2, 46):
        c.dot(x, 13, 'y' if x % 2 else 'w')
    p = Block(c, 5, 14, 44, 18, 2)
    p.walls('m', 'd')
    for u in range(3, 40, 5):
        for v in range(2):
            p.front(u, v, 'm')
    p.roof('b', 'B', 'b', 'b')
    for x in range(9, 43, 5):
        c.rect(x, 15, x, 17, 'w')
    # the forecourt
    c.rect(33, 20, 45, 45, 'm')
    c.rect(2, 41, 47, 45, 'm')
    c.rect(18, 46, 24, 47, 'm')
    b = Block(c, 14, 18, 39, 33, 7)
    b.walls(left, front)
    for u in range(2, 15, 3):
        for v in (2, 4):
            b.left(u, v, 'd')
    for u in (3, 6, 9, 19, 22, 25):
        for v in (2, 3, 4):
            b.front(u, v, 'k')
    # the way in
    for u in range(11, 18):
        b.front(u, 2, 'w')
        for v in range(3, 7):
            b.front(u, v, 'w' if u in (11, 17) else 'k' if u == 14 else 's')
    b.roof('m', edge, 'k', 'k')
    sign(c, 18, 20, SIGN)
    carriage(c, 4, 3, 20)
    carriage(c, 24, 3, 20)
    c.shadow(4)
    for x, k in ((31, 'r'), (35, 'w'), (42, 'B')):
        c.rect(x, 42, x + 1, 44, k)
    return c


if __name__ == '__main__':
    folder = sys.argv[1]
    os.makedirs(folder, exist_ok=True)
    station_a().save(os.path.join(folder, 'station-opus-a.png'))
