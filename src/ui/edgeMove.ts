/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { Point } from './camera';

/*
 * While something is drawn with the mouse, the map moves along once the mouse gets near an edge of it. This says which way.
 */

const BAND = 32;  // px from the edge of the map
const NUDGE = 8;  // px
// px outside the map where the mouse still counts as being at its edge. It is easily a little too far, and the bars at the
// top and the bottom are no higher than this
export const EDGE_REACH = 48;
// px per ms. At twice the original size, this is a little more than nine tiles a second
export const EDGE_SPEED = 0.3;

// -1 near the start, 1 near the end, or 0
const findEdge = (place: number, length: number) => place < BAND ? -1 : place >= length - BAND ? 1 : 0;

// For one of the two directions. Where the mouse was pressed near an edge, somebody wants to build right there. That edge
// has to wait until the mouse was elsewhere, or goes on towards it
class Axis {
  private start = 0;
  private waiting = 0;

  begin(place: number, length: number) {
    this.start = place;
    this.waiting = findEdge(place, length);
  }

  find(place: number, length: number): number {
    const edge = findEdge(place, length);
    if (edge !== this.waiting || (place - this.start) * edge >= NUDGE) {
      this.waiting = 0;
    }
    return this.waiting === 0 ? edge : 0;
  }
}

export class EdgeMove {
  private horizontal = new Axis();
  private vertical = new Axis();

  // The button went down
  begin({x, y}: Point, {width, height}: {width: number, height: number}) {
    this.horizontal.begin(x, width);
    this.vertical.begin(y, height);
  }

  // As long as it is down. In a corner, it is no faster than elsewhere
  getDirection({x, y}: Point, {width, height}: {width: number, height: number}): Point {
    const dx = this.horizontal.find(x, width);
    const dy = this.vertical.find(y, height);
    const length = dx !== 0 && dy !== 0 ? Math.SQRT2 : 1;
    return {x: dx / length, y: dy / length};
  }
}
