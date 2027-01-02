/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { byId, setText, setVisible } from './dom';
import { strings } from './strings';

/*
 * Asks the player to confirm something that can't be undone. Without that, it just tells them something.
 */

export interface Question {
  title: string;
  text: string;
  // What can't be undone, if anything
  confirm?: string;
  onConfirm?: () => void;
  // Something else that can be done instead
  other?: {text: string, onPress: () => void};
  cancel?: string;
  onCancel?: () => void;
}

// The question appears where the finger just was
const GUARD_TIME = 400; // ms

const nothing = () => undefined;

export function askConfirmation({title, text, confirm, onConfirm = nothing, other, cancel = strings.cancel,
                                 onCancel = nothing}: Question) {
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
  setText(button, confirm || '');
  setVisible(button, confirm !== undefined);
  const otherButton = byId('otherButton');
  setText(otherButton, other === undefined ? '' : other.text);
  setVisible(otherButton, other !== undefined);
  otherButton.onclick = answer(other === undefined ? nothing : other.onPress);
  setText(byId('cancelButton'), cancel);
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
