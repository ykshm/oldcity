# 上流と、取り込んだ素材の記録

## 上流

- 元のリポジトリ: https://github.com/graememcc/micropolisJS
- 取り込んだコミット: f13a1624d111d235e804bd80f48ba7c9f66a8e0f(2025-07-13、上流の `main`)
- 取り込み方: 2026-12-30 に、上流の `main` の履歴(322コミット)を `git merge --allow-unrelated-histories` で取り込んだ。GitHub上のFork機能は使っていない(このリポジトリは空の状態で作られていた)。
- ライセンス: GPLv3 と、EAの追加条件。`LICENSE`、`COPYING`、`MicropolisPublicNameLicense.md`、`name_license.html` を参照。
- 上流の更新を取り込むときは `git fetch upstream main` を使う。`upstream` のpush先は無効にしてある(この設定は各自の作業環境ごとに必要)。

  ```
  git remote add upstream https://github.com/graememcc/micropolisJS
  git remote set-url --push upstream DISABLED
  ```

## 追加した素材(画像、音、フォント、ライブラリ)

追加するたびに、名前、出所のURL、ライセンス、追加日を書く。

| 名前 | 出所 | ライセンス | 追加日 |
| --- | --- | --- | --- |
| `images/icon-32.png`、`icon-180.png`、`icon-192.png`、`icon-512.png`(アプリのアイコン) | このリポジトリの `images/tiles.png`(上流の画像)から作った。外の素材は使っていない | 上流と同じ(GPLv3 と追加条件) | 2026-12-30 |
| `fonts/PixelMplus12-OldCity-Regular.woff2`、`PixelMplus12-OldCity-Bold.woff2`(ドットの字体) | PixelMplus12 2013.0602 の Regular と Bold。https://github.com/itouhiro/PixelMplus のコミット d89b95f04eeb95bf98bb09cb9234a2f99d186df5。Copyright (C) 2013 itouhiro、Copyright (C) 2002-2013 M+ FONTS PROJECT | M+ FONT LICENSE。全文は `fonts/PixelMplus-LICENSE.txt` | 2026-12-30 |
| `art/gifts/placeholder/` の9枚と、それを組み込んだ `images/tiles.png` のタイル 414〜422、870〜878、956〜1018(プレゼントの建物の仮の絵) | `scripts/art/build_placeholders.py` が描いた。外の素材は使っていない。上書きした番号には、上流の、どこからも使われていない絵(教会と古い爆発)があった。414〜422 は、2027-01-01に上流の教会の絵へ戻した | GPLv3 と追加条件(このリポジトリと同じ) | 2026-12-30 |
| `art/gifts/placeholder/` の `bank.png`、`casino.png`、`crab-statue.png` と、それを組み込んだ `images/tiles.png` のタイル 1024〜1050(プレゼントの建物の仮の絵)。画像は下へ32画素伸ばし、残りの 1051〜1087 は1色の空きタイル | `scripts/art/build_placeholders.py` と `extend.py` が作った。外の素材は使っていない | GPLv3 と追加条件(このリポジトリと同じ) | 2026-12-31 |
| `art/gifts/accepted/mayor-house.png` と、それを組み込んだ `images/tiles.png` のタイル 956〜964(プレゼントの建物「市長公邸」の絵。仮の絵を置き換えた) | 持ち主が Antigravity 経由で Gemini に依頼して作った絵の案 c。ブランチ `art/gifts-1` のコミット 0888219。記録は `art/gifts/incoming/mayor-house/NOTES.md`(描画プログラムと文字の並びから作り、画像生成モデルと外部の画像素材は使っていない、との記載)。縁取りは `scripts/art/install.py` が描いた | GPLv3 と追加条件(このリポジトリと同じ)。利用条件に問題が無いことは、持ち主が2026-12-31に確認した | 2026-12-31 |
| `sounds/` の `a.wav`、`boing.wav`、`e.wav`、`o.wav`、`oop.wav`、`rumble.wav`、`sorry.wav`、`uhuh.wav`、`explosion-high.mp3`、`explosion-low.mp3`、`heavytraffic.mp3`、`honkhonk-high.mp3`、`honkhonk-low.mp3`、`honkhonk-med.mp3`、`monster.mp3`、`siren.mp3`(効果音) | https://github.com/SimHacker/micropolis のコミット c1ba672d6d9afbba50658fbc33da7f2d59ad0d29、`micropolis-activity/res/sounds/`。WAV の8個は変換せず、そのまま使う。MP3 の8個は、同じ名前の WAV を ffmpeg で MP3(48kbps)に変換した(ほかの加工は無い)。取り出し方、変換のコマンド、元のファイルの SHA-256 は `scripts/sounds/`。Copyright (C) 1989 - 2007 Electronic Arts Inc. | GPLv3(またはそれ以降)と追加条件。追加条件の文は、このリポジトリの `LICENSE` と同じ。引用は `sounds/LICENSE.txt` | 2026-12-31 |
| `art/gifts/accepted/library.png` と、それを組み込んだ `images/tiles.png` のタイル 965〜973(プレゼントの建物「図書館」の絵。仮の絵を置き換えた) | 持ち主が Antigravity 経由で Gemini に依頼して作った絵の案 a(作り直した後の版)。ブランチ `art/gifts-1` のコミット 273ef15。記録は `art/gifts/incoming/library/NOTES.md`。縁取りは `scripts/art/install.py` が描いた | GPLv3 と追加条件(このリポジトリと同じ)。利用条件に問題が無いことは、持ち主が2026-12-31に確認した | 2026-12-31 |
| `art/gifts/accepted/` の `zoo.png`、`police-hq.png`、`fire-hq.png`、`amusement-park.png`、`expo.png`、`monument.png`、`clock-tower.png`、`bank.png`、`casino.png`、`crab-statue.png` と、それを組み込んだ `images/tiles.png` のタイル 974〜1018、870〜878、1051〜1059(時計塔。2027-01-01までは 414〜422)、1024〜1050(プレゼントの建物10種類の絵。仮の絵を置き換えた) | 持ち主が Antigravity 経由で Gemini に依頼して作った絵。ブランチ `art/gifts-1` のコミット 4787b6c。採用した案は、動物園 c、警察本部 c、消防本部 b、遊園地 c、博覧会場 c、記念塔 c、時計塔 c、銀行 a、カジノ b、カニの像 a。記録は `art/gifts/incoming/<ID>/NOTES.md`。縁取りは `scripts/art/install.py` が描いた | GPLv3 と追加条件(このリポジトリと同じ)。利用条件に問題が無いことは、持ち主が2026-12-31に確認した | 2026-12-31 |
| `art/gifts/accepted/bank.png` と、それを組み込んだ `images/tiles.png` のタイル 1024〜1032(銀行の絵。Gemini の案 a を置き換えた) | このリポジトリの作業で、Claude(Anthropic の AI)が、元のタイルの描き方を調べたうえで、スクリプト `scripts/art/trial/draw_bank_b.py` で描いた絵(`art/gifts/trial/bank/bank-opus-b.png`)。持ち主が2027-01-01に採用を決めた。記録は `docs/art-trial-bank.md`。縁取りは `scripts/art/install.py` が描いた | GPLv3 と追加条件(このリポジトリと同じ) | 2027-01-01 |
| `art/gifts/accepted/casino.png` と、それを組み込んだ `images/tiles.png` のタイル 1033〜1041(カジノの絵。Gemini の案 b を置き換えた) | このリポジトリの作業で、Claude(Anthropic の AI)が、元のタイルの描き方を調べたうえで、スクリプト `scripts/art/trial/draw_casino_b.py` で描いた絵(`art/gifts/trial/casino/casino-opus-b.png`)。持ち主が2027-01-01に採用を決めた。記録は `docs/art-trial-casino.md`。縁取りは `scripts/art/install.py` が描いた | GPLv3 と追加条件(このリポジトリと同じ) | 2027-01-01 |
| `art/school/school-a.png` と、それを組み込んだ `images/tiles.png` のタイル 414〜422(学校の絵。元のゲームの教会の絵を置き換えた。元の教会は、このゲームでは学校として見せる) | このリポジトリの作業で、Claude(Anthropic の AI)が、元のタイルの描き方を調べたうえで、スクリプト `scripts/art/trial/draw_school_a.py` で描いた絵。持ち主が2027-01-01に採用を決めた。記録は `docs/art-school.md` | GPLv3 と追加条件(このリポジトリと同じ) | 2027-01-01 |
| `art/gifts/accepted/` の `large-park.png`、`windmill.png`、`station.png` と、それを組み込んだ `images/tiles.png` のタイル 1060〜1086(大きな公園 1060〜1068、風車 1069〜1077、駅 1078〜1086。空きだった番号) | このリポジトリの作業で、Claude(Anthropic の AI)が、元のタイルの描き方を調べたうえで、スクリプト `scripts/art/trial/draw_large_park_a.py`、`draw_windmill_b.py`、`draw_station_b.py` で描いた絵(`art/gifts/trial/` の `large-park/large-park-opus-a.png`、`windmill/windmill-opus-b.png`、`station/station-opus-b.png`)。持ち主が2027-01-01に採用を決めた。記録は `docs/art-large-park.md`、`docs/art-windmill.md`、`docs/art-station.md`。縁取りは `scripts/art/install.py` が描いた | GPLv3 と追加条件(このリポジトリと同じ) | 2027-01-01 |
| `images/tool-pictures.png` の左から16列(PC 向けの画面の道具の絵。上の段がふだん、下の段が選択中。計32枚) | https://github.com/SimHacker/micropolis のコミット c1ba672d6d9afbba50658fbc33da7f2d59ad0d29、`micropolis-activity/images/` の `ic*.xpm`。XPM を PNG に変換し、1枚に並べた(画素は変えていない)。取り出し方と元のファイルの SHA-256 は `scripts/tool-pictures/`。Copyright (C) 1989 - 2007 Electronic Arts Inc. | GPLv3 以降と追加の条件(このリポジトリの `LICENSE` と同じ)。配るものには `images/tool-pictures-LICENSE.txt` を付ける | 2027-01-01 |
| `images/tool-pictures.png` の右の2列(プレゼントと埋立地の絵。計4枚) | このリポジトリで描いた(`scripts/tool-pictures/drawn.py`。画像生成は使っていない)。枠と色づかいは上の元の絵に合わせた。描き方は `docs/art-tool-pictures.md` | GPLv3 と追加の条件(コードと同じ) | 2027-01-01 |
| 採用しなかった絵の案。`art/gifts/incoming/` の12フォルダの PNG と `source/`、`art/gifts/trial/` のうち採用した5枚を除く5枚、`art/school/school-b.png`。サイト(`dist/`)には入らない | `incoming/` は、持ち主が Antigravity 経由で Gemini に依頼して作った絵(採用した案の元もここにある)。各フォルダの `NOTES.md` に、描画プログラムで作り、画像生成モデルと外部の画像素材は使っていないとある。`trial/` と `school-b.png` は、Claude(Anthropic の AI)がスクリプト `scripts/art/trial/` で描いた。記録は `docs/art-*.md` | GPLv3 と追加条件(このリポジトリと同じ) | 2026-12-31〜2027-01-01 |
| 文書の中の画像。`docs/art-brief/reference/`、`docs/design/mockups/`、`docs/design/pc-ui-mock/`。サイト(`dist/`)には入らない | このゲームの画像と画面から作った。`reference/` は `scripts/art/build_refs.py` が `images/tiles.png` から作ったもの。ほかの2つの作り方は、それぞれの `NOTES.md` と `README.md` にある | 上流と同じ(GPLv3 と追加条件) | 2026-12-30〜2027-01-01 |

