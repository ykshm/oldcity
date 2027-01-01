/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { findGiftByTile, getGiftCentre, GIFT_SIZE, GiftBuilding, GiftBuildingId, isGiftTile } from '../giftTable';
import { Position } from '../position';
import { QueryTool as UntypedQueryTool } from '../queryTool';
import { CHURCHBASE, COMBASE, HOSPITALBASE, LASTTINYEXP, TINYEXP } from '../tileValues';
import { Traffic as UntypedTraffic } from '../traffic';

/*
 * What is known about a place on the map.
 */

const QueryTool = UntypedQueryTool as any;
const Traffic = UntypedTraffic as any;

// Whether a building that the city was given has what it needs
export interface GiftCondition {
  hasPower: boolean;
  hasRoad: boolean;
  // Without the tile in its middle, it is no longer a building, although the others are still there
  isWhole: boolean;
}

// All but the first three are positions in the list of the same name in strings.ts
export interface Inspection {
  zone: string;
  // Which one, if the zone is "gift"
  gift: GiftBuildingId | null;
  condition: GiftCondition | null;
  // What the city owes the bank, or null if it has never borrowed
  debt: number | null;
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

export function inspect(map: any, x: number, y: number, blockMaps: any, debt: number | null = null): Inspection {
  const found = new QueryTool(map).inspect(x, y, blockMaps);
  const {pollution, rate} = found.raw;
  const gift = findGiftByTile(map.getTileValue(x, y));

  return {
    condition: gift === null ? null : findCondition(map, x, y, gift),
    crime: found.crime,
    debt,
    density: found.density,
    gift: gift === null ? null : gift.id,
    // For these two, the Javascript version dropped some cases of the original, micropolis-engine/src/tool.cpp,
    // getDensity. A place that doesn't change was called "Declining", and one in decline "Fast Growth"
    growth: rate < 0 ? 0 : rate === 0 ? 1 : rate > 100 ? 3 : 2,
    landValue: found.landValue,
    pollution: pollution > 0 && pollution < 64 ? 1 : found.pollution,
    zone: findSpecialZone(map.getTileValue(x, y)) || ZONES[found.zoneType],
  };
}


// As the simulation sees it, see giftFound in gifts.ts and addCover in emergencyServices.js
function findCondition(map: any, x: number, y: number, building: GiftBuilding): GiftCondition {
  const place = map.getTileValue(x, y) - building.firstTile;
  const middle = {x: x - place % GIFT_SIZE + 1, y: y - Math.floor(place / GIFT_SIZE) + 1};
  const isWhole = map.testBounds(middle.x, middle.y) && map.getTileValue(middle.x, middle.y) === getGiftCentre(building);
  return {
    hasPower: isWhole && map.getTile(middle.x, middle.y).isPowered(),
    hasRoad: isWhole && new Traffic(map).findPerimeterRoad(new Position(middle.x, middle.y)),
    isWhole,
  };
}


// Those that the original takes for something else
function findSpecialZone(tile: number): string | null {
  // These have names of their own
  if (isGiftTile(tile)) {
    return 'gift';
  }
  if (tile >= HOSPITALBASE && tile < CHURCHBASE) {
    return 'hospital';
  }
  // The church of the original. This game shows it as a school (decided by the owner on 2027-01-01)
  if (tile >= CHURCHBASE && tile < COMBASE) {
    return 'school';
  }
  return tile >= TINYEXP && tile <= LASTTINYEXP ? 'rubble' : null;
}
