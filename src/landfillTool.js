/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { BaseTool } from './baseTool.js';
import { LANDFILL } from './giftTable.ts';
import { DIRT, FIRSTRIVEDGE, LASTRIVEDGE, RIVER } from "./tileValues.ts";

/*
 * Turns water into land, 3 by 3 tiles at a time. Not in the original game: the city is given a few of these, see gifts.ts.
 *
 * All of it has to be water. The channel (CHANNEL) isn't accepted, as ships that lose it blow up, and neither is anything
 * that was built on the water. The water around it stays as it is: with new banks, which the bulldozer can clear, the land
 * would grow by more than the city was given.
 */
var LandfillTool = BaseTool.makeTool(function(map) {
  this.init(0, map, false);
  this.size = LANDFILL.size;
});


var canFill = function(tileValue) {
  return tileValue === RIVER || (tileValue >= FIRSTRIVEDGE && tileValue <= LASTRIVEDGE);
};


// Takes the middle, as the tools for buildings do
LandfillTool.prototype.doTool = function(x, y, blockMaps) {
  this.result = this.TOOLRESULT_FAILED;

  for (var tileY = y - 1; tileY < y - 1 + this.size; tileY++) {
    for (var tileX = x - 1; tileX < x - 1 + this.size; tileX++) {
      if (!this._map.testBounds(tileX, tileY) || !canFill(this._worldEffects.getTileValue(tileX, tileY))) {
        this.clear();
        return;
      }
      this._worldEffects.setTile(tileX, tileY, DIRT);
    }
  }

  this.result = this.TOOLRESULT_OK;
};


export { LandfillTool };
