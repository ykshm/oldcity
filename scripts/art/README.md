# プレゼントの建物の絵の道具

外部から受け取った48×48画素の絵を、調べて、見て、タイル画像に組み込むための道具。依頼の資料は `docs/art-brief/`。

- Python 3 と Pillow だけを使う(Pillow 13.0.0 で確かめた)。リポジトリの依存には入れていない。
- 受け取った絵は外部のデータなので、必ず `python3 -I` で動かす。
- 読む画像は、PNG、20MBまで、4096×4096画素まで。壊れた画像、PNG 以外、大きすぎる画像、動く画像、シンボリックリンクは、理由を1行で示して断る。
- 終了コードは、0が成功、1が失敗、2が使い方の誤り。

## 使い方

リポジトリの一番上のフォルダで実行する。

| 命令 | 働き |
|---|---|
| `python3 -I scripts/art/check.py art/gifts/incoming` | 受け取った物の全体を調べる(絵、名前、置き場所、`NOTES.md`、余計なメタデータ) |
| `python3 -I scripts/art/check.py --picture 絵.png ...` | 絵だけを調べる |
| `python3 -I scripts/art/preview.py images/tiles.png 出力先 絵.png ...` | 縁取りを描いた建物(`-building-`)、既存の建物と並べた見本(`-compare-`)、街に置いた見本(`-town-`)を、等倍と8倍で作る |
| `python3 -I scripts/art/shrink.py 元.png 出力.png` | 大きい絵を48×48画素、14色にする。方眼の始点とマスの大きさは自動で探す。`--no-search` で、探さずに48等分する |
| `python3 -I scripts/art/from_text.py 元.txt 出力.png` | 48行×48文字の並びから絵を作る |
| `python3 -I scripts/art/from_text.py --reverse 絵.png 出力.txt` | 絵を文字の並びに戻す |
| `python3 -I scripts/art/install.py images/tiles.png 出力.png ID=絵.png ...` | 縁取りを描いて9枚に分け、タイル画像の**写し**に書き込む。書き込んだ所以外が変わっていないことも確かめる |
| `python3 -I scripts/art/install.py --compare images/tiles.png 出力.png ID ...` | 2つのタイル画像の違いが、その建物の番号だけかを確かめる |
| `python3 -I scripts/art/extend.py images/tiles.png 出力.png 枚数` | 空のタイルの行を下に足した**写し**を作る。元のタイルが1画素も変わっていないことも確かめる |
| `python3 -I scripts/art/extend.py --compare images/tiles.png 出力.png` | 元のタイルが、2つの画像で同じかを確かめる(足したタイルは見ない) |
| `python3 -I scripts/art/build_placeholders.py art/gifts/placeholder` | 仮の絵(斜線の地に英字2字)を15枚作る。`images/tiles.png` と `art/gifts/accepted/` には触れない |
| `python3 -I scripts/art/build_refs.py images/tiles.png docs/art-brief/reference` | 参考画像を作り直す |

`install.py` と `extend.py` は、元のタイル画像への上書きを断る。出力を見て確かめてから、手で置き換える。

- `gifts.json`: 建物のID、名前、タイルの番号、縁取りの色。番号は `docs/design/gifts.md` の表と同じ。変えるときは両方を直す。ゲームの側の表は `src/giftTable.ts` で、IDと番号と名前が一致することを `test/gifts.ts` が確かめる。
- `artlib.py`: 共通の処理。14色の値もここにある。

## 文字と色

| 文字 | 色 | 文字 | 色 |
|---|---|---|---|
| `k` | `#000000` | `g` | `#00e600` |
| `d` | `#3f3f3f` | `G` | `#007f00` |
| `m` | `#7f7f7f` | `b` | `#6666e6` |
| `l` | `#bfbfbf` | `B` | `#0000e6` |
| `w` | `#ffffff` | `y` | `#ffff00` |
| `t` | `#cc7f66` | `o` | `#ff7f00` |
| `s` | `#997f4c` | `r` | `#ff0000` |

大文字と小文字を区別する。空白、行番号、注釈は入れられない。

