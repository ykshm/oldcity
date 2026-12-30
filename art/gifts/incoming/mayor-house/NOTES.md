# mayor-house

- 日付: 2026-12-30
- 使ったモデルやサービスの名前と版:
  - 案a・案bの元画像生成: Google Antigravity 画像生成ツール (`generate_image`)
  - 縮小・文字変換・プログラム描画: Python 3.12、Pillow 13.0.0、リポジトリ付属の `scripts/art/shrink.py` および `scripts/art/from_text.py`
  - ライセンスに関する注記:
    - 案a・案bは Google Antigravity の `generate_image` で生成した 1024×1024 画像を `shrink.py` で 48×48 画素に縮小した上で、文字配列 (`from_text.py`) で細部を修正した。Google の生成 AI 追加利用規約上、生成物に対する権利は Google 側に主張されないが、AI 生成画像を含む成果物を GPLv3（追加条件つき）で公開・再配布できるかは利用中の契約・規約（Google 利用規約 / Google Antigravity 利用条件）を依頼者側でも確認されたい。
    - 案cは外部の画像生成モデルや外部素材を一切使わず、Python プログラム (`source/mayor-house-c-draw.txt`) のみで 48×48 画素を直接描画した。そのため外部画像生成サービスの利用条件に依存せず、このリポジトリのライセンス（GPLv3・追加条件つき）でそのまま配布・改変できる。

## a
- 方法: A と B の併用（`generate_image` で生成した `source/mayor-house-a-gen.png` を `shrink.py` で縮小し、`source/mayor-house-a.txt` として手直しして `from_text.py` で出力）
- 使った指示文(プロンプト)の全文:
  参照画像として `docs/art-brief/reference/delivery-form/police-station-8x.png`、`hospital-8x.png`、`fire-station-8x.png` の3枚を渡し、次の指示文を使った。

```
Strict 48x48 pixel art grid upscaled cleanly with nearest-neighbor square cells filling the entire square canvas edge-to-edge, no border frame, no margin, no text, no anti-aliasing, using ONLY these 14 exact flat RGB colors: #000000, #3f3f3f, #7f7f7f, #bfbfbf, #ffffff, #cc7f66, #997f4c, #00e600, #007f00, #6666e6, #0000e6, #ffff00, #ff7f00, #ff0000.

Match the exact oblique top-down projection, flat color planes, and 48x48 cell coarseness of the three reference buildings (large top view of roof, left wall angled 45 degrees down-left in bright light, front bottom wall facing viewer, top-left lighting, crisp solid dark green #007f00 shadow cast to the right and bottom, no black outline around the whole building).

Subject: A two-story mayor's mansion on a bright green lawn (#00e600):
- Upper center of the lot: symmetrical stately house about 30 cells wide and 16 cells deep, with the central bay projecting slightly forward.
- Four-sided sloped hipped roof (not flat) in reddish-brown (#cc7f66) on the lit top and left slopes and brown (#997f4c) on the shaded right and bottom slopes, with two small chimneys.
- Left wall in white (#ffffff), front wall in light gray (#bfbfbf), two rows of 1-cell black (#000000) window dots, central front entrance framed by 4 white (#ffffff) columns.
- Lower 40% of the lot is a front garden on #00e600 lawn: a straight 4-cell-wide mid-gray (#7f7f7f) walkway from the central entrance straight to the bottom edge, widening around a small round blue (#6666e6) fountain in the middle, flanked on left and right by low dark-green (#007f00) hedges and 4 small round dark-green (#007f00) trees.
- Outermost 2 cells on all four sides must be pure green lawn (#00e600) with no border lines, except the 4-cell #7f7f7f walkway crossing straight through the bottom edge.
```

- 後から直した内容:
  - `shrink.py` の検出結果は `uniform cells: 99.9%` だった。
  - 左右の横長の生け垣 (`G`) が画像の左右端（外周2画素の縁取り領域）まで届いていたため、内側（`x=5..17` と `x=30..42`）に収めた。
  - 中央の小道 (`m`) が幅6画素だったため、指定どおり幅4画素（`x=22..25`）に揃え、玄関・4本の白柱・中央の丸い噴水広場をその中心線に対称に揃えた。
  - 正面壁の右端を屋上の角から左下へ斜めに下りる線に直し、右側に落ちる影 (`G`) を整えた。
  - 左壁の窓の黒点が斜めに接していた箇所を離し、4本の丸い木に幹 (`s`) と左上の明るい葉の点 (`g`) を足し、芝生 (`g`) に `G` と `t` の1画素の点をまばらに散らした。

