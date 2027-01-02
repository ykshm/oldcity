# 公開の前の点検

2027-01-02。作業ブランチ `claude/loving-dijkstra-ef79ru` の 673cef3 を調べ、説明文などを直した。main への取り込みはしていない。

「問題なし」は、根拠の欄に書いた方法で調べた範囲で見つからなかったという意味である。法律の専門家による確認ではない。

## 結論

取り込みを止める問題は見つからなかった。点検のときに残っていた、プレゼントの初期値をコードで有効に変える作業は済んだ(下の「説明文」)。取り込みの前に持ち主が決めることは、最後の節にまとめた。

## 説明文

| 項目 | 結果 | 根拠の場所 |
|---|---|---|
| `README.md`、`about.html` の「変えたこと」 | 直した。PC 向けの画面、範囲の撤去、地震、学校、乗り物、がれき、プレゼント、絵を足した | `docs/ui-desktop.md`、`docs/ui-area-bulldoze.md`、`docs/simulation-fixes.md`、`docs/design/gifts.md`、`docs/UPSTREAM.md` |
| `docs/PROGRESS.md` の古い記述 | 直した。下の「PROGRESS の直し」 | `docs/PROGRESS.md` |

「変えたこと」は、次のとおりに分けた。

| 内容 | 分け方 | 根拠 |
|---|---|---|
| 交通、犯罪、延焼、病院、火災、墜落、乗り物 | 元の規則に合わせた修正 | `docs/simulation-fixes.md` |
| 地震 | 元の規則に合わせた修正。上流では呼び出しがコメントになっていて起きなかった | 同じ文書の「地震」 |
| 学校 | 建つ処理は元の教会のもので、元の規則に合わせた修正。「学校」という名前と絵はこの版のもの | 同じ文書の「教会(学校)」、`docs/art-school.md` |
| 最初の資金 | 元の規則と同じ額 | `docs/PROGRESS.md` の「M3 で決まったこと」 |
| がれきを残さない | この版で足した規則。撤去の道具は元のままで、画面の側が続けて片付ける | `docs/ui-area-bulldoze.md` の「決めた点」 |
| プレゼント | 元のゲームの公開版に無い、この版で足した規則。初めから有効で、設定で無効にできる | 持ち主の決定(2027-01-02)。コードも対応済み(次の行) |

**残っていた点(済み)**: 点検のときは、プレゼントの初期値がコードではまだ無効で、説明文と食い違っていた。2027-01-02 にコードの初期値を有効に変え、`README.md` と `about.html` の「初めから有効で、設定で無効にできる」と合った。内容は `docs/design/gifts.md` の「初めから有効にしたこと」。

## ライセンス(`CLAUDE.md` の「守る条件」2)

| 項目 | 結果 | 根拠の場所、調べ方 |
|---|---|---|
| `LICENSE`、`COPYING`、`MicropolisPublicNameLicense.md` がある | 問題なし | 3つとも f13a162 から変わっていない |
| `name_license.html` がある | 問題なし | 変えたのは周りの見た目と案内だけで、許諾の文は残っている |
| `dist/` から辿れる | 問題なし | ゲームのメニュー「このゲームについて」→ `about.html` → `LICENSE.txt`、`COPYING.txt`、`name_license.html`、字体、音、道具の絵のライセンス。ブラウザですべて開けた。`MicropolisPublicNameLicense.md` はサイトに出ず、同じ文の `name_license.html` が代わりになる |
| ファイル冒頭の著作権表示 | 1件直した | `index.html` で、上流の表示が短い文に置き換わっていた。元の表示を戻した(コメントなので画面は変わらない)。残っている上流の `src/` のファイルは、冒頭のコメントが f13a162 と1字も違わない |
| ファイルごと削除したもの | 問題なし | 下の一覧 |
| この版で足したファイルの表示 | 問題なし | `src/`、`css/`、`e2e/`、`scripts/`、足した `test/` には、改変版であることとライセンスの表示がある。表示が無いのは、上流の時点から無い `test/` の7つと `webpack.config.js`、`jest.config.cjs`、見本の `docs/design/pc-ui-mock/` の HTML |
| 改変版の明記、元のプログラムと名乗らない | 問題なし | `README.md` の冒頭、`about.html` の冒頭と下、`name_license.html` の下 |
| 改変した日付 | 問題なし | `README.md`、`about.html`(2026-12-30 から 2027-01-02) |
| 表示名に「Micropolis」を使わない | 問題なし | リポジトリ名、サイトのアドレス、題、`manifest.webmanifest`、`src/ui/strings.ts` |
| 「Micropolis」の商標の表示 | 問題なし | `README.md` の末尾、`about.html`、`name_license.html`。リンク先は https://www.micropolis.com |
| EA の商標の語: 画面、`index.html`、`about.html`、`README.md`、`manifest.webmanifest`、`dist/` | 問題なし | 文字列の検索。あるのは `LICENSE` の追加条件の中だけ(消してはならない文) |
| EA の商標の語: 作業用の文書 | 残った | `CLAUDE.md`、`docs/mobile-ui-survey.md` の2行、`docs/design/gifts-survey.md`(参考にしたサイトのアドレス)。サイトには出ないが、リポジトリでは読める。遊ぶ人への説明文ではなく、作業の記録である |
| 家庭用ゲーム機の商標の語 | 残った | `docs/PROGRESS.md` の2行、`docs/design/gifts-survey.md`、`docs/font-and-animation-survey.md` の1行。画面、`about.html`、`README.md` には無い |
| Electronic Arts との関係 | 問題なし | `about.html` の「由来と著作権者」に、無関係で承認も受けていないとある |
| 広告、課金 | 問題なし | `src/`、`css/`、HTML の検索 |
| 外部への通信 | 問題なし | `src/` で読み込むのは同じサイトの画像と音だけ。Chromium で開始画面を開き、外部への要求は0件。ゲームの途中の通信は測っていない |
| ライブラリ | 問題なし | 足したものは無い。jQuery を消したので、`package.json` の `dependencies` は無い |
| 画像、音、字体の記録 | 直した | ゲームで使うものは、すべて `docs/UPSTREAM.md` にあった。抜けていたのは、採用しなかった絵の案と、文書の中の画像。`NOTES.md` と `docs/art-*.md` に記録があるので、2行足した。根拠の無いものは無い |

