/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

/*
 * The camera: which part of the map is on screen, and how large.
 *
 * All lengths are CSS pixels. A map position is measured in tiles, and may be fractional.
 *
 *   screen x = map x * tileSize - x
 *
 * This file is pure arithmetic, so that it can be tested without a browser.
 */

export const TILE_PIXELS = 16; // Size of a tile in the tile image
export const MAX_TILE_SIZE = 48;
export const INITIAL_TILE_SIZE = 32;

// The part of the screen that is not hidden behind the bars, or by the notch
export interface Viewport {
  width: number;
  height: number;
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface Area {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface Range {
  min: number;
  max: number;
}

export interface Point {
  x: number;
  y: number;
}

// How far past the map's edges one can scroll, so that the outermost tiles are clear of the bars. There is more at the
// bottom, as the pause button floats there.
const MARGIN = 16;
const MARGIN_BOTTOM = 72;

// Beyond the limits the map follows the finger with increasing resistance
const RESISTANCE = 0.55;

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

export class Camera {
  x = 0;
  y = 0;
  tileSize = INITIAL_TILE_SIZE;
  viewport: Viewport = {width: 1, height: 1, left: 0, top: 0, right: 1, bottom: 1};

  // How much more is hidden at the bottom while there are things to build with. This doesn't count as a change of the
  // viewport, or the map would jump whenever they appear
  bottomInset = 0;

  constructor(readonly mapWidth: number, readonly mapHeight: number) {}

  // The size at which the whole map fits between the bars
  get minTileSize(): number {
    const v = this.viewport;
    const fit = Math.min((v.right - v.left) / this.mapWidth, (v.bottom - v.top) / this.mapHeight);
    return clamp(fit, 0.5, MAX_TILE_SIZE);
  }

  clampTileSize(size: number): number {
    return clamp(size, this.minTileSize, MAX_TILE_SIZE);
  }

  rangeX(tileSize: number = this.tileSize): Range {
    const v = this.viewport;
    return this.range(this.mapWidth * tileSize, v.left, v.right, MARGIN, MARGIN);
  }

  rangeY(tileSize: number = this.tileSize): Range {
    const v = this.viewport;
    return this.range(this.mapHeight * tileSize, v.top, v.bottom - this.bottomInset, MARGIN, MARGIN_BOTTOM);
  }

  clampPosition() {
    const rx = this.rangeX();
    const ry = this.rangeY();
    this.x = clamp(this.x, rx.min, rx.max);
    this.y = clamp(this.y, ry.min, ry.max);
  }

  // Changes the size of the screen, keeping the same place in the middle
  setViewport(viewport: Viewport) {
    const centre = this.getCentre();
    const wasFitted = this.tileSize <= this.minTileSize * 1.001;

    this.viewport = viewport;
    this.tileSize = wasFitted ? this.minTileSize : this.clampTileSize(this.tileSize);
    this.centreOn(centre.x, centre.y);
  }

  getCentre(): Point {
    const v = this.viewport;
    return this.screenToMap((v.left + v.right) / 2, (v.top + v.bottom) / 2);
  }

  centreOn(mapX: number, mapY: number) {
    const v = this.viewport;
    this.x = mapX * this.tileSize - (v.left + v.right) / 2;
    this.y = mapY * this.tileSize - (v.top + v.bottom) / 2;
    this.clampPosition();
  }

  // The part of the screen where nothing hides the map
  getClearArea(): Area {
    const {left, top, right, bottom} = this.viewport;
    return {left, top, right, bottom: bottom - this.bottomInset};
  }

  // Where on the screen a rectangle of the map is
  mapToScreen(area: Area): Area {
    const {tileSize, x, y} = this;
    return {left: area.left * tileSize - x, top: area.top * tileSize - y,
            right: area.right * tileSize - x, bottom: area.bottom * tileSize - y};
  }

  // The position with the given place in the middle of the clear area
  getPositionCentring(mapX: number, mapY: number, tileSize: number = this.tileSize): Point {
    const {left, top, right, bottom} = this.getClearArea();
    const rx = this.rangeX(tileSize);
    const ry = this.rangeY(tileSize);
    return {x: clamp(mapX * tileSize - (left + right) / 2, rx.min, rx.max),
            y: clamp(mapY * tileSize - (top + bottom) / 2, ry.min, ry.max)};
  }

  // Returns the position that brings a rectangle of the map into the clear, moving the map no more than necessary
  getPositionShowing(area: Area, margin: number): Point {
    const clear = this.getClearArea();
    const screen = this.mapToScreen(area);
    const shift = (start: number, end: number, clearStart: number, clearEnd: number) => {
      if (end - start > clearEnd - clearStart) {
        return (start + end - clearStart - clearEnd) / 2;
      }
      return Math.min(start - clearStart, 0) + Math.max(end - clearEnd, 0);
    };
    const rx = this.rangeX();
    const ry = this.rangeY();
    return {
      x: clamp(this.x + shift(screen.left, screen.right, clear.left + margin, clear.right - margin), rx.min, rx.max),
      y: clamp(this.y + shift(screen.top, screen.bottom, clear.top + margin, clear.bottom - margin), ry.min, ry.max),
    };
  }

  screenToMap(screenX: number, screenY: number): Point {
    return {x: (screenX + this.x) / this.tileSize, y: (screenY + this.y) / this.tileSize};
  }

  private range(mapLength: number, start: number, end: number, before: number, after: number): Range {
    const spare = mapLength - (end - start);

    if (spare <= 0) {
      // Smaller than the screen: keep it in the middle
      const centred = spare / 2 - start;
      return {min: centred, max: centred};
    }

    // The margins grow gradually from nothing, or the map would jump on crossing the size where it exactly fits
    const share = Math.min(1, spare / 100);
    return {min: -start - before * share, max: mapLength - end + after * share};
  }
}


// Given where the finger has dragged the map to, returns where the map should be shown
export function withResistance(position: number, range: Range, screenLength: number): number {
  const limit = clamp(position, range.min, range.max);
  const excess = Math.abs(position - limit);
  if (excess === 0) {
    return position;
  }

  const shown = screenLength * (1 - 1 / (excess * RESISTANCE / screenLength + 1));
  return position < limit ? limit - shown : limit + shown;
}


// The inverse of the above
export function withoutResistance(shown: number, range: Range, screenLength: number): number {
  const limit = clamp(shown, range.min, range.max);
  const excess = Math.min(Math.abs(shown - limit), screenLength * 0.95);
  if (excess === 0) {
    return shown;
  }

  const position = (1 / (1 - excess / screenLength) - 1) * screenLength / RESISTANCE;
  return shown < limit ? limit - position : limit + position;
}
