# ドットの字体の作り方

`fonts/` の2つの字体は、PixelMplus12 を `build.py` で加工したもの。ゲームのビルド(`npm run build`)では作り直さない。加工の内容や、使う文字の範囲を変えるときだけ、この手順を行う。

1. 元の字体を、このリポジトリの外の新しいフォルダに取得する(約2.5MBあるので、リポジトリには入れていない)。

   ```
   git clone https://github.com/itouhiro/PixelMplus <フォルダ>
   git -C <フォルダ> checkout d89b95f04eeb95bf98bb09cb9234a2f99d186df5
   ```

   `build.py` は、SHA-256 が記録と違うファイルを受け付けない。

   | ファイル | SHA-256 |
   | --- | --- |
   | `PixelMplus12-Regular.ttf` | `02f19467ea7cc235cc06c570b7f6c3b0a12a6f682bc8d74c43f2d323d97bcd12` |
   | `PixelMplus12-Bold.ttf` | `7276753dc80861e2f45257b7b1a54c967c160065f5d40e10fb48aabd5648a2a6` |

2. 道具を `tools/`(`.gitignore` 済み)の仮想環境に入れる。

   ```
   python3 -m venv tools/fonts
   tools/fonts/bin/pip install fonttools==4.69.1 brotli==1.2.1
   ```

3. リポジトリの一番上のフォルダで実行する。`fonts/` に書き出す。同じ入力からは、同じファイルができる。

   ```
   tools/fonts/bin/python -I scripts/fonts/build.py <フォルダ>
   ```

`src/ui/` と `index.html` にある文字が字体に無いと、エラーで止まる。加工を変えたときは、`fonts/PixelMplus-LICENSE.txt` と `docs/UPSTREAM.md` の説明も直す。
