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

import { BaseTool } from './baseTool.js';
import { EventEmitter } from './eventEmitter.js';
import { QUERY_WINDOW_NEEDED } from './messages.ts';
import * as TileValues from "./tileValues.ts";

var makeTool = BaseTool.makeTool;
var QueryTool = EventEmitter(makeTool(function(map) {
  this.init(0, map, false, false);
}));


// These return indices into the lists of the same name in text.js
QueryTool.prototype.classifyPopulationDensity = function(density) {
  return (density >> 6) & 3;
};


QueryTool.prototype.classifyLandValue = function(landValue) {
  if (landValue >= 150)
    return 3;
  if (landValue >= 80)
    return 2;
  if (landValue >= 30)
    return 1;
  return 0;
};


QueryTool.prototype.classifyCrime = function(crime) {
  return (crime >> 6) & 3;
};


QueryTool.prototype.classifyPollution = function(pollution) {
  return (pollution >> 6) & 3;
};


QueryTool.prototype.classifyRateOfGrowth = function(rate) {
  return (rate >> 6) & 3;
};


QueryTool.prototype.classifyZone = function(x, y) {
  var baseTiles = [
      TileValues.DIRT, TileValues.RIVER, TileValues.TREEBASE, TileValues.RUBBLE,
      TileValues.FLOOD, TileValues.RADTILE, TileValues.FIRE, TileValues.ROADBASE,
      TileValues.POWERBASE, TileValues.RAILBASE, TileValues.RESBASE, TileValues.COMBASE,
      TileValues.INDBASE, TileValues.PORTBASE, TileValues.AIRPORTBASE, TileValues.COALBASE,
      TileValues.FIRESTBASE, TileValues.POLICESTBASE, TileValues.STADIUMBASE, TileValues.NUCLEARBASE,
      TileValues.HBRDG0, TileValues.RADAR0, TileValues.FOUNTAIN, TileValues.INDBASE2,
      TileValues.FOOTBALLGAME1, TileValues.VBRDG0, 952];

  var tileValue = this._map.getTileValue(x, y);
  if (tileValue >= TileValues.COALSMOKE1 && tileValue < TileValues.FOOTBALLGAME1)
    tileValue = TileValues.COALBASE;

  var index, l;
  for (index = 0, l = baseTiles.length - 1; index < l; index++) {
    if (tileValue < baseTiles[index + 1])
      break;
  }

  return index;
};


// Describes the given place. Displaying it is up to the caller: this file knows nothing of the page
QueryTool.prototype.inspect = function(x, y, blockMaps) {
  var raw = {
    density: blockMaps.populationDensityMap.worldGet(x, y),
    landValue: blockMaps.landValueMap.worldGet(x, y),
    crime: blockMaps.crimeRateMap.worldGet(x, y),
    pollution: blockMaps.pollutionDensityMap.worldGet(x, y),
    rate: blockMaps.rateOfGrowthMap.worldGet(x, y)
  };

  return {
    x: x,
    y: y,
    raw: raw,
    zoneType: this.classifyZone(x, y),
    density: this.classifyPopulationDensity(raw.density),
    landValue: this.classifyLandValue(raw.landValue),
    crime: this.classifyCrime(raw.crime),
    pollution: this.classifyPollution(raw.pollution),
    rate: this.classifyRateOfGrowth(raw.rate)
  };
};


QueryTool.prototype.doTool = function(x, y, blockMaps) {
  var info = this.inspect(x, y, blockMaps);
  info.tile = this._map.getTile(x, y);
  info.blockMaps = blockMaps;

  this._emitEvent(QUERY_WINDOW_NEEDED, info);

  this.result = this.TOOLRESULT_OK;
};


export { QueryTool };
