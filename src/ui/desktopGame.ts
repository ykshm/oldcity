/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { GiftToolId } from '../giftTable';
import { MAX_TILE_SIZE, Point } from './camera';
import { CameraMover } from './cameraMover';
import { City } from './city';
import { CityScreen, Images, ScreenListener, ScreenStart } from './cityScreen';
import { isAreaTool, LARGEST_AREA, Place, Plan, ToolName, Verdict } from './construction';
import { CursorMark, paintCursorMark } from './cursorMark';
import { DesktopHud } from './desktopHud';
import { makeMenus } from './desktopMenus';
import { DesktopTool, getNeighbour, getToolColour } from './desktopTools';
import { byId, setText, setVisible } from './dom';
import { EDGE_SPEED, EdgeMove } from './edgeMove';
import { AsideName } from './gameSheets';
import { paintGrid } from './grid';
import { InstantBuilder, Progress } from './instantBuilder';
import { findWhatToLeave, KeyControls } from './keyControls';
import { MapLabels } from './mapLabels';
import { Marks } from './marks';
import { MenuBar } from './menuBar';
import { MouseControls } from './mouseControls';
import { Notice } from './notices';
import { Overview } from './overview';
import { preferences } from './preferences';
import { sounds } from './sounds';
import { CANCEL_CUE, CLEAR_FIRST_CUE, getSpeedCue, getToolCue, INSPECT_CUE, NO_MONEY_CUE } from './soundTable';
import { strings } from './strings';
import { getToolName, ToolPalette } from './toolPalette';
import { PaletteTool } from './toolPictures';
import { Side, WindowFrame } from './windowFrame';
import { findNearestStep, findZoomSteps, WheelSteps, ZoomStep } from './zoomSteps';

/*
 * The game screen for computers: tools at the left, figures at the top, news at the bottom. The mouse builds at once. See
 * docs/ui-desktop.md, and cityScreen.ts for what it shares with the one for phones.
 *
 * Placement is used only for what is marked first and then decided about: the area to bulldoze while the mouse button is
 * down, and the buildings that the city was given.
 */

const BOTTOM_MARGIN = 16;      // px below the map. There is nothing in front of it here
const REFRESH_INTERVAL = 250;  // ms between looks at whether the city affects what is marked on it
const SMALLEST_VIEW = 12;      // px per tile. Showing a place from further away than this first comes closer
const CLOSER_VIEW = 32;
// The outline around the mouse shows how much room something takes. The lines may be fainter than on a phone
const GRID_OPACITY = 0.5;
const FIRST_SIZE = 2;          // times the original size of the map
const LABEL_GAP = 10;          // px between the outline and what is written next to it

export class DesktopGame extends CityScreen {
  protected hud: DesktopHud;

  private tool: DesktopTool = 'query';
  // To go back to when the key for another one is let go
  private toolBefore: DesktopTool | null = null;
  private palette: ToolPalette;
  private menu: MenuBar;
  private mouse: MouseControls;
  private keys: KeyControls;
  private mover: CameraMover;
  private builder: InstantBuilder;
  private marks: Marks;
  private labels: MapLabels;
  private overview: Overview;
  private wheel = new WheelSteps();
  private edge = new EdgeMove();
  private cursorLabel = byId('cursorLabel');
  private labelSize = {height: 0, width: 0};

  private zoomSteps: ZoomStep[] = [];
  // Under the mouse
  private hovered: Place | null = null;
  private preview: Plan | null = null;
  private lastRefresh = 0;
  // Was Shift down when the mouse last moved?
  private isStraight = false;
  // Is there another screen in front?
  private isOutOfSight = false;

