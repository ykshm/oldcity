/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { create, createButton, createIcon } from './dom';
import { strings } from './strings';

/*
 * A slider for whole numbers from 0 up, with buttons that change the number by one.
 *
 * The knob can be taken hold of without hitting it exactly: it moves along with the finger, from where it was. Pressing
 * the line elsewhere brings the knob there. A finger that moves up or down scrolls the sheet, and leaves the number as
 * it was.
 */

const GRAB_DISTANCE = 32; // px from the middle of the knob
const DRAG_DISTANCE = 5;  // px to the side before the knob moves

export class Slider {
  readonly element = create('div', 'slider');

  private line = create('div', 'sliderLine');
  private minus: HTMLButtonElement;
  private plus: HTMLButtonElement;
  private finger: {id: number, startX: number, startY: number, origin: number, isMoving: boolean} | null = null;

  constructor(label: string, private max: number, private unit: string, private current: number,
              private onChanged: (value: number) => void) {
    this.minus = createButton('step', '', () => this.change(this.current - 1));
    this.minus.appendChild(createIcon('minus'));
    this.minus.setAttribute('aria-label', strings.decrease(label));
    this.plus = createButton('step', '', () => this.change(this.current + 1));
    this.plus.appendChild(createIcon('plus'));
    this.plus.setAttribute('aria-label', strings.increase(label));

    const {line} = this;
    line.setAttribute('role', 'slider');
    line.setAttribute('aria-label', label);
    line.setAttribute('aria-valuemin', '0');
    line.setAttribute('aria-valuemax', String(max));
    line.appendChild(create('div', 'sliderTrack'));
    line.appendChild(create('div', 'sliderKnob'));
    line.addEventListener('pointerdown', this.onDown);
    line.addEventListener('pointermove', this.onMove);
    line.addEventListener('pointerup', this.onUp);
    line.addEventListener('pointercancel', () => { this.finger = null; });

    [this.minus, line, this.plus].forEach((part) => this.element.appendChild(part));
    this.show();
  }

  get value(): number {
    return this.current;
  }

  set value(value: number) {
    this.current = value;
    this.show();
  }

  private change(value: number) {
    const next = Math.min(Math.max(Math.round(value), 0), this.max);
    if (next !== this.current) {
      this.value = next;
      this.onChanged(next);
    }
  }

  private show() {
    const {current, line, max} = this;
    line.style.setProperty('--share', String(current / max));
    line.setAttribute('aria-valuenow', String(current));
    line.setAttribute('aria-valuetext', `${current}${this.unit}`);
    this.minus.disabled = current === 0;
    this.plus.disabled = current === max;
  }

  // The knob's middle stays within the track, so that it can be pushed against either end
  private getTrack() {
    return (this.line.firstElementChild as Element).getBoundingClientRect();
  }

  private onDown = (e: PointerEvent) => {
    if (this.finger !== null && !e.isPrimary) {
      return;
    }
    const {left, width} = this.getTrack();
    const knob = left + this.current / this.max * width;
    const isOnKnob = Math.abs(e.clientX - knob) <= GRAB_DISTANCE;
    this.finger = {id: e.pointerId, isMoving: false, origin: isOnKnob ? knob : e.clientX, startX: e.clientX,
                   startY: e.clientY};
    this.line.setPointerCapture(e.pointerId);
  }

  private onMove = (e: PointerEvent) => {
    const {finger} = this;
    if (finger === null || finger.id !== e.pointerId) {
      return;
    }
    finger.isMoving = finger.isMoving || Math.abs(e.clientX - finger.startX) > DRAG_DISTANCE;
    if (finger.isMoving) {
      this.moveTo(finger.origin + e.clientX - finger.startX);
    }
  }

  private onUp = (e: PointerEvent) => {
    const {finger} = this;
    if (finger === null || finger.id !== e.pointerId) {
      return;
    }
    this.finger = null;
    if (!finger.isMoving && Math.abs(e.clientY - finger.startY) <= DRAG_DISTANCE) {
      this.moveTo(finger.origin);
    }
  }

  private moveTo(x: number) {
    const {left, width} = this.getTrack();
    this.change((x - left) / width * this.max);
  }
}
