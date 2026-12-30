# Old City, a modified version of micropolisJS.
#
# This code is released under the GNU GPL v3, with some additional terms.
# Please see the files LICENSE and COPYING for details.
#
# Makes a picture from 48 lines of 48 letters, or the letters from a picture. See README.md
# usage: python3 -I from_text.py IN.txt OUT.png
#        python3 -I from_text.py --reverse IN.png OUT.txt

import os
import sys

# python3 -I does not look in the folder of the script. Last in the list, so that nothing here hides a library
sys.path.append(os.path.dirname(os.path.abspath(__file__)))

from PIL import Image

from artlib import ArtError, LETTERS, OF_LETTER, SIZE, open_png, read_file, run, save, to_text


def from_text(data):
    try:
        lines = data.decode('ascii').rstrip().split('\n')
    except UnicodeDecodeError:
        raise ArtError('the text may only have the letters ' + LETTERS)
    lines = [line.rstrip('\r') for line in lines]
    found = []
    if len(lines) != SIZE:
        found.append(f'there are {len(lines)} lines, not {SIZE}')
    for n, line in enumerate(lines[:SIZE], 1):
        if len(line) != SIZE:
            found.append(f'line {n} has {len(line)} letters, not {SIZE}')
        wrong = sorted(set(line) - set(LETTERS))
        if wrong:
            found.append(f'line {n} has {" ".join(map(ascii, wrong[:5]))}; the letters are {LETTERS}')
    if found:
        raise ArtError('\n    '.join(found[:10] + [f'and {len(found) - 10} more'] * (len(found) > 10)))
    im = Image.new('RGB', (SIZE, SIZE))
    im.putdata([OF_LETTER[c] for line in lines for c in line])
    return im


def main():
    args = sys.argv[1:]
    reverse = args[:1] == ['--reverse']
    args = args[reverse:]
    if len(args) != 2:
        print('usage: python3 -I from_text.py [--reverse] IN OUT', file=sys.stderr)
        return 2
    if reverse:
        text = to_text(open_png(args[0])[0])
        with open(args[1], 'w', encoding='ascii', newline='\n') as f:
            f.write(text)
    else:
        save(from_text(read_file(args[0], 64 * 1024)), args[1])


if __name__ == '__main__':
    run(main)
