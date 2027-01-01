/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

/*
 * What the keys do in the menus at the top of the screen for computers: the same as in those of other programs.
 */

export interface MenuState {
  // Which of the menus, and which of its items. Null: the name of the menu itself
  menu: number;
  item: number | null;
  isOpen: boolean;
}

export type MenuStep = {type: 'go', state: MenuState} | {type: 'press'} | {type: 'leave'};

// The next item that can be used, or the one before
export function findItem(from: number | null, step: number, isUsable: boolean[]): number | null {
  const {length} = isUsable;
  let index = from === null ? (step > 0 ? -1 : length) : from;
  for (let i = 0; i < length; i++) {
    index = (index + step + length) % length;
    if (isUsable[index]) {
      return index;
    }
  }
  return null;
}

// isUsable: for each item of the current menu. Returns null if the key means nothing here
export function getMenuStep(key: string, state: MenuState, menuCount: number, isUsable: boolean[]): MenuStep | null {
  const {isOpen, item, menu} = state;
  const go = (changes: Partial<MenuState>): MenuStep => ({state: {...state, ...changes}, type: 'go'});
  const turn = (step: number) => go({item: null, menu: (menu + step + menuCount) % menuCount});

  switch (key) {
    case 'ArrowRight': return turn(1);
    case 'ArrowLeft': return turn(-1);
    case 'ArrowDown': return go({isOpen: true, item: findItem(isOpen ? item : null, 1, isUsable)});
    case 'ArrowUp': return go({isOpen: true, item: findItem(isOpen ? item : null, -1, isUsable)});
    case 'Home': return isOpen ? go({item: findItem(null, 1, isUsable)}) : go({menu: 0});
    case 'End': return isOpen ? go({item: findItem(null, -1, isUsable)}) : go({menu: menuCount - 1});
    case 'Enter':
    case ' ':
      return isOpen && item !== null ? {type: 'press'} :
        go(isOpen ? {isOpen: false} : {isOpen: true, item: findItem(null, 1, isUsable)});
    // First the menu, then the bar
    case 'Escape': return isOpen ? go({isOpen: false, item: null}) : {type: 'leave'};
    case 'F10': return {type: 'leave'};
    default: return null;
  }
}
