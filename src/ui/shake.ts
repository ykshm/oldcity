/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

/*
 * How far an earthquake has moved the picture of the map from its place.
 *
 * This is only for painting. The camera knows nothing of it, so whatever the player does meanwhile works as usual, the
 * map returns to exactly where it was, and the position that gets saved is the right one.
 *
 * The original moved the map by up to half a tile, at random, for three seconds. This is shorter and smaller, and swings
 * rather than jumps, as the map fills the whole screen.
 */

import { Point } from './camera';

const DURATION = 1000; // ms
const WIDTH = 6; // px to either side at the start, after which it fades
const HEIGHT = 4;
// Swings in the whole time. Different, or it would go to and fro on a line
const SWINGS_X = 9;
const SWINGS_Y = 7;

export class Shake {
  private start = -Infinity;
  private isOffCentre = false;

  constructor(private readonly isAllowed: () => boolean) {}

  begin(now: number) {
    if (this.isAllowed()) {
      this.start = now;
    }
  }

  // Call before each repaint. Returns true if the map has to be painted, which includes once after the end
  advance(now: number): boolean {
    const wasOffCentre = this.isOffCentre;
    this.isOffCentre = now - this.start < DURATION;
    return wasOffCentre || this.isOffCentre;
  }

  getOffset(now: number): Point {
    const progress = (now - this.start) / DURATION;
    if (progress < 0 || progress >= 1) {
      return {x: 0, y: 0};
    }
    const strength = 1 - progress;
    return {x: WIDTH * strength * Math.sin(2 * Math.PI * SWINGS_X * progress),
            y: HEIGHT * strength * Math.sin(2 * Math.PI * SWINGS_Y * progress)};
  }
}

// iOS calls this setting "Reduce Motion"
export const isMotionWelcome = () => !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
