# Old City, a modified version of micropolisJS.
#
# This code is released under the GNU GPL v3, with some additional terms.
# Please see the files LICENSE and COPYING for details.

"""Makes images/tool-pictures.png from the original pictures and those in drawn.py. See README.md."""

import hashlib
import pathlib
import sys

from PIL import Image

sys.dont_write_bytecode = True
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))

from drawn import draw_pair
from xpm import read_xpm

# Each picture is in the top left corner of a square. As in src/ui/toolPictures.ts
CELL = 60

# The tool, the original file without "ic" in front, and the SHA-256 of it and of the one with "hi" at the end, which is for
# the tool in use. None for what the original game didn't have
TOOLS = [
    ("bulldozer", "dozr",
     "8042bb95dad70a85fae0648615df98e760b406eedf182c941f626e6cb28d9cb6",
     "196f4070150a051a6bfae0e5413a5cb6c53cc82b391301833c9e939d9f2a9707"),
    ("query", "qry",
     "8da5098cf6dabe016067541f45ba3c092ee25d8dc111efa29782e1a6fce6c1d5",
     "4f9849d86f36cf1a9a681c309e1a5ecf9387c78969a7fead806041e3288ccac5"),
    ("wire", "wire",
     "17c6aedb7af7b918d68c7c5c08af65089a95c8e7c91609fddc1ffb1a966b9dd6",
     "e525fcadaa3f86712fbeb304c74a60b5c0e425e4ed5757eec71b85710a9a3ef9"),
    ("road", "road",
     "37470953fe4fd21646679c8a490884a364f5a282aa1249ab2a4220e49f097934",
     "ab6e46fb132c54052309c24d2acdd4ae3ebfc76870f32e8ab4bd16131e73dd04"),
    ("rail", "rail",
     "dd8e130dcfe4db69d707c83cee3e8bb50878cfe57562254d20682560b9b8e40f",
     "f31503ee01521ea9ae15c8174d48e4d148aee55af59e009b1c64094bb8596708"),
    ("residential", "res",
     "299deaf5707be0514bd970d2ca54bd951e250515fb2654238562ace623215cab",
     "2cd95b7d5b9825f2700b336705a3fab6099f539b71ae5bf063d8635c7571cbeb"),
    ("commercial", "com",
     "7a4f73c7fa226d2a00b25cb612933f45ceb00aaf55e8a57027e0f9be9a6de3a1",
     "af90f2782a4f4414a4bcef7a54c19672dfaa6afe78ae60d052a9768efcbaffea"),
    ("industrial", "ind",
     "57f60c46991861c99fdfdb7a5a6753f35abd7648061162995844e354d7316155",
     "6df7b340eed698f8115c481b9aae8044640d77aa29b6c8f12aaf5e0eea0124b5"),
    ("police", "pol",
     "99adc01c6030281cf39a362afe90a006ae7acd4cab27f523a0891fadcb964c1a",
     "237f2ecb37b628c6d4b0b819d577f82e6b2f8d8b575bc0e8074901711cb025bc"),
    ("fire", "fire",
     "440b2de913bda05a01eff376e1ce22941d9b6ebdead7d4c6537400190883d5e7",
     "28a697d93b5894a8c9ec23df76969cc53fc15a41713e2a6ee7b03701fa0ad8d3"),
    ("park", "park",
     "2fbd71c6463c67fcad8651b83ba935285ee401382f482913431c221baa886368",
     "a6e6214907a6bf31d43b5a64910510c24107ebac554c3771b0736b292f894cbe"),
    ("stadium", "stad",
     "09df99e7e6930d09d90459dc723af15bdc8c7b94251fdc91cc4f0e4cd2d90c43",
     "359978d15b24174c43fd48fae102c36753067be351030be5057b53245f36119e"),
    ("coal", "coal",
     "cfd8c150bddb80b1224c6f3d4c888fc26b8f972ebae4ec4bf902aa0c202a44b4",
     "97d1bf082dd3071585e438b9149c6dc4307216b1f562017d9ae02aed32d132ee"),
    ("nuclear", "nuc",
     "c97374fb5f6c147c9904d192d1e3a1f62205cf81dc179db9de01f43e9e4397b8",
     "c4a2aa35355a9b58f3f66b1d6d67d49957e928695fa557b7897168e7eb8058ba"),
    ("port", "seap",
     "7650b087f8e5af00af575f12ef8982197f9b86085f460c9336d8ef14ede0ce4e",
     "f230fad208f9e0c38d5d6e1a2b6e7f5dc55b6bb822f5433823fe2456c9f5fbe6"),
    ("airport", "airp",
     "f7ca8ce2f64cb76e81a2443366699a10c87d5d8fc8e2fb1ef35840162a27f012",
     "557fa3853a8cf6d9ae678b4e5c36b75673beb95fe2823bde8760cce0029def0e"),
    ("gifts", None, None, None),
    ("landfill", None, None, None),
]


def read(folder, name, digest):
    data = (folder / name).read_bytes()
    if hashlib.sha256(data).hexdigest() != digest:
        sys.exit(f"{name} is not the expected file")
    return read_xpm(data)


def main():
    if len(sys.argv) != 2:
        sys.exit("Usage: build.py <folder with the original XPM files>")
    source = pathlib.Path(sys.argv[1])
    sheet = Image.new("RGBA", (CELL * len(TOOLS), CELL * 2))
    for i, (tool, name, usual, chosen) in enumerate(TOOLS):
        pair = draw_pair(tool) if name is None else [read(source, f"ic{name}.xpm", usual), read(source, f"ic{name}hi.xpm", chosen)]
        for row, picture in enumerate(pair):
            assert max(picture.size) <= CELL
            sheet.paste(picture, (i * CELL, row * CELL))
        print(i, tool, "{}x{}".format(*pair[0].size))
    target = pathlib.Path(__file__).resolve().parents[2] / "images" / "tool-pictures.png"
    sheet.save(target, optimize=True)


main()
