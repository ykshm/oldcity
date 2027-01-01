/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { Point, TILE_PIXELS } from './camera';
import { byId } from './dom';
import { drawTile } from './mapView';

/*
 * The map behind the window of the first screen, on a computer: it looks like the game, before there is one. It stands
 * still, and nothing in it can be pressed.
 */

const SCALE = 2; // times the original size, as the game has at first

// Where a map begins that should have a place in the middle of the screen, without leaving any of the screen empty
export const findStart = (place: number, mapLength: number, screenLength: number) =>
  Math.round(Math.max(0, Math.min(place - screenLength / 2, mapLength - screenLength)));

export class StartBackdrop {
  private canvas = byId<HTMLCanvasElement>('startBackdrop');

  private map: any = null;

  // getMap: only asked if it takes one. centre: in tiles. Null for the middle of the map
  constructor(private getMap: () => any, private centre: Point | null, private tileImage: HTMLImageElement) {
    window.addEventListener('resize', this.paint);
    this.paint();
  }

  dispose() {
    window.removeEventListener('resize', this.paint);
    // Safari is slow to give back the memory of canvases
    this.canvas.width = this.canvas.height = 0;
  }

  // The stylesheet hides it on a phone, where it has no size then
  paint = () => {
    const {canvas, tileImage} = this;
    const {clientHeight, clientWidth} = canvas;
    const ratio = window.devicePixelRatio || 1;
    const width = canvas.width = Math.round(clientWidth * ratio);
    const height = canvas.height = Math.round(clientHeight * ratio);
    if (width === 0 || height === 0) {
      return;
    }

    const map = this.map = this.map || this.getMap();
    const {x: centreX, y: centreY} = this.centre || {x: map.width / 2, y: map.height / 2};
    // A whole number, for the dots to be sharp, and enough for the map to fill the screen
    const scale = Math.max(Math.round(SCALE * ratio), Math.ceil(width / map.width / TILE_PIXELS),
                           Math.ceil(height / map.height / TILE_PIXELS));
    const size = TILE_PIXELS * scale;
    const left = findStart(centreX * size, map.width * size, width);
    const top = findStart(centreY * size, map.height * size, height);
    const context = canvas.getContext('2d', {alpha: false}) as CanvasRenderingContext2D;
    context.imageSmoothingEnabled = false;
    context.setTransform(scale, 0, 0, scale, -left, -top);
    for (let y = Math.floor(top / size); y * size < top + height; y++) {
      for (let x = Math.floor(left / size); x * size < left + width; x++) {
        drawTile(context, tileImage, map.getTileValue(x, y), x * TILE_PIXELS, y * TILE_PIXELS);
      }
    }
  }
}
