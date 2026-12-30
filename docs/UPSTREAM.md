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
| (まだ無い) | | | |
