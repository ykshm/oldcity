Old City
========

ブラウザで遊べる都市シミュレーションです。Graeme McCutcheon 氏の [micropolisJS](https://github.com/graememcc/micropolisJS) を改変した版であり、元のプログラムではありません。

iPhone と PC のブラウザで遊べるように、画面と操作を作り直しました。iPhone 向けは縦持ちとタッチ、PC 向けはマウスとキーボードで操作します。

## 元の版から変えたこと

改変の開始日は 2026-12-30、最後に変えた日は 2027-01-02 です。

### 画面と操作

- スマートフォン向けの画面(縦持ち。タッチでの建設、移動、拡大縮小)
- PC 向けの画面(マウスとキーボード)。元のパソコン版に近い見た目で、全体の地図とグラフがある。どちらの画面にするかは自動で選び、設定でも変えられる([説明](docs/ui-desktop.md))
- 撤去を、長方形の範囲で指定できる
- 表示を日本語に変更
- 表示名を Old City に変更
- 自動保存と、続きからの再開(20の都市まで)。ファイルへの書き出しと読み込み
- ドットの字体を追加(設定で、なめらかな字体に切り替えられる)
- 効果音を追加(元のゲームの公開版の音。設定で消せる)
- 時間と乗り物の進む速さを、元の開発者による今のWeb版に合わせ、地図の絵の動きをそれより遅くした
- Tweetボタン、寄付の案内、外部フォントの読み込み、jQuery を削除

### 元のゲームの規則に合わせた修正

詳細は[修正の記録](docs/simulation-fixes.md)にあります。

- 移植の誤りで働いていなかった、交通、犯罪、火災の延焼、病院などを直した
- 上流の版では起きなかった地震が起きる
- 上流の版に無かった、元のゲームの教会が建つ処理を足した。画面では、この版で描いた絵で「学校」として見せる
- 火災、飛行機の墜落、飛行機やヘリコプターや列車などの動きを合わせた
- 最初の資金が難易度で変わる(元のゲームと同じ額)

### この版で足した規則

- 撤去した建物のがれきを残さず、続けて片付ける。片付けの費用は1マス$1([説明](docs/ui-area-bulldoze.md))
- プレゼント: 条件を満たすと、特別な建物や埋立地をもらえる。元のゲームの公開版には無い。初めから有効で、設定で無効にできる([仕様](docs/design/gifts.md))

### 絵

- 学校とプレゼントの建物の絵は、この版のために作ったもの。PC 向けの画面の道具の絵は、元のゲームの公開版から取り込み、プレゼントと埋立地の絵を描き足した。出所とライセンスは [docs/UPSTREAM.md](docs/UPSTREAM.md) にある

広告と課金はありません。取り込んだ上流の版と、追加した素材の記録は [docs/UPSTREAM.md](docs/UPSTREAM.md) にあります。

## ビルドとテスト

Node.js 22 と npm が必要です。

```
npm ci          # 依存のインストール
npm run build   # dist/ に出力
npm test        # テスト
```

`dist/` は静的なファイルだけなので、`python3 -m http.server --directory dist` などで配信すると遊べます。

画面の確認は、iPhone 相当の画面とタッチを Playwright の Chromium で再現して行います。Playwright は依存に入れていないので、別に用意してください。使い方は [e2e/README.md](e2e/README.md) にあります。

```
npm run build
node e2e/check.cjs
```

## フォルダの構成

| 場所 | 内容 |
|---|---|
| `src/` | シミュレーション、地図、建設の道具(上流のもの。プレゼントの規則などはこの版で足した) |
| `src/ui/` | 画面と操作(この版で新しく書いたもの) |
| `index.html`、`css/app.css`、`css/desktop.css` | ゲームの画面 |
| `about.html`、`name_license.html`、`css/pages.css` | 説明とライセンスのページ |
| `images/` | タイル、乗り物などの画像と、アイコン |
| `sprites/` | `images/sprites.png` の元になった画像(上流のもの。ビルドには使わない) |
| `sounds/` | 効果音と、その出所とライセンス |
| `fonts/` | ドットの字体と、そのライセンス |
| `art/` | 学校とプレゼントの建物の絵の元(サイトには入らない) |
| `scripts/` | 絵、音、字体を作る、または変換する道具(ビルドには使わない) |
| `test/` | テスト |
| `e2e/` | 画面の確認 |
| `docs/` | 文書 |

## 文書

| 文書 | 内容 |
|---|---|
| [docs/PROGRESS.md](docs/PROGRESS.md) | 進捗と、決まったこと |
| [docs/UPSTREAM.md](docs/UPSTREAM.md) | 上流の版と、追加した素材 |
| [docs/simulation-fixes.md](docs/simulation-fixes.md) | シミュレーションの移植の誤りの修正 |
| [docs/stage1-foundation.md](docs/stage1-foundation.md) | テスト、ビルド、保存の土台 |
| [docs/mobile-ui-survey.md](docs/mobile-ui-survey.md) | 改修前の画面の調査 |
| [docs/design/](docs/design/) | 画面の案、実装の計画、古い画面の処理の一覧 |
| [docs/design/gifts.md](docs/design/gifts.md) | プレゼントの仕様 |
| [docs/saves.md](docs/saves.md) | 都市の保存とファイル |
| [docs/ui-desktop.md](docs/ui-desktop.md) | PC 向けの画面 |
| [docs/ui-area-bulldoze.md](docs/ui-area-bulldoze.md) | 撤去の範囲の指定 |
| [docs/release-check.md](docs/release-check.md) | 公開の前の点検 |
| [docs/ui-m1.md](docs/ui-m1.md)、[ui-m2.md](docs/ui-m2.md)、[ui-m3.md](docs/ui-m3.md)、[ui-m4.md](docs/ui-m4.md) | スマートフォン向けの画面の実装の記録 |

## ライセンス

micropolisJS は、Micropolis を JavaScript と HTML5 に移植したものです。

コードのライセンスは GPLv3 で、追加の条件が付いています。条件を守って利用してください。全文は [LICENSE](LICENSE)(著作権表示と追加の条件)と [COPYING](COPYING)(GPLv3)にあります。コードには、次に示す Micropolis Public Name License も適用され、これも守る必要があります。

### [Micropolis Public Name License](MicropolisPublicNameLicense.md)

The name/term "MICROPOLIS" is a registered trademark of [Micropolis](https://www.micropolis.com) GmbH (Micropolis Corporation, the "licensor") and is licensed here to the authors/publishers of the "Micropolis" city simulation game and its source code (the project or "licensee(s)") as a courtesy of the owner.

## English

Old City is a modified version of [micropolisJS](https://github.com/graememcc/micropolisJS) by Graeme McCutcheon. It is not the original program. Modifications began on 2026-12-30. They replace the screens and controls with new ones for phones and for computers, in Japanese, and correct errors made in porting the simulation, to match the rules of the original game (see [docs/simulation-fixes.md](docs/simulation-fixes.md), in Japanese). Two rules are not in the original: bulldozed buildings leave no rubble, and the city is given special buildings for reaching certain goals, which can be turned off in the settings. Where the added pictures, sounds and font come from is in [docs/UPSTREAM.md](docs/UPSTREAM.md).

micropolisJS is a port of Micropolis to JS/HTML5. The code is licensed under the GPLv3, with some additional terms - please be mindful of these. See [LICENSE](LICENSE) and [COPYING](COPYING). The code is additionally governed by the [Micropolis Public Name License](MicropolisPublicNameLicense.md); this too must be complied with.

"Micropolis is a registered trademark of [Micropolis Corporation (Micropolis GmbH)](https://www.micropolis.com) and is licensed here as a courtesy of the owner under the [Micropolis Public Name License](MicropolisPublicNameLicense.md)."
