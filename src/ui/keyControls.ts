/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { Point } from './camera';
import { ToolName } from './construction';

/*
 * What the keys do on the screen for computers.
 *
 * Keys are told apart by where they are on the keyboard. The letter would be unknown while a Japanese input method is on.
 */

// Set this to false, and neither the arrow keys nor W, A, S and D do anything
export const DO_KEYS_MOVE_MAP = true;

const DIRECTIONS: {[code: string]: Point} = {
  ArrowDown: {x: 0, y: 1}, ArrowLeft: {x: -1, y: 0}, ArrowRight: {x: 1, y: 0}, ArrowUp: {x: 0, y: -1},
  KeyA: {x: -1, y: 0}, KeyD: {x: 1, y: 0}, KeyS: {x: 0, y: 1}, KeyW: {x: 0, y: -1},
};

// In use for as long as the key is down, as in the original game
const TOOLS: {[code: string]: ToolName} = {KeyB: 'bulldozer', KeyP: 'wire', KeyR: 'road', KeyT: 'rail'};

// move: for as long as the key is down. grab: the left button moves the map
export type KeyAction = {type: 'move', direction: Point} | {type: 'hold', tool: ToolName} |
                        {type: 'step', by: number} | {type: 'grab'} | {type: 'leave'} | {type: 'menu'};

export function getKeyAction(code: string, doKeysMoveMap: boolean = DO_KEYS_MOVE_MAP): KeyAction | null {
  if (code in DIRECTIONS) {
    return doKeysMoveMap ? {direction: DIRECTIONS[code], type: 'move'} : null;
  }
  if (code in TOOLS) {
    return {tool: TOOLS[code], type: 'hold'};
  }
  switch (code) {
    case 'KeyX': return {by: 1, type: 'step'};
    case 'KeyZ': return {by: -1, type: 'step'};
    case 'Space': return {type: 'grab'};
    case 'Escape': return {type: 'leave'};
    case 'F10': return {type: 'menu'};
    default: return null;
  }
}

// What the Esc key can put an end to. aside: the window that can stay open. It goes before the rest if it has the focus
export type Leavable = 'question' | 'menu' | 'window' | 'gift' | 'area' | 'aside' | 'inspection' | 'tool';
const LEAVING_ORDER: Leavable[] = ['question', 'menu', 'window', 'gift', 'area', 'aside', 'inspection', 'tool'];

// One thing each time. Null if there is nothing
export function findWhatToLeave(present: {[name in Leavable]: boolean}, isAsideFocused: boolean): Leavable | null {
  const found = LEAVING_ORDER.filter((name) => present[name])[0] || null;
  return isAsideFocused && present.aside && found !== 'question' && found !== 'menu' && found !== 'window' ? 'aside' : found;
}

// Which way to go with these keys down. Diagonally, it is no faster than straight
export function getDirection(codes: string[]): Point {
  let x = 0;
  let y = 0;
  codes.forEach((code) => {
    const action = getKeyAction(code);
    if (action !== null && action.type === 'move') {
      x += action.direction.x;
      y += action.direction.y;
    }
  });
  // Both the arrow and the letter may be down
  x = Math.sign(x);
  y = Math.sign(y);
  const length = x !== 0 && y !== 0 ? Math.SQRT2 : 1;
  return {x: x / length, y: y / length};
}

export interface KeyListener {
  // May the keys be used for the map, or is there something else that they are for?
  isListening(): boolean;
  // Returns false if there was nothing to leave, and the browser may use the key
  onLeave(): boolean;
  onMenu(): void;
  onStepTool(by: number): void;
  onHoldTool(tool: ToolName): void;
  onReleaseTool(): void;
  onGrabChanged(): void;
}

export class KeyControls {
  private down: string[] = [];
  private heldTool: string | null = null;

  constructor(private listener: KeyListener) {
    window.addEventListener('keydown', this.onDown);
    window.addEventListener('keyup', this.onUp);
    window.addEventListener('blur', this.onBlur);
  }

  dispose() {
    window.removeEventListener('keydown', this.onDown);
    window.removeEventListener('keyup', this.onUp);
    window.removeEventListener('blur', this.onBlur);
  }

  get direction(): Point {
    return getDirection(this.down);
  }

  get isGrabbing(): boolean {
    return this.down.indexOf('Space') !== -1;
  }

  // Forgets which keys are down. We may not hear of it when they are let go
  reset() {
    const wasGrabbing = this.isGrabbing;
    this.down = [];
    this.releaseTool();
    if (wasGrabbing) {
      this.listener.onGrabChanged();
    }
  }

  private releaseTool() {
    if (this.heldTool !== null) {
      this.heldTool = null;
      this.listener.onReleaseTool();
    }
  }

  private onDown = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) {
      // The browser's, for example to load the page again. On a Mac, other keys that are down don't report their end then
      if (e.metaKey) {
        this.reset();
      }
      return;
    }

    const action = getKeyAction(e.code);
    if (action === null || e.isComposing || isForText(e.target)) {
      return;
    }
    if (action.type === 'leave') {
      if (!e.repeat && this.listener.onLeave()) {
        e.preventDefault();
      }
      return;
    }
    // Somebody who uses the keyboard to get to a button wants to press it
    if (!this.listener.isListening() || action.type === 'grab' && isButton(e.target)) {
      return;
    }

    e.preventDefault();
    if (action.type === 'menu') {
      this.listener.onMenu();
      return;
    }
    if (e.repeat || this.down.indexOf(e.code) !== -1) {
      return;
    }
    this.down.push(e.code);
    if (action.type === 'hold') {
      this.heldTool = e.code;
      this.listener.onHoldTool(action.tool);
    } else if (action.type === 'step') {
      this.listener.onStepTool(action.by);
    } else if (action.type === 'grab') {
      this.listener.onGrabChanged();
    }
  }

  private onUp = (e: KeyboardEvent) => {
    const index = this.down.indexOf(e.code);
    if (index === -1) {
      return;
    }
    e.preventDefault();
    this.down.splice(index, 1);
    if (this.heldTool === e.code) {
      this.releaseTool();
    } else if (e.code === 'Space') {
      this.listener.onGrabChanged();
    }
  }

  private onBlur = () => this.reset();
}

const isForText = (target: EventTarget | null) => target instanceof HTMLInputElement && target.type === 'text';
const isButton = (target: EventTarget | null) => target instanceof Element && target.closest('button, a') !== null;
