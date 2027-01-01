/* micropolisJS. Adapted by Graeme McCutcheon from Micropolis.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details. Alternatively,
 * consult http://micropolisjs.graememcc.co.uk/LICENSE and
 * http://micropolisjs.graememcc.co.uk/COPYING
 *
 * The name/term "MICROPOLIS" is a registered trademark of Micropolis (https://www.micropolis.com) GmbH
 * (Micropolis Corporation, the "licensor") and is licensed here to the authors/publishers of the "Micropolis"
 * city simulation game and its source code (the project or "licensee(s)") as a courtesy of the owner.
 *
 */

import { MiscUtils } from './miscUtils.js';
import { packValue, unpackValue } from './tileFlags.ts';
import { CHURCHBASE } from './tileValues.ts';

// A very thin wrapper around localStorage, in case we wish to move to some other storage mechanism
// (such as indexedDB) in the future

var PROBE_KEY = 'oldcityProbe';
var TYPICAL_LENGTH = 250000; // Characters in a saved game


var getSavedGame = function() {
  var savedGame = window.localStorage.getItem(this.KEY);

  if (savedGame !== null) {
    savedGame = JSON.parse(savedGame);

    if (savedGame.version !== this.CURRENT_VERSION)
      this.transitionOldSave(savedGame);

    // Flag as a saved game for Game/Simulation etc...
    savedGame.isSavedGame = true;
  }

  return savedGame;
};


var saveGame = function(gameData) {
  gameData.version = this.CURRENT_VERSION;
  gameData = JSON.stringify(gameData);

  window.localStorage.setItem(this.KEY, gameData);
};


// Up to version 6, the clock tower had the tiles of the original game's church, which was never built. Numbers written
// out, as those of a building may change again, but not those in a saved game
var CLOCK_TOWER_IN_VERSION_7 = 1051;

var moveClockTower = function(savedGame) {
  (savedGame.map || []).forEach(function(tile) {
    var value = unpackValue(tile.value);
    if (tile.value >= 0 && value >= CHURCHBASE && value < CHURCHBASE + 9)
      // The flags are above the value, and stay
      tile.value += packValue(value - CHURCHBASE + CLOCK_TOWER_IN_VERSION_7) - value;
  });
};


var transitionOldSave = function(savedGame) {
  switch (savedGame.version) {
    case 1:
      /* falls through */
    case 2:
      savedGame.pollutionMaxX = Math.floor(savedGame.width / 2);
      savedGame.pollutionMaxY = Math.floor(savedGame.height / 2);
      savedGame.cityCentreX = Math.floor(savedGame.width / 2);
      savedGame.cityCentreY = Math.floor(savedGame.height / 2);

      /* falls through */
    case 3:
      // Disasters were always off after loading a version 3 game
      savedGame.disastersEnabled = false;

      /* falls through */
    case 4:
      savedGame.gifts = {earned: [], waiting: []};

      /* falls through */
    case 5:
      // Also, there are no tiles from 1024 on in a game of version 5 or less. The versions of the program that wrote them
      // would take those of a newer game for others without noticing, which is why the number had to change
      savedGame.gifts = Object.assign({}, savedGame.gifts, {loan: null, landfill: {stages: 0, left: 0}});

      /* falls through */
    case 6:
      moveClockTower(savedGame);

      break;

    default:
      throw new Error('Unknown save version!');
  }
};


// Merely touching localStorage throws if the user has told the browser to block all cookies. In other cases it can be
// read, but there is no room to write. So the only way to find out is to try it with something the size of a city,
// or less if there is a city already, which will make room for the next
var canStore = function() {
  try {
    var hasGame = window.localStorage.getItem(Storage.KEY) !== null;
    window.localStorage.setItem(PROBE_KEY, new Array(hasGame ? 2 : TYPICAL_LENGTH).join(' '));
    window.localStorage.removeItem(PROBE_KEY);
    return true;
  } catch (e) {
    return false;
  }
};


var Storage = {
  getSavedGame: getSavedGame,
  saveGame: saveGame,
  transitionOldSave: transitionOldSave
};


Object.defineProperty(Storage, 'CURRENT_VERSION', MiscUtils.makeConstantDescriptor(7));
Object.defineProperty(Storage, 'KEY', MiscUtils.makeConstantDescriptor('oldcityGame'));
Object.defineProperty(Storage, 'canStore', MiscUtils.makeConstantDescriptor(canStore()));


export { Storage };