  constructor(city: City, images: Images, start: ScreenStart, listener: ScreenListener) {
    super(city, images, start, listener, {
      bottomMargin: BOTTOM_MARGIN,
      makeWindows: (onToggled, onUsed) => {
        const area = byId('mapArea');
        const makeAside = (name: AsideName, side: Side) => new WindowFrame({
          area, id: name + 'Window', isModal: false, onToggled: () => undefined, onUsed: () => onUsed(name), side,
        });
        // At different sides, so that both can be read
        return {controls: makeAside('controls', 'right'), graph: makeAside('graph', 'left'), main: new WindowFrame({area, id: 'window', isModal: true, onToggled}), status: makeAside('status', 'right')};
      },
    });

    this.mover = new CameraMover(this.camera);
    this.builder = new InstantBuilder(city.construction, (x, y) => city.map.testBounds(x, y));
    this.marks = new Marks(this.placement, false);
    this.labels = new MapLabels(this.placement, this.camera, false);
    this.view.paintForeground = (context, frame) => {
      if (this.activeTool !== 'query' && preferences.hasGrid) {
        paintGrid(context, frame, city.map.width, city.map.height, GRID_OPACITY);
      }
      this.marks.paint(context, frame);
      const mark = this.getCursorMark();
      if (mark !== null) {
        paintCursorMark(context, frame, mark);
      }
    };

    this.overview = new Overview(city, this.camera, images.tiles, {
      onGo: (place, isFar) => {
        this.mover.stop();
        if (isFar) {
          this.mover.glideTo(place.x, place.y, this.camera.tileSize);
        } else {
          this.camera.centreOn(place.x, place.y);
        }
        this.noteMapMoved();
      },
      onToggled: () => this.keys.reset(),
    });
    this.hud = new DesktopHud(city, {
      onBudget: () => this.sheets.openBudget(),
      onGraph: () => this.openGraph(),
      onHistory: () => this.sheets.openHistory(),
      onShowPlace: (notice) => this.showReportedPlace(notice),
      onSpeed: (speed) => this.setSpeed(speed),
      onStatus: () => this.openStatus(),
      onZoom: (step) => {
        const {width, height} = this.camera.viewport;
        this.zoom({x: width / 2, y: height / 2}, step);
      },
    });
    this.palette = new ToolPalette(city, (tool) => this.pressTool(tool));
    this.menu = new MenuBar(makeMenus(city, this.sheets, {
      isOverviewMoved: () => this.overview.isMoved,
      isOverviewOpen: () => this.overview.isOpen,
      isSaved: () => this.isSaved,
      onCities: listener.onCities,
      onControls: () => this.sheets.openControls(),
      onExport: listener.onExport,
      onGraph: () => this.openGraph(),
      onNewCity: listener.onNewCity,
      onOverview: (isOpen) => this.overview.setOpen(isOpen),
      onOverviewBack: () => this.overview.moveBack(),
      onStatus: () => this.openStatus(),
    }), () => {
      this.keys.reset();
      this.overview.closeList();
      this.inspect(null);
    });
    this.mouse = new MouseControls(this.canvas, this.camera, {
      isGrabbing: () => this.keys.isGrabbing,
      onAsk: (point) => this.inspect(this.findPlace(point)),
      onDrag: (point, isSpecial) => this.drag(point, isSpecial),
      onHover: () => this.updateHover(),
      onMapDragged: () => {
        this.mover.stop();
        this.noteMapMoved();
      },
      onModeChanged: () => this.updatePointer(),
      onPress: (point, isSpecial) => this.press(point, isSpecial),
      onRelease: (isCancelled) => this.release(isCancelled),
      onWheel: (point, e) => {
        const step = this.wheel.turn(e);
        if (step !== 0) {
          this.zoom(point, step);
        }
      },
    });
    this.keys = new KeyControls({
      isListening: () => !this.isOutOfSight && !this.menu.isOpen && !this.overview.isListOpen && !this.sheets.isOpen && !isAsking(),
      onGrabChanged: () => this.updatePointer(),
      onHoldTool: (tool) => this.holdTool(tool),
      onLeave: () => this.leave(),
      onMenu: () => this.menu.enter(),
      onReleaseTool: () => this.releaseTool(),
      onStepTool: (by) => {
        if (!this.isGiftChosen) {
          this.selectTool(getNeighbour(this.tool, by));
        }
      },
    });
    byId('buildButton').addEventListener('click', () => this.buildGift());
    byId('cancelPlanButton').addEventListener('click', () => this.cancelGift());
    // The focus stays where it is, or the space bar would press the button again
    [].forEach.call(document.querySelectorAll('#desktopBar, #palette, #newsBar, #giftBar'), (bar: HTMLElement) =>
      bar.addEventListener('mousedown', (e) => e.preventDefault()));

    this.palette.select(this.tool);
    this.begin(start);
    const {history} = this.notices;
    if (this.notices.current === null && history.length > 0) {
      this.hud.showPast(history[0]);
    }
    this.updatePointer();
  }

