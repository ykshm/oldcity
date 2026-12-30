/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { Camera, Range, withoutResistance, withResistance } from './camera';

/*
 * Moves the camera with the fingers.
 *
 * One finger drags the map, two fingers drag and zoom it. Both are the same calculation: the point of the map that was
 * midway between the fingers stays midway between them. The map follows from the very first pixel, so nothing jumps when
 * a touch turns out to be a drag. A touch that hardly moved counts as a tap.
 *
 * The exception is a finger that starts on something that can itself be dragged, such as the outline of a building.
 */

interface Finger {
  id: number;
  x: number;
  y: number;
}

interface Sample {
  time: number;
  x: number;
  y: number;
}

export type TapListener = (mapX: number, mapY: number) => void;

// All positions are on the screen
export interface Draggable {
  // Is there something to drag here?
  grab(x: number, y: number): boolean;
  dragTo(x: number, y: number): void;
  // The finger let go of it
  drop(): void;
}

interface CameraState {
  x: number;
  y: number;
  tileSize: number;
}

interface Glide {
  from: CameraState;
  to: CameraState;
  time: number;
}

const TAP_DISTANCE = 8;           // A touch that strays further than this is a drag
const TAP_TIME = 700;             // ms. Holding still for longer than this isn't a tap
const FLING_WINDOW = 100;         // ms before the release over which the speed is measured
const FLING_PAUSE = 100;          // ms. If the finger rested this long before lifting, the map stays put
const PINCH_PAUSE = 150;          // ms. Fingers don't lift at exactly the same time: the last one's move means nothing
const FLING_MIN_SPEED = 0.08;     // px per ms
const FLING_MAX_SPEED = 4;
const FLING_DECAY = 325;          // ms for the speed to fall to 1/e
const EDGE_DECAY = 40;            // ... the same, when past the edge of the map
const SPRING_BACK = 90;           // ms for the distance past the edge to fall to 1/e
const GLIDE_TIME = 220;           // ms for moving the map somewhere by itself
const EDGE_ZONE = 44;             // px. Dragging something this near to the edge of the screen moves the map
const EDGE_SPEED = 0.45;          // px per ms, at the very edge
const REST_SPEED = 0.01;
const REST_DISTANCE = 0.3;

export class Gestures {
  private fingers: Finger[] = [];
  // Where the fingers have dragged the map to. The camera lags behind this past the edges of the map
  private dragX = 0;
  private dragY = 0;
  private middle: Sample = {time: 0, x: 0, y: 0};
  private spread = 0;
  private samples: Sample[] = [];

  private startX = 0;
  private startY = 0;
  private startTime = 0;
  private canBeTap = false;
  private pinchEnd = -Infinity;

  private velocityX = 0;
  private velocityY = 0;
  private settling = false;

  private isDragging = false;
  private glide: Glide | null = null;

  constructor(private element: HTMLElement, private camera: Camera, private onTap: TapListener,
              private draggable: Draggable) {
    element.addEventListener('pointerdown', this.onDown);
    element.addEventListener('pointermove', this.onMove);
    element.addEventListener('pointerup', this.onUp);
    element.addEventListener('pointercancel', this.onCancel);
  }

  // Is the map being touched, or still moving after a touch?
  isActive(): boolean {
    return this.fingers.length > 0 || this.settling || this.glide !== null;
  }

  // Is the map on its way to where glideTo sent it?
  get isGliding(): boolean {
    return this.glide !== null;
  }

  // Forgets any touches in progress. We may never hear how they ended, if the page was hidden meanwhile
  reset() {
    this.fingers = [];
    this.settling = this.isDragging = false;
    this.glide = null;
    this.camera.clampPosition();
  }

  // Moves the map to a new position, unless the player is moving it
  glideTo(x: number, y: number, tileSize: number = this.camera.tileSize) {
    const {camera} = this;
    const isThere = Math.abs(x - camera.x) < 1 && Math.abs(y - camera.y) < 1 && tileSize === camera.tileSize;
    if (this.fingers.length === 0 && !isThere) {
      this.settling = false;
      this.glide = {from: {x: camera.x, y: camera.y, tileSize: camera.tileSize}, time: 0, to: {x, y, tileSize}};
    }
  }

  // The limits of the map's position have changed. If it is now beyond them, let it spring back
  settleWithinRange() {
    if (this.fingers.length === 0 && !this.settling && this.glide === null) {
      this.release(0, 0);
    }
  }

