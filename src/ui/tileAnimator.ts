/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { AnimationManager } from '../animationManager';
import { ANIMBIT, BIT_MASK, POWERBIT, ZONEBIT } from '../tileFlags';
import { LASTTINYEXP, LIGHTNINGBOLT, TILE_COUNT, TINYEXP } from '../tileValues';
import { TileUtils } from '../tileUtils';
import { preferences } from './preferences';

/*
 * Decides which picture each map tile currently shows: the frames of animated tiles, and the blinking bolt on zones
 * without power.
 *
 * The rules are those of AnimationManager.getTiles, and the sequences are read from there. The difference is that the
 * last frame is remembered per place on the map rather than per place on the screen, so moving the map doesn't disturb
 * the animations, that looking up a tile doesn't create garbage, and that the frames change less often.
 */

// ms between two frames. Time is only looked at when the screen is refreshed, and the first time after this has passed
// counts. Being a little short, it always takes the same number of refreshes: 12 at 60Hz for five frames a second, where
// exactly 200ms would take 12 or 13, depending on rounding
export const getPeriod = (framesPerSecond: number) => 1000 / framesPerSecond - 5;

// An explosion plays once and then leaves rubble, which shouldn't take long. So it has a speed of its own
export const EXPLOSION_PERIOD = getPeriod(10);
const BLINK_PERIOD = 500;

const NEVER_SHOWN = -1;

interface TileMap {
  width: number;
  height: number;
  getTileValue(x: number, y: number): number;
  setTo(x: number, y: number, tile: unknown): void;
}

export class TileAnimator {
  private next: number[];
  // For each tile value, the frames that belong to its sequence
  private sequences: boolean[][] = [];
  private lastFrames: Int16Array;

  private lastStep = -Infinity;
  private lastExplosionStep = -Infinity;
  private lastBlink = -Infinity;
  private isStepping = false;
  private isExplosionStepping = false;
  private isBlinking = false;

  constructor(private map: TileMap) {
    this.next = (new AnimationManager(map) as any)._data;
    this.lastFrames = new Int16Array(map.width * map.height).fill(NEVER_SHOWN);
  }

  // Call before each repaint. Returns true if the pictures of unchanged tiles may have changed
  advance(now: number, isPaused: boolean): boolean {
    let changed = false;

    if (now - this.lastBlink > BLINK_PERIOD) {
      this.isBlinking = !this.isBlinking;
      this.lastBlink = now;
      changed = true;
    }

    this.isStepping = !isPaused && now - this.lastStep > getPeriod(preferences.tileRate);
    if (this.isStepping) {
      this.lastStep = now;
      changed = true;
    }

    // This also paints what the simulation has changed on the map meanwhile
    this.isExplosionStepping = !isPaused && now - this.lastExplosionStep > EXPLOSION_PERIOD;
    if (this.isExplosionStepping) {
      this.lastExplosionStep = now;
      changed = true;
    }

    return changed;
  }

  // Returns the picture for the tile at the given place. The value includes the tile's flags
  getFrame(rawValue: number, x: number, y: number): number {
    if ((rawValue & (ANIMBIT | ZONEBIT)) === 0) {
      return rawValue & BIT_MASK;
    }

    if (this.isBlinking && (rawValue & ZONEBIT) !== 0 && (rawValue & POWERBIT) === 0) {
      return LIGHTNINGBOLT;
    }

    const value = rawValue & BIT_MASK;
    if ((rawValue & ANIMBIT) === 0) {
      return value;
    }

    const index = y * this.map.width + x;
    const last = this.lastFrames[index];
    const isContinuing = last !== NEVER_SHOWN && this.isInSequence(value, last);

    const isExplosion = value >= TINYEXP && value <= LASTTINYEXP;
    if (!(isExplosion ? this.isExplosionStepping : this.isStepping)) {
      return isContinuing ? last : value;
    }

    let frame: number;
    if (!isContinuing) {
      frame = this.next[value];
    } else if (last === LASTTINYEXP) {
      // The explosion has run its course. The map scan would replace it too, but noticeably later
      this.map.setTo(x, y, TileUtils.randomRubble());
      frame = this.map.getTileValue(x, y);
    } else {
      frame = this.next[last];
    }

    this.lastFrames[index] = frame;
    return frame;
  }

  private isInSequence(value: number, frame: number): boolean {
    let sequence = this.sequences[value];

    if (sequence === undefined) {
      sequence = this.sequences[value] = new Array(TILE_COUNT);
      const seen: number[] = [value];
      let current = this.next[value];
      while (seen.indexOf(current) === -1) {
        sequence[current] = true;
        seen.push(current);
        current = this.next[current];
      }
    }

    return sequence[frame] === true;
  }
}
