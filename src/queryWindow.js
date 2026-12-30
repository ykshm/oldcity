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

import $ from "jquery";

import { Config } from './config.js';
import { QUERY_WINDOW_CLOSED } from './messages.ts';
import { ModalWindow } from './modalWindow.js';
import { Text } from './text.js';

var QueryWindow = ModalWindow(function() {
  this._debugToggled = false;
  $(queryFormID).on('submit', submit.bind(this));
});


var queryFormID = '#queryForm';
var queryOKID = '#queryOK';


var submit = function(e) {
  e.preventDefault();
  this.close();
};


QueryWindow.prototype.close = function() {
  this._toggleDisplay();
  this._emitEvent(QUERY_WINDOW_CLOSED);
};


// Takes what QueryTool found
QueryWindow.prototype.display = function(info) {
  $('#queryZoneType').text(Text.zoneTypes[info.zoneType]);
  $('#queryDensity').text(Text.densityStrings[info.density]);
  $('#queryLandValue').text(Text.landValueStrings[info.landValue]);
  $('#queryCrime').text(Text.crimeStrings[info.crime]);
  $('#queryPollution').text(Text.pollutionStrings[info.pollution]);
  $('#queryRate').text(Text.rateStrings[info.rate]);

  if (Config.debug || Config.queryDebug)
    this._displayDebug(info);
};


QueryWindow.prototype._displayDebug = function(info) {
  var x = info.x;
  var y = info.y;
  var blockMaps = info.blockMaps;
  var tile = info.tile;
  var mark = function(value) { return value ? '\u2714' : '\u2718'; };

  $('#queryDensityRaw').text(info.raw.density);
  $('#queryLandValueRaw').text(info.raw.landValue);
  $('#queryCrimeRaw').text(info.raw.crime);
  $('#queryPollutionRaw').text(info.raw.pollution);
  $('#queryRateRaw').text(info.raw.rate);

  $('#queryFireStationRaw').text(blockMaps.fireStationMap.worldGet(x, y));
  $('#queryFireStationEffectRaw').text(blockMaps.fireStationEffectMap.worldGet(x, y));
  $('#queryPoliceStationRaw').text(blockMaps.policeStationMap.worldGet(x, y));
  $('#queryPoliceStationEffectRaw').text(blockMaps.policeStationEffectMap.worldGet(x, y));
  $('#queryTerrainDensityRaw').text(blockMaps.terrainDensityMap.worldGet(x, y));
  $('#queryTrafficDensityRaw').text(blockMaps.trafficDensityMap.worldGet(x, y));
  $('#queryComRateRaw').text(blockMaps.cityCentreDistScoreMap.worldGet(x, y));

  $('#queryTile').text([x, y].join(', '));
  $('#queryTileValue').text(tile.getValue());
  $('#queryTileBurnable').text(mark(tile.isCombustible()));
  $('#queryTileBulldozable').text(mark(tile.isBulldozable()));
  $('#queryTileCond').text(mark(tile.isConductive()));
  $('#queryTileAnim').text(mark(tile.isAnimated()));
  $('#queryTilePowered').text(mark(tile.isPowered()));
  $('#queryTileZone').text(mark(tile.isZone()));
};


QueryWindow.prototype.open = function() {
  if ((Config.debug || Config.queryDebug) && !this._debugToggled) {
    this._debugToggled = true;
    $('.queryDebug').removeClass('hidden');
  }

  this._toggleDisplay();
  $(queryOKID).focus();
};


export { QueryWindow };
