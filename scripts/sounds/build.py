# Old City, a modified version of micropolisJS.
#
# This code is released under the GNU GPL v3, with some additional terms.
# Please see the files LICENSE and COPYING for details.

"""Makes the files in sounds/ from the original ones. See README.md."""

import hashlib
import pathlib
import shutil
import subprocess
import sys

# The name of the original, its SHA-256, and what becomes of it. "copy" leaves it as it is: short sounds that are PCM
# already. "mp3" is for those longer than half a second
SOUNDS = [
    ("a", "ad2d63acb346342f1d08201e0de102c7dfb50f75ddb9ac0b8fbb925e348f699d", "copy"),
    ("boing", "efac0d8c76f949cd1df21e65041afdb1ea7224915321a19737974ff1958753ab", "copy"),
    ("e", "962096283be1fe40675275a0de82f004db9505e3d1480448f7458169613fc062", "copy"),
    ("explosion-high", "98bd8a25eaaca00563c1a441c90b26eb5607c5cbeaf09433b2807d28bdb38872", "mp3"),
    ("explosion-low", "9c4b1c91a7e67b17888218e586e8098d6a9e07452581a4ce5cfe2b98f7736793", "mp3"),
    ("heavytraffic", "1f6d7b29b48ee835e6cccd39f1ba905066a046aeed4d3f29df2ff4fece10d83e", "mp3"),
    ("honkhonk-high", "c23e8fe3c298b8d3f1ef7fbbef625de332341502a2bbba34a8b3739edd0d5549", "mp3"),
    ("honkhonk-low", "8225ee2b1b687fcd95af2e475e78cd3a71fce8eff8676cf62b47de09a9d7b414", "mp3"),
    ("honkhonk-med", "d07dc21b2a21df7f48918f0cc4d6b1dee2288dd1f00d59c28d1e749504aa7fcc", "mp3"),
    ("monster", "231efc58749199cf1c7eb7f9ef4ab07a3c3eae6f4e04d89aa261b9b593c16f94", "mp3"),
    ("o", "0b8cb75da070f55c9a39915844da53ca18a5e940656e9586abc81a7e4c0e4675", "copy"),
    ("oop", "73f91594b1157bafd872fb4d9c2db1386b37746d7d46af534b34201e91624314", "copy"),
    ("rumble", "5fb5acdda4cd9fa3fcdbcd474d3a42bb39125c93df53b742b2a6aa68aa5e9413", "copy"),
    ("siren", "256cd8ca121f1ff68feec87d8e631835cc98334b3f47826dbbb71d346aae6078", "mp3"),
    ("sorry", "28535a34872598b0751553da7b1e85c5664a7bfc0434955736fdf6b9f25f1e66", "copy"),
    ("uhuh", "11c17057424b9ea978247774b8d0983e6ed9eddf4be1820806ef3b20477160d1", "copy"),
]


def main():
    if len(sys.argv) != 2:
        sys.exit("Usage: build.py <folder with the original WAV files>")
    source = pathlib.Path(sys.argv[1])
    target = pathlib.Path(__file__).resolve().parents[2] / "sounds"

    originals = []
    for name, digest, treatment in SOUNDS:
        original = source / (name + ".wav")
        if hashlib.sha256(original.read_bytes()).hexdigest() != digest:
            sys.exit(f"{original} is not the expected file")
        originals.append((original, treatment))

    for original, treatment in originals:
        if treatment == "copy":
            shutil.copyfile(original, target / original.name)
        else:
            subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", original, "-map_metadata", "-1", "-ac", "1",
                            "-c:a", "libmp3lame", "-b:a", "48k", target / (original.stem + ".mp3")], check=True)
        print(original.stem, treatment)


main()
