/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { Frame } from './mapView';

/*
 * Paints the edges of the tiles, to help with aiming. All edges look the same: buildings can start at any tile, so
 * stronger lines at every third would suggest places that don't exist.
 */

const SMALLEST_TILE = 12; // px. Any smaller, and the lines would hide the map
// Next to each other, so that one of them shows on any tile
const DARK = 'rgba(0, 0, 0, 0.3)';
const LIGHT = 'rgba(255, 255, 255, 0.3)';

// The places on the canvas of the edges in view, along one axis. Rounded as the map itself is, so the lines are sharp
export function findEdges(tileSize: number, origin: number, canvasLength: number, mapLength: number): number[] {
  const first = Math.max(0, Math.ceil(origin / tileSize));
  const last = Math.min(mapLength, Math.floor((origin + canvasLength) / tileSize));
  const edges: number[] = [];
  for (let i = first; i <= last; i++) {
    edges.push(Math.round(i * tileSize) - origin);
  }
  return edges;
}

export function paintGrid(context: CanvasRenderingContext2D, frame: Frame, mapWidth: number, mapHeight: number) {
  const {originX, originY, pixelRatio, tileSize} = frame;
  if (tileSize < SMALLEST_TILE * pixelRatio) {
    return;
  }

  const {width, height} = context.canvas;
  const columns = findEdges(tileSize, originX, width, mapWidth);
  const rows = findEdges(tileSize, originY, height, mapHeight);
  // The map may end within the screen
  const left = Math.max(0, -originX);
  const top = Math.max(0, -originY);
  const right = Math.min(width, Math.round(mapWidth * tileSize) - originX);
  const bottom = Math.min(height, Math.round(mapHeight * tileSize) - originY);
  // Whole device pixels. Both together are about as wide as one of the page's
  const thickness = Math.max(1, Math.round(pixelRatio / 2));

  [{colour: DARK, offset: -thickness}, {colour: LIGHT, offset: 0}].forEach(({colour, offset}) => {
    // One by one: with all of them in one path, it takes the browser much longer
    context.fillStyle = colour;
    columns.forEach((x) => context.fillRect(x + offset, top, thickness, bottom - top));
    rows.forEach((y) => context.fillRect(left, y + offset, right - left, thickness));
  });
}
