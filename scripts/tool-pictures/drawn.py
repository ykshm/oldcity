# Old City, a modified version of micropolisJS.
#
# This code is released under the GNU GPL v3, with some additional terms.
# Please see the files LICENSE and COPYING for details.

"""The pictures of the tools that the original game didn't have, in the manner of its own. What that is, is described in
docs/art-tool-pictures.md."""

from PIL import Image

LIGHT, DARK = (191, 191, 191), (93, 93, 93)
BLACK, WHITE = (0, 0, 0), (255, 255, 255)
COLOURS = {
    "#": BLACK, " ": WHITE, "a": (127, 127, 127), "b": (0, 0, 255), "c": DARK, "e": (191, 121, 0), "g": (0, 255, 0),
    "i": (127, 127, 0), "k": LIGHT, "l": (79, 79, 255), "o": (255, 119, 0), "r": (255, 0, 0), "y": (255, 255, 0),
}

# A dot is the background. A "~" is water, which the picture of the tool in use has everywhere
GIFT = """
........................
......yyyy....yyyy......
.....yyiiiy..yyiiiy.....
.....yiiioyyyyoiiiy.....
.....yyiioyyyyoiiyi.....
......yyyyyyyiyyyi......
.......iiyyyyiiii.......
..#######yyyyii#######..
..oooooooyyyyiiooooooo#.
..orrrrrryyyyiirrrrr#r#.
..orrrrrryyyyiirrrrrr##.
..rrrrrrryyyyiirrrrr#r#.
..#####################.
...orrrrryyyyiirrrrrr#..
...orrrrryyyyiirrrr#r#..
...orrrrryyyyiirrrrr##..
...orrrrryyyyiirrrr#r#..
...orrrrryyyyiirrrrr##..
...orrrrryyyyiirrrr#r#..
...orrrrryyyyiirrrrr##..
...orrrrryyyyiirrrr#r#..
...rrrrrryyyyiirrrrr##..
...###################..
........................
"""

LANDFILL = """
........................
........................
...~~~~~~~~~~~~~~~~~~...
..~~~l~~~~~~~l~~~~~~~~..
..~eeeeeeeeeeeeeeeeee~..
..~eeieeeeeeeeegeeeee~..
..~eeeeeyyyyyyeeeeeie~..
..~eeeeeyyyyyy#eeeeee~..
..~eeeeeoyyyyo#kkkeee~..
..~eeeeeoyyyyo#k#bkee~..
..~eeieeeoooo##k#bkke~..
..~eeeeee######kkkkke~..
..~eeeeecccccccccccce~..
..~eeeee##ae##ee##aee~..
..~eeeee####eeee####e~..
..~eeieeeeeeeeeeeeeee~..
..~eeeeeeeeeieeeeegee~..
..~eeegeeeeeeeeeeeeee~..
..~iiiiiiiiiiiiiiiiii~..
..~##################~..
..~~~~l~~~~~~~~l~~~~~~..
...~~~~~~~l~~~~~~~~~~...
........................
........................
"""


def draw_frame(first, second, is_chosen):
    image = Image.new("RGB", (34, 34), LIGHT)
    put = image.putpixel
    for i in range(34):
        put((33, i), DARK)
        put((i, 33), DARK)
    put((33, 0), LIGHT)
    put((0, 33), LIGHT)
    stripes = (first, second)
    for i in range(32):
        for depth in (1, 2):
            put((i + 1, depth), stripes[(i + 2) // 4 % 2])
            put((i + 1, 33 - depth), stripes[(i + 6) // 4 % 2])
    for i in range(2, 30):
        for depth in (1, 2):
            put((depth, i + 1), stripes[i // 4 % 2])
            put((33 - depth, i + 1), stripes[i // 4 % 2])
    for i in range(3, 31):
        put((3, i), DARK)
        put((i, 3), DARK)
    for i in range(4, 31):
        put((i, 30), LIGHT)
        put((30, i), LIGHT)
    for y in range(4, 30):
        for x in range(4, 30):
            is_edge = x in (4, 29) or y in (4, 29)
            put((x, y), (WHITE if is_chosen else BLACK) if is_edge or not is_chosen and (x + y) % 2 == 0 else WHITE)
    return image


def draw(rows, first, second, is_chosen, has_water):
    image = draw_frame(COLOURS[first], COLOURS[second], is_chosen)
    for y, row in enumerate(rows.strip("\n").split("\n")):
        assert len(row) == 24, (y, row)
        for x, letter in enumerate(row):
            if letter == "." and is_chosen and has_water:
                letter = "l" if (x * 5 + y * 7) % 23 < 2 else "~"
            if letter != ".":
                image.putpixel((x + 5, y + 5), COLOURS["b" if letter == "~" else letter])
    return image


def draw_pair(name):
    """Returns the picture of the tool as it usually is, and the one for when it is in use."""
    rows, first, second, has_water = {"gifts": (GIFT, "y", "r", False), "landfill": (LANDFILL, "b", "e", True)}[name]
    return [draw(rows, first, second, is_chosen, has_water) for is_chosen in (False, True)]
