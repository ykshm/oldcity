/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { findEdges, getStrength } from "../src/ui/grid";

describe("the grid", () => {

    it("should have a line at every edge in view", () => {
        expect(findEdges(32, 0, 100, 120)).toEqual([0, 32, 64, 96]);
        expect(findEdges(32, 40, 100, 120)).toEqual([24, 56, 88]);
    });

    it("should end with the map", () => {
        expect(findEdges(32, -50, 100, 120)).toEqual([50, 82]);
        expect(findEdges(32, 60, 100, 3)).toEqual([4, 36]);
        expect(findEdges(32, 200, 100, 3)).toEqual([]);
    });

    it("should use whole pixels, as the map does", () => {
        expect(findEdges(25.3, 10, 100, 120)).toEqual([15, 41, 66, 91]);
    });

    it("should get fainter with smaller tiles, and disappear below 12px", () => {
        expect(getStrength(48)).toBe(1);
        expect(getStrength(24)).toBe(1);
        expect(getStrength(18)).toBeCloseTo(0.7);
        expect(getStrength(12)).toBeCloseTo(0.4);
        expect(getStrength(11.9)).toBe(0);
    });

});
