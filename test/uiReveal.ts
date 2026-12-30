/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { Area, Camera } from "../src/ui/camera";
import { overlaps, placeLabel } from "../src/ui/labelLayout";
import { findRevealingPosition } from "../src/ui/reveal";

describe("moving the map to show what is marked", () => {

    const NOTICE = 52;
    const label = {height: 48, width: 150};
    const button: Area = {bottom: 530, left: 330, right: 378, top: 482};
    let camera: Camera;

    beforeEach(() => {
        camera = new Camera(120, 100);
        camera.setViewport({bottom: 600, height: 664, left: 0, right: 390, top: 48, width: 390});
        camera.bottomInset = 60;
        camera.tileSize = 32;
        camera.centreOn(60, 50);
    });

    const markAt = (screenX: number, screenY: number, size: number): Area => {
        const {x, y} = camera.screenToMap(screenX, screenY);
        const [left, top] = [Math.floor(x), Math.floor(y)];
        return {bottom: top + size, left, right: left + size, top};
    };

    it("should leave the map alone if everything can be seen", () => {
        expect(findRevealingPosition(camera, markAt(180, 250, 3), label, [button], NOTICE)).toEqual({x: camera.x, y: camera.y});
    });

    it("should clear the bars, the button and the announcement from anywhere on the screen", () => {
        for (const size of [1, 3, 4, 6]) {
            for (let x = 5; x < 390; x += 32) {
                for (let y = 55; y < 540; y += 32) {
                    const mark = markAt(x, y, size);
                    const to = findRevealingPosition(camera, mark, label, [button], NOTICE);
                    const box = {bottom: mark.bottom * 32 - to.y, left: mark.left * 32 - to.x,
                                 right: mark.right * 32 - to.x, top: mark.top * 32 - to.y};
                    expect(box.left).toBeGreaterThanOrEqual(0);
                    expect(box.right).toBeLessThanOrEqual(390);
                    expect(box.top).toBeGreaterThanOrEqual(48 + NOTICE);
                    expect(box.bottom).toBeLessThanOrEqual(540);
                    expect(overlaps(box, button)).toBe(false);

                    const {left, top} = placeLabel(label, [box], {bottom: 540, left: 0, right: 390, top: 48 + NOTICE}, [button]);
                    const area = {bottom: top + label.height, left, right: left + label.width, top};
                    expect(overlaps(area, box) || overlaps(area, button)).toBe(false);
                }
            }
        }
    });

    it("should stay within the limits of the map", () => {
        for (const [x, y] of [[0, 0], [119, 0], [0, 99], [119, 99]]) {
            camera.centreOn(x, y);
            const to = findRevealingPosition(camera, {bottom: y + 1, left: x, right: x + 1, top: y}, label, [button], NOTICE);
            expect(to.x).toBeGreaterThanOrEqual(camera.rangeX().min);
            expect(to.x).toBeLessThanOrEqual(camera.rangeX().max);
            expect(to.y).toBeGreaterThanOrEqual(camera.rangeY().min);
            expect(to.y).toBeLessThanOrEqual(camera.rangeY().max);
        }
    });

});
