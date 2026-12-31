/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { Camera, Point } from './camera';
import { getWheelScale } from './wheel';

/*
 * Moves the camera with the fingers.
 *
 * One finger drags the map, two fingers drag and zoom it. Both are the same calculation: the point of the map that was
 * midway between the fingers stays midway between them. The map follows from the very first pixel, so nothing jumps when
 * a touch turns out to be a drag. A touch that hardly moved counts as a tap.
 *
 * The map moves only while a finger moves it: it stops at its edges and at its smallest and largest size, and it stays
 * where it is when the fingers leave.
 *
 * The wheel of a mouse zooms the map too, around the pointer. This is a pinch in small pieces: it has the same limits, and
 * the same effect on whatever else is going on.
 *
 * The exception is a finger that starts on something that can itself be dragged, such as the outline of a building.
 */

interface Finger {
  id: number;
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
const GLIDE_TIME = 220;           // ms for moving the map somewhere by itself
const WHEEL_REST = 200;           // ms without the wheel turning until it counts as let go
const EDGE_ZONE = 44;             // px. Dragging something this near to the edge of the screen moves the map
const EDGE_SPEED = 0.45;          // px per ms, at the very edge

export class Gestures {
  private fingers: Finger[] = [];
  // As it was when the present number of fingers began: the place on the map midway between them, how far apart they
  // were, and the size of the map
  private heldPlace: Point = {x: 0, y: 0};
  private heldSpread = 0;
  private heldSize = 0;
  // After zooming, the finger that lifts last always slips a little. Until it goes further than that, it moves nothing
  private isLeftOver = false;
  private leftOverFrom: Point = {x: 0, y: 0};

  private startX = 0;
  private startY = 0;
  private startTime = 0;
  private canBeTap = false;

  private isDragging = false;
  private glide: Glide | null = null;
  // ms until the wheel counts as let go. 0 if it isn't being turned
  private wheelTime = 0;

  constructor(private element: HTMLElement, private camera: Camera, private onTap: TapListener,
              private draggable: Draggable) {
    element.addEventListener('pointerdown', this.onDown);
    element.addEventListener('pointermove', this.onMove);
    element.addEventListener('pointerup', this.onUp);
    element.addEventListener('pointercancel', this.onCancel);
    // Not passive, or the browser would scroll or zoom the page
    element.addEventListener('wheel', this.onWheel, {passive: false});
  }

  // Is the map being touched, or moving by itself?
  isActive(): boolean {
    return this.fingers.length > 0 || this.glide !== null || this.wheelTime > 0;
  }

  // Is the map on its way to where glideTo sent it?
  get isGliding(): boolean {
    return this.glide !== null;
  }

  // Forgets any touches in progress. We may never hear how they ended, if the page was hidden meanwhile
  reset() {
    this.fingers = [];
    this.isDragging = false;
    this.glide = null;
    this.wheelTime = 0;
    this.camera.clampPosition();
  }

  // Moves the map to a new position, unless the player is moving it
  glideTo(x: number, y: number, tileSize: number = this.camera.tileSize) {
    const {camera} = this;
    const isThere = Math.abs(x - camera.x) < 1 && Math.abs(y - camera.y) < 1 && tileSize === camera.tileSize;
    if (this.fingers.length === 0 && !isThere) {
      this.glide = {from: {x: camera.x, y: camera.y, tileSize: camera.tileSize}, time: 0, to: {x, y, tileSize}};
    }
  }

  // The limits of the map's position may have changed, because there is more or less in front of it. If it is now beyond
  // them, take it back
  settleWithinRange() {
    const {camera} = this;
    if (this.glide === null && !camera.isWithinRange) {
      const rx = camera.rangeX();
      const ry = camera.rangeY();
      this.glideTo(Math.min(Math.max(camera.x, rx.min), rx.max), Math.min(Math.max(camera.y, ry.min), ry.max));
    }
  }

