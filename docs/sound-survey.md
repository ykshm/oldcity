# 効果音の調査(2026-12-31)

コードは変更していない。音は、聞いて確かめていない(環境に再生の手段が無い)。何の音かは、ファイル名と、元のソースでの使われ方から書いた。

**結論**

- 使える音がある。元のゲームの GPL 公開版に WAV が49個、合計約1.7MB ある。このリポジトリと同じ GPLv3 と EA の追加条件で、音のフォルダを名指しして公開されている。
- 必要なのは約16個。MP3 にすると約0.1MB、短い音だけ WAV のままにしても約0.2MB。
- 一番の制約は、iPhone の消音スイッチ(消音モード)が入っていると鳴らないこと。鳴らすことも可能だが、他のアプリの音楽を止めることになるので、勧めない。
- 一番の危険は、ホーム画面から開いたとき、裏に回して戻ると音が出なくなる WebKit の不具合の報告があること。実機で確かめる必要がある。

出典の略記: 「元C」は SimHacker/micropolis の `micropolis-activity/src/sim/`、「元Tcl」は同じく `micropolis-activity/res/micropolis.tcl`。どちらもコミット c1ba672d6d9afbba50658fbc33da7f2d59ad0d29(2026-12-17)。

## 1. 使える音の出所とライセンス

**結論: SimHacker/micropolis の `micropolis-activity/res/sounds/` の WAV を使う。ライセンスは問題ない。**

### 見つかった場所(確認済み)

| 場所 | 中身 | 使うか |
|---|---|---|
| SimHacker/micropolis `micropolis-activity/res/sounds/` | WAV 49個、1,697,683バイト | 使う。ライセンスの記述が一番はっきりしている |
| 同 `MicropolisCore/res/sounds/` | 上と同じ49個(中身の一致を確認) | 不要 |
| 同 `laszlo/micropolis/resources/sounds/` | MP3 11個、333,515バイト(128kbps)。`ExplosionHigh.mp3` と `ExplosionLow.mp3` は同じ中身。`FogHornLow.mp3` と `HonkHonkLow.mp3` も同じ中身 | 使わない。高低の爆発の区別が無い |
| 同 `micropolis-java/resources/sounds/` | WAV 14個。12個は上と同じ名前。`layzone.wav`(0.15秒)と `zombie-roar-5.wav`(1.07秒)はここだけにある | 後の2個は使わない。README とクレジットに出所の説明が見つからなかった |
| SimHacker/MicropolisCore(コミット adda441ef5e41b87f014e5a04fe75388129f1ef4、2026-12-30) `content/micropolis/sounds/` | MP3 55個、808,781バイト | 直接は使わない。`LICENSE` に、このフォルダがどのライセンスかの明記が無い |
| 上流の micropolisJS | 音のファイルは無い。取り込んだ全履歴に `.wav` `.mp3` `.ogg` `.m4a` `.au` は1件も無い | - |

### ライセンスの記述(引用)

`micropolis-activity/README` は、音のフォルダを対象に挙げている。

