/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { Storage as UntypedStorage } from '../storage';
import { CityDate, ScreenState } from './city';

/*
 * The cities that are kept in the browser. See docs/saves.md.
 *
 * Each has an entry of its own in localStorage, and there is no list of them: a list could differ from what is there,
 * for example if two tabs changed it at the same time.
 */

const Storage = UntypedStorage as any;

// The only entry of the versions that kept just one city. It stays where it is, and is one of them now
export const FIRST_KEY = 'oldcityGame';
const PREFIX = 'oldcityCity.';

// No more can be begun or added than this. It is far from what the browsers have room for, see docs/saves.md
export const MAX_CITIES = 20;

const PROBE_KEY = 'oldcityProbe';
const TYPICAL_LENGTH = 50000; // Characters in a saved game

export interface SavedCity {
  date: CityDate;
  funds: number;
  population: number;
  name: string;
  screen: ScreenState | null;
  data: any;
  // Where it is kept from now on
  slot: CitySlot;
}

// A later version of the game has stored it, or nobody knows
export type Fault = 'newer' | 'broken';

export interface StoredCity {
  key: string;
  // When it was last saved. 0 for those of earlier versions
  playedAt: number;
  // Only what the list needs. Null if it can't be read
  summary: {name: string, date: CityDate, funds: number, population: number} | null;
  fault: Fault | null;
}


// Where a city is kept while it is played. It notices if another tab has saved the same city in the meantime: then it
// leaves that alone, and becomes a city of its own
export class CitySlot {
  constructor(private key: string | null = null, private text: string | null = null) {}

  // Throws if there is no room, and leaves what was there
  save(data: any): 'saved' | 'copied' {
    const stored = this.key === null ? null : window.localStorage.getItem(this.key);
    // It may also be gone, as another tab has deleted it. But it is still being played
    const isTaken = stored !== null && stored !== this.text;
    const key = this.key === null || isTaken ? makeKey() : this.key;
    const text = JSON.stringify({...Storage.writeGame(data), playedAt: Date.now()});
    window.localStorage.setItem(key, text);
    this.key = key;
    this.text = text;
    return isTaken ? 'copied' : 'saved';
  }
}


function makeKey(): string {
  let key;
  do {
    key = PREFIX + Date.now().toString(36) + Math.floor(Math.random() * 1e9).toString(36);
  } while (window.localStorage.getItem(key) !== null);
  return key;
}


function findKeys(): string[] {
  const {localStorage} = window;
  const keys: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i) as string;
    if (key === FIRST_KEY || key.indexOf(PREFIX) === 0) {
      keys.push(key);
    }
  }
  return keys;
}


function describe(data: any) {
  const screen: ScreenState | null = data.screen || null;
  return {
    date: {year: 1900 + Math.floor(data._cityTime / 48), month: Math.floor(data._cityTime % 48) >> 2},
    funds: data.totalFunds,
    name: data.name || '',
    population: screen !== null ? screen.population : (data.resPop + (data.comPop + data.indPop) * 8) * 20,
    screen,
  };
}


function readEntry(key: string): StoredCity | null {
  const text = window.localStorage.getItem(key);
  if (text === null) {
    return null;
  }

  let playedAt = 0;
  let version = 0;
  try {
    const data = JSON.parse(text);
    playedAt = Number(data.playedAt) || 0;
    version = data.version;
    const {date, funds, name, population} = describe(Storage.readGame(data));
    return {fault: null, key, playedAt, summary: {date, funds, name, population}};
  } catch (error) {
    console.warn('Unreadable saved game', error);
    return {fault: version > Storage.CURRENT_VERSION ? 'newer' : 'broken', key, playedAt, summary: null};
  }
}


// The one played last comes first. Empty if the browser doesn't let us look
export function listCities(): StoredCity[] {
  try {
    const cities = findKeys().map(readEntry).filter((city) => city !== null) as StoredCity[];
    return cities.sort((a, b) => b.playedAt - a.playedAt || (a.key < b.key ? -1 : 1));
  } catch (e) {
    return [];
  }
}


// Null if it is no longer there, or can't be read
export function openCity(key: string): SavedCity | null {
  try {
    const text = window.localStorage.getItem(key) as string;
    const data = Storage.readGame(JSON.parse(text));
    return {...describe(data), data, slot: new CitySlot(key, text)};
  } catch (e) {
    return null;
  }
}


// Adds one that comes from elsewhere. Throws if there is no room
export const addCity = (data: any) => { new CitySlot().save(data); };


// Returns false, and leaves it, if it has been played since it was listed
export function removeCity({key, playedAt}: StoredCity): boolean {
  const text = window.localStorage.getItem(key);
  const current = text === null ? null : readEntry(key);
  if (current !== null && current.playedAt !== playedAt) {
    return false;
  }
  window.localStorage.removeItem(key);
  return true;
}


export function isFull(): boolean {
  try {
    return findKeys().length >= MAX_CITIES;
  } catch (e) {
    return false;
  }
}


// Merely touching localStorage throws if the user has told the browser to block all cookies. In other cases it can be
// read, but there is no room to write. So the only way to find out is to try it with something the size of a city,
// or less if there is a city already, which will make room for the next
function findOutWhetherToStore(): boolean {
  try {
    const length = findKeys().length > 0 ? 1 : TYPICAL_LENGTH;
    window.localStorage.setItem(PROBE_KEY, new Array(length + 1).join(' '));
    window.localStorage.removeItem(PROBE_KEY);
    return true;
  } catch (e) {
    return false;
  }
}

export const canStore = findOutWhetherToStore();
