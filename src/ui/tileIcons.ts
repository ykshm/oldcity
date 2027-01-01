/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { GIFT_BUILDINGS, GIFT_SIZE } from '../giftTable';
import { AIRPORTBASE, COALBASE, CZB, DIRT, FIRESTBASE, FOUNTAIN, FULLSTADIUM, IZB, LHPOWER, LHRAIL, NUCLEARBASE,
         POLICESTBASE, PORTBASE, RIVER, ROADS, RZB } from '../tileValues';
import { TILE_PIXELS } from './camera';
import { ToolName } from './construction';
import { drawTile } from './mapView';

/*
 * Pictures of the tools, cut from the tile image.
 */

interface Icon {
  tile: number; // The top left one
  size: number; // In tiles
}

const ICONS: {[tool: string]: Icon} = {
  airport: {tile: AIRPORTBASE, size: 6},
  coal: {tile: COALBASE, size: 4},
  commercial: {tile: CZB - 4 + 9 * 11, size: 3}, // For the zones, one with buildings
  fire: {tile: FIRESTBASE, size: 3},
  industrial: {tile: IZB - 4 + 9 * 2, size: 3},
  nuclear: {tile: NUCLEARBASE, size: 4},
  park: {tile: FOUNTAIN, size: 1},
  police: {tile: POLICESTBASE, size: 3},
  port: {tile: PORTBASE, size: 4},
  rail: {tile: LHRAIL, size: 1},
  residential: {tile: RZB - 4 + 9 * 8, size: 3},
  road: {tile: ROADS, size: 1},
  stadium: {tile: FULLSTADIUM - 5, size: 4},
  wire: {tile: LHPOWER, size: 1},
};
GIFT_BUILDINGS.forEach(({firstTile, id}) => { ICONS[id] = {tile: firstTile, size: GIFT_SIZE}; });

// An island. The banks are those of new maps, see riverEdges in mapGenerator.js
const LANDFILL_TILES = [
  RIVER, 13, RIVER,
  9, DIRT, 17,
  RIVER, 5, RIVER,
];

export function paintIcon(canvas: HTMLCanvasElement, tileImage: HTMLImageElement, tool: ToolName) {
  const {tile, size} = tool === 'landfill' ? {tile: 0, size: 3} : ICONS[tool];
  canvas.width = canvas.height = size * TILE_PIXELS;
  const context = canvas.getContext('2d') as CanvasRenderingContext2D;

  for (let i = 0; i < size * size; i++) {
    drawTile(context, tileImage, tool === 'landfill' ? LANDFILL_TILES[i] : tile + i, i % size * TILE_PIXELS, Math.floor(i / size) * TILE_PIXELS);
  }
}
