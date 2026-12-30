/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { WELCOME } from '../messages';
import { Camera } from './camera';
import { City, SavedCity } from './city';
import { Place, ToolName } from './construction';
import { byId, setVisible } from './dom';
import { Draggable, Gestures } from './gestures';
import { Hud } from './hud';
import { MapLabels, NOTICE_HEIGHT } from './mapLabels';
import { MapView } from './mapView';
import { Marks } from './marks';
import { Notices } from './notices';
import { Placement } from './placement';
import { strings } from './strings';
import { ToolPanel } from './toolPanel';

/*
 * The game screen: ties the city to the map, the fingers and the figures, and keeps it all going.
 */

const SAVE_INTERVAL = 30 * 1000;
const SAVE_RETRY = 1000; // If the map is moving just when it's time to save
const REFRESH_INTERVAL = 250; // ms between looks at whether the city affects what is marked on it
// Presses come in pairs by accident, or because someone is used to it. The buttons and the map move about in response
// to the first, so the second could hit anything
const DOUBLE_PRESS_TIME = 350; // ms
const DOUBLE_PRESS_DISTANCE = 40; // px
const SMALLEST_TARGET = 28; // px. A building smaller than this on the screen can't be pressed to build it
const FINGER_SIZE = 44;
const MARK_MARGIN = 8; // px between what is marked and what hides the map
const LONGEST_FRAME = 100; // ms. After a longer interruption, movements carry on as if it had lasted this long

export type FrameListener = (duration: number, interval: number) => void;

export class Game {
  readonly camera: Camera;
  onFrame: FrameListener | null = null;

  readonly notices: Notices;

  private placement: Placement;
  private gestures: Gestures;
  private view: MapView;
  private marks: Marks;
  private labels: MapLabels;
  private hud: Hud;
  private panel: ToolPanel;
  private canvas = byId<HTMLCanvasElement>('map');
  private clearArea = byId('clearArea');
  private buildArea = byId('buildArea');

  private lastTap = {time: -Infinity, x: 0, y: 0};
  private lastDecision = -Infinity;
  private lastRefresh = 0;
  private isStale = false;
  private isPressingBuild = false;
  // Where the camera was for the card with information. It goes when the map is moved
  private inspectedFrom = {x: 0, y: 0, tileSize: 0};

  private lastFrame = 0;
  private isAwake = false;
  private needsRender = true;
  private areFiguresStale = false;

  private saveTimer = 0;
  private hasUnsavedChanges = false;
  private hasSaveFailed = false;

  constructor(readonly city: City, tileImage: HTMLImageElement, spriteImage: HTMLImageElement,
              saved: SavedCity | null) {
    setVisible(byId('gameScreen'), true);

    this.camera = new Camera(city.map.width, city.map.height);
    this.view = new MapView(this.canvas, city.map, this.camera, tileImage, spriteImage);
    this.placement = new Placement(city.construction);
    this.marks = new Marks(this.placement);
    this.view.paintForeground = this.marks.paint;
    this.labels = new MapLabels(this.placement, this.camera);
    this.gestures = new Gestures(this.canvas, this.camera, (x, y) => this.tap(x, y), this.makeDraggable());
    this.notices = new Notices((x, y) => city.map.testBounds(x, y));
    this.hud = new Hud(city, () => this.togglePause(), () => this.showAnnouncedPlace());
    this.panel = new ToolPanel(city, this.placement, tileImage, {
      onBuild: () => this.build(),
      onCancel: () => this.cancelPlan(),
      onSelectTool: (tool) => this.selectTool(tool),
      onTurnCorner: () => {
        this.placement.turnCorner(performance.now());
        this.updatePlan();
      },
    });

    this.measure();
    const screen = saved && saved.screen;
    if (screen) {
      this.camera.tileSize = this.camera.clampTileSize(screen.tileSize);
      this.camera.centreOn(screen.centreX, screen.centreY);
    } else {
      this.camera.centreOn(city.map.width / 2, city.map.height / 2);
    }

    city.onFiguresChanged = () => { this.areFiguresStale = true; };
    city.onStep = () => {
      this.needsRender = true;
      this.hasUnsavedChanges = true;
      this.isStale = true;
    };
    city.onAnnouncement = (announcement) => {
      if (this.notices.announce(announcement, city.date, performance.now())) {
        this.hud.showAnnouncement(this.notices.current);
      }
    };

    this.listen();
    if (saved === null) {
      city.onAnnouncement({subject: WELCOME});
      this.save();
    }
    this.wake();
  }

