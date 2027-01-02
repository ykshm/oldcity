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
import { City } from './city';
import { Place } from './construction';
import { byId, setVisible } from './dom';
import { getEventCue, getNoticeCues } from './eventSounds';
import { onFontChanged } from './fonts';
import { GameSheets, MakeWindows } from './gameSheets';
import { MapView, Sprite } from './mapView';
import { getGiftSubject, Notice, Notices } from './notices';
import { guardMap } from './pageGuards';
import { Placement } from './placement';
import { preferences } from './preferences';
import { isMotionWelcome, Shake } from './shake';
import { sounds } from './sounds';
import { Cue } from './soundTable';
import { strings } from './strings';

/*
 * What the game screens for phones (game.ts) and for computers (desktopGame.ts) have in common: they keep the picture
 * moving, pass on the news from the city, and save it.
 */

const SAVE_SOON = 400; // After a decision in a sheet. By then the sheet has moved away
const SAVE_WARNING_TIME = 8000;
const GIFT_DELAY = 1000; // ms after the player's last decision before the city is given something
const LONGEST_FRAME = 100; // ms. After a longer interruption, movements carry on as if it had lasted this long

export type FrameListener = (duration: number, interval: number) => void;

export interface Images {
  tiles: HTMLImageElement;
  sprites: HTMLImageElement;
}

// How a screen begins
export interface ScreenStart {
  // Has the city just been founded?
  isNew: boolean;
  // Which part of the map to show. Null for the middle
  view: {centreX: number, centreY: number, tileSize: number} | null;
  // If this screen takes over from another one for the same city
  predecessor?: {notices: Notices, newGifts: PresentId[]};
}

export interface ScreenListener {
  onNewCity(): void;
  // The player wants to get back to the first screen, where the other cities are
  onCities(): void;
  // The city is to go to a file
  onExport(): void;
  // The player chose another kind of screen in the settings
  onLayoutChosen(): void;
}

// Where the announcements appear
export interface ScreenHud {
  update(): void;
  dispose(): void;
  showNotice(text: string, duration?: number): void;
  showAnnouncement(notice: Notice | null): void;
}

export abstract class CityScreen {
  readonly camera: Camera;
  onFrame: FrameListener | null = null;

  readonly notices: Notices;

  protected abstract hud: ScreenHud;
  protected placement: Placement;
  protected view: MapView;
  protected sheets: GameSheets;
  protected canvas = byId<HTMLCanvasElement>('map');

  protected lastDecision = -Infinity;
  // The city has changed since what is marked on the map was worked out
  protected isStale = false;
  protected shake = new Shake(isMotionWelcome);
  protected needsRender = true;
  protected areFiguresStale = false;
  protected hasUnsavedChanges = false;
  protected autoSave = new AutoSave(() => this.isInteracting(), () => {
    if (this.hasUnsavedChanges) {
      this.save();
    }
  });
  protected cleanups: Array<() => void> = [];

  // Given to the city, but the player hasn't been told yet, as there was something else on the screen
  private newGifts: PresentId[] = [];
  private lastFrame = 0;
  private isAwake = false;
  private isCovered = false;
  private hasSaveFailed = false;

