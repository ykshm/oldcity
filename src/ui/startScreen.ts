/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { GameMap } from '../gameMap';
import { MapGenerator } from '../mapGenerator';
import { SavedCity } from './city';
import { byId, setText, setVisible } from './dom';
import { paintMapPreview } from './mapPreview';
import { StartBackdrop } from './startBackdrop';
import { strings } from './strings';

/*
 * The first screen: carry on with the saved city, or start a new one. On a computer, the stylesheet makes a window of it,
 * with a map behind it.
 */

export type StoredCity = SavedCity | 'none' | 'unreadable';

export interface StartScreenListener {
  onContinue(saved: SavedCity): void;
  onNewCity(): void;
}

let backdrop: StartBackdrop | null = null;

export function hideStartScreen() {
  if (backdrop !== null) {
    backdrop.dispose();
    backdrop = null;
  }
  setVisible(byId('startScreen'), false);
  byId<HTMLCanvasElement>('savedMap').width = 0;
}


// The other kind of screen has taken over
export function refreshStartScreen() {
  if (backdrop !== null) {
    backdrop.paint();
  }
}


export function showStartScreen(stored: StoredCity, canStore: boolean, tileImage: HTMLImageElement,
                                {onContinue, onNewCity}: StartScreenListener) {
  const continueButton = byId('continueButton');
  const newCityButton = byId('newCityButton');

  setVisible(byId('loading'), false);
  setVisible(byId('startButtons'), true);
  setVisible(continueButton, false);

  if (stored === 'unreadable' || !canStore) {
    const message = byId('startMessage');
    setText(message, canStore ? strings.saveUnreadable : strings.cannotStore);
    setVisible(message, true);
  }

  newCityButton.addEventListener('click', onNewCity);

  if (stored === 'none' || stored === 'unreadable') {
    newCityButton.classList.toggle('primary', stored === 'none');
    backdrop = new StartBackdrop(() => MapGenerator(), null, tileImage);
    return;
  }

  const summary = [stored.name, strings.date(stored.date.year, stored.date.month),
                   strings.population(stored.population), strings.funds(stored.funds)];
  const parts = byId('continueSummary').children;
  summary.forEach((text, i) => setText(parts[i] as HTMLElement, text));
  setVisible(continueButton, true);
  continueButton.addEventListener('click', () => onContinue(stored));

  const map = new GameMap(stored.data.width, stored.data.height);
  (map as any).load(stored.data);
  const canvas = byId<HTMLCanvasElement>('savedMap');
  paintMapPreview(canvas, map, tileImage);
  setVisible(canvas, true);

  const {screen} = stored;
  backdrop = new StartBackdrop(() => map, screen === null ? null : {x: screen.centreX, y: screen.centreY}, tileImage);
}
