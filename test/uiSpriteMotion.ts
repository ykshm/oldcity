/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { SpriteMotion } from "../src/ui/spriteMotion";

describe("the motion of vehicles on the screen", () => {

    const HALF_SPEED = 1000 / 30;
    const REFRESH = 1000 / 60;
    const makeSprite = (x: number, y: number) => ({frame: 1, type: 1, width: 32, x, xOffset: -16, y, yOffset: -16});

    // Refreshes the screen, and moves the sprite whenever it's time
    const run = (motion: SpriteMotion, sprite: any, elapsed: number, move: () => void, interval = HALF_SPEED) => {
        const steps = motion.countSteps(elapsed, interval);
        for (let i = 0; i < steps; i++) {
            motion.remember([sprite]);
            move();
        }
        return motion.place([sprite])[0];
    };

    it("should take as many steps a second as asked for, whatever the refresh rate", () => {
        [[30, 30], [60, 30], [120, 30], [60, 15], [120, 15], [30, 15]].forEach(([rate, expected]) => {
            const motion = new SpriteMotion();
            let steps = 0;
            for (let i = 0; i < 10 * rate; i++) {
                steps += motion.countSteps(1000 / rate, 1000 / expected);
            }
            expect(steps).toBe(10 * expected);
        });
    });

    it("should take a step at every other refresh, even if refreshes aren't exactly on time", () => {
        const motion = new SpriteMotion();
        const steps: number[] = [];
        for (let i = 0; i < 600; i++) {
            steps.push(motion.countSteps(REFRESH + (i % 3 - 1), HALF_SPEED));
        }
        steps.forEach((count, i) => expect(count).toBe(i % 2));
    });

    it("should not catch up with a long interruption", () => {
        expect(new SpriteMotion().countSteps(10000, HALF_SPEED)).toBe(4);
    });

    it("should show places in between, at a steady speed", () => {
        const motion = new SpriteMotion();
        const sprite = makeSprite(100, 50);
        const shown: number[] = [];
        for (let i = 0; i < 8; i++) {
            shown.push(run(motion, sprite, REFRESH, () => { sprite.x += 4; }).x);
        }
        expect(shown[1]).toBeCloseTo(100);
        shown.slice(2).forEach((x, i) => expect(x - shown[i + 1]).toBeCloseTo(2));
        // The simulation's own idea of where it is stays as it is
        expect(sprite.x).toBe(116);
    });

    it("should go around corners, not cut them", () => {
        const motion = new SpriteMotion();
        const sprite = makeSprite(0, 0);
        let step = 0;
        // Four steps east, then south
        for (let i = 0; i < 64; i++) {
            const {x, y} = run(motion, sprite, REFRESH / 2, () => {
                step++;
                if (step <= 4) { sprite.x += 4; } else { sprite.y += 4; }
            });
            expect(y === 0 || x === 16).toBe(true);
        }
        expect(sprite.y).toBe(48);
    });

    it("should change the picture halfway", () => {
        const motion = new SpriteMotion();
        const sprite = makeSprite(0, 0);
        const move = () => { sprite.x += 4; sprite.frame++; };
        const shown = [1, 2, 3, 4].map(() => run(motion, sprite, REFRESH, move).frame);
        expect(shown).toEqual([1, 1, 2, 2]);
    });

    it("should show what appears or jumps where it is", () => {
        const motion = new SpriteMotion();
        const sprite = makeSprite(0, 0);
        expect(motion.place([sprite])[0]).toBe(sprite);

        run(motion, sprite, REFRESH, () => undefined);
        expect(run(motion, sprite, REFRESH, () => { sprite.x += 17; }).x).toBe(17);

        const other = makeSprite(500, 500);
        expect(motion.place([other])[0]).toBe(other);
    });

    it("should not make anything jump when the speed changes", () => {
        const motion = new SpriteMotion();
        const sprite = makeSprite(0, 0);
        const move = () => { sprite.x += 4; };
        let last = run(motion, sprite, REFRESH, move).x;
        for (let i = 0; i < 40; i++) {
            const {x} = run(motion, sprite, REFRESH, move, i % 7 < 4 ? HALF_SPEED : 2 * HALF_SPEED);
            expect(x - last).toBeGreaterThanOrEqual(0);
            expect(x - last).toBeLessThanOrEqual(2.001);
            last = x;
        }
    });
});
