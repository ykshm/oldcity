# 道具の絵の作り方

`images/tool-pictures.png`(PC 向けの画面のパレット)を作る。2027-01-01 に使ったもの。

元の絵は https://github.com/SimHacker/micropolis のコミット `c1ba672d6d9afbba50658fbc33da7f2d59ad0d29`、`micropolis-activity/images/` の XPM 32個。Copyright (C) 1989 - 2007 Electronic Arts Inc.、GNU GPL v3 以降と追加の条件。元の XPM はこのリポジトリに入れていない。

```sh
mkdir -p tools/original-ui && cd tools/original-ui
base=https://raw.githubusercontent.com/SimHacker/micropolis/c1ba672d6d9afbba50658fbc33da7f2d59ad0d29/micropolis-activity/images
for n in dozr qry wire road rail res com ind pol fire park stad coal nuc seap airp; do
  curl -fO "$base/ic$n.xpm" && curl -fO "$base/ic${n}hi.xpm"
done
cd ../..
python3 scripts/tool-pictures/build.py tools/original-ui
```

- Python 3 と Pillow が要る。元のファイルは SHA-256 で確かめ、違えば止まる。画素は変えない。
- 1枚は60×60のマスの左上に置く。上の段がふだん、下の段が選択中。並びは `build.py` の `TOOLS` と `src/ui/toolPictures.ts` で同じ。
- `xpm.py`: XPM を読む(Pillow はこの形の XPM を読めない)。
- `drawn.py`: 元に無い2種類(プレゼント、埋立地)の絵。画像生成は使っていない。描き方は `docs/art-tool-pictures.md`。

"Micropolis is a registered trademark of Micropolis Corporation (Micropolis GmbH) and is licensed here as a courtesy of the owner under the Micropolis Public Name License." (https://www.micropolis.com)
