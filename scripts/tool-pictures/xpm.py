# Old City, a modified version of micropolisJS.
#
# This code is released under the GNU GPL v3, with some additional terms.
# Please see the files LICENSE and COPYING for details.

"""Reads the pictures of the original game, which are XPM files that Pillow doesn't accept."""

import re

from PIL import Image


def read_xpm(data):
    """Returns the picture in the bytes of an XPM file. Only what the original game uses: colours like "a c #7F7F7F"."""
    lines = re.findall(r'"([^"\n]*)"', data.decode("latin-1"))
    width, height, count, size = (int(number) for number in lines[0].split()[:4])
    colours = {}
    for line in lines[1:count + 1]:
        value = re.search(r"\sc\s+#([0-9A-Fa-f]+)", line[size:]).group(1)
        digits = len(value) // 3
        colours[line[:size]] = tuple(int(value[i * digits:(i + 1) * digits][:2], 16) for i in range(3))

    image = Image.new("RGB", (width, height))
    for y, line in enumerate(lines[count + 1:count + 1 + height]):
        for x in range(width):
            image.putpixel((x, y), colours[line[x * size:(x + 1) * size]])
    return image
