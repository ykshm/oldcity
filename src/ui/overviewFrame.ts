/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { Area, Camera, Point } from './camera';
import { keepInside, Size } from './windowFrame';

/*
 * Where things are on the map of the whole city. All of this is in tiles, or in pixels from the top left corner of that map.
 */

export interface Box extends Point {
  width: number;
  height: number;
}

const SMALLEST_FRAME = 6; // px

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

// Which part of the map is on the screen, in tiles. What is beyond its edges doesn't count
export function getViewedArea(camera: Camera): Area {
  const {left, top, right, bottom} = camera.getClearArea();
  const first = camera.screenToMap(left, top);
  const last = camera.screenToMap(right, bottom);
  return {
    bottom: clamp(last.y, 0, camera.mapHeight),
    left: clamp(first.x, 0, camera.mapWidth),
    right: clamp(last.x, 0, camera.mapWidth),
    top: clamp(first.y, 0, camera.mapHeight),
  };
}

// The frame around that part, on whole pixels. scale: pixels per tile. It never gets too small to be seen
export function getFrame(camera: Camera, scale: number): Box {
  const {left, top, right, bottom} = getViewedArea(camera);
  const fit = (start: number, end: number, length: number) => {
    const size = Math.max(Math.round((end - start) * scale), SMALLEST_FRAME);
    return {size, start: clamp(Math.round(start * scale), 0, Math.round(length * scale) - size)};
  };
  const across = fit(left, right, camera.mapWidth);
  const down = fit(top, bottom, camera.mapHeight);
  return {height: down.size, width: across.size, x: across.start, y: down.start};
}

// The place at a point, which may be beyond the edges while the mouse is down
export function toPlace(point: Point, scale: number, camera: Camera): Point {
  return {x: clamp(point.x / scale, 0, camera.mapWidth), y: clamp(point.y / scale, 0, camera.mapHeight)};
}

// The list of what it can show, next to it: at its left, or at its right if there is no room. Their lower edges are level, if
// they can be. All of this is from the corner of the screen
export function findListPlace(panel: Box, list: Size, room: Size): Point {
  const isLeft = panel.x >= list.width;
  return keepInside({x: isLeft ? panel.x - list.width : panel.x + panel.width, y: panel.y + panel.height - list.height}, list, room);
}

export const isInBox = ({x, y}: Point, box: Box) =>
  x >= box.x && y >= box.y && x < box.x + box.width && y < box.y + box.height;

// What the mouse does on that map. A press takes hold of the frame, if it is there. Elsewhere, it brings the frame there
// first. From then on, the frame follows
export class FrameDrag {
  private hold: Point;
  private hasMoved = false;
  private isOnFrame: boolean;

  // point: where the mouse went down. centre: of the part on the screen
  constructor(private start: Point, private scale: number, private camera: Camera) {
    const frame = getFrame(camera, scale);
    // With all of it on the screen, there is nothing to take hold of
    this.isOnFrame = isInBox(start, frame);
    const centre = camera.getCentre();
    this.hold = this.isOnFrame ? {x: start.x / scale - centre.x, y: start.y / scale - centre.y} : {x: 0, y: 0};
  }

  // Where the middle of the screen should be now, in tiles. Null if it should stay
  begin(): Point | null {
    return this.isOnFrame ? null : toPlace(this.start, this.scale, this.camera);
  }

  move(point: Point): Point | null {
    if (!this.hasMoved && Math.abs(point.x - this.start.x) + Math.abs(point.y - this.start.y) < 2) {
      return null;
    }
    this.hasMoved = true;
    return toPlace({x: point.x - this.hold.x * this.scale, y: point.y - this.hold.y * this.scale}, this.scale, this.camera);
  }

  // A press on the frame without moving it is meant for the place after all
  end(): Point | null {
    return this.isOnFrame && !this.hasMoved ? toPlace(this.start, this.scale, this.camera) : null;
  }
}
