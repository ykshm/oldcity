# 依頼文(そのまま貼る)

どちらか1つを貼る。貼る前に、ブランチ `claude/loving-dijkstra-ef79ru` が GitHub に push されていることを確かめる(この資料は `main` にはまだ無い)。

## 日本語

```
GitHub のリポジトリ oldcity の、ブランチ claude/loving-dijkstra-ef79ru にある docs/art-brief/README.md を最初から最後まで読み、その指示のとおりに、ゲームの建物のドット絵を作ってください。

- 作業用のブランチ art/gifts-1 を、claude/loving-dijkstra-ef79ru から作り、そこに commit して push してください。main と、claude/ で始まるブランチには push しないでください。
- 変えてよいのは art/gifts/incoming/ の中だけです。
- 最初は mayor-house(市長公邸)だけを2〜3案作ってください。docs/art-brief/reference/ の参考画像を実際に開いて見てから描き、scripts/art/preview.py の見本を自分で見て直し、scripts/art/check.py が全部 ok になってから push してください。
- push したら、preview.py で作った画像(-compare-8x.png と -town-8x.png)を私に見せて、止まってください。残りの8種類は、私の返事の後で作ってください。
- 個人情報を、コミットやファイルに入れないでください。
```

## English

```
In the GitHub repository oldcity, on the branch claude/loving-dijkstra-ef79ru, read docs/art-brief/README.en.md from beginning to end and make the pixel art of the buildings for the game exactly as it says.

- Create the working branch art/gifts-1 from claude/loving-dijkstra-ef79ru, commit there and push it. Do not push to main or to branches that begin with claude/.
- Change only files in art/gifts/incoming/.
- Start with mayor-house only, with 2 or 3 proposals. Open and look at the reference pictures in docs/art-brief/reference/ before drawing. Look at the previews from scripts/art/preview.py yourself and correct the pictures. Push only when scripts/art/check.py says ok for everything.
- After pushing, show me the pictures from preview.py (-compare-8x.png and -town-8x.png) and stop. Make the other eight after my answer.
- Do not put personal information into commits or files.
```

## 続きを頼む文

```
mayor-house は <a、b、c のどれか> がよいです。直してほしい点: <あれば書く>。
同じ進め方で、残りの8種類も作り、全部を art/gifts-1 に push してください。
```
