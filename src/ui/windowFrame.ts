/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { Point } from './camera';
import { byId, create, createButton, createIcon, setText, setVisible } from './dom';
import { preferences } from './preferences';
import { PageHolder, SheetPage } from './sheet';
import { strings } from './strings';

/*
 * A window in front of the map, on the screen for computers. It takes the place of the sheet (sheet.ts) and shows the same
 * pages.
 *
 * A modal one has to be closed before anything else can be used. Another kind may stay open while the player goes on.
 */

export interface Size {
  width: number;
  height: number;
}

// What just came up by itself must not react to a press that was meant for the map
const GUARD_TIME = 350; // ms
const CALL_TIME = 300;  // ms
const ASIDE_GAP = 16;   // px
const DRAG_START = 4;    // px

const clamp = (value: number, room: number, size: number) => Math.round(Math.max(0, Math.min(value, room - size)));

// The place closest to the one that is wanted where all of the window is in view. If it is too large, its top left corner is
export const keepInside = ({x, y}: Point, size: Size, room: Size): Point =>
  ({x: clamp(x, room.width, size.width), y: clamp(y, room.height, size.height)});

export type Side = 'left' | 'right';

// Where a window appears that hasn't been moved: in the middle of the area, a little higher than that, or in one of its
// upper corners
export function findFirstPlace(size: Size, area: Point & Size, room: Size, side: Side | null): Point {
  const spareWidth = area.width - size.width;
  const spareHeight = area.height - size.height;
  return keepInside(side === null ? {x: area.x + spareWidth / 2, y: area.y + spareHeight * 0.4} :
    {x: area.x + (side === 'right' ? spareWidth - ASIDE_GAP : ASIDE_GAP), y: area.y + ASIDE_GAP}, size, room);
}

export interface MoverOptions {
  // What its place is stored under. Null while it isn't shown
  getName(): string | null;
  // Where it is until the player moves it
  findFirst(size: Size, room: Size): Point;
  // Should it go back to its place whenever it gets another size? Otherwise it only moves if it has to
  isPinned?: boolean;
}

// Moves something by its title, keeps it on the screen and remembers its place. For the windows, and for the map of the whole
// city (overview.ts)
export class WindowMover {
  private screen = byId('gameScreen');
  private current: Point = {x: 0, y: 0};
  private drag: {id: number, start: Point, hold: Point, hasMoved: boolean} | null = null;
  // Was it moved with the last press, and with the one before?
  private lastPresses = [false, false];
  private observer: ResizeObserver | null = null;

  constructor(private frame: HTMLElement, private header: HTMLElement, private options: MoverOptions) {
    header.addEventListener('pointerdown', this.onDown);
    header.addEventListener('pointermove', this.onMove);
    header.addEventListener('pointerup', this.onUp);
    header.addEventListener('pointercancel', this.onUp);
    window.addEventListener('resize', this.onResize);
    if (typeof ResizeObserver !== 'undefined') {
      // The contents may change their size, for example with the font
      this.observer = new ResizeObserver(() => options.isPinned ? this.restore() : this.moveTo(this.current));
      this.observer.observe(frame);
    }
  }

  get place(): Point {
    return this.current;
  }

  get size(): Size {
    return {height: this.frame.offsetHeight, width: this.frame.offsetWidth};
  }

  get room(): Size {
    return {height: this.screen.clientHeight, width: this.screen.clientWidth};
  }

  get isActive(): boolean {
    return this.drag !== null;
  }

  // Two presses in a row are not meant as a double click if one of them has moved it
  get hasMovedLately(): boolean {
    return this.lastPresses.indexOf(true) !== -1;
  }

  // To where the player has moved it, or to where it is at first, as far as there is room
  restore() {
    const name = this.options.getName();
    if (name !== null) {
      this.moveTo(this.drag !== null ? this.current :
        preferences.getWindowPlace(name) || this.options.findFirst(this.size, this.room));
    }
  }

  // Leaves it where the mouse has brought it
  stop() {
    const name = this.options.getName();
    if (this.drag !== null && this.drag.hasMoved && name !== null) {
      // Also for the next time the game is played
      preferences.setWindowPlace(name, this.current);
    }
    this.drag = null;
  }

  dispose() {
    window.removeEventListener('resize', this.onResize);
    if (this.observer !== null) {
      this.observer.disconnect();
    }
  }

  private moveTo(place: Point) {
    if (this.options.getName() !== null) {
      const {x, y} = this.current = keepInside(place, this.size, this.room);
      this.frame.style.transform = `translate(${x}px, ${y}px)`;
    }
  }

  private onResize = () => this.restore();

  private onDown = (e: PointerEvent) => {
    if (this.drag === null && e.button === 0 && (e.target as Element).closest('button') === null) {
      const {clientX: x, clientY: y} = e;
      this.drag = {hasMoved: false, hold: {x: x - this.current.x, y: y - this.current.y}, id: e.pointerId, start: {x, y}};
      this.lastPresses = [this.lastPresses[1], false];
      this.header.setPointerCapture(e.pointerId);
    }
  }

  private onMove = (e: PointerEvent) => {
    const {drag} = this;
    if (drag !== null && drag.id === e.pointerId) {
      const {clientX: x, clientY: y} = e;
      // A hand is not quite still while it presses
      if (drag.hasMoved || Math.abs(x - drag.start.x) + Math.abs(y - drag.start.y) >= DRAG_START) {
        drag.hasMoved = this.lastPresses[1] = true;
        this.moveTo({x: x - drag.hold.x, y: y - drag.hold.y});
      }
    }
  }

  private onUp = (e: PointerEvent) => {
    if (this.drag !== null && this.drag.id === e.pointerId) {
      this.stop();
    }
  }
}

