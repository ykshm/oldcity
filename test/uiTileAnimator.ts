/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { Preferences, preferences, TILE_RATES } from "../src/ui/preferences";
import { getPeriod, TileAnimator } from "../src/ui/tileAnimator";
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
        return map;
    };

    beforeEach(() => jest.useFakeTimers());
    afterEach(() => {
        jest.useRealTimers();
        preferences.tileRate = 5;
    });

    it("should show the same frames as the original", () => {
        const map = makeMap();
        const original = new AnimationManager(map, getPeriod(preferences.tileRate));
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

    it("should show five frames a second, unless told otherwise", () => {
        expect(new Preferences().tileRate).toBe(5);
    });

    it("should show as many frames a second as chosen, evenly, whatever the refresh rate", () => {
        for (const [framesPerSecond, rate] of [[2, 60], [3, 60], [4, 60], [5, 60], [6, 60], [10, 60],
                                                [2, 120], [5, 120], [8, 120], [10, 120], [5, 30], [10, 30]]) {
            preferences.tileRate = framesPerSecond;
            const animator = new TileAnimator(makeMap());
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
            expect(steps.length).toBe(10 * framesPerSecond);
            steps.slice(1).forEach((step, i) => expect(step - steps[i]).toBe(rate / framesPerSecond));
        }
    });

    it("should leave rubble when an explosion has run its course, soon whatever was chosen", () => {
        preferences.tileRate = TILE_RATES[0];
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
