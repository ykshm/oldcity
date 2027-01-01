/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { getGift, getStages, Gift, GiftBuilding, GiftRequirement, GiftToolId, LANDFILL } from '../giftTable';
import { GiftStatus, LandfillStatus } from './city';
import { create, createButton } from './dom';
import { GiftCondition } from './inspection';
import { createNote, SheetPage } from './sheet';
import { strings } from './strings';
import { paintIcon } from './tileIcons';

/*
 * The buildings and the landfill that the city is given: the list of them all, and the sheet for when it is given one.
 */

const STATION_EFFECT = 1000; // What a police or fire station has, see budget.js

// debt: what the city owes the bank, or null if it has never borrowed
export function describeEffects({effects}: GiftBuilding, debt: number | null): string[] {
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
  if (effects.police || effects.fire) {
    described.push(texts.coverNeeds);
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

// What keeps one that is on the map from having all of these effects. That on the value of land needs nothing
export function describeLack({effects}: GiftBuilding, {hasPower, hasRoad, isWhole}: GiftCondition): string[] {
  const {lacking} = strings.gifts;
  const described: string[] = [];
  if (!isWhole) {
    return effects.income || effects.police || effects.fire ? [lacking.broken] : [];
  }
  if (effects.income && !hasPower) {
    described.push(lacking.income);
  }
  if ((effects.police || effects.fire) && !(hasPower && hasRoad)) {
    described.push(lacking.cover(hasPower, hasRoad));
  }
  if (effects.crime && !(hasPower && hasRoad)) {
    described.push(hasPower ? lacking.crimeRoad : lacking.crime);
  }
  return described;
}

const describeRequirement = strings.gifts.requirement;

// given: how many the city has. progress: how far it is towards the next, or null for the requirements alone
export function describeRequirements(gift: Gift, given: number, progress: Array<{current: number}> | null): string[] {
  const describe = (requirements: GiftRequirement[], isNext: boolean) => requirements.map((requirement, i) =>
    describeRequirement(requirement, isNext && progress !== null ? progress[i].current : null));
  const stages = getStages(gift);
  const {atMost, current, stage} = strings.gifts.several;
  // The list tells it for the next one. If there is none, the city may still want to know
  const amounts = progress !== null && given >= stages.length ?
    [current(stages[stages.length - 1].map(({measure}, i) => strings.gifts.amount(measure, progress[i].current)).join('、'))] : [];
  return stages.length === 1 ? describe(stages[0], given === 0) :
    [atMost(stages.length)].concat(stages.map((requirements, i) =>
      stage(i + 1, describe(requirements, i === given).join('、'), i < given)), amounts);
}

// Does the player choose what to build?
const isChoice = ({buildings}: Gift): boolean => buildings.length > 1;

// As for describeEffects, for the sheets, which are about the kind and not about one that is on the map
const describeKind = (gift: Gift, debt: number | null): string[] =>
  (isChoice(gift) ? [strings.gifts.choice.effect] : describeEffects(gift.buildings[0], debt))
    .concat(getStages(gift).length > 1 ? strings.gifts.several.effect : []);

export function describeState({buildings, given, hasNoPower, id, placed, state}: GiftStatus): string {
  const {choice, names, noPower, several, states} = strings.gifts;
  if (buildings.length > 1 && state !== 'locked') {
    return choice.state(given, placed, buildings.map((building) => ({name: names[building.id], placed: building.placed})),
                        hasNoPower);
  }
  return getStages(getGift(id) as Gift).length > 1 && state !== 'locked' ? several.state(given, placed, hasNoPower) :
    state === 'placed' && hasNoPower ? noPower : states[state];
}

function createPicture(tileImage: HTMLImageElement, id: GiftToolId): HTMLElement {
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

function createPlaceButton(id: GiftToolId, onPlace: (id: GiftToolId) => void): HTMLElement {
  const button = createButton('giftButton', strings.gifts.place, () => onPlace(id));
  button.setAttribute('aria-label', strings.gifts.placeLabel(strings.gifts.names[id]));
  return button;
}

// The buildings side by side, with what each of them does. onPlace: null if there is none to place
function createChoices(buildings: GiftBuilding[], debt: number | null, tileImage: HTMLImageElement,
                       onPlace: ((id: GiftToolId) => void) | null): HTMLElement {
  const choices = create('span', 'giftChoices');
  buildings.forEach((building) => {
    const choice = create('span', 'giftChoice');
    choice.setAttribute('data-choice', building.id);
    choice.appendChild(createPicture(tileImage, building.id));
    choice.appendChild(create('span', 'rowTitle', strings.gifts.names[building.id]));
    const effects = create('span', 'giftValues');
    describeEffects(building, debt).forEach((text) => effects.appendChild(create('span', '', text)));
    choice.appendChild(effects);
    if (onPlace !== null) {
      choice.appendChild(createPlaceButton(building.id, onPlace));
    }
    choices.appendChild(choice);
  });
  return choices;
}

export function makeGiftsPage(gifts: GiftStatus[], landfill: LandfillStatus, debt: number | null,
                              tileImage: HTMLImageElement, onPlace: (id: GiftToolId) => void): SheetPage {
  const list = create('ul', 'rows');
  const addItem = (gift: Gift | 'landfill', state: GiftStatus['state'], stateText: string, requirements: string[],
                   effects: string[]) => {
    const id = gift === 'landfill' ? gift : gift.id;
    const item = create('li', `row gift ${state}`);
    item.setAttribute('data-gift', id);
    const tool = gift === 'landfill' ? gift : isChoice(gift) ? null : gift.buildings[0].id;
    if (tool !== null) {
      item.appendChild(createPicture(tileImage, tool));
    }

    const texts = create('span', 'rowTexts');
    texts.appendChild(create('span', 'rowTitle', strings.gifts.names[id]));
    texts.appendChild(create('span', 'giftState', stateText));
    texts.appendChild(createDetails(strings.gifts.requirementLabel, requirements));
    texts.appendChild(createDetails(strings.gifts.effectLabel, effects));
    item.appendChild(texts);

    if (gift !== 'landfill' && tool === null) {
      item.classList.add('hasChoices');
      item.appendChild(createChoices(gift.buildings, debt, tileImage, state === 'earned' ? onPlace : null));
    } else if (tool !== null && state === 'earned') {
      item.appendChild(createPlaceButton(tool, onPlace));
    }
    list.appendChild(item);
  };

  gifts.forEach((status) => {
    const gift = getGift(status.id) as Gift;
    addItem(gift, status.state, describeState(status), describeRequirements(gift, status.given, status.progress),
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
export function makeGiftPage(gift: Gift, given: number, debt: number | null, tileImage: HTMLImageElement,
                             onLater: () => void, onPlace: (id: GiftToolId) => void, laterNote: string): SheetPage {
  const requirements = describeRequirements(gift, given, null);
  const effects = describeKind(gift, debt);
  if (!isChoice(gift)) {
    return makeNewsPage(gift.buildings[0].id, requirements, effects, tileImage, onLater, onPlace, laterNote);
  }

  // The buttons to place one are next to the pictures
  const texts = create('div', 'giftTexts');
  texts.appendChild(createDetails(strings.gifts.requirementLabel, requirements));
  texts.appendChild(createDetails(strings.gifts.effectLabel, effects));
  return {
    content: [createChoices(gift.buildings, debt, tileImage, onPlace), texts, createNote(laterNote)],
    footer: [createButton('', strings.gifts.later, onLater)],
    name: 'gift',
    title: strings.gifts.choice.title(strings.gifts.names[gift.id]),
  };
}

export const makeLandfillPage = ({left}: LandfillStatus, tileImage: HTMLImageElement, onLater: () => void,
                                 onPlace: (id: GiftToolId) => void, laterNote: string): SheetPage =>
  makeNewsPage('landfill', describeStages(null), strings.gifts.landfill.effects.concat(strings.gifts.landfill.left(left)),
               tileImage, onLater, onPlace, laterNote);

// Everything there is to place now, for the tool on the screen for computers
export function makeChooserPage(gifts: GiftStatus[], buildings: GiftBuilding[], debt: number | null, tileImage: HTMLImageElement,
                                onPlace: (id: GiftToolId) => void, onList: () => void): SheetPage {
  const {chooseGift, eitherNote, giftList} = strings.desktop;
  const notes = gifts.filter(({buildings: {length}}) => length > 1).map((gift) =>
    createNote(eitherNote(gift.buildings.map(({id}) => strings.gifts.names[id]))));
  return {
    content: [...notes, createChoices(buildings, debt, tileImage, onPlace)],
    footer: [createButton('', giftList, onList)],
    name: 'giftChooser',
    title: chooseGift,
  };
}

function makeNewsPage(id: GiftToolId, requirements: string[], effects: string[], tileImage: HTMLImageElement,
                      onLater: () => void, onPlace: (id: GiftToolId) => void, laterNote: string): SheetPage {
  const box = create('div', 'giftBox');
  box.appendChild(createPicture(tileImage, id));
  const texts = create('div', 'rowTexts');
  texts.appendChild(createDetails(strings.gifts.requirementLabel, requirements));
  texts.appendChild(createDetails(strings.gifts.effectLabel, effects));
  box.appendChild(texts);

  return {
    content: [box, createNote(laterNote)],
    footer: [createButton('', strings.gifts.later, onLater), createButton('primary', strings.gifts.place, () => onPlace(id))],
    name: 'gift',
    title: strings.gifts.earned(strings.gifts.names[id]),
  };
}
