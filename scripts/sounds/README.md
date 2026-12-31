# 効果音の作り方

`sounds/` の音は、元のゲームの公開版にある WAV を `build.py` で取り出したもの。ゲームのビルド(`npm run build`)では作り直さない。音を足すときだけ、この手順を行う。MP3 への変換に `ffmpeg`(libmp3lame 付き。今のファイルは 6.1.1 で作った)が要る。

1. 元のファイルを `tools/`(`.gitignore` 済み)に取得する。

   ```
   git clone --filter=blob:none --no-checkout https://github.com/SimHacker/micropolis tools/sound-survey/micropolis
   git -C tools/sound-survey/micropolis sparse-checkout set micropolis-activity/res/sounds
   git -C tools/sound-survey/micropolis checkout c1ba672d6d9afbba50658fbc33da7f2d59ad0d29
   ```

2. リポジトリの一番上のフォルダで実行する。

   ```
   python3 -I scripts/sounds/build.py tools/sound-survey/micropolis/micropolis-activity/res/sounds
   ```

元のファイルの SHA-256 は `build.py` にある。違うファイルは受け付けない。

- 0.5秒までの音は、元の WAV(PCM 16bit、22.05kHz、1チャンネル)をそのまま使う(`copy`)。`a`、`boing`、`e`、`o`、`oop`、`rumble`、`sorry`、`uhuh` の8個。
- それより長い音は MP3 にする(`mp3`)。`explosion-high`、`explosion-low`、`heavytraffic`、`honkhonk-high`、`honkhonk-low`、`honkhonk-med`、`monster`、`siren` の8個。`build.py` が `ffmpeg -i <元> -map_metadata -1 -ac 1 -c:a libmp3lame -b:a 48k <名前>.mp3` を実行する。元のゲームの公開版にある `explosion-hi` と `honkhonk-hi` は、音質の低い μ-law の版なので使わない。
- 音を足したら、`src/ui/soundTable.ts` と `sounds/LICENSE.txt` も直す。
