/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

const { GameMap } = require("../src/gameMap.js");
const { Simulation } = require("../src/simulation.js");

describe("the speeds", () => {

    beforeEach(() => {
        (global as any).window = {};
        jest.useFakeTimers();
    });
    afterEach(() => {
        jest.useRealTimers();
        delete (global as any).window;
    });

    it("should be the same for the clock on the screen as for the simulation", () => {
        const {SPEEDS, STEP_INTERVALS} = require("../src/ui/city");
        expect(SPEEDS.map((speed: number) => STEP_INTERVALS[speed])).toEqual([333, 100, 33]);

        SPEEDS.forEach((speed: number) => {
            const simulation = new Simulation(new GameMap(120, 100), Simulation.LEVEL_EASY, speed, null);
            simulation.simTick();
            const phase = simulation._phaseCycle;
            jest.advanceTimersByTime(STEP_INTERVALS[speed] - 1);
            simulation.simTick();
            expect(simulation._phaseCycle).toBe(phase);
            jest.advanceTimersByTime(1);
            simulation.simTick();
            expect(simulation._phaseCycle).toBe(phase + 1);
        });
    });
});
