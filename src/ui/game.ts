/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { GiftToolId, isGiftTool, PresentId } from '../giftTable';
import { EARTHQUAKE, WELCOME } from '../messages';
import { AutoSave } from './autoSave';
import { Camera } from './camera';
import { City, SavedCity } from './city';
import { Place, ToolName } from './construction';
import { byId, setVisible } from './dom';
import { getEventCue, getNoticeCues } from './eventSounds';
import { onFontChanged } from './fonts';
import { GameSheets } from './gameSheets';
import { Draggable, Gestures } from './gestures';
import { paintGrid } from './grid';
import { Hud } from './hud';
import { MapLabels, NOTICE_HEIGHT } from './mapLabels';
import { MapView, Sprite } from './mapView';
import { Marks } from './marks';
import { getGiftSubject, Notices } from './notices';
import { guardMap } from './pageGuards';
import { OutlineUse, Placement } from './placement';
import { preferences } from './preferences';
import { findRevealingPosition } from './reveal';
import { isMotionWelcome, Shake } from './shake';
import { sounds } from './sounds';
import { CANCEL_CUE, CLEAR_FIRST_CUE, Cue, getSpeedCue, getToolCue, INSPECT_CUE, NO_MONEY_CUE } from './soundTable';
import { strings } from './strings';
import { ToolPanel } from './toolPanel';

/*
 * The game screen: ties the city to the map, the fingers and the figures, and keeps it all going.
 */

