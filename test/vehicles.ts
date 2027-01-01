/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

// The rules are those of the original game, see docs/simulation-fixes.md

describe("vehicles and monsters", () => {

    const WIDTH = 120;
    const HEIGHT = 100;

    // The modules are untyped Javascript, hence the "any"
    let modules: any;
    let T: any;
    let F: any;
    let S: any;
    let map: any;
    let simulation: any;
    let manager: any;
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
        S = require("../src/spriteConstants");
        map = new modules.GameMap(WIDTH, HEIGHT);
        fill(T.DIRT);
        simulation = new modules.Simulation(map, modules.Simulation.LEVEL_EASY, modules.Simulation.SPEED_MED, null);
        manager = simulation.spriteManager;
        news = [];
        simulation.addEventListener(modules.Messages.FRONT_END_MESSAGE, (message: any) => news.push(message));
    });

    afterEach(() => jest.restoreAllMocks());

    const fill = (value: number) => {
        for (let y = 0; y < HEIGHT; y++) {
            for (let x = 0; x < WIDTH; x++) {
                map.setTile(x, y, value, 0);
            }
        }
    };

    // Returns the limits of the random numbers that are asked for, in order. Without rolls, they are all 0
    const playDice = (...rolls: number[]) => {
        const limits: number[] = [];
        jest.spyOn(modules.Random, "getRandom").mockImplementation(((max: number) => {
            limits.push(max);
            return rolls.shift() || 0;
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

    const moveSprites = (steps = 1) => {
        for (let i = 0; i < steps; i++) {
            manager.moveObjects(simulation._constructSimData());
        }
    };

    const clearSky = () => manager.spriteList = [];

    describe("an airplane", () => {

        // In pixels from the corner of the airport's centre
        it.each([[10, 20, 96, 28], [97, 5, 96, 28], [98, 5, -52, 28], [117, 95, -52, 28]])(
            "should appear where it does in the original: %d, %d", (x, y, right, down) => {
                const limits = playDice();
                manager.generatePlane(x, y);

                const plane = manager.getSprite(S.SPRITE_AIRPLANE);
                expect([plane.x, plane.y]).toEqual([x * 16 + right, y * 16 + down]);
                // Not enough room in the east: it is in the air at once, and heads west
                const isEast = right < 0;
                expect(plane.frame).toBe(isEast ? 7 : 11);
                expect([plane.destX, plane.destY]).toEqual([plane.x + (isEast ? -200 : 200), plane.y]);
                expect(limits).toEqual([]);
            });

        it("should come from an airport with power", () => {
            map.putZone(40, 50, T.AIRPORT, 6);
            map.addTileFlags(40, 50, F.POWERBIT);
            jest.spyOn(simulation._powerManager, "setTilePower").mockReturnValue(undefined);
            const limits = playDice(0);

            simulation._mapScanner.mapScan(0, WIDTH, simulation._constructSimData());

            const plane = manager.getSprite(S.SPRITE_AIRPLANE);
            expect([plane.x, plane.y]).toEqual([40 * 16 + 96, 50 * 16 + 28]);
            expect(limits[0]).toBe(5);
        });

        it.each([[0, 0, -2, -34], [2020, 1700, 2018, 1666]])(
            "should choose where to go from the map and its surroundings: %d, %d", (right, down, x, y) => {
                manager.generatePlane(40, 50);
                const plane = manager.getSprite(S.SPRITE_AIRPLANE);
                plane.destX = plane.x;
                plane.destY = plane.y;
                const limits = playDice(right, down);

                moveSprites();

                expect(limits).toEqual([2020, 1700]);
                expect([plane.destX, plane.destY]).toEqual([x, y]);
            });

        it("should fly the same way with the same random numbers", () => {
            const fly = (seed: number) => {
                clearSky();
                seedRandom(seed);
                manager.spriteCycle = 0;
                manager.generatePlane(20, 50);
                const plane = manager.getSprite(S.SPRITE_AIRPLANE);
                const path: string[] = [];
                while (plane.frame !== 0 && path.length < 1000) {
                    moveSprites();
                    path.push([plane.x, plane.y, plane.frame].join());
                }
                return path;
            };
            const first = fly(1);

            expect(new Set(first).size).toBeGreaterThan(100);
            expect(fly(1)).toEqual(first);
            expect(fly(2)).not.toEqual(first);
        });
    });
});
