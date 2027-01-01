# Request: pictures of twelve buildings

This folder has everything needed for the work. The Japanese version is [README.md](README.md). The content is the same; if they differ, the Japanese version is right.

## 1. What to make

Pictures of twelve buildings to add to Old City, a town-building game that runs in the browser (pixel art, seen almost from above). One building is **48×48 pixels** and may use **only 14 colours**. Make 2 or 3 proposals for each building.

Start with `mayor-house` only, show it to the person who asked, and wait for the answer. Make the other eight after that.

Three more were added on 2026-12-31: `bank`, `casino` and `crab-statue`. Make them in the order you are asked to.

## 2. Reference pictures

| File (in `reference/`) | What it is | How to use it |
|---|---|---|
| `police-station-8x.png`, `hospital-8x.png`, `fire-station-8x.png` | Existing buildings, enlarged 8 times | **The main models.** Match their scale, level of detail and use of colour |
| The same names with `-1x.png` | The same pictures at their real size (48×48 pixels) | For reading the exact pixels |
| `delivery-form/` | The three buildings without their border, as pictures and as letters (`.txt`) | **What a delivery looks like** |
| `border-example-8x.png` | Left: as delivered. Right: after we draw the border | Shows what the border does |
| `town-sample-8x.png` | Buildings in a town | Shows the surroundings |
| `palette.png`, `palette.txt` | The 14 colours | For checking colours |
| `style-only/` | Large buildings of 4×4 and 6×6 tiles | For the way of drawing only. Do not match their size |

In `-8x.png` files, one pixel became a square of 8×8. All of them were cut out of `images/tiles.png` in this repository.

## 3. Rules for the pictures

### Size and colours

- 48×48 pixels: 3×3 tiles of 16×16 pixels.
- Only these 14 colours. Do not change any value.

| Letter | Value | Main use |
|---|---|---|
| `k` | `#000000` | Windows, openings, some edge lines |
| `d` | `#3f3f3f` | Flat roofs, roads, dark faces |
| `m` | `#7f7f7f` | Paving, paths, walls of middle brightness |
| `l` | `#bfbfbf` | Walls in the light |
| `w` | `#ffffff` | Marks, white lines, small bright dots |
| `t` | `#cc7f66` | Earth, small dots |
| `s` | `#997f4c` | Shadow on earth, wood |
| `g` | `#00e600` | Lawn |
| `G` | `#007f00` | Shadow on lawn, trees, dots in the lawn |
| `b` | `#6666e6` | Water, the bright side of blue walls |
| `B` | `#0000e6` | The dark side of blue walls |
| `y` | `#ffff00` | Letters, small marks |
| `o` | `#ff7f00` | Small marks |
| `r` | `#ff0000` | Red walls, small marks |

- No transparency, no smooth gradients, no anti-aliasing (in-between colours that soften edges).
- Fill large faces with one colour. Show differences in light by giving each face its own colour.

### View and light

- Draw the roof large, as seen from above, and show the wall on its left and the wall below it (the front). The right wall and the back wall are not visible.
- The walls go down along diagonal lines from the corners of the roof to the lower left. No perspective: things further back are not smaller.
- The light comes from the upper left. The left wall is bright; the front is darker than that.
- The shadow falls to the right of the building and below it: `G` only on lawn, `s` only on earth. Do not blur it.
- Do not outline the whole building in black. Show where faces meet by the difference in colour. Use black lines only in places, such as inside the top and right edges of a flat roof.
- Windows are dots of 1 or 2 pixels in `k` or `d`, every 2 to 4 pixels. Do not draw window frames or what is inside.

### Ground

- The ground is lawn. Fill it with `g` and scatter single pixels of `G` thinly (2 to 4 per 100 pixels of lawn), not at regular distances. A few dots of `t` are fine.
- Paths and forecourts are `m`. Roads for vehicles are `d` or `m`.

### The outer 2 pixels

