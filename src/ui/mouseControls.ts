/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { Camera, Point } from './camera';
import { EDGE_REACH } from './edgeMove';

/*
 * The mouse on the map, on the screen for computers.
 *
 * The left button is for the tools. The right or the middle one drags the map, and so does the left one with the space bar
 * down. The right button asks about a place if the mouse doesn't move.
 *
 * All positions are in pixels from the top left corner of the map's canvas.
 */

const DRAG_DISTANCE = 4; // px. With less than this, the right button was only clicked

const LEFT = 0;
const RIGHT = 2;
// As in PointerEvent.buttons, for the left, middle and right button
const MASKS = [1, 4, 2];

export interface MouseListener {
  // Is the space bar down?
  isGrabbing(): boolean;
  // Where the mouse is without a button down. Null if it isn't on the map
  onHover(point: Point | null): void;
  // The left button: went down, moved (null outside the map), and went up, or the page lost track of it.
  // isSpecial: together with the Shift or Ctrl key
  onPress(point: Point, isSpecial: boolean): void;
  onDrag(point: Point | null, isSpecial: boolean): void;
  onRelease(isCancelled: boolean): void;
  onAsk(point: Point): void;
  onMapDragged(): void;
  // Mostly so that the pointer can change its shape
  onModeChanged(): void;
  onWheel(point: Point, e: WheelEvent): void;
}

export class MouseControls {
  // Where the mouse was last, if it is on the map. With a tool in use, also if it is just outside: then it is at the edge
  point: Point | null = null;

  private mode: 'none' | 'use' | 'drag' = 'none';
  private button = LEFT;
  private pointerId = -1;
  private start: Point = {x: 0, y: 0};
  private hasMoved = false;
  private heldPlace: Point = {x: 0, y: 0};

  constructor(private element: HTMLElement, private camera: Camera, private listener: MouseListener) {
    element.addEventListener('pointerdown', this.onDown);
    element.addEventListener('pointermove', this.onMove);
    element.addEventListener('pointerup', this.onUp);
    element.addEventListener('pointercancel', this.onCancel);
    element.addEventListener('pointerleave', this.onLeave);
    element.addEventListener('wheel', this.onWheel, {passive: false});
    // Or the middle button would start the browser's own scrolling
    element.addEventListener('mousedown', preventDefault);
  }

  get isDraggingMap(): boolean {
    return this.mode === 'drag' && this.hasMoved;
  }

  get isActive(): boolean {
    return this.mode !== 'none';
  }

  reset() {
    this.finish(true);
  }

  private onDown = (e: PointerEvent) => {
    // More fingers, or more buttons at once. The latter usually come as a pointermove
    if (this.mode !== 'none' || e.button > RIGHT || e.button < LEFT) {
      return;
    }

    if (document.activeElement instanceof HTMLElement) {
      // The space bar must not press a button any more
      document.activeElement.blur();
    }
    const point = this.locate(e);
    this.pointerId = e.pointerId;
    this.button = e.button;
    this.start = point;
    this.hasMoved = false;
    this.point = point;
    try {
      this.element.setPointerCapture(e.pointerId);
    } catch (error) {
      // It is up already
    }

    if (e.button === LEFT && !this.listener.isGrabbing()) {
      this.mode = 'use';
      this.listener.onPress(point, isSpecial(e));
    } else {
      this.mode = 'drag';
      this.heldPlace = this.camera.screenToMap(point.x, point.y);
    }
    this.listener.onModeChanged();
  }

  private onMove = (e: PointerEvent) => {
    const point = this.locate(e);
    const isInside = this.isInside(point);
    if (this.mode === 'none') {
      this.point = isInside ? point : null;
      this.listener.onHover(this.point);
      return;
    }
    if (e.pointerId !== this.pointerId) {
      return;
    }
    // With another button down, this is how we hear that ours went up. Or it did so somewhere where we couldn't hear it
    if ((e.buttons & MASKS[this.button]) === 0) {
      this.end(point);
      return;
    }

    const wasInside = this.point !== null;
    this.point = isInside ? point : this.mode === 'use' && this.isInside(point, EDGE_REACH) ? this.clampToMap(point) : null;
    if (this.mode === 'use') {
      if (wasInside && this.point === null) {
        // Up to the edge. A fast mouse is far beyond it by now
        this.listener.onDrag(this.clampToMap(point), isSpecial(e));
      }
      this.listener.onDrag(this.point, isSpecial(e));
      return;
    }

    if (!this.hasMoved && Math.max(Math.abs(point.x - this.start.x), Math.abs(point.y - this.start.y)) >= DRAG_DISTANCE) {
      this.hasMoved = true;
      this.listener.onModeChanged();
    }
    if (this.hasMoved) {
      this.camera.hold(this.heldPlace, point, this.camera.tileSize);
      this.listener.onMapDragged();
    }
  }

  private onUp = (e: PointerEvent) => {
    if (this.mode !== 'none' && e.pointerId === this.pointerId) {
      this.end(this.locate(e));
    }
  }

  private end(point: Point) {
    const isQuestion = this.mode === 'drag' && this.button === RIGHT && !this.hasMoved;
    this.point = this.isInside(point) ? point : null;
    this.finish(false);
    if (isQuestion) {
      this.listener.onAsk(this.start);
    }
    this.listener.onHover(this.point);
  }

  private finish(isCancelled: boolean) {
    const {mode} = this;
    if (mode === 'none') {
      return;
    }
    this.mode = 'none';
    if (mode === 'use') {
      this.listener.onRelease(isCancelled);
    }
    this.listener.onModeChanged();
  }

  private onCancel = (e: PointerEvent) => {
    if (e.pointerId === this.pointerId) {
      this.finish(true);
    }
  }

  private onLeave = () => {
    if (this.mode === 'none') {
      this.point = null;
      this.listener.onHover(null);
    }
  }

  private onWheel = (e: WheelEvent) => {
    e.preventDefault();
    const point = this.locate(e);
    this.listener.onWheel(point, e);
    if (this.mode === 'drag') {
      this.heldPlace = this.camera.screenToMap(point.x, point.y);
    }
  }

  private locate({clientX, clientY}: MouseEvent): Point {
    const {left, top} = this.element.getBoundingClientRect();
    return {x: clientX - left, y: clientY - top};
  }

  private clampToMap({x, y}: Point): Point {
    const {width, height} = this.camera.viewport;
    return {x: Math.min(Math.max(x, 0), width - 1), y: Math.min(Math.max(y, 0), height - 1)};
  }

  private isInside({x, y}: Point, reach: number = 0): boolean {
    const {width, height} = this.camera.viewport;
    return x >= -reach && y >= -reach && x < width + reach && y < height + reach;
  }
}

// On a Mac, a click with the Ctrl key is one with the right button in some browsers. There is the Shift key for that
const isSpecial = (e: PointerEvent) => e.shiftKey || e.ctrlKey;

const preventDefault = (e: Event) => e.preventDefault();