### ドットの字体の加工とライセンス

- 加工: 輪郭の点を12分割の格子にそろえた(形は同じ)。文字を ASCII、JIS X 0208 の記号とかな、半角かな、第一水準の漢字に絞った。U+2212(−)に半角のハイフン、U+301C(〜)に U+FF5E の形を当てた。WOFF2 に変換した。手順と、元のファイルの SHA-256 は `scripts/fonts/README.md` にある。
- 改変版であることは、字体の中の名前と説明、`fonts/PixelMplus-LICENSE.txt`、このゲームの「このゲームについて」に書いた。
- ライセンスの条件: 使用、複製、改変の有無を問わない配布、商用と非商用の利用を無制限に許可し、保証はしない。守るべき条件や追加の制限は無いので、GPLv3 と両立すると判断した。元の配布物の `LICENSE_E` と `LICENSE_J` を読んで確認した。

### アイコンの作り方

`images/tiles.png` は、16×16画素のタイルを横に32枚ずつ並べた画像である。Python の Pillow で次のとおりに作った。

1. 5×5タイル(80×80画素)の絵を組む。中央の3×3は商業地のタイル468〜476。上下の辺は横の道路(66)、左右の辺は縦の道路(67)、四隅は交差点(76)。
2. 中央を切り取り、画素をぼかさずに整数倍にする。180は60×60画素の3倍、192は64×64画素の3倍、512は64×64画素の8倍。
3. 32は、64×64画素を半分に縮小した(Lanczos)。
