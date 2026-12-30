/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { canStore, City, loadSavedCity, SavedCity } from './city';
import { byId, setText, setVisible } from './dom';
import { Game } from './game';
import { installPageGuards } from './pageGuards';
import { showStartScreen, StoredCity } from './startScreen';
import { strings } from './strings';

/*
 * Loads the images, then shows the start screen.
 */

// Fills in the texts that index.html refers to by name, for example data-text="tools.view"
function fillInTexts() {
  const lookUp = (path: string) => path.split('.').reduce((from: any, key) => from[key], strings) as string;

  [].forEach.call(document.querySelectorAll('[data-text]'), (element: HTMLElement) => {
    element.textContent = lookUp(element.getAttribute('data-text') as string);
  });
  [].forEach.call(document.querySelectorAll('[data-label]'), (element: HTMLElement) => {
    element.setAttribute('aria-label', lookUp(element.getAttribute('data-label') as string));
  });
}


function loadImages(urls: string[], onLoaded: (images: HTMLImageElement[]) => void, onFailed: () => void) {
  let remaining = urls.length;

  const images = urls.map((url) => {
    const image = new Image();
    image.onload = () => {
      remaining--;
      if (remaining === 0) {
        onLoaded(images);
      }
    };
    image.onerror = onFailed;
    image.src = url;
    return image;
  });
}


function findStoredCity(): StoredCity {
  try {
    return loadSavedCity() || 'none';
  } catch (error) {
    console.warn('Unreadable saved game', error);
    return 'unreadable';
  }
}


function showLoadingFailure() {
  setText(byId('loading'), strings.loadingFailed);
  const button = byId('retryButton');
  setVisible(button, true);
  button.addEventListener('click', () => window.location.reload());
}


function start([tileImage, spriteImage]: HTMLImageElement[]) {
  const play = (city: City, saved: SavedCity | null) => {
    const game = new Game(city, tileImage, spriteImage, saved);

    // For the checks in e2e/
    if (/[?&]debug=1(&|$)/.test(window.location.search)) {
      (window as any).oldCity = game;
    }
  };

  showStartScreen(findStoredCity(), canStore, (saved) => play(City.resume(saved), saved),
                  () => play(City.generate(strings.defaultCityName), null));
}


fillInTexts();
installPageGuards(byId('map'));
loadImages(['images/tiles.png', 'images/sprites.png'], start, showLoadingFailure);
