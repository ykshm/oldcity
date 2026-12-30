/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { byId, create, setText } from './dom';
import { strings } from './strings';

/*
 * A line about the size of the screen. Phones differ in what they report, and a screenshot with this in it tells what
 * went wrong. Nothing in it identifies the player or the phone.
 */

export interface ScreenInfo {
  width: number;
  height: number;
  visibleHeight: number;
  screenHeight: number;
  insets: {top: number, right: number, bottom: number, left: number};
  isFullScreen: boolean;
  pixelRatio: number;
  build: string;
}

const round = (value: number) => Math.round(value * 10) / 10;

function readInsets() {
  const probe = create('div');
  probe.style.cssText = 'position: absolute; visibility: hidden; ' +
                        'padding: var(--safe-top) var(--safe-right) var(--safe-bottom) var(--safe-left)';
  byId('app').appendChild(probe);
  const {paddingTop, paddingRight, paddingBottom, paddingLeft} = window.getComputedStyle(probe);
  const [top, right, bottom, left] = [paddingTop, paddingRight, paddingBottom, paddingLeft]
    .map((length) => round(parseFloat(length)));
  probe.remove();
  return {top, right, bottom, left};
}

function readScreen(): ScreenInfo {
  const viewport = window.visualViewport;
  const build = document.querySelector('meta[name="build"]');
  return {
    build: build === null ? '' : build.getAttribute('content') || '',
    height: window.innerHeight,
    insets: readInsets(),
    isFullScreen: window.matchMedia('(display-mode: standalone)').matches || (window.navigator as any).standalone === true,
    pixelRatio: round(window.devicePixelRatio),
    screenHeight: window.screen.height,
    visibleHeight: viewport ? round(viewport.height) : window.innerHeight,
    width: window.innerWidth,
  };
}

// Stays up to date until disposed of
export function createScreenInfo(): {element: HTMLElement, dispose: () => void} {
  const element = create('p');
  element.id = 'screenInfo';
  const update = () => setText(element, strings.screenInfo(readScreen()));
  update();
  window.addEventListener('resize', update);
  return {element, dispose: () => window.removeEventListener('resize', update)};
}
