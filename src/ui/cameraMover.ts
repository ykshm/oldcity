/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { Camera, Point } from './camera';

/*
 * Moves the camera by itself, or for as long as a key is down or the mouse is at the edge.
 */

const GLIDE_TIME = 220;  // ms
const KEY_SPEED = 0.9;   // px per ms

export class CameraMover {
  private glide: {from: Point, to: Point, time: number} | null = null;

  constructor(private camera: Camera) {}

  get isGliding(): boolean {
    return this.glide !== null;
  }

  // The size changes at once
  glideTo(mapX: number, mapY: number, tileSize: number) {
    const {camera} = this;
    const centre = camera.getCentre();
    camera.tileSize = tileSize;
    camera.centreOn(centre.x, centre.y);
    this.glide = {from: {x: camera.x, y: camera.y}, time: 0, to: camera.getPositionCentring(mapX, mapY)};
  }

  stop() {
    this.glide = null;
  }

  // Returns true if the map moved
  step(elapsed: number, direction: Point, speed: number = KEY_SPEED): boolean {
    const {camera} = this;
    const {x, y} = camera;
    if (direction.x !== 0 || direction.y !== 0) {
      this.glide = null;
      camera.x += direction.x * speed * elapsed;
      camera.y += direction.y * speed * elapsed;
      camera.clampPosition();
    } else if (this.glide !== null) {
      const {from, to} = this.glide;
      this.glide.time = Math.min(this.glide.time + elapsed, GLIDE_TIME);
      const rest = Math.pow(1 - this.glide.time / GLIDE_TIME, 3);
      camera.x = to.x + (from.x - to.x) * rest;
      camera.y = to.y + (from.y - to.y) * rest;
      if (rest === 0) {
        this.glide = null;
      }
    }
    return camera.x !== x || camera.y !== y;
  }
}
