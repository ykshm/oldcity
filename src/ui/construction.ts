/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { GameTools as UntypedGameTools } from '../gameTools';
import { PresentId } from '../giftTable';
import { SOUND_EXPLOSIONHIGH, SOUND_EXPLOSIONLOW } from '../messages';
import { Random } from '../random';
import { TileUtils } from '../tileUtils';
import { AIRPORT, BRWH, DIRT, HRAILROAD, HROADPOWER, LASTPOWER, LASTRAIL, POWERBASE, RAILBASE, RAILHPOWERV, RAILVPOWERH,
         RESBASE, ROADBASE, SOMETINYEXP, TINYEXP, VRAILROAD, VROADPOWER, WATER_HIGH, WATER_LOW } from '../tileValues';
import { ZoneUtils } from '../zoneUtils';

/*
 * Finds out what a tool would do, and does it.
 *
 * To find out, the original tools are let loose on an overlay: a stand-in for the map that remembers the changes and
 * leaves the real map alone. Building runs the very same code on the real map, so the two can't disagree unless the map
 * changes in between.
 */

const GameTools = UntypedGameTools as any;

export type ToolName = 'airport' | 'bulldozer' | 'coal' | 'commercial' | 'fire' | 'industrial' | 'nuclear' | 'park' |
                       'police' | 'port' | 'rail' | 'residential' | 'road' | 'stadium' | 'wire' | PresentId;

export interface Place {
  x: number;
  y: number;
}

// build: the tool does something here. present: nothing left to do, e.g. there is a road already.
// blocked: it can't be done here
export type CellState = 'build' | 'present' | 'blocked';

export interface Cell extends Place {
  state: CellState;
}

// notWater: this only works on water. nearChannel: there is water, but it is too close to where the ships go
export type Verdict = 'ok' | 'noMoney' | 'needsClearing' | 'blocked' | 'nothing' | 'notWater' | 'nearChannel';

export interface Plan {
  verdict: Verdict;
  cost: number;
  // What to outline: for a building all the tiles it covers, otherwise the places the tool is applied to, and any more
  // that get destroyed along with them
  cells: Cell[];
  buildCount: number;
  blockedCount: number;
}

interface Tile {
  getValue(): number;
  isBulldozable(): boolean;
  isZone(): boolean;
}

interface TileMap {
  width: number;
  height: number;
  testBounds(x: number, y: number): boolean;
  getTile(x: number, y: number): Tile;
  getTileValue(x: number, y: number): number;
  setTo(x: any, y: any, tile?: Tile): void;
}

interface Budget {
  totalFunds: number;
  spend(amount: number): void;
}

const LINE_TOOLS: ToolName[] = ['road', 'rail', 'wire', 'bulldozer'];

// Those are applied from one place to another, the others to one place
export const isLineTool = (tool: ToolName) => LINE_TOOLS.indexOf(tool) !== -1;


// The parts of GameMap that the tools use
class OverlayMap implements TileMap {
  readonly width: number;
  readonly height: number;
  private changes: {[index: number]: Tile} = {};

  constructor(private map: TileMap) {
    this.width = map.width;
    this.height = map.height;
  }

  clear() {
    this.changes = {};
  }

  testBounds(x: number, y: number): boolean {
    return this.map.testBounds(x, y);
  }

  getTile(x: number, y: number): Tile {
    return this.changes[y * this.width + x] || this.map.getTile(x, y);
  }

  getTileValue(x: number, y: number): number {
    return this.getTile(x, y).getValue();
  }

  // Takes a place, as WorldEffects does
  setTo(place: Place, tile: Tile) {
    this.changes[place.y * this.width + place.x] = tile;
  }

  getChanges(): Array<Place & {value: number}> {
    return Object.keys(this.changes).map(Number).map((index) => ({
      value: this.changes[index].getValue(),
      x: index % this.width,
      y: Math.floor(index / this.width),
    }));
  }
}


