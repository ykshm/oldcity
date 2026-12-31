/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { ANIMATION_PERIOD, TileAnimator } from "../src/ui/tileAnimator";
const { AnimationManager } = require("../src/animationManager.js");
const { GameMap } = require("../src/gameMap.js");

describe("tile animation on the new screen", () => {

    const ANIMATED = 0x0800;
    const ZONE = 0x0400;
    const POWERED = 0x8000;

    const makeMap = () => {
        const map = new GameMap(8, 4);
        map.setTile(0, 0, 80, ANIMATED);              // Traffic
        map.setTile(1, 0, 144, ANIMATED);
        map.setTile(2, 0, 56, ANIMATED);              // Fire
        map.setTile(3, 0, 621, ANIMATED);             // Its first frame doesn't recur
        map.setTile(4, 0, 833, ANIMATED);
        map.setTile(5, 0, 80, 0);                     // Would be animated, but isn't
        map.setTile(6, 0, 244, ZONE);                 // Without power
        map.setTile(7, 0, 244, ZONE | POWERED);
        map.setTile(0, 1, 1024, 0);                   // From here on, the values are above the flags
        map.setTile(1, 1, 1028, ZONE);
        map.setTile(2, 1, 1028, ZONE | POWERED);
        map.setTile(3, 1, 1087, ANIMATED);
        return map;
    };

    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    it("should show the same frames as the original", () => {
        const map = makeMap();
        const original = new AnimationManager(map, ANIMATION_PERIOD);
        const animator = new TileAnimator(map);

        for (let i = 0; i < 300; i++) {
            const now = 1e12 + i * 17;
            const isPaused = i > 100 && i < 150;
            jest.setSystemTime(now);

            const expected: number[] = map.getTileValuesForPainting(0, 0, 8, 4, []);
            original.getTiles(expected, 0, 0, 8, 4, isPaused);

            animator.advance(now, isPaused);
            const raw: number[] = map.getTileValuesForPainting(0, 0, 8, 4, []);
            const frames = raw.map((value, index) => animator.getFrame(value, index % 8, Math.floor(index / 8)));

            expect(frames).toEqual(expected);
        }
    });

    it("should show the pictures of values that don't fit below the flags", () => {
        const map = makeMap();
        const animator = new TileAnimator(map);
        const show = (now: number) => {
            animator.advance(now, false);
            return [0, 1, 2, 3].map((x) => animator.getFrame(map.getTile(x, 1).getRawValue(), x, 1));
        };
        // The one without power blinks
        const LIGHTNING = 827;
        expect(show(1000)).toEqual([1024, LIGHTNING, 1028, 1087]);
        expect(show(1600)).toEqual([1024, 1028, 1028, 1087]);
        expect(show(2200)).toEqual([1024, LIGHTNING, 1028, 1087]);
    });

    const expectFiveFramesASecond = (Animator: typeof TileAnimator, rate: number) => {
        const animator = new Animator(makeMap());
        const steps: number[] = [];
        let last = -1;
        for (let i = 1; i <= 10 * rate; i++) {
            // Refreshes are never exactly on time
            const now = 5000 + (i * 1000 + i % 3) / rate;
            animator.advance(now, false);
            const frame = animator.getFrame(80 | ANIMATED, 0, 0);
            if (frame !== last) {
                steps.push(i);
            }
            last = frame;
        }
        expect(steps.length).toBe(50);
        steps.slice(1).forEach((step, i) => expect(step - steps[i]).toBe(rate / 5));
    };

    it("should show five frames a second, evenly, whatever the refresh rate", () => {
        [30, 60, 120].forEach((rate) => expectFiveFramesASecond(TileAnimator, rate));
    });

    it("should ignore a speed that an earlier version has stored", () => {
        const getItem = () => '{"tileRate":10}';
        (global as any).window = {localStorage: {getItem}};
        try {
            jest.isolateModules(() => expectFiveFramesASecond(require("../src/ui/tileAnimator").TileAnimator, 60));
        } finally {
            delete (global as any).window;
        }
    });

    it("should leave rubble when an explosion has run its course, sooner than other tiles would take", () => {
        const map = new GameMap(1, 1);
        map.setTile(0, 0, 860, ANIMATED);
        const animator = new TileAnimator(map);

        for (let i = 0; i < 12; i++) {
            animator.advance(i * 100, false);
            animator.getFrame(map.getTile(0, 0).getRawValue(), 0, 0);
        }

        expect(map.getTileValue(0, 0)).toBeGreaterThanOrEqual(44);
        expect(map.getTileValue(0, 0)).toBeLessThanOrEqual(47);
    });
});