- **Do not draw a border.** Our script draws it on the outer 2 pixels: on all four sides one line of `#ff7f00` and one of black, with the orange outside at the top and right, and the black outside at the left and bottom. It is the pattern of the existing police station in another colour. Do not copy the borders of the reference pictures either.
- The outer 2 pixels on all four sides are lawn (`g` or `G`). Only where a path leaves the lot, they are the colour of the path (`m` or `d`). There the border is cut, as at the drive of the existing police station, so that the path seems to continue outside.
- A path that reaches the edge goes straight through the outer 2 pixels (both have the colour of the path at the same place). It is 3 to 8 pixels wide, at most 2 for each side, and never touches a corner (2×2 pixels). A path that does not continue outside stops before the outer 2 pixels.
- Do not put anything of the picture on the outer 2 pixels; the border would cover it. The area for the picture is the inner 44×44 pixels (positions 2 to 45). At the top and right, at least 1 more pixel of lawn next to the border makes the building easier to see.

### Letters

- No Japanese characters.
- Latin letters only as 2 or 3 letters, like "PD" and "FD" on the existing buildings, and only where a building needs them. One letter is about 7 pixels wide and 12 high, in `y`, with a shadow in `d` at the left and below.
- Do not draw signs with patterns that look like unreadable writing.

### Fitting in with the existing buildings

- Next to the police station, the fire station and the hospital, the scale, the level of detail and the use of colour must match. The building and its forecourt use 60 to 80 percent of the lot.
- It must be clear at 48×48 pixels what the building is. A shape that is easy to recognise matters more than detail that only shows when enlarged.
- Aim for 9 to 13 colours in one building.

## 4. The buildings

Positions are pixels counted from the left and from the top (0 to 47), and all sizes are approximate.

### `mayor-house` (the mayor's residence)

- Layout: a large two-storey residence, about 30 pixels wide and 16 deep, in the middle of the upper part of the lot. Symmetrical, with a middle part that stands out a little to the front.
- Roof: a hip roof (sloping on all four sides) in `t`, its darker faces in `s`. One or two chimneys. Not a flat roof.
- Walls: left `w` or `l`, front `l` or `m`. Two rows of windows. A door in the middle with 2 to 4 white columns.
- Garden: a straight path in `m` (4 pixels wide) from the door to the bottom edge, with a round flower bed or a small fountain on the way. Low hedges (`G`) and 2 to 4 round trees at both sides.
- What sets it apart: the only home, with the only sloping reddish-brown roof. The garden takes about 40 percent of the lot.

### `library`

- Layout: a low, long public building, about 36 pixels wide. An entrance with a triangular gable in the middle of the front.
- Roof: flat, `d` or `m`, with one or two bright square skylights.
- Walls: `l` and `w`. Along the front, 6 to 8 white columns at equal distances, with `d` between them.
- Forecourt: wide steps below the columns (3 or 4 stripes of `l` and `m`), then a wide path in `m` to the edge. One tree on each side.
- Mark: optionally an open book on the roof (`w` and `d`, about 10 pixels wide). No letters.
- What sets it apart: the row of columns and the steps.

### `zoo`

- Layout: no large building. Paths in `m` divide the lot into about four enclosures.
- Enclosures: one pond (`b` with a few dots of `B`), one with earth (`t` with shadows in `s`), two with lawn. The fences are dots of `w` or `s` at every other pixel.
- Animals: dots or short lines of 2 to 5 pixels, such as birds in `w` on the pond, and a large animal in `m` and others in `o` on the earth. They must not look like any known character.
- Buildings: an entrance gate at the middle of the bottom edge (about 12 pixels wide, two posts and an arch). One small animal house at the upper left or upper right.
- What sets it apart: fenced enclosures of different colours, and the pond.

### `police-hq` (police headquarters)

- Layout: larger and taller than the existing police station. A low wing at the left and a tall one at the right. Show the height with a high front wall (12 to 16 pixels).
- Colours: left walls `b` (windows as dots of `B`), front walls `B` (3 or 4 rows of windows as dots of `k`). Use blue the way the existing police station does.
- Roof: a helipad mark on the `d` roof of the tall wing: an `H` in a ring of `y` or `w`, about 12 pixels across. Optionally a small "PD" in `y` on the roof of the low wing. One thin radio mast.
- Forecourt: a driveway in `m` to the bottom edge. 3 to 5 cars as dots of `w`, `r` and `B`.
- What sets it apart: the helipad and the height. Make a different building, not an enlarged copy of the existing police station.