## b
- 方法: A と B の併用（`generate_image` で生成した `source/mayor-house-b-gen.png` を `shrink.py` で縮小し、`source/mayor-house-b.txt` として最小限の手直しをして `from_text.py` で出力）
- 使った指示文(プロンプト)の全文:
  参照画像として `docs/art-brief/reference/delivery-form/police-station-8x.png`、`hospital-8x.png`、`fire-station-8x.png` の3枚を渡し、次の指示文を使った。

```
Strict 48x48 pixel art grid upscaled cleanly with nearest-neighbor square cells filling 100% of the square canvas edge-to-edge, no outer border frame, no margin, no text, no anti-aliasing, using ONLY these 14 exact flat RGB colors: #000000, #3f3f3f, #7f7f7f, #bfbfbf, #ffffff, #cc7f66, #997f4c, #00e600, #007f00, #6666e6, #0000e6, #ffff00, #ff7f00, #ff0000.

Follow the exact 45-degree oblique top-down cabinet projection of the three reference buildings: the roof is shifted up and right by 6 cells relative to the ground footprint, so ALL vertical wall corners (left edge, front-left corner, and front-right corner) slope diagonally down-left at 45 degrees (1 cell left for each 1 cell down). Light comes from top-left; cast a crisp solid #007f00 shadow to the right and bottom of the building. Do not outline the building in black.

Subject: A two-story mayor's residence mansion on a #00e600 green lawn with about 25 sparse single-cell #007f00 grass dots scattered irregularly:
- Upper center (leaving at least 4 cells of #00e600 lawn at the top and 6 cells of #00e600 lawn on the left and right): a symmetrical mansion 30 cells wide and 15 cells deep, with a central front bay projecting 2 cells forward.
- Four-sided sloped hipped roof (not flat) in #cc7f66 on the lit top/left slopes and #997f4c on the shaded front/right slopes, with 1 small #3f3f3f and #997f4c chimney on the ridge.
- Left wall in #bfbfbf, front wall in #7f7f7f, two rows of spaced 1-cell #000000 window dots, central entrance framed by 2 white (#ffffff) columns and a #000000 doorway.
- Lower 40% front garden: a straight 4-cell-wide #7f7f7f path running from the front entrance straight through the bottom edge, circling around a small round flowerbed (#007f00 circle with #ff0000 and #ffff00 1-cell flowers) in the middle.
- Left and right of the path: short low #007f00 hedges (stopping at least 5 cells inside the left and right canvas edges so they never touch the outer border) and 2 small round trees (#007f00 canopy with #997f4c 1-cell trunk).
- Outermost 2 cells on all four edges must be pure #00e600 lawn except the 4-cell-wide #7f7f7f path crossing straight through the bottom center.
```

- 後から直した内容:
  - `shrink.py` の検出結果は `uniform cells: 100.0%` で、その時点で `check.py --picture` の機械検査（48×48画素、14色、外周2画素と幅4画素の小道）を通過していた。
  - 目視確認で庭全体が2画素右に寄っており右側のL字の生け垣が `x=44..45`（右の縁取りのすぐ内側）に接していたため、庭（`y=28..47`）を2画素左へ寄せて中央（小道 `x=22..25`、生け垣 `x=5..6` と `x=41..42`）に揃え、右端の縁取りとの間に3画素の芝生を確保した。あわせて玄関の2本の柱の位置を小道の中心に揃え、両方の柱の左側が明るく (`w`) 右側が中間 (`l`) になるよう光の向きを統一した。
  - 左壁で斜めに接していた窓の黒点を1×2画素の独立した窓に整え、正面壁の右端を左下へ斜めに下りる線に直し、左右2本の丸い木の左上に明るい葉の点 (`g`) を2画素ずつ足した。

## c
- 方法: C（Python と Pillow のプログラム `source/mayor-house-c-draw.txt` で直接描画。文字配列の控えは `source/mayor-house-c.txt`）
- 使った指示文(プロンプト)の全文:
  なし（画像生成モデルは使っていない）。
- 後から直した内容:
  - 試作1回目では壁の斜め移動量を1行あたり1画素にしたため建物が横に歪み、また4本の白柱を斜めに描いたため縞模様に見え、寄せ棟の上端を絞った箇所から左壁の角が屋根の上にはみ出していた。
  - 見本画像（`-compare-8x.png` と `-town-1x.png`）を見て、壁の斜め移動を縦2画素あたり左1画素に改め、屋根の軒の位置と壁の上端を一致させてはみ出しを無くし、玄関の4本の白柱を垂直に描き直した。庭の4本の木も重ならない位置に離し、中央の八角形広場に石縁の丸い花壇と左右への短い小道、四角く囲む生け垣を配した。
