/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { create } from './dom';
import { createHeading, SheetPage } from './sheet';
import { strings } from './strings';

/*
 * What the mouse and the keys do on the screen for computers, for the player to read.
 *
 * This is the only list of it. test/uiControls.ts compares it with the keys that keyControls.ts knows, and with the table
 * in docs/ui-desktop.md.
 */

export interface Control {
  input: string;
  effect: string;
  // The keys, as in keyControls.ts
  codes?: string[];
}

const {inputs, effects} = strings.desktop.controls;
type Name = keyof typeof inputs;

const CODES: {[name in Name]?: string[]} = {
  grab: ['Space'],
  hold: ['KeyB', 'KeyR', 'KeyP', 'KeyT'],
  leave: ['Escape'],
  menu: ['F10'],
  move: ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD'],
  step: ['KeyX', 'KeyZ'],
};
const list = (names: Name[]): Control[] =>
  names.map((name) => ({codes: CODES[name], effect: effects[name], input: inputs[name]}));

export const CONTROLS: Array<{title: string, controls: Control[]}> = [
  {controls: list(['press', 'drag', 'special', 'ask', 'dragMap', 'grab', 'wheel']), title: strings.desktop.controls.mouse},
  {controls: list(['move', 'hold', 'step', 'menu', 'leave']), title: strings.desktop.controls.keys},
];

export function makeControlsPage(): SheetPage {
  const content: HTMLElement[] = [];
  CONTROLS.forEach(({controls, title}) => {
    const rows = create('dl', 'controls');
    controls.forEach(({effect, input}) => {
      const row = create('div');
      row.appendChild(create('dt', '', input));
      row.appendChild(create('dd', '', effect));
      rows.appendChild(row);
    });
    content.push(createHeading(title), rows);
  });
  return {content, name: 'controls', title: strings.desktop.controls.title};
}