内部の文字列に `Welcome to micropolisJS`(`src/messages.ts` の93行)が残っている。お知らせを見分けるための値で、画面には「Old City へようこそ」と出る。直していない。

### ファイルごと削除したもの(f13a162 と比べて)

- 表示が付いていたもの: `css/style.css`、`css/FONT_LICENSE.markdown`(字体 `css/chunk.woff` のライセンス。字体も消した)。`src/` の `budgetWindow.js`、`congratsWindow.js`、`debugWindow.js`、`disasterWindow.js`、`evaluationWindow.js`、`game.js`、`gameCanvas.js`、`infoBar.js`、`inputStatus.js`、`micropolis.js`、`modalWindow.js`、`monsterTV.js`、`mouseBox.js`、`nagWindow.js`、`notification.js`、`queryWindow.js`、`rci.js`、`saveWindow.js`、`screenshotLinkWindow.js`、`screenshotWindow.js`、`settingsWindow.js`、`splashCanvas.js`、`splashScreen.js`、`tileSet.js`、`tileSetSnowURI.ts`、`tileSetURI.ts`、`touchWarnWindow.js`。
- 画像と字体: `css/chunk.woff`、`images/dirtbg.png`、`images/tilessnow.png`。

`jest.config.js` は `jest.config.cjs` に名前を変えた。新しい `src/ui/` に、消したファイルを写して直したものは無い(git の類似の判定を15%まで下げても、対応は出ない)。

## 個人情報と秘密

| 項目 | 結果 | 根拠の場所、調べ方 |
|---|---|---|
| 追跡しているファイルのメールアドレス | 問題なし | `docs/art-brief/README.md` と `README.en.md` の273行(使われない例のアドレス)、`sounds/LICENSE.txt` と `images/tool-pictures-LICENSE.txt`(元の著作権表示の連絡先)だけ |
| 電話番号、トークン、鍵 | 問題なし | 代表的な形(GitHub、AWS、Google、Slack、秘密鍵など)で検索して0件。足して後で消した行も調べた |
| コミットメッセージ(f13a162 より後) | 問題なし | アドレスは、共同作者の欄の noreply のものだけ |
| コミットの作成者の欄 | 持ち主の確認が要る | 作業のコミットは noreply のアドレス。main の最初のコミット(2abd2bf)には、持ち主の GitHub の表示名と、noreply のアドレスが入っている。既に公開されている |
| コミットメッセージの作業の会話のアドレス | 持ち主の確認が要る | 673cef3 までの172件の末尾に `Claude-Session:` の行がある。鍵ではない。ほかの人が開けるかは、その会話の共有の設定による(ここからは確かめられない)。既に公開されている |
| 画像、音 | 問題なし | 足した PNG に文字や撮影の情報は無い。MP3 にあるのは変換の道具の版だけ |

## 公開するサイト(`dist/`)

| 項目 | 結果 | 根拠の場所、調べ方 |
|---|---|---|
| 不要なもの | 問題なし | 38ファイル。`docs/`、`e2e/`、`tools/`、`art/`、`scripts/`、`test/`、ソースマップは出ていない |
| 大きさ | 問題なし | 全体で約1.1MB。最大は `src/app.js` の約400KB(上限は1ファイル25MiB) |
| 題、ホーム画面の設定、アイコン | 問題なし | 題、`apple-mobile-web-app-title`、`manifest.webmanifest` の2つの名前が Old City。アイコンは32、180、192、512の4つがある |
| JavaScript が無いとき | 問題なし | 「Old City を遊ぶには、…」と出る(Chromium で画像を見た)。このとき、`about.html` への入口は無い |
| プレビューの配置 | 問題なし | 673cef3 の Cloudflare Pages の結果は成功 |

