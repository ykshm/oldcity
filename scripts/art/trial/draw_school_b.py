# Old City, a modified version of micropolisJS.
#
# This code is released under the GNU GPL v3, with some additional terms.
# Please see the files LICENSE and COPYING for details.
#
# Draws the second picture of the school: two wings around a playground. See docs/art-school.md
# usage: python3 -I scripts/art/trial/draw_school_b.py OUTFOLDER

import os
import sys

# python3 -I does not look in the folder of the script
sys.path.append(os.path.dirname(os.path.abspath(__file__)))

from draw_bank import Block, Canvas
from draw_school_a import border, door, grass, mark, oval, windows

# The sign for a school on maps in Japan
BUN = [
    '.....yy.....',
    '.....yy.....',
    'yyyyyyyyyyyy',
    'yyyyyyyyyyyy',
    '.yy......yy.',
    '..yy....yy..',
    '...yy..yy...',
    '....yyyy....',
    '.....yy.....',
    '....yyyy....',
    '.yyyy..yyyy.',
    'yyy......yyy',
]


TREE = [
    '..GGG..',
    '.GgGGG.',
    'GGGGGgG',
    'GgGGGGG',
    'GGGGgGG',
    '.GGGGG.',
    '..GGG..',
]


def school_b():
    c = Canvas()
    grass(c, ((3, 4), (7, 3), (3, 8), (4, 44), (6, 42), (21, 42)))
    c.rect(8, 37, 10, 47, 'm')
    c.rect(0, 38, 10, 40, 'm')
    c.stamp(13, 40, TREE)
    c.rect(23, 26, 45, 45, 't')
    oval(c, 26, 29, 43, 43, (4, 2, 1, 1), 'w')

    a = Block(c, 12, 3, 44, 18, 8)
    a.walls('l', 'm')
    windows(a, 2, 33, 'B', 14)
    a.roof('m', 'w', 'k', 'k')
    b = Block(c, 12, 3, 23, 28, 8)
    b.walls('l', 'm')
    windows(b, 25, 13, 'B', 10)
    door(b)
    b.roof('m', 'w', 'k', 'k')
    c.rect(13, 5, 22, 17, 'm')
    c.rect(22, 5, 23, 17, 'm')
    c.rect(22, 4, 23, 4, 'k')
    mark(c, 27, 5, BUN)
    for x, y in ((15, 8), (16, 8), (17, 14), (16, 22), (16, 23), (19, 24)):
        c.dot(x, y, 'd')
    c.shadow(3, right=46, bottom=46)
    border(c)
    return c


if __name__ == '__main__':
    folder = sys.argv[1]
    os.makedirs(folder, exist_ok=True)
    school_b().save(os.path.join(folder, 'school-b.png'))
