/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { Camera, withoutResistance, withResistance } from "../src/ui/camera";

describe("the camera", () => {

    const portrait = {width: 390, height: 664, left: 0, top: 48, right: 390, bottom: 600};
    const landscape = {width: 750, height: 342, left: 47, top: 48, right: 703, bottom: 294};

    let camera: Camera;

    beforeEach(() => {
        camera = new Camera(120, 100);
        camera.setViewport(portrait);
        camera.tileSize = 32;
        camera.centreOn(60, 50);
    });

    it("should convert between the screen and the map", () => {
        expect(camera.screenToMap(195, 324)).toEqual({x: 60, y: 50});
        expect(camera.screenToMap(195 + 32, 324 - 16)).toEqual({x: 61, y: 49.5});
    });

    it("should limit the size between the whole map and 48px", () => {
        expect(camera.minTileSize).toBeCloseTo(390 / 120);
        expect(camera.clampTileSize(1)).toBe(camera.minTileSize);
        expect(camera.clampTileSize(100)).toBe(48);
    });

    it("should let each edge of the map clear the bars", () => {
        camera.centreOn(0, 0);
        expect(-camera.x).toBeGreaterThanOrEqual(portrait.left);
        expect(-camera.y).toBeGreaterThanOrEqual(portrait.top);

        camera.centreOn(120, 100);
        expect(120 * 32 - camera.x).toBeLessThanOrEqual(portrait.right);
        expect(100 * 32 - camera.y).toBeLessThanOrEqual(portrait.bottom);
    });

    it("should keep a map smaller than the screen in the middle", () => {
        camera.tileSize = camera.minTileSize;
        camera.centreOn(0, 0);
        expect(camera.getCentre().x).toBeCloseTo(60);
        expect(camera.getCentre().y).toBeCloseTo(50);
    });

    it("should have limits that change gradually with the size", () => {
        const fits = (600 - 48) / 100;
        const smaller = camera.rangeY(fits - 0.0001);
        const larger = camera.rangeY(fits + 0.0001);
        expect(larger.min).toBeCloseTo(smaller.min, 1);
        expect(larger.max).toBeCloseTo(smaller.max, 1);
    });

    it("should keep the same place in the middle when the screen is rotated", () => {
        camera.centreOn(40, 30);
        camera.setViewport(landscape);
        expect(camera.getCentre().x).toBeCloseTo(40);
        expect(camera.getCentre().y).toBeCloseTo(30);
        expect(camera.tileSize).toBe(32);
    });

    it("should keep showing the whole map when the screen is rotated", () => {
        camera.tileSize = camera.minTileSize;
        camera.setViewport(landscape);
        expect(camera.tileSize).toBeCloseTo((294 - 48) / 100);
    });

    it("should resist only beyond the limits, and never more than the finger moves", () => {
        const range = {min: 0, max: 100};
        expect(withResistance(50, range, 400)).toBe(50);
        expect(withResistance(160, range, 400)).toBeGreaterThan(100);
        expect(withResistance(160, range, 400)).toBeLessThan(160);
        expect(withResistance(-60, range, 400)).toBeGreaterThan(-60);

        for (const position of [-300, -10, 50, 130, 900]) {
            expect(withoutResistance(withResistance(position, range, 400), range, 400)).toBeCloseTo(position);
        }
    });
});