  setCovered(covered: boolean) {
    super.setCovered(covered);
    this.isOutOfSight = covered;
  }

  dispose() {
    super.dispose();
    this.keys.dispose();
    this.menu.dispose();
    this.overview.dispose();
  }

  protected isInteracting(): boolean {
    return this.mouse.isActive || this.overview.isActive || this.mover.isGliding || this.menu.isOpen || this.overview.isListOpen ||
           isAsking();
  }

  protected resetInput() {
    this.keys.reset();
    this.mouse.reset();
    this.overview.reset();
    this.mover.stop();
    this.camera.clampPosition();
  }

  protected onPageToggled(isOpen: boolean) {
    if (isOpen) {
      this.menu.close();
      this.overview.closeList();
      this.inspect(null);
    }
  }

  // Returns true if anything changed
  protected measure(): boolean {
    this.palette.fit();
    const {camera, canvas} = this;
    const {width, height} = canvas.getBoundingClientRect();
    if (width === 0 || height === 0) {
      return false;
    }

    const old = camera.viewport;
    if (old.width === width && old.height === height && !this.view.isResizeNeeded(width, height)) {
      return false;
    }

    camera.setViewport({bottom: height, height, left: 0, right: width, top: 0, width});
    this.resetInput();
    this.view.resize(width, height);
    this.overview.fit(width, height);
    this.sheets.refreshAsides();
    this.findSteps();
    return true;
  }

  protected begin(start: ScreenStart) {
    super.begin(start);
    // Twice the original size at first. The screen for phones may have left the map at any size
    const step = start.view === null && this.zoomSteps.filter(({size}) => size === FIRST_SIZE)[0] ||
                 this.zoomSteps[findNearestStep(this.zoomSteps, this.camera.tileSize)];
    const {x, y} = this.camera.getCentre();
    this.setTileSize(step);
    this.camera.centreOn(x, y);
  }

  protected onTextsResized() {
    this.labels.forgetSizes();
    this.updateHover(true);
  }

  protected stopPlacingGift() {
    this.hud.clearNotice();
    this.placement.selectTool(null);
    this.updateGift();
    this.palette.select(this.tool);
  }

  protected checkGifts() {
    super.checkGifts();
    this.palette.updateGifts();
  }

  // Marks a place in the middle of the map. The mouse moves it, and the button below builds it: there are only so many of
  // these, so a slip of the hand would be a pity
  protected placeGift(id: GiftToolId) {
    if (!this.city.canPlaceGift(id)) {
      return;
    }

    this.mouse.reset();
    this.toolBefore = null;
    this.inspect(null);
    this.placement.selectTool(id);
    this.palette.select(id);
    const {x, y} = this.camera.getCentre();
    this.placement.moveBuilding({x: Math.floor(x), y: Math.floor(y)}, performance.now());
    this.updateGift();
    this.hud.showNotice(id === 'landfill' ? strings.gifts.landfill.placeHint : strings.gifts.placeHint);
  }

  protected showPlace(place: Place) {
    const {camera} = this;
    if (camera.tileSize < SMALLEST_VIEW) {
      this.setTileSize(this.zoomSteps[findNearestStep(this.zoomSteps, CLOSER_VIEW)], true);
    }
    this.mover.glideTo(place.x + 0.5, place.y + 0.5, camera.tileSize);
    this.needsRender = true;
  }

  protected step(now: number, elapsed: number) {
    const {direction} = this.keys;
    const areKeysDown = direction.x !== 0 || direction.y !== 0;
    if (areKeysDown ? this.mover.step(elapsed, direction) : this.mover.step(elapsed, this.getEdgeDirection(), EDGE_SPEED)) {
      this.noteMapMoved();
      // The button may be down, with the map moving below it
      const {point} = this.mouse;
      if (this.builder.isActive || this.placement.start !== null && this.mouse.isActive) {
        this.drag(point, this.isStraight);
      }
    }

    this.overview.advance(now);
    const haveSpritesMoved = this.city.moveSprites(elapsed);
    const isShaking = this.shake.advance(now);
    const havePicturesChanged = this.view.animator.advance(now, this.city.isPaused);
    this.refresh(now);
    if (this.notices.advance(now)) {
      this.hud.showAnnouncement(this.notices.current);
    }
    this.showNewGift(now);

    if (isShaking || haveSpritesMoved || havePicturesChanged || this.marks.isMoving(now) || this.needsRender) {
      this.render();
    }

    if (this.areFiguresStale) {
      this.areFiguresStale = false;
      this.hud.update();
      this.palette.updateFunds();
    }
  }