  // Continues the movement after the fingers have gone. Returns true if the map moved
  step(elapsed: number): boolean {
    if (this.isDragging) {
      return this.scrollAtEdge(elapsed);
    }

    if (this.glide !== null) {
      this.stepGlide(this.glide, elapsed);
      return true;
    }

    if (!this.settling) {
      return false;
    }

    const camera = this.camera;
    const x = this.settle(camera.x, this.velocityX, camera.rangeX(), elapsed);
    const y = this.settle(camera.y, this.velocityY, camera.rangeY(), elapsed);
    camera.x = x.position;
    camera.y = y.position;
    this.velocityX = x.velocity;
    this.velocityY = y.velocity;
    this.settling = !(x.atRest && y.atRest);
    return true;
  }

  private stepGlide(glide: Glide, elapsed: number) {
    const {from, to} = glide;
    glide.time = Math.min(glide.time + elapsed, GLIDE_TIME);
    const rest = Math.pow(1 - glide.time / GLIDE_TIME, 3);
    this.camera.x = to.x + (from.x - to.x) * rest;
    this.camera.y = to.y + (from.y - to.y) * rest;
    this.camera.tileSize = to.tileSize + (from.tileSize - to.tileSize) * rest;
    if (rest === 0) {
      this.glide = null;
    }
  }

  // Dragging something to the edge of the screen moves the map there, so that it can be dragged further
  private scrollAtEdge(elapsed: number): boolean {
    if (this.canBeTap) {
      return false;
    }

    const {camera} = this;
    const clear = camera.getClearArea();
    const finger = this.fingers[0];
    // Only if that is where the finger was headed: the thing may have been near the edge in the first place
    const speed = (position: number, start: number, low: number, high: number) => {
      const depth = position < start ? Math.max(0, low + EDGE_ZONE - position) :
        -Math.max(0, position - (high - EDGE_ZONE));
      return -Math.min(Math.max(depth / EDGE_ZONE, -1), 1) * EDGE_SPEED;
    };
    const x = camera.x + speed(finger.x, this.startX, clear.left, clear.right) * elapsed;
    const y = camera.y + speed(finger.y, this.startY, clear.top, clear.bottom) * elapsed;
    const rx = camera.rangeX();
    const ry = camera.rangeY();
    const newX = Math.min(Math.max(x, rx.min), rx.max);
    const newY = Math.min(Math.max(y, ry.min), ry.max);
    if (newX === camera.x && newY === camera.y) {
      return false;
    }

    camera.x = newX;
    camera.y = newY;
    this.draggable.dragTo(finger.x, finger.y);
    return true;
  }

  private settle(position: number, velocity: number, range: Range, elapsed: number) {
    // The exact distance covered while the speed decays, so that the frame rate makes no difference
    const decayed = velocity * Math.exp(-elapsed / FLING_DECAY);
    position += (velocity - decayed) * FLING_DECAY;
    velocity = decayed;

    const limit = Math.min(Math.max(position, range.min), range.max);
    if (position !== limit) {
      velocity *= Math.exp(-elapsed / EDGE_DECAY);
      position = limit + (position - limit) * Math.exp(-elapsed / SPRING_BACK);
    }

    const atRest = Math.abs(velocity) < REST_SPEED && Math.abs(position - limit) < REST_DISTANCE;
    return {position: atRest ? limit : position, velocity: atRest ? 0 : velocity, atRest};
  }

