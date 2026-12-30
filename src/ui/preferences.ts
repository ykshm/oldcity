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

function load(): {hasGrid?: unknown} {
  try {
    return JSON.parse(window.localStorage.getItem(KEY) || '{}') || {};
  } catch (e) {
    return {}; // Not allowed to store anything, or unreadable
  }
}

class Preferences {
  private isGridOn = load().hasGrid !== false;

  // Are the edges of the tiles shown while there is a tool to use on them?
  get hasGrid(): boolean {
    return this.isGridOn;
  }

  set hasGrid(value: boolean) {
    this.isGridOn = value;
    try {
      window.localStorage.setItem(KEY, JSON.stringify({hasGrid: value}));
    } catch (e) {
      // Then it lasts until the page is closed
    }
  }
}

export const preferences = new Preferences();