  protected render() {
    this.needsRender = false;
    this.view.render(this.city.getSpritesToPaint(), this.shake.getOffset(performance.now()));
    this.labels.position();
    this.positionLabel();
    this.overview.updateFrame();
  }

  protected wake() {
    super.wake();
    this.overview.repaint();
  }

  // What the mouse does now: one of the tools, or placing something that the city was given
  private get activeTool(): DesktopTool {
    return this.isGiftChosen ? this.placement.tool as ToolName : this.tool;
  }

  private openStatus() {
    this.inspect(null);
    this.sheets.openStatus();
  }

  private openGraph() {
    this.inspect(null);
    this.sheets.openGraph();
  }

  // A button of the palette
  private pressTool(tool: PaletteTool) {
    if (tool === 'gifts') {
      this.sheets.chooseGift();
    } else if (tool !== 'landfill') {
      this.selectTool(tool);
    } else if (this.city.canPlaceGift(tool)) {
      this.placeGift(tool);
    } else {
      // It says what it takes to be given some
      this.sheets.openGifts();
    }
  }

  private selectTool(tool: DesktopTool) {
    this.toolBefore = null;
    this.useTool(tool);
  }

  private useTool(tool: DesktopTool) {
    this.mouse.reset();
    this.stopPlacingGift();
    this.inspect(null);
    this.tool = tool;
    this.palette.select(tool);
    this.updateHover(true);
    this.updatePointer();
  }

  // As long as a key is down
  private holdTool(tool: ToolName) {
    if (this.isGiftChosen) {
      return;
    }
    const before = this.toolBefore || this.tool;
    this.useTool(tool);
    this.toolBefore = before;
  }

  private releaseTool() {
    if (this.toolBefore !== null) {
      this.selectTool(this.toolBefore);
    }
  }

  // The Esc key. Each time it leaves one thing. Returns false if there was nothing to leave
  private leave(): boolean {
    if (this.isOutOfSight) {
      return false;
    }
    const {menu, sheets} = this;
    const {isGiftChosen} = this;
    switch (findWhatToLeave({
      area: !isGiftChosen && this.placement.plan !== null,
      aside: sheets.isAsideOpen,
      gift: isGiftChosen,
      inspection: this.marks.inspected !== null,
      menu: menu.isOpen || this.overview.isListOpen,
      question: isAsking(),
      tool: this.tool !== 'query',
      window: sheets.isOpen,
    }, sheets.isAsideFocused)) {
      case 'question': byId('cancelButton').click(); break;
      case 'menu': menu.close(); this.overview.closeList(); break;
      case 'window': sheets.close(); break;
      case 'gift': this.cancelGift(); break;
      case 'area': this.mouse.reset(); break;
      case 'aside': sheets.closeAside(); break;
      case 'inspection': this.inspect(null); break;
      case 'tool': this.selectTool('query'); break;
      default: return false;
    }
    return true;
  }

  private press(point: Point, isSpecial: boolean) {
    const place = this.findPlace(point);
    this.edge.begin(point, this.camera.viewport);
    this.mover.stop();
    this.isStraight = isSpecial;
    this.updateHover();
    if (place === null) {
      return;
    }

    const now = performance.now();
    if (this.isGiftChosen) {
      this.placement.moveBuilding(place, now);
      this.updateGift();
      return;
    }

    const {marks, tool} = this;
    if (tool === 'query') {
      const old = marks.inspected;
      this.inspect(old !== null && old.x === place.x && old.y === place.y ? null : place);
      return;
    }

    this.inspect(null);
    if (isAreaTool(tool) && isSpecial) {
      this.placement.selectTool(tool);
      this.placement.press(place, now, 'none');
      this.updateArea();
      return;
    }
    this.noteProgress(this.builder.begin(tool, place));
  }

