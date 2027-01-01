/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { byId, create, createButton, createIcon, setText, setVisible } from './dom';
import { strings } from './strings';

/*
 * The sheet that comes up from the bottom of the screen, with the menu, the budget etc. in it. There is one, whose
 * contents change.
 */

export interface SheetPage {
  // To tell the pages apart, for styling and for the checks in e2e/
  name: string;
  title: string;
  content: HTMLElement[];
  // Stays in view while the contents scroll
  footer?: HTMLElement[];
  // Shows a button that leads there
  onBack?: () => void;
  // The page is no longer shown, because the sheet was closed or shows another page
  onLeave?: () => void;
}

// What shows the pages: the sheet, or a window on the screen for computers (windowFrame.ts)
export interface PageHolder {
  readonly isOpen: boolean;
  open(page: SheetPage): void;
  close(): void;
  dispose(): void;
}

// The sheet may come up just when the player presses the map. What appears under the finger must not react
const GUARD_TIME = 350; // ms
const CLOSE_TIME = 200;       // ms. As in app.css
const DRAG_TO_CLOSE = 70;     // px
const FLICK_SPEED = 0.5;      // px per ms

export class Sheet implements PageHolder {
  private layer = byId('sheetLayer');
  private sheet = byId('sheet');
  private header = byId('sheetHeader');
  private backButton = byId('sheetBack');
  private titleText = byId('sheetTitle');
  private body = byId('sheetBody');
  private footer = byId('sheetFooter');

  private page: SheetPage | null = null;
  private hideTimer = 0;
  private guardTimer = 0;
  private drag: {id: number, startY: number, y: number, time: number, speed: number} | null = null;

  constructor(private onToggled: (isOpen: boolean) => void) {
    this.backButton.appendChild(createIcon('back'));
    this.backButton.addEventListener('click', () => {
      if (this.page !== null && this.page.onBack !== undefined) {
        this.page.onBack();
      }
    });
    byId('sheetClose').appendChild(createIcon('close'));
    byId('sheetClose').addEventListener('click', () => this.close());
    this.layer.addEventListener('click', (e) => {
      if (e.target === this.layer && !this.isGuarded) {
        this.close();
      }
    });

    this.header.addEventListener('pointerdown', this.onDown);
    this.header.addEventListener('pointermove', this.onMove);
    this.header.addEventListener('pointerup', this.onUp);
    this.header.addEventListener('pointercancel', this.onUp);
  }

  get isOpen(): boolean {
    return this.page !== null;
  }

  // The name of the page that is shown
  get current(): string | null {
    return this.page === null ? null : this.page.name;
  }

  open(page: SheetPage) {
    const wasOpen = this.isOpen;
    const last = this.page;
    this.page = page;
    if (last !== null && last.onLeave !== undefined) {
      last.onLeave();
    }

    this.sheet.setAttribute('data-page', page.name);
    setText(this.titleText, page.title);
    setVisible(this.backButton, page.onBack !== undefined);
    fill(this.body, page.content);
    fill(this.footer, page.footer || []);
    setVisible(this.footer, page.footer !== undefined);

    window.clearTimeout(this.hideTimer);
    setVisible(this.layer, true);
    this.body.scrollTop = 0;
    this.sheet.style.transform = '';
    this.layer.classList.remove('isClosing');
    this.guard();

    if (!wasOpen) {
      this.sheet.focus();
      this.onToggled(true);
    }
  }

  close() {
    const {page} = this;
    if (page === null) {
      return;
    }

    this.page = null;
    this.drag = null;
    this.layer.classList.add('isClosing');
    this.hideTimer = window.setTimeout(() => {
      setVisible(this.layer, false);
      this.body.textContent = this.footer.textContent = '';
    }, CLOSE_TIME);

    if (page.onLeave !== undefined) {
      page.onLeave();
    }
    this.onToggled(false);
  }

  dispose() {
    window.clearTimeout(this.hideTimer);
    window.clearTimeout(this.guardTimer);
  }

