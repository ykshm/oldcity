/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { Camera, Point } from './camera';
import { City } from './city';
import { byId, create, createButton, setText, setVisible } from './dom';
import { LiveMap } from './mapPreview';
import { findListPlace, FrameDrag, getFrame, isInBox } from './overviewFrame';
import { getLevelColours, LAYER_KINDS, makeLevelFinder, NO_LEVEL, OVERVIEW_KINDS, OverviewKind, PLAIN_KINDS } from './overviewKinds';
import { preferences } from './preferences';
import { strings } from './strings';
import { WindowMover } from './windowFrame';

/*
 * The map of the whole city on the screen for computers. A frame shows what is on the screen, and pressing or dragging brings
 * another part there. It is in the lower right corner until it is moved by its title, as the windows are.
 *
 * The frame is an element of its own, so the map itself is only painted again when the city may have changed, and not often.
 */

const REPAINT_INTERVAL = 500; // ms
const SIZE = 2;               // px per tile
const SMALL_SIZE = 1.5;
// What its place is stored under, along with those of the windows
const PLACE_NAME = 'overview';
// With less room than this for the large map, this one gets smaller
const ROOMY_WIDTH = 1000;
const ROOMY_HEIGHT = 580;

export interface OverviewListener {
  // Where the middle of the large map should be. isFar: it may take a moment to get there
  onGo(place: Point, isFar: boolean): void;
  // The list was opened, or the whole thing was folded up or opened
  onToggled(): void;
}

export class Overview {
  private element = byId('overview');
  // What the large map is in
  private area = byId('mapArea');
  private map = byId('overviewMap');
  private canvas = byId<HTMLCanvasElement>('overviewCanvas');
  private frame = byId('overviewFrame');
  private legend = byId('overviewLegend');
  private list = byId('overviewList');
  private chooser = byId<HTMLButtonElement>('overviewChoose');
  private items: HTMLButtonElement[] = [];

  private live: LiveMap;
  private mover: WindowMover;
  private kind: OverviewKind;
  private isUnfolded: boolean;
  private scale = SIZE;
  private lastPaint = -Infinity;
  private drag: FrameDrag | null = null;
  private pointerId = -1;
  private shownFrame = '';

  constructor(private city: City, private camera: Camera, tileImage: HTMLImageElement, private listener: OverviewListener) {
    const {isOpen, kind} = preferences.overview;
    this.isUnfolded = isOpen;
    this.kind = kind;
    this.live = new LiveMap(this.canvas, city.map, city.blockMaps, tileImage);

    byId('overviewFold').addEventListener('click', () => this.setOpen(!this.isUnfolded));
    byId('overviewTitle').addEventListener('dblclick', (e) => {
      if ((e.target as Element).closest('button') === null && !this.mover.hasMovedLately) {
        this.setOpen(!this.isUnfolded);
      }
    });
    [byId('overviewKind'), this.chooser].forEach((element) =>
      element.addEventListener('click', () => this.toggleList()));
    this.makeList();
    this.mover = new WindowMover(this.element, byId('overviewTitle'), {
      findFirst: ({width, height}) => {
        const {offsetHeight, offsetLeft, offsetTop, offsetWidth} = this.area;
        return {x: offsetLeft + offsetWidth - width, y: offsetTop + offsetHeight - height};
      },
      getName: () => PLACE_NAME,
      isPinned: true,
    });

    const {map} = this;
    map.addEventListener('pointerdown', this.onDown);
    map.addEventListener('pointermove', this.onMove);
    map.addEventListener('pointerup', this.onUp);
    map.addEventListener('pointercancel', this.onUp);
    map.addEventListener('pointerleave', () => this.markLevel(NO_LEVEL));
    // The right button drags the frame too
    this.element.addEventListener('contextmenu', (e) => e.preventDefault());
    this.element.addEventListener('mousedown', (e) => e.preventDefault());
    window.addEventListener('pointerdown', this.onPressAnywhere, true);

    this.showKind();
    this.showOpen();
  }

  dispose() {
    window.removeEventListener('pointerdown', this.onPressAnywhere, true);
    this.live.dispose();
    this.mover.dispose();
  }

  get isOpen(): boolean {
    return this.isUnfolded;
  }

  get isListOpen(): boolean {
    return !this.list.hidden;
  }

  get isActive(): boolean {
    return this.drag !== null || this.mover.isActive;
  }