  private drag(point: Point | null, isSpecial: boolean) {
    const place = point === null ? null : this.findPlace(point);
    this.isStraight = isSpecial;
    if (this.isGiftChosen) {
      if (place !== null) {
        this.placement.moveBuilding(place, performance.now());
        this.updateGift();
      }
    } else if (this.placement.start !== null) {
      if (place !== null) {
        this.placement.setEnd(place, performance.now());
        this.updateArea();
      }
    } else if (this.builder.isActive) {
      if (place === null) {
        this.builder.leave();
      } else {
        this.noteProgress(this.builder.moveTo(place, isSpecial));
      }
      this.updateHover();
    }
  }

  // Which way the map has to go for a line, or an area to bulldoze, that is longer than what is in view
  private getEdgeDirection(): Point {
    const {builder, mouse: {isActive, point}, placement} = this;
    const isDrawing = builder.isGoingOn || placement.start !== null && !this.isGiftChosen;
    return isActive && isDrawing && point !== null ? this.edge.getDirection(point, this.camera.viewport) : {x: 0, y: 0};
  }

  private release(isCancelled: boolean) {
    const total = this.builder.end();
    if (total !== null && total.count > 1 && this.hovered !== null) {
      // What all of it cost
      this.marks.celebrate({cells: [{...this.hovered, state: 'build'}], cost: total.cost, tool: total.tool},
                           performance.now());
    }

    if (!this.isGiftChosen && this.placement.start !== null) {
      this.finishArea(isCancelled);
    }
    this.updateHover(true);
  }

  // The mouse has drawn a rectangle with the bulldozer
  private finishArea(isCancelled: boolean) {
    const {placement} = this;
    placement.refresh();
    const {buildCount, verdict} = placement.plan as Plan;
    const built = isCancelled ? null : placement.build();
    placement.selectTool(null);
    if (built !== null) {
      this.noteBuilt();
      this.marks.celebrate(built, performance.now());
      sounds.play(getToolCue(built.tool));
      this.hud.showNotice(strings.desktop.cleared(buildCount, built.cost));
    } else if (!isCancelled) {
      this.refuse(verdict);
    }
    this.updateArea();
  }

  private updateArea() {
    this.labels.updatePlan();
    // The one next to the mouse makes way
    this.updateLabel();
    this.needsRender = true;
  }

  private noteProgress({built, failure}: Progress) {
    const {total} = this.builder;
    if (built.length > 0 && total !== null) {
      this.noteBuilt();
      sounds.play(getToolCue(total.tool));
      if (total.count === 1) {
        this.marks.celebrate({cells: built, cost: total.cost, tool: total.tool}, performance.now());
      }
    }
    if (failure !== null) {
      this.refuse(failure, total !== null && total.count > 0);
    }
    this.updateHover(true);
  }

  private noteBuilt() {
    this.hud.clearNotice();
    this.hasUnsavedChanges = this.needsRender = true;
    this.autoSave.scheduleAfterBuilding();
    this.lastDecision = performance.now();
    this.hud.update();
    this.palette.updateFunds();
  }

  // Says why nothing was built, as in the original game
  private refuse(verdict: Verdict, hasBuiltSome: boolean = false) {
    if (verdict === 'noMoney') {
      this.hud.showNotice(hasBuiltSome ? strings.desktop.outOfMoney : strings.noMoney);
      sounds.play(NO_MONEY_CUE);
      return;
    }
    const text = getReason(verdict);
    if (text !== null) {
      this.hud.showNotice(text);
      sounds.play(CLEAR_FIRST_CUE);
    }
  }

  // The building that the city was given, as it is marked now
  private updateGift() {
    const {isBuildable, plan, tool} = this.placement;
    setVisible(byId('giftBar'), plan !== null);
    this.labels.updatePlan();
    if (plan !== null) {
      const button = byId<HTMLButtonElement>('buildButton');
      setText(button, tool === 'landfill' ? strings.gifts.landfill.build :
        isBuildable ? strings.buildFor(plan.cost) : strings.build);
      button.disabled = !isBuildable;
    }
    this.updateHover(true);
    this.updatePointer();
  }

