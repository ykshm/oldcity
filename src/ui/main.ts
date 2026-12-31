/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { canStore, City, loadSavedCity, SavedCity } from './city';
import { byId, setText, setVisible } from './dom';
import { applyFont } from './fonts';
import { Game } from './game';
import { showNewCityScreen } from './newCityScreen';
import { installPageGuards } from './pageGuards';
import { installSounds, sounds } from './sounds';
import { hideStartScreen, showStartScreen, StoredCity } from './startScreen';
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
  const stored = findStoredCity();
  let game: Game | null = null;
  // Each city gets a fresh screen, so that nothing remains of the last one: neither listeners nor what was opened
  const emptyScreen = byId('gameScreen').cloneNode(true);

  const play = (city: City, saved: SavedCity | null) => {
    hideStartScreen();
    if (game !== null) {
      game.dispose();
      const old = byId('gameScreen');
      (old.parentNode as Node).replaceChild(emptyScreen.cloneNode(true), old);
    }
    const current = game = new Game(city, tileImage, spriteImage, saved, () => {
      current.setCovered(true);
      chooseCity(city.name, () => current.setCovered(false));
    });
    sounds.load();

    // For the checks in e2e/
    if (/[?&]debug=1(&|$)/.test(window.location.search)) {
      (window as any).oldCity = game;
    }
  };

  const chooseCity = (replaces: string | null, onBack: () => void) => showNewCityScreen({
    onBack, onStart: (map, level, name) => play(City.found(map, level, name), null), replaces, tileImage,
  });

  showStartScreen(stored, canStore, tileImage, {
    onContinue: (saved) => play(City.resume(saved), saved),
    onNewCity: () => chooseCity(stored === 'none' ? null : stored === 'unreadable' ? '' : stored.name, () => undefined),
  });
}


applyFont();
fillInTexts();
installPageGuards();
installSounds();
loadImages(['images/tiles.png', 'images/sprites.png'], start, showLoadingFailure);
