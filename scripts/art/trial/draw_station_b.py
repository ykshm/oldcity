# Old City, a modified version of micropolisJS.
#
# This code is released under the GNU GPL v3, with some additional terms.
# Please see the files LICENSE and COPYING for details.
#
# Draws the second trial picture of the station: a great arched roof with the tracks coming out of it.
# See docs/art-station.md
# usage: python3 -I scripts/art/trial/draw_station_b.py OUTFOLDER

import os
import sys

# python3 -I does not look in the folder of the script
sys.path.append(os.path.dirname(os.path.abspath(__file__)))

from draw_bank import Canvas
from draw_station_a import track_down

FRONT = 31  # of the hall, on the ground


def rise(d, height):
    """How high an arch is above the ground at d, from -1 on the left to 1 on the right."""
    return height * max(0, 1 - d * d) ** .5


def hall(c, middle, half, height, lean):
    """lean: 0 shows the front as it is, 1 leans it 45 degrees as the walls of the old buildings (not chosen)."""
    steps = [middle - half + n / 8 for n in range(half * 16, -1, -1)]
    back = height + 3  # so that the top stays inside the border
    for y in range(back, FRONT + 1):
        for x in steps:  # what is nearer to the eye comes later
            d = (x - middle) / half
            z = rise(d, height)
            k = 'w' if d < -.6 else 'l' if d < -.25 else 'b' if d < .25 else 'm'
            if (FRONT - y) % 5 == 1:
                k = 'l' if k == 'w' else 'd' if k == 'm' else 'm'
            c.dot(round(x + z * lean), round(y - z), k, True)
    # the front, open at the bottom
    for x in steps:
        d = x - middle
        for n in range(int(rise(d / half, height) * 4) + 1):
            z = n / 4
            k = 'k'
            if z > rise(d / (half - 2), height - 2):
                k = 'w'
            elif z > 5:
                k = 'b'
                if round(d) % 5 == 0:
                    k = 'w'
            elif z > 4:
                k = 'w'
            c.dot(round(x + z * lean), round(FRONT - z), k, True)


def train_down(c, x, y0, y1):
    """The train of the game from the side of its front: white roof, windows in the left side, dark end."""
    for y in range(y0, y1 + 1):
        c.rect(x + 4, y, x + 8, y, 'w')
        c.rect(x, y + 1, x + 3, y + 1, 'l')
        k = 'd' if y % 4 in (1, 2) else 'l'
        c.dot(x + 2, y + 1, k)
        c.dot(x + 3, y, k)
        c.dot(x, y + 1, 'm')
    c.rect(x + 3, y1 + 1, x + 7, y1 + 1, 'k')
    c.rect(x + 2, y1 + 2, x + 6, y1 + 2, 'k')
    c.dot(x + 2, y1 + 2, 'y')
    c.dot(x + 6, y1 + 2, 'y')
    c.rect(x + 1, y1 + 3, x + 5, y1 + 3, 'd')
    c.dot(x + 7, y1 - 1, 'r')
    c.dot(x + 5, y1 - 1, 'r')


def station_b(middle=22, half=19, height=15, lean=0):
    c = Canvas()
    for x, y in ((4, 4), (8, 7), (3, 11), (12, 3), (43, 30), (42, 46), (44, 43), (40, 36), (10, 4), (4, 8), (40, 4), (37, 3), (43, 8), (41, 34), (44, 35), (44, 12)):
        c.dot(x, y, 'G')
    c.rect(3, 32, 38, 45, 't')
    track_down(c, 5, 28, 45)
    track_down(c, 25, 28, 45)
    c.rect(17, 32, 23, 45, 'l')
    c.rect(18, 32, 22, 47, 'm')
    for y in range(34, 46, 2):
        c.dot(17, y, 'y')
        c.dot(23, y, 'y')
    for x, y, k in ((19, 38, 'r'), (21, 41, 'B'), (20, 43, 'w')):
        c.dot(x, y, k)
    hall(c, middle, half, height, lean)
    c.shadow(4)
    c.stamp(41, 38, ['.GGG.', 'GGgGG', 'GGGGG', 'GgGGG', '.GGG.'])
    train_down(c, 27, 28, 40)
    return c


if __name__ == '__main__':
    folder = sys.argv[1]
    os.makedirs(folder, exist_ok=True)
    station_b().save(os.path.join(folder, 'station-opus-b.png'))