> The following copyright notice applies to the original source code of Micropolis (in src/sim/) as well as to the X11 Tk port of Micropolis (in res/*.tcl), and to all of the non-text files in this source code release, including: (中略) `res/sounds/*	Sounds played by the game`

> Copyright (C) 1989 - 2007 Electronic Arts Inc.

> either version 3 of the License, or (at your option) any later version.

続く "ADDITIONAL TERMS per GNU GPL Section 7" は、このリポジトリの `LICENSE` にある追加条件と同じ趣旨(商標の権利は与えない、著作権表示と条件を付ける、出所を偽らない)である。クレジット(`documentation/manual/credits.html`、MicropolisCore)では、音の担当は "Will Wright, Steve Hales, Don Hopkins" とある。

### 配布の条件(判断)

GPLv3 と同じ追加条件なので、このリポジトリで配布できる。行うこと:

- `sounds/` に説明のファイルを置き、出所、コミット、上の著作権表示(Electronic Arts Inc.)と追加条件、変換した事実を書く。このリポジトリの `LICENSE` の著作権表示は上流の作者のものなので、それだけでは足りない。
- `docs/UPSTREAM.md` の表に1行足す。about にも出所を書く。
- 元の WAV か、元の WAV から作り直せる手順(コミット、SHA-256、変換のコマンド)を `scripts/` に残す。
- 画面の文字に EA の商標を使わない。音のファイル名に商標は無い。

残る危険(推測): 音の一つ一つの録音の由来は書かれていない。README は「第三者の権利を侵害しないこと」を保証していない。これは、すでに使っている画像と同じ条件である。

### ファイルの一覧(取得済み)

`tools/sound-survey/` に取得した(`.gitignore` の対象。コミットしない)。MP3 の列は MicropolisCore の同じ名前のファイルの大きさ。「-」は、同じ名前が無く、大文字を含む別名(`Siren.mp3`、`Sorry.mp3`、`UhUh.mp3`、`Monster.mp3`、`HeavyTraffic.mp3`)で入っているもの。

| ファイル | 秒 | バイト | 形式(すべて1チャンネル) | MP3のバイト | 何の音か |
|---|---|---|---|---|---|
| `a.wav` | 0.10 | 4,338 | PCM 16bit 22.05kHz | 2,078 | 声「A」(道具) |
| `aaah.wav` | 1.19 | 52,380 | PCM 16bit 22.05kHz | 13,137 | 声「Aaah」 |
| `airport.wav` | 0.38 | 16,696 | PCM 16bit 22.05kHz | 5,313 | 道具の名前の読み上げ(英語) |
| `beep.wav` | 0.11 | 4,856 | PCM 16bit 22.05kHz | 2,312 | `res/*.tcl` に使用箇所なし(音の一覧の登録を除く) |
| `boing.wav` | 0.43 | 18,908 | PCM 16bit 22.05kHz | 5,885 | 一時停止と速度の変更 |
| `bop.wav` | 0.15 | 6,548 | PCM 16bit 22.05kHz | 2,522 | 短い打音 |
| `build.wav` | 0.42 | 18,780 | PCM 16bit 22.05kHz | 6,563 | 道具の名前の読み上げ(英語) |
| `bulldozer.wav` | 0.39 | 17,188 | PCM 16bit 22.05kHz | 6,327 | 道具の名前の読み上げ(英語) |
| `chalk.wav` | 0.36 | 15,920 | PCM 16bit 22.05kHz | 4,997 | 道具の名前の読み上げ(英語) |
| `coal.wav` | 0.81 | 35,820 | PCM 16bit 22.05kHz | 10,630 | 道具の名前の読み上げ(英語) |
| `com.wav` | 0.39 | 17,082 | PCM 16bit 22.05kHz | 5,686 | 道具の名前の読み上げ(英語) |
| `computer.wav` | 2.71 | 119,604 | PCM 16bit 22.05kHz | 40,685 | お知らせの窓のボタン(`res/wnotice.tcl:114,121`) |
| `cuckoo.wav` | 0.79 | 35,058 | PCM 16bit 22.05kHz | 12,874 | `res/*.tcl` に使用箇所なし(音の一覧の登録を除く) |
| `e.wav` | 0.09 | 3,946 | PCM 16bit 22.05kHz | 1,974 | 声「E」(道具) |
| `eraser.wav` | 0.60 | 26,708 | PCM 16bit 22.05kHz | 8,051 | 道具の名前の読み上げ(英語) |
| `explosion-hi.wav` | 1.61 | 12,916 | μ-law 8bit 8kHz | 6,165 | explosion-high の低音質の版 |
| `explosion-high.wav` | 1.61 | 70,924 | PCM 16bit 22.05kHz | 24,287 | 爆発(高) |
| `explosion-low.wav` | 5.14 | 226,900 | PCM 16bit 22.05kHz | 71,431 | 爆発(低) |
| `fire.wav` | 0.67 | 29,744 | PCM 16bit 22.05kHz | 9,275 | 道具の名前の読み上げ(英語) |
| `heavytraffic.wav` | 2.08 | 91,640 | PCM 16bit 22.05kHz | - | 交通渋滞(ヘリコプターの報告) |
| `honkhonk-hi.wav` | 0.66 | 5,347 | μ-law 8bit 8kHz | 3,645 | honkhonk-high の低音質の版 |
| `honkhonk-high.wav` | 0.66 | 29,200 | PCM 16bit 22.05kHz | 9,717 | 警笛(高) |
| `honkhonk-low.wav` | 0.95 | 41,954 | PCM 16bit 22.05kHz | 12,582 | 船の汽笛、警笛(低) |
| `honkhonk-med.wav` | 0.80 | 35,334 | PCM 16bit 22.05kHz | 11,153 | 警笛(中) |
| `ignition.wav` | 3.05 | 134,394 | PCM 16bit 22.05kHz | 44,311 | `res/*.tcl` に使用箇所なし(音の一覧の登録を除く) |
| `ind.wav` | 0.49 | 21,652 | PCM 16bit 22.05kHz | 7,111 | 道具の名前の読み上げ(英語) |
| `monster.wav` | 0.74 | 32,666 | PCM 16bit 22.05kHz | - | 怪獣 |
| `nuclear.wav` | 0.87 | 38,548 | PCM 16bit 22.05kHz | 11,642 | 道具の名前の読み上げ(英語) |
| `o.wav` | 0.10 | 4,338 | PCM 16bit 22.05kHz | 2,078 | 声「O」(道具) |
| `oop.wav` | 0.11 | 4,988 | PCM 16bit 22.05kHz | 2,235 | 声「Oop」(取り消し) |
| `park.wav` | 0.40 | 17,734 | PCM 16bit 22.05kHz | 5,678 | 道具の名前の読み上げ(英語) |
| `police.wav` | 0.83 | 36,662 | PCM 16bit 22.05kHz | 10,972 | 道具の名前の読み上げ(英語) |
| `quack.wav` | 0.97 | 7,818 | μ-law 8bit 8kHz | 5,085 | quackquack の低音質の版 |
| `quackquack.wav` | 0.97 | 42,820 | PCM 16bit 22.05kHz | 13,604 | お知らせの窓のボタン(`res/wnotice.tcl:114,121`) |
| `query.wav` | 0.37 | 16,322 | PCM 16bit 22.05kHz | 5,232 | 道具の名前の読み上げ(英語) |
| `rail.wav` | 0.32 | 14,354 | PCM 16bit 22.05kHz | 5,180 | 道具の名前の読み上げ(英語) |
| `res.wav` | 0.51 | 22,418 | PCM 16bit 22.05kHz | 7,398 | 道具の名前の読み上げ(英語) |
| `road.wav` | 0.29 | 12,982 | PCM 16bit 22.05kHz | 4,582 | 道具の名前の読み上げ(英語) |
| `rumble.wav` | 0.27 | 11,906 | PCM 16bit 22.05kHz | 4,008 | 撤去、地鳴り |
| `seaport.wav` | 0.51 | 22,502 | PCM 16bit 22.05kHz | 6,513 | 道具の名前の読み上げ(英語) |
| `siren.wav` | 2.34 | 103,232 | PCM 16bit 22.05kHz | - | サイレン |
| `skid.wav` | 0.70 | 31,078 | PCM 16bit 22.05kHz | 11,962 | 地図を引く操作の終わり |
| `sorry.wav` | 0.38 | 16,696 | PCM 16bit 22.05kHz | - | 声「Sorry」(資金不足など) |
| `stadium.wav` | 0.65 | 28,890 | PCM 16bit 22.05kHz | 8,832 | 道具の名前の読み上げ(英語) |
| `uhuh.wav` | 0.37 | 16,564 | PCM 16bit 22.05kHz | - | 声「Uh-uh」(整地が必要など) |
| `whip.wav` | 1.73 | 76,326 | PCM 16bit 22.05kHz | 25,855 | `res/*.tcl` に使用箇所なし(音の一覧の登録を除く) |
| `wire.wav` | 0.37 | 16,564 | PCM 16bit 22.05kHz | 5,572 | 道具の名前の読み上げ(英語) |
| `woosh.wav` | 0.21 | 9,150 | PCM 16bit 22.05kHz | 3,563 | メニューの項目の移動(`res/weditor.tcl:427`) |
| `zone.wav` | 0.44 | 19,288 | PCM 16bit 22.05kHz | 6,564 | 道具の名前の読み上げ(英語) |
| 合計49個 | | 1,697,683 | | | |

音量には差がある(ffmpeg の volumedetect)。最大値は `uhuh` 0dB、`boing` -3.4dB、`sorry` -4.0dB に対し、`e` -17.2dB、`bop` -17.0dB、爆発とサイレンは -11〜-14dB。種類ごとに音量の倍率を決める必要がある。

## 2. どの出来事にどの音が鳴るか

**結論: 出来事のほとんどは、このリポジトリでもすでに通知されている。ただし `SOUND_` で始まる通知は、受け手が1つも無い。使うには `src/` に小さい変更が3つ要る。**

### 道具(元Tcl 2742〜2826行、元C `w_tool.c:886` から呼ばれる)

声「O」「A」「E」を、道具ごとに違う高さで鳴らす。`-speed` は再生の速さの百分率と読める(MicropolisCore の新しい版も 100 で割って再生速度にしている。`apps/micropolis/src/lib/micropolisSound.svelte.ts`)。

| 道具 | 音 | 速さ | このリポジトリの対応 |
|---|---|---|---|
| 住宅地 | O | 140% | 以下すべて `src/ui/game.ts` の `build()` で、建設が成功したときに鳴らせる(今は音の通知なし) |
| 商業地 | A | 140% | 同上 |
| 工業地 | E | 140% | 同上 |
| 消防署 | O | 130% | 同上 |
| 警察署 | E | 130% | 同上 |
| 公園 | A | 130% | 同上 |
| 送電線 | O | 120% | 同上 |
| 線路 | O | 100% | 同上 |
| 道路 | E | 100% | 同上 |
| スタジアム | O | 90% | 同上 |
| 港 | E | 90% | 同上 |
| 火力発電所 | O | 75% | 同上 |
| 原子力発電所 | E | 75% | 同上 |
| 空港 | A | 50% | 同上 |
| 撤去 | Rumble | 100% | 同上 |
| 調べる | E | 200% | `game.ts` の `tap()` から `inspect()` を呼ぶところ |
| プレゼントの建物 | 元のゲームに無い | - | 新しく決める(案: `A` 130%) |

注意: 同じ公開版の後の改造では、`-speed` などの指定が捨てられ、ファイルをそのまま鳴らす(元Tcl 949〜961行の `RunPlaySound` と `PlatformPlaySound`)。高さを変えるのは、それより前の作りである。

### 撤去、災害、乗り物

| 出来事 | 元のゲームの音(根拠) | このリポジトリの通知 |
|---|---|---|
| 3マス角の建物の撤去 | Explosion-High(`w_tool.c:945,969`) | `SOUND_EXPLOSIONHIGH`(`src/bulldozerTool.js:113`)。受け手なし |
| 4マス角の撤去 | Explosion-Low(`w_tool.c:951,973`) | `SOUND_EXPLOSIONLOW`(同118) |
| 6マス角の撤去 | High と Low(`w_tool.c:955-956,978-979`) | 両方(同123-124) |
| 爆発 | Explosion-High(`w_sprite.c:1123`)。乗り物の衝突でも鳴る(同1410) | `SOUND_EXPLOSIONHIGH`(`src/explosionSprite.js:62`)。`SpriteManager` が中継していない |
| 船 | HonkHonk-Low。200歩ごとに1/4の確率(`w_sprite.c:847-857`) | `SOUND_HONKHONK`(`src/boatSprite.js:91`)。中継なし |
| ヘリコプターが渋滞を見つけた | HeavyTraffic(`w_sprite.c:768`) | `SOUND_HEAVY_TRAFFIC`(`src/copterSprite.js:84`)。中継なし。お知らせ `HEAVY_TRAFFIC` は画面に届く |
| 怪獣が向きを変えた | Monster。速さ70〜110%(`w_sprite.c:1005`、元Tcl 1027) | `SOUND_MONSTER`(`src/monsterSprite.js:113`)。中継なし |
| お知らせ「渋滞が多発」 | HonkHonk の中、低、高のどれか。鳴らないこともある(`s_msg.c:323-330`) | `TRAFFIC_JAMS`(`src/simulation.js:549`) |
| お知らせ「犯罪が多い」 | Siren(`s_msg.c:332-341`) | `HIGH_CRIME`(`src/simulation.js:514`) |
| 火災、竜巻、地震、飛行機・船・列車・ヘリコプターの事故 | Siren(同上) | `FIRE_REPORTED`、`TORNADO_SIGHTED`、`EARTHQUAKE`、`CRASHES` の4つ |
| 地震の始まり | さらに Explosion-Low(`w_tk.c:735`) | `EARTHQUAKE`(`src/disasterManager.js:131`) |
| 怪獣の出現 | Monster(`s_msg.c:342-344`) | `MONSTER_SIGHTED`(`src/spriteManager.js:241`) |
| 炉心溶融 | Explosion-High、Explosion-Low、Siren(`s_msg.c:349-353`) | `NUCLEAR_MELTDOWN`(`src/disasterManager.js:295`) |
| 洪水、お知らせ「爆発」 | `s_msg.c` のこの一覧に音は無い | `FLOODING_REPORTED`、`EXPLOSION_REPORTED` |
| 空襲、暴動 | あり(`s_msg.c:345-348,354-356`) | このリポジトリに出来事が無い |

### 画面の操作

| 操作 | 元のゲームの音(根拠) | このリポジトリの対応 |
|---|---|---|
| 整地が必要で建てられない | UhUh(`w_tool.c:1554,1580`) | 「建てる」の後に計画が変わっていたとき(`game.ts` の `build()` の失敗)。普段はボタンの段階で分かる |
| 資金不足 | Sorry(`w_tool.c:1558,1584`) | 同上 |
| 道具を選んだ | 道具の英語の名前の読み上げ(元Tcl 318、4618行) | 日本語の画面なので使わない案。代わりに `bop` |
| 取り消し | Oop(元Tcl 4409行) | `cancelPlan()` |
| 一時停止と速度の変更 | Boing。速さで高さが変わる(元Tcl 5011〜5018行) | `togglePause()` と速度の画面 |

### このリポジトリで気を付ける点(確認済み)

1. `SOUND_EXPLOSIONHIGH` と `SOUND_EXPLOSIONLOW` は、どちらも `"Explosion! Bang!"` という同じ文字列(`src/messages.ts:78-79`)。このままでは区別できず、6マス角の撤去では2回届く。片方の文字列を変える必要がある。
2. 乗り物の音の通知は `SpriteManager` で止まる。`src/spriteManager.js:102-105` は衝突と `HEAVY_TRAFFIC` だけを中継している。`SOUND_` の通知の中継を足す必要がある。
3. `Construction` の道具は外から見えない(`src/ui/construction.ts` の `private tools`)。撤去の音は、`tools.bulldozer` の通知を受ける口を足すか、`build()` の結果から決める。下見用の道具(`previewTools`)も同じ通知を出すが、別の物なので、そちらを受けなければ下見では鳴らない。
4. `HEAVY_TRAFFIC` の文字列は `FUNDS_CHANGED` と同じ(`"Total funds has changed"`)。受け口が別なので、今は混ざらない。
5. これらは文字列と中継の変更だけで、乱数と計算に触れない。音の側で乱数を使うときは `Math.random` を使い、ゲームの `Random` を使わない(乱数の順番が変わり、回帰テストの値が変わるため)。

## 3. iPhone の Safari で音を鳴らす方法と制約

**結論: Web Audio を使い、`audioSession` は既定のままにする。消音スイッチに従い、他のアプリの音楽を止めない。効果音にはこれが合う。**

WebKit のソースは、GitHub の WebKit/WebKit の main(2026-12-31、コミット 172eedffe479224c976d0fd2536df5b35d29d3b7)を読んだ。持ち主の iPhone の iOS に入っている版と同じとは限らない。bugs.webkit.org と MDN のサイトには、この環境から接続できなかった。不具合の報告は検索結果の要約で読んだだけなので「要約で確認」と書く。MDN は GitHub の原稿を読んだ。

| 点 | 内容 | 状態と出典 |
|---|---|---|
| 最初の操作まで鳴らない | "On iOS, the Web Audio API requires sounds to be triggered from an explicit user action, such as a tap." | 確認済み(2012年の文書)。[Apple: Playing and Synthesizing Sounds](https://developer.apple.com/library/archive/documentation/AudioVideo/Conceptual/Using_HTML5_Audio_Video/PlayingandSynthesizingSounds/PlayingandSynthesizingSounds.html)。今の WebKit も同じ制限を持つ([AudioContext.cpp](https://github.com/WebKit/WebKit/blob/main/Source/WebCore/Modules/webaudio/AudioContext.cpp) の `RequireUserGestureForAudioStartRestriction`) |
| どの操作で解除できるか | 「続きから」「新しい都市」などのボタンの `click` で `resume()` を呼べばよい。`touchstart` は対象でないという報告がある | 前半は推測(上の "tap" から)。後半は要約で確認([Apple のフォーラム](https://developer.apple.com/forums/thread/23499)) |
| `<audio>` で効果音を鳴らす | 同時に1つしか鳴らせず、`volume` も変えられない、とある | 確認済み(2012年の文書。今も同じかは未確認)。[Apple: Device-Specific Considerations](https://developer.apple.com/library/archive/documentation/AudioVideo/Conceptual/Using_HTML5_Audio_Video/Device-SpecificConsiderations/Device-SpecificConsiderations.html) |
| Web Audio で重ねて鳴らす | "You can play multiple sounds coming from multiple sources within the same context" | 確認済み(上の最初の文書)。同時に鳴る数の上限は未確認。こちらで8個までに抑える |
| 消音スイッチ | Web Audio だけのページは「ambient」の扱いになり、消音スイッチで鳴らなくなる。`<audio>` は「playback」の扱いで、消音でも鳴る | 確認済み(ソース)。[MediaSessionManagerCocoa.mm](https://github.com/WebKit/WebKit/blob/main/Source/WebCore/platform/audio/cocoa/MediaSessionManagerCocoa.mm) の `updateSessionState`。ambient の説明: "Screen locking and the Silent switch ... silence your audio."([Apple](https://developer.apple.com/documentation/avfaudio/avaudiosession/category-swift.struct/ambient)) |
| 他のアプリの音楽 | ambient は止めない: "audio from other apps mixes with your audio."(同上)。playback は、混ぜられない他の音を中断する([Apple](https://developer.apple.com/documentation/avfaudio/avaudiosession/category-swift.struct/playback)) | 確認済み(文書)。実機は未確認 |
| `navigator.audioSession.type` | 値を `playback` にすると、消音でも鳴るが、他の音楽を止める。使わない。Safari 16.4 から | 確認済み。[MDN の原稿](https://github.com/mdn/content/blob/main/files/en-us/web/api/audiosession/type/index.md)、[対応表](https://github.com/mdn/browser-compat-data/blob/main/api/AudioSession.json)、[仕様](https://w3c.github.io/audio-session/)(`AudioContext` の既定は ambient) |
| 画面を隠したとき | iOS は、裏に回ったページの Web Audio を止める。状態は `interrupted` になり、戻ったときに `resume()` が要る | 確認済み。[MediaSessionManagerIOS.mm](https://github.com/WebKit/WebKit/blob/main/Source/WebCore/platform/audio/ios/MediaSessionManagerIOS.mm)(90行付近)、[MDN の原稿](https://github.com/mdn/content/blob/main/files/en-us/web/api/baseaudiocontext/state/index.md) |
| ホーム画面から開いたとき | 裏に回して戻ると、`resume()` が終わらない、または `running` と表示されるのに音が出ない、という報告がある | 要約で確認([WebKit 291892](https://bugs.webkit.org/show_bug.cgi?id=291892)、[263627](https://bugs.webkit.org/show_bug.cgi?id=263627))。iOS 26.2 で直ったという第三者の記述がある。Apple の 26.2 の記録には "Fixed an issue where an audio element failed to play when re-opening a Home Screen Web App." とあるが、`<audio>` の話で、Web Audio には触れていない([Apple](https://developer.apple.com/documentation/safari-release-notes/safari-26_2-release-notes))。Web Audio が直ったかは未確認 |
| 形式 | WAV、MP3、AAC は使える。Ogg の Opus と Vorbis は iOS 18.4 から | 確認済み(文書)。[Apple 2012年](https://developer.apple.com/library/archive/documentation/AudioVideo/Conceptual/Using_HTML5_Audio_Video/Device-SpecificConsiderations/Device-SpecificConsiderations.html)、[Safari 18.4](https://developer.apple.com/documentation/safari-release-notes/safari-18_4-release-notes)。`decodeAudioData` で同じ形式が読めるかは、文書では未確認 |
| 読み込みの大きさ | 16個で約0.1〜0.2MB なので、問題にならない | 大きさは実測。下の4 |

形式の選び方: Opus は避ける(古い iOS で鳴らず、この大きさでは差が小さい)。μ-law の WAV(`-hi` の2個と `quack`)も避ける。長い音は MP3、0.5秒までの短い音は PCM の WAV とする。MP3 は、読み方によって先頭に短い無音が付くことがあり、短い音では遅れとして感じられるおそれがあるため。Chromium では、WAV、MP3、AAC の長さと鳴り始めに差は無かった(実測)。iPhone では未確認。

## 4. 実装の案

**結論: 部品1つと、小さい変更で足りる。新しいライブラリは要らない。**

### ファイルと大きさ

`sounds/` に置き、`webpack.config.js` の `copyStaticAssets` に `recursivelyCopy('sounds')` を足す。

| 組 | 音 | WAV | MP3(48kbps に変換して実測) |
|---|---|---|---|
| 短い音(WAV のまま) | `a` `e` `o` `rumble` `bop` `boing` `sorry` `uhuh` | 83,244 | 16,233 |
| 長い音(MP3 にする) | `explosion-high` `explosion-low` `siren` `monster` `heavytraffic` `honkhonk-low` `honkhonk-med` `honkhonk-high` | 631,850 | 90,839 |

案の組み合わせで約174KB。全部 MP3 なら約107KB。今の `dist/` は約1MB。取り消しに `oop` を使うなら、さらに約5KB(WAV)。

### 部品

- `src/ui/sounds.ts`(新規): `AudioContext` を1つ持つ。`play(名前, {speed, volume})`、`unlock()`、`wake()`、`sleep()`。間隔と同時の数の判断は、音を出す部分と分け、時刻を引数で受ける(jest で確かめるため)。
- 音と出来事の対応は、1つの表にまとめる(上の2の表)。
- `src/ui/city.ts`: 乗り物と爆発の音の通知を受け、`onSound` で `game.ts` に渡す。
- `src/spriteManager.js` と `src/messages.ts`: 2の「気を付ける点」の1と2。
- `src/ui/game.ts`: 建設、取り消し、一時停止、お知らせで鳴らす。`wake()` と `sleep()` に合わせて再開と停止をする。お知らせの音は、`Notices.announce` が真を返したとき(画面に出たとき)だけ鳴らす。元のゲームでも、お知らせが最初に出たときだけ鳴る(`s_msg.c:320` の `firstTime`)。
- 読み込みは、ゲームの画面が出た後に裏で行う。失敗しても、音が無いだけで遊べるようにする。
- 最初の操作は、開始画面のボタンの `click` で `unlock()` を呼ぶ。後の `click` と `touchend` でも、状態が `running` でなければ呼び直す。
- ホーム画面での不具合への備え: 戻った後の最初の操作で `resume()` を呼び、1秒たっても `currentTime` が進まなければ `AudioContext` を作り直す。これで直るかは未確認。

### 設定

「効果音」入/切を設定の画面に1行足し、`src/ui/preferences.ts` に `hasSounds` を足す。都市ではなく端末ごとの設定になる。

- 最初の値の案: 入。消音スイッチに従い、他の音楽も止めないので、困る場面が少ない。持ち主が決める。
- 説明の案: 「iPhone の消音が入っていると鳴りません」。鳴らないときの問い合わせを防ぐ。
- 切のときは、`AudioContext` を作らず、ファイルも読まない。

### 鳴りすぎの抑え方と、時間が速いとき

乗り物の動きは、普通と速いで同じ毎秒30歩、遅いで毎秒15歩(`src/ui/city.ts:128-131`)。船の汽笛は200歩ごとに1/4の確率なので、平均すると普通と速いで約27秒に1回、遅いで約53秒に1回。怪獣は、早ければ約1.7秒おきに鳴る。速い設定だけの特別な扱いは要らない見込み(推測)。

- 同じ音は、最短の間隔を決める。案: 爆発0.15秒、怪獣3秒、サイレン10秒、汽笛20秒、渋滞20秒、道具0.08秒。
- 同時に鳴るのは8個まで。超えたら、新しい汽笛や渋滞は捨て、爆発と操作の音を優先する。
- 炉心溶融は、爆発が4つと、高低の爆発とサイレンが重なる。同じ瞬間の同じ音は1つにまとめる。`explosion-low` は5.1秒と長いので、鳴っている間は重ねない。
- 道路などを長く引いたときは、マスの数だけ鳴らさず、「建てる」1回につき1回にする。
- 汽笛と渋滞は、画面に見えているときだけ鳴らす案がある。Java 版も、船の汽笛は画面の中だけで鳴らす(`micropolis-java/src/micropolisj/gui/MainWindow.java:1605-1609`)。
- 一時停止中とシートを開いている間は、乗り物が動かないので、その音も出ない(`src/ui/city.ts` の `moveSprites`)。

### 確かめ方

| 方法 | 確かめられること |
|---|---|
| jest | 出来事と音の対応、間隔と同時の数、設定の保存、高低の爆発が区別されること、回帰テストの値が変わらないこと。`AudioContext` は偽物を使う(テストの環境は node) |
| e2e(Chromium) | 音のファイルが読めて `decodeAudioData` に通ること、開始の後に `running` になること、建設で `play` が呼ばれること、切のときにファイルを読まないこと、隠して戻したときの再開。この環境の Chromium は、操作が無くても `running` になった(実測)。操作の制限を確かめるには、起動の設定で再生の制限を有効にする必要がある |
| 実機だけ | 実際に聞こえるか、音量と音の質、消音スイッチ、他のアプリの音楽と混ざるか、ホーム画面から開いて裏に回して戻ったとき、電話や Siri の後、画面のロックの後、操作から鳴るまでの遅れ、電池の減り方 |

### 作業の量

推測。新しいコードが約250〜350行、テストが約200行、変更するファイルが約10個(`src/` 2、`src/ui/` 5〜6、設定と文書)、音のファイルが約16個。回帰テストの記録値は変わらない見込み。区切りは2つに分けられる。

1. 音の部品、設定、道具と画面の操作の音。ここで持ち主が実機で確かめる(消音、ホーム画面からの復帰)。
2. 災害、乗り物、お知らせの音。

1の段階でホーム画面の不具合が出たら、2に進む前に対処を決められる。

## 持ち主が決めること

1. 道具の音に、元のゲームの声「O」「A」「E」を使うか。人の声なので、好みが分かれるおそれがある。使わない場合は `bop` で代える。
2. 「効果音」の最初の値を入にするか。
3. 消音スイッチに従うことでよいか(勧める案)。

## 未確認の点

- 音を聞いていない。元の音の中身と質。
- 上の「実機だけ」の項目すべて。
- WebKit 291892 が、持ち主の iPhone の iOS で直っているか。
- `decodeAudioData` が読める形式についての、Apple の文書での明記。
