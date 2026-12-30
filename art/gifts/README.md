# プレゼントの建物の絵

- `incoming/`: 外部に依頼して受け取った絵。`incoming/<ID>/` に、48×48画素の案、元の絵、記録(`NOTES.md`)を置く。依頼の資料は `docs/art-brief/`。
- `placeholder/`: 仮の絵。`scripts/art/build_placeholders.py` が描いた。外の素材は使っていない。本物の絵が届くまで、ゲームではこれを使う。
- `accepted/`: 採用した絵。`accepted/<ID>.png`(48×48画素、縁取りなし)。

このフォルダの絵は、公開されるサイト(`dist/`)には入らない。ゲームで使う絵は `images/tiles.png` で、そこへの組み込みは `scripts/art/install.py` で行う。採用する前に、利用条件を確かめ、出所を `docs/UPSTREAM.md` に記録する。
