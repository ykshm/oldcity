/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { canStore, City, loadSavedCity } from './city';
import { byId, setText, setVisible } from './dom';
import { CityScreen, Images, ScreenStart } from './cityScreen';
import { DesktopGame } from './desktopGame';
import { applyFont } from './fonts';
import { Game } from './game';
import { getWantedLayout, Layout, showLayout, watchLayout } from './layout';
import { showNewCityScreen } from './newCityScreen';
import { installPageGuards } from './pageGuards';
import { installSounds, sounds } from './sounds';
import { hideStartScreen, refreshStartScreen, showStartScreen, StoredCity } from './startScreen';
import { strings } from './strings';

/*
 * Loads the images, then shows the start screen.
 */

// Fills in the texts that index.html refers to by name, for example data-text="tools.view"
function fillInTexts(parent: ParentNode) {
  const lookUp = (path: string) => path.split('.').reduce((from: any, key) => from[key], strings) as string;

  [].forEach.call(parent.querySelectorAll('[data-text]'), (element: HTMLElement) => {
    element.textContent = lookUp(element.getAttribute('data-text') as string);
  });
  [].forEach.call(parent.querySelectorAll('[data-label]'), (element: HTMLElement) => {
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


// The parts of the page for the two kinds of screen, as they are before anything has happened
function takeScreens(): {[layout in Layout]: Node} {
  const mobile = byId('gameScreen');
  const desktop = byId<HTMLTemplateElement>('desktopScreen').content.querySelector('main') as HTMLElement;
  return {desktop: desktop.cloneNode(true), mobile: mobile.cloneNode(true)};
}


function start([tileImage, spriteImage]: HTMLImageElement[]) {
  const stored = findStoredCity();
  const images: Images = {sprites: spriteImage, tiles: tileImage};
  const emptyScreens = takeScreens();
  let game: CityScreen | null = null;
  let layout = firstLayout;

  // Each city gets a fresh screen, so that nothing remains of the last one: neither listeners nor what was opened. The same
  // goes for a change from one kind of screen to the other
  const show = (city: City, begin: ScreenStart) => {
    layout = getWantedLayout(layout);
    showLayout(layout);
    const old = byId('gameScreen');
    (old.parentNode as Node).replaceChild(emptyScreens[layout].cloneNode(true), old);

    const current: CityScreen = game = new (layout === 'desktop' ? DesktopGame : Game)(city, images, begin, {
      // Not before the button that was pressed is done
      onLayoutChosen: () => { window.setTimeout(() => changeLayout(true), 0); },
      onNewCity: () => {
        current.setCovered(true);
        chooseCity(city.name, () => current.setCovered(false));
      },
    });

    // For the checks in e2e/
    if (/[?&]debug=1(&|$)/.test(window.location.search)) {
      (window as any).oldCity = game;
    }
  };

  const play = (city: City, begin: ScreenStart) => {
    hideStartScreen();
    if (game !== null) {
      game.dispose();
    }
    show(city, begin);
    sounds.load();
  };

  // Goes on with the same city on another kind of screen, if that is what it takes now. Returns false if it has to wait
  const changeLayout = (isChosen: boolean): boolean => {
    if (getWantedLayout(layout) === layout) {
      return true;
    }
    if (game === null) {
      // The first screens only change their looks
      layout = getWantedLayout(layout);
      showLayout(layout);
      refreshStartScreen();
      return true;
    }
    if (!isChosen && game.isBusy) {
      return false;
    }
    const {city} = game;
    show(city, game.handOver());
    if (isChosen) {
      // Where the player can change it back
      (game as CityScreen).openSettings();
    }
    return true;
  };
  watchLayout(() => changeLayout(false));
  changeLayout(false);

  const chooseCity = (replaces: string | null, onBack: () => void) => showNewCityScreen({
    onBack, onStart: (map, level, name) => play(City.found(map, level, name), {isNew: true, view: null}), replaces, tileImage,
  });

  showStartScreen(stored, canStore, tileImage, {
    onContinue: (saved) => play(City.resume(saved), {isNew: false, view: saved.screen}),
    onNewCity: () => chooseCity(stored === 'none' ? null : stored === 'unreadable' ? '' : stored.name, () => undefined),
  });
}


applyFont();
const firstLayout = getWantedLayout(null);
showLayout(firstLayout);
fillInTexts(document);
fillInTexts(byId<HTMLTemplateElement>('desktopScreen').content);
installPageGuards();
installSounds();
loadImages(['images/tiles.png', 'images/sprites.png'], start, showLoadingFailure);
