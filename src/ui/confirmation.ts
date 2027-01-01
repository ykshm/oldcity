/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { byId, setText, setVisible } from './dom';

/*
 * Asks the player to confirm something that can't be undone.
 */

export interface Question {
  title: string;
  text: string;
  confirm: string;
  onConfirm: () => void;
  onCancel?: () => void;
}

// The question appears where the finger just was
const GUARD_TIME = 400; // ms

export function askConfirmation({title, text, confirm, onConfirm, onCancel = () => undefined}: Question) {
  const layer = byId('confirmation');
  const askedAt = performance.now();
  const answer = (action: () => void) => () => {
    if (performance.now() - askedAt >= GUARD_TIME) {
      setVisible(layer, false);
      action();
    }
  };

  setText(byId('confirmationTitle'), title);
  setText(byId('confirmationText'), text);
  const button = byId('confirmButton');
  setText(button, confirm);
  // These replace those of the last question
  button.onclick = answer(onConfirm);
  byId('cancelButton').onclick = answer(onCancel);
  layer.onclick = (e) => {
    if (e.target === layer) {
      answer(onCancel)();
    }
  };
  setVisible(layer, true);
}
