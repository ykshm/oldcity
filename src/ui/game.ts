/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { Camera } from './camera';
import { City, SavedCity } from './city';
import { byId, setVisible } from './dom';
import { Gestures } from './gestures';
import { Hud } from './hud';
import { MapView } from './mapView';
import { strings } from './strings';

/*
 * The game screen: ties the city to the map, the fingers and the figures, and keeps it all going.
 */

const SAVE_INTERVAL = 30 * 1000;
const SAVE_RETRY = 1000; // If the map is moving just when it's time to save
const LONGEST_FRAME = 100; // ms. After a longer interruption, movements carry on as if it had lasted this long

export type FrameListener = (duration: number, interval: number) => void;

export class Game {
  readonly camera: Camera;
  onFrame: FrameListener | null = null;

  private gestures: Gestures;
  private view: MapView;
  private hud: Hud;
  private canvas = byId<HTMLCanvasElement>('map');
  private clearArea = byId('clearArea');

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
    // Tapping a place will show what is there
    this.gestures = new Gestures(this.canvas, this.camera, () => undefined);
    this.hud = new Hud(city, tileImage, () => this.togglePause());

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
    };

    this.listen();
    if (saved === null) {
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
    // The fingers' positions refer to the old layout
    this.gestures.reset();
    this.view.resize(viewport.width, viewport.height);
    return true;
  }

  private togglePause() {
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

    if (isMoving) {
      this.hasUnsavedChanges = true;
    }

    if (isMoving || haveSpritesMoved || havePicturesChanged || this.needsRender) {
      this.render();
    }

    if (this.areFiguresStale) {
      this.areFiguresStale = false;
      this.hud.update();
    }

    if (this.onFrame !== null) {
      this.onFrame(performance.now() - now, interval);
    }

    window.requestAnimationFrame(this.frame);
  }

  private render() {
    this.needsRender = false;
    this.view.render(this.city.sprites);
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
