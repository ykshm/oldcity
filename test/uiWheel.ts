/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { Camera } from "../src/ui/camera";
import { getWheelScale } from "../src/ui/wheel";

const PIXELS = 0;
const LINES = 1;
const PAGES = 2;

const turn = (deltaY: number, deltaMode = PIXELS, ctrlKey = false) => getWheelScale({ctrlKey, deltaMode, deltaY});

describe("the wheel", () => {

    describe("the scale", () => {
        it("should be 1.2 for a notch, whatever the unit", () => {
            expect(turn(-100)).toBeCloseTo(1.2);
            expect(turn(-3, LINES)).toBeCloseTo(1.2);
            expect(turn(-1, PAGES)).toBeCloseTo(1.2);
            expect(turn(100)).toBeCloseTo(1 / 1.2);
        });

        it("should depend only on how far the wheel turned, not on the number of events", () => {
            expect(Math.pow(turn(-4), 25)).toBeCloseTo(turn(-100));
            expect(turn(-300)).toBeCloseTo(Math.pow(1.2, 3));
            expect(turn(-70) * turn(70)).toBeCloseTo(1);
        });

        it("should follow the fingers when pinching on a trackpad", () => {
            expect(turn(-100 * Math.log(1.1), PIXELS, true)).toBeCloseTo(1.1);
            expect(turn(100 * Math.log(1.1), PIXELS, true)).toBeCloseTo(1 / 1.1);
        });

        it("should be the ordinary one for a real wheel with the Ctrl key", () => {
            expect(turn(-100, PIXELS, true)).toBeCloseTo(1.2);
            expect(turn(-3, LINES, true)).toBeCloseTo(1.2);
        });
    });

    describe("zooming the map", () => {
        const pointer = {x: 900, y: 250};
        let camera: Camera;

        beforeEach(() => {
            camera = new Camera(120, 100);
            camera.setViewport({width: 1280, height: 800, left: 0, top: 48, right: 1280, bottom: 736});
            camera.tileSize = 32;
            camera.centreOn(60, 50);
        });

        it("should keep the place under the pointer where it is", () => {
            const place = camera.screenToMap(pointer.x, pointer.y);
            for (const deltaY of [-100, -53, 100, 100, 7]) {
                const size = camera.tileSize;
                camera.zoomAt(pointer, turn(deltaY));
                expect(camera.tileSize).toBeCloseTo(size * turn(deltaY));
                expect(camera.screenToMap(pointer.x, pointer.y).x).toBeCloseTo(place.x);
                expect(camera.screenToMap(pointer.x, pointer.y).y).toBeCloseTo(place.y);
            }
        });

        it("should stop dead at the largest size", () => {
            const place = camera.screenToMap(pointer.x, pointer.y);
            camera.zoomAt(pointer, turn(-1000));
            const {x, y, tileSize} = camera;
            expect(tileSize).toBe(48);
            expect(camera.screenToMap(pointer.x, pointer.y).x).toBeCloseTo(place.x);
            camera.zoomAt({x: 10, y: 700}, turn(-100));
            expect(camera).toMatchObject({x, y, tileSize});
        });

        it("should stop dead at the smallest size, with the map in the middle", () => {
            camera.zoomAt(pointer, turn(3000));
            const {x, y, tileSize} = camera;
            expect(tileSize).toBe(camera.minTileSize);
            expect(camera.getCentre().x).toBeCloseTo(60);
            expect(camera.getCentre().y).toBeCloseTo(50);
            camera.zoomAt({x: 10, y: 700}, turn(100));
            expect(camera).toMatchObject({x, y, tileSize});
        });

        it("should never leave the limits of the map", () => {
            for (const corner of [{x: 0, y: 48}, {x: 1279, y: 735}, {x: 0, y: 735}]) {
                camera.tileSize = 48;
                camera.centreOn(corner.x === 0 ? 0 : 120, corner.y === 48 ? 0 : 100);
                for (const deltaY of [100, 100, 100, -100, 100, 100, 100, 100, 100, 100, 100, 100]) {
                    camera.zoomAt(corner, turn(deltaY));
                    expect(camera.isWithinRange).toBe(true);
                }
            }
        });
    });
});