  // Has the player moved it?
  get isMoved(): boolean {
    return preferences.getWindowPlace(PLACE_NAME) !== undefined;
  }

  // Back to the corner
  moveBack() {
    this.mover.stop();
    this.closeList();
    preferences.forgetWindowPlace(PLACE_NAME);
    this.mover.restore();
  }

  setOpen(isOpen: boolean) {
    this.mover.stop();
    this.isUnfolded = isOpen;
    this.drag = null;
    this.closeList();
    preferences.overview = {isOpen, kind: this.kind};
    this.showOpen();
    this.listener.onToggled();
  }

  setKind(kind: OverviewKind) {
    this.kind = kind;
    preferences.overview = {isOpen: this.isUnfolded, kind};
    this.showKind();
    this.lastPaint = -Infinity;
  }

  closeList() {
    if (this.isListOpen) {
      const hadFocus = this.list.contains(document.activeElement);
      setVisible(this.list, false);
      this.chooser.setAttribute('aria-expanded', 'false');
      if (hadFocus) {
        (document.activeElement as HTMLElement).blur();
      }
    }
  }

  // Forgets what the mouse was doing
  reset() {
    this.drag = null;
    this.mover.stop();
  }

  // Call when there is another amount of room for the large map
  fit(width: number, height: number) {
    const isSmall = width < ROOMY_WIDTH || height < ROOMY_HEIGHT;
    this.scale = isSmall ? SMALL_SIZE : SIZE;
    this.element.classList.toggle('isSmall', isSmall);
    this.map.style.width = this.city.map.width * this.scale + 'px';
    this.map.style.height = this.city.map.height * this.scale + 'px';
    this.shownFrame = '';
    this.mover.restore();
    if (this.isListOpen) {
      this.placeList();
    }
  }

  // While something is being built below it, it lets that be seen. The point is in pixels from the corner of the large map
  setSeeThrough(point: Point | null) {
    const {area, mover} = this;
    const isBelow = point !== null &&
      isInBox({x: point.x + area.offsetLeft, y: point.y + area.offsetTop}, {...mover.place, ...mover.size});
    this.element.classList.toggle('isSeeThrough', isBelow);
  }

  // The browser may have lost the picture
  repaint() {
    this.live.repaint();
    this.lastPaint = -Infinity;
  }

  // Call whenever the screen is refreshed
  advance(now: number) {
    if (this.isUnfolded && now - this.lastPaint >= REPAINT_INTERVAL) {
      this.lastPaint = now;
      this.live.paint(this.kind);
    }
  }

  // Call when the large map may have moved
  updateFrame() {
    if (!this.isUnfolded) {
      return;
    }
    const {height, width, x, y} = getFrame(this.camera, this.scale);
    const next = [x, y, width, height].join();
    if (next !== this.shownFrame) {
      this.shownFrame = next;
      const {style} = this.frame;
      style.transform = `translate(${x}px, ${y}px)`;
      style.width = width + 'px';
      style.height = height + 'px';
    }
  }

  private showOpen() {
    const {isUnfolded} = this;
    const {overview} = strings.desktop;
    this.element.classList.toggle('isFolded', !isUnfolded);
    const button = byId('overviewFold');
    button.title = isUnfolded ? overview.fold : overview.unfold;
    button.setAttribute('aria-label', button.title);
    button.setAttribute('aria-expanded', String(isUnfolded));
    this.lastPaint = -Infinity;
    this.updateFrame();
    // It has another size now
    this.mover.restore();
  }

  private showKind() {
    const {kind, legend} = this;
    const {overview} = strings.desktop;
    setText(byId('overviewKind'), overview.kinds[kind]);
    this.canvas.setAttribute('aria-label', overview.mapLabel(overview.kinds[kind]));
    this.items.forEach((item) => item.setAttribute('aria-checked', String(item.getAttribute('data-kind') === kind)));

    legend.textContent = '';
    const colours = getLevelColours(kind);
    if (colours.length === 0) {
      legend.appendChild(create('span', '', overview.notes[kind]));
    }
    colours.forEach((colour, i) => {
      const entry = create('span', 'overviewLevel');
      entry.appendChild(create('span', 'overviewColour')).style.background = colour;
      entry.appendChild(create('span', '', overview.levels[kind][i]));
      legend.appendChild(entry);
    });
    legend.title = colours.length === 0 ? '' : overview.legendHint(overview.kinds[kind]);
  }

