/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { Area } from './camera';
import { Cell, Construction, findArea, findPath, isAreaTool, isLineTool, Place, Plan, ToolName } from './construction';

/*
 * What the player has marked on the map but not built yet, from choosing a tool to building.
 *
 * Buildings have one place. Roads etc. run from a start to an end; until the end is chosen, they are one tile long. The
 * bulldozer has a start and an end too, but clears the whole rectangle with those at its corners.
 */

// A second press this soon after the outline appeared or moved is an accidental double tap. It must not build
const GUARD_TIME = 300; // ms

export type PressResult = 'marked' | 'build' | 'useButton' | 'ignored';

// Whether pressing the outline of a building builds it. If not, it either moves to where it was pressed, as it is too
// small on the screen to be hit reliably, or stays, as this building is so expensive that it takes the button
export type OutlineUse = 'build' | 'move' | 'none';

export interface Built {
  tool: ToolName;
  cost: number;
  cells: Cell[];
}

export class Placement {
  tool: ToolName | null = null;
  start: Place | null = null;
  end: Place | null = null;
  plan: Plan | null = null;

  private isHorizontalFirst = true;
  private changedAt = -Infinity;

  constructor(private construction: Construction) {}

  get isLine(): boolean {
    return this.tool !== null && isLineTool(this.tool);
  }

  get isArea(): boolean {
    return this.tool !== null && isAreaTool(this.tool);
  }

  // Everything that is marked, and what goes with it. The right and bottom edges are not part of it
  getBounds(): Area | null {
    const {plan, start} = this;
    if (plan === null || start === null) {
      return null;
    }

    const places = (plan.cells as Place[]).concat(start, this.end || start);
    const bounds = {bottom: start.y + 1, left: start.x, right: start.x + 1, top: start.y};
    places.forEach(({x, y}) => {
      bounds.left = Math.min(bounds.left, x);
      bounds.top = Math.min(bounds.top, y);
      bounds.right = Math.max(bounds.right, x + 1);
      bounds.bottom = Math.max(bounds.bottom, y + 1);
    });
    return bounds;
  }

  get hasCorner(): boolean {
    const {start, end} = this;
    return !this.isArea && start !== null && end !== null && start.x !== end.x && start.y !== end.y;
  }

  selectTool(tool: ToolName | null) {
    this.cancel();
    this.tool = tool;
  }

  cancel() {
    this.start = this.end = this.plan = null;
  }

  // The player pressed a place on the map
  press(place: Place, now: number, outlineUse: OutlineUse): PressResult {
    if (this.tool === null) {
      return 'ignored';
    }

    if (!this.isLine) {
      if (outlineUse !== 'move' && this.covers(place)) {
        return this.isGuarded(now) || !this.isBuildable ? 'ignored' : outlineUse === 'build' ? 'build' : 'useButton';
      }
      this.moveBuilding(place, now);
    } else if (this.start === null) {
      this.start = place;
      this.update(now);
    } else {
      this.setEnd(place, now);
    }

    return 'marked';
  }

  moveBuilding(place: Place, now: number) {
    const start = this.construction.clampPlace(this.tool as ToolName, place);
    if (this.start === null || start.x !== this.start.x || start.y !== this.start.y) {
      this.start = start;
      this.update(now);
    }
  }

  setEnd(place: Place, now: number) {
    const start = this.start as Place;
    const old = this.end;
    if (old !== null && old.x === place.x && old.y === place.y) {
      return;
    }

    // Once there is a direction, stick to it: a line shouldn't flip while its end is being adjusted
    if (old === null) {
      this.isHorizontalFirst = Math.abs(place.x - start.x) >= Math.abs(place.y - start.y);
    } else if (!this.hasCorner) {
      this.isHorizontalFirst = old.y === start.y;
    }

    this.end = place.x === start.x && place.y === start.y ? null : place;
    this.update(now);
  }

  turnCorner(now: number) {
    this.isHorizontalFirst = !this.isHorizontalFirst;
    this.update(now);
  }

  // Works out the plan again, as the city lives on while the player ponders. Returns true if it changed
  refresh(): boolean {
    const old = this.plan;
    if (old === null) {
      return false;
    }
    this.plan = this.makePlan();
    return !isSamePlan(old, this.plan);
  }

  get isBuildable(): boolean {
    return this.plan !== null && this.plan.verdict === 'ok';
  }

  isGuarded(now: number): boolean {
    return now - this.changedAt < GUARD_TIME;
  }

  // Builds, but only what the player has been shown: returns null if that no longer holds, with the plan brought up to
  // date
  build(): Built | null {
    if (!this.isBuildable || this.refresh()) {
      return null;
    }

    const tool = this.tool as ToolName;
    const cells = (this.plan as Plan).cells;
    const cost = this.construction.build(tool, this.getPlaces());
    this.cancel();
    return {tool, cost, cells};
  }

  covers(place: Place): boolean {
    return this.plan !== null && this.plan.cells.some((cell) => cell.x === place.x && cell.y === place.y);
  }

  private update(now: number) {
    this.changedAt = now;
    this.plan = this.makePlan();
  }

  private makePlan(): Plan {
    return this.construction.preview(this.tool as ToolName, this.getPlaces());
  }

  private getPlaces(): Place[] {
    const start = this.start as Place;
    if (this.end === null) {
      return [start];
    }
    return this.isArea ? findArea(start, this.end) : findPath(start, this.end, this.isHorizontalFirst);
  }
}


function isSamePlan(a: Plan, b: Plan): boolean {
  return a.verdict === b.verdict && a.cost === b.cost && a.cells.length === b.cells.length &&
         a.buildings.length === b.buildings.length &&
         a.buildings.every(({x, y}, i) => x === b.buildings[i].x && y === b.buildings[i].y) &&
         a.cells.every((cell, i) => cell.state === b.cells[i].state && cell.x === b.cells[i].x && cell.y === b.cells[i].y);
}
