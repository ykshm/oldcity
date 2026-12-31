/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

/*
 * How much larger the map gets by turning the wheel of a mouse, or with two fingers on a trackpad.
 *
 * Equal turns multiply the size by equal amounts, so turning back as far as before restores the size.
 */

// What one notch of an ordinary mouse wheel amounts to, depending on the unit the browser measures in
const NOTCH_IN_PIXELS = 100;
const NOTCH_IN_LINES = 3;
const NOTCH_IN_PAGES = 1;

const NOTCH_SCALE = 1.2;

// Browsers report pinching on a trackpad as turning the wheel with the Ctrl key held down: 100 times the logarithm of
// how much the fingers spread, negated. That comes in small pieces. Anything larger is a real wheel and a real key
const PINCH_UNIT = 100;
const LARGEST_PINCH = 50;

const DOM_DELTA_PIXEL = 0;
const DOM_DELTA_LINE = 1;

// The properties of a WheelEvent that matter here
export interface WheelTurn {
  ctrlKey: boolean;
  deltaMode: number;
  deltaY: number;
}

// What to multiply the size of the map by. Turning the wheel away from oneself makes the map larger
export function getWheelScale({ctrlKey, deltaMode, deltaY}: WheelTurn): number {
  if (ctrlKey && deltaMode === DOM_DELTA_PIXEL && Math.abs(deltaY) < LARGEST_PINCH) {
    return Math.exp(-deltaY / PINCH_UNIT);
  }

  const notch = deltaMode === DOM_DELTA_PIXEL ? NOTCH_IN_PIXELS :
                deltaMode === DOM_DELTA_LINE ? NOTCH_IN_LINES : NOTCH_IN_PAGES;
  return Math.pow(NOTCH_SCALE, -deltaY / notch);
}
