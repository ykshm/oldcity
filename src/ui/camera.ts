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
// bottom on a phone, as the pause button floats there.
const MARGIN = 16;
const MARGIN_BOTTOM = 72;

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

export class Camera {
  x = 0;
  y = 0;
  tileSize = INITIAL_TILE_SIZE;
  viewport: Viewport = {width: 1, height: 1, left: 0, top: 0, right: 1, bottom: 1};

  // How much more is hidden at the bottom while there are things to build with. This doesn't count as a change of the
  // viewport, or the map would jump whenever they appear
  bottomInset = 0;

  constructor(readonly mapWidth: number, readonly mapHeight: number, private bottomMargin: number = MARGIN_BOTTOM) {}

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
    return this.range(this.mapHeight * tileSize, v.top, v.bottom - this.bottomInset, MARGIN, this.bottomMargin);
  }

  clampPosition() {
    const rx = this.rangeX();
    const ry = this.rangeY();
    this.x = clamp(this.x, rx.min, rx.max);
    this.y = clamp(this.y, ry.min, ry.max);
  }

  get isWithinRange(): boolean {
    const rx = this.rangeX();
    const ry = this.rangeY();
    return this.x >= rx.min && this.x <= rx.max && this.y >= ry.min && this.y <= ry.max;
  }

  // Puts a place on the map at a point on the screen, as far as the limits allow. The result depends on nothing but the
  // arguments, so whoever goes past a limit and comes back finds everything where it was
  hold(place: Point, screen: Point, tileSize: number) {
    const size = this.clampTileSize(tileSize);
    const rx = this.rangeX(size);
    const ry = this.rangeY(size);
    if (size === this.tileSize) {
      // The map may be beyond its limits already, if it was stopped on its way somewhere. It must not jump then, but it
      // can't go any further
      rx.min = Math.min(rx.min, this.x);
      rx.max = Math.max(rx.max, this.x);
      ry.min = Math.min(ry.min, this.y);
      ry.max = Math.max(ry.max, this.y);
    }
    this.tileSize = size;
    this.x = clamp(place.x * size - screen.x, rx.min, rx.max);
    this.y = clamp(place.y * size - screen.y, ry.min, ry.max);
  }

  // Makes the map larger or smaller, keeping the place at the given point on the screen where it is
  zoomAt(screen: Point, scale: number) {
    const size = this.clampTileSize(this.tileSize * scale);
    if (size !== this.tileSize) {
      this.hold(this.screenToMap(screen.x, screen.y), screen, size);
    }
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

  // Is any of a rectangle of the map to be seen?
  isInView(area: Area): boolean {
    const clear = this.getClearArea();
    const {left, top, right, bottom} = this.mapToScreen(area);
    return left < clear.right && right > clear.left && top < clear.bottom && bottom > clear.top;
  }

  // The position with the given place in the middle of the clear area
  getPositionCentring(mapX: number, mapY: number, tileSize: number = this.tileSize): Point {
    const {left, top, right, bottom} = this.getClearArea();
    const rx = this.rangeX(tileSize);
    const ry = this.rangeY(tileSize);
    return {x: clamp(mapX * tileSize - (left + right) / 2, rx.min, rx.max),
            y: clamp(mapY * tileSize - (top + bottom) / 2, ry.min, ry.max)};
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
