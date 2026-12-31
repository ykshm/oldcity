/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

// The rules are those of the original game, see docs/simulation-fixes.md

describe("fires", () => {

    const WIDTH = 120;
    const HEIGHT = 100;

    // The modules are untyped Javascript, hence the "any"
    let modules: any;
    let T: any;
    let F: any;
    let map: any;
    let simulation: any;
    let news: any[];

    beforeEach(() => {
        jest.resetModules();
        modules = {
            ...require("../src/gameMap.js"),
            ...require("../src/simulation.js"),
            Messages: require("../src/messages"),
            ...require("../src/random"),
        };
        T = require("../src/tileValues");
        F = require("../src/tileFlags");
        map = new modules.GameMap(WIDTH, HEIGHT);
        fill(T.DIRT, 0);
        simulation = new modules.Simulation(map, modules.Simulation.LEVEL_EASY, modules.Simulation.SPEED_MED, null);
        news = [];
        simulation.addEventListener(modules.Messages.FRONT_END_MESSAGE, (message: any) => news.push(message));
    });

    afterEach(() => jest.restoreAllMocks());

    const forEachTile = (action: (x: number, y: number) => void) => {
        for (let y = 0; y < HEIGHT; y++) {
            for (let x = 0; x < WIDTH; x++) {
                action(x, y);
            }
        }
    };

    const fill = (value: number, flags: number) => forEachTile((x, y) => map.setTile(x, y, value, flags));

    const isFire = (value: number) => value >= T.FIRE && value <= T.LASTFIRE;

    const getFires = () => {
        const fires: Array<{x: number, y: number, value: number}> = [];
        forEachTile((x, y) => {
            const value = map.getTileValue(x, y);
            if (isFire(value)) {
                fires.push({x, y, value});
            }
        });
        return fires;
    };

    // Every place that is asked for is the given one, and every fire gets the given picture. Returns the limits of the
    // random numbers that are asked for, in order
    const playDice = (x: number, y: number, picture: number = 0) => {
        const limits: any[] = [];
        jest.spyOn(modules.Random, "getRandom").mockImplementation(((max: number) => {
            limits.push(max);
            return max === WIDTH - 1 ? x : y;
        }) as any);
        jest.spyOn(modules.Random, "getRandom16").mockImplementation((() => {
            limits.push("16 bits");
            return picture;
        }) as any);
        return limits;
    };

    const seedRandom = (seed: number) => {
        let state = seed;
        jest.spyOn(Math, "random").mockImplementation(() => {
            state = (Math.imul(state, 1103515245) + 12345) & 0x7fffffff;
            return state / 0x80000000;
        });
    };

    const burns = (start: () => void, value: number, flags: number) => {
        map.setTile(5, 7, value, flags);
        playDice(5, 7);
        news.length = 0;
        start();
        const isBurning = map.getTile(5, 7).getRawValue() === F.packValue(T.FIRE) + F.ANIMBIT;
        jest.restoreAllMocks();
        expect(isBurning || map.getTile(5, 7).getRawValue() === F.packValue(value) + flags).toBe(true);
        expect(news.map(({subject}) => subject)).toEqual(isBurning ? [modules.Messages.FIRE_REPORTED] : []);
        return isBurning;
    };

    describe("at random", () => {
        const start = () => simulation.disasterManager.setFire();

        it("should only burn buildings, and not the middle of a zone", () => {
            const {findGiftByTile} = require("../src/giftTable");
            for (let value = 0; value < T.TILE_COUNT; value++) {
                const isBuilding = value > T.LHTHR && value < T.LASTZONE || findGiftByTile(value) !== null;
                expect(burns(start, value, F.BLBNBIT)).toBe(isBuilding);
                expect(burns(start, value, F.BLBNBIT | F.ZONEBIT)).toBe(false);
            }
        });

        it("should not burn woods, roads, wires or railways", () => {
            [T.WOODS_LOW, T.LASTTREE, T.WOODS, T.WOODS5, T.ROADS, T.LHPOWER, T.LHRAIL, T.FREEZ + 1].forEach((value) =>
                expect(burns(start, value, F.BLBNCNBIT)).toBe(false));
            expect(burns(start, T.LHTHR + 1, F.BLBNCNBIT)).toBe(true);
        });

        it("should try one place only, and choose a picture only if there is a fire", () => {
            let limits = playDice(5, 7);
            start();
            expect(limits).toEqual([WIDTH - 1, HEIGHT - 1]);
            jest.restoreAllMocks();

            fill(T.HOUSE + 1, F.BLBNCNBIT);
            limits = playDice(5, 7);
            start();
            expect(limits).toEqual([WIDTH - 1, HEIGHT - 1, "16 bits"]);
        });

        it("should be the same again with the same random numbers", () => {
            const play = (seed: number) => {
                fill(T.HOUSE + 1, F.BLBNCNBIT);
                seedRandom(seed);
                start();
                return getFires();
            };
            const first = play(1);

            expect(first.length).toBe(1);
            expect(play(1)).toEqual(first);
            expect(play(2)).not.toEqual(first);
        });
    });
});
