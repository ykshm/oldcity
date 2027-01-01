/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { MapGenerator } from '../mapGenerator';
import { LEVELS, STARTING_FUNDS } from './city';
import { askConfirmation } from './confirmation';
import { byId, setText, setVisible } from './dom';
import { isDesktop } from './layout';
import { paintMapPreview } from './mapPreview';
import { createChoice } from './sheet';
import { strings } from './strings';

/*
 * Where a new city is made: its map, its name and the level of difficulty. It covers the start screen or the game,
 * and leaves both as they were if the player changes their mind. On a computer, the stylesheet makes a window of it.
 */

export interface NewCityRequest {
  tileImage: HTMLImageElement;
  // The name of the city that is lost by starting another. An empty name if there is one that can't be read
  replaces: string | null;
  onStart: (map: any, level: number, name: string) => void;
  onBack: () => void;
}

const LONGEST_NAME = 15; // As in the original

export function showNewCityScreen({tileImage, replaces, onStart, onBack}: NewCityRequest) {
  const screen = byId('newCityScreen');
  const canvas = byId<HTMLCanvasElement>('newCityMap');
  const input = byId<HTMLInputElement>('cityName');
  let map: any;
  let level = LEVELS[0];

  const generate = () => {
    map = MapGenerator();
    // On a computer, its place is a whole number of pixels for each tile. With the same in the picture, it stays sharp
    paintMapPreview(canvas, map, tileImage, isDesktop() ?
      Math.max(1, Math.round(canvas.clientWidth * (window.devicePixelRatio || 1) / map.width)) : undefined);
  };

  const choice = createChoice(strings.levelLabel, LEVELS.map((value) =>
    ({texts: [strings.levels[value], strings.funds(STARTING_FUNDS[value])], value})), (value) => {
      level = value;
      choice.select(level);
    });
  choice.select(level);
  const levels = byId('levels');
  levels.textContent = '';
  levels.appendChild(choice.element);

  // What is behind the window can't be reached with the keyboard. It takes the keys of a window, too
  const behind = [byId('startScreen'), byId('gameScreen')];
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && !e.isComposing && !e.repeat && isDesktop()) {
      e.preventDefault();
      byId(byId('confirmation').hidden ? 'newCityBack' : 'cancelButton').click();
    }
  };

  const leave = () => {
    input.blur();
    window.removeEventListener('keydown', onKey);
    behind.forEach((element) => element.removeAttribute('inert'));
    setVisible(screen, false);
    // Only the picture. Safari is slow to give back the memory of canvases
    canvas.width = canvas.height = 0;
  };
  const start = () => {
    // Text input methods may exceed maxlength
    const name = input.value.trim().slice(0, LONGEST_NAME) || strings.defaultCityName;
    leave();
    onStart(map, level, name);
  };

  input.maxLength = LONGEST_NAME;
  input.value = strings.defaultCityName;
  input.placeholder = strings.defaultCityName;
  input.onkeydown = (e) => {
    if (e.key === 'Enter' && !e.isComposing) {
      input.blur();
    }
  };
  // Safari moves the page to make room for the keyboard, and doesn't always move it back
  input.onblur = () => window.scrollTo(0, 0);

  // These replace those of the last time
  byId('anotherMapButton').onclick = generate;
  byId('newCityBack').onclick = byId('newCityCancel').onclick = () => {
    leave();
    onBack();
  };
  byId('startCityButton').onclick = () => {
    input.blur();
    if (replaces === null) {
      start();
      return;
    }
    askConfirmation({
      confirm: strings.overwriteConfirm,
      onConfirm: start,
      text: replaces === '' ? strings.overwriteUnreadable : strings.overwriteText(replaces),
      title: strings.overwriteTitle,
    });
  };

  setVisible(screen, true);
  generate();
  setText(byId('newCityBack').querySelector('span') as HTMLElement, strings.back);
  byId('newCityContent').scrollTop = 0;
  window.addEventListener('keydown', onKey);
  if (isDesktop()) {
    behind.forEach((element) => element.setAttribute('inert', ''));
    // On a phone, the keyboard would come up
    input.select();
  }
}
