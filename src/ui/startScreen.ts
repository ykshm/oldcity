/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { GameMap } from '../gameMap';
import { MapGenerator } from '../mapGenerator';
import { handOutFile, makeFileName, readChosenFile, writeCityFile } from './cityFile';
import { addCity, canStore, listCities, MAX_CITIES, openCity, removeCity, SavedCity, StoredCity } from './cityStore';
import { askConfirmation } from './confirmation';
import { byId, create, createButton, setText, setVisible } from './dom';
import { isDesktop } from './layout';
import { paintMapPreview } from './mapPreview';
import { StartBackdrop } from './startBackdrop';
import { strings } from './strings';

/*
 * The first screen: carry on with one of the saved cities, or start a new one. Cities are also deleted here, and go to
 * files and come from them. On a computer, the stylesheet makes a window of it, with a map behind it.
 */

export interface StartScreenListener {
  onContinue(saved: SavedCity): void;
  onNewCity(): void;
}

const ROW_MAP_SIZE = 2; // Pixels per tile

let tiles: HTMLImageElement;
let listener: StartScreenListener;
let isShown = false;
let backdrop: StartBackdrop | null = null;
// Counts how often the list was made, for the pictures of the last one not to be painted any more
let edition = 0;

export function hideStartScreen() {
  isShown = false;
  edition++;
  leaveBackdrop();
  window.removeEventListener('keydown', onKey);
  setVisible(byId('startScreen'), false);
  byId<HTMLCanvasElement>('savedMap').width = 0;
  byId('cityList').textContent = '';
}


function leaveBackdrop() {
  if (backdrop !== null) {
    backdrop.dispose();
    backdrop = null;
  }
}


// The other kind of screen has taken over
export function refreshStartScreen() {
  if (backdrop !== null) {
    backdrop.paint();
  }
  // Here the list scrolls by itself. See pageGuards.ts
  byId('cityList').toggleAttribute('data-scrollable', isDesktop());
}


export function showStartScreen(tileImage: HTMLImageElement, newListener: StartScreenListener) {
  tiles = tileImage;
  listener = newListener;
  isShown = true;
  setVisible(byId('loading'), false);
  setVisible(byId('startButtons'), true);
  setVisible(byId('startScreen'), true);
  byId('startScreen').scrollTop = 0;
  showMessage(canStore ? null : strings.cannotStore);

  // These replace those of the last time
  byId('newCityButton').onclick = () => listener.onNewCity();
  const input = byId<HTMLInputElement>('cityFile');
  byId('loadCityButton').onclick = () => input.click();
  input.onchange = () => {
    const file = (input.files as FileList)[0];
    if (file !== undefined) {
      load(file);
    }
    // So that the same one can be chosen again
    input.value = '';
  };
  window.addEventListener('keydown', onKey);
  showCities();
  refreshStartScreen();
}


// The same as in the other windows
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && !byId('confirmation').hidden && isDesktop()) {
    e.preventDefault();
    byId('cancelButton').click();
  }
}


function showMessage(text: string | null) {
  const message = byId('startMessage');
  setText(message, text || '');
  setVisible(message, text !== null);
}


const getName = ({summary}: StoredCity) => summary === null ? strings.cities.unreadable : summary.name;
const getFacts = ({summary}: StoredCity) => summary === null ? [] :
  [strings.date(summary.date.year, summary.date.month), strings.population(summary.population)];


function showCities() {
  edition++;
  const cities = listCities();
  const latest = cities.filter(({summary}) => summary !== null)[0];
  // Another tab may have changed it since
  const saved = latest === undefined ? null : openCity(latest.key);
  const canvas = byId<HTMLCanvasElement>('savedMap');
  setVisible(canvas, saved !== null);
  setVisible(byId('continueRow'), saved !== null);
  leaveBackdrop();
  if (saved === null) {
    backdrop = new StartBackdrop(() => MapGenerator(), null, tiles);
  } else {
    const summary = [saved.name, strings.date(saved.date.year, saved.date.month), strings.population(saved.population),
                     strings.funds(saved.funds)];
    const parts = byId('continueSummary').children;
    summary.forEach((text, i) => setText(parts[i] as HTMLElement, text));
    byId('continueButton').onclick = () => play(latest);
    const more = byId('continueMore');
    more.setAttribute('aria-label', strings.cities.moreLabel(saved.name));
    more.onclick = () => showMore(latest);

    const map = loadMap(saved);
    paintMapPreview(canvas, map, tiles);
    const {screen} = saved;
    backdrop = new StartBackdrop(() => map, screen === null ? null : {x: screen.centreX, y: screen.centreY}, tiles);
  }

  const isFull = cities.length >= MAX_CITIES;
  const note = byId('fullNote');
  setText(note, isFull ? strings.cities.full(MAX_CITIES) : '');
  setVisible(note, isFull);
  ['newCityButton', 'loadCityButton'].forEach((id) => { byId<HTMLButtonElement>(id).disabled = isFull; });
  byId('newCityButton').classList.toggle('primary', saved === null);

  const others = cities.filter((city) => saved === null || city !== latest);
  setVisible(byId('otherCities'), others.length > 0);
  byId('startContent').classList.toggle('hasOthers', others.length > 0);
  setText(byId('otherCitiesTitle'), saved === null ? strings.cities.title : strings.cities.others);
  setText(byId('cityCount'), strings.cities.count(cities.length, MAX_CITIES));
  const list = byId('cityList');
  list.textContent = '';
  const pictures: Array<() => void> = [];
  others.forEach((city) => {
    const {canvas: picture, element} = makeRow(city);
    list.appendChild(element);
    if (picture !== null) {
      pictures.push(() => {
        const opened = openCity(city.key);
        if (opened !== null) {
          paintMapPreview(picture, loadMap(opened), tiles, ROW_MAP_SIZE);
        }
      });
    }
  });
  paintOneByOne(pictures, edition);
}