### `fire-hq` (fire headquarters)

- Layout: a long garage from the left to the middle. A tall training tower in the upper part at the right.
- Colours: left walls and front walls `r` (windows `s` or `k`). Roofs `d` and `m`. Use red the way the existing fire station does.
- Garage: four doors side by side at the front (each about 6 pixels wide, `d` or `l` with 1 or 2 horizontal lines). One is open and shows the front of a fire engine (`r` and `w`).
- Tower: 8 to 10 pixels wide and about 20 high. An opening (`k`) on each floor. One ladder in `y`. A longer shadow to the right and below.
- Forecourt: wide paving in `m` in front of the doors, and from there two roads of at most 8 pixels to the bottom edge. If there are letters, "FD" in `y` on the roof (optional).
- What sets it apart: the four garage doors and the training tower.

### `amusement-park`

- Layout: a Ferris wheel at the upper left, a striped tent at the upper right, a turning ride at the lower right, a small pond or a stall at the lower left. Paths in `m` connect them.
- Ferris wheel: a ring about 20 pixels across (`w` or `l`), with 6 to 8 thin lines from the middle. About 8 cabins of 2×2 pixels in `r`, `y`, `b` and `o` on the ring. Only this is drawn as seen from the front.
- Tent: a circle or an octagon seen from above, in alternating `r` and `w`. A flag in `y` at the top.
- Turning ride: a circle about 10 pixels across, divided into `y` and `b`, with dots around it.
- Entrance: a gate in `o` or `y` and a path at the middle of the bottom edge.
- What sets it apart: the Ferris wheel. It has the most colours of the twelve.

### `expo` (exposition ground)

- Layout: a pavilion with a round roof (a dome) about 24 pixels across, in the middle of the upper part. One low, square hall at its right or left.
- Dome: clear bands of `w`, `l`, `m` and `d` from the upper left (not a gradient). A few lines of its frame from the top.
- Square: the lower half is paved with `m`. Three flags in a row on each side. One flag is a thin pole in `w` with 2×3 pixels of one colour (`r`, `y`, `b`, `o`). No real national flags.
- A small round pool (`b`) in the middle of the square. A road 8 pixels wide to the bottom edge.
- What sets it apart: the large round roof and the rows of flags. It must not resemble a building of a real exposition.

### `monument`

- Layout: one thin, tall tower of stone in the middle of the lot. It becomes narrower to the top and ends in a point. About 32 pixels high and 8 wide at the base.
- Tower: the left face `w`, the right face `l` or `m`. A dot of `y` at the top. A square base with 2 or 3 steps.
- Shadow: one long shadow from the base to the lower right: `G` on lawn, `d` on the paving. Where it reaches the outer 2 pixels, it is `G`.
- Square: round or octagonal paving in `m` around the tower (about 30 pixels across). Paths in four directions. Trees in the four corners.
- What sets it apart: no building, only one tower and its long shadow. No statue of a person or an animal.

### `clock-tower`

- Layout: a square brick tower a little above the middle, about 14 pixels wide and 32 high. A low building or a base at its foot.
- Tower: left wall `t`, front `s`. Lines of stone in `l` at the corners. A pointed roof in `d` or `G`.
- Clock face: a disc in `w`, 9 to 11 pixels across, in the upper part of the front. Two hands in `k` (at about ten past ten). Dots of `d` at 12, 3, 6 and 9. No numbers. It faces the front, so that it looks round.
- Square: a small square in `m` below the tower. 2 to 4 benches (short lines of `s`) and 2 or 3 trees. A path to the bottom edge.
- What sets it apart: the white clock face. The monument is thin and white; the clock tower is thick and reddish brown. It must not resemble a real clock tower.

### `bank`

