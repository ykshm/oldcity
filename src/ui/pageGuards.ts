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

const active = {passive: false};

const prevent = (e: Event) => {
  if (e.cancelable) {
    e.preventDefault();
  }
};

// Text fields need the browser's own menus and selection
const preventOutsideInput = (e: Event) => {
  if (!(e.target instanceof HTMLInputElement)) {
    prevent(e);
  }
};

// Double-tap zoom, the long-press magnifier and the emulated mouse events on the map. On iOS this also discourages
// the swipe from the left edge that goes back a page
export function guardMap(mapElement: HTMLElement) {
  mapElement.addEventListener('touchstart', prevent, active);
}


export function installPageGuards() {

  // Safari's own pinch events
  ['gesturestart', 'gesturechange', 'gestureend'].forEach((type) => document.addEventListener(type, prevent, active));

  // The same on a trackpad in other browsers, and turning the wheel with the Ctrl key. The map does its own zooming
  document.addEventListener('wheel', (e: WheelEvent) => {
    if (e.ctrlKey) {
      prevent(e);
    }
  }, active);

  // Scrolling and pull-to-refresh, except inside anything that has more to show than fits. Otherwise Safari would
  // scroll the page instead
  document.addEventListener('touchmove', (e: TouchEvent) => {
    const target = e.target;
    const scroller = target instanceof Element ? target.closest('[data-scrollable]') : null;
    if (e.touches.length > 1 || scroller === null || scroller.scrollHeight <= scroller.clientHeight) {
      prevent(e);
    }
  }, active);

  document.addEventListener('contextmenu', preventOutsideInput);
  document.addEventListener('selectstart', preventOutsideInput);
  document.addEventListener('dblclick', preventOutsideInput);
  document.addEventListener('dragstart', prevent);

  // Safari can leave the page scrolled after rotating
  const resetScroll = () => window.scrollTo(0, 0);
  window.addEventListener('resize', resetScroll);
  window.addEventListener('orientationchange', resetScroll);
}
