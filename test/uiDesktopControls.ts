/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { getDirection, getKeyAction } from "../src/ui/keyControls";
import { findNearestStep, findZoomSteps, WheelSteps } from "../src/ui/zoomSteps";

describe("the keys", () => {

    it("should move the map with the arrows and the letters around S", () => {
        expect(getDirection(["ArrowLeft"])).toEqual({x: -1, y: 0});
        expect(getDirection(["KeyW"])).toEqual({x: 0, y: -1});
        expect(getDirection(["KeyA", "ArrowLeft"])).toEqual({x: -1, y: 0});
        expect(getDirection(["KeyA", "KeyD"])).toEqual({x: 0, y: 0});
        const {x, y} = getDirection(["ArrowRight", "KeyS"]);
        expect(Math.hypot(x, y)).toBeCloseTo(1);
        expect(getDirection(["Space", "KeyB"])).toEqual({x: 0, y: 0});
    });

    it("should not move the map if that is turned off", () => {
        ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "KeyW", "KeyA", "KeyS", "KeyD"].forEach((code) => {
            expect(getKeyAction(code, true)).toMatchObject({type: "move"});
            expect(getKeyAction(code, false)).toBe(null);
        });
        expect(getKeyAction("KeyB", false)).not.toBe(null);
    });

    it("should have the tools of the original game", () => {
        expect(["KeyB", "KeyR", "KeyP", "KeyT"].map((code) => getKeyAction(code))).toEqual(
            ["bulldozer", "road", "wire", "rail"].map((tool) => ({tool, type: "hold"})));
        expect(getKeyAction("KeyX")).toEqual({by: 1, type: "step"});
        expect(getKeyAction("KeyZ")).toEqual({by: -1, type: "step"});
        expect(getKeyAction("Space")).toEqual({type: "grab"});
        expect(getKeyAction("Escape")).toEqual({type: "leave"});
    });

    it("should leave the others to the browser", () => {
        ["KeyC", "KeyQ", "Digit1", "Enter", "Tab", "F5"].forEach((code) =>
            expect(getKeyAction(code)).toBe(null));
    });
});

describe("the sizes of the map", () => {

    const sizes = (smallest: number, ratio: number) => findZoomSteps(smallest, 48, ratio).map(({tileSize}) => tileSize);

    it("should show each dot as large as the others", () => {
        expect(sizes(5, 1)).toEqual([5, 8, 16, 32, 48]);
        expect(sizes(5, 2)).toEqual([5, 8, 16, 32, 48]);
        [1, 1.25, 1.5, 1.75, 2, 2.5, 3].forEach((ratio) => {
            const steps = findZoomSteps(5, 48, ratio);
            steps.filter(({size}) => size !== null && size >= 1).forEach(({tileSize}) => {
                const scale = tileSize * ratio / 16;
                expect(scale).toBeCloseTo(Math.round(scale), 6);
                expect(tileSize).toBeLessThanOrEqual(48);
            });
            expect(steps.length).toBeGreaterThanOrEqual(4);
        });
    });

    it("should leave out those that differ little from the whole map, or are smaller", () => {
        expect(sizes(7.28, 1)).toEqual([7.28, 16, 32, 48]);
        expect(sizes(10.08, 1)).toEqual([10.08, 16, 32, 48]);
        expect(sizes(20, 1)).toEqual([20, 32, 48]);
    });

    it("should find the one that is nearest", () => {
        const steps = findZoomSteps(5, 48, 1);
        expect([1, 5, 6, 9, 15, 24, 27, 40, 100].map((size) => findNearestStep(steps, size))).toEqual(
            [0, 0, 0, 1, 2, 3, 3, 4, 4]);
    });
});

describe("the wheel", () => {

    const turn = (wheel: WheelSteps, timeStamp: number, deltaY: number, more: object = {}) =>
        wheel.turn({ctrlKey: false, deltaMode: 0, deltaY, timeStamp, ...more});

    it("should go one step with each notch", () => {
        const wheel = new WheelSteps();
        expect(turn(wheel, 1000, -100)).toBe(1);
        expect(turn(wheel, 1100, -100)).toBe(1);
        expect(turn(wheel, 1200, 120)).toBe(-1);
        expect(turn(wheel, 1300, 3, {deltaMode: 1})).toBe(-1);
        // With the page enlarged
        expect(turn(wheel, 1400, 66.7)).toBe(-1);
        expect(turn(wheel, 1500, 0)).toBe(0);
    });

    it("should gather the small turns of a trackpad", () => {
        const wheel = new WheelSteps();
        const steps: number[] = [];
        for (let time = 1000; time < 2000; time += 16) {
            steps.push(turn(wheel, time, -10));
        }
        const count = steps.filter((step) => step === 1).length;
        expect(count).toBeGreaterThanOrEqual(2);
        expect(count).toBeLessThanOrEqual(5);
        expect(steps.every((step) => step >= 0)).toBe(true);
    });

    it("should not race to the end with a fast swipe", () => {
        const wheel = new WheelSteps();
        let count = 0;
        for (let time = 1000; time < 1500; time += 16) {
            count += turn(wheel, time, time === 1000 ? 20 : 80);
        }
        expect(count).toBe(-2);
    });

    it("should take spreading two fingers for turning, in small pieces", () => {
        const wheel = new WheelSteps();
        let count = 0;
        for (let time = 1000; time < 1200; time += 16) {
            count += turn(wheel, time, -3, {ctrlKey: true});
        }
        expect(count).toBe(1);
    });
});
