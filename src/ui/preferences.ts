/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

/*
 * What the player prefers whichever city it is. Kept apart from the city, so that a new one doesn't change it.
 */

const KEY = 'oldcityPreferences';

export type FontName = 'pixel' | 'smooth';

// For trying out how fast the animated tiles should be, in frames a second. Temporary, see tileRateSetting.ts
export const TILE_RATES = [2, 3, 4, 5, 6, 8, 10];
const DEFAULT_TILE_RATE = 5;

interface Values {
  hasGrid?: unknown;
  hasGifts?: unknown;
  font?: unknown;
  tileRate?: unknown;
}

function load(): Values {
  try {
    const values = JSON.parse(window.localStorage.getItem(KEY) || '{}');
    return typeof values === 'object' && values !== null ? values : {};
  } catch (e) {
    return {}; // Not allowed to store anything, or unreadable
  }
}

export class Preferences {
  private values = load();

  // Are the edges of the tiles shown while there is a tool to use on them?
  get hasGrid(): boolean {
    return this.values.hasGrid !== false;
  }

  set hasGrid(value: boolean) {
    this.change({hasGrid: value});
  }

  // Can cities earn buildings? Off until it has been tried out, see docs/gifts-implementation.md
  get hasGifts(): boolean {
    return this.values.hasGifts === true;
  }

  set hasGifts(value: boolean) {
    this.change({hasGifts: value});
  }

  // index.html looks at this too
  get font(): FontName {
    return this.values.font === 'smooth' ? 'smooth' : 'pixel';
  }

  set font(value: FontName) {
    this.change({font: value});
  }

  get tileRate(): number {
    const {tileRate} = this.values;
    return typeof tileRate === 'number' && TILE_RATES.indexOf(tileRate) !== -1 ? tileRate : DEFAULT_TILE_RATE;
  }

  set tileRate(value: number) {
    this.change({tileRate: value});
  }

  private change(changed: Values) {
    this.values = {...this.values, ...changed};
    try {
      // What another tab, or a later version of the game, has stored must not get lost
      window.localStorage.setItem(KEY, JSON.stringify({...load(), ...changed}));
    } catch (e) {
      // Then it lasts until the page is closed
    }
  }
}

export const preferences = new Preferences();
