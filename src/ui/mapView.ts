/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { Camera, Point, TILE_PIXELS } from './camera';
import { TileAnimator } from './tileAnimator';

/*
 * Paints the map, and the vehicles etc. on it, on a canvas that fills the screen.
 *
 * The map is kept at its original size on a set of offscreen canvases, each holding a square block of tiles. Only tiles
 * whose picture changed are painted there. The blocks in view are then copied to the screen at the current size. So the
 * cost of a frame hardly depends on how much of the map is visible.
 *
 * When the map is reduced, the reducing takes most of the time. As long as the size stays the same, a copy of the blocks
 * at that size is kept too.
 *
 * There are several blocks, rather than one canvas for the whole map, so that changing one tile doesn't oblige the
 * browser to upload or copy the image of the whole map.
 */

const BLOCK_TILES = 16;
const BLOCK_PIXELS = BLOCK_TILES * TILE_PIXELS;
const SPRITE_PIXELS = 48; // Spacing in the sprite image
const BACKGROUND = '#14181e';
const MAX_PIXEL_RATIO = 3;
const NOT_PAINTED = -1;
const LARGEST_REDUCTION = 0.75; // From this scale on, the reduced copy would take more memory than it's worth
const STEADY_TIME = 150; // ms without a change of size, before the copy is made

export interface Sprite {
  type: number;
  frame: number;
  x: number;
  y: number;
  xOffset: number;
  yOffset: number;
  width: number;
}

function getContext(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const context = canvas.getContext('2d', {alpha: false});
  if (context === null) {
    throw new Error('No canvas context');
  }
  return context;
}

function getPixelRatio(): number {
  return Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
}

// What it takes to paint something at a place on the map. All in device pixels
export interface Frame {
  tileSize: number;
  originX: number;
  originY: number;
  pixelRatio: number;
}

export class MapView {
  readonly animator: TileAnimator;
  // Paints on top of the map
  paintForeground: (context: CanvasRenderingContext2D, frame: Frame) => void = () => undefined;

  private context: CanvasRenderingContext2D;
  private pixelRatio = 1;
  private blocks: CanvasRenderingContext2D[] = [];
  private blocksPerRow: number;
  // The picture last painted for each tile of the map
  private painted: Int16Array;
  private rawValues: number[] = [];
  private lastScale = 0;
  private lastScaleChange = 0;
  private reduced: CanvasRenderingContext2D | null = null;
  private reducedScale = 0;
  // The blocks that changed since they were painted on the reduced copy
  private isStale: boolean[] = [];

  constructor(private canvas: HTMLCanvasElement, private map: any, private camera: Camera,
              private tileImage: HTMLImageElement, private spriteImage: HTMLImageElement) {
    this.context = getContext(canvas);
    this.animator = new TileAnimator(map);
    this.blocksPerRow = Math.ceil(map.width / BLOCK_TILES);
    this.painted = new Int16Array(map.width * map.height).fill(NOT_PAINTED);
  }

  // Resizes the canvas, which clears it: render must be called before the browser next paints
  resize(width: number, height: number) {
    this.pixelRatio = getPixelRatio();
    this.canvas.width = Math.round(width * this.pixelRatio);
    this.canvas.height = Math.round(height * this.pixelRatio);
  }

  isResizeNeeded(width: number, height: number): boolean {
    const ratio = getPixelRatio();
    return this.canvas.width !== Math.round(width * ratio) || this.canvas.height !== Math.round(height * ratio);
  }

  // Browsers may discard the contents of canvases while the page is in the background
  repaintEverything() {
    this.painted.fill(NOT_PAINTED);
  }

  // Safari is slow to give back the memory of canvases
  dispose() {
    this.blocks.forEach((block) => { block.canvas.width = 0; });
    this.dropReduced();
    this.canvas.width = 0;
  }

  // The offset, in CSS pixels, moves the picture without moving the camera
  render(sprites: Sprite[], offset: Point = {x: 0, y: 0}) {
    const {camera, canvas, context, map} = this;

    // From here on, everything is in device pixels. The origin is rounded to a whole number, so that each pixel of the
    // map keeps its shape while the map moves
    const scale = camera.tileSize * this.pixelRatio / TILE_PIXELS;
    const originX = Math.round((camera.x + offset.x) * this.pixelRatio);
    const originY = Math.round((camera.y + offset.y) * this.pixelRatio);
    const tileSize = scale * TILE_PIXELS;

    const left = Math.max(0, Math.floor(originX / tileSize));
    const top = Math.max(0, Math.floor(originY / tileSize));
    const right = Math.min(map.width, Math.ceil((originX + canvas.width) / tileSize));
    const bottom = Math.min(map.height, Math.ceil((originY + canvas.height) / tileSize));

    context.fillStyle = BACKGROUND;
    if (originX < 0 || originY < 0 || originX + canvas.width > map.width * tileSize ||
        originY + canvas.height > map.height * tileSize) {
      context.fillRect(0, 0, canvas.width, canvas.height);
    }

    if (right <= left || bottom <= top) {
      return;
    }

    this.updateBlocks(left, top, right, bottom);

    // Making the copy takes longer than a frame should. While two fingers change the size it would be for nothing
    const now = performance.now();
    if (scale !== this.lastScale) {
      this.lastScale = scale;
      this.lastScaleChange = now;
    }
    const reduced = scale < LARGEST_REDUCTION && now - this.lastScaleChange > STEADY_TIME ? this.prepareReduced(scale) : null;
    if (reduced === null) {
      if (scale >= LARGEST_REDUCTION) {
        this.dropReduced();
      }
      this.paintBlocks(context, scale, originX, originY, left, top, right, bottom);
    } else {
      this.paintBlocks(reduced, scale, 0, 0, left, top, right, bottom, this.isStale);
      const x = Math.max(0, originX);
      const y = Math.max(0, originY);
      const width = Math.min(reduced.canvas.width, originX + canvas.width) - x;
      const height = Math.min(reduced.canvas.height, originY + canvas.height) - y;
      context.drawImage(reduced.canvas, x, y, width, height, x - originX, y - originY, width, height);
    }

    for (const sprite of sprites) {
      this.paintSprite(sprite, scale, originX, originY);
    }

    this.paintForeground(context, {originX, originY, pixelRatio: this.pixelRatio, tileSize});
  }

