/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { QueryTool as UntypedQueryTool } from '../queryTool';
import { CHURCH1BASE, CHURCH7LAST, CHURCHBASE, COMBASE, HOSPITALBASE, LASTTINYEXP, TINYEXP } from '../tileValues';

/*
 * What is known about a place on the map.
 */

const QueryTool = UntypedQueryTool as any;

// All but zone are positions in the list of the same name in strings.ts
export interface Inspection {
  zone: string;
  density: number;
  landValue: number;
  crime: number;
  pollution: number;
  growth: number;
}

// In the order of zoneTypes in text.js. Some of the originals are jokes, or say how the tile is drawn
const ZONES = ['clear', 'water', 'trees', 'rubble', 'flood', 'radiation', 'fire', 'road', 'wire', 'rail', 'residential',
               'commercial', 'industrial', 'port', 'airport', 'coal', 'fireStation', 'police', 'stadium', 'nuclear',
               'bridge', 'airport', 'park', 'industrial', 'stadium', 'bridge', 'nuclear'];

export function inspect(map: any, x: number, y: number, blockMaps: any): Inspection {
  const found = new QueryTool(map).inspect(x, y, blockMaps);
  const {pollution, rate} = found.raw;

  return {
    crime: found.crime,
    density: found.density,
    // For these two, the Javascript version dropped some cases of the original, micropolis-engine/src/tool.cpp,
    // getDensity. A place that doesn't change was called "Declining", and one in decline "Fast Growth"
    growth: rate < 0 ? 0 : rate === 0 ? 1 : rate > 100 ? 3 : 2,
    landValue: found.landValue,
    pollution: pollution > 0 && pollution < 64 ? 1 : found.pollution,
    zone: findSpecialZone(map.getTileValue(x, y)) || ZONES[found.zoneType],
  };
}


// Those that the original takes for something else
function findSpecialZone(tile: number): string | null {
  if (tile >= HOSPITALBASE && tile < CHURCHBASE) {
    return 'hospital';
  }
  if ((tile >= CHURCHBASE && tile < COMBASE) || (tile >= CHURCH1BASE && tile <= CHURCH7LAST)) {
    return 'church';
  }
  return tile >= TINYEXP && tile <= LASTTINYEXP ? 'rubble' : null;
}
