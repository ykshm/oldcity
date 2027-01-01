/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { TILE_PIXELS } from './camera';

/*
 * The sizes of the map on the screen for computers. Other than on a phone, there are only a few: the whole map, and those at
 * which each dot of the picture covers the same whole number of pixels.
 */

// At which the map is shown at half, once, twice and three times its size
const HALF = 0.5;
const SIZES = [HALF, 1, 2, 3];
// Nearer to the size of the whole map than this, a step isn't worth it
const SMALLEST_STEP = 1.15;

export interface ZoomStep {
  tileSize: number;
  // How many times the original size, or null for the whole map
  size: number | null;
}

// From the smallest to the largest. A pixel of the page may be more than one of the screen, for example one and a half
export function findZoomSteps(smallest: number, largest: number, pixelRatio: number): ZoomStep[] {
  const steps: ZoomStep[] = [{size: null, tileSize: smallest}];
  SIZES.forEach((size) => {
    const scale = size * pixelRatio;
    // Rounded down, as none may be larger than the largest
    const tileSize = TILE_PIXELS * (scale < 1 ? size : Math.floor(scale) / pixelRatio);
    if (tileSize > steps[steps.length - 1].tileSize * (steps.length === 1 ? SMALLEST_STEP : 1) && tileSize <= largest) {
      steps.push({size, tileSize});
    }
  });
  return steps;
}

export function findNearestStep(steps: ZoomStep[], tileSize: number): number {
  const distances = steps.map((step) => Math.abs(Math.log(step.tileSize / tileSize)));
  return distances.indexOf(Math.min(...distances));
}


const NOTCH = 100;            // px. What one notch of an ordinary wheel amounts to
const NOTCH_IN_LINES = 3;
const SMALLEST_NOTCH = 50;    // px. With the page enlarged, browsers report less than the whole
const STREAM_INTERVAL = 40;   // ms. Anything faster comes from a trackpad, or a wheel without notches
const STREAM_STEP = 150;      // px that two fingers on a trackpad move for one step
const PINCH_STEP = 25;        // The same for spreading them. See wheel.ts for the unit
const LARGEST_PINCH = 50;
const STREAM_REST = 250;      // ms after a step until the next
const FORGET_TIME = 300;      // ms without turning until what was left over is forgotten

interface WheelTurn {
  ctrlKey: boolean;
  deltaMode: number;
  deltaY: number;
  timeStamp: number;
}

// Turns the turning of a wheel into steps
export class WheelSteps {
  private sum = 0;
  private lastTime = -Infinity;
  private lastStep = -Infinity;

  // Returns 1 to make the map larger, -1 to make it smaller, or 0
  turn({ctrlKey, deltaMode, deltaY, timeStamp}: WheelTurn): number {
    const distance = deltaMode === 0 ? deltaY : deltaMode === 1 ? deltaY / NOTCH_IN_LINES * NOTCH : deltaY * NOTCH;
    const interval = timeStamp - this.lastTime;
    this.lastTime = timeStamp;
    if (distance === 0) {
      return 0;
    }
    if (interval > FORGET_TIME || this.sum * distance < 0) {
      this.sum = 0;
    }

    const isPinch = ctrlKey && deltaMode === 0 && Math.abs(distance) < LARGEST_PINCH;
    if (!isPinch && interval > STREAM_INTERVAL && Math.abs(distance) >= SMALLEST_NOTCH) {
      this.sum = 0;
      this.lastStep = timeStamp;
      return -Math.sign(distance);
    }

    this.sum += distance;
    if (Math.abs(this.sum) < (isPinch ? PINCH_STEP : STREAM_STEP) || timeStamp - this.lastStep < STREAM_REST) {
      return 0;
    }
    this.sum = 0;
    this.lastStep = timeStamp;
    return -Math.sign(distance);
  }
}
