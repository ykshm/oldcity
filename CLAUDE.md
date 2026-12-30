# CLAUDE.md

このリポジトリで作業する Claude Code への常設の指示。毎回読み込まれるので短く保つ。進捗と調査結果はここに書かず `docs/` に書く。

## 目的

初代シムシティのGPL公開版を移植した micropolisJS を元に、スマホのブラウザで遊べる版を作る。シミュレーションの規則は変えない。画面と操作をスマホ向けに作り直す。リポジトリもサイトも公開する。

対象の端末は iPhone。動作確認は iPhone の Safari を基準にする。

## このリポジトリ

- https://github.com/graememcc/micropolisJS を元にする。GitHub のFork機能は使わず、上流のコミット f13a162(2025-07-13)までの履歴を取り込んだ(`docs/UPSTREAM.md`)。
- TypeScriptとJavaScriptで約1万3千行(`src/` に90ファイル)。jQueryを使う。ビルドはwebpack。
- `npm run build` で `dist/` に出力する。
- ビルド時に `git log -1 --pretty=format:'%h' main` を実行する(`webpack.config.js` の `getBuildId`)。`main` ブランチが無い環境ではビルドが失敗する可能性がある。Cloudflare Pagesのプレビュービルドで失敗する場合は、ここを直す。
- タッチに関係する処理は `src/touchWarnWindow.js`、`src/inputStatus.js` などにある(内容は未確認)。
- 持ち主が公開中の元の版( https://www.graememcc.co.uk/micropolisJS )をスマホで開いた結果、そのままでは操作が難しく、画面の大幅な改修が必要と判断した。

## 守る条件

1. 編集・作成・削除はこのリポジトリの中だけで行う。`~/.claude/`、シェルの設定、環境変数、グローバルインストールには触れない。必要な道具は `tools/` に置き、`.gitignore` に入れる。
2. ライセンスを守る(2026-12-30に `LICENSE`、`README.md`、`MicropolisPublicNameLicense.md` を読んで確認した内容)。
   - コードはGPLv3で、EAの追加条件が付く。`LICENSE`、`COPYING`、`MicropolisPublicNameLicense.md`、`name_license.html`、各ファイル冒頭の著作権表示を消さない。
   - 「SimCity」などEAの商標を、名前、画面、説明文に使わない。EAやMaxisと関係があるように書かない。
   - 改変版であることを、aboutページとREADMEに明記する。元のプログラムと名乗らない。
   - ゲームの表示名は、持ち主が決めた独自の名前にする。「Micropolis」を、リポジトリ名、ドメイン名、サブドメイン名、ゲームの表示名に使わない。接頭辞や接尾辞を付けた形も使わない。
   - 由来の説明で「Micropolis」に触れる箇所には、次の表示を残す。リンク先は https://www.micropolis.com
     "Micropolis is a registered trademark of Micropolis Corporation (Micropolis GmbH) and is licensed here as a courtesy of the owner under the Micropolis Public Name License."
   - 広告や課金を入れない。
   - 新しく入れる画像、音、フォント、ライブラリは、GPLv3と両立するライセンスのものだけにする。出所とライセンスを `docs/UPSTREAM.md` に記録する。
3. 上流( graememcc/micropolisJS )へのpush、issue、プルリクエストを、持ち主の指示なしに出さない。
4. Cloudflareの管理画面の操作は持ち主が行う。
5. 秘密情報(トークン、パスワード)をコミットしない。公開リポジトリなので、持ち主の個人情報(本名、メールアドレス、勤務先など)をファイルやコミットメッセージに書かない。
6. 作業はブランチで行う。mainへのマージは持ち主の了承を得てから行う(mainは公開サイトに反映される)。

## 分担(週間制限の節約のため)

- **主の会話(Fable)**: 計画、判断、作業役への指示、結果の確認、持ち主への報告だけを行う。大きなファイルを自分で読まない。長いログを自分の会話に貼らない。
- **作業役(Opus)**: 調査、実装、ビルド、動作確認を行う。`.claude/agents/` に定義したサブエージェントを使う。
- 作業役への指示には、目的、対象のパス、完了の条件、報告の形式を書く。
- 作業役の報告は、結論、変更したファイルのパス、未解決の点を、合わせて400字以内で返す。詳細は `docs/` のファイルに書かせる。
- 区切りごとに `docs/PROGRESS.md` を更新する。新しい会話が、これを読めば再調査なしで続きから始められる状態にする。
- `CLAUDE_CODE_SUBAGENT_MODEL` は設定しない(定義ファイルの指定より優先されるため)。

## 持ち主への報告の書き方

日本語で書く。短く、結論を先に書く。比喩や装飾を使わず、字義どおりに書く。造語を使わない。持ち主の言い方が不正確なときは訂正する。

## 公開先(Cloudflare Pages)

- ビルドコマンドは `npm run build`、出力フォルダは `dist`。
- 1ファイル25MiBまで。
- 持ち主が行う作業は、Pagesプロジェクトの作成とGitHubの接続、独自ドメイン(サブドメイン)の追加の2つ。

## RS(Reticulating Splines)について

シムシティ2000の再実装( https://github.com/Realm667/Reticulating-Splines )。2026-12-30に調査した。このリポジトリでは扱わない。着手する場合は、RSをForkした別のリポジトリで、持ち主の指示を受けてから行う。

- 持ち主の要件: 対象は iPhone のブラウザ。対戦は不要。BGMは不要。効果音は可能なら入れる。原作にあった機能だけでよい(拡張機能、スクリプト、クラウド保存は不要)。
- 効果音はWAVが30個(約7.6MB、`packs/standalone-audio/sound`)。Godot標準の音声再生で鳴らしていて、Rustの音の部品には依存していないように見える(`game/src/audio/controller/effects.gd`)。
- Godot 4.7製。シミュレーション、描画、音、ファイル形式、スクリプトの5つがRustのネイティブ部品(GDExtension)。GDScript約15万行、Rust約11万行。
- 上の要件なら、音とスクリプトの部品、通信、音源ファイル(約83MB)は外せる。残る素材は約70MB(音源を除く本体の素材が約54MB、画像の差し替え素材が約17MB)。
- 残る課題は3つ。(1) シミュレーション、描画、ファイル形式の3部品をWeb用にビルドすること。Web用の設定は無く、godot-rustのWeb対応は実験的な扱い。(2) RustとGDScriptの両方でスレッドを使っていること。スマホ向けには単一スレッドへの作り直しが必要。(3) スマホのブラウザでの描画とメモリ。
- 進める場合は、小さい実験から順に行い、失敗した時点で止める。

## 最初の作業

段階0が終わったら、この節を「現在の状況は `docs/PROGRESS.md` を読む」の1行に置き換える。

### 段階0: 準備と調査(コードの改修はしない)

1. `.claude/agents/` に作業役を2つ作る。frontmatter は次の形にする。

   ```
   ---
   name: investigator
   description: リポジトリのコードを調査し、結果を docs/ に書いて短く報告する
   model: opus
   ---
   (調査の進め方と報告の形式を書く)
   ```

   ```
   ---
   name: implementer
   description: 指示された範囲の実装、ビルド、動作確認を行い、短く報告する
   model: opus
   ---
   (実装の進め方と報告の形式を書く)
   ```

2. 持ち主に次の2点を確認する。
   - 表示言語(英語のままか、日本語にするか)
   - ゲームの表示名(条件2の制約を伝えた上で決めてもらう)
3. ビルドの確認。`npm ci`、`npm run build`、`npm test` が通るかを確かめる。
4. 調査。次を `docs/mobile-ui-survey.md` に書く。
   - 画面の構成(`index.html`、`css/`)と、小さい画面で崩れる箇所
   - 入力処理のうち、マウスを前提にしている箇所
   - 地図の描画、スクロール、拡大縮小の仕組み
   - 保存の方法と保存先
   - スマホで操作できない原因の一覧と、直す順番の案
5. 持ち主に報告する。段階1の計画を示し、了承を得る。

### 段階1: スマホ向け画面

- 最初に、表示名の変更と、条件2の表示(改変版の明記、由来、商標表示)を行う。
- 画面の案を2〜3個示し、持ち主が選んでから実装する。
- 要件:
  - 縦持ちで使える。タッチで建設、スクロール、拡大縮小ができる。
  - 道具の選択が、指で押せる大きさになっている。
  - 予算や評価の画面が、小さい画面で読める。
  - ブラウザ内に保存し、続きから再開できる。

### 後の候補(着手前に持ち主に確認する)

- 目標つきの遊び方(例: 期限内に人口の目標を達成するシナリオ)。
- 日本語表示。
- 効果音。micropolisJS には音のファイルも再生の処理も無い。MicropolisCore( https://github.com/SimHacker/MicropolisCore )の `content/micropolis/sounds` に音のファイルがある。使う前にライセンスを確認する。
