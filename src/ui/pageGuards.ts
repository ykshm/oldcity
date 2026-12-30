/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

/*
 * Stops the browser from treating the game as a document: no zooming, scrolling, selecting or long-press menus.
 *
 * Much of this is also declared in app.css and in index.html's viewport. Safari on iOS ignores some of that
 * (user-scalable=no for one), hence the listeners.
 */

export function installPageGuards(mapElement: HTMLElement) {
  const prevent = (e: Event) => {
    if (e.cancelable) {
      e.preventDefault();
    }
  };
  const active = {passive: false};

  // Safari's own pinch events
  ['gesturestart', 'gesturechange', 'gestureend'].forEach((type) => document.addEventListener(type, prevent, active));

  // Double-tap zoom, the long-press magnifier and the emulated mouse events on the map. On iOS this also discourages
  // the swipe from the left edge that goes back a page
  mapElement.addEventListener('touchstart', prevent, active);

  // Scrolling and pull-to-refresh, except inside anything meant to scroll
  document.addEventListener('touchmove', (e: TouchEvent) => {
    const target = e.target;
    const isScrollable = target instanceof Element && target.closest('[data-scrollable]') !== null;
    if (e.touches.length > 1 || !isScrollable) {
      prevent(e);
    }
  }, active);

  document.addEventListener('contextmenu', prevent);
  document.addEventListener('selectstart', prevent);
  document.addEventListener('dblclick', prevent);
  document.addEventListener('dragstart', prevent);

  // Safari can leave the page scrolled after rotating
  const resetScroll = () => window.scrollTo(0, 0);
  window.addEventListener('resize', resetScroll);
  window.addEventListener('orientationchange', resetScroll);
}
