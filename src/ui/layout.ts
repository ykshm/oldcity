/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { LayoutSetting, preferences } from './preferences';

/*
 * Chooses between the screen for phones and the one for computers. docs/ui-desktop.md has a table of what this means for
 * which device.
 */

export type Layout = 'mobile' | 'desktop';

export interface ScreenTraits {
  width: number;
  height: number;
  // Is a mouse, a trackpad or the like the main way to point at things? It isn't on phones and tablets
  hasMouse: boolean;
}

// The smallest window that the screen for computers fits in. As in desktop.css
export const MIN_WIDTH = 960;
export const MIN_HEIGHT = 540;
// To get there from the other one, it takes a little more. Otherwise the screen would flip back and forth while somebody
// drags the edge of the window about there
const HYSTERESIS = 40;

export function hasRoomForDesktop({width, height}: ScreenTraits, extra: number = 0): boolean {
  return width >= MIN_WIDTH + extra && height >= MIN_HEIGHT + extra;
}

// The current one is null at first
export function chooseLayout(setting: LayoutSetting, traits: ScreenTraits, current: Layout | null): Layout {
  if (setting !== 'auto') {
    return setting;
  }
  return traits.hasMouse && hasRoomForDesktop(traits, current === 'mobile' ? HYSTERESIS : 0) ? 'desktop' : 'mobile';
}

const MOUSE_QUERIES = ['(pointer: fine)', '(hover: hover)'];

export function readTraits(): ScreenTraits {
  return {
    hasMouse: typeof window.matchMedia === 'function' &&
              MOUSE_QUERIES.every((query) => window.matchMedia(query).matches),
    height: window.innerHeight,
    width: window.innerWidth,
  };
}

const SETTLE_TIME = 300; // ms without a change before the layout follows

// Calls the listener when the window has changed, and then again and again for as long as it returns false
export function watchLayout(reconsider: () => boolean) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const look = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (!reconsider()) {
        look();
      }
    }, SETTLE_TIME);
  };

  window.addEventListener('resize', look);
  // A mouse or a keyboard was attached or taken away
  MOUSE_QUERIES.forEach((text) => {
    const query = typeof window.matchMedia === 'function' ? window.matchMedia(text) : null;
    if (query !== null && typeof query.addEventListener === 'function') {
      query.addEventListener('change', look);
    }
  });
}

export const getWantedLayout = (current: Layout | null) => chooseLayout(preferences.layout, readTraits(), current);

// Which one the page shows, for the stylesheets
export const showLayout = (layout: Layout) => document.documentElement.setAttribute('data-layout', layout);
export const isDesktop = () => document.documentElement.getAttribute('data-layout') === 'desktop';
