# 進捗

新しい会話は、このファイルを読んで続きから始める。

## 現在の段階

段階0(準備と調査)の途中。コードの改修はまだ行っていない。

## 済んだこと(2026-12-30)

- 上流 micropolisJS の f13a162 を、作業ブランチ `claude/loving-dijkstra-ef79ru` に履歴ごと取り込んだ。詳細は `docs/UPSTREAM.md`。
  - このリポジトリは GitHub のFork機能で作られておらず、`README.md` だけの空の状態だった。そのため履歴の取り込みで代用した。
  - `README.md` は上流のものをそのまま置いている。段階1の最初に書き換える。
- `CLAUDE.md` をリポジトリに置いた。
- 作業役の定義を `.claude/agents/investigator.md` と `.claude/agents/implementer.md` に作った。
- `tools/` を `.gitignore` に入れた。
- ビルドの確認(Node 22.24.0、npm 10.9.9)。
  - `npm ci`: 成功。
  - `npm run build`: 成功。`dist/` は約1MB。webpackの警告が3件(バンドルの大きさに関するもの)。
  - `npm test`: 失敗。テストは1件も実行されていない。原因は上流の設定の不整合。`package.json` が `"type": "module"` なのに、`jest.config.js` が CommonJS の書き方(`module.exports`)になっている。未修正(段階0ではコードを改修しないため)。

## 持ち主が決めたこと(2026-12-30)

- 表示言語: 日本語にする。
- ゲームの表示名: Old City
- リポジトリ: GitHub のFork機能で作り直さず、履歴を取り込んだ今の形のまま進める。

## 進行中

- 調査(`docs/mobile-ui-survey.md`)。

## 次にやること

1. 調査の結果と、段階1の計画を持ち主に報告し、了承を得る。
2. 段階0が終わったら、`CLAUDE.md` の「最初の作業」の節を「現在の状況は `docs/PROGRESS.md` を読む」の1行に置き換える。

## 未解決の点

- `npm test` の設定の不整合を直すか(`jest.config.js` を `jest.config.cjs` に改名する案)。
- `webpack.config.js` の `getBuildId` は `main` ブランチを参照する。Cloudflare Pages のプレビュービルドで失敗するかは未確認。
- mainへの取り込み方。mainには現在 `README.md` だけがある。