  // Moves what moves by itself. Returns true if the map moved
  step(elapsed: number): boolean {
    if (this.wheelTime > 0) {
      this.wheelTime = Math.max(0, this.wheelTime - elapsed);
      if (this.wheelTime === 0 && this.fingers.length === 0) {
        this.settleWithinRange();
      }
    }

    if (this.isDragging) {
      return this.scrollAtEdge(elapsed);
    }

    if (this.glide !== null) {
      this.stepGlide(this.glide, elapsed);
      return true;
    }

    return false;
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
      this.canBeTap = this.glide === null;
      this.isDragging = this.draggable.grab(e.clientX, e.clientY);
    } else {
      this.canBeTap = false;
      // Two fingers always move and zoom the map
      this.isDragging = false;
    }

    this.glide = null;
    this.isLeftOver = false;
    this.fingers.push({id: e.pointerId, x: e.clientX, y: e.clientY});
    this.measureAfresh();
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

    if (this.isLeftOver) {
      const {x, y} = this.leftOverFrom;
      if (Math.abs(e.clientX - x) > TAP_DISTANCE || Math.abs(e.clientY - y) > TAP_DISTANCE) {
        this.isLeftOver = false;
        this.measureAfresh();
      }
      return;
    }

    this.follow();
  }

  private onUp = (e: PointerEvent) => {
    const finger = this.findFinger(e.pointerId);
    if (finger === null) {
      return;
    }

    this.fingers.splice(this.fingers.indexOf(finger), 1);

    if (this.fingers.length > 0) {
      this.leaveOneFinger();
      return;
    }

    if (this.canBeTap && e.timeStamp - this.startTime < TAP_TIME) {
      this.isDragging = false;
      this.settleWithinRange();
      const position = this.camera.screenToMap(e.clientX, e.clientY);
      this.onTap(position.x, position.y);
      return;
    }

    if (this.isDragging) {
      this.isDragging = false;
      this.draggable.drop();
    }
    this.settleWithinRange();
  }

  private onCancel = (e: PointerEvent) => {
    const finger = this.findFinger(e.pointerId);
    if (finger === null) {
      return;
    }

    this.fingers.splice(this.fingers.indexOf(finger), 1);
    this.canBeTap = this.isDragging = false;

    if (this.fingers.length > 0) {
      this.leaveOneFinger();
    } else {
      this.settleWithinRange();
    }
  }

  private onWheel = (e: WheelEvent) => {
    e.preventDefault();
    // Sideways
    if (e.deltaY === 0) {
      return;
    }

    // As when a second finger arrives
    this.canBeTap = this.isDragging = false;
    this.glide = null;
    this.wheelTime = WHEEL_REST;
    this.camera.zoomAt({x: e.clientX, y: e.clientY}, getWheelScale(e));

    // The mouse button may be down. Moving the mouse goes on from here
    if (this.fingers.length > 0) {
      this.measureAfresh();
    }
  }

  private findFinger(id: number): Finger | null {
    for (const finger of this.fingers) {
      if (finger.id === id) {
        return finger;
      }
    }
    return null;
  }

  private getMiddle(): Point {
    const a = this.fingers[0];
    const b = this.fingers[this.fingers.length - 1];
    return {x: (a.x + b.x) / 2, y: (a.y + b.y) / 2};
  }

  private getSpread(): number {
    const a = this.fingers[0];
    const b = this.fingers[this.fingers.length - 1];
    return Math.sqrt((a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y));
  }

  private leaveOneFinger() {
    this.isLeftOver = true;
    this.leftOverFrom = this.getMiddle();
  }

  // The number of fingers changed, so the point midway between them jumped. The map must not
  private measureAfresh() {
    const middle = this.getMiddle();
    this.heldPlace = this.camera.screenToMap(middle.x, middle.y);
    this.heldSpread = this.getSpread();
    this.heldSize = this.camera.tileSize;
  }

  // Always from how it began, not from the last movement. Otherwise going past a limit would shift the map with respect to
  // the fingers, and every tremble of theirs at a limit would show
  private follow() {
    const scale = this.fingers.length === 2 ? Math.max(this.getSpread(), 1) / Math.max(this.heldSpread, 1) : 1;
    this.camera.hold(this.heldPlace, this.getMiddle(), this.heldSize * scale);
  }
}
