/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { GameMap } from '../gameMap';
import { SavedCity } from './city';
import { byId, setText, setVisible } from './dom';
import { paintMapPreview } from './mapPreview';
import { strings } from './strings';

/*
 * The first screen: carry on with the saved city, or start a new one.
 */

export type StoredCity = SavedCity | 'none' | 'unreadable';

export interface StartScreenListener {
  onContinue(saved: SavedCity): void;
  onNewCity(): void;
}

export function hideStartScreen() {
  setVisible(byId('startScreen'), false);
  byId<HTMLCanvasElement>('savedMap').width = 0;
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
}
