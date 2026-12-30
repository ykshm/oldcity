# 画面の確認

iPhone 相当の画面とタッチを Chromium で再現して、新しい画面を確かめる。Safari の代わりにはならない。

| ファイル | 内容 |
|---|---|
| `check.cjs` | 地図の操作、時間の進行、保存と再開、画面の大きさ、描画の速さ、他のページ |
| `construction.cjs` | 建設、情報の札、お知らせ |
| `sheets.cjs` | メニュー、予算、都市の状況、速度、災害、設定、履歴、新しい都市 |
| `common.cjs` | 上の3つに共通する部分(配信、タッチの再現、配置の検査) |

- Playwright が要る(このリポジトリの依存には入れていない。`NODE_PATH` などで `require('playwright')` が通る状態にする)。
- `npm run build` の後に `node e2e/check.cjs [画像の出力先]` 、`node e2e/construction.cjs [画像の出力先]`、`node e2e/sheets.cjs [画像の出力先]` を実行する。`dist/` を `python3 -m http.server` で配信し、終わると止める。
- 出力先を省くと画像は撮らない。別の場所のビルドを確かめるときは、環境変数 `DIST` にその場所を書く。
- 画面のアドレスに `?debug=1` を付けると、`window.oldCity` からゲームの状態を読める。確認にはこれを使う。
