# 古い画面の処理の一覧

2026-12-30 作成、同日に最終の状態にした。古い画面(`classic.html`、入口は `src/micropolis.js`)が行っていた動作と、新しい画面での対応。すべての行が「済み」か「作らない」になったことを確かめてから、M4 で古い画面を消した。表の「場所」のファイルはもう無い(見るときは `git show 33efbd9:src/game.js` など)。

「作らない」のうち4つ(矢印キーと WASD の移動、デバッグの画面、冬の雪のタイル、地図全体の画像の保存)は、持ち主に確認中のまま、作らない前提で進めた。後で新しい画面に足すことはできる。

## 起動と開始画面

| 動作 | 場所 | 対応 |
|---|---|---|
| 画像を読み、タイルを1024枚に分ける。失敗したら埋め込みの画像(data URI)で再試行し、それも失敗したら案内 | `micropolis.js`、`tileSet.js` | M1 済み。1枚の画像から直接描くので分割は不要。失敗時は案内と再読み込みのボタン。埋め込みの画像はファイルを直接開く場合のためのもので、使わない |
| 地図を生成し、縮小図を見せる。「Generate another」で作り直す | `splashScreen.js`、`splashCanvas.js` | M3 済み(「別の地図にする」) |
| 「Load game」。保存が無ければ押せない | `splashScreen.js` | M1 済み(「続きから」) |
| 都市名(15文字まで、必須)と難易度(Easy、Medium、Hard)の入力 | `splashScreen.js`、`classic.html` | M3 済み。最初の資金は難易度で変えた(`docs/ui-m3.md`) |
| 画面が小さいと開始しない | `splashScreen.js`、`css/style.css` | 作らない(小さい画面が対象) |
| 最初に触れたときの警告 | `game.js`、`touchWarnWindow.js` | 作らない(タッチが対象) |
| 最初のお知らせ(WELCOME) | `game.js` `revealControls` | M2 済み(「Old City へようこそ」) |

## シミュレーションからの通知

| 通知 | 古い画面の反応 | 対応 |
|---|---|---|
| `FUNDS_CHANGED`、`DATE_UPDATED`、`POPULATION_UPDATED` | `infoBar.js` が数字を変える | M1 済み |
| `VALVES_UPDATED` | `rci.js` が需要の棒を描く | M1 済み |
| `CLASSIFICATION_UPDATED`、`SCORE_UPDATED` | `infoBar.js` が都市の区分と評点を変える | M3 済み(都市の状況) |
| 都市名 | `infoBar.js` が常に表示 | M3 済み(都市の状況) |
| `BUDGET_NEEDED` | 予算の画面を開き、閉じるまで時間を止める。確定で `doBudgetWindow()` | M3 済み(予算のシート) |
| `FRONT_END_MESSAGE` | `processFrontEndMessage`(次の節) | お知らせの帯は M2 済み。お祝いは M3 済み(シート)。災害時の小画面は、お知らせの帯から現場へ移動する形に置き換えた |
| `AUTOBUDGET_CHANGED` | 使っていない | M3 済み(通知は使わず、開くたびに値を読む)。資金が足りないと、シミュレーションが自動予算を「しない」に変える。予算のシートに書く |

## お知らせ(`game.js` の `processFrontEndMessage`、`notification.js`)

| 動作 | 対応 |
|---|---|
| 良い、悪い、中立の3種類に分けて色を変える(`text.js`) | M2 済み(災害と事故を加えて4種類) |
| 30秒で消える。新しいものが前のものを置き換える | M2 済み(5秒。災害と事故は12秒。読む時間を残してから置き換える) |
| 場所のあるお知らせを押すと、そこへ移動する | M2 済み(怪獣と竜巻は、押した時点の位置へ移動する) |
| 災害のお知らせの後20秒間は、良いお知らせと中立のお知らせを出さない | M2 済み |
| 町、市、首都、大都市、巨大都市に初めて達したときのお祝いのダイアログ(1回ずつ) | M3 済み |
| 過去のお知らせ(古い画面には無い) | M3 済み(お知らせの履歴) |
| 災害時の小画面。`showable` は場所を映し、`trackable` は乗り物や怪獣を追う(`SPRITE_MOVED`、`SPRITE_DYING`)。消えて10秒後に閉じる。閉じるボタンあり(`monsterTV.js`) | 作らない(M3 の指示で決定)。お知らせの帯を押すと現場へ移動する |

注意する点:

- お祝いを出したかどうかは保存されない。再開の直後は、シミュレーションの前回の人口が0なので、同じお知らせがもう一度出る。M2 で、達した段階を `screen.milestones` として保存し、出し直さないようにした。M3 のお祝いも同じ値を使える(`city.ts` の `isNews` を通ったものだけが届く)。
- `HEAVY_TRAFFIC` の識別子の文字列が `FUNDS_CHANGED` と同じ("Total funds has changed"。`src/messages.ts`)。お知らせの文言を識別子で引くときに、`FUNDS_CHANGED` の文言を誤って当てないようにする。
- 電力不足のお知らせは、シミュレーションの側で2分に1回に制限されている。