  constructor(readonly city: City, images: Images, {predecessor}: ScreenStart, listener: ScreenListener,
              {bottomMargin, makeWindows}: {bottomMargin?: number, makeWindows?: MakeWindows} = {}) {
    setVisible(byId('gameScreen'), true);
    city.hasGifts = preferences.hasGifts;
    guardMap(this.canvas);

    this.camera = new Camera(city.map.width, city.map.height, bottomMargin);
    this.view = new MapView(this.canvas, city.map, this.camera, images.tiles, images.sprites);
    this.placement = new Placement(city.construction);
    if (predecessor !== undefined) {
      this.notices = predecessor.notices;
      this.newGifts = predecessor.newGifts;
    } else {
      this.notices = new Notices((x, y) => city.map.testBounds(x, y));
    }
    this.sheets = new GameSheets(city, this.notices, images.tiles, {
      isSaved: () => this.isSaved,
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
      onCities: listener.onCities,
      onExport: listener.onExport,
      onLayoutChosen: listener.onLayoutChosen,
      onNewCity: listener.onNewCity,
      onPlaceGift: (id) => this.placeGift(id),
      onShowPlace: (place) => this.showPlace(place),
      onToggled: (isOpen) => {
        city.setHeld(isOpen);
        this.resetInput();
        // The next press may still be meant for the sheet
        this.lastDecision = performance.now();
        this.onPageToggled(isOpen);
      },
    }, makeWindows);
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

  // Is the player in the middle of something, so that another screen can't take over?
  get isBusy(): boolean {
    return this.isCovered || this.sheets.isOpen || this.placement.plan !== null || this.isInteracting();
  }

  // Ends this screen for another one to take over. What was being marked is given up
  handOver(): ScreenStart {
    this.sheets.close();
    if (this.hasUnsavedChanges) {
      this.save();
    }
    this.dispose();
    return {isNew: false, predecessor: {newGifts: this.newGifts, notices: this.notices}, view: this.getView()};
  }

  // Before leaving for another city. Returns false if something would be lost
  saveNow(): boolean {
    if (this.hasUnsavedChanges || this.hasSaveFailed) {
      this.save();
    }
    return !this.hasSaveFailed;
  }

  // All there is to save, for a file
  describeCity(): any {
    return this.city.describe(this.getView());
  }

  openSettings() {
    this.sheets.openSettings();
  }

  // Stops for good, without saving: see saveNow. Another city, or the first screen, takes the place of this one. The elements it used must be replaced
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

  // Follows from the size of the screen. Returns true if anything changed
  protected abstract measure(): boolean;
  // Is the map being moved, by the player or by itself?
  protected abstract isInteracting(): boolean;
  // Forgets what the fingers or the mouse were doing
  protected abstract resetInput(): void;
  protected abstract showPlace(place: Place): void;
  protected abstract placeGift(id: GiftToolId): void;
  protected abstract stopPlacingGift(): void;
  // Brings the picture up to date
  protected abstract step(now: number, elapsed: number): void;
  protected abstract render(): void;
  protected abstract onTextsResized(): void;
  // A page was opened or put away, other than one that leaves the game to the player
  protected onPageToggled(_isOpen: boolean) { /* Nothing more to do on a phone */ }

  // Call at the end of the constructor
  protected begin({isNew, view}: ScreenStart) {
    const {camera, city} = this;
    this.measure();
    if (view !== null) {
      camera.tileSize = camera.clampTileSize(view.tileSize);
      camera.centreOn(view.centreX, view.centreY);
    } else {
      camera.centreOn(city.map.width / 2, city.map.height / 2);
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
    if (isNew) {
      city.onAnnouncement({subject: WELCOME});
      this.save();
    } else {
      // The next save notes that it was played last, even if nothing happens in it
      this.hasUnsavedChanges = true;
      if (this.notices.current !== null) {
        this.hud.showAnnouncement(this.notices.current);
      }
    }
    this.wake();
  }

  // Listens to something that outlives this game
  protected listenTo(target: EventTarget, type: string, listener: (e: any) => void) {
    target.addEventListener(type, listener);
    this.cleanups.push(() => target.removeEventListener(type, listener));
  }

  // What to measure again when its size changes
  protected getMeasuredElements(): HTMLElement[] {
    return [this.canvas];
  }

  protected listen() {
    // The size of the canvas follows from Safari's toolbars, the orientation etc. This runs before the browser paints,
    // so repainting here avoids a flash of the cleared canvas
    const onResize = () => {
      if (this.measure()) {
        this.render();
      }
    };

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(onResize);
      this.getMeasuredElements().forEach((element) => observer.observe(element));
      this.cleanups.push(() => observer.disconnect());
    }
    this.listenTo(window, 'resize', onResize);

    this.cleanups.push(onFontChanged(() => {
      this.onTextsResized();
      this.needsRender = true;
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

  // Is the city being saved without trouble?
  protected get isSaved(): boolean {
    return !this.hasSaveFailed;
  }

  protected get isGiftChosen(): boolean {
    const {tool} = this.placement;
    return tool !== null && isGiftTool(tool);
  }

  // Gifts may have been disabled in the meantime
  protected checkGifts() {
    const {tool} = this.placement;
    if (this.isGiftChosen && !this.city.canPlaceGift(tool as GiftToolId)) {
      this.stopPlacingGift();
    }
    if (!this.city.hasGifts) {
      this.newGifts = [];
    }
  }

  // Tells the player about a gift once nothing else is going on
  protected showNewGift(now: number) {
    if (this.newGifts.length === 0 || this.sheets.isOpen || this.placement.plan !== null || this.isInteracting() ||
        now - this.lastDecision < GIFT_DELAY || this.city.isInDisaster || this.notices.isDisasterRecent(now)) {
      return;
    }
    this.sheets.openGift(this.newGifts.shift() as PresentId);
  }

  protected playEvent(message: string, sprite: Sprite | null) {
    const cue = getEventCue(message, sprite, this.camera);
    if (cue !== null) {
      this.playCue(cue);
    }
  }

  // For what happens by itself. A sheet covers the city, and vehicles move on behind it: nobody could tell what that was
  protected playCue(cue: Cue) {
    if (!this.sheets.isOpen) {
      sounds.play(cue);
    }
  }

  protected wake() {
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

  protected sleep() {
    if (!this.isAwake) {
      return;
    }

    this.isAwake = false;
    this.city.setRunning(false);
    this.resetInput();
    this.autoSave.cancel();
    if (this.hasUnsavedChanges) {
      this.save();
    }
  }

  protected save() {
    try {
      if (this.city.save(this.getView()) === 'copied') {
        this.hud.showNotice(strings.cities.copied, SAVE_WARNING_TIME);
      }
      this.hasUnsavedChanges = false;
      this.hasSaveFailed = false;
    } catch (error) {
      if (!this.hasSaveFailed) {
        this.hud.showNotice(strings.saveFailed, SAVE_WARNING_TIME);
      }
      this.hasSaveFailed = true;
    }
  }

  private getView() {
    const centre = this.camera.getCentre();
    return {centreX: centre.x, centreY: centre.y, tileSize: this.camera.tileSize};
  }

  private frame = () => {
    if (!this.isAwake) {
      return;
    }

    const now = performance.now();
    const interval = now - this.lastFrame;
    this.lastFrame = now;
    this.step(now, Math.min(interval, LONGEST_FRAME));

    if (this.onFrame !== null) {
      this.onFrame(performance.now() - now, interval);
    }

    window.requestAnimationFrame(this.frame);
  }
}