  // Paints the blocks that contain the given tiles. If a list is given, only those marked in it, which clears the marks
  private paintBlocks(context: CanvasRenderingContext2D, scale: number, originX: number, originY: number, left: number,
                      top: number, right: number, bottom: number, marks?: boolean[]) {
    // Enlarge without blurring. When reducing, averaging looks better than dropping pixels
    context.imageSmoothingEnabled = scale < 1;
    context.imageSmoothingQuality = scale < 0.5 ? 'medium' : 'low';

    for (let row = Math.floor(top / BLOCK_TILES); row * BLOCK_TILES < bottom; row++) {
      for (let column = Math.floor(left / BLOCK_TILES); column * BLOCK_TILES < right; column++) {
        const index = row * this.blocksPerRow + column;
        if (marks !== undefined) {
          if (!marks[index]) {
            continue;
          }
          marks[index] = false;
        }

        // Rounding the edges, not the size, leaves no gaps between blocks
        const x = Math.round(column * BLOCK_PIXELS * scale);
        const y = Math.round(row * BLOCK_PIXELS * scale);
        const block = this.blocks[index].canvas;
        const blockRight = Math.round((column * BLOCK_PIXELS + block.width) * scale);
        const blockBottom = Math.round((row * BLOCK_PIXELS + block.height) * scale);
        context.drawImage(block, x - originX, y - originY, blockRight - x, blockBottom - y);
      }
    }
  }

  private prepareReduced(scale: number): CanvasRenderingContext2D {
    if (this.reduced === null) {
      this.reduced = getContext(document.createElement('canvas'));
    }
    if (this.reducedScale !== scale) {
      this.reducedScale = scale;
      this.reduced.canvas.width = Math.round(this.map.width * TILE_PIXELS * scale);
      this.reduced.canvas.height = Math.round(this.map.height * TILE_PIXELS * scale);
      this.blocks.forEach((_, index) => { this.isStale[index] = true; });
    }
    return this.reduced;
  }

  private dropReduced() {
    if (this.reduced !== null) {
      this.reduced.canvas.width = 0;
      this.reduced = null;
      this.reducedScale = 0;
    }
  }

  private updateBlocks(left: number, top: number, right: number, bottom: number) {
    const {animator, map, painted} = this;
    const width = right - left;
    const rawValues = map.getTileValuesForPainting(left, top, width, bottom - top, this.rawValues);

    for (let y = top; y < bottom; y++) {
      for (let x = left; x < right; x++) {
        const frame = animator.getFrame(rawValues[(y - top) * width + x - left], x, y);
        const index = y * map.width + x;

        if (painted[index] !== frame) {
          painted[index] = frame;
          this.paintTile(frame, x, y);
        }
      }
    }
  }

  private paintTile(frame: number, x: number, y: number) {
    const column = Math.floor(x / BLOCK_TILES);
    const row = Math.floor(y / BLOCK_TILES);
    const index = row * this.blocksPerRow + column;
    if (this.blocks[index] === undefined) {
      this.blocks[index] = this.makeBlock(column, row);
    }

    this.isStale[index] = true;
    drawTile(this.blocks[index], this.tileImage, frame,
             (x - column * BLOCK_TILES) * TILE_PIXELS, (y - row * BLOCK_TILES) * TILE_PIXELS);
  }

  private makeBlock(column: number, row: number): CanvasRenderingContext2D {
    const block = document.createElement('canvas');
    block.width = Math.min(BLOCK_TILES, this.map.width - column * BLOCK_TILES) * TILE_PIXELS;
    block.height = Math.min(BLOCK_TILES, this.map.height - row * BLOCK_TILES) * TILE_PIXELS;
    return getContext(block);
  }

  private paintSprite(sprite: Sprite, scale: number, originX: number, originY: number) {
    // A frame of 0 marks a sprite that is about to be removed
    if (sprite.frame === 0) {
      return;
    }

    const size = Math.round(sprite.width * scale);
    const x = Math.round((sprite.x + sprite.xOffset) * scale) - originX;
    const y = Math.round((sprite.y + sprite.yOffset) * scale) - originY;
    if (x + size <= 0 || y + size <= 0 || x >= this.canvas.width || y >= this.canvas.height) {
      return;
    }

    this.context.drawImage(this.spriteImage, (sprite.frame - 1) * SPRITE_PIXELS, (sprite.type - 1) * SPRITE_PIXELS,
                           sprite.width, sprite.width, x, y, size, size);
  }
}


export function drawTile(context: CanvasRenderingContext2D, tileImage: HTMLImageElement, tile: number,
                         x: number, y: number) {
  const tilesPerRow = tileImage.naturalWidth / TILE_PIXELS;
  context.drawImage(tileImage, tile % tilesPerRow * TILE_PIXELS, Math.floor(tile / tilesPerRow) * TILE_PIXELS,
                    TILE_PIXELS, TILE_PIXELS, x, y, TILE_PIXELS, TILE_PIXELS);
}
