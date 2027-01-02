/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { checkSavedGame } from '../savedGameCheck';
import { Storage as UntypedStorage } from '../storage';
import { CityDate, LONGEST_NAME } from './city';

/*
 * Cities as files: to keep them, and to take them to another browser. See docs/saves.md for what is in them.
 */

const Storage = UntypedStorage as any;

const FORMAT = 'oldcity-city';
const FIRST_VERSION = 9; // There were no files before that
export const EXTENSION = '.oldcity.json';
const TYPE = 'application/json';
export const MAX_FILE_SIZE = 1024 * 1024; // Bytes. About twenty times as much as a city takes

export type FileFault = 'tooLarge' | 'unreadable' | 'notCity' | 'newer' | 'broken';
export type FileContents = {data: any, fault: null} | {data: null, fault: FileFault};


// Only what belongs to the city gets in there: not when it was played, for example. Throws if the city couldn't be read
// again. Better to know that now
export function writeCityFile(data: any): string {
  const {version, ...city} = Storage.writeGame(checkSavedGame(data));
  return JSON.stringify({format: FORMAT, version, city});
}


const isObject = (value: any) => typeof value === 'object' && value !== null;
const fail = (fault: FileFault): FileContents => ({data: null, fault});

// It may be any text at all
export function readCityFile(text: string): FileContents {
  let found: any;
  try {
    found = JSON.parse(text);
  } catch (e) {
    return fail('notCity');
  }
  if (!isObject(found) || found.format !== FORMAT) {
    return fail('notCity');
  }
  const {city, version} = found;
  if (typeof version === 'number' && version > Storage.CURRENT_VERSION) {
    return fail('newer');
  }
  // With anything else for a version, readGame gives up
  if (!isObject(city) || !(version >= FIRST_VERSION) || typeof city.map !== 'string') {
    return fail('broken');
  }

  try {
    const data = checkSavedGame(Storage.readGame({...city, version}));
    return {data: {...data, name: cleanName(data.name)}, fault: null};
  } catch (e) {
    return fail('broken');
  }
}


// What can't be seen, but confuses what can: the likes of line breaks, and marks that turn the direction of writing
const INVISIBLE = /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g;
// Half of a character that takes two
const HALVES = /[\ud800-\udbff](?![\udc00-\udfff])|(^|[^\ud800-\udbff])[\udc00-\udfff]/g;

const cleanName = (name: string): string => name.replace(INVISIBLE, '').trim().slice(0, LONGEST_NAME);

// Windows allows less than the others
export function makeFileName(name: string, {year, month}: CityDate): string {
  const safeName = cleanName(name).replace(HALVES, '$1_').replace(/[\\/:*?"<>|~%]/g, '_').replace(/^\.+|[. ]+$/g, '') || 'city';
  return `${safeName}-${year}-${month < 9 ? '0' : ''}${month + 1}${EXTENSION}`;
}


// Call it right when a button is pressed, or Safari refuses.
//
// On an iPhone, this opens the sheet from which the file can be saved or sent. A download works in Safari as well, but
// not reliably when the game was opened from the home screen. Everywhere else, it is a download
export function handOutFile(name: string, text: string) {
  const file = new File([text], name, {type: TYPE});
  const download = () => {
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    // Not before the browser has taken it
    window.setTimeout(() => URL.revokeObjectURL(url), 60000);
  };

  const isForFingers = window.matchMedia('(pointer: coarse)').matches;
  if (isForFingers && typeof navigator.canShare === 'function' && navigator.canShare({files: [file]})) {
    navigator.share({files: [file]}).catch((error) => {
      // AbortError: the player has changed their mind
      if (error.name !== 'AbortError') {
        download();
      }
    });
  } else {
    download();
  }
}


export function readChosenFile(file: File, onRead: (contents: FileContents) => void) {
  if (file.size > MAX_FILE_SIZE) {
    onRead(fail('tooLarge'));
    return;
  }
  const reader = new FileReader();
  reader.onload = () => onRead(readCityFile(reader.result as string));
  reader.onerror = () => onRead(fail('unreadable'));
  reader.readAsText(file);
}
