/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { FontName, preferences } from './preferences';

/*
 * Switches between the font made of dots and the smooth one. The stylesheet does so by the attribute that is set here.
 * The canvas needs to be told, and what depends on the size of a text has to be measured again.
 */

const PIXEL_FONT = '"Old City Pixel"'; // As in app.css
const SMOOTH_FONTS = '-apple-system, BlinkMacSystemFont, "Hiragino Sans", "Noto Sans CJK JP", "Noto Sans JP", sans-serif';
const DOTS = 12; // In the height of a character

const listeners: Array<() => void> = [];
const notify = () => listeners.slice().forEach((listener) => listener());

// The listener is called when texts have changed their size. Returns a function that ends this
export function onFontChanged(listener: () => void): () => void {
  listeners.push(listener);
  return () => { listeners.splice(listeners.indexOf(listener), 1); };
}

// Texts are shown in the smooth font until the other has arrived, or if it doesn't
export function applyFont() {
  document.documentElement.setAttribute('data-font', preferences.font);
  notify();
  if (preferences.font === 'pixel' && document.fonts !== undefined) {
    Promise.all(['400', '700'].map((weight) => document.fonts.load(`${weight} ${DOTS}px ${PIXEL_FONT}`)))
      .then(notify, () => undefined);
  }
}

export function setFont(font: FontName) {
  preferences.font = font;
  applyFont();
}

// The nearest size at which each dot covers a whole number of pixels, or the smaller of two
export const getDottedSize = (size: number) => DOTS * Math.max(1, Math.ceil(size / DOTS - 0.5));

// Prepares the canvas for a text in bold with its middle at the given place. The size is in pixels of the canvas.
// Returns where to put the text
export function prepareText(context: CanvasRenderingContext2D, text: string, x: number, y: number, size: number):
    {x: number, y: number} {
  if (preferences.font === 'smooth') {
    context.font = `700 ${size}px ${SMOOTH_FONTS}`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    return {x, y};
  }

  const dottedSize = getDottedSize(size);
  context.font = `700 ${dottedSize}px ${PIXEL_FONT}, ${SMOOTH_FONTS}`;
  context.textAlign = 'left';
  context.textBaseline = 'alphabetic';
  // Kanji reach from one dot below the baseline to ten above
  return {x: Math.round(x - context.measureText(text).width / 2), y: Math.round(y + dottedSize * 4.5 / DOTS)};
}
