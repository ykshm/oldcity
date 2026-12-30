/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

export function byId<T extends HTMLElement = HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (element === null) {
    throw new Error(`No element with id ${id}`);
  }
  return element as T;
}


// Avoids needless layout work: most updates leave most texts as they were
export function setText(element: HTMLElement, text: string) {
  if (element.textContent !== text) {
    element.textContent = text;
  }
}


export function setVisible(element: HTMLElement, visible: boolean) {
  element.hidden = !visible;
}
