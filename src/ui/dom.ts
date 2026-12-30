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


export function create<K extends keyof HTMLElementTagNameMap>(tag: K, className: string = '', text: string = ''):
    HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
}


export function createButton(className: string, text: string, onPress: () => void): HTMLButtonElement {
  const button = create('button', className, text);
  button.type = 'button';
  button.addEventListener('click', onPress);
  return button;
}


const ICONS = {
  back: 'M15 4l-8 8 8 8',
  close: 'M5 5l14 14M19 5L5 19',
  forward: 'M9 5l7 7-7 7',
  minus: 'M5 12h14',
  plus: 'M5 12h14M12 5v14',
};

export function createIcon(name: keyof typeof ICONS): SVGSVGElement {
  const namespace = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(namespace, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(namespace, 'path');
  path.setAttribute('d', ICONS[name]);
  svg.appendChild(path);
  return svg;
}
