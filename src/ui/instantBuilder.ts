/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { Cell, Construction, Place, ToolName, Verdict } from './construction';
import { isDragged } from './desktopTools';

/*
 * Builds at once, as the original game does: where the mouse is pressed, and on all the places that it is dragged across.
 *
 * What a tool does, and what it costs, is up to Construction. This only says where to use it.
 */

// What came of one movement of the mouse
export interface Progress {
  built: Cell[];
  // Why nothing could be built, if the player should know. While the mouse is dragged, only a lack of money is worth
  // mentioning
  failure: Verdict | null;
}

export interface Total {
  tool: ToolName;
  cost: number;
  // How many times something was built
  count: number;
}

const NOTHING: Progress = {built: [], failure: null};

// The places on the way from one to another, without the first. Each is next to the one before, never across a corner, so
// that roads connect
export function tracePath(from: Place, to: Place): Place[] {
  const path: Place[] = [];
  const width = Math.abs(to.x - from.x);
  const height = Math.abs(to.y - from.y);
  let {x, y} = from;
  let doneX = 0;
  let doneY = 0;
  while (doneX < width || doneY < height) {
    // Whichever way is further behind
    if (doneY === height || doneX < width && (doneX + 0.5) * height <= (doneY + 0.5) * width) {
      x += Math.sign(to.x - from.x);
      doneX++;
    } else {
      y += Math.sign(to.y - from.y);
      doneY++;
    }
    path.push({x, y});
  }
  return path;
}

export class InstantBuilder {
  private tool: ToolName | null = null;
  // The place that was reached. Null after the mouse left the map
  private last: Place | null = null;
  // Where the straight line starts, and its direction once there is one
  private anchor: Place | null = null;
  private isHorizontal: boolean | null = null;
  private isOutOfMoney = false;
  private cost = 0;
  private count = 0;

  constructor(private construction: Construction, private isOnMap: (x: number, y: number) => boolean) {}

  // Is the mouse button down?
  get isActive(): boolean {
    return this.tool !== null;
  }

  // Would it go on if the mouse moved?
  get isGoingOn(): boolean {
    return this.tool !== null && !this.isOutOfMoney && isDragged(this.tool);
  }

  // So far
  get total(): Total | null {
    return this.tool === null ? null : {cost: this.cost, count: this.count, tool: this.tool};
  }

  begin(tool: ToolName, place: Place): Progress {
    this.tool = tool;
    this.last = place;
    this.anchor = this.isHorizontal = null;
    this.isOutOfMoney = false;
    this.cost = this.count = 0;
    return this.use([place], true);
  }

  // The mouse was moved with the button down. For a straight line, it follows only the direction in which that began
  moveTo(place: Place, isStraight: boolean): Progress {
    if (this.tool === null || this.isOutOfMoney || !isDragged(this.tool)) {
      return NOTHING;
    }

    const target = this.straighten(place, isStraight);
    const {last} = this;
    this.last = target;
    return this.use(last === null ? [target] : tracePath(last, target), false);
  }

  // The mouse left the map. Where it comes back, building goes on, but not in between
  leave() {
    this.last = null;
  }

  end(): Total | null {
    const {total} = this;
    this.tool = null;
    return total;
  }

  private straighten(place: Place, isStraight: boolean): Place {
    if (!isStraight) {
      this.anchor = this.isHorizontal = null;
      return place;
    }

    const anchor = this.anchor = this.anchor || this.last || place;
    const dx = Math.abs(place.x - anchor.x);
    const dy = Math.abs(place.y - anchor.y);
    if (this.isHorizontal === null && (dx > 0 || dy > 0)) {
      this.isHorizontal = dx >= dy;
    }
    return this.isHorizontal === null ? anchor :
      this.isHorizontal ? {x: place.x, y: anchor.y} : {x: anchor.x, y: place.y};
  }

  private use(places: Place[], isFirst: boolean): Progress {
    const {construction} = this;
    const tool = this.tool as ToolName;
    const built: Cell[] = [];

    for (const wanted of places) {
      if (!this.isOnMap(wanted.x, wanted.y)) {
        continue;
      }

      const place = [construction.clampPlace(tool, wanted)];
      const plan = construction.preview(tool, place);
      if (plan.verdict === 'ok') {
        this.cost += construction.build(tool, place);
        this.count++;
        built.push(...plan.cells);
      } else if (plan.verdict === 'noMoney') {
        this.isOutOfMoney = true;
        return {built, failure: 'noMoney'};
      } else if (isFirst && plan.verdict !== 'nothing') {
        return {built, failure: plan.verdict};
      }
    }
    return {built, failure: null};
  }
}
