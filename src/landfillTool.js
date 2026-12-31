/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { BaseTool } from './baseTool.js';
import { LANDFILL } from './giftTable.ts';
import { CHANNEL, DIRT, FIRSTRIVEDGE, LASTRIVEDGE, RIVER } from "./tileValues.ts";

/*
 * Turns water into land, 3 by 3 tiles at a time. Not in the original game: the city is given a few of these, see gifts.ts.
 *
 * All of it has to be water. Anything that was built on the water isn't accepted, and neither is the channel (CHANNEL),
 * nor a place that touches it, not even at a corner: ships look at the tiles around them, and may blow up if there is land
 * where they find no way to go on (see boatSprite.js). The water around it stays as it is: with new banks, which the bulldozer can clear, the land
 * would grow by more than the city was given.
 */
var LandfillTool = BaseTool.makeTool(function(map) {
  this.init(0, map, false);
  this.size = LANDFILL.size;
});


var canFill = function(tileValue) {
  return tileValue === RIVER || (tileValue >= FIRSTRIVEDGE && tileValue <= LASTRIVEDGE);
};


// Is there a channel in this square, which reaches one tile further than what would be filled?
LandfillTool.prototype.touchesChannel = function(x, y) {
  for (var tileY = y - 2; tileY < y + this.size; tileY++) {
    for (var tileX = x - 2; tileX < x + this.size; tileX++) {
      if (this._map.testBounds(tileX, tileY) && this._map.getTileValue(tileX, tileY) === CHANNEL)
        return true;
    }
  }

  return false;
};


// Takes the middle, as the tools for buildings do
LandfillTool.prototype.doTool = function(x, y, blockMaps) {
  this.result = this.TOOLRESULT_FAILED;

  if (this.touchesChannel(x, y))
    return;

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