  private listen() {
    // The size of the canvas follows from Safari's toolbars, the orientation etc. This runs before the browser paints,
    // so repainting here avoids a flash of the cleared canvas
    const onResize = () => {
      if (this.measure()) {
        this.render();
      }
    };

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(onResize);
      observer.observe(this.canvas);
      // Changes along with the safe area, even if the canvas doesn't
      observer.observe(this.clearArea);
    }
    window.addEventListener('resize', onResize);

    // While a finger is on the button, the price on it must not change
    const buildButton = byId('buildButton');
    buildButton.addEventListener('pointerdown', () => { this.isPressingBuild = true; });
    ['pointerup', 'pointercancel'].forEach((type) => window.addEventListener(type, () => {
      // The click comes right after this
      window.setTimeout(() => { this.isPressingBuild = false; }, 0);
    }));

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        this.sleep();
      } else {
        this.wake();
      }
    });
    window.addEventListener('pagehide', () => this.sleep());
    window.addEventListener('pageshow', () => this.wake());
  }

  // Returns true if anything changed
  private measure(): boolean {
    const {canvas, camera} = this;
    const outer = canvas.getBoundingClientRect();
    const inner = this.clearArea.getBoundingClientRect();
    if (outer.width === 0 || outer.height === 0) {
      return false;
    }

    const viewport = {width: outer.width, height: outer.height, left: inner.left - outer.left,
                      top: inner.top - outer.top, right: inner.right - outer.left, bottom: inner.bottom - outer.top};
    const old = camera.viewport;
    const isSame = old.width === viewport.width && old.height === viewport.height && old.left === viewport.left &&
                   old.top === viewport.top && old.right === viewport.right && old.bottom === viewport.bottom;
    if (isSame && !this.view.isResizeNeeded(viewport.width, viewport.height)) {
      return false;
    }

    camera.setViewport(viewport);
    this.measureInset();
    // The fingers' positions refer to the old layout
    this.gestures.reset();
    this.view.resize(viewport.width, viewport.height);
    return true;
  }

  // How much of the map the tools currently hide. The space for the buttons above them is always included, or the map
  // would move back and forth with every building
  private measureInset() {
    this.camera.bottomInset = this.placement.tool === null ? 0 :
      this.clearArea.getBoundingClientRect().bottom - this.buildArea.getBoundingClientRect().bottom;
  }

  private tap(x: number, y: number) {
    const now = performance.now();
    const place = {x: Math.floor(x), y: Math.floor(y)};
    const screen = this.camera.mapToScreen({left: x, top: y, right: x, bottom: y});
    const isDouble = now - this.lastTap.time < DOUBLE_PRESS_TIME &&
                     Math.abs(screen.left - this.lastTap.x) < DOUBLE_PRESS_DISTANCE &&
                     Math.abs(screen.top - this.lastTap.y) < DOUBLE_PRESS_DISTANCE;
    this.lastTap = {time: now, x: screen.left, y: screen.top};

    if (!this.city.map.testBounds(place.x, place.y) || isDouble || now - this.lastDecision < DOUBLE_PRESS_TIME) {
      return;
    }

    const {tool} = this.placement;
    if (tool === null) {
      this.inspect(this.labels.isOnCard(screen.left, screen.top) ? null : place);
      return;
    }

    const size = this.city.construction.getSize(tool) * this.camera.tileSize;
    switch (this.placement.press(place, now, size >= SMALLEST_TARGET)) {
      case 'marked':
        this.updatePlan();
        this.revealMark();
        break;
      case 'build':
        this.build();
        break;
    }
  }

  // The outline of a building, and the ends of a road, can be dragged
  private makeDraggable(): Draggable {
    let fromX = 0;
    let fromY = 0;
    let from: Place = {x: 0, y: 0};

    return {
      grab: (x, y) => {
        const {plan, start, end, isLine} = this.placement;
        if (plan === null || start === null) {
          return false;
        }

        const isOn = (first: Place, last: Place) => {
          const box = this.camera.mapToScreen({left: first.x, top: first.y, right: last.x + 1, bottom: last.y + 1});
          const extraX = Math.max(0, FINGER_SIZE - (box.right - box.left)) / 2;
          const extraY = Math.max(0, FINGER_SIZE - (box.bottom - box.top)) / 2;
          return x >= box.left - extraX && x <= box.right + extraX && y >= box.top - extraY && y <= box.bottom + extraY;
        };

        const isGrabbed = isLine ? isOn(start, start) || (end !== null && isOn(end, end)) :
          isOn(plan.cells[0], plan.cells[plan.cells.length - 1]);
        if (isGrabbed) {
          const position = this.camera.screenToMap(x, y);
          fromX = position.x;
          fromY = position.y;
          from = start;
        }
        return isGrabbed;
      },
      dragTo: (x, y) => {
        const {map} = this.city;
        const position = this.camera.screenToMap(x, y);
        const old = this.placement.plan;
        if (this.placement.isLine) {
          const clamp = (value: number, length: number) => Math.min(Math.max(Math.floor(value), 0), length - 1);
          this.placement.setEnd({x: clamp(position.x, map.width), y: clamp(position.y, map.height)}, performance.now());
        } else {
          this.placement.moveBuilding({x: from.x + Math.round(position.x - fromX),
                                       y: from.y + Math.round(position.y - fromY)}, performance.now());
        }
        if (this.placement.plan !== old) {
          this.updatePlan();
        }
      },
    };
  }

  private selectTool(tool: ToolName | null) {
    this.inspect(null);
    this.placement.selectTool(tool);
    this.updatePlan();
    this.measureInset();
    // Some of the map may have been scrolled further than allowed without the tools
    this.gestures.settleWithinRange();
  }

  private cancelPlan() {
    if (this.placement.isGuarded(performance.now())) {
      return;
    }

    this.placement.cancel();
    this.lastDecision = performance.now();
    this.updatePlan();
  }

  private build() {
    const now = performance.now();
    // The button may have appeared under a finger that was pressing the map. The same goes for the one to cancel
    if (this.placement.isGuarded(now)) {
      return;
    }

    const built = this.placement.build();
    if (built !== null) {
      this.marks.celebrate(built, now);
      this.hasUnsavedChanges = true;
      this.lastDecision = now;
      this.hud.update();
    } else {
      this.hud.showNotice(strings.planChanged);
    }
    this.updatePlan();
  }

  // What is marked on the map has changed
  private updatePlan() {
    this.lastRefresh = performance.now();
    this.isStale = false;
    this.panel.update();
    this.labels.updatePlan();
    this.needsRender = true;
  }

  // Moves the map if the buttons hide what was just marked
  private revealMark() {
    const {end, isLine, plan, start} = this.placement;
    if (plan === null || start === null) {
      return;
    }

    const last = end || start;
    const [first, second] = isLine ? [last, last] : [plan.cells[0], plan.cells[plan.cells.length - 1]];
    const {camera} = this;
    const clear = camera.getClearArea();
    const sizeThatFits = Math.min(clear.right - clear.left - 2 * MARK_MARGIN, clear.bottom - clear.top - 2 * MARK_MARGIN) /
                         (second.y + 1 - first.y);
    if (sizeThatFits < camera.tileSize) {
      // An airport on a phone held sideways
      const size = camera.clampTileSize(sizeThatFits);
      const {x, y} = camera.getPositionCentring((first.x + second.x + 1) / 2, (first.y + second.y + 1) / 2, size);
      this.gestures.glideTo(x, y, size);
      return;
    }

    // Announcements may hide the topmost part too. There isn't always room to avoid that
    const height = (second.y + 1 - first.y) * camera.tileSize + NOTICE_HEIGHT + 2 * MARK_MARGIN;
    const inset = height <= clear.bottom - clear.top ? NOTICE_HEIGHT / camera.tileSize : 0;
    const position = camera.getPositionShowing(
      {left: first.x, top: first.y - inset, right: second.x + 1, bottom: second.y + 1}, MARK_MARGIN);
    this.gestures.glideTo(position.x, position.y);
  }

  // Shows what is known about a place. Null to stop
  private inspect(place: Place | null) {
    if (place !== null) {
      // It may be halfway behind the tools
      const {x, y} = this.camera.getPositionShowing(
        {left: place.x, top: place.y, right: place.x + 1, bottom: place.y + 1}, MARK_MARGIN / 2);
      this.gestures.glideTo(x, y);
      this.inspectedFrom = {x, y, tileSize: this.camera.tileSize};
    }
    this.marks.inspected = place;
    this.labels.showInspection(place, place === null ? null : this.city.inspect(place.x, place.y));
    this.needsRender = true;
  }

  private refreshMarks(now: number) {
    const {camera, inspectedFrom} = this;
    const {inspected} = this.marks;
    if (inspected !== null && !this.gestures.isGliding &&
        (Math.abs(camera.x - inspectedFrom.x) > 8 || Math.abs(camera.y - inspectedFrom.y) > 8 ||
         camera.tileSize !== inspectedFrom.tileSize)) {
      this.inspect(null);
    }

    if (!this.isStale || now - this.lastRefresh < REFRESH_INTERVAL || this.isPressingBuild) {
      return;
    }

    this.lastRefresh = now;
    this.isStale = false;
    if (this.marks.inspected !== null) {
      this.labels.showInspection(inspected, this.city.inspect(this.marks.inspected.x, this.marks.inspected.y));
    }
    if (this.placement.refresh()) {
      this.updatePlan();
    }
  }

  private showAnnouncedPlace() {
    const notice = this.notices.current;
    if (notice === null || notice.place === null) {
      return;
    }

    // By now, a monster may be elsewhere
    const {sprite} = notice;
    const isAlive = sprite !== null && (this.city.sprites as any[]).indexOf(sprite) !== -1;
    const place = isAlive && sprite !== null ? {x: sprite.worldX, y: sprite.worldY} : notice.place;
    const position = this.camera.getPositionCentring(place.x + 0.5, place.y + 0.5);
    this.gestures.glideTo(position.x, position.y);
    this.notices.dismiss(performance.now());
    this.hud.showAnnouncement(this.notices.current);
  }

  private togglePause() {
    // The button moves away when the buttons for building appear, and back when they go
    const now = performance.now();
    if (now - this.lastDecision < DOUBLE_PRESS_TIME || now - this.lastTap.time < DOUBLE_PRESS_TIME) {
      return;
    }

    this.city.setPaused(!this.city.isPaused);
    this.hasUnsavedChanges = true;
    this.hud.update();
  }

  private wake() {
    if (this.isAwake || document.visibilityState === 'hidden') {
      return;
    }

    this.isAwake = true;
    this.view.repaintEverything();
    this.needsRender = true;
    this.measure();
    this.city.setRunning(true);
    this.scheduleSave(SAVE_INTERVAL);
    this.lastFrame = performance.now();
    window.requestAnimationFrame(this.frame);
  }

  private sleep() {
    if (!this.isAwake) {
      return;
    }

    this.isAwake = false;
    this.city.setRunning(false);
    this.gestures.reset();
    window.clearTimeout(this.saveTimer);
    if (this.hasUnsavedChanges) {
      this.save();
    }
  }

  private frame = () => {
    if (!this.isAwake) {
      return;
    }

    const now = performance.now();
    const interval = now - this.lastFrame;
    const elapsed = Math.min(interval, LONGEST_FRAME);
    this.lastFrame = now;

    const isMoving = this.gestures.isActive();
    this.gestures.step(elapsed);
    const haveSpritesMoved = this.city.moveSprites(elapsed) && this.city.sprites.length > 0;
    const havePicturesChanged = this.view.animator.advance(now, this.city.isPaused);

    this.refreshMarks(now);
    if (this.notices.advance(now)) {
      this.hud.showAnnouncement(this.notices.current);
    }

    if (isMoving) {
      this.hasUnsavedChanges = true;
    }

    if (isMoving || haveSpritesMoved || havePicturesChanged || this.marks.isMoving(now) || this.needsRender) {
      this.render();
    }

    if (this.areFiguresStale) {
      this.areFiguresStale = false;
      this.hud.update();
      this.panel.updateFunds();
    }

    if (this.onFrame !== null) {
      this.onFrame(performance.now() - now, interval);
    }

    window.requestAnimationFrame(this.frame);
  }

  private render() {
    this.needsRender = false;
    this.view.render(this.city.sprites);
    this.labels.position();
  }

  private scheduleSave(delay: number) {
    window.clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => {
      // Saving takes long enough to make a moving map stutter
      if (this.gestures.isActive()) {
        this.scheduleSave(SAVE_RETRY);
        return;
      }

      if (this.hasUnsavedChanges) {
        this.save();
      }
      this.scheduleSave(SAVE_INTERVAL);
    }, delay);
  }

  private save() {
    const centre = this.camera.getCentre();

    try {
      this.city.save({centreX: centre.x, centreY: centre.y, tileSize: this.camera.tileSize});
      this.hasUnsavedChanges = false;
      this.hasSaveFailed = false;
    } catch (error) {
      if (!this.hasSaveFailed) {
        this.hud.showNotice(strings.saveFailed);
      }
      this.hasSaveFailed = true;
    }
  }
}
