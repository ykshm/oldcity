/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { Area } from './camera';

/*
 * Finds room on the screen for a label that belongs to something on the map.
 */

const GAP = 10;
const MARGIN = 8;

export interface Size {
  width: number;
  height: number;
}

export const overlaps = (a: Area, b: Area) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

const isEmpty = (a: Area) => a.right <= a.left || a.bottom <= a.top;

// Keeps the label within the clear area, and clear of the obstacles, all in pixels on the screen. The label goes above
// the target if possible, then below, then to the sides. It must not cover the target; if that can't be helped, the
// next target is tried
export function placeLabel(size: Size, targets: Area[], clear: Area, obstacles: Area[]): {left: number, top: number} {
  const {width, height} = size;
  const area = (left: number, top: number): Area => {
    const l = Math.max(Math.min(left, clear.right - MARGIN - width), clear.left + MARGIN);
    const t = Math.max(Math.min(top, clear.bottom - MARGIN - height), clear.top + MARGIN);
    return {bottom: t + height, left: l, right: l + width, top: t};
  };
  const all = obstacles.filter((obstacle) => !isEmpty(obstacle));
  let first: Area | null = null;

  for (const target of targets) {
    const middleX = (target.left + target.right - width) / 2;
    const middleY = (target.top + target.bottom - height) / 2;
    const candidates = [
      area(middleX, target.top - GAP - height),
      area(middleX, target.bottom + GAP),
      area(target.right + GAP, middleY),
      area(target.left - GAP - width, middleY),
    ].concat(all.map((obstacle) => area(Math.min(target.left, obstacle.left) - GAP - width, middleY)));

    for (const candidate of candidates) {
      if (!overlaps(candidate, target) && !all.some((obstacle) => overlaps(candidate, obstacle))) {
        return {left: candidate.left, top: candidate.top};
      }
    }
    first = first || candidates[0];
  }

  return first as Area;
}
