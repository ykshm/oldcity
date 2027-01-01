/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { byId, create, setVisible } from './dom';
import { getMenuStep, MenuState } from './menuKeys';

/*
 * The menus at the top of the screen for computers, which open below their names.
 */

export type MenuItem =
  {type: 'action', name: string, text: string, hint?: string, isDisabled?: boolean, onPress: () => void} |
  // The menu stays open, so that the player sees what happened
  {type: 'switch', name: string, text: string, hint?: string, isOn: boolean, onChanged: (isOn: boolean) => void} |
  // Opens a page of its own
  {type: 'link', name: string, text: string, url: string} |
  {type: 'note', text: string} |
  {type: 'line'};

export interface Menu {
  name: string;
  title: string;
  hint?: string;
  // Asked each time the menu opens
  getItems(): MenuItem[];
}

export class MenuBar {
  private bar = byId('menuBar');
  private cover = byId('menuCover');
  private titles: HTMLButtonElement[];
  private list = create('div', 'menuList');
  private items: HTMLElement[] = [];
  private state: MenuState = {isOpen: false, item: null, menu: 0};
  // Did the mouse go down on a name? It may then be let go on an item
  private isPulled = false;
  // Did the keys open it? They stay with the bar then
  private isByKey = false;

  constructor(private menus: Menu[], private onOpened: () => void) {
    this.list.setAttribute('role', 'menu');
    this.titles = menus.map(({hint, name, title}, i) => {
      const button = create('button', 'menuTitle', title);
      button.type = 'button';
      button.setAttribute('role', 'menuitem');
      button.setAttribute('aria-haspopup', 'menu');
      button.setAttribute('data-menu', name);
      button.title = hint || '';
      button.addEventListener('pointerdown', (e) => {
        if (e.button === 0) {
          const {isOpen, menu} = this.state;
          this.isPulled = true;
          this.isByKey = false;
          this.go({isOpen: !isOpen || menu !== i, item: null, menu: i});
        }
      });
      button.addEventListener('pointerenter', () => {
        if (this.state.isOpen && this.state.menu !== i) {
          this.go({isOpen: true, item: null, menu: i});
        }
      });
      button.addEventListener('click', (e) => {
        // Not by the mouse, which was quicker, but by something that helps with using the page
        if (e.detail === 0) {
          this.go({isOpen: !this.state.isOpen, item: null, menu: i});
        }
      });
      this.bar.appendChild(button);
      return button;
    });
    this.bar.appendChild(this.list);
    this.bar.addEventListener('keydown', this.onKey);
    this.bar.addEventListener('focusin', (e) => {
      const index = this.titles.indexOf(e.target as HTMLButtonElement);
      if (index !== -1 && index !== this.state.menu) {
        this.go({...this.state, item: null, menu: index});
      }
    });
    this.cover.addEventListener('pointerdown', (e) => {
      this.close();
      e.preventDefault();
    });
    window.addEventListener('pointerup', this.onUp);
    window.addEventListener('blur', this.onBlur);
    this.show();
  }

  get isOpen(): boolean {
    return this.state.isOpen;
  }

  // For the key that leads here
  enter() {
    this.isByKey = true;
    this.go({isOpen: true, item: null, menu: 0});
  }

  // And gives the keys back to the map
  close() {
    this.state = {...this.state, isOpen: false, item: null};
    this.show();
    if (this.bar.contains(document.activeElement)) {
      (document.activeElement as HTMLElement).blur();
    }
  }

  dispose() {
    window.removeEventListener('pointerup', this.onUp);
    window.removeEventListener('blur', this.onBlur);
  }

  private go(state: MenuState) {
    const old = this.state;
    this.state = state;
    if (state.isOpen && (!old.isOpen || old.menu !== state.menu)) {
      this.fill();
    }
    this.show();
    if (state.isOpen && !old.isOpen) {
      this.onOpened();
    }
    (state.item === null ? this.titles[state.menu] : this.items[state.item]).focus();
  }

