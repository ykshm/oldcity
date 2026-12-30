/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { Area, Camera, Point } from './camera';
import { overlaps, placeLabel, Size } from './labelLayout';

/*
 * Finds out how to move the map so that something marked on it, and the label that goes with it, can be seen in full.
 */

const MARGIN = 8; // px between what is marked and what hides the map

const shift = (area: Area, x: number, y: number): Area =>
  ({bottom: area.bottom - y, left: area.left - x, right: area.right - x, top: area.top - y});
const grow = ({left, top, right, bottom}: Area, by: number): Area =>
  ({bottom: bottom + by, left: left - by, right: right + by, top: top - by});

// Returns the position for the camera. The mark is an area of the map; the obstacles and the strip at the top that is
// to be kept free are in pixels on the screen. The map moves no more than necessary
export function findRevealingPosition(camera: Camera, mark: Area, label: Size | null, obstacles: Area[],
                                      topStrip: number, tileSize: number = camera.tileSize): Point {
  const clear = camera.getClearArea();
  const rx = camera.rangeX(tileSize);
  const ry = camera.rangeY(tileSize);
  const clampX = (x: number) => Math.min(Math.max(x, rx.min), rx.max);
  const clampY = (y: number) => Math.min(Math.max(y, ry.min), ry.max);
  const start = tileSize === camera.tileSize ? {x: camera.x, y: camera.y} :
    camera.getPositionCentring((mark.left + mark.right) / 2, (mark.top + mark.bottom) / 2, tileSize);

  // Everything below is about where the mark would be with the camera in its starting position
  const box: Area = {bottom: mark.bottom * tileSize - start.y, left: mark.left * tileSize - start.x,
                     right: mark.right * tileSize - start.x, top: mark.top * tileSize - start.y};
  const height = box.bottom - box.top;
  // Announcements may hide the topmost part. There isn't always room to avoid that
  const top = clear.top + (height + topStrip + 2 * MARGIN <= clear.bottom - clear.top ? topStrip : 0) + MARGIN;
  const room: Area = {bottom: clear.bottom - MARGIN, left: clear.left + MARGIN, right: clear.right - MARGIN, top};

  const within = (from: number, to: number, low: number, high: number) =>
    to - from > high - low ? (from + to - low - high) / 2 : Math.min(from - low, 0) + Math.max(to - high, 0);
  const isInside = (area: Area) => area.left >= room.left - 1 && area.right <= room.right + 1 &&
                                   area.top >= room.top - 1 && area.bottom <= room.bottom + 1;

  const baseX = within(box.left, box.right, room.left, room.right);
  const baseY = within(box.top, box.bottom, room.top, room.bottom);

  // Besides the smallest movement, those that bring the mark just past an obstacle, and those that make room for the
  // label
  const xs = [baseX];
  const ys = [baseY];
  obstacles.forEach((obstacle) => {
    xs.push(box.right - obstacle.left + MARGIN, box.left - obstacle.right - MARGIN);
    ys.push(box.bottom - obstacle.top + MARGIN, box.top - obstacle.bottom - MARGIN);
  });
  if (label !== null) {
    const space = label.height + 2 * MARGIN + 4;
    ys.push(box.top - clear.top - topStrip - space, box.bottom - clear.bottom + space);
    xs.push(box.left - clear.left - label.width - 3 * MARGIN, box.right - clear.right + label.width + 3 * MARGIN);
  }

  const fits = (x: number, y: number): boolean => {
    const moved = shift(box, x, y);
    if (!isInside(moved) || obstacles.some((obstacle) => overlaps(grow(moved, MARGIN - 1), obstacle))) {
      return false;
    }
    if (label === null) {
      return true;
    }
    const {left, top: labelTop} = placeLabel(label, [moved], {...clear, top: clear.top + topStrip}, obstacles);
    const area = {bottom: labelTop + label.height, left, right: left + label.width, top: labelTop};
    return !overlaps(area, moved) && !obstacles.some((obstacle) => overlaps(area, obstacle));
  };

  let best = {x: clampX(start.x + baseX) - start.x, y: clampY(start.y + baseY) - start.y};
  let shortest = fits(best.x, best.y) ? 0 : Infinity;
  if (shortest > 0) {
    for (const wantedX of xs) {
      for (const wantedY of ys) {
        const x = clampX(start.x + wantedX) - start.x;
        const y = clampY(start.y + wantedY) - start.y;
        const distance = Math.abs(x) + Math.abs(y);
        if (distance < shortest && fits(x, y)) {
          best = {x, y};
          shortest = distance;
        }
      }
    }
  }

  return {x: start.x + best.x, y: start.y + best.y};
}
