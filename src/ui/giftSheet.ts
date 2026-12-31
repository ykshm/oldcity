/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { getGift, Gift, GiftId } from '../giftTable';
import { GiftStatus } from './city';
import { create, createButton } from './dom';
import { createNote, SheetPage } from './sheet';
import { strings } from './strings';
import { paintIcon } from './tileIcons';

/*
 * The buildings that the city is given: the list of them all, and the sheet for when it is given one.
 */

const STATION_EFFECT = 1000; // What a police or fire station has, see budget.js

// debt: what the city owes the bank, or null if it has never borrowed
export function describeEffects({effects}: Gift, debt: number | null): string[] {
  const texts = strings.gifts;
  const described: string[] = [];
  if (effects.landValue) {
    described.push(texts.landValue(effects.landValue));
  }
  if (effects.police) {
    described.push(texts.police(effects.police / STATION_EFFECT));
  }
  if (effects.fire) {
    described.push(texts.fire(effects.fire / STATION_EFFECT));
  }
  if (effects.score) {
    described.push(texts.score(effects.score));
  }
  if (effects.income) {
    described.push(texts.income(effects.income));
  }
  if (effects.crime) {
    described.push(texts.crime);
  }
  if (effects.loan) {
    described.push(...(debt === null ? texts.loan(effects.loan) : [texts.debt(debt, effects.loan.payment)]));
  }
  return described;
}

const describeRequirement = strings.gifts.requirement;

function createPicture(tileImage: HTMLImageElement, id: GiftId): HTMLElement {
  const picture = create('canvas', 'giftPicture');
  paintIcon(picture, tileImage, id);
  return picture;
}

// A word, and what there is to say about it
function createDetails(label: string, texts: string[]): HTMLElement {
  const line = create('span', 'giftDetails');
  line.appendChild(create('span', 'giftLabel', label));
  const values = create('span', 'giftValues');
  texts.forEach((text) => values.appendChild(create('span', '', text)));
  line.appendChild(values);
  return line;
}

export function makeGiftsPage(gifts: GiftStatus[], debt: number | null, tileImage: HTMLImageElement,
                              onPlace: (id: GiftId) => void): SheetPage {
  const list = create('ul', 'rows');
  gifts.forEach(({hasNoPower, id, progress, state}) => {
    const gift = getGift(id) as Gift;
    const item = create('li', `row gift ${state}`);
    item.setAttribute('data-gift', id);
    item.appendChild(createPicture(tileImage, id));

    const texts = create('span', 'rowTexts');
    texts.appendChild(create('span', 'rowTitle', strings.gifts.names[id]));
    texts.appendChild(create('span', 'giftState', state === 'placed' && hasNoPower ? strings.gifts.noPower :
                             strings.gifts.states[state]));
    texts.appendChild(createDetails(strings.gifts.requirementLabel, progress.map((requirement) =>
      describeRequirement(requirement, state === 'locked' ? requirement.current : null))));
    texts.appendChild(createDetails(strings.gifts.effectLabel, describeEffects(gift, debt)));
    item.appendChild(texts);

    if (state === 'earned') {
      const button = createButton('giftButton', strings.gifts.place, () => onPlace(id));
      button.setAttribute('aria-label', strings.gifts.placeLabel(strings.gifts.names[id]));
      item.appendChild(button);
    }
    list.appendChild(item);
  });

  return {
    content: [createNote(strings.gifts.intro), createNote(strings.gifts.powerNote), list],
    name: 'gifts',
    title: strings.gifts.title,
  };
}

export function makeGiftPage(gift: Gift, debt: number | null, tileImage: HTMLImageElement, onLater: () => void,
                             onPlace: () => void): SheetPage {
  const {id, requirements} = gift;
  const box = create('div', 'giftBox');
  box.appendChild(createPicture(tileImage, id));
  const texts = create('div', 'rowTexts');
  texts.appendChild(createDetails(strings.gifts.requirementLabel, requirements.map((requirement) =>
    describeRequirement(requirement, null))));
  texts.appendChild(createDetails(strings.gifts.effectLabel, describeEffects(gift, debt)));
  box.appendChild(texts);

  return {
    content: [box, createNote(strings.gifts.laterNote)],
    footer: [createButton('', strings.gifts.later, onLater), createButton('primary', strings.gifts.place, onPlace)],
    name: 'gift',
    title: strings.gifts.earned(strings.gifts.names[id]),
  };
}
