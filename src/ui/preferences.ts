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
// Which of the screens to use. See layout.ts
export type LayoutSetting = 'auto' | 'mobile' | 'desktop';

interface Values {
  hasGrid?: unknown;
  hasGifts?: unknown;
  hasSounds?: unknown;
  font?: unknown;
  layout?: unknown;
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

  get hasSounds(): boolean {
    return this.values.hasSounds !== false;
  }

  set hasSounds(value: boolean) {
    this.change({hasSounds: value});
  }

  // index.html looks at this too
  get font(): FontName {
    return this.values.font === 'smooth' ? 'smooth' : 'pixel';
  }

  set font(value: FontName) {
    this.change({font: value});
  }

  get layout(): LayoutSetting {
    const {layout} = this.values;
    return layout === 'mobile' || layout === 'desktop' ? layout : 'auto';
  }

  set layout(value: LayoutSetting) {
    this.change({layout: value});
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