## 地図と操作

| 動作 | 場所 | 対応 |
|---|---|---|
| タイル、タイルの動き、電気の無い区画の点滅を描く | `gameCanvas.js`、`animationManager.js` | M1 済み |
| 終わった爆発の跡をがれきに変える(地図を書き換える) | `animationManager.js` | M1 済み(`tileAnimator.ts`) |
| 乗り物などのスプライトを描き、動かす | `gameCanvas.js`、`game.js` `commonAnimate` | M1 済み(毎秒60回に固定) |
| 矢印キーと WASD で移動、Esc で道具を外すかダイアログを閉じる | `inputStatus.js`、`game.js` `handleInput` | 作らない(持ち主に確認中)。対象は iPhone |
| 道具の枠を出す。3×3以上は中心の1マス左上から | `gameCanvas.js` `_processMouse`、`mouseBox.js` | M2 済み |
| 16個の道具。押すと建設、道路などはなぞって連続 | `inputStatus.js`、`game.js` `handleTool`、`gameTools.js` | M2 済み(操作は案1) |
| 建設の結果(資金不足、整地が必要)を文字で出す | `game.js` `handleTool` | M2 済み(建てる前に札に出す) |
| 一時停止中も建設できる | `game.js` `tick` | M2 済み |
| 調査。区画、人口密度、地価、犯罪、公害、成長の6項目 | `queryTool.js`、`queryWindow.js` | M2 済み(情報の札)。`queryTool.js` は値を返す形に直し、HTMLに書く部分は `queryWindow.js` に移し、M4 で消した |
| 冬の雪のタイル | `game.js` `onDateChange` | 作らない(持ち主に確認中)。元の画面でも呼び出しがコメントになっていて、動いていない。画像 `images/tilessnow.png` も消した |

## 進行、設定、保存

| 動作 | 場所 | 対応 |
|---|---|---|
| 時間を進める。ダイアログを開いている間は止める(乗り物は動き続ける) | `game.js` `tick` | M1 済み。シートの間の停止は M3 済み(`City.setHeld`) |
| 一時停止と再開 | `game.js` `handlePause` | M1 済み |
| 速度(遅い、普通、速い) | `settingsWindow.js` | M3 済み(メニュー) |
| 自動予算、自動整地、災害の有無 | `settingsWindow.js`、`game.js` | M3 済み(設定) |
| 保存のボタンと「Game Saved!」 | `saveWindow.js` | M1 済み(自動保存に置き換え。ボタンは作らない) |
| 保存に失敗したとき | (古い画面には無い) | M4 済み(お知らせの行、メニュー、開始画面) |

## ダイアログ

| 画面 | 内容 | 対応 |
|---|---|---|
| 予算(`budgetWindow.js`) | 税収、収支、前の資金、今の資金、道路と消防と警察の配分(0〜100%)、税率(0〜20%)、Reset、Cancel、OK。OK で配分と税率を反映し、`BUDGET_NEEDED` への応答なら `doBudgetWindow()`、それ以外は `updateFundEffects()` | M3 済み |
| 評価(`evaluationWindow.js`) | 支持率、問題(最大4つ)、人口、増減、資産、区分、難易度、評点、評点の増減 | M3 済み(都市の状況) |
| 災害(`disasterWindow.js`) | 怪獣、火災、洪水、墜落、炉心溶融、竜巻、なし | M3 済み(「なし」は閉じる操作) |
| 画像の保存(`screenshotWindow.js`、`screenshotLinkWindow.js`) | 見えている範囲か地図全体を画像にし、リンクを出す | 作らない(持ち主に確認中)。iPhone ではスクリーンショットで足りる。地図全体の画像は代わりが無い |
| デバッグ(`debugWindow.js`、`?debug=1`) | 資金を足す、FPS、調査の生の値 | 作らない(持ち主に確認中)。確認には `window.oldCity`(`?debug=1`)を使う |

予算の Cancel の注意: 元の画面では、年次の要求で開いた予算を Cancel すると、`awaitingValues` が残って時間が進まない。新しいシートでは、閉じる操作をどれも「今の設定で承認」にした。

元の `rci.js` は商業の棒の高さを住宅と同じ範囲(2000)で描いている。新しい画面では商業も実際の範囲(1500)で描く。

## その他

| 動作 | 対応 |
|---|---|
| About と GitHub へのリンク | About は M1 済み。GitHub は About の中にある |
| 改変版の明記、商標表示、ビルドの番号(下の帯) | M4 済み(About とライセンスのページの下) |
| JavaScript が無効なときの案内 | M1 済み |
