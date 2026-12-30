# Old City, a modified version of micropolisJS.
#
# This code is released under the GNU GPL v3, with some additional terms.
# Please see the files LICENSE and COPYING for details.
#
# Checks delivered pictures. Ends with 0 when everything passes, with 1 when something does not. See README.md
# usage: python3 -I check.py art/gifts/incoming        every building in the folder, with names and notes
#        python3 -I check.py --picture FILE.png ...     only the pictures themselves

import os
import sys

# python3 -I does not look in the folder of the script. Last in the list, so that nothing here hides a library
sys.path.append(os.path.dirname(os.path.abspath(__file__)))
import re

from artlib import ArtError, GIFTS, open_png, pixels, problems, read_file, run

NEEDED = {'IHDR', 'PLTE', 'IDAT', 'IEND'}
MAIL = re.compile(rb'[\w.+-]+@[\w-]+\.[\w.-]+')


def check_picture(path):
    """Returns (what is wrong, the pixels)."""
    try:
        im, chunks = open_png(path)
    except ArtError as e:
        return [str(e)], None
    found = problems(im)
    extra = sorted(set(chunks) - NEEDED)
    if extra:
        found.append(f'the PNG has more than the picture: {", ".join(map(ascii, extra))} (shrink.py writes it without)')
    return found, pixels(im)


def check_source(path):
    """Large pictures and texts as they were made. Returns (what is wrong, what a person should look at)."""
    if path.endswith('.txt'):
        try:
            return (['has an e-mail address'] if MAIL.search(read_file(path, 256 * 1024)) else []), []
        except ArtError as e:
            return [str(e)], []
    try:
        _, chunks = open_png(path)
    except ArtError as e:
        return [str(e)], []
    texts = sorted(set(chunks) & {'tEXt', 'zTXt', 'iTXt', 'eXIf', 'caBX'})
    return [], [f'has metadata ({", ".join(texts)}); make sure that nothing personal is in it'] if texts else []


def check_building(folder, name):
    results = []  # (path, what is wrong, notes)
    seen = {}
    pictures = 0
    for entry in sorted(os.listdir(folder)):
        path = os.path.join(folder, entry)
        if entry == 'source' and os.path.isdir(path) and not os.path.islink(path):
            for inner in sorted(os.listdir(path)):
                results.append((os.path.join(path, inner), *check_source(os.path.join(path, inner))))
        elif entry == 'NOTES.md':
            try:
                data = read_file(path, 256 * 1024)
                wrong = [] if len(data.strip()) > 40 else ['is empty or too short']
                if MAIL.search(data):
                    wrong.append('has an e-mail address')
            except ArtError as e:
                wrong = [str(e)]
            results.append((path, wrong, []))
        elif re.fullmatch(re.escape(name) + r'-[abc]\.png', entry):
            pictures += 1
            wrong, px = check_picture(path)
            if px is not None:
                key = tuple(px)
                if key in seen:
                    wrong.append(f'is the same picture as {seen[key]}')
                seen.setdefault(key, entry)
            results.append((path, wrong, []))
        else:
            results.append((path, [f'is not expected here. Pictures are {name}-a.png, -b, -c; the rest goes to source/'],
                            []))
    if not os.path.lexists(os.path.join(folder, 'NOTES.md')):
        results.append((folder, ['there is no NOTES.md'], []))
    if pictures < 2:
        results.append((folder, [f'there are {pictures} pictures ({name}-a.png ...); 2 or 3 are needed'], []))
    return results


def main():
    args = sys.argv[1:]
    if args[:1] == ['--picture'] and len(args) > 1:
        results = [(p, check_picture(p)[0], []) for p in args[1:]]
    elif len(args) == 1 and not args[0].startswith('-'):
        results = []
        for entry in sorted(os.listdir(args[0])):
            path = os.path.join(args[0], entry)
            if entry == '.gitkeep':
                continue
            if entry in GIFTS and os.path.isdir(path) and not os.path.islink(path):
                results += check_building(path, entry)
            else:
                results.append((path, ['is not a folder with the ID of a building'], []))
        if not results:
            raise ArtError('there is nothing to check')
    else:
        print('usage: python3 -I check.py FOLDER | --picture FILE.png ...', file=sys.stderr)
        return 2
    failed = 0
    for path, wrong, notes in results:
        print(f'{"NG" if wrong else "ok"}  {ascii(path)[1:-1]}')
        for line in wrong:
            print(f'      - {line}')
        for line in notes:
            print(f'      note: {line}')
        failed += bool(wrong)
    print(f'{len(results) - failed} passed, {failed} failed')
    return 1 if failed else 0


if __name__ == '__main__':
    run(main)
