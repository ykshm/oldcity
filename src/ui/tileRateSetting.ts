/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { create, createButton, createIcon, setText } from './dom';
import { preferences, TILE_RATES } from './preferences';
import { createHeading } from './sheet';
import { strings } from './strings';

/*
 * TEMPORARY: lets the owner of the game find out on a real phone how fast the animated tiles should be. The map shows a
 * change at once, also behind the sheet.
 *
 * Once that is decided: remove this file, its use in gameSheets.ts, tileRate in preferences.ts and strings.ts, .tileRate
 * in app.css, and checkTileRate in e2e/sheets.cjs, and the unit tests. Then give tileAnimator.ts the period that was chosen.
 */

export function createTileRateSetting(): HTMLElement[] {
  const {faster, slower, title, value} = strings.settings.tileRate;
  const element = create('div', 'tileRate');
  element.setAttribute('role', 'group');
  element.setAttribute('aria-label', title);
  element.setAttribute('data-setting', 'tileRate');

  const change = (by: number) => () => {
    preferences.tileRate = TILE_RATES[TILE_RATES.indexOf(preferences.tileRate) + by];
    show();
  };
  const minus = createButton('step', '', change(-1));
  minus.appendChild(createIcon('minus'));
  minus.setAttribute('aria-label', slower);
  const plus = createButton('step', '', change(1));
  plus.appendChild(createIcon('plus'));
  plus.setAttribute('aria-label', faster);
  const current = create('span');
  current.setAttribute('aria-live', 'polite');
  const show = () => {
    const index = TILE_RATES.indexOf(preferences.tileRate);
    setText(current, value(preferences.tileRate));
    minus.disabled = index === 0;
    plus.disabled = index === TILE_RATES.length - 1;
  };
  show();

  [current, minus, plus].forEach((part) => element.appendChild(part));
  return [createHeading(title), element];
}
