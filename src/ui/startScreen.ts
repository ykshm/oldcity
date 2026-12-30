/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { SavedCity } from './city';
import { byId, setText, setVisible } from './dom';
import { strings } from './strings';

/*
 * The first screen: carry on with the saved city, or start a new one.
 */

export type StoredCity = SavedCity | 'none' | 'unreadable';

export function showStartScreen(stored: StoredCity, canStore: boolean, onContinue: (saved: SavedCity) => void,
                                onNewCity: () => void) {
  const screen = byId('startScreen');
  const continueButton = byId('continueButton');
  const newCityButton = byId('newCityButton');
  const confirmation = byId('confirmation');

  const leave = (next: () => void) => {
    setVisible(screen, false);
    setVisible(confirmation, false);
    next();
  };

  setVisible(byId('loading'), false);
  setVisible(byId('startButtons'), true);
  setVisible(continueButton, false);

  if (stored === 'unreadable' || !canStore) {
    const message = byId('startMessage');
    setText(message, canStore ? strings.saveUnreadable : strings.cannotStore);
    setVisible(message, true);
  }

  if (stored === 'none') {
    newCityButton.classList.add('primary');
    newCityButton.addEventListener('click', () => leave(onNewCity));
    return;
  }

  if (stored !== 'unreadable') {
    const summary = [strings.date(stored.date.year, stored.date.month), strings.population(stored.population),
                     strings.funds(stored.funds)];
    const parts = byId('continueSummary').children;
    summary.forEach((text, i) => setText(parts[i] as HTMLElement, text));
    setVisible(continueButton, true);
    continueButton.addEventListener('click', () => leave(() => onContinue(stored)));
  }

  // There is room for one city only
  newCityButton.addEventListener('click', () => setVisible(confirmation, true));
  byId('overwriteButton').addEventListener('click', () => leave(onNewCity));
  byId('cancelButton').addEventListener('click', () => setVisible(confirmation, false));
}
