/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { Shake } from "../src/ui/shake";

describe("the shaking of the map", () => {

    const still = {x: 0, y: 0};

    it("should not happen by itself", () => {
        const shake = new Shake(() => true);
        expect(shake.advance(5000)).toBe(false);
        expect(shake.getOffset(5000)).toEqual(still);
    });

    it("should be small, fade, and last a second", () => {
        const shake = new Shake(() => true);
        shake.begin(5000);

        const sizes: number[] = [];
        for (let time = 0; time < 1000; time += 10) {
            expect(shake.advance(5000 + time)).toBe(true);
            const {x, y} = shake.getOffset(5000 + time);
            sizes.push(Math.max(Math.abs(x), Math.abs(y)));
        }
        expect(Math.max(...sizes)).toBeGreaterThan(4);
        expect(Math.max(...sizes)).toBeLessThanOrEqual(6);
        expect(Math.max(...sizes.slice(80))).toBeLessThan(1.3);
        expect(shake.getOffset(6000)).toEqual(still);
    });

    it("should have the map painted once more in its place", () => {
        const shake = new Shake(() => true);
        shake.begin(5000);
        shake.advance(5990);
        expect(shake.advance(6010)).toBe(true);
        expect(shake.getOffset(6010)).toEqual(still);
        expect(shake.advance(6030)).toBe(false);
    });

    it("should start again with another earthquake", () => {
        const shake = new Shake(() => true);
        shake.begin(5000);
        shake.begin(5900);
        expect(shake.advance(6800)).toBe(true);
        expect(shake.advance(6900)).toBe(true);
        expect(shake.advance(6920)).toBe(false);
    });

    it("should not happen to those who prefer less motion", () => {
        const shake = new Shake(() => false);
        shake.begin(5000);
        expect(shake.advance(5010)).toBe(false);
        expect(shake.getOffset(5010)).toEqual(still);
    });
});