- Layout: a heavy stone building, about 32 pixels wide and 18 deep. Taller than the library, and narrower.
- Walls and roof: left wall `w`, front `l`. Four thick columns along the front. The roof is `d`, with a line of stone in `m` along its edge.
- Entrance: doors and steps in the middle. No round vault door (decided by the owner on 2027-01-01, because it looks like something else at real size).
- Forecourt: a path in `m` (4 to 8 pixels wide) from the entrance to the bottom edge. Flower beds with dots of `y` at both sides.
- What sets it apart: one large yellow "$" on the roof (shown the same way as the "PD" of the existing police station; decided by the owner on 2027-01-01). The thick columns. No marks of real banks. Do not repeat the wide steps and the gable of the library.

### `casino`

- Layout: an angular building in the middle, about 30 pixels wide, with a large sign board above the front.
- Colours: walls `r` and `B`. The sign is `k` with lights along its edge, as dots of `y` and `o`.
- Sign: a large "777" of a slot machine on the front (three sevens in `r` on `w`). No die: it is hard to tell at the size of the game (decided by the owner on 2027-01-01).
- Forecourt: a driveway in `m`, and a row of trees with dots of `y`. A road of 6 to 8 pixels to the bottom edge.
- What sets it apart: the "777" sign and the lights along its edge. Do not write anything else. No names or marks of real places, and no people.

### `crab-statue` (statue of a crab)

**A statue of a crab on a pedestal: an original picture that does not imitate any existing character, mascot or logo.**

- Layout: a square stone pedestal with two steps in the middle of the lot (about 26 pixels wide and 14 deep; `w`, `l`, `m`). On it, one statue of a crab that faces the front.
- Crab: about 28 pixels wide and 18 high. A wide oval shell, two large raised claws, 3 or 4 legs on each side, two eyes on short stalks. That the claws are easy to recognise matters most.
- Colours: the shell is `o`, its shaded side `r` or `t`, eyes and mouth `k`. A few dots of `w` or `y` where the light falls, so that it looks like a statue of stone or metal.
- Surroundings: a round square in `m`, and low trees in the four corners. A path to the bottom edge. One shadow to the lower right.
- What sets it apart: the two raised claws and the pedestal. The monument is only a thin tower, without a statue.
- Conditions: invent a new crab. Do not deliver a proposal that reminds you of something that exists. No clothes, no hat, no letters. It must look like a statue on a pedestal, not like a living crab. Do not write names of works, companies or products in prompts.

## 5. What is not allowed

- Do not imitate pictures, characters or logos of existing games (versions for home consoles included) or of other works. Do not write names of games, works or artists in prompts.
- No logos of real companies or organisations, no copies of real buildings, no real national flags. No red cross on white either.
- Existing tiles may be copied only for the ground (lawn) and for paths and roads. Draw the buildings anew.
- Do not trace or paste pictures of other people or from collections of material.

## 6. How to make them

Python 3 and Pillow are needed. If they are missing, install them in a virtual environment outside the repository. Run the commands in the top folder of the repository. The tools are described in [scripts/art/README.md](../../scripts/art/README.md) (in Japanese; each script also shows its usage).

Any of these ways is fine, also mixed.

**A: shrink a generated picture**

1. Make a square picture: a grid of 48×48 cells, enlarged, each cell a square of one colour, spread evenly over the whole picture. No margin, no frame, no captions. 384×384 or 1024×1024 pixels are good sizes.
2. Put it into `art/gifts/incoming/<ID>/source/` as PNG. Convert it if it is not PNG.
3. Shrink it: `python3 -I scripts/art/shrink.py SOURCE.png art/gifts/incoming/<ID>/<ID>-a.png`
4. If it says "cells are not uniform", the picture was not drawn on a 48×48 grid. Make it again, or redraw it in way B.

**B: draw with letters**

1. Write 48 lines of 48 letters. One letter is one pixel; the letters are in the table in section 3. No spaces, no line numbers. `reference/delivery-form/hospital.txt` is an example.
2. Put it at `art/gifts/incoming/<ID>/source/<ID>-a.txt`.
3. Make the PNG: `python3 -I scripts/art/from_text.py SOURCE.txt art/gifts/incoming/<ID>/<ID>-a.png`

To correct a finished PNG, turn it back into letters with `from_text.py --reverse`, change letters, and make the PNG again.

**C: draw with a program**

Draw the 48×48 pixels directly, for example with Pillow. Put the program into `source/` with a name that ends in `.txt`.

