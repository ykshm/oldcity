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

### アイコンの作り方

`images/tiles.png` は、16×16画素のタイルを横に32枚ずつ並べた画像である。Python の Pillow で次のとおりに作った。

1. 5×5タイル(80×80画素)の絵を組む。中央の3×3は商業地のタイル468〜476。上下の辺は横の道路(66)、左右の辺は縦の道路(67)、四隅は交差点(76)。
2. 中央を切り取り、画素をぼかさずに整数倍にする。180は60×60画素の3倍、192は64×64画素の3倍、512は64×64画素の8倍。
3. 32は、64×64画素を半分に縮小した(Lanczos)。