  private get isGuarded(): boolean {
    return this.sheet.classList.contains('isGuarded');
  }

  private guard() {
    window.clearTimeout(this.guardTimer);
    this.sheet.classList.add('isGuarded');
    this.guardTimer = window.setTimeout(() => this.sheet.classList.remove('isGuarded'), GUARD_TIME);
  }

  // The strip with the title can be pulled down
  private onDown = (e: PointerEvent) => {
    if (this.drag !== null && !e.isPrimary || (e.target as Element).closest('button') !== null) {
      return;
    }
    this.drag = {id: e.pointerId, speed: 0, startY: e.clientY, time: e.timeStamp, y: e.clientY};
    this.header.setPointerCapture(e.pointerId);
    this.sheet.classList.add('isDragged');
  }

  private onMove = (e: PointerEvent) => {
    const {drag} = this;
    if (drag === null || drag.id !== e.pointerId) {
      return;
    }
    const elapsed = e.timeStamp - drag.time;
    if (elapsed > 0) {
      drag.speed = (e.clientY - drag.y) / elapsed;
    }
    drag.y = e.clientY;
    drag.time = e.timeStamp;
    this.sheet.style.transform = `translateY(${Math.max(0, drag.y - drag.startY)}px)`;
  }

  private onUp = (e: PointerEvent) => {
    const {drag} = this;
    if (drag === null || drag.id !== e.pointerId) {
      return;
    }
    this.drag = null;
    this.sheet.classList.remove('isDragged');
    const distance = drag.y - drag.startY;
    const isFlick = drag.speed > FLICK_SPEED && distance > 20 && e.timeStamp - drag.time < 100;
    if (e.type === 'pointerup' && (distance > DRAG_TO_CLOSE || isFlick)) {
      this.close();
    } else {
      this.sheet.style.transform = '';
    }
  }
}


function fill(parent: HTMLElement, children: HTMLElement[]) {
  parent.textContent = '';
  children.forEach((child) => parent.appendChild(child));
}


// What the pages are made of

export const createHeading = (text: string) => create('h3', '', text);
export const createNote = (text: string) => create('p', 'note', text);

// A row that leads to another page
export function createLink(text: string, onPress: () => void): HTMLButtonElement {
  const button = createButton('row', text, onPress);
  button.appendChild(createIcon('forward'));
  return button;
}

// Two or more buttons side by side, of which one is on. Returns the element and a function that says which
export function createChoice<T>(label: string, options: Array<{value: T, texts: string[]}>, onChoose: (value: T) => void) {
  const element = create('div', 'choice');
  element.setAttribute('role', 'radiogroup');
  element.style.setProperty('--count', String(options.length));
  element.setAttribute('aria-label', label);
  const buttons = options.map(({value, texts}) => {
    const button = createButton('', '', () => onChoose(value));
    button.setAttribute('role', 'radio');
    texts.forEach((text) => button.appendChild(create('span', '', text)));
    element.appendChild(button);
    return button;
  });
  const select = (chosen: T) => buttons.forEach((button, i) =>
    button.setAttribute('aria-checked', String(options[i].value === chosen)));
  return {element, select};
}

// Something that is either on or off
export function createSwitch(title: string, note: string, isOn: boolean, onChanged: (isOn: boolean) => void):
    HTMLButtonElement {
  const button = createButton('row switch', '', () => {
    const next = button.getAttribute('aria-checked') !== 'true';
    button.setAttribute('aria-checked', String(next));
    setText(state, next ? strings.on : strings.off);
    onChanged(next);
  });
  button.setAttribute('role', 'switch');
  button.setAttribute('aria-checked', String(isOn));

  const texts = create('span', 'rowTexts');
  texts.appendChild(create('span', 'rowTitle', title));
  texts.appendChild(create('span', 'rowNote', note));
  const state = create('span', 'switchState', isOn ? strings.on : strings.off);
  button.appendChild(texts);
  button.appendChild(state);
  button.appendChild(create('span', 'switchTrack'));
  return button;
}