  private show() {
    const {isOpen, menu} = this.state;
    this.titles.forEach((title, i) => {
      title.tabIndex = i === menu ? 0 : -1;
      title.setAttribute('aria-expanded', String(isOpen && i === menu));
    });
    setVisible(this.cover, isOpen);
    setVisible(this.list, isOpen);
    if (isOpen) {
      this.list.style.left = this.titles[menu].offsetLeft + 'px';
    } else {
      this.list.textContent = '';
      this.items = [];
    }
  }

  private fill() {
    const {menu} = this.state;
    this.list.setAttribute('aria-label', this.menus[menu].title);
    this.list.textContent = '';
    this.items = [];
    this.menus[menu].getItems().forEach((item) => {
      if (item.type === 'line') {
        this.list.appendChild(create('div', 'menuLine')).setAttribute('role', 'separator');
      } else if (item.type === 'note') {
        this.list.appendChild(create('p', 'menuNote', item.text));
      } else {
        const index = this.items.length;
        const element = this.makeItem(item);
        element.tabIndex = -1;
        element.setAttribute('data-item', item.name);
        // Not when it is entered: a mouse that rests where the list opens must not take over from the keys
        element.addEventListener('pointermove', () => {
          if (this.state.item !== index && isUsable(element)) {
            this.state = {...this.state, item: index};
            element.focus();
          }
        });
        this.items.push(element);
        this.list.appendChild(element);
      }
    });
  }

  private makeItem(item: Exclude<MenuItem, {type: 'line'} | {type: 'note'}>): HTMLElement {
    if (item.type === 'link') {
      const link = create('a', 'menuItem', item.text);
      link.href = item.url;
      link.target = '_blank';
      link.rel = 'noopener';
      link.setAttribute('role', 'menuitem');
      link.addEventListener('click', () => this.close());
      return link;
    }

    const button = create('button', 'menuItem', item.text);
    button.type = 'button';
    button.title = item.hint || '';
    if (item.type === 'action') {
      button.setAttribute('role', 'menuitem');
      // Not the property: one that is off can still say why
      button.setAttribute('aria-disabled', String(item.isDisabled === true));
      button.addEventListener('click', () => {
        if (item.isDisabled !== true) {
          this.close();
          item.onPress();
        }
      });
    } else {
      let {isOn} = item;
      const show = () => button.setAttribute('aria-checked', String(isOn));
      button.setAttribute('role', 'menuitemcheckbox');
      show();
      button.addEventListener('click', () => {
        isOn = !isOn;
        show();
        item.onChanged(isOn);
      });
    }
    return button;
  }

  private onKey = (e: KeyboardEvent) => {
    // None of them are for the map
    e.stopPropagation();
    if (e.ctrlKey || e.metaKey || e.altKey) {
      return;
    }
    if (e.key === 'Tab') {
      // Goes on to whatever is next
      this.state = {...this.state, isOpen: false, item: null};
      this.show();
      return;
    }

    // Down opens the menu, so its items have to be known before that
    if (!this.state.isOpen) {
      this.isByKey = true;
      this.fill();
    }
    const step = getMenuStep(e.key, this.state, this.titles.length, this.items.map(isUsable));
    if (step === null) {
      if (!this.state.isOpen) {
        this.show();
      }
      return;
    }
    e.preventDefault();
    if (step.type === 'leave' || e.key === 'Escape' && !this.isByKey) {
      this.close();
    } else if (step.type === 'go') {
      this.go(step.state);
    } else {
      this.items[this.state.item as number].click();
    }
  }

  private onUp = (e: PointerEvent) => {
    const item = e.target instanceof Element ? e.target.closest('.menuItem') : null;
    if (this.isPulled && item !== null) {
      (item as HTMLElement).click();
    }
    this.isPulled = false;
  }

  private onBlur = () => {
    this.isPulled = false;
    if (this.isOpen) {
      this.close();
    }
  }
}

const isUsable = (element: HTMLElement) => element.getAttribute('aria-disabled') !== 'true';