function loadMap({data}: SavedCity): any {
  const map = new GameMap(data.width, data.height);
  (map as any).load(data);
  return map;
}


// The list can be used before all of its pictures are there
function paintOneByOne(pictures: Array<() => void>, forEdition: number) {
  const paint = pictures.shift();
  if (paint !== undefined) {
    window.requestAnimationFrame(() => {
      if (forEdition === edition) {
        paint();
        paintOneByOne(pictures, forEdition);
      }
    });
  }
}


function makeRow(city: StoredCity) {
  const element = create('li', 'cityRow');
  const isReadable = city.summary !== null;
  const main = isReadable ? createButton('cityButton', '', () => play(city)) : create('div', 'cityButton');
  let canvas: HTMLCanvasElement | null = null;
  if (isReadable) {
    canvas = create('canvas', 'cityMap');
    // Holds the place until it is painted
    canvas.width = 120 * ROW_MAP_SIZE;
    canvas.height = 100 * ROW_MAP_SIZE;
    canvas.setAttribute('aria-hidden', 'true');
    main.appendChild(canvas);
  }
  const texts = create('span', 'cityTexts');
  texts.appendChild(create('span', 'cityName', getName(city)));
  const facts = city.fault === null ? getFacts(city) : [strings.cities.faults[city.fault]];
  facts.forEach((text) => texts.appendChild(create('span', 'cityFact', text)));
  main.appendChild(texts);
  element.appendChild(main);

  const more = createButton('cityMore', strings.cities.more, () => showMore(city));
  more.setAttribute('aria-label', strings.cities.moreLabel(getName(city)));
  element.appendChild(more);
  return {canvas, element};
}


function play(city: StoredCity) {
  const saved = openCity(city.key);
  if (saved === null) {
    showMessage(strings.cities.gone);
    showCities();
    return;
  }
  listener.onContinue(saved);
}


// What else can be done with a city
function showMore(city: StoredCity) {
  const {fault} = city;
  askConfirmation({
    cancel: strings.close,
    confirm: strings.cities.remove,
    onConfirm: () => askToRemove(city),
    other: fault === null ? {onPress: () => exportStored(city), text: strings.cities.export} : undefined,
    text: fault === null ? strings.cities.summary(getFacts(city)) : strings.cities.faultNotes[fault],
    title: getName(city),
  });
}


function askToRemove(city: StoredCity) {
  askConfirmation({
    confirm: strings.cities.removeConfirm,
    onConfirm: () => {
      showMessage(removeCity(city) ? null : strings.cities.removeStale);
      showCities();
    },
    text: strings.cities.removeText(strings.cities.summary(
      city.fault === null ? getFacts(city) : [strings.cities.faults[city.fault]])),
    title: strings.cities.removeTitle(getName(city)),
  });
}


function exportStored({key}: StoredCity) {
  const saved = openCity(key);
  if (saved === null) {
    showMessage(strings.cities.gone);
    showCities();
  } else {
    exportCity(saved.data, saved);
  }
}


// Also for the city that is being played
export function exportCity(data: any, {date, name}: Pick<SavedCity, 'date' | 'name'>) {
  let text;
  try {
    text = writeCityFile(data);
  } catch (e) {
    console.warn('The city can\'t be written to a file', e);
    tell(strings.cities.exportFailed, strings.cities.exportFailedNote);
    return;
  }
  handOutFile(makeFileName(name, date), text);
}


function load(file: File) {
  readChosenFile(file, (contents) => {
    if (!isShown) {
      return;
    }
    const {fault} = contents;
    if (fault !== null) {
      tell(strings.cities.loadFailed, strings.cities.loadFaults[fault] + strings.cities.othersSafe);
      return;
    }
    const data = {...contents.data, name: contents.data.name || strings.defaultCityName};
    try {
      addCity(data);
    } catch (e) {
      tell(strings.cities.loadFailed, strings.cities.loadFaults.noRoom + strings.cities.othersSafe);
      return;
    }
    showMessage(strings.cities.loaded(data.name));
    showCities();
    byId('startScreen').scrollTop = 0;
  });
}


const tell = (title: string, text: string) => askConfirmation({cancel: strings.close, text, title});
