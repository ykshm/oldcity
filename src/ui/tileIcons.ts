/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { POLICESTATION, POWERPLANT, ROADS, RZB } from '../tileValues';

/*
 * The first (top left) tiles of the buildings that serve as icons. tileValues.ts names their centre tiles.
 */

export { ROADS };
export const RESBASE = RZB - 4 + 8 * 9; // A residential zone with some buildings
export const COALBASE = POWERPLANT - 5;
export const POLICESTBASE = POLICESTATION - 4;
