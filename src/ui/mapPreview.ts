/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { unpackValue } from '../tileFlags';
import { TILE_COUNT } from '../tileValues';
import { TILE_PIXELS } from './camera';
import { drawTile } from './mapView';
import { filterTile, getLevelColours, makeLevelFinder, NO_LEVEL, OverviewKind } from './overviewKinds';

/*
 * Small pictures of a whole map: one that is painted once, for the screens before the game, and one that keeps up with the
 * city, for the screen for computers.
 */

const SIZE = 6; // Pixels per tile. The browser scales it to the space there is

export function paintMapPreview(canvas: HTMLCanvasElement, map: any, tileImage: HTMLImageElement, size: number = SIZE) {
  canvas.width = map.width * size;
  canvas.height = map.height * size;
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
      context.drawImage(tiles[value], x * size, y * size, size, size);
    }
  }
  // Safari is slow to give back the memory of canvases
  Object.keys(tiles).forEach((value) => { tiles[Number(value)].width = 0; });
}


// Pixels per tile of the one that keeps up. Each is the mean of a quarter of the tile
export const LIVE_SIZE = 2;
const QUARTER = TILE_PIXELS / LIVE_SIZE;

// As in the data of a canvas, where the first byte is red
const toPixel = (red: number, green: number, blue: number) => (255 << 24 | blue << 16 | green << 8 | red) >>> 0;
const parseColour = (text: string) => {
  const value = parseInt(text.slice(1), 16);
  return toPixel(value >> 16, value >> 8 & 255, value & 255);
};

// Dark and nearly grey, so that the colours on top can be told from those of the map
const subdue = (red: number, green: number, blue: number) => {
  const grey = 0.3 * red + 0.6 * green + 0.1 * blue;
  const mix = (part: number) => Math.round((part * 0.35 + grey * 0.65) * 0.55);
  return toPixel(mix(red), mix(green), mix(blue));
};

export class LiveMap {
  private context: CanvasRenderingContext2D;
  private image: ImageData;
  private pixels: Uint32Array;
  // The quarters of each tile, as they are and subdued
  private clear = new Uint32Array(TILE_COUNT * LIVE_SIZE * LIVE_SIZE);
  private subdued = new Uint32Array(TILE_COUNT * LIVE_SIZE * LIVE_SIZE);
  private rawValues: number[] = [];

  constructor(private canvas: HTMLCanvasElement, private map: any, private blockMaps: any, tileImage: HTMLImageElement) {
    canvas.width = map.width * LIVE_SIZE;
    canvas.height = map.height * LIVE_SIZE;
    this.context = canvas.getContext('2d', {alpha: false}) as CanvasRenderingContext2D;
    this.image = this.context.createImageData(canvas.width, canvas.height);
    this.pixels = new Uint32Array(this.image.data.buffer);
    this.reduceTiles(tileImage);
  }

  // Cheap enough to call now and then without knowing whether anything changed. Returns true if it did
  paint(kind: OverviewKind): boolean {
    const {map, pixels} = this;
    const {width, height} = map;
    const colours = getLevelColours(kind).map(parseColour);
    const tiles = colours.length > 0 ? this.subdued : this.clear;
    const findLevel = makeLevelFinder(kind, this.blockMaps);
    const rawValues = map.getTileValuesForPainting(0, 0, width, height, this.rawValues);
    const rowLength = width * LIVE_SIZE;
    let hasChanged = false;

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const rawValue = rawValues[y * width + x];
        const level = findLevel(x, y, rawValue);
        const first = filterTile(kind, unpackValue(rawValue)) * LIVE_SIZE * LIVE_SIZE;
        for (let i = 0; i < LIVE_SIZE * LIVE_SIZE; i++) {
          const index = (y * LIVE_SIZE + Math.floor(i / LIVE_SIZE)) * rowLength + x * LIVE_SIZE + i % LIVE_SIZE;
          const pixel = level === NO_LEVEL ? tiles[first + i] : colours[level];
          if (pixels[index] !== pixel) {
            pixels[index] = pixel;
            hasChanged = true;
          }
        }
      }
    }

    if (hasChanged) {
      this.context.putImageData(this.image, 0, 0);
    }
    return hasChanged;
  }

  // Browsers may discard the contents of canvases while the page is in the background
  repaint() {
    this.context.putImageData(this.image, 0, 0);
  }

  // Safari is slow to give back the memory of canvases
  dispose() {
    this.canvas.width = this.canvas.height = 0;
  }

  private reduceTiles(tileImage: HTMLImageElement) {
    const sheet = document.createElement('canvas');
    const {naturalWidth: width, naturalHeight: height} = tileImage;
    sheet.width = width;
    sheet.height = height;
    const context = sheet.getContext('2d', {willReadFrequently: true}) as CanvasRenderingContext2D;
    context.drawImage(tileImage, 0, 0);
    const {data} = context.getImageData(0, 0, width, height);
    sheet.width = 0;

    const tilesPerRow = width / TILE_PIXELS;
    for (let index = 0; index < this.clear.length; index++) {
      const tile = Math.floor(index / (LIVE_SIZE * LIVE_SIZE));
      const quarter = index % (LIVE_SIZE * LIVE_SIZE);
      const left = tile % tilesPerRow * TILE_PIXELS + quarter % LIVE_SIZE * QUARTER;
      const top = Math.floor(tile / tilesPerRow) * TILE_PIXELS + Math.floor(quarter / LIVE_SIZE) * QUARTER;
      const sums = [0, 0, 0];
      for (let i = 0; i < QUARTER * QUARTER; i++) {
        const at = ((top + Math.floor(i / QUARTER)) * width + left + i % QUARTER) * 4;
        sums.forEach((_, part) => { sums[part] += data[at + part]; });
      }
      const [red, green, blue] = sums.map((sum) => Math.round(sum / (QUARTER * QUARTER)));
      this.clear[index] = toPixel(red, green, blue);
      this.subdued[index] = subdue(red, green, blue);
    }
  }
}