### リンク

取り込み後に有効になるもの(指す先のファイルは、このブランチにある):

- `about.html` → `docs/simulation-fixes.md`、`docs/UPSTREAM.md`(`github.com/ykshm/oldcity/blob/main/` の下)
- `about.html` の「この版のソースコード」(https://github.com/ykshm/oldcity )は今も開けるが、取り込むまで main には `README.md` しか無い

同じサイトの中(開けた): `index.html`、`name_license.html`、`LICENSE.txt`、`COPYING.txt`、`fonts/PixelMplus-LICENSE.txt`、`sounds/LICENSE.txt`、`images/tool-pictures-LICENSE.txt`

`README.md` の中の、このリポジトリのファイルへのリンクは、すべて指す先がある。

外部(開けるかは調べていない):

- https://github.com/graememcc/micropolisJS 、その `/graphs/contributors`
- http://code.google.com/p/micropolis/ (上流の about にもあったもの)
- http://www.graememcc.co.uk
- https://www.micropolis.com
- https://github.com/itouhiro/PixelMplus
- https://github.com/SimHacker/micropolis

## PROGRESS の直し

- 直した: 「現在の段階」、実機確認の待ち、学校の絵、プレゼントの「未着手」、PC の「対象外」、push がまだという記述、`CLAUDE.md` の対象の端末、「未解決の点」。
- 「未解決の点」の作業役の定義の行は消した。定義は `.claude/agents/` にある。経過の記録で、未解決ではない。
- 残した: 途中の時点の記録(テストの件数、当時の未確認など)。`docs/ui-desktop.md` の実物の PC の一覧は、どれを持ち主が確かめたかの記録が無いので、そのままにした。

## main への取り込み方の案(実行していない)

今の関係: main の先頭は 2abd2bf(最初のコミット。`README.md` だけ)。`git merge-base origin/main HEAD` も 2abd2bf で、main にだけあるコミットは0。作業ブランチは main より、673cef3 の時点で494コミット進んでいる(上流の履歴322を含む)。**どちらの案でも force push は要らない。** main に保護の設定は無い。

### 案1: 早送りで進める(勧める)

```
git fetch origin
git push origin origin/claude/loving-dijkstra-ef79ru:main
```

- main が作業ブランチと同じコミットになる。取り込みのためのコミットは増えない。上流の履歴と作者の記録はそのまま残る。
- 公開するコミットが、プレビューで確かめたコミットと同じになる。
- main が先に進んでいた場合は拒否されるだけで、何も失われない。

### 案2: プルリクエストで取り込む

1. GitHub で、作業ブランチから main へのプルリクエストを作る。
2. Cloudflare Pages の結果が成功であることを見る。
3. 「Create a merge commit」で取り込む。

- 取り込みのコミットが1つ増え、いつ公開したかが残る。中身は作業ブランチと同じ。
- 「Squash and merge」と「Rebase and merge」は選ばない。上流の履歴と作者の記録が、まとめられるか書き換えられる。今の設定では、どちらも選べる状態にある。

### どちらの案でも、公開サイトに起きること

- main への push で Cloudflare Pages が本番のビルドを始め、成功すると https://oldcity.pages.dev に出る。今の本番のビルドは、`package.json` が無いため失敗している。
- GitHub のリポジトリの最初の画面が、この版の `README.md` になる。
- 保存した都市は、アドレスごとに別になる。**プレビューで遊んだ都市は、公開サイトには出ない。** 移すには、プレビューでファイルに書き出し、公開サイトで読み込む。ホーム画面のアイコンも、公開サイトで追加し直す。独自ドメインを後で付けるときも同じ。
- 問題が出たとき: Cloudflare Pages の画面で前の配置に戻せるのは、2回目の公開から(本番で成功した配置がまだ無いため)。1回目は、直したコミットを足して対応する。履歴を巻き戻す force push はしない。

## 持ち主の判断が要ること

1. 取り込みの了承と、案1か案2か。
2. 実機で見ていない点(`docs/PROGRESS.md` の「未解決の点」)を、公開の前に確かめるか。特に、iPhone でのファイルの書き出しと読み込みは、プレビューの都市を移すのに使う。
3. 作業用の文書に残る EA と家庭用ゲーム機の商標の語を、言い換えるか。`docs/design/gifts-survey.md` は、参考にしたサイトのアドレスにも入っている。
4. 公開済みのコミットに、GitHub の表示名と `Claude-Session:` の行があること。消すには履歴の書き換えと force push が要る。

## 確認の結果

直した後に実行した。

- `npm run build`: 成功(大きさの警告3件は以前から)。
- `npm test`: 40組 805件が成功。
- `node e2e/check.cjs`: 138件が成功。ほかの e2e は流していない(画面とコードは変えていないため)。
- `about.html` を幅390と1280で画像にして見た。横へのはみ出しは無い。同じサイトの中のリンクはすべて開けた。
- iPhone の実機、Safari、実物の PC では確かめていない。