## 縁取りの決まり

外の2画素に、警察署と同じ模様を描く。4辺とも、`#ff7f00` の線1画素と黒の線1画素の組で、上と右は橙が外側、左と下は黒が外側。色は `gifts.json` の `border`。道の色(`#7f7f7f`、`#3f3f3f`)が2画素とも続く所は、描かずに道を残す(警察署の前の道と同じ切れ方)。このため `check.py` は、外の2画素が芝生か道であること、端に届く道が2画素をまっすぐ横切ること、その幅(3〜8画素)、本数(1辺に2本まで)、角に届かないことを調べる。

## 今の状態

`images/tiles.png` には、15種類とも採用した絵(`art/gifts/accepted/<ID>.png`)が入っている。初めの12種類は2026-12-31、大きな公園(1060〜1068)、風車(1069〜1077)、駅(1078〜1086)は2027-01-01に組み込んだ。後の3つは作業役が描いた絵(`art/gifts/trial/` の `large-park/large-park-opus-a.png`、`windmill/windmill-opus-b.png`、`station/station-opus-b.png`)で、`install.py --compare` で、変わったのがその27枚だけであることを確かめた。銀行は、2027-01-01に、作業役が描いた絵(`art/gifts/trial/bank/bank-opus-b.png`、スクリプト `scripts/art/trial/draw_bank_b.py`)に置き換えた。カジノも同じ日に、作業役が描いた絵(`art/gifts/trial/casino/casino-opus-b.png`、`scripts/art/trial/draw_casino_b.py`)に置き換えた。仮の絵(`art/gifts/placeholder/`)は、どれも使っていない。後の3つの仮の絵は、道具では作れるが、フォルダには入れていない。

時計塔の番号は、2027-01-01に 414〜422 から 1051〜1059 へ移した。414〜422 は、元のゲームの教会(画面では「学校」)が使うので、`gifts.json` には入れない。空きは 1087 の1枚だけ(2027-01-01)。次に建物を足すときは、`extend.py` で画像を伸ばす。

## 採用の手順

1. `check.py` と `preview.py` を実行し、見本を見る。
2. `NOTES.md` と利用条件を確かめ、`docs/UPSTREAM.md` に記録する。
3. 採用した絵を `art/gifts/accepted/<ID>.png` に写す。
4. `install.py` で写しを作り、見て確かめてから `images/tiles.png` を置き換える。

## 試した結果(2026-12-30)

既存の警察署、消防署、病院(縁取りを外したもの)と、プログラムで描いた仮の建物1つで確かめた。仮の絵はリポジトリに入れていない。

- `shrink.py`: 8倍に拡大し、ぼかし、1024×1024への拡大、JPEG の圧縮(品質70)をした絵を戻した。ずれなし、3画素のずれ、14画素のずれと3%の縮小、-9画素のずれと1%の拡大の、4通り×4つの絵のすべてで、2,304画素が元と一致した。方眼を探さない場合は、3番目の条件で125〜342画素が違った。
- `from_text.py`: 4つの絵が、文字との往復で一致した。行数、文字数、使えない文字の誤りを断った。
- `check.py`: 正しい4つを通した。49色、47×48画素、透明あり、端の2画素が地面でない(外側だけ、内側だけの場合も)、道が縁取りの途中で止まる、余計なメタデータ、途中で切れた、中身が壊れた、空、JPEG、60000×60000画素、シンボリックリンクを、どれも理由を示して断った。
- 縁取り: 警察署から縁取りを外した絵に、色だけを警察署の青に替えて描くと、元の警察署の絵と全画素が一致した。
- `preview.py` と `install.py`: 動いた。3つの建物(行をまたぐ番号を含む)を写しに書き込み、27枚だけが変わり、残りの997枚は同じだった。`images/tiles.png` は変えていない。

**画像生成の LLM が作った絵では、まだ試していない。** `shrink.py` の試験は、正しい方眼の絵を劣化させたものである。別の細かさの方眼で描かれた絵は、警告(uniform cells が97%未満)を見て作り直す。
