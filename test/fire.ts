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

    describe("started by the player", () => {
        const start = () => simulation.disasterManager.makeFire();

        it("should only burn what is marked as combustible, and not the middle of a zone", () => {
            const {findGiftByTile} = require("../src/giftTable");
            for (let value = 0; value < T.TILE_COUNT; value++) {
                const isInRange = value > T.TREEBASE && value < T.LASTZONE || findGiftByTile(value) !== null;
                expect(burns(start, value, F.BURNBIT)).toBe(isInRange);
                expect(burns(start, value, F.ALLBITS & ~F.BURNBIT & ~F.ZONEBIT)).toBe(false);
                expect(burns(start, value, F.BURNBIT | F.ZONEBIT)).toBe(false);
            }
        });

        it("should burn woods and roads, but not rubble, floods, radiation or fires", () => {
            [T.WOODS, T.ROADS].forEach((value) => expect(burns(start, value, F.BLBNBIT)).toBe(true));
            // The flags are those that the game gives them
            [[T.RUBBLE, F.BULLBIT], [T.FLOOD, 0], [T.RADTILE, 0]].forEach(([value, flags]) =>
                expect(burns(start, value, flags)).toBe(false));

            map.setTile(5, 7, T.FIRE + 3, F.ANIMBIT);
            playDice(5, 7);
            start();
            expect(map.getTileValue(5, 7)).toBe(T.FIRE + 3);
            expect(news).toEqual([]);
        });

        it("should try 40 places at most, and stop at the first fire", () => {
            let limits = playDice(5, 7);
            start();
            expect(limits.length).toBe(2 * 40);
            jest.restoreAllMocks();

            fill(T.WOODS, F.BLBNBIT);
            limits = playDice(5, 7);
            start();
            expect(limits).toEqual([WIDTH - 1, HEIGHT - 1, "16 bits"]);
            expect(getFires().length).toBe(1);
        });

        it("should be the same again with the same random numbers", () => {
            const play = (seed: number) => {
                // Half of the map is rubble
                forEachTile((x, y) => map.setTile(x, y, x % 2 ? T.WOODS : T.RUBBLE, x % 2 ? F.BLBNBIT : F.BULLBIT));
                seedRandom(seed);
                start();
                return getFires();
            };
            const first = play(1);

            expect(first.length).toBe(1);
            expect(first[0].x % 2).toBe(1);
            expect(play(1)).toEqual(first);
            expect(play(2)).not.toEqual(first);
        });
    });

    describe("their pictures", () => {
        // Which of the pictures come up, for each roll of the dice
        const picturesOf = (start: () => void) => {
            const pictures: number[] = [];
            for (let roll = 0xfff0; roll <= 0xffff; roll++) {
                fill(T.HOUSE + 1, F.BLBNCNBIT);
                playDice(50, 50, roll);
                start();
                jest.restoreAllMocks();
                const values = getFires().map(({value}) => value);
                expect(values.length).toBeGreaterThan(0);
                values.forEach((value) => expect(value).toBe(values[0]));
                expect(map.getTile(getFires()[0].x, getFires()[0].y).isAnimated()).toBe(true);
                pictures.push(values[0] - T.FIRE);
            }
            return pictures;
        };
        const EIGHT = [0, 1, 2, 3, 4, 5, 6, 7, 0, 1, 2, 3, 4, 5, 6, 7];
        const FOUR = [0, 1, 2, 3, 0, 1, 2, 3, 0, 1, 2, 3, 0, 1, 2, 3];

        it("should be any of eight when they are disasters of their own", () => {
            const {disasterManager} = simulation;
            expect(picturesOf(() => disasterManager.setFire())).toEqual(EIGHT);
            expect(picturesOf(() => disasterManager.makeFire())).toEqual(EIGHT);
        });

        it("should be one of the first four when they spread, or follow an explosion or a meltdown", () => {
            const {MiscTiles} = require("../src/miscTiles.js");
            const {ExplosionSprite} = require("../src/explosionSprite.js");
            const {TileUtils} = require("../src/tileUtils.js");
            const actions: any[] = [];
            MiscTiles.registerHandlers({addAction: (criterion: any, action: any) => actions.push({criterion, action})});
            const {action} = actions.filter(({criterion}) => criterion === TileUtils.isFire)[0];

            // The dice let a fire spread if the lowest bits are 0, so the picture can't be chosen by the same roll
            for (let picture = 0; picture < 8; picture++) {
                fill(T.HOUSE + 1, F.BLBNCNBIT);
                map.setTile(50, 50, T.LASTFIRE, F.ANIMBIT);
                const rolls = [0, 0, picture, 1, 1, 1];
                jest.spyOn(modules.Random, "getRandom16").mockImplementation((() => rolls.shift()) as any);
                const chance = jest.spyOn(modules.Random, "getChance")
                    .mockImplementation(((mask: number) => (modules.Random.getRandom16() & mask) === 0) as any);
                jest.spyOn(modules.Random, "getRandom").mockReturnValue(1 as any);
                action(map, 50, 50, simulation._constructSimData());
                expect(chance).toHaveBeenCalledTimes(4);
                expect(rolls).toEqual([]);
                expect(map.getTileValue(49, 50)).toBe(T.FIRE + (picture & 3));
                expect(map.getTileValue(50, 50)).toBe(T.LASTFIRE);
                jest.restoreAllMocks();
            }

            const explosion = new ExplosionSprite(map, simulation.spriteManager, 0, 0);
            expect(picturesOf(() => explosion.startFire(50 * 16, 50 * 16))).toEqual(FOUR);
            expect(picturesOf(() => {
                jest.spyOn(simulation.spriteManager, "makeExplosion").mockReturnValue(undefined);
                simulation.disasterManager.doMeltdown(50, 50);
            })).toEqual(FOUR);
        });

        it("should follow each other in turn, whichever comes first", () => {
            const {TileAnimator, ANIMATION_PERIOD} = require("../src/ui/tileAnimator");
            for (let picture = 0; picture < 8; picture++) {
                map.setTile(picture, 0, T.FIRE + picture, F.ANIMBIT);
            }
            const animator = new TileAnimator(map);
            for (let step = 1; step <= 20; step++) {
                animator.advance(step * (ANIMATION_PERIOD + 1), false);
                for (let picture = 0; picture < 8; picture++) {
                    expect(animator.getFrame(map.getTile(picture, 0).getRawValue(), picture, 0))
                        .toBe(T.FIRE + (picture + step) % 8);
                }
            }
        });
    });
});
