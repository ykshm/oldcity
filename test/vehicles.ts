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

        // Clear of everything else, and not about to measure anything
        const makePlane = () => {
            const plane = manager.makeSprite(S.SPRITE_AIRPLANE, 800, 800);
            plane.frame = 3;
            manager.spriteCycle = 5;
            return plane;
        };

        it("should go by the distance at the last time it chose a direction", () => {
            const plane = makePlane();
            plane.destX = 840;
            manager.lastDistance = 1000;
            const limits = playDice();

            // It passes the destination without noticing
            moveSprites(4);
            expect(limits).toEqual([]);
            expect(plane.destX).toBe(840);

            // Cycle 10 is the next time. After that, it chooses again in each step until it measures once more
            plane.destX = plane.x + 40;
            moveSprites(5);
            expect(limits.length).toBe(10);
            plane.destX = plane.x + 1000;
            moveSprites(5);
            expect(limits.length).toBe(10);
        });

        it("should choose where to go in its first step if nothing was measured before", () => {
            manager.generatePlane(40, 50);
            const limits = playDice();

            moveSprites();

            expect(limits.length).toBe(2);
        });

        it("should be misled by the distance that others have measured", () => {
            const plane = makePlane();
            plane.destX = plane.destY = 0;
            manager.lastDistance = 1000;
            const copter = manager.makeSprite(S.SPRITE_HELICOPTER, 200, 200);
            copter.destX = copter.x;
            copter.destY = copter.y + 10;
            const limits = playDice();

            // A helicopter measures in cycle 8, and comes first because it is newer
            moveSprites(2);
            expect(limits).toEqual([]);
            moveSprites(1);
            expect(limits.length).toBe(2);
        });

        it("should not hear of the distance of what comes after it until the next step", () => {
            const copter = manager.makeSprite(S.SPRITE_HELICOPTER, 200, 200);
            copter.destX = copter.x;
            copter.destY = copter.y + 10;
            makePlane();
            manager.lastDistance = 1000;
            const limits = playDice();

            moveSprites(3);
            expect(limits).toEqual([]);
            moveSprites(1);
            expect(limits.length).toBe(2);
        });

        it("should be misled by a monster as well", () => {
            makePlane();
            manager.lastDistance = 1000;
            const monster = manager.makeSprite(S.SPRITE_MONSTER, 200, 200);
            monster.destX = monster.destY = 205;
            const limits = playDice();

            moveSprites();

            expect(manager.lastDistance).toBeLessThan(60);
            expect(limits).toContain(2020);
        });

        it("should fly the same way with the same random numbers", () => {
            const fly = (seed: number) => {
                clearSky();
                seedRandom(seed);
                manager.spriteCycle = manager.lastDistance = 0;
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

    describe("a helicopter", () => {

        it.each([[0, 0, 48, 0], [1919, 1599, 1967, 1599]])(
            "should appear and choose where to go as in the original: %d, %d", (right, down, x, y) => {
                const limits = playDice(right, down);

                manager.generateCopter(40, 50);

                const copter = manager.getSprite(S.SPRITE_HELICOPTER);
                expect([copter.x, copter.y]).toEqual([40 * 16 + 48, 50 * 16 + 30]);
                expect([copter.destX, copter.destY]).toEqual([x, y]);
                expect(limits).toEqual([1919, 1599]);
            });

        it("should land where it does in the original", () => {
            const fly = (seed: number) => {
                clearSky();
                seedRandom(seed);
                manager.spriteCycle = manager.lastDistance = 0;
                manager.generateCopter(40, 50);
                const copter = manager.getSprite(S.SPRITE_HELICOPTER);
                const path: string[] = [];
                while (copter.frame !== 0 && path.length < 5000) {
                    moveSprites();
                    path.push([copter.x, copter.y, copter.frame].join());
                }
                // The place is 30 pixels to the west of where it has come from
                expect(Math.abs(copter.x - (40 * 16 + 18)) + Math.abs(copter.y - (50 * 16 + 30))).toBeLessThan(30);
                return path;
            };
            const first = fly(1);

            expect(first.length).toBeGreaterThan(1500);
            expect(fly(1)).toEqual(first);
            expect(fly(2)).not.toEqual(first);
        });
    });

    describe("a train", () => {

        // That is a population of a little over 400, as the player sees it
        it.each([[0, false], [11, false], [20, false], [21, true], [1000, true]])(
            "should need a city of a certain size: %d", (totalPop, comes) => {
                const limits = playDice();

                manager.generateTrain({totalPop}, 40, 50);

                // Small cities don't even roll the dice
                expect(limits).toEqual(comes ? [25] : []);
                expect(manager.getSprite(S.SPRITE_TRAIN) !== null).toBe(comes);
            });

        it("should come once in 26 times, and be the only one", () => {
            const limits = playDice(1, 25, 0);
            [false, false, true, true].forEach((comes) => {
                manager.generateTrain({totalPop: 21}, 40, 50);
                expect(manager.getSprite(S.SPRITE_TRAIN) !== null).toBe(comes);
            });
            expect(limits).toEqual([25, 25, 25]);
        });
    });

    describe("a monster", () => {

        it("should change its course instead of being joined by another one", () => {
            fill(T.RIVER);
            manager.makeMonster();
            expect(news.map(({subject}) => subject)).toEqual([modules.Messages.MONSTER_SIGHTED]);
            const monster = manager.getSprite(S.SPRITE_MONSTER);
            monster.count = 3;
            monster.flag = 1;
            const {frame, origX, origY, x, y} = monster;
            map.pollutionMaxX = 33;
            map.pollutionMaxY = 44;
            const sounds: string[] = [];
            modules.Messages.SPRITE_SOUNDS.forEach((message: string) =>
                manager.addEventListener(message, () => sounds.push(message)));
            const limits = playDice();

            manager.makeMonster();

            expect(manager.getSpriteList()).toEqual([monster]);
            expect(monster).toMatchObject({count: 1000, destX: 33 * 16, destY: 44 * 16, flag: 1, frame, origX, origY,
                                           soundCount: 1, x, y});
            expect(limits).toEqual([]);
            expect(news.length).toBe(1);
            expect(sounds).toEqual([]);
        });

        it("should be followed by another one only once it is gone", () => {
            fill(T.RIVER);
            manager.makeMonster();
            manager.getSprite(S.SPRITE_MONSTER).frame = 0;

            manager.makeMonster();

            expect(news.length).toBe(2);
            expect(manager.getSprite(S.SPRITE_MONSTER)).not.toBeNull();
        });
    });

    describe("a crash", () => {

        it.each(["SPRITE_AIRPLANE", "SPRITE_HELICOPTER", "SPRITE_SHIP", "SPRITE_TRAIN"])(
            "should be heard at once, and again when the explosion begins to move: %s", (type) => {
                const {SOUND_EXPLOSIONHIGH} = modules.Messages;
                const vehicle = manager.makeSprite(S[type], 800, 800);
                const heard: any[] = [];
                manager.addEventListener(SOUND_EXPLOSIONHIGH, ({sprite}: any) => heard.push(sprite));
                let crashes = 0;
                modules.Messages.CRASHES.forEach((message: string) => manager.addEventListener(message, () => {
                    // The news comes before the sound
                    expect(heard).toEqual([]);
                    crashes++;
                }));

                vehicle.explodeSprite();

                expect(crashes).toBe(1);
                expect(heard).toEqual([vehicle]);
                const explosion = manager.getSprite(S.SPRITE_EXPLOSION);
                // Explosions move in every other step
                moveSprites();
                expect(heard).toEqual([vehicle]);
                moveSprites();
                expect(heard).toEqual([vehicle, explosion]);
                moveSprites(20);
                expect(heard.length).toBe(2);
                expect(manager.getSpriteList()).toEqual([]);
            });

        it("should be heard twice for each of two aircraft that collide", () => {
            simulation.disasterManager.disastersEnabled = true;
            manager.makeSprite(S.SPRITE_AIRPLANE, 800, 800);
            manager.makeSprite(S.SPRITE_HELICOPTER, 800, 800);
            let count = 0;
            manager.addEventListener(modules.Messages.SOUND_EXPLOSIONHIGH, () => count++);

            moveSprites();
            expect(count).toBe(2);
            moveSprites(20);
            expect(count).toBe(4);
        });
    });
});
