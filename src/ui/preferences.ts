/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { Point } from './camera';
import { ALL_SERIES, HistoryRange, Series } from './history';
import { OVERVIEW_KINDS, OverviewKind } from './overviewKinds';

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
  graph?: unknown;
  layout?: unknown;
  overview?: unknown;
  windowPlaces?: unknown;
}

// The map of the whole city, on the screen for computers
export interface OverviewState {
  isOpen: boolean;
  kind: OverviewKind;
}

// The graphs, also there: how far back they go, and the lines that were left out
export interface GraphState {
  hidden: Series[];
  range: HistoryRange;
}

const isObject = (value: unknown): value is {[key: string]: unknown} =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isPoint = (value: unknown): value is Point => isObject(value) &&
  typeof value.x === 'number' && typeof value.y === 'number';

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

  // Can cities earn buildings? Up to 2027-01-02 they couldn't unless asked to. Nothing but the player's own choice was ever
  // stored, so whoever turned them off is still without them. See docs/design/gifts.md
  get hasGifts(): boolean {
    return this.values.hasGifts !== false;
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

  get overview(): OverviewState {
    const stored = isObject(this.values.overview) ? this.values.overview : {};
    const kind = stored.kind as OverviewKind;
    return {isOpen: stored.isOpen !== false, kind: OVERVIEW_KINDS.indexOf(kind) === -1 ? 'all' : kind};
  }

  set overview(value: OverviewState) {
    this.change({overview: value});
  }

  get graph(): GraphState {
    const stored = isObject(this.values.graph) ? this.values.graph : {};
    const {hidden} = stored;
    return {hidden: Array.isArray(hidden) ? ALL_SERIES.filter((series) => hidden.indexOf(series) !== -1) : [],
            range: stored.range === 120 ? 120 : 10};
  }

  set graph(value: GraphState) {
    this.change({graph: value});
  }

  // Where the player has moved a window on the screen for computers. Undefined if nowhere yet
  getWindowPlace(page: string): Point | undefined {
    const places = this.values.windowPlaces;
    const place = isObject(places) ? places[page] : undefined;
    return isPoint(place) ? {x: place.x, y: place.y} : undefined;
  }

  setWindowPlace(page: string, {x, y}: Point) {
    const places = this.values.windowPlaces;
    this.change({windowPlaces: {...(isObject(places) ? places : {}), [page]: {x, y}}});
  }

  // So that it is where it was at first
  forgetWindowPlace(page: string) {
    const places = this.values.windowPlaces;
    const left = {...(isObject(places) ? places : {})};
    delete left[page];
    this.change({windowPlaces: left});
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
