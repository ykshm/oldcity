/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { Camera } from "../src/ui/camera";
import { CameraMover } from "../src/ui/cameraMover";
import { EDGE_SPEED, EdgeMove } from "../src/ui/edgeMove";
import { findStart } from "../src/ui/startBackdrop";

describe("the map at the edge", () => {

    const view = {width: 1000, height: 600};
    const middle = {x: 500, y: 300};
    const find = (x: number, y: number, start = middle) => {
        const edge = new EdgeMove();
        edge.begin(start, view);
        return edge.getDirection({x, y}, view);
    };

    it("should move towards the edge that the mouse is at", () => {
        expect(find(5, 300)).toEqual({x: -1, y: 0});
        expect(find(995, 300)).toEqual({x: 1, y: 0});
        expect(find(500, 5)).toEqual({x: 0, y: -1});
        expect(find(500, 595)).toEqual({x: 0, y: 1});
    });

    it("should begin 32 pixels from it", () => {
        expect(find(31, 300).x).toBe(-1);
        expect(find(32, 300).x).toBe(0);
        expect(find(967, 300).x).toBe(0);
        expect(find(968, 300).x).toBe(1);
        expect(find(500, 300)).toEqual({x: 0, y: 0});
    });

    it("should be no faster in a corner", () => {
        const {x, y} = find(999, 0);
        expect(x).toBeGreaterThan(0);
        expect(y).toBeLessThan(0);
        expect(Math.hypot(x, y)).toBeCloseTo(1);
    });

    it("should leave the map alone when somebody builds near the edge", () => {
        const edge = new EdgeMove();
        edge.begin({x: 980, y: 300}, view);
        [[980, 300], [985, 200], [970, 400]].forEach(([x, y]) =>
            expect(edge.getDirection({x, y}, view)).toEqual({x: 0, y: 0}));
        // Another edge is another matter
        expect(edge.getDirection({x: 980, y: 590}, view)).toEqual({x: 0, y: 1});
    });

    it("should move it once the mouse goes on towards that edge, or was away from it", () => {
        expect(find(988, 300, {x: 980, y: 300}).x).toBe(1);
        expect(find(12, 300, {x: 20, y: 300}).x).toBe(-1);
        const edge = new EdgeMove();
        edge.begin({x: 980, y: 300}, view);
        expect(edge.getDirection({x: 900, y: 300}, view).x).toBe(0);
        expect(edge.getDirection({x: 980, y: 300}, view).x).toBe(1);
        edge.begin({x: 980, y: 300}, view);
        expect(edge.getDirection({x: 980, y: 300}, view).x).toBe(0);
    });

    it("should move it as far in many short steps as in a few long ones, and slower than the keys", () => {
        const move = (steps: number, speed?: number) => {
            const camera = new Camera(120, 100, 16);
            camera.setViewport({bottom: 600, height: 600, left: 0, right: 1000, top: 0, width: 1000});
            camera.centreOn(60, 50);
            const {x} = camera;
            const mover = new CameraMover(camera);
            for (let i = 0; i < steps; i++) {
                mover.step(600 / steps, {x: 1, y: 0}, speed);
            }
            return camera.x - x;
        };
        expect(move(60, EDGE_SPEED)).toBeCloseTo(600 * EDGE_SPEED);
        expect(move(6, EDGE_SPEED)).toBeCloseTo(600 * EDGE_SPEED);
        expect(move(6, EDGE_SPEED)).toBeLessThan(move(6));
    });
});

describe("the map behind the first screen", () => {

    it("should have the place in the middle, but never leave anything empty", () => {
        expect(findStart(1900, 3840, 1280)).toBe(1260);
        expect(findStart(100, 3840, 1280)).toBe(0);
        expect(findStart(3800, 3840, 1280)).toBe(2560);
    });
});