// Parks and rubble come in several varieties, drawn at random. A mere preview must not disturb the sequence of random
// numbers, and which variety it would be doesn't matter
function withoutRandomness<T>(run: () => T): T {
  const random = Random as {getRandom(max: number): number};
  const original = random.getRandom;
  random.getRandom = () => 0;
  try {
    return run();
  } finally {
    random.getRandom = original;
  }
}


// The size of the building with this tile in its centre (the tile with the zone flag)
function getBuildingSize(centreValue: number): number {
  // checkZoneSize doesn't know about airports
  return centreValue === AIRPORT ? 6 : ZoneUtils.checkZoneSize(centreValue);
}


// The bulldozer brings down a whole building, but only when applied to the middle of it: elsewhere it has no effect.
// That is asking too much of a finger, so aim for the player. Returns the place itself if it isn't part of a building
export function findBulldozerTarget(map: TileMap, place: Place): Place {
  const tile = map.getTile(place.x, place.y);
  if (tile.getValue() < RESBASE || tile.isBulldozable()) {
    return place;
  }

  for (let y = place.y - 4; y <= place.y + 1; y++) {
    for (let x = place.x - 4; x <= place.x + 1; x++) {
      if (!map.testBounds(x, y) || !map.getTile(x, y).isZone()) {
        continue;
      }

      const value = map.getTileValue(x, y);
      const size = getBuildingSize(value);
      if (place.x <= x - 2 + size && place.y <= y - 2 + size) {
        // The airport's centre is the exception: there it is the tiles next to it that work
        return value === AIRPORT ? {x: x + 1, y} : {x, y};
      }
    }
  }

  return place;
}


export class Construction {
  // Called with the message for a sound when a building is blown up
  onSound: (message: string) => void = () => undefined;

  private overlay: OverlayMap;
  private tools: any;
  private previewTools: any;
  // The sounds asked for by the bulldozer, which doesn't know yet whether there is money for it
  private explosions: string[] = [];

  constructor(private map: TileMap, private budget: Budget) {
    this.overlay = new OverlayMap(map);
    this.tools = GameTools(map);
    this.previewTools = GameTools(this.overlay);
    [SOUND_EXPLOSIONHIGH, SOUND_EXPLOSIONLOW].forEach((message) => {
      this.tools.bulldozer.addEventListener(message, () => { this.explosions.push(message); });
    });
  }

  // The price in the list of tools. What is charged depends on the place too
  getPrice(tool: ToolName): number {
    // The bulldozer's nominal cost isn't what it charges
    return tool === 'bulldozer' ? this.tools.bulldozer.bulldozerCost : this.tools[tool].toolCost;
  }

  // The number of tiles along each side
  getSize(tool: ToolName): number {
    return this.tools[tool].size || 1;
  }

  // Buildings extend further right and down from the place they are built at than left and up. Returns the nearest place
  // where the whole building is on the map
  clampPlace(tool: ToolName, place: Place): Place {
    const size = this.getSize(tool);
    const before = size > 1 ? 1 : 0;
    const clamp = (value: number, length: number) => Math.min(Math.max(value, before), length - size + before);
    return {x: clamp(place.x, this.map.width), y: clamp(place.y, this.map.height)};
  }

  // What would happen? Changes nothing
  preview(tool: ToolName, places: Place[]): Plan {
    let cost = 0;
    const budget = {totalFunds: Infinity, spend: (amount: number) => { cost += amount; }};

    this.overlay.clear();
    const states = withoutRandomness(() => this.apply(tool, places, this.overlay, this.previewTools[tool], budget));
    const cells = isLineTool(tool) ? this.getLineCells(tool, places, states) : this.getBuildingCells(tool, places[0], states[0]);
    const count = (state: CellState) => states.filter((s) => s === state).length;
    const plan: Plan = {blockedCount: count('blocked'), buildCount: count('build'), cells, cost, verdict: 'ok'};

    if (tool === 'bulldozer') {
      plan.buildCount = cells.filter((cell) => cell.state === 'build').length;
    }

    if (plan.buildCount === 0) {
      plan.verdict = this.explainFailure(tool, plan);
    } else if (cost > this.budget.totalFunds) {
      plan.verdict = 'noMoney';
    }

    this.overlay.clear();
    return plan;
  }