export interface WindowOptions {
  // Of the element, for styling and for the checks in e2e/
  id: string;
  isModal: boolean;
  // Where it should appear
  area: HTMLElement;
  side?: Side;
  // The player has pressed it, or it has just opened. Only for those that can be open together
  onUsed?(): void;
  onToggled(isOpen: boolean): void;
}

export class WindowFrame implements PageHolder {
  private screen = byId('gameScreen');
  private layer = create('div', 'windowLayer');
  private frame = create('section', 'window');
  private header = create('header', 'windowTitle');
  private titleText = create('h2');
  private body = create('div', 'windowBody');
  private footer = create('footer', 'windowFooter');

  private page: SheetPage | null = null;
  private mover: WindowMover;
  private guardTimer = 0;
  private callTimer = 0;

  constructor(private options: WindowOptions) {
    const {id, isModal} = options;
    const {body, footer, frame, header, layer, titleText} = this;
    frame.id = id;
    frame.tabIndex = -1;
    body.tabIndex = -1;
    titleText.id = id + 'Title';
    frame.setAttribute('role', 'dialog');
    frame.setAttribute('aria-modal', String(isModal));
    frame.setAttribute('aria-labelledby', titleText.id);
    body.setAttribute('data-scrollable', '');

    const close = createButton('windowClose', '', () => this.close());
    close.setAttribute('aria-label', strings.close);
    close.title = strings.desktop.closeHint;
    close.appendChild(createIcon('close'));
    header.appendChild(titleText);
    header.appendChild(close);
    [header, body, footer].forEach((part) => frame.appendChild(part));
    // Without a layer behind it, a window leaves the rest to the mouse
    layer.classList.toggle('isModal', isModal);
    layer.appendChild(frame);
    setVisible(layer, false);
    this.screen.appendChild(layer);

    this.mover = new WindowMover(frame, header, {
      findFirst: (size, room) => this.findPlace(size, room),
      getName: () => this.page === null ? null : this.page.name,
    });
    frame.addEventListener('pointerdown', () => this.noteUse());
    layer.addEventListener('pointerdown', (e) => {
      if (e.target === layer) {
        this.call();
        e.preventDefault();
      }
    });
  }

  get isOpen(): boolean {
    return this.page !== null;
  }

  // Is the player using it, and not what is behind it?
  get hasFocus(): boolean {
    return this.frame.contains(document.activeElement);
  }

  // Of two windows that overlap, which one is in front?
  setInFront(isInFront: boolean) {
    this.layer.classList.toggle('isBehind', !isInFront);
  }

  open(page: SheetPage) {
    const {body, frame, page: last} = this;
    this.mover.stop();
    this.page = page;
    if (last !== null && last.onLeave !== undefined) {
      last.onLeave();
    }

    frame.setAttribute('data-page', page.name);
    setText(this.titleText, page.title);
    this.fill(page);
    setVisible(this.layer, true);
    body.scrollTop = 0;
    this.mover.restore();
    this.guard();
    this.noteUse();
    if (last === null) {
      this.setRestInert(true);
      this.options.onToggled(true);
    }
    // So that the arrow keys scroll
    (body.scrollHeight > body.clientHeight ? body : frame).focus({preventScroll: true});
  }

  // Shows the same page with other contents
  update(page: SheetPage) {
    if (this.page !== null && this.page.name === page.name) {
      const {scrollTop} = this.body;
      this.page = page;
      this.fill(page);
      this.body.scrollTop = scrollTop;
    }
  }

  close() {
    const {body, footer, frame, page} = this;
    if (page === null) {
      return;
    }
    this.mover.stop();
    this.page = null;
    if (this.hasFocus) {
      // The keys are for the map again
      (document.activeElement as HTMLElement).blur();
    }
    setVisible(this.layer, false);
    frame.removeAttribute('data-page');
    body.textContent = footer.textContent = '';
    this.setRestInert(false);

    if (page.onLeave !== undefined) {
      page.onLeave();
    }
    this.options.onToggled(false);
  }

  dispose() {
    window.clearTimeout(this.guardTimer);
    window.clearTimeout(this.callTimer);
    this.mover.dispose();
  }

  private fill({content, footer = []}: SheetPage) {
    [{children: content, parent: this.body}, {children: footer, parent: this.footer}].forEach(({children, parent}) => {
      parent.textContent = '';
      children.forEach((child) => parent.appendChild(child));
    });
    setVisible(this.footer, footer.length > 0);
  }

  // Nothing else can be reached with the keyboard either
  private setRestInert(isInert: boolean) {
    if (this.options.isModal) {
      [].forEach.call(this.screen.children, (part: HTMLElement) => {
        if (part !== this.layer) {
          part.toggleAttribute('inert', isInert);
        }
      });
    }
  }

  private guard() {
    window.clearTimeout(this.guardTimer);
    this.frame.classList.add('isGuarded');
    this.guardTimer = window.setTimeout(() => this.frame.classList.remove('isGuarded'), GUARD_TIME);
  }

  // Somebody wants to use what is behind it. Shows that it is in the way
  private call() {
    window.clearTimeout(this.callTimer);
    this.frame.classList.add('isCalling');
    this.callTimer = window.setTimeout(() => this.frame.classList.remove('isCalling'), CALL_TIME);
  }

  private noteUse() {
    if (this.options.onUsed !== undefined) {
      this.options.onUsed();
    }
  }

  private findPlace(size: Size, room: Size): Point {
    const {area, side = null} = this.options;
    return findFirstPlace(size, {height: area.offsetHeight, width: area.offsetWidth, x: area.offsetLeft, y: area.offsetTop},
                          room, side);
  }
}