  // Which of the levels the place under the mouse has, for those who can't tell the colours apart
  private markLevel(level: number) {
    [].forEach.call(this.legend.querySelectorAll('.overviewLevel'), (entry: HTMLElement, i: number) =>
      entry.classList.toggle('isHere', i === level));
  }

  private makeList() {
    const {overview} = strings.desktop;
    [PLAIN_KINDS, LAYER_KINDS].forEach((kinds, i) => {
      this.list.appendChild(create('div', 'overviewHeading', overview.groups[i]));
      kinds.forEach((kind) => {
        const button = createButton('overviewItem', overview.kinds[kind], () => {
          this.setKind(kind);
          this.closeList();
        });
        button.setAttribute('role', 'menuitemradio');
        button.setAttribute('data-kind', kind);
        button.tabIndex = -1;
        // As in the menus
        button.addEventListener('pointermove', () => {
          if (document.activeElement !== button) {
            button.focus();
          }
        });
        this.items.push(button);
        this.list.appendChild(button);
      });
    });
    this.list.addEventListener('keydown', (e) => {
      const {items} = this;
      const index = items.indexOf(document.activeElement as HTMLButtonElement);
      const next = {ArrowDown: index + 1, ArrowUp: index - 1, End: items.length - 1, Home: 0}[e.key];
      if (next !== undefined) {
        items[(next + items.length) % items.length].focus();
        e.preventDefault();
      } else if (e.key === 'Tab') {
        this.closeList();
      }
      // The Esc key is the game's. None of the others are for the map
      if (e.key !== 'Escape') {
        e.stopPropagation();
      }
    });
  }

  private toggleList() {
    if (this.isListOpen) {
      this.closeList();
      return;
    }
    setVisible(this.list, true);
    this.placeList();
    this.chooser.setAttribute('aria-expanded', 'true');
    this.items[OVERVIEW_KINDS.indexOf(this.kind)].focus();
    this.listener.onToggled();
  }

  private placeList() {
    const {element, list, mover: {place, room, size}} = this;
    const {x, y} = findListPlace({...place, ...size}, {height: list.offsetHeight, width: list.offsetWidth}, room);
    list.style.left = x - place.x - element.clientLeft + 'px';
    list.style.top = y - place.y - element.clientTop + 'px';
  }

  private locate({clientX, clientY}: MouseEvent): Point {
    const {left, top} = this.map.getBoundingClientRect();
    return {x: clientX - left - this.map.clientLeft, y: clientY - top - this.map.clientTop};
  }

  private onDown = (e: PointerEvent) => {
    if (this.drag !== null) {
      return;
    }
    if (document.activeElement instanceof HTMLElement) {
      // The keys are for the large map
      document.activeElement.blur();
    }
    this.drag = new FrameDrag(this.locate(e), this.scale, this.camera);
    this.pointerId = e.pointerId;
    try {
      this.map.setPointerCapture(e.pointerId);
    } catch (error) {
      // It is up already
    }
    this.go(this.drag.begin());
  }

  private onMove = (e: PointerEvent) => {
    const point = this.locate(e);
    if (this.drag !== null && e.pointerId === this.pointerId) {
      this.go(this.drag.move(point));
    }
    const {map} = this.city;
    const x = Math.floor(point.x / this.scale);
    const y = Math.floor(point.y / this.scale);
    this.markLevel(!map.testBounds(x, y) ? NO_LEVEL :
      makeLevelFinder(this.kind, this.city.blockMaps)(x, y, map.getTile(x, y).getRawValue()));
  }

  private onUp = (e: PointerEvent) => {
    if (this.drag !== null && e.pointerId === this.pointerId) {
      const place = e.type === 'pointerup' ? this.drag.end() : null;
      this.drag = null;
      this.go(place, true);
    }
  }

  private go(place: Point | null, isFar: boolean = false) {
    if (place !== null) {
      this.listener.onGo(place, isFar);
    }
  }

  private onPressAnywhere = (e: PointerEvent) => {
    const isOwn = e.target instanceof Element && e.target.closest('#overviewList, #overviewChoose, #overviewKind') !== null;
    if (this.isListOpen && !isOwn) {
      this.closeList();
      if (e.target === byId('map')) {
        // As with the menus, this was only meant to close it
        e.stopPropagation();
        e.preventDefault();
      }
    }
  }
}
