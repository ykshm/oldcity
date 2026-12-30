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

import { Position } from './position.ts';
import { FIRESTATION, POLICESTATION } from "./tileValues.ts";

// Records in the given block map how well the building at (x, y) covers its surroundings
var addCover = function(map, x, y, simData, blockMap, effect) {
  var isPowered = map.getTile(x, y).isPowered();
  // Unpowered buildings are half as effective
  if (!isPowered)
    effect = Math.floor(effect / 2);

  var pos = new Position(x, y);
  var connectedToRoads = simData.trafficManager.findPerimeterRoad(pos);
  if (!connectedToRoads)
    effect = Math.floor(effect / 2);

  var currentEffect = simData.blockMaps[blockMap].worldGet(x, y);
  currentEffect += effect;
  simData.blockMaps[blockMap].worldSet(x, y, currentEffect);
};


var handleService = function(censusStat, budgetEffect, blockMap) {
  return function(map, x, y, simData) {
    simData.census[censusStat] += 1;
    addCover(map, x, y, simData, blockMap, simData.budget[budgetEffect]);
  };
};


var policeStationFound = handleService('policeStationPop', 'policeEffect', 'policeStationMap');
var fireStationFound = handleService('fireStationPop', 'fireEffect', 'fireStationMap');


var EmergencyServices = {
  addCover: addCover,
  registerHandlers: function(mapScanner, repairManager) {
    mapScanner.addAction(POLICESTATION, policeStationFound);
    mapScanner.addAction(FIRESTATION, fireStationFound);
  }
};


export { EmergencyServices };