  // Returns the amount spent
  build(tool: ToolName, places: Place[]): number {
    const before = this.budget.totalFunds;
    this.apply(tool, places, this.map, this.tools[tool], this.budget);
    return before - this.budget.totalFunds;
  }

  // Uses a tool on each of the places in turn, like dragging the mouse did in the original
  private apply(name: ToolName, places: Place[], map: TileMap, tool: any, budget: Budget): CellState[] {
    return places.map((place) => {
      const target = name === 'bulldozer' ? findBulldozerTarget(map, place) : place;
      const state = this.isPresent(name, map, target) ? 'present' : 'blocked';
      this.explosions = [];
      tool.doTool(target.x, target.y);
      if (!tool.modifyIfEnoughFunding(budget)) {
        return state;
      }
      this.explosions.forEach((message) => this.onSound(message));
      return 'build';
    });
  }

  // If the tool fails here, is that because there is no need for it?
  private isPresent(tool: ToolName, map: TileMap, place: Place): boolean {
    const value = map.getTileValue(place.x, place.y);
    const road = TileUtils.normalizeRoad(value) as number;

    switch (tool) {
      case 'road':
        return (road >= ROADBASE && road <= BRWH) || value === HRAILROAD || value === VRAILROAD;
      case 'rail':
        return (value >= RAILBASE && value <= LASTRAIL) || value === RAILHPOWERV || value === RAILVPOWERH;
      case 'wire':
        return (value >= POWERBASE && value <= LASTPOWER) || road === HROADPOWER || road === VROADPOWER;
      case 'bulldozer':
        return true;
      default:
        return false;
    }
  }

  private getBuildingCells(tool: ToolName, place: Place, state: CellState): Cell[] {
    const cells: Cell[] = [];
    const size = this.getSize(tool);
    const before = size > 1 ? 1 : 0;

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        cells.push({state, x: place.x - before + x, y: place.y - before + y});
      }
    }
    return cells;
  }

  private getLineCells(tool: ToolName, places: Place[], states: CellState[]): Cell[] {
    const cells: Cell[] = places.map(({x, y}, i) => ({state: states[i], x, y}));

    if (tool === 'bulldozer') {
      // Buildings explode
      this.overlay.getChanges().filter(({value}) => value >= TINYEXP && value < SOMETINYEXP).forEach(({x, y}) => {
        const known = cells.filter((cell) => cell.x === x && cell.y === y)[0];
        if (known) {
          known.state = 'build';
        } else {
          cells.push({state: 'build', x, y});
        }
      });
    }

    return cells;
  }

  private explainFailure(tool: ToolName, plan: Plan): Verdict {
    if (isLineTool(tool)) {
      return plan.blockedCount === 0 ? 'nothing' : 'blocked';
    }

    if (tool === 'landfill') {
      const isWater = plan.cells.map(({x, y}) => this.map.getTileValue(x, y))
        .every((value) => value >= WATER_LOW && value <= WATER_HIGH);
      return isWater ? 'nearChannel' : 'notWater';
    }

    // Only things that the bulldozer can clear are in the way
    const inTheWay = plan.cells.map(({x, y}) => this.map.getTile(x, y)).filter((tile) => tile.getValue() !== DIRT);
    return inTheWay.every((tile) => tile.isBulldozable()) ? 'needsClearing' : 'blocked';
  }
}


// The places on the way from one to another, along at most two straight lines
export function findPath(start: Place, end: Place, isHorizontalFirst: boolean): Place[] {
  const corner = isHorizontalFirst ? {x: end.x, y: start.y} : {x: start.x, y: end.y};
  const path = [start];

  [corner, end].forEach((target) => {
    let {x, y} = path[path.length - 1];
    while (x !== target.x || y !== target.y) {
      x += Math.sign(target.x - x);
      y += Math.sign(target.y - y);
      path.push({x, y});
    }
  });

  return path;
}
