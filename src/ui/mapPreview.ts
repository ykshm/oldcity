/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { TILE_PIXELS } from './camera';
import { drawTile } from './mapView';

/*
 * Paints a small picture of a whole map.
 */

const SIZE = 6; // Pixels per tile. The browser scales it to the space there is

export function paintMapPreview(canvas: HTMLCanvasElement, map: any, tileImage: HTMLImageElement) {
  canvas.width = map.width * SIZE;
  canvas.height = map.height * SIZE;
  const context = canvas.getContext('2d') as CanvasRenderingContext2D;
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'medium';

  // Reducing a tile right from the image would mix in its neighbours
  const tiles: {[tile: number]: HTMLCanvasElement} = {};
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      const value = map.getTileValue(x, y);
      if (tiles[value] === undefined) {
        const tile = tiles[value] = document.createElement('canvas');
        tile.width = tile.height = TILE_PIXELS;
        drawTile(tile.getContext('2d') as CanvasRenderingContext2D, tileImage, value, 0, 0);
      }
      context.drawImage(tiles[value], x * SIZE, y * SIZE, SIZE, SIZE);
    }
  }
  // Safari is slow to give back the memory of canvases
  Object.keys(tiles).forEach((value) => { tiles[Number(value)].width = 0; });
}