  private onDown = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) {
      return;
    }

    // The first finger of a touch: any others we know of are left over from a touch whose end we missed
    if (e.isPrimary) {
      this.fingers = [];
      this.isDragging = false;
    }

    // A third finger is ignored
    if (this.fingers.length === 2) {
      return;
    }

    try {
      // Keep receiving events when the finger strays over the bars
      this.element.setPointerCapture(e.pointerId);
    } catch (error) {
      // The finger has already gone
    }

    if (this.fingers.length === 0) {
      this.startX = e.clientX;
      this.startY = e.clientY;
      this.startTime = e.timeStamp;
      // Touching a map in motion only stops it
      this.canBeTap = !this.settling && this.glide === null;
      this.isDragging = this.draggable.grab(e.clientX, e.clientY);
      this.measurePosition();
    } else {
      this.canBeTap = false;
      if (this.isDragging) {
        // Two fingers always move and zoom the map
        this.isDragging = false;
        this.measurePosition();
      }
    }

    this.settling = false;
    this.glide = null;
    this.fingers.push({id: e.pointerId, x: e.clientX, y: e.clientY});
    this.measureAfresh(e.timeStamp);
  }

  private onMove = (e: PointerEvent) => {
    const finger = this.findFinger(e.pointerId);
    if (finger === null) {
      return;
    }

    finger.x = e.clientX;
    finger.y = e.clientY;

    if (Math.abs(e.clientX - this.startX) > TAP_DISTANCE || Math.abs(e.clientY - this.startY) > TAP_DISTANCE) {
      this.canBeTap = false;
    }

    if (this.isDragging) {
      if (!this.canBeTap) {
        this.draggable.dragTo(e.clientX, e.clientY);
      }
      return;
    }

    this.follow(e.timeStamp);
  }

  private onUp = (e: PointerEvent) => {
    const finger = this.findFinger(e.pointerId);
    if (finger === null) {
      return;
    }

    this.fingers.splice(this.fingers.indexOf(finger), 1);

    if (this.fingers.length > 0) {
      this.pinchEnd = e.timeStamp;
      this.measureAfresh(e.timeStamp);
      return;
    }

    if (this.canBeTap && e.timeStamp - this.startTime < TAP_TIME) {
      this.isDragging = false;
      this.release(0, 0);
      const position = this.camera.screenToMap(e.clientX, e.clientY);
      this.onTap(position.x, position.y);
      return;
    }

    if (this.isDragging) {
      this.isDragging = false;
      this.release(0, 0);
      this.draggable.drop();
      return;
    }

    this.fling(e.timeStamp);
  }

  private onCancel = (e: PointerEvent) => {
    const finger = this.findFinger(e.pointerId);
    if (finger === null) {
      return;
    }

    this.fingers.splice(this.fingers.indexOf(finger), 1);
    this.canBeTap = this.isDragging = false;

    if (this.fingers.length > 0) {
      this.measureAfresh(e.timeStamp);
    } else {
      this.release(0, 0);
    }
  }

  private measurePosition() {
    const camera = this.camera;
    this.dragX = withoutResistance(camera.x, camera.rangeX(), camera.viewport.width);
    this.dragY = withoutResistance(camera.y, camera.rangeY(), camera.viewport.height);
  }

  private findFinger(id: number): Finger | null {
    for (const finger of this.fingers) {
      if (finger.id === id) {
        return finger;
      }
    }
    return null;
  }

  private getMiddle(time: number): Sample {
    const a = this.fingers[0];
    const b = this.fingers[this.fingers.length - 1];
    return {time, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2};
  }

  private getSpread(): number {
    if (this.fingers.length < 2) {
      return 0;
    }

    const a = this.fingers[0];
    const b = this.fingers[1];
    return Math.sqrt((a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y));
  }

  // The number of fingers changed, so the point midway between them jumped. The map must not
  private measureAfresh(time: number) {
    this.middle = this.getMiddle(time);
    this.spread = this.getSpread();
    this.samples = [this.middle];
  }

  private follow(time: number) {
    const camera = this.camera;
    const last = this.middle;
    const lastSpread = this.spread;
    const middle = this.getMiddle(time);
    const spread = this.getSpread();

    const lastSize = camera.tileSize;
    if (this.fingers.length === 2 && lastSpread > 1 && spread > 1) {
      camera.tileSize = camera.clampTileSize(lastSize * spread / lastSpread);
    }

    const scale = camera.tileSize / lastSize;
    this.dragX = (last.x + this.dragX) * scale - middle.x;
    this.dragY = (last.y + this.dragY) * scale - middle.y;
    camera.x = withResistance(this.dragX, camera.rangeX(), camera.viewport.width);
    camera.y = withResistance(this.dragY, camera.rangeY(), camera.viewport.height);

    this.middle = middle;
    this.spread = spread;
    this.samples.push(middle);
    while (time - this.samples[0].time > FLING_WINDOW && this.samples.length > 2) {
      this.samples.shift();
    }
  }

  private fling(time: number) {
    const first = this.samples[0];
    const last = this.samples[this.samples.length - 1];
    // Up to now rather than up to the last movement, so that slowing down before lifting counts
    const duration = time - first.time;

    if (duration < 10 || time - last.time > FLING_PAUSE || time - this.pinchEnd < PINCH_PAUSE) {
      this.release(0, 0);
      return;
    }

    let velocityX = (first.x - last.x) / duration;
    let velocityY = (first.y - last.y) / duration;
    const speed = Math.sqrt(velocityX * velocityX + velocityY * velocityY);

    if (speed < FLING_MIN_SPEED) {
      velocityX = velocityY = 0;
    } else if (speed > FLING_MAX_SPEED) {
      velocityX *= FLING_MAX_SPEED / speed;
      velocityY *= FLING_MAX_SPEED / speed;
    }

    this.release(velocityX, velocityY);
  }

  private release(velocityX: number, velocityY: number) {
    this.velocityX = velocityX;
    this.velocityY = velocityY;
    // Even without speed, the map may have to spring back from beyond its edge
    const {x, y} = this.camera;
    const rx = this.camera.rangeX();
    const ry = this.camera.rangeY();
    this.settling = velocityX !== 0 || velocityY !== 0 || x < rx.min || x > rx.max || y < ry.min || y > ry.max;
  }
}
