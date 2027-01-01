/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { Place } from './construction';
import { Frame } from './mapView';
import { getBox, strokeInside } from './marks';

/*
 * The outline around the place under the mouse, as in the original game: a line in the colour of the tool, between a white
 * and a black one. They change places while the button is down.
 */

const WHITE = '#ffffff';
const BLACK = '#000000';
const REFUSED = '#e02424';
const DASH = 6; // px

export interface CursorMark {
  // The top left tile, and the number of tiles along each side
  place: Place;
  size: number;
  colour: string;
  // Nothing can be built here
  isRefused: boolean;
  isPressed: boolean;
}

export function paintCursorMark(context: CanvasRenderingContext2D, frame: Frame, mark: CursorMark) {
  const {colour, isPressed, isRefused, place: {x, y}, size} = mark;
  const ratio = Math.max(1, Math.round(frame.pixelRatio));
  const box = getBox(frame, {x, y}, {x: x + size - 1, y: y + size - 1});

  context.save();
  strokeInside(context, box, isPressed ? BLACK : WHITE, ratio, -2 * ratio);
  strokeInside(context, box, isPressed ? WHITE : BLACK, ratio, ratio);
  if (isRefused) {
    strokeInside(context, box, WHITE, 2 * ratio, -ratio);
    context.setLineDash([DASH * ratio, DASH * ratio]);
  }
  strokeInside(context, box, isRefused ? REFUSED : colour, 2 * ratio, -ratio);
  context.restore();
}