**Always do this as well**

1. Make previews: `python3 -I scripts/art/preview.py images/tiles.png OUTFOLDER art/gifts/incoming/<ID>/<ID>-*.png` (OUTFOLDER is outside the repository).
2. **Open the previews and look at them.** `-compare-8x.png` shows the building next to the existing ones, `-town-1x.png` shows the real size. Correct what does not fit and make them again. Do this at least once.
3. Check: `python3 -I scripts/art/check.py art/gifts/incoming`. Everything must be `ok`.

## 7. What to deliver

```
art/gifts/incoming/
  mayor-house/
    mayor-house-a.png    first proposal (48×48 pixels, 14 colours)
    mayor-house-b.png    second proposal
    mayor-house-c.png    third proposal (optional)
    NOTES.md             the record
    source/              large original pictures (PNG), letters (.txt)
```

- Give each proposal a different layout, not the same picture in other colours.
- An original picture is at most 4096×4096 pixels and 20 MB (5 MB or less is better).
- When a correction is asked for, replace the file of the same name.

Write the following in `NOTES.md`. It is the record of where the pictures come from (needed for the licence), so do not leave anything out.

```
# mayor-house

- Date:
- Name and version of the model or service:

## a
- Way: A, B or C
- The full prompt:
- What was corrected afterwards:

## b
(the same items)
```

## 8. Rules for Git

- Commit to the branch `art/gifts-1` and push it. Create it from `claude/loving-dijkstra-ef79ru`:
  `git fetch origin && git switch -c art/gifts-1 origin/claude/loving-dijkstra-ef79ru`
- The three that were added later (`bank`, `casino`, `crab-statue`) go to the same branch `art/gifts-1`. If the branch exists already, do not create it again. Bring in the new documents and tools before drawing; without them, `check.py` does not know these three names and refuses them:
  `git fetch origin && git switch art/gifts-1 && git pull --ff-only origin art/gifts-1 && git merge origin/claude/loving-dijkstra-ef79ru`
- Do not push to `main` or to branches that begin with `claude/`. No forced push.
- Change only files in `art/gifts/incoming/`. Do not change `images/`, `src/`, `scripts/`, `docs/` or anything else. We put the pictures into the tiles ourselves. If a tool has a problem, tell us instead of changing it.
- This repository is public. Do not put personal information (real names, e-mail addresses and so on) into the author of commits, commit messages, `NOTES.md` or metadata of pictures. Before committing, set this for this repository only:
  `git config user.name "art-agent"` and `git config user.email "art-agent@example.invalid"`
- A pull request is not needed. If you make one, make it inside this repository, into `claude/loving-dijkstra-ef79ru`. Never send one to the other repository that this one is based on.

## 9. Licence

This repository is published under the GPLv3 with additional terms ([LICENSE](../../LICENSE)). Deliver only pictures that everyone may use, change and distribute under those terms. If the terms of the service you use do not allow that, or if it is unclear, write it in `NOTES.md` and tell us. The reference pictures are under the same licence.

## 10. Before delivering

- [ ] 48×48 pixels, only the 14 colours, no transparency.
- [ ] No border was drawn. The outer 2 pixels are lawn or path.
- [ ] The light comes from the upper left; the shadow falls to the right and below in one colour.
- [ ] The building is not outlined in black.
- [ ] Next to the police station, the fire station and the hospital, the scale, detail and colours match (the previews were opened and looked at).
- [ ] At real size it is clear what the building is, and it has what "sets it apart" in section 4.
- [ ] No Japanese characters, no unreadable writing, no more than 3 Latin letters.
- [ ] Nothing imitates other games or works, real buildings, logos, flags or characters.
- [ ] There are 2 or 3 proposals for each building, with different layouts.
- [ ] `NOTES.md` has the model, the date, the prompts and the corrections.
- [ ] `check.py` says `ok` for everything.
- [ ] `git status` and `git diff --stat origin/claude/loving-dijkstra-ef79ru` show changes only in `art/gifts/incoming/`.
- [ ] No personal information in the author of the commits, the messages or the files.
- [ ] `art/gifts-1` was pushed.
