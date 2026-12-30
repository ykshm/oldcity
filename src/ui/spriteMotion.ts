/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { Sprite } from './mapView';

/*
 * Decides when the vehicles, monsters etc. move, and where they are shown in between.
 *
 * The simulation moves them in steps, less often than the screen is refreshed. So that they don't seem to jerk, they are
 * shown on the way from where they were before the last step to where they are now. They are thus shown up to one step
 * late, but never anywhere they won't pass: between two steps the way is straight, and a corner is always at a step.
 * The simulation doesn't notice any of this.
 */

const REFRESH = 1000 / 60; // ms
const TOLERANCE = 1.5;     // ms
const MAX_STEPS = 4;
const LONGEST_WAY = 16;    // Pixels of the original image, the width of a tile. The fastest, the airplane, moves by 8

interface Position {
  sprite: Sprite;
  x: number;
  y: number;
  frame: number;
}

export class SpriteMotion {
  // How much of the next step has passed. Counted in steps, so that a new speed doesn't make anything jump
  private phase = 0;
  // Before the last step
  private before: Position[] = [];

  // How many steps to take, given the time since the last call, and the time from one step to the next
  countSteps(elapsed: number, interval: number): number {
    // Screens don't refresh at exactly 60Hz. Without this, some steps would be shown for longer than others
    const time = Math.abs(elapsed - REFRESH) < TOLERANCE ? REFRESH : elapsed;
    this.phase += time / interval;
    // Rounding errors must not cost us a step either
    const steps = Math.floor(this.phase + 0.001);
    this.phase = Math.max(0, this.phase - steps);
    return Math.min(steps, MAX_STEPS);
  }

  // Call before each step
  remember(sprites: Sprite[]) {
    this.before = sprites.map((sprite) => ({frame: sprite.frame, sprite, x: sprite.x, y: sprite.y}));
  }

  // The sprites as they are to be painted
  place(sprites: Sprite[]): Sprite[] {
    return sprites.map((sprite) => {
      const [before] = this.before.filter((position) => position.sprite === sprite);
      // What has just appeared, or has moved too far to have passed the places in between, is shown where it is
      if (before === undefined || Math.abs(sprite.x - before.x) > LONGEST_WAY ||
          Math.abs(sprite.y - before.y) > LONGEST_WAY) {
        return sprite;
      }

      const {type, width, xOffset, yOffset} = sprite;
      const {phase} = this;
      // The picture changes halfway. The one of a train in a curve thus shows from just before the corner to just after
      return {frame: phase < 0.5 || sprite.frame === 0 ? before.frame : sprite.frame, type, width,
              x: before.x + (sprite.x - before.x) * phase, xOffset,
              y: before.y + (sprite.y - before.y) * phase, yOffset};
    });
  }
}
