/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { CONDBIT, POWERBIT, unpackValue } from '../tileFlags';
import { COMBASE, COMLAST, DIRT, FOOTBALLGAME1, INDBASE, LASTFIRE, LASTROAD, LVPOWER10, LVRAIL6, PORTBASE, RESBASE, TELELAST,
         TILE_COUNT, TINYEXP, TINYEXPLAST, UNUSED_TRASH6 } from '../tileValues';

/*
 * What the map of the whole city can show: the city itself, or some of what the simulation knows about each part of it.
 * These are the fourteen of the original (w_map.c and g_map.c, and the same limits).
 *
 * This only reads the simulation's figures. Nothing here needs a browser.
 */

export type OverviewKind = 'all' | 'residential' | 'commercial' | 'industrial' | 'transport' |
  'density' | 'growth' | 'landValue' | 'crime' | 'pollution' | 'traffic' | 'power' | 'fire' | 'police';

// As in the menus of the original: what is on the map, and what lies over it
export const PLAIN_KINDS: OverviewKind[] = ['all', 'residential', 'commercial', 'industrial', 'transport'];
export const LAYER_KINDS: OverviewKind[] = ['density', 'growth', 'landValue', 'crime', 'pollution', 'traffic', 'power', 'fire', 'police'];
export const OVERVIEW_KINDS = PLAIN_KINDS.concat(LAYER_KINDS);

export const NO_LEVEL = -1;

// Those of the original, from little to much
const LEVEL_COLOURS = ['#bfbfbf', '#ffff00', '#ff7f00', '#ff0000'];
// From shrinking fast to growing fast. The original has yellow for the first, which here means the second of four levels
const GROWTH_COLOURS = ['#ff0000', '#ff7f00', '#00a000', '#00ff00'];
// With power, without, and what only passes it on. The original has red for the first. Here red is where something is amiss
const POWER_COLOURS = ['#ffff00', '#ff0000', '#9f9fff'];

// The colour for each level. Empty if the kind has none
export function getLevelColours(kind: OverviewKind): string[] {
  return PLAIN_KINDS.indexOf(kind) !== -1 ? [] :
    kind === 'growth' ? GROWTH_COLOURS : kind === 'power' ? POWER_COLOURS : LEVEL_COLOURS;
}

// The limits of the original, GetCI
export function getLevel(value: number): number {
  return value < 50 ? NO_LEVEL : value < 100 ? 0 : value < 150 ? 1 : value < 200 ? 2 : 3;
}

export function getGrowthLevel(rate: number): number {
  return rate < -100 ? 0 : rate < -20 ? 1 : rate > 100 ? 3 : rate > 20 ? 2 : NO_LEVEL;
}

// The original looks only at the middle of each building. Here all of it is marked
export function getPowerLevel(rawValue: number): number {
  const tile = unpackValue(rawValue);
  if (tile <= LASTFIRE || (rawValue & CONDBIT) === 0) {
    return NO_LEVEL;
  }
  return tile < RESBASE ? 2 : (rawValue & POWERBIT) !== 0 ? 0 : 1;
}

// The tiles that some kinds leave out, from and up to these numbers. Bare land takes their place. Those of the original,
// where the tiles of chimneys and the like, from 844 on, belong to the industry
const LAST = TILE_COUNT - 1;
const TRANSPORT_HIDES = [[LASTROAD + 1, LVPOWER10], [UNUSED_TRASH6, UNUSED_TRASH6], [RESBASE, LAST]];
const HIDDEN: {[kind: string]: number[][]} = {
  commercial: [[LVRAIL6, COMBASE - 1], [COMLAST + 1, LAST]],
  industrial: [[RESBASE, INDBASE - 1], [PORTBASE, TELELAST], [TINYEXP, TINYEXPLAST], [FOOTBALLGAME1, LAST]],
  residential: [[COMBASE, LAST]],
  traffic: TRANSPORT_HIDES,
  transport: TRANSPORT_HIDES,
};

export function filterTile(kind: OverviewKind, tile: number): number {
  const hidden = HIDDEN[kind];
  return hidden !== undefined && hidden.some(([first, last]) => tile >= first && tile <= last) ? DIRT : tile;
}

interface Blocks {
  blockSize: number;
  get(x: number, y: number): number;
}

interface BlockMaps {
  [name: string]: Blocks;
}

// Where the figures come from
const SOURCES: {[kind: string]: {map: string, toLevel: (value: number) => number}} = {
  crime: {map: 'crimeRateMap', toLevel: getLevel},
  density: {map: 'populationDensityMap', toLevel: getLevel},
  fire: {map: 'fireStationEffectMap', toLevel: getLevel},
  growth: {map: 'rateOfGrowthMap', toLevel: getGrowthLevel},
  landValue: {map: 'landValueMap', toLevel: getLevel},
  police: {map: 'policeStationEffectMap', toLevel: getLevel},
  // The original adds this too
  pollution: {map: 'pollutionDensityMap', toLevel: (value) => getLevel(value + 10)},
  traffic: {map: 'trafficDensityMap', toLevel: getLevel},
};

// Says which level a place on the map has. NO_LEVEL if there is next to nothing
export function makeLevelFinder(kind: OverviewKind, blockMaps: BlockMaps):
    (x: number, y: number, rawValue: number) => number {
  if (kind === 'power') {
    return (_x, _y, rawValue) => getPowerLevel(rawValue);
  }
  const source = SOURCES[kind];
  if (source === undefined) {
    return () => NO_LEVEL;
  }
  const blocks = blockMaps[source.map];
  const {blockSize} = blocks;
  return (x, y) => source.toLevel(blocks.get(Math.floor(x / blockSize), Math.floor(y / blockSize)));
}
