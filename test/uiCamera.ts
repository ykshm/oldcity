/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { Camera } from "../src/ui/camera";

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

    describe("holding a place under the fingers", () => {
        it("should keep it there while the size changes", () => {
            const place = camera.screenToMap(100, 200);
            camera.hold(place, {x: 130, y: 260}, 40);
            expect(camera.tileSize).toBe(40);
            expect(camera.screenToMap(130, 260).x).toBeCloseTo(place.x);
            expect(camera.screenToMap(130, 260).y).toBeCloseTo(place.y);
        });

        it("should stop dead at the edges of the map", () => {
            camera.centreOn(0, 0);
            const {x, y} = camera;
            const place = camera.screenToMap(100, 200);
            camera.hold(place, {x: 300, y: 500}, 32);
            expect(camera).toMatchObject({x, y, tileSize: 32});
            camera.hold(place, {x: 100, y: 200}, 32);
            expect(camera).toMatchObject({x, y});
        });

        it("should stop dead at the smallest size, with the map in the middle", () => {
            const place = camera.screenToMap(100, 200);
            camera.hold(place, {x: 100, y: 200}, 0.1);
            const {x, y, tileSize} = camera;
            expect(tileSize).toBe(camera.minTileSize);
            expect(camera.getCentre().x).toBeCloseTo(60);
            expect(camera.getCentre().y).toBeCloseTo(50);
            for (const [dx, dy, size] of [[1, -3, 0.2], [-40, 60, 1], [5, 5, 3]]) {
                camera.hold(place, {x: 100 + dx, y: 200 + dy}, size);
                expect(camera).toMatchObject({x, y, tileSize});
            }
        });

        it("should stop dead at the largest size", () => {
            const place = camera.screenToMap(100, 200);
            camera.hold(place, {x: 100, y: 200}, 60);
            const {x, y} = camera;
            camera.hold(place, {x: 100, y: 200}, 90);
            expect(camera).toMatchObject({x, y, tileSize: 48});
        });

        it("should find everything where it was after going past a limit and back", () => {
            const {x, y} = camera;
            const place = camera.screenToMap(100, 200);
            camera.hold(place, {x: 390, y: 10}, 1);
            camera.hold(place, {x: 100, y: 200}, 32);
            expect(camera.x).toBeCloseTo(x);
            expect(camera.y).toBeCloseTo(y);
        });

        it("should never be out of range, whatever the size", () => {
            for (const corner of [{x: 0, y: 0}, {x: 390, y: 664}, {x: 10, y: 600}]) {
                camera.tileSize = 32;
                camera.centreOn(60, 50);
                const place = camera.screenToMap(corner.x, corner.y);
                for (let size = 48; size > 1; size -= 0.5) {
                    camera.hold(place, corner, size);
                    expect(camera.isWithinRange).toBe(true);
                }
            }
        });

        it("should not jump if the map was stopped beyond its limits, but go no further", () => {
            camera.x = camera.rangeX().max + 50;
            const start = camera.x;
            const place = camera.screenToMap(200, 300);
            camera.hold(place, {x: 180, y: 300}, 32);
            expect(camera.x).toBe(start);
            camera.hold(place, {x: 220, y: 300}, 32);
            expect(camera.x).toBeCloseTo(start - 20);
        });
    });
});