const SAVE_SOON = 400; // After a decision in a sheet. By then the sheet has moved away
const SAVE_WARNING_TIME = 8000;
const REFRESH_INTERVAL = 250; // ms between looks at whether the city affects what is marked on it
// Presses come in pairs by accident, or because someone is used to it. The buttons and the map move about in response
// to the first, so the second could hit anything
const DOUBLE_PRESS_TIME = 350; // ms
const DOUBLE_PRESS_DISTANCE = 40; // px
const SMALLEST_TARGET = 28; // px. A building smaller than this on the screen can't be pressed to build it
// Buildings from this price on take the button. An accidental press on the outline would cost too much
const EXPENSIVE = 1000;
const FINGER_SIZE = 44;
// Showing a place from further away than this first comes closer, or there would be nothing to see
const SMALLEST_VIEW = 12; // px per tile
const CLOSER_VIEW = 24;
const MARK_MARGIN = 8; // px between what is marked and what hides the map
const GIFT_DELAY = 1000; // ms after the player's last decision before the city is given something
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
  private sheets: GameSheets;
  private canvas = byId<HTMLCanvasElement>('map');
  private clearArea = byId('clearArea');
  private buildArea = byId('buildArea');

  private lastTap = {time: -Infinity, x: 0, y: 0};
  private lastDecision = -Infinity;
  private lastRefresh = 0;
  private isStale = false;
  private isPressingBuild = false;
  // Given to the city, but the player hasn't been told yet, as there was something else on the screen
  private newGifts: PresentId[] = [];
  // Where the camera was for the card with information. It goes when the map is moved
  private inspectedFrom = {x: 0, y: 0, tileSize: 0};

  private shake = new Shake(isMotionWelcome);
  private lastFrame = 0;
  private isAwake = false;
  private isCovered = false;
  private needsRender = true;
  private areFiguresStale = false;

  private autoSave = new AutoSave(() => this.gestures.isActive(), () => {
    if (this.hasUnsavedChanges) {
      this.save();
    }
  });
  private hasUnsavedChanges = false;
  private hasSaveFailed = false;

  private cleanups: Array<() => void> = [];

  constructor(readonly city: City, tileImage: HTMLImageElement, spriteImage: HTMLImageElement,
              saved: SavedCity | null, onNewCity: () => void) {
    setVisible(byId('gameScreen'), true);
    city.hasGifts = preferences.hasGifts;
    guardMap(this.canvas);

    this.camera = new Camera(city.map.width, city.map.height);
    this.view = new MapView(this.canvas, city.map, this.camera, tileImage, spriteImage);
    this.placement = new Placement(city.construction);
    this.marks = new Marks(this.placement);
    this.view.paintForeground = (context, frame) => {
      if (this.placement.tool !== null && preferences.hasGrid) {
        paintGrid(context, frame, city.map.width, city.map.height);
      }
      this.marks.paint(context, frame);
    };
    this.labels = new MapLabels(this.placement, this.camera);
    this.gestures = new Gestures(this.canvas, this.camera, (x, y) => this.tap(x, y), this.makeDraggable());
    this.notices = new Notices((x, y) => city.map.testBounds(x, y));
    this.sheets = new GameSheets(city, this.notices, tileImage, {
      isSaved: () => !this.hasSaveFailed,
      onChanged: () => {
        this.hud.update();
        this.checkGifts();
        this.hasUnsavedChanges = this.needsRender = true;
        this.autoSave.schedule(SAVE_SOON);
      },
      onDisaster: (disaster, place) => {
        this.hasUnsavedChanges = this.needsRender = true;
        if (place !== null) {
          this.showPlace(place);
        } else if (disaster !== 'monster') {
          this.hud.showNotice(strings.disasters.failed(strings.disasters.names[disaster]));
        }
        // Else there is a monster already, which has changed its course. As in the original, nothing is said about that
      },
      onNewCity,
      onPlaceGift: (id) => this.placeGift(id),
      onShowPlace: (place) => this.showPlace(place),
      onToggled: (isOpen) => {
        city.setHeld(isOpen);
        this.gestures.reset();
        // The next press may still be meant for the sheet
        this.lastDecision = performance.now();
      },
    });
    this.hud = new Hud(city, {
      onFigures: () => this.sheets.openStatus(),
      onMenu: () => this.sheets.openMenu(),
      onNotice: () => this.showAnnouncedPlace(),
      onPause: () => this.togglePause(),
    });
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
      if (announcement.subject === EARTHQUAKE) {
        this.shake.begin(performance.now());
      }
      if (announcement.subject in strings.milestones) {
        this.sheets.openCongratulations(announcement.subject);
      }
    };
    city.onGift = (id) => {
      if (this.notices.announce({subject: getGiftSubject(id)}, city.date, performance.now())) {
        this.hud.showAnnouncement(this.notices.current);
      }
      this.newGifts.push(id);
    };
    city.onSound = (message, sprite) => this.playEvent(message, sprite);
    this.notices.onShown = (subject) => getNoticeCues(subject).forEach((cue) => this.playCue(cue));
    city.onBudgetDue = () => this.sheets.openBudget();

    this.listen();
    if (saved === null) {
      city.onAnnouncement({subject: WELCOME});
      this.save();
    }
    this.wake();
  }

  // Puts the game to rest while something else covers the screen
  setCovered(covered: boolean) {
    this.isCovered = covered;
    if (covered) {
      this.sleep();
    } else {
      this.wake();
    }
  }

  // Stops for good, without saving: another city takes the place of this one. The elements it used must be replaced
  dispose() {
    this.isCovered = true;
    this.isAwake = false;
    this.city.setRunning(false);
    this.autoSave.cancel();
    this.cleanups.forEach((cleanUp) => cleanUp());
    this.sheets.dispose();
    this.hud.dispose();
    this.view.dispose();
  }

  // Listens to something that outlives this game
  private listenTo(target: EventTarget, type: string, listener: () => void) {
    target.addEventListener(type, listener);
    this.cleanups.push(() => target.removeEventListener(type, listener));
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
      this.cleanups.push(() => observer.disconnect());
    }
    this.listenTo(window, 'resize', onResize);

    this.cleanups.push(onFontChanged(() => {
      this.labels.forgetSizes();
      this.hud.forgetLayout();
      this.needsRender = true;
    }));

    // While a finger is on the button, the price on it must not change
    const buildButton = byId('buildButton');
    buildButton.addEventListener('pointerdown', () => { this.isPressingBuild = true; });
    ['pointerup', 'pointercancel'].forEach((type) => this.listenTo(window, type, () => {
      // The click comes right after this
      window.setTimeout(() => { this.isPressingBuild = false; }, 0);
    }));

    this.listenTo(document, 'visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        this.sleep();
      } else {
        this.wake();
      }
    });
    this.listenTo(window, 'pagehide', () => this.sleep());
    this.listenTo(window, 'pageshow', () => this.wake());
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
    this.hud.forgetLayout();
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
      const isOnCard = this.labels.isOnCard(screen.left, screen.top);
      this.inspect(isOnCard ? null : place);
      if (!isOnCard) {
        sounds.play(INSPECT_CUE);
      }
      return;
    }

    const size = this.city.construction.getSize(tool) * this.camera.tileSize;
    const outlineUse: OutlineUse = size < SMALLEST_TARGET ? 'move' :
      this.isGiftChosen || this.city.construction.getPrice(tool) >= EXPENSIVE ? 'none' : 'build';
    switch (this.placement.press(place, now, outlineUse)) {
      case 'marked':
        this.updatePlan();
        this.revealMark();
        break;
      case 'build':
        this.build();
        break;
      case 'useButton':
        this.hud.showNotice(this.isGiftChosen ? strings.gifts.useBuildButton(tool === 'landfill') : strings.useBuildButton);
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
      drop: () => this.revealMark(),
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

    this.lastDecision = performance.now();
    sounds.play(CANCEL_CUE);
    if (this.isGiftChosen) {
      this.selectTool(null);
      return;
    }
    this.placement.cancel();
    this.updatePlan();
  }

  private build() {
    const now = performance.now();
    // The button may have appeared under a finger that was pressing the map. The same goes for the one to cancel
    if (this.placement.isGuarded(now)) {
      return;
    }

    const isGift = this.isGiftChosen;
    this.checkGifts();
    const built = this.placement.build();
    if (built !== null) {
      if (isGift) {
        this.city.notePlacedGift(built.tool as GiftToolId);
      }
      this.marks.celebrate(built, now);
      sounds.play(getToolCue(built.tool));
      this.hasUnsavedChanges = true;
      this.autoSave.scheduleAfterBuilding();
      this.lastDecision = now;
      this.hud.update();
    } else {
      this.hud.showNotice(strings.planChanged);
      this.playRefusal();
    }
    if (isGift && built !== null) {
      this.selectTool(null);
      return;
    }
    this.updatePlan();
  }

  private playRefusal() {
    const {plan} = this.placement;
    if (plan === null) {
      return;
    }
    if (plan.verdict === 'noMoney') {
      sounds.play(NO_MONEY_CUE);
    } else if (['needsClearing', 'blocked', 'notWater', 'nearChannel'].indexOf(plan.verdict) !== -1) {
      sounds.play(CLEAR_FIRST_CUE);
    }
  }

  private playEvent(message: string, sprite: Sprite | null) {
    const cue = getEventCue(message, sprite, this.camera);
    if (cue !== null) {
      this.playCue(cue);
    }
  }

  // For what happens by itself. A sheet covers the city, and vehicles move on behind it: nobody could tell what that was
  private playCue(cue: Cue) {
    if (!this.sheets.isOpen) {
      sounds.play(cue);
    }
  }

  private get isGiftChosen(): boolean {
    const {tool} = this.placement;
    return tool !== null && isGiftTool(tool);
  }

  // Marks a place in the middle of the screen, to be moved from there. There is no button for these at the bottom, so this
  // is also what shows that something is about to be built, and how to stop
  private placeGift(id: GiftToolId) {
    if (!this.city.canPlaceGift(id)) {
      return;
    }

    this.panel.leaveCategory();
    this.selectTool(id);
    const {bottom, left, right, top} = this.camera.getClearArea();
    const {x, y} = this.camera.screenToMap((left + right) / 2, (top + bottom) / 2);
    this.placement.moveBuilding({x: Math.floor(x), y: Math.floor(y)}, performance.now());
    this.updatePlan();
    this.revealMark();
    this.hud.showNotice(id === 'landfill' ? strings.gifts.landfill.placeHint : strings.gifts.placeHint);
  }

  // Gifts may have been disabled in the meantime
  private checkGifts() {
    const {tool} = this.placement;
    if (this.isGiftChosen && !this.city.canPlaceGift(tool as GiftToolId)) {
      this.selectTool(null);
    }
    if (!this.city.hasGifts) {
      this.newGifts = [];
    }
  }

  // Tells the player about a gift once nothing else is going on
  private showNewGift(now: number) {
    if (this.newGifts.length === 0 || this.sheets.isOpen || this.placement.plan !== null || this.gestures.isActive() ||
        now - this.lastDecision < GIFT_DELAY || this.city.isInDisaster || this.notices.isDisasterRecent(now)) {
      return;
    }
    this.sheets.openGift(this.newGifts.shift() as PresentId);
  }

  // What is marked on the map has changed
  private updatePlan() {
    this.lastRefresh = performance.now();
    this.isStale = false;
    this.panel.update();
    this.labels.updatePlan();
    this.needsRender = true;
  }

  // Moves the map if the buttons hide what was just marked, or leave no room for its label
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
    // An airport on a phone held sideways takes a smaller map
    const tileSize = Math.min(camera.tileSize, camera.clampTileSize(sizeThatFits));
    const mark = {bottom: second.y + 1, left: first.x, right: second.x + 1, top: first.y};
    const {x, y} = findRevealingPosition(camera, mark, this.labels.getPlanSize(), this.labels.getObstacles(),
                                         NOTICE_HEIGHT, tileSize);
    this.gestures.glideTo(x, y, tileSize);
  }

  // Shows what is known about a place. Null to stop
  private inspect(place: Place | null) {
    this.marks.inspected = place;
    this.labels.showInspection(place, place === null ? null : this.city.inspect(place.x, place.y));
    if (place !== null) {
      // It may be halfway behind the tools
      const {camera, labels} = this;
      const {x, y} = findRevealingPosition(
        camera, {bottom: place.y + 1, left: place.x, right: place.x + 1, top: place.y}, labels.getCardSize(),
        labels.getObstacles(), NOTICE_HEIGHT);
      this.gestures.glideTo(x, y);
      this.inspectedFrom = {x, y, tileSize: camera.tileSize};
    }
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

    this.showPlace(this.notices.locate(notice, this.city.sprites) as Place);
    this.notices.dismiss(performance.now());
    this.hud.showAnnouncement(this.notices.current);
  }

  private showPlace(place: Place) {
    const {camera} = this;
    const size = camera.tileSize < SMALLEST_VIEW ? camera.clampTileSize(CLOSER_VIEW) : camera.tileSize;
    const {x, y} = camera.getPositionCentring(place.x + 0.5, place.y + 0.5, size);
    this.gestures.glideTo(x, y, size);
  }

  private togglePause() {
    // The button moves away when the buttons for building appear, and back when they go
    const now = performance.now();
    if (now - this.lastDecision < DOUBLE_PRESS_TIME || now - this.lastTap.time < DOUBLE_PRESS_TIME) {
      return;
    }

    this.city.setPaused(!this.city.isPaused);
    sounds.play(getSpeedCue(this.city.isPaused ? 0 : this.city.speedSetting));
    this.hasUnsavedChanges = true;
    this.hud.update();
  }

  private wake() {
    if (this.isAwake || this.isCovered || document.visibilityState === 'hidden') {
      return;
    }

    this.isAwake = true;
    this.view.repaintEverything();
    this.needsRender = true;
    this.measure();
    this.city.setRunning(true);
    this.autoSave.schedule();
    this.lastFrame = performance.now();
    window.requestAnimationFrame(this.frame);

    if (this.city.isBudgetDue && !this.sheets.isOpen) {
      this.sheets.openBudget();
    }
  }

  private sleep() {
    if (!this.isAwake) {
      return;
    }

    this.isAwake = false;
    this.city.setRunning(false);
    this.gestures.reset();
    this.autoSave.cancel();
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
    const haveSpritesMoved = this.city.moveSprites(elapsed);
    const isShaking = this.shake.advance(now);
    const havePicturesChanged = this.view.animator.advance(now, this.city.isPaused);

    this.refreshMarks(now);
    if (this.notices.advance(now)) {
      this.hud.showAnnouncement(this.notices.current);
    }

    this.showNewGift(now);

    if (isMoving) {
      this.hasUnsavedChanges = true;
    }

    if (isMoving || isShaking || haveSpritesMoved || havePicturesChanged || this.marks.isMoving(now) ||
        this.needsRender) {
      this.render();
    }

    const announced = this.hud.getAnnouncementArea();
    this.hud.setInTheWay(announced !== null && this.labels.isPlanBehind(announced));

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
    this.view.render(this.city.getSpritesToPaint(), this.shake.getOffset(performance.now()));
    this.labels.position();
  }

  private save() {
    const centre = this.camera.getCentre();

    try {
      this.city.save({centreX: centre.x, centreY: centre.y, tileSize: this.camera.tileSize});
      this.hasUnsavedChanges = false;
      this.hasSaveFailed = false;
    } catch (error) {
      if (!this.hasSaveFailed) {
        this.hud.showNotice(strings.saveFailed, SAVE_WARNING_TIME);
      }
      this.hasSaveFailed = true;
    }
  }
}