  private buildGift() {
    this.checkGifts();
    const {plan} = this.placement;
    if (plan === null) {
      return;
    }
    const built = this.placement.build();
    if (built === null) {
      this.hud.showNotice(strings.planChanged);
      this.updateGift();
      return;
    }
    this.city.notePlacedGift(built.tool as GiftToolId);
    this.marks.celebrate(built, performance.now());
    sounds.play(getToolCue(built.tool));
    this.noteBuilt();
    this.palette.updateGifts();
    if (built.tool === 'landfill' && this.city.canPlaceGift('landfill')) {
      // There is enough for more
      this.updateGift();
      this.hud.showNotice(strings.desktop.nextLandfill(this.city.getLandfill().left));
    } else {
      this.stopPlacingGift();
    }
  }

  private cancelGift() {
    sounds.play(CANCEL_CUE);
    this.lastDecision = performance.now();
    this.stopPlacingGift();
  }

  // Shows what is known about a place. Null to stop
  private inspect(place: Place | null) {
    if (place === null && this.marks.inspected === null) {
      return;
    }
    this.marks.inspected = place;
    this.labels.showInspection(place, place === null ? null : this.city.inspect(place.x, place.y));
    if (place !== null) {
      sounds.play(INSPECT_CUE);
    }
    this.updateLabel();
    this.needsRender = true;
  }

  // Looks again at what may have changed with the city
  private refresh(now: number) {
    const {inspected} = this.marks;
    if (!this.isStale || now - this.lastRefresh < REFRESH_INTERVAL) {
      return;
    }
    this.lastRefresh = now;
    this.isStale = false;
    this.palette.updateGifts();
    this.sheets.refreshAsides();
    if (inspected !== null) {
      this.labels.showInspection(inspected, this.city.inspect(inspected.x, inspected.y));
    }
    if (this.placement.refresh()) {
      if (this.isGiftChosen) {
        this.updateGift();
      } else {
        this.updateArea();
      }
    }
    this.updateHover(true);
  }

  private showReportedPlace(notice: Notice) {
    const place = this.notices.locate(notice, this.city.sprites);
    if (place !== null) {
      this.showPlace(place);
    }
  }

  private setSpeed(speed: number) {
    if (speed === 0) {
      this.city.setPaused(true);
    } else {
      this.city.setSpeed(speed);
    }
    sounds.play(getSpeedCue(speed));
    this.hasUnsavedChanges = true;
    this.hud.update();
  }


  // The size of the map

  private findSteps() {
    const {camera} = this;
    this.zoomSteps = findZoomSteps(camera.minTileSize, MAX_TILE_SIZE, window.devicePixelRatio || 1);
    this.setTileSize(this.zoomSteps[findNearestStep(this.zoomSteps, camera.tileSize)], true);
  }

  // If asked to, keeps the place in the middle
  private setTileSize(step: ZoomStep, isCentred: boolean = false) {
    const {camera, zoomSteps} = this;
    const {x, y} = camera.getCentre();
    camera.tileSize = step.tileSize;
    if (isCentred) {
      camera.centreOn(x, y);
    }
    const index = zoomSteps.indexOf(step);
    this.hud.setZoom(strings.desktop.zoomSize(step.size), index < zoomSteps.length - 1, index > 0);
    this.needsRender = true;
  }

  // Keeps the place at the given point where it is
  private zoom(point: Point, by: number) {
    const {camera, zoomSteps} = this;
    const step = zoomSteps[findNearestStep(zoomSteps, camera.tileSize) + by];
    if (step === undefined) {
      return;
    }
    this.mover.stop();
    camera.hold(camera.screenToMap(point.x, point.y), point, step.tileSize);
    this.setTileSize(step);
    this.noteMapMoved();
  }

  private noteMapMoved() {
    this.hasUnsavedChanges = this.needsRender = true;
    this.updateHover();
    const {camera, marks: {inspected}} = this;
    if (inspected !== null && !this.mover.isGliding &&
        !camera.isInView({bottom: inspected.y + 1, left: inspected.x, right: inspected.x + 1, top: inspected.y})) {
      this.inspect(null);
    }
  }


  // What is under the mouse

  private findPlace(point: Point): Place | null {
    const position = this.camera.screenToMap(point.x, point.y);
    const place = {x: Math.floor(position.x), y: Math.floor(position.y)};
    return this.city.map.testBounds(place.x, place.y) ? place : null;
  }

