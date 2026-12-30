Old City
========

ブラウザで遊べる都市シミュレーションです。Graeme McCutcheon 氏の [micropolisJS](https://github.com/graememcc/micropolisJS) を改変した版であり、元のプログラムではありません。

iPhone の縦持ちとタッチ操作で遊べるように、画面と操作を作り直しています(作業中)。シミュレーションの規則は変えません。

## 元の版から変えたこと

改変の開始日は 2026-12-30 です。

- スマートフォン向けの画面と操作(作業中)
- 表示名を Old City に変更
- Tweetボタン、寄付の案内、外部フォントの読み込みを削除

広告と課金はありません。取り込んだ上流の版と、追加した素材の記録は [docs/UPSTREAM.md](docs/UPSTREAM.md) にあります。

## ビルド

Node.js と npm が必要です。

```
npm ci          # 依存のインストール
npm run build   # dist/ に出力
npm test        # テスト
```

## ライセンス

micropolisJS は、Micropolis を JavaScript と HTML5 に移植したものです。

コードのライセンスは GPLv3 で、追加の条件が付いています。条件を守って利用してください。全文は [LICENSE](LICENSE)(著作権表示と追加の条件)と [COPYING](COPYING)(GPLv3)にあります。コードには、次に示す Micropolis Public Name License も適用され、これも守る必要があります。

### [Micropolis Public Name License](MicropolisPublicNameLicense.md)

The name/term "MICROPOLIS" is a registered trademark of [Micropolis](https://www.micropolis.com) GmbH (Micropolis Corporation, the "licensor") and is licensed here to the authors/publishers of the "Micropolis" city simulation game and its source code (the project or "licensee(s)") as a courtesy of the owner.

## English

Old City is a modified version of [micropolisJS](https://github.com/graememcc/micropolisJS) by Graeme McCutcheon. It is not the original program. Modifications began on 2026-12-30; they rework the screens and controls for phones and leave the simulation rules unchanged.

micropolisJS is a port of Micropolis to JS/HTML5. The code is licensed under the GPLv3, with some additional terms - please be mindful of these. See [LICENSE](LICENSE) and [COPYING](COPYING). The code is additionally governed by the [Micropolis Public Name License](MicropolisPublicNameLicense.md); this too must be complied with.

"Micropolis is a registered trademark of [Micropolis Corporation (Micropolis GmbH)](https://www.micropolis.com) and is licensed here as a courtesy of the owner under the [Micropolis Public Name License](MicropolisPublicNameLicense.md)."
