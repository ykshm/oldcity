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

// What a saved game looks like as text, whether it stays in the browser (src/ui/cityStore.ts) or goes to a file
// (src/ui/cityFile.ts), and how the games of earlier versions become those of this one


// From version 9 on, the map is a text, with three characters for each tile. As one object for each, it took four times the
// room, and there can be many cities. The rest of the program doesn't notice: a game that has been read is as it always was
var DIGITS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
var DIGITS_PER_TILE = 3;

var packMap = function(map) {
  return map.map(function(tile) {
    // Saving must not fail. Tiles without a value have no place in a map, and there have never been any
    var value = tile.value >= 0 ? tile.value : 0;
    return DIGITS.charAt(value >> 12 & 63) + DIGITS.charAt(value >> 6 & 63) + DIGITS.charAt(value & 63);
  }).join('');
};


var unpackMap = function(text) {
  var map = [];
  for (var i = 0; i < text.length; i += DIGITS_PER_TILE) {
    var value = 0;
    for (var j = 0; j < DIGITS_PER_TILE; j++) {
      // Nothing is found where the text is too short, either
      var digit = i + j < text.length ? DIGITS.indexOf(text.charAt(i + j)) : -1;
      if (digit === -1)
        throw new Error('Unreadable map!');
      value = value * 64 + digit;
    }
    map.push({value: value});
  }
  return map;
};


// Brings a game up to date, given what JSON.parse makes of it. Throws if that is impossible
var readGame = function(savedGame) {
  if (typeof(savedGame.map) === 'string')
    savedGame.map = unpackMap(savedGame.map);

  if (savedGame.version !== this.CURRENT_VERSION)
    this.transitionOldSave(savedGame);

  // Flag as a saved game for Game/Simulation etc...
  savedGame.isSavedGame = true;

  return savedGame;
};


// What goes into the text. The game itself stays as it is
var writeGame = function(gameData) {
  var written = Object.assign({}, gameData, {version: this.CURRENT_VERSION});
  if (gameData.map !== undefined)
    written.map = packMap(gameData.map);

  return written;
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


// Up to version 7, amusement parks and casinos were given one by one, for reasons of their own. Now the city is given the
// right to build either of them, up to three times. It keeps as many as it has on its map, or has been given before
var shareLeisure = function(savedGame) {
  var gifts = savedGame.gifts;
  var share = function(ids) {
    return (ids || []).map(function(id) { return id === 'amusement-park' || id === 'casino' ? 'leisure' : id; });
  };
  var isLeisure = function(id) { return id === 'leisure'; };
  var CENTRES_IN_VERSION_7 = [1005, 1037];
  var onMap = (savedGame.map || []).filter(function(tile) {
    return tile.value >= 0 && CENTRES_IN_VERSION_7.indexOf(unpackValue(tile.value)) !== -1;
  }).length;

  var earned = share(gifts.earned);
  while (earned.filter(isLeisure).length < Math.min(onMap, 3))
    earned.push('leisure');

  savedGame.gifts = Object.assign({}, gifts, {earned: earned, waiting: share(gifts.waiting)});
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

      /* falls through */
    case 7:
      shareLeisure(savedGame);

      /* falls through */
    case 8:
      // The same as version 9 once the map has been read. But the versions of the program before that can't read it

      break;

    default:
      throw new Error('Unknown save version!');
  }
};


var Storage = {
  readGame: readGame,
  writeGame: writeGame,
  transitionOldSave: transitionOldSave
};


Object.defineProperty(Storage, 'CURRENT_VERSION', MiscUtils.makeConstantDescriptor(9));


export { Storage };
