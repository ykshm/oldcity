/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { getGift, getStages, Gift, GiftRequirement, LANDFILL, PresentId } from '../giftTable';
import { GiftStatus, LandfillStatus } from './city';
import { create, createButton } from './dom';
import { createNote, SheetPage } from './sheet';
import { strings } from './strings';
import { paintIcon } from './tileIcons';

/*
 * The buildings and the landfill that the city is given: the list of them all, and the sheet for when it is given one.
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

// given: how many the city has. progress: how far it is towards the next, or null for the requirements alone
export function describeRequirements(gift: Gift, given: number, progress: Array<{current: number}> | null): string[] {
  const describe = (requirements: GiftRequirement[], isNext: boolean) => requirements.map((requirement, i) =>
    describeRequirement(requirement, isNext && progress !== null ? progress[i].current : null));
  const stages = getStages(gift);
  const {atMost, stage} = strings.gifts.several;
  return stages.length === 1 ? describe(stages[0], given === 0) :
    [atMost(stages.length)].concat(stages.map((requirements, i) =>
      stage(i + 1, describe(requirements, i === given).join('、'), i < given)));
}

// As for describeEffects, for the sheets, which are about the kind and not about one that is on the map
const describeKind = (gift: Gift, debt: number | null): string[] =>
  describeEffects(gift, debt).concat(getStages(gift).length > 1 ? strings.gifts.several.effect : []);

function describeState({given, hasNoPower, id, placed, state}: GiftStatus): string {
  const {noPower, several, states} = strings.gifts;
  return getStages(getGift(id) as Gift).length > 1 && state !== 'locked' ? several.state(given, placed, hasNoPower) :
    state === 'placed' && hasNoPower ? noPower : states[state];
}

function createPicture(tileImage: HTMLImageElement, id: PresentId): HTMLElement {
  const picture = create('canvas', 'giftPicture');
  paintIcon(picture, tileImage, id);
  return picture;
}

const describeStages = (freeLand: number | null) =>
  strings.gifts.landfill.requirement(LANDFILL.stages, LANDFILL.places, freeLand);

// A word, and what there is to say about it
function createDetails(label: string, texts: string[]): HTMLElement {
  const line = create('span', 'giftDetails');
  line.appendChild(create('span', 'giftLabel', label));
  const values = create('span', 'giftValues');
  texts.forEach((text) => values.appendChild(create('span', '', text)));
  line.appendChild(values);
  return line;
}

export function makeGiftsPage(gifts: GiftStatus[], landfill: LandfillStatus, debt: number | null,
                              tileImage: HTMLImageElement, onPlace: (id: PresentId) => void): SheetPage {
  const list = create('ul', 'rows');
  const addItem = (id: PresentId, state: GiftStatus['state'], stateText: string, requirements: string[], effects: string[]) => {
    const item = create('li', `row gift ${state}`);
    item.setAttribute('data-gift', id);
    item.appendChild(createPicture(tileImage, id));

    const texts = create('span', 'rowTexts');
    texts.appendChild(create('span', 'rowTitle', strings.gifts.names[id]));
    texts.appendChild(create('span', 'giftState', stateText));
    texts.appendChild(createDetails(strings.gifts.requirementLabel, requirements));
    texts.appendChild(createDetails(strings.gifts.effectLabel, effects));
    item.appendChild(texts);

    if (state === 'earned') {
      const button = createButton('giftButton', strings.gifts.place, () => onPlace(id));
      button.setAttribute('aria-label', strings.gifts.placeLabel(strings.gifts.names[id]));
      item.appendChild(button);
    }
    list.appendChild(item);
  };

  gifts.forEach((status) => {
    const gift = getGift(status.id) as Gift;
    addItem(gift.id, status.state, describeState(status), describeRequirements(gift, status.given, status.progress),
            describeKind(gift, debt));
  });

  const {freeLand, left, stages} = landfill;
  addItem('landfill', left > 0 ? 'earned' : stages === 0 ? 'locked' : 'placed',
          stages === 0 ? strings.gifts.states.locked : strings.gifts.landfill.left(left),
          describeStages(stages < LANDFILL.stages.length ? freeLand : null), strings.gifts.landfill.effects);

  return {
    content: [createNote(strings.gifts.intro), createNote(strings.gifts.powerNote), list],
    name: 'gifts',
    title: strings.gifts.title,
  };
}

// given: how many of them the city has, this one included
export const makeGiftPage = (gift: Gift, given: number, debt: number | null, tileImage: HTMLImageElement,
                             onLater: () => void, onPlace: () => void): SheetPage =>
  makeNewsPage(gift.id, describeRequirements(gift, given, null), describeKind(gift, debt), tileImage, onLater, onPlace);

export const makeLandfillPage = ({left}: LandfillStatus, tileImage: HTMLImageElement, onLater: () => void,
                                 onPlace: () => void): SheetPage =>
  makeNewsPage('landfill', describeStages(null), strings.gifts.landfill.effects.concat(strings.gifts.landfill.left(left)),
               tileImage, onLater, onPlace);

function makeNewsPage(id: PresentId, requirements: string[], effects: string[], tileImage: HTMLImageElement,
                      onLater: () => void, onPlace: () => void): SheetPage {
  const box = create('div', 'giftBox');
  box.appendChild(createPicture(tileImage, id));
  const texts = create('div', 'rowTexts');
  texts.appendChild(createDetails(strings.gifts.requirementLabel, requirements));
  texts.appendChild(createDetails(strings.gifts.effectLabel, effects));
  box.appendChild(texts);

  return {
    content: [box, createNote(strings.gifts.laterNote)],
    footer: [createButton('', strings.gifts.later, onLater), createButton('primary', strings.gifts.place, onPlace)],
    name: 'gift',
    title: strings.gifts.earned(strings.gifts.names[id]),
  };
}