  // Works out what would happen there, if that may have changed
  private updateHover(isForced: boolean = false) {
    const {activeTool: tool, hovered: old} = this;
    const {point} = this.mouse;
    // What is marked already has its own outline
    const isShown = point !== null && !(this.isGiftChosen && this.placement.plan !== null) && !this.mouse.isDraggingMap;
    this.overview.setSeeThrough(this.mouse.isActive ? point : null);
    const found = isShown ? this.findPlace(point as Point) : null;
    const place = found === null || tool === 'query' ? found : this.city.construction.clampPlace(tool, found);
    if (!isForced && (old === null ? place === null : place !== null && old.x === place.x && old.y === place.y)) {
      return;
    }

    this.hovered = place;
    this.preview = place === null || tool === 'query' ? null : this.city.construction.preview(tool, [place]);
    this.updateLabel();
    this.needsRender = true;
  }

  private getCursorMark(): CursorMark | null {
    const {activeTool: tool, builder, hovered, preview} = this;
    // What is being marked has its own outline
    if (hovered === null || this.placement.plan !== null) {
      return null;
    }

    const isPressed = this.mouse.isActive;
    const colour = getToolColour(tool);
    if (preview === null || tool === 'query') {
      return {colour, isPressed, isRefused: false, place: hovered, size: 1};
    }
    if (preview.buildings.length > 0) {
      // The bulldozer takes all of it
      const [{x, y, size}] = preview.buildings;
      return {colour, isPressed, isRefused: preview.verdict === 'noMoney', place: {x, y}, size};
    }
    const size = this.city.construction.getSize(tool);
    return {colour, isPressed, isRefused: !builder.isActive && !['ok', 'nothing'].includes(preview.verdict),
            place: preview.cells.length === 0 ? hovered : preview.cells[0], size};
  }

  // Next to the outline: what it is, what it costs, or why it can't be built
  private updateLabel() {
    const {activeTool: tool, builder: {total}, cursorLabel, hovered, preview} = this;
    const {inspected} = this.marks;
    // The card about the place says enough
    const isInspected = hovered !== null && inspected !== null && inspected.x === hovered.x && inspected.y === hovered.y;
    const isShown = hovered !== null && preview !== null && this.placement.plan === null && !isInspected &&
                    !(preview.verdict === 'nothing' && total === null);
    setVisible(cursorLabel, isShown);
    if (preview === null || !isShown) {
      return;
    }

    const name = getToolName(tool);
    const reason = total !== null ? null : getReason(preview.verdict);
    setText(byId('cursorTitle'), total !== null ? strings.planTitle(name, total.cost) :
      preview.verdict === 'ok' || preview.verdict === 'noMoney' ? strings.planTitle(name, preview.cost) : name);
    setText(byId('cursorNote'), reason || '');
    setVisible(byId('cursorNote'), reason !== null);
    cursorLabel.classList.toggle('isRefused', reason !== null);
    this.labelSize = {height: cursorLabel.offsetHeight, width: cursorLabel.offsetWidth};
  }

  private positionLabel() {
    const mark = this.cursorLabel.hidden ? null : this.getCursorMark();
    if (mark === null) {
      return;
    }
    const {place: {x, y}, size} = mark;
    const {height, width} = this.labelSize;
    const {camera} = this;
    const box = camera.mapToScreen({bottom: y + size, left: x, right: x + size, top: y});
    const isOnLeft = box.right + LABEL_GAP + width > camera.viewport.width;
    const left = isOnLeft ? box.left - LABEL_GAP - width : box.right + LABEL_GAP;
    const top = Math.min(Math.max(box.top, 4), camera.viewport.height - height - 4);
    this.cursorLabel.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
  }

  // The shape of the mouse pointer
  private updatePointer() {
    const mode = this.mouse.isDraggingMap ? 'dragging' : this.keys.isGrabbing ? 'grab' :
      this.activeTool !== 'query' ? 'build' : 'ask';
    this.canvas.setAttribute('data-pointer', mode);
    this.updateHover();
  }
}


const isAsking = () => !byId('confirmation').hidden;

function getReason(verdict: Verdict): string | null {
  switch (verdict) {
    case 'noMoney': return strings.noMoney;
    case 'needsClearing': return strings.needsClearing;
    case 'blocked': return strings.cannotBuild;
    case 'tooLarge': return strings.areaTooLarge(LARGEST_AREA);
    case 'notWater': return strings.gifts.landfill.waterOnly;
    case 'nearChannel': return strings.gifts.landfill.nearChannel;
    default: return null;
  }
}
